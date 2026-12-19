import type { ReactNode } from 'react'
import landscape from '../assets/sakura.png'
import Logo from './Logo'
import './welcome.css'

export default function WelcomeLayout({
  children,
  step
}: {
  children: ReactNode
  step: 1 | 2
}): JSX.Element {
  return (
    <main className="welcome">
      <div className="welcome-card">
        <div className="welcome-art" style={{ backgroundImage: `url(${landscape})` }} aria-hidden="true" />
        <section className="welcome-content" aria-labelledby="welcome-heading">
          <div className="welcome-top">
            <div className="welcome-brand"><Logo size={34} /> Visual Client</div>
            <span className="welcome-progress" aria-hidden="true">
              <i data-active={step === 1} /><i data-active={step === 2} />
            </span>
          </div>
          {children}
        </section>
      </div>
    </main>
  )
}
