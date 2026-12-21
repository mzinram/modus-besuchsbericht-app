/* eslint-disable react-refresh/only-export-components */
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import logoSvg from '../../assets/modus-logo.svg?raw';
import { DismissRegular, InfoRegular, WarningRegular, ErrorCircleRegular, CheckmarkCircleRegular } from '@fluentui/react-icons';

/* Kleines Design-System im MODUS-Look (ersetzt Fluent UI). */

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
  busy?: boolean;
  pill?: boolean;
}

export function Button({ variant = 'secondary', size = 'md', icon, busy, pill, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('btn', `btn-${variant}`, `btn-${size}`, pill && 'btn-pill', !children && 'btn-icon', className)}
      disabled={disabled || busy}
      {...rest}
    >
      {busy ? <Spinner size="sm" /> : icon}
      {children && <span>{children}</span>}
    </button>
  );
}

export function LinkButton({ href, icon, children, variant = 'secondary', size = 'md', className, ...rest }: { href: string; icon?: ReactNode; children?: ReactNode; variant?: Variant; size?: 'sm' | 'md' | 'lg'; className?: string; 'aria-label'?: string; target?: string; rel?: string }) {
  return (
    <a href={href} className={cx('btn', `btn-${variant}`, `btn-${size}`, !children && 'btn-icon', className)} {...rest}>
      {icon}
      {children && <span>{children}</span>}
    </a>
  );
}

export function Spinner({ size = 'md', label }: { size?: 'sm' | 'md' | 'lg'; label?: string }) {
  return (
    <span className={cx('spinner-wrap', `spinner-${size}`)} role="status">
      <span className="spinner" aria-hidden />
      {label && <span className="spinner-label">{label}</span>}
    </span>
  );
}

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({ tone = 'neutral', children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return <span className={cx('badge', `badge-${tone}`)}>{dot && <i className="badge-dot" />}{children}</span>;
}

const noticeIcon = { info: <InfoRegular />, warning: <WarningRegular />, danger: <ErrorCircleRegular />, success: <CheckmarkCircleRegular /> };

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warning' | 'danger' | 'success'; title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx('notice', `notice-${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
      <span className="notice-icon">{noticeIcon[tone]}</span>
      <div className="notice-body">
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className="notice-action">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, error, required, children, counter, action }: {
  label: ReactNode; hint?: ReactNode; error?: string; required?: boolean; children: (id: string) => ReactNode; counter?: string; action?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={cx('field', error && 'field-invalid')}>
      <div className="field-head">
        <label htmlFor={id}>{label}{required && <span className="req" aria-hidden> *</span>}</label>
        {action}
      </div>
      {children(id)}
      {(hint || error || counter) && (
        <div className="field-foot">
          <span className={error ? 'field-error' : 'field-hint'}>{error ?? hint}</span>
          {counter && <span className="field-counter">{counter}</span>}
        </div>
      )}
    </div>
  );
}

export const TextInput = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cx('input', className)} {...p} />;
export const TextArea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={cx('input', 'textarea', className)} {...p} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <span className="select-wrap"><select className={cx('input', 'select', className)} {...p}>{children}</select></span>
);

/** Auswahl-Chips (Radio oder Mehrfachauswahl) */
export function ChipGroup<T extends string | number | boolean>({ options, value, onChange, multiple, label }: {
  options: { value: T; label: ReactNode }[]; value: T | T[] | null | undefined; onChange: (v: T) => void; multiple?: boolean; label?: string;
}) {
  const isOn = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className="chips" role={multiple ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role={multiple ? 'checkbox' : 'radio'}
          aria-checked={isOn(o.value)}
          className={cx('chip', isOn(o.value) && 'chip-on')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={cx(value === o.value && 'on')} onClick={() => onChange(o.value)}>
          {o.label}{o.count != null && <span className="seg-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track"><span className="toggle-thumb" /></span>
      <span>{label}</span>
    </label>
  );
}

/** Modaler Dialog auf Basis von <dialog> */
export function Dialog({ open, title, children, actions, onClose }: { open: boolean; title: string; children: ReactNode; actions: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onCancel={onClose}>
      <h2>{title}</h2>
      <div className="dialog-body">{children}</div>
      <div className="dialog-actions">{actions}</div>
    </dialog>
  );
}

/** Seitliches Panel (Desktop) bzw. Bottom-Sheet (Smartphone) */
export function Sheet({ open, onClose, title, subtitle, children, headerExtra }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; headerExtra?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return (
    <div className={cx('sheet-root', open && 'open')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <header className="sheet-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <Button variant="ghost" icon={<DismissRegular />} onClick={onClose} aria-label="Schließen" />
        </header>
        {headerExtra && <div className="sheet-extra">{headerExtra}</div>}
        <div className="sheet-body">{open && children}</div>
      </aside>
    </div>
  );
}

export function Avatar({ name, size = 40, tone }: { name: string; size?: number; tone?: 'navy' | 'orange' | 'magenta' }) {
  const initials = name.split(/[\s&-]+/).filter((w) => /^[A-Za-zÄÖÜäöü0-9]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return <span className={cx('avatar', tone && `avatar-${tone}`)} style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>{initials || '?'}</span>;
}

export function ModusLogo({ size = 40 }: { size?: number }) {
  // Inline-SVG: braucht keine zusätzliche img-src-Freigabe in der CSP
  return <span className="logo" role="img" aria-label="MODUS Consulting" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: logoSvg }} />;
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
