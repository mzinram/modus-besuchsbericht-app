import { Button, Tooltip } from '@fluentui/react-components';
import { MicRegular, MicRecordRegular } from '@fluentui/react-icons';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';

/** Mikrofon-Button, der Diktat an einen Text anhängt. */
export function DictationButton({ onText, size = 'medium' }: { onText: (t: string) => void; size?: 'small' | 'medium' | 'large' }) {
  const { listening, interim, error, toggle } = useSpeechRecognition(onText);
  return (
    <span className="dictation">
      <Tooltip content={error ?? (listening ? 'Diktat beenden' : 'Diktieren')} relationship="label">
        <Button
          size={size}
          shape="circular"
          appearance={listening ? 'primary' : 'secondary'}
          className={listening ? 'mic-live' : undefined}
          icon={listening ? <MicRecordRegular /> : <MicRegular />}
          onClick={toggle}
        />
      </Tooltip>
      {listening && interim && <span className="dictation-interim">{interim}</span>}
      {error && <span className="dictation-error">{error}</span>}
    </span>
  );
}
