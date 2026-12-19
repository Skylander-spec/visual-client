import { LANGS, Lang, useT } from '../lib/i18n'
import WelcomeLayout from './WelcomeLayout'

export default function LanguagePicker({ onPick }: { onPick: (lang: Lang) => void }): JSX.Element {
  const t = useT()
  return (
    <WelcomeLayout step={1}>
      <h1 id="welcome-heading">{t('welcome.title')}</h1>
      <p className="welcome-note">{t('welcome.language')}</p>
      <div className="welcome-languages">
        {LANGS.map(({ id, label }) => (
          <button key={id} type="button" className="btn" onClick={() => onPick(id)}>
            <span lang={id}>{label}</span><span aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </WelcomeLayout>
  )
}
