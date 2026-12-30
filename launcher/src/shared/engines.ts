export type Engine = 'java' | 'horizon' | 'blood'

// 'horizon' is the persisted ID of existing Visual Rust profiles. Blood uses
// the same 26.3 file formats and network protocol, but has its own profile.
export function isNativeEngine(engine?:string): engine is 'horizon' | 'blood' {
  return engine === 'horizon' || engine === 'blood'
}
export function engineName(engine?:string) {
  return engine === 'blood' ? 'Blood' : engine === 'horizon' ? 'Rust' : 'Java'
}
export function edition(engine?:string, separator=' · ') {
  return engine === 'blood' ? 'Blood' + separator + 'Beta' : engineName(engine)
}
