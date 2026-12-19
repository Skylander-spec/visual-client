import { useLang, useT } from '../lib/i18n'
import type { DirectUpdateView } from '../lib/directUpdate'
import Icon from './LauncherIcon'
import Modal from './Modal'

export default function DirectUpdateDialog({ view, version, busy, close, retry }: {
  view: DirectUpdateView; version: string; busy: boolean; close: () => void; retry: () => void
}) {
  const t = useT()
  const lang = useLang()
  const { stage } = view
  const failed = stage === 'checkFailed' || stage === 'installFailed'
  const done = stage === 'current'
  const retryable = failed || stage === 'busy'
  const restarting = stage === 'preparing'
  const download = view.stage === 'downloading' ? view : undefined
  const percent = download?.total ? Math.min(100, Math.floor(100 * download.received / download.total)) : undefined
  const size = (n: number) => (n / 1_000_000).toLocaleString(lang, { maximumFractionDigits: 1 })
  const label = {
    checking: 'ui.checkingNow', downloading: 'update.downloading', verifying: 'update.verifying',
    preparing: 'update.restarting', current: 'update.upToDate', busy: 'update.gameActive',
    checkFailed: 'ui.checkFailed', installFailed: 'ui.installFailed'
  }[stage]
  return <Modal title={t('update.settings')} width={486} onClose={close} className={restarting ? 'update-locked' : ''}
    footer={!restarting && <>
      <button className={done ? 'btn primary' : 'btn ghost'} onClick={close}>
        {t(done ? 'common.done' : retryable ? 'common.close' : 'update.later')}
      </button>
      {retryable && <button className="btn primary" disabled={busy} onClick={retry}>
        <Icon name="refresh" size={16}/>{t('ui.retry')}
      </button>}
    </>}>
    <div className="panel-page">
      <div className="update-summary row">
        {done || retryable || download ?
          <Icon size={28} name={done ? 'check' : stage === 'busy' ? 'clock' : download ? 'download' : 'refresh'}/> :
          <i className="spinner" aria-hidden="true"/>}
        <div className="grow">
          <h3>Visual Client{version && ' · v' + version}{'version' in view && ' → v' + view.version}</h3>
          <p role={failed ? 'alert' : 'status'}>{t(label)}</p>
        </div>
      </div>
      {download && <div className="update-meter">
        <progress aria-label={t(label)} max={100} value={percent}/>
        <small>{size(download.received)}{download.total && ' / ' + size(download.total)} MB</small>
        {percent !== undefined && <strong>{percent}%</strong>}
      </div>}
      {!done && !retryable && <p className="muted">{t(restarting ? 'update.keepProfiles' : 'update.restartHint')}</p>}
    </div>
  </Modal>
}
