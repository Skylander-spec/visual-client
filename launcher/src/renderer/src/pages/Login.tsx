import { useState } from 'react'
import WelcomeLayout from '../components/WelcomeLayout'
import { useT } from '../lib/i18n'
import { offlineNameOf } from '../../../shared/local-account'

export default function Login({ onLogin, onBack }: {
  onLogin: () => Promise<void>
  onBack: () => void
}): JSX.Element {
  const t = useT()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<'ms' | 'offline' | null>(null)
  const [error, setError] = useState('')

  async function microsoft(): Promise<void> {
    setBusy('ms')
    setError('')
    try {
      await window.visual.auth.microsoft()
      await onLogin()
    } catch {
      setError(t('login.microsoftFailed'))
    } finally {
      setBusy(null)
    }
  }

  async function offline(): Promise<void> {
    if (busy !== null) return
    if (!offlineNameOf(name)) {
      setError(t('login.enterName'))
      return
    }
    setBusy('offline')
    setError('')
    try {
      await window.visual.auth.offline(name.trim())
      await onLogin()
    } catch {
      setError(t('welcome.offlineFailed'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <WelcomeLayout step={2}>
        <h1 id="welcome-heading">{t('welcome.account')}</h1>
        <p className="welcome-note">{t('welcome.accountHint')}</p>
        <button className="btn primary welcome-microsoft" onClick={microsoft} disabled={busy !== null}>
          {busy === 'ms' ? t('common.loading') : t('welcome.microsoft')}
        </button>
        <div className="welcome-divider">{t('login.offlinePlay')}</div>
        <form className="welcome-offline" onSubmit={(event) => { event.preventDefault(); void offline() }}>
          <label htmlFor="welcome-player-name">{t('top.offlineName')}</label>
          <input
            id="welcome-player-name"
            value={name}
            maxLength={16}
            onChange={(e) => setName(e.target.value)}
            disabled={busy !== null}
            spellCheck={false}
          />
          <button className="btn" type="submit" disabled={busy !== null}>
            {busy === 'offline' ? t('common.loading') : t('welcome.continue')}
          </button>
        </form>
        {error && <div className="error" role="alert">{error}</div>}
        <p className="welcome-note welcome-offline-hint">{t('welcome.offlineHint')}</p>
        <button className="welcome-back" onClick={onBack} disabled={busy !== null}>
          ← {t('welcome.changeLanguage')}
        </button>
    </WelcomeLayout>
  )
}
