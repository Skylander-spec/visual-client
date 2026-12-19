import { useEffect, useRef, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import Icon from './LauncherIcon'
import Modal from './Modal'

export function Switch({ label, checked, onChange, disabled }: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}): JSX.Element {
  return <button role="switch" aria-checked={checked} className="switch-row" disabled={disabled} onClick={() => onChange(!checked)}>
    {label}<span aria-hidden="true" className={'switch' + (checked ? ' on' : '')} />
  </button>
}

export function Search({ label, value, onChange, autoFocus = false }: {
  label: string; value: string; onChange: (s: string) => void; autoFocus?: boolean
}): JSX.Element {
  const t = useT()
  const ref = useRef<HTMLInputElement>(null)
  return <div className="filter-field">
    <Icon name="search" size={18} />
    <input ref={ref} autoFocus={autoFocus} value={value} placeholder={label} aria-label={label} onChange={e => onChange(e.target.value)} />
    {value && <button className="icon-btn" title={t('common.reset')} onClick={() => { onChange(''); ref.current?.focus() }}><Icon name="close" size={16}/></button>}
  </div>
}

export function Confirm({ title, children, confirm, onConfirm, onClose, danger = false }: {
  title: string; children: ReactNode; confirm: string; onConfirm: () => void; onClose: () => void; danger?: boolean
}): JSX.Element {
  const t = useT()
  return <Modal title={title} width={420} onClose={onClose} footer={<>
    <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
    <button className={'btn ' + (danger ? 'destructive' : 'primary')} onClick={onConfirm}>{confirm}</button>
  </>}>
    <p className="confirm-copy">{children}</p>
  </Modal>
}

export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const callback = useRef(close)
  callback.current = close
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) callback.current()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        callback.current()
        ref.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return ref
}
