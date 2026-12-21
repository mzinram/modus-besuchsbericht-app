import type { AnswerValue, Question } from '../domain/types';
import { isAnswered } from '../domain/answers';
import { DictationButton } from './DictationButton';
import { ChipGroup, Select, TextArea, TextInput, cx } from './ui';

interface Props {
  question: Question;
  index: number;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue) => void;
  invalid?: boolean;
}

const append = (prev: AnswerValue | undefined, t: string) => (prev ? `${prev} ${t}` : t);
const ratingLabels = ['sehr schlecht', 'schlecht', 'mittel', 'gut', 'sehr gut'];

/** Eine Fragebogen-Frage als Karte – Ja/Nein, Bewertung und Auswahl als Chips, Text mit Diktat. */
export function QuestionField({ question: q, index, value, onChange, invalid }: Props) {
  const id = `q-${q.id}`;
  const toggleOff = <T,>(v: T) => (value === v ? null : (v as AnswerValue));

  let body: React.ReactNode;
  switch (q.type) {
    case 'text':
      body = (
        <div className="with-mic">
          <TextInput id={id} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Antwort eingeben…" />
          <DictationButton onText={(t) => onChange(append(value, t))} />
        </div>
      );
      break;
    case 'longtext':
      body = (
        <div className="with-mic">
          <TextArea id={id} rows={3} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Antwort eingeben oder diktieren…" />
          <DictationButton onText={(t) => onChange(append(value, t))} />
        </div>
      );
      break;
    case 'number':
      body = <TextInput id={id} type="number" inputMode="decimal" value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} style={{ maxWidth: 220 }} />;
      break;
    case 'date':
      body = <TextInput id={id} type="date" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} style={{ maxWidth: 220 }} />;
      break;
    case 'yesno':
      body = (
        <ChipGroup
          label={q.text}
          options={[{ value: true, label: 'Ja' }, { value: false, label: 'Nein' }]}
          value={value as boolean | null}
          onChange={(v) => onChange(toggleOff(v))}
        />
      );
      break;
    case 'rating':
      body = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="chips rating">
            <ChipGroup
              label={q.text}
              options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))}
              value={value as number | null}
              onChange={(v) => onChange(toggleOff(v))}
            />
          </div>
          <span className="muted" style={{ fontSize: 12 }}>
            {typeof value === 'number' ? `${value} – ${ratingLabels[value - 1]}` : '1 = sehr schlecht · 5 = sehr gut'}
          </span>
        </div>
      );
      break;
    case 'choice':
      body =
        (q.options?.length ?? 0) <= 5 ? (
          <ChipGroup label={q.text} options={(q.options ?? []).map((o) => ({ value: o, label: o }))} value={value as string} onChange={(v) => onChange(toggleOff(v))} />
        ) : (
          <Select id={id} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)} style={{ maxWidth: 420 }}>
            <option value="">Bitte wählen</option>
            {q.options?.map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        );
      break;
    case 'multichoice': {
      const arr = Array.isArray(value) ? value : [];
      body = (
        <ChipGroup
          multiple
          label={q.text}
          options={(q.options ?? []).map((o) => ({ value: o, label: o }))}
          value={arr}
          onChange={(o) => onChange(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}
        />
      );
      break;
    }
  }

  return (
    <div className={cx('question', isAnswered(value) && 'answered', invalid && 'invalid')}>
      <div className="q-head">
        <span className="q-num">{index}</span>
        <label className="q-text" htmlFor={id}>
          {q.text}{q.required && <span className="req"> *</span>}
          {q.helpText && <div className="q-help">{q.helpText}</div>}
          {invalid && <div className="field-error" style={{ fontSize: 12 }}>Bitte beantworten</div>}
        </label>
      </div>
      <div className="q-body">{body}</div>
    </div>
  );
}
