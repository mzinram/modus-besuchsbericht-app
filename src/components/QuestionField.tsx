import { Checkbox, Field, Input, Radio, RadioGroup, Switch, Textarea } from '@fluentui/react-components';
import { StarFilled, StarRegular } from '@fluentui/react-icons';
import type { AnswerValue, Question } from '../domain/types';
import { DictationButton } from './DictationButton';

interface Props {
  question: Question;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue) => void;
  invalid?: boolean;
}

const append = (prev: AnswerValue | undefined, t: string) => (prev ? `${prev} ${t}` : t);

/** Rendert eine Fragebogen-Frage abhängig vom Fragetyp – inkl. Diktat für Textfelder. */
export function QuestionField({ question: q, value, onChange, invalid }: Props) {
  const label = q.text;
  const validation = invalid ? { validationState: 'error' as const, validationMessage: 'Pflichtfeld' } : {};

  switch (q.type) {
    case 'text':
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <div className="with-mic">
            <Input value={(value as string) ?? ''} onChange={(_, d) => onChange(d.value)} />
            <DictationButton size="small" onText={(t) => onChange(append(value, t))} />
          </div>
        </Field>
      );
    case 'longtext':
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <div className="with-mic">
            <Textarea resize="vertical" rows={3} value={(value as string) ?? ''} onChange={(_, d) => onChange(d.value)} />
            <DictationButton size="small" onText={(t) => onChange(append(value, t))} />
          </div>
        </Field>
      );
    case 'number':
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <Input type="number" inputMode="decimal" value={value == null ? '' : String(value)} onChange={(_, d) => onChange(d.value === '' ? null : Number(d.value))} />
        </Field>
      );
    case 'date':
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <Input type="date" value={(value as string) ?? ''} onChange={(_, d) => onChange(d.value)} />
        </Field>
      );
    case 'yesno':
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <Switch checked={value === true} label={value === true ? 'Ja' : value === false ? 'Nein' : '–'} onChange={(_, d) => onChange(d.checked)} />
        </Field>
      );
    case 'choice':
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <RadioGroup value={(value as string) ?? ''} onChange={(_, d) => onChange(d.value)} className="chip-group">
            {q.options?.map((o) => <Radio key={o} value={o} label={o} />)}
          </RadioGroup>
        </Field>
      );
    case 'multichoice': {
      const arr = Array.isArray(value) ? value : [];
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <div className="chip-group">
            {q.options?.map((o) => (
              <Checkbox
                key={o}
                label={o}
                checked={arr.includes(o)}
                onChange={(_, d) => onChange(d.checked ? [...arr, o] : arr.filter((x) => x !== o))}
              />
            ))}
          </div>
        </Field>
      );
    }
    case 'rating': {
      const n = typeof value === 'number' ? value : 0;
      return (
        <Field label={label} required={q.required} {...validation} hint={q.helpText}>
          <div className="rating" role="radiogroup">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={n === i} aria-label={`${i} Sterne`} onClick={() => onChange(i)}>
                {i <= n ? <StarFilled /> : <StarRegular />}
              </button>
            ))}
          </div>
        </Field>
      );
    }
  }
}
