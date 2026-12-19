import { ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../lib/i18n'
import Icon from './LauncherIcon'

export default function Modal({
  title,
  children,
  footer,
  onClose,
  width = 860,
  className = ''
}: {
  title: string
  children: ReactNode
  footer?: ReactNode
  onClose: () => void
  width?: number
  className?: string
}): JSX.Element {
  const t = useT()
  const titleId = useId()
  const dialog = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = dialog.current!
    const target = root.querySelector<HTMLElement>('[data-initial-focus], .filter-field input')
    if (target) target.focus()
    else root.focus()
    const keyboard = (event: KeyboardEvent): void => {
      const stack = document.querySelectorAll('[aria-modal="true"]')
      if (event.defaultPrevented || stack[stack.length - 1] !== root) return
      if (event.key === 'Escape') { event.preventDefault(); close.current(); return }
      if (event.key !== 'Tab') return
      const elements = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]') ?? []).filter(el => el.getClientRects().length)
      const first = elements[0], last = elements[elements.length - 1]
      if (!first) { event.preventDefault(); return }
      if (!dialog.current?.contains(document.activeElement)) { event.preventDefault(); first.focus(); return }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keyboard)
    return () => { document.removeEventListener('keydown', keyboard); previous?.focus() }
  }, [])
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${className}`} ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} style={{ width: `min(${width}px, 94vw)` }}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button className="modal-x" onClick={onClose} aria-label={t('common.close')}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>, document.body
  )
}
