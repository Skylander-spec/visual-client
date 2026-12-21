const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function compile(file, imports = {}) {
  const src = fs.readFileSync(path.join(__dirname, '../src', file + '.ts'), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS
  }}).outputText
  const exports = {}
  new Function('exports', 'require', js)(exports, id => {
    assert.ok(Object.hasOwn(imports, id), 'Unexpected dependency ' + id)
    return imports[id]
  })
  return exports
}

const layout = compile('shared/skin-layout')
const { uv, faces, parts, offset, fitArms, expandLegacy, detectModel } = layout
const { palette, stroke, baseOnly, pixel } = compile('renderer/src/lib/skinPaint', { '../../../shared/skin-layout': layout })
const blank = () => new Uint8ClampedArray(64*64*4)
function each(rect, visit) {
  for (let y=0; y<rect.h; y++) for (let x=0; x<rect.w; x++) visit(offset(rect.x+x, rect.y+y), x, y)
}

test('Both skin layouts have disjoint faces on each layer, including the slim sleeves', () => {
  for (const model of ['classic', 'slim']) {
    const seen = new Set()
    for (const part of parts) for (const layer of [false, true]) for (const face of faces) {
      const area = uv(part, face, layer, model)
      assert.ok(area.x>=0 && area.y>=0 && area.x+area.w<=64 && area.y+area.h<=64)
      each(area, n => { assert.ok(!seen.has(n), part+' '+face); seen.add(n) })
    }
    assert.equal(seen.size, model==='classic' ? 3264 : 3136)
  }
  assert.deepEqual(uv('head','front',false,'classic'), {x:8,y:8,w:8,h:8})
  assert.deepEqual(uv('leftArm','back',true,'slim'), {x:59,y:52,w:3,h:12})
})

test('Model conversion moves each arm face independently and keeps other pixels intact', () => {
  const image = blank()
  let sequence = 1
  for (const part of parts) for (const layer of [false,true]) for (const face of faces) {
    const ink = sequence++
    each(uv(part,face,layer,'classic'), (n,x,y) => image.set([ink, x, y, 255], n))
  }
  const copy = image.slice()
  const slim = fitArms(image,'classic','slim')
  const classic = fitArms(slim,'slim','classic')
  assert.deepEqual(image,copy)
  assert.equal(detectModel(slim),'slim')
  assert.equal(detectModel(classic),'classic')
  for (const part of parts) for (const layer of [false,true]) for (const face of faces) {
    const wide = uv(part,face,layer,'classic'), thin = uv(part,face,layer,'slim')
    each(thin,(n,x,y) => {
      const src = offset(wide.x+(wide.w===thin.w ? x : [0,2,3][x]),wide.y+y)
      assert.deepEqual(slim.slice(n,n+4),image.slice(src,src+4))
    })
    each(wide,(n,x,y) => {
      const src = offset(wide.x+(wide.w===thin.w ? x : [0,2,2,3][x]),wide.y+y)
      assert.deepEqual(classic.slice(n,n+4),image.slice(src,src+4))
    })
  }
  assert.deepEqual(fitArms(slim,'slim','slim'),slim)
})

test('Classic 64×32 skins mirror left limbs, swap side faces and clean only fully opaque hats', () => {
  const old = blank().slice(0,64*32*4).fill(255)
  for (const limb of ['Arm','Leg']) for (const [j,side] of faces.entries())
    each(uv('right'+limb,side,false,'classic'), (n,x,y) => old.set([x,y,j,255],n))
  const full = expandLegacy(old)
  assert.equal(full[offset(43,14)+3],0)
  assert.equal(old[offset(43,14)+3],255)
  for (const limb of ['Arm','Leg']) for (const [j,side] of faces.entries()) {
    const mirror = side==='left' ? 'right' : side==='right' ? 'left' : side
    each(uv('left'+limb,mirror,false,'classic'), (n,x,y) => assert.deepEqual([...full.slice(n,n+4)],[3-x,y,j,255]))
  }
  old[offset(37,6)+3]=0
  assert.equal(expandLegacy(old)[offset(43,14)+3],255)
  assert.deepEqual(expandLegacy(full),full)
})

test('Drag interpolation, bounded fill, no-op strokes and immutable undo frames', () => {
  const face = uv('head','front',false,'classic')
  const initial = blank()
  const wall = stroke(initial,face,'draw','#112233',{x:3,y:7},{x:3,y:0})
  assert.notEqual(wall,initial)
  assert.deepEqual(initial,blank())
  const filled = stroke(wall,face,'fill','#ff00ad',{x:0,y:0})
  each(face, (n,x) => assert.equal(pixel(filled,n),x<3?'#ff00ad':x===3?'#112233':''))
  assert.equal(pixel(filled,offset(7,8)),'')
  assert.equal(pixel(wall,offset(8,8)),'')
  assert.equal(stroke(filled,face,'draw','#ff00ad',{x:0,y:0}),filled)
  assert.equal(stroke(filled,face,'fill','#123456',{x:8,y:1}),filled)
  assert.equal(stroke(filled,face,'pick','#123456',{x:1,y:1}),filled)
  assert.equal(stroke(filled,face,'replace','invalid',{x:0,y:0}),filled)
  assert.deepEqual(palette(filled),['#ff00ad','#112233'])
})

test('Color replacement retains alpha, layer preview and eraser leave the base intact', () => {
  const face = uv('head','front',true,'classic')
  const image = blank()
  const base = offset(8,8), outer = offset(face.x,face.y)
  image.set([1,2,3,255],base)
  image.set([1,2,3,124],outer)
  const recolored = stroke(image,face,'replace','#4060aa',{x:0,y:0})
  assert.deepEqual([...recolored.slice(outer,outer+4)],[64,96,170,124])
  assert.deepEqual([...recolored.slice(base,base+4)],[64,96,170,255])
  const hidden = baseOnly({pixels:recolored,model:'slim'})
  assert.equal(pixel(hidden,outer),'')
  assert.equal(pixel(hidden,base),'#4060aa')
  assert.equal(pixel(recolored,outer),'#4060aa')
  assert.equal(pixel(image,outer),'#010203')
  assert.deepEqual(stroke(recolored,face,'erase','#ffffff',{x:0,y:0}),hidden)
})

const starters = [{name:'Wave',dataUrl:'skin1'}, {name:'Mint',dataUrl:'skin2'}]
const { catalog, copyName } = compile('renderer/src/lib/catalog',{
  './capeGen': {generateCape:title=>'cape-'+title},
  './skinArt': {starterSkins:()=>starters}
})
test('Studio suggests a free name including untouched starter designs and existing numbered copies', () => {
  assert.equal(copyName('Wave',[]),'Wave (2)')
  assert.equal(copyName('Mint (2)',[{name:'mint (2)'}]),'Mint (3)')
  assert.equal(copyName('Own Style',[]),'Own Style')
  assert.equal(copyName('Мята',[{name:'МЯТА'}]),'Мята (2)')
  const long='a'.repeat(40)
  assert.equal(copyName(long,[{name:long}]),'a'.repeat(36)+' (2)')
})
test('Stock items stay in place after equipping and favorite IDs survive renames', () => {
  const view=(skins,capes=[])=>catalog({skins,capes,local:null,cape:null},
    Array.from({length:18},(_,i)=>'Pet '+i),Array(18).fill(0))
  const initial=view([])
  assert.equal(initial.filter(f=>f.kind==='pet').length,18)
  assert.equal(new Set(initial.map(p=>p.key)).size,initial.length)
  const cape=initial.find(f=>f.name==='Lunar')
  const after=view([starters[1]],[cape.file])
  assert.deepEqual(after.map(p=>p.key),initial.map(p=>p.key))
  assert.equal(after.find(p=>p.name==='Mint').stock,false)
  assert.equal(after.find(p=>p.name==='Lunar').stock,false)
  const rename=view([{...starters[1],name:'New name'}])
  assert.equal(rename.find(p=>p.name==='New name').key,initial.find(p=>p.name==='Mint').key)
  const sameTitle=view([{name:'Mint',dataUrl:'custom'}])
  assert.equal(sameTitle.filter(p=>p.name==='Mint').length,1)
  assert.equal(sameTitle.find(p=>p.name==='Mint (Visual)').stock,true)
  const copies=view([{name:'Left',dataUrl:'matching'}, {name:'Right',dataUrl:'matching'}])
  assert.equal(new Set(copies.map(p=>p.key)).size,copies.length)
})
