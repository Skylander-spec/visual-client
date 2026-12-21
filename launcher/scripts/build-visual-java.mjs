// Build-time helper. The installed launcher never invokes Gradle.
import path from 'node:path'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { versions } from './stage-visual-runtime.cjs'

const root=path.resolve(import.meta.dirname,'..')
const fabric=path.join(root,'..','fabricmod')
const gradleHome=process.env.GRADLE_HOME
const bin=gradleHome?path.join(gradleHome,'bin',process.platform==='win32'?'gradle.bat':'gradle'):'gradle'
function run(file,args,options={}){
  const child=spawnSync(file,args,{cwd:fabric,stdio:'inherit',windowsHide:true,...options})
  if(child.error)throw child.error
  if(child.status!==0)throw new Error('Java build failed ('+child.status+')')
}
if (gradleHome&&!fs.existsSync(bin))throw new Error('Check GRADLE_HOME. Gradle 9.7.1 and JDK 21 are required.')
for(const version of versions){
  const args=['--daemon','--console=plain','--max-workers=3','-Pkotlin.compiler.execution.strategy=in-process','-PmcVer='+version,'remapJar']
  if(process.platform==='win32'){
    // All command arguments come from the version list above. Use PATH for the .bat entry point.
    const env={...process.env}
    if(gradleHome)env.PATH=path.dirname(bin)+path.delimiter+process.env.PATH
    run(process.env.ComSpec??'cmd.exe',['/d','/c','gradle.bat',...args],{env})
  }else run(bin,args)
}
run(process.execPath,[path.join(root,'scripts','stage-visual-runtime.cjs')])
