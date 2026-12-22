import type { CSSProperties } from 'react';
import { appConfig } from '../config/appConfig';

const reasons = appConfig.dataverse.visitReasons;

/** Gesprächsgrund als farbiges Etikett (Farben aus dem CRM-Optionssatz) */
export function ReasonBadge({ reason, size = 'md' }: { reason?: number; size?: 'sm' | 'md' }) {
  const r = reasons.find((x) => x.value === reason);
  if (!r) return null;
  return (
    <span className={`reason-badge reason-${size}`} style={{ '--rc': r.color } as CSSProperties} title={`Gesprächsgrund: ${r.label}`}>
      <i />{r.label}
    </span>
  );
}

/** Auswahl des Gesprächsgrunds als farbige Chips */
export function ReasonPicker({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="reason-picker" role="radiogroup" aria-label="Gesprächsgrund">
      {reasons.map((r) => (
        <button
          key={r.value}
          type="button"
          role="radio"
          aria-checked={value === r.value}
          className={value === r.value ? 'on' : undefined}
          style={{ '--rc': r.color } as CSSProperties}
          onClick={() => onChange(value === r.value ? undefined : r.value)}
        >
          <i />{r.label}
        </button>
      ))}
    </div>
  );
}
