import ClientCosmetics, { type ShopProps } from './ClientCosmetics'

export default function Skins(props: ShopProps): JSX.Element {
  return <ClientCosmetics {...props} skinsOnly/>
}
