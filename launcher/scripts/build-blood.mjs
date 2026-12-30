// Build-time toolchain only. Players get the compiled library, no installer or compiler.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import AdmZip from 'adm-zip'
import { libraries, revision, source, version } from './blood-revision.cjs'

const platform = process.platform + '-' + process.arch
const releases = {
  'win32-x64':['windows-x86_64.zip','99ce754484151e748bb0a02d67c5e2889c25ba56f1b1a805a28bc4d96d3f3cbb'],
  'darwin-arm64':['macos-arm64.tar.gz','d057a989731a975d68da322a5cee546b72dff5a0553ae9a7df0bf3cdbe2bf028'],
  'linux-x64':['linux-x86_64.tar.gz','48d8559540831112ae35d5699db990eec5176566eee8e3ac29505fd34e62c1e6'],
  'linux-arm64':['linux-arm64.tar.gz','5dfb7513c951b806aa32caf6c2bfedefd07e509571634624f5f27062ad219870']
}
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex')

function run(bin, args, cwd=source, capture=false) {
  const cmd = spawnSync(bin,args,{cwd,windowsHide:true,stdio:capture?'pipe':'inherit',encoding:'utf8'})
  if (cmd.error || cmd.status !== 0) throw new Error('Blood build failed: '+(cmd.error?.message || cmd.stderr || cmd.status))
  return capture ? cmd.stdout + cmd.stderr : ''
}

async function compiler(work) {
  if (process.env.BLOOD_BIN) return fs.realpathSync(process.env.BLOOD_BIN)
  const [suffix, expected] = releases[platform]
  const name = 'blood-'+version+'-'+suffix
  const dest = path.join(work,'toolset')
  const archive = path.join(work,name)
  if (process.env.BLOOD_ARCHIVE) fs.copyFileSync(process.env.BLOOD_ARCHIVE,archive)
  else {
    const url = 'https://github.com/anomalyco/blood/releases/download/v'+version+'/'+name
    console.log('Fetching build toolchain',name)
    run(process.platform==='win32'?'curl.exe':'curl',['-fsSL','--retry','3','--proto','=https','--proto-redir','=https','--max-time','360','-o',archive,url],work)
  }
  if (sha(fs.readFileSync(archive)) !== expected) throw new Error('Blood compiler digest mismatch')
  fs.mkdirSync(dest)
  if (suffix.endsWith('.zip')) new AdmZip(archive).extractAllTo(dest)
  else run('tar',['-xzf',archive,'-C',dest],work)
  const bin = process.platform==='win32'?'blood.exe':'blood'
  // Unix release archives may put blood, std-store and notices at the
  // archive root. The Windows distribution uses <package>/bin/blood.exe.
  const roots = [dest, ...fs.readdirSync(dest, {withFileTypes:true})
    .filter(d=>d.isDirectory()).map(d=>path.join(dest,d.name))]
  for (const dir of roots) {
    for (const file of [path.join(dir,bin),path.join(dir,'bin',bin)]) {
      if (fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return file
    }
  }
  throw new Error('Could not locate Blood compiler in pinned release')
}

function verifyHeader(text) {
  for (const [type,size] of Object.entries({Eye:24,Plane:16,Column:16,Span:16,Tile:32,Draw:24,Focus:28,Request:16,DepthKey:24})) {
    if (!text.includes('sizeof(visual_'+type+') == '+size)) throw new Error('Unexpected Blood layout for '+type)
  }
  const abi = [
    'extern uint32_t visual_blood_version(void);',
    'extern uint64_t visual_requests(const visual_Focus *focus, const visual_Request *input_ptr, size_t input_len, uint32_t *out_ptr, size_t out_len);',
    'extern uint64_t visual_depth_order(const visual_DepthKey *input_ptr, size_t input_len, const uint32_t *previous_ptr, size_t previous_len, uint32_t *slots_ptr, size_t slots_len, uint32_t *order_ptr, size_t order_len);',
    'extern uint64_t visual_columns(const visual_Eye *eye, const visual_Plane *planes_ptr, size_t planes_len, int32_t base, int32_t from_x, int32_t from_z, int32_t radius, uint32_t keep_far, const visual_Column *input_ptr, size_t input_len, visual_Span *out_ptr, size_t out_len);',
    'extern uint64_t visual_tiles(const visual_Eye *eye, const visual_Plane *planes_ptr, size_t planes_len, float distance, const visual_Tile *input_ptr, size_t input_len, visual_Draw *out_ptr, size_t out_len);'
  ]
  for (const signature of abi) if (!text.includes(signature)) throw new Error('Blood ABI changed: '+signature)
}

export async function buildBlood(dir) {
  if (!releases[platform]) throw new Error('Unsupported Blood build platform '+platform)
  const work = fs.mkdtempSync(path.join(os.tmpdir(),'visual-blood-build-'))
  try {
    const bin = await compiler(work)
    if (!run(bin,['--version'],source,true).includes('blood '+version+' ')) throw new Error('Use Blood '+version)
    const header = path.join(work,'visibility.h')
    const name = libraries[platform]
    const library = path.join(work,name)
    run(bin,['check','--offline'])
    run(bin,['test','--release','--offline'])
    run(bin,['build','visual','--offline','--release','--emit','cdylib','--emit-header',header,'-o',library])
    verifyHeader(fs.readFileSync(header,'utf8'))
    const bytes=fs.readFileSync(library)
    if (bytes.length < 1024 || bytes.length > 32*1024*1024) throw new Error('Invalid Blood library size')
    fs.mkdirSync(dir,{recursive:true})
    const files = ['LICENSE','UNICODE-LICENSE.txt','THIRD-PARTY-NOTICES.md']
    const dirOfBin = path.dirname(bin)
    const notices = [dirOfBin,path.dirname(dirOfBin)]
      .find(root=>files.every(f=>fs.statSync(path.join(root,f),{throwIfNoEntry:false})?.isFile()))
    if (!notices) throw new Error('Missing Blood compiler license files')
    const license = files.map(f=>fs.readFileSync(path.join(notices,f),'utf8')).join('\n\n')
    fs.writeFileSync(path.join(dir,'BLOOD-LICENSE.txt'),license)
    fs.writeFileSync(path.join(dir,name),bytes)
    return {abi:3,version,platform,source:revision(),sha256:sha(bytes)}
  } finally {
    fs.rmSync(work,{recursive:true,force:true})
  }
}
