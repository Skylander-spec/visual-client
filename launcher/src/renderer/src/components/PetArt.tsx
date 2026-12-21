import { memo } from 'react'
import { SkinArt } from './SkinArt'
import type { SkinModel } from '../../../shared/skin-layout'

const ink='#242037', white='#fff7ee', rose='#ff8da5'
const fur=['', '#c4b1df','#d69c64','#f58237',white,'#62baff','#ffd14f','#9661eb','#e3f7ff',
  white,'#da6231','#302f48','#ffeeef','#68e6bd','#ffca28','#ff9db7','#9bd96b','#33274b']
export const petHues=[262,280,28,21,332,200,43,265,198,226,9,204,348,157,42,326,128,280]

/** Lightweight toy illustrations. IDs match the saved companion catalog. */
function cube(x:number,y:number,w:number,h:number,d:number,fill:string) {
  return <g>
    <path d={`M${x} ${y}v${h}h${w}l${d} ${-d*.56}v${-h}h${-w}Z`} fill={fill}/>
    {d>0 && <>
      <path d={`M${x+w} ${y}l${d} ${-d*.56}v${h}l${-d} ${d*.56}Z`} fill="#201039" opacity=".32"/>
      <path d={`M${x} ${y}l${d} ${-d*.56}h${w}l${-d} ${d*.56}Z`} fill="white" opacity=".24"/>
    </>}
    <path d={`M${x} ${y+1}h${w}`} stroke="#fff" opacity=".3" strokeWidth="1.5"/>
  </g>
}
function hatArt(id:number) {
  if (!id) return null
  const base=['','#ffbb37','#429e63','#ee7934','#fdf1de','#5ac06f','#935ae2','#a68cfe','#413553','#f9eef8','#f54962'][id]
  if (id===8 || id===9) return <>{[35,80].map(x=><g key={x}>
    {cube(x,id===9?7:22,13,id===9?36:20,6,base)}
    {cube(x+4,id===9?12:26,6,id===9?26:12,0,rose)}
  </g>)}</>
  if (id===5) return <g transform="translate(6 3)">{cube(60,12,8,26,4,base)}{cube(55,22,10,6,3,base)}
    {cube(51,5,26,10,4,rose)}{cube(59,0,10,22,3,rose)}{cube(60,6,9,9,2,'#ffec7a')}</g>
  return <g>
    {cube(32,29,64,15,20,base)}
    {cube(29,39,69,7,20,id===4?'#d18a53':base)}
    {id===1 ? [35,59,83].map(x=><g key={x}>{cube(x,18,10,14,4,base)}{cube(x+2,29,6,6,2,'#75fbff')}</g>)
      : id===3 ? <>{cube(65,13,9,12,5,'#438341')}{cube(40,31,9,7,0,ink)}{cube(77,31,9,7,0,ink)}</>
      : id===4 ? [44,68,85].map(x=><g key={x}>{cube(x,18,6,6,3,'#ea4365')}</g>)
      : id===6 ? [35,82].map(x=><g key={x}>{cube(x,13,9,19,4,'#67f6ed')}</g>)
      : id===10 ? cube(23,42,63,4,12,base)
      : cube(60,11,15,15,8,id===7?white:'#6ae695')}
  </g>
}

export const PetArt = memo(function PetArt({id,skin,model,hat=0,scarf=0,shoes=0,wings=false}:{
  id:number; skin:string; model?:SkinModel; hat?:number; scarf?:number; shoes?:number; wings?:boolean
}) {
  if (id===0) return <div className="pet-mini">
    <SkinArt data={skin} model={model} hat={hat} scarf={scarf} shoes={shoes} wings={wings}/>
  </div>
  const color=fur[id], dragon=id===7, bird=[5,6,11].includes(id), bear=id===9||id===10
  const floating=[8,12,13,14,17].includes(id), blackFeet=[3,9,10].includes(id)
  const wingsOut=dragon || id===14 || id===13
  const ear=(x:number)=>{
    if (hat) return null
    if (bear || id===1 || id===3 || id===4 || id===17) {
      const col=id===9||id===3?ink:color, long=id===4
      return <g>{cube(x,long?7:24,15,long?40:19,8,col)}
        {cube(x+3,long?13:29,9,long?28:12,0,id===9?'#4a465b':id===17?'#bd78ff':rose)}</g>
    }
    if (dragon) return <g>{cube(x,20,12,27,6,'#43dad9')}{cube(x+2,12,8,10,5,'#95ffff')}{cube(x+4,7,4,7,3,white)}</g>
    if (id===14) return <g>{cube(x,24,5,18,3,ink)}{cube(x-2,19,9,8,4,ink)}</g>
    if (id===2) return cube(x,31,18,27,7,'#8e553b')
    return null
  }
  return <svg className="pet-art" viewBox="0 0 160 145" aria-hidden="true">
    <g transform="translate(3 5) skewY(-3)">
      {id===8 && <>{cube(18,65,56,28,10,white)}{cube(88,63,45,33,12,white)}{cube(52,21,36,32,14,white)}</>}
      {wingsOut && <g transform="translate(2 5)">
        <path d="M72 85 3 35v23h9v12h13v13h15v11h23zm12 0 69-50v23h-9v12h-13v13h-15v11H93z" fill={dragon?'#7b52d8':'#d7faff'}/>
        <path d="m93 79 56-39v12h-8v13h-15v10h-14v10H96z" fill={dragon?'#60e7f2':'#fff'}/>
      </g>}
      {([1,2,3,7,10,15].includes(id)) && <g transform="translate(4 -3)">
        {cube(97,91,36,16,8,color)}
        {cube(119,74,16,23,8,color)}
        {cube(119,65,16,13,8,dragon?'#78f4ff':id===10?ink:white)}
      </g>}
      {!floating && <>{cube(96,99,16,18,11,blackFeet?ink:color)}{cube(54,99,16,16,9,blackFeet?ink:color)}</>}
      {cube(45,69,50,42,24,color)}
      {id===16 && <>{cube(61,70,53,24,13,'#2b8a64')}{cube(83,60,24,16,15,'#58b969')}</>}
      {id===14 && <>{cube(47,89,48,8,23,ink)}{cube(48,103,46,6,21,ink)}</>}
      {(!floating || id===12) && <>
        {cube(56,83,27,27,3,dragon?'#bcf6fe':white)}
        {cube(44,103,16,20,10,bird?'#ff9b32':blackFeet?ink:color)}
        {cube(78,103,16,20,10,bird?'#ff9b32':blackFeet?ink:color)}
      </>}
      {bird && <>{cube(91,83,12,24,8,color)}{cube(33,82,12,23,8,color)}</>}
      {id===13 && <>{cube(59,25,11,18,4,'#247451')}{cube(62,21,24,8,6,'#9bff91')}</>}
      {id===15 && [19,90].map(x=><g key={x}>{[42,59,76].map(y=><g key={y}>{cube(x,y,21,7,7,'#f14d88')}{cube(x===19?x:x+16,y-4,6,12,6,rose)}</g>)}</g>)}
      <g transform={id===16?'translate(6 23) scale(.85)':undefined}>
        {cube(32,40,61,49,20,color)}
        {id===11 && <>{cube(37,52,51,32,0,white)}{cube(59,50,7,8,0,color)}</>}
        {bear && [37,69].map(x=><g key={x}>{cube(x,53,19,21,0,id===9?ink:white)}</g>)}
        {id===2 && <>{cube(27,43,16,33,7,'#965c43')}{cube(92,43,16,33,7,'#965c43')}</>}
        {id===1 && [50,60,70].map(x=><g key={x}>{cube(x,40,5,10,0,'#9081aa')}</g>)}
        {id===3 && <>{cube(32,70,61,19,0,white)}{cube(52,65,22,12,0,color)}</>}
        {id===5 && <>{cube(49,26,13,17,5,color)}{cube(63,21,12,21,6,'#7fdcff')}</>}
        {ear(35)}{ear(78)}
        {[43,74].map(x=><g key={x} className="pet-eye">
          <rect x={x} y="57" width="9" height="13" fill={id===17?'#ce79ff':id===9?'#080710':ink}/>
          <rect x={x+1} y="57" width="4" height="4" fill="white"/>
          <rect x={x+5} y="66" width="3" height="3" fill={dragon?'#63fff9':'#8474ac'}/>
        </g>)}
        {[38,78].map(x=><rect key={x} x={x} y="73" width="10" height="4" fill={id===17?'#914dd7':rose} opacity=".82"/>)}
        {bird ? cube(53,70,18,8,6,'#ff9e28') : dragon ? <>
          {cube(46,74,29,14,7,'#bd90ff')}{cube(51,77,4,4,0,ink)}{cube(66,77,4,4,0,ink)}
        </> : floating || id===15 || id===16 ? <path d="M57 71v3h10v-3" stroke={id===17?rose:ink} fill="none" strokeWidth="3"/> : <>
          {cube(51,71,20,13,5,white)}{cube(57,69,9,6,3,id===1||id===4?rose:ink)}
          {id===2 && cube(58,79,8,9,3,rose)}
        </>}
        {hatArt(hat)}
      </g>
    </g>
  </svg>
})
