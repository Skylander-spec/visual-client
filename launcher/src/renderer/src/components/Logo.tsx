import mark from '../assets/visual.png'

export default function Logo({ size = 32 }: { size?: number }): JSX.Element {
  return <img alt="" className="logo" width={size} height={size} src={mark} draggable={false} />
}
