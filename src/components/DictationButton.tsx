import { MicRegular, MicRecordRegular } from '@fluentui/react-icons';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { Button, cx } from './ui';

/** Mikrofon-Button, der Diktat an einen Text anhängt (Web Speech API, de-DE). */
export function DictationButton({ onText, size = 'md', label }: { onText: (t: string) => void; size?: 'sm' | 'md'; label?: string }) {
  const { listening, interim, error, toggle } = useSpeechRecognition(onText);
  return (
    <span className="dictation" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <Button
        size={size}
        pill
        variant="secondary"
        className={cx('mic', listening && 'live')}
        icon={listening ? <MicRecordRegular /> : <MicRegular />}
        onClick={toggle}
        title={error ?? (listening ? 'Diktat beenden' : 'Diktieren')}
        aria-label={listening ? 'Diktat beenden' : 'Diktieren'}
      >
        {label && (listening ? 'Stopp' : label)}
      </Button>
      {listening && interim && <span className="dictation-hint">{interim}</span>}
      {error && <span className="dictation-error">{error}</span>}
    </span>
  );
}
