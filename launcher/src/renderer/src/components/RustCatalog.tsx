import { useEffect, useState } from 'react'
import type { RustCatalogEntry } from '../env'
import { errorText } from '../lib/fehler'
import { useT } from '../lib/i18n'

const SECTIONS = ['mods', 'shaders', 'java', 'all'] as const
type Section = typeof SECTIONS[number]
const BUILT_INS = [
  ['Sodium', 'renderer'],
  ['Iris', 'shaderLoader'],
  ['Zoomify / Ok Zoomer', 'zoom'],
  ['Distant Horizons', 'distance']
] as const
const JAVA_PORTS = new Set(['registry:projecte', 'registry:appleskin', 'registry:baritone', 'registry:create', 'registry:worldedit', 'registry:voicechat'])

export default function RustCatalog({ id, engine, onDownloaded }: { id: string; engine?: string; onDownloaded: () => void }): JSX.Element {
  const t = useT(engine)
  const [section, setSection] = useState<Section>('mods')
  const [query, setQuery] = useState('')
  const [entries, setEntries] = useState<RustCatalogEntry[]>([])
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let current = true
    setLoading(true)
    window.visual.horizon.catalog(id, revision > 0).then(
      result => { if (current) { setEntries(result.entries); setOffline(result.offline) } },
      () => { if (current) setOffline(true) }
    ).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [id, revision])

  const match = (value: string): boolean => value.toLowerCase().includes(query.trim().toLowerCase())
  const visible = entries.filter(entry => (
    section === 'all' || (section === 'mods' && entry.kind === 'mod') ||
    (section === 'shaders' && entry.kind === 'shader') ||
    (section === 'java' && JAVA_PORTS.has(entry.id))
  ) && match(`${entry.name} ${entry.id} ${entry.summary}`))
    .sort((a, b) => Number(b.downloadable) - Number(a.downloadable) || a.name.localeCompare(b.name))

  async function download(entry: RustCatalogEntry): Promise<void> {
    setBusy(entry.id)
    setMessage('')
    try {
      await window.visual.horizon.downloadMod(id, entry.id)
      setEntries(items => items.map(item => item.id === entry.id ? { ...item, installed: true } : item))
      setMessage(t(entry.kind === 'shader' ? 'rustCatalog.shaderReady' : 'rustCatalog.modReady', { name: entry.name }))
      onDownloaded()
    } catch (error) {
      setMessage(errorText(error, t))
    } finally {
      setBusy(null)
    }
  }

  const builtIns = section === 'java' ? BUILT_INS.filter(([name, key]) => match(`${name} ${t('rustCatalog.' + key)}`)) : []
  const bundled = section === 'shaders' ? ['Visual Clarity', 'Golden Hour'].filter(match) : []

  return <section style={{ marginBlock: 20 }}>
    <h2>{t('rustCatalog.title')}</h2>
    <div className="row" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
      {SECTIONS.map(tab => <button key={tab} className={`btn tabchip ${section === tab ? 'primary' : ''}`}
        aria-pressed={section === tab} onClick={() => setSection(tab)}>{t('rustCatalog.' + tab)}</button>)}
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('rustCatalog.search')} aria-label={t('rustCatalog.search')} />
      <button className="btn" disabled={loading || busy !== null} onClick={() => setRevision(value => value + 1)}>{t('engine.refreshMods')}</button>
    </div>
    {offline && <p role="status">{t('rustCatalog.offline')}</p>}
    {loading && <p role="status">{t('rustCatalog.loading')}</p>}
    {message && <p role="status">{message}</p>}
    <div className="list">
      {builtIns.map(([name, key]) => <div className="card row" key={name}>
        <div className="grow"><strong>{name}</strong><div className="mod-desc">{t('rustCatalog.' + key)}</div></div>
        <span className="badge gray">{t('rustCatalog.bundled')}</span>
      </div>)}
      {bundled.map(name => <div className="card row" key={name}>
        <strong className="grow">{name}</strong><span className="badge gray">{t('rustCatalog.bundled')}</span>
      </div>)}
      {visible.map(entry => <div className="card row" key={entry.id}>
        <div className="grow">
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <strong>{entry.name}</strong><span className="badge gray">{entry.version}</span>
            {entry.id.startsWith('classic:') && <span className="badge gray">{t('rustCatalog.classic')}</span>}
          </div>
          <div className="mod-desc">{entry.summary}</div>
        </div>
        {entry.installed ? <span className="badge gray">{t('mods.installedTab')}</span>
          : entry.downloadable ? <button className="btn primary" disabled={busy !== null}
            onClick={() => download(entry)}>{busy === entry.id ? t('rustCatalog.loading') : t('mods.install')}</button>
          : <span className="badge gray">{t(entry.nativeBuild ? 'rustCatalog.nativeBuild' : 'rustCatalog.unsupported')}</span>}
      </div>)}
    </div>
    {!loading && !visible.length && !builtIns.length && !bundled.length && <p className="sub">{t('rustCatalog.empty')}</p>}
  </section>
}
