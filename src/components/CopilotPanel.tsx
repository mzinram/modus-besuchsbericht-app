import { useEffect, useMemo, useRef, useState } from 'react';
import { SendRegular, BotSparkleRegular, OpenRegular, ArrowDownloadRegular } from '@fluentui/react-icons';
import { isCopilotEnabled, sendPromptToCopilot, showCopilot } from '@microsoft/power-apps/copilot';
import { appConfig, type CopilotAgentConfig } from '../config/appConfig';
import { CopilotStudioConversation, type ChatMessage } from '../lib/directLine';
import { askAgentViaConnector, connectorAvailable, toText } from '../lib/copilotConnector';
import { ErrorBoundary } from './ErrorBoundary';
import { DictationButton } from './DictationButton';
import { useApp } from '../AppState';
import { Button, Notice, Select, Sheet, Spinner, TextArea } from './ui';

export interface InsertTarget {
  label: string;
  apply: (text: string) => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Textueller Kontext (z. B. aktueller Besuchsbericht), der an Prompts angehängt wird */
  contextText?: string;
  contextData?: Record<string, unknown>;
  /** Wohin eine Agent-Antwort im Bericht übernommen werden kann */
  insertTargets?: InsertTarget[];
}

const agents: CopilotAgentConfig[] = appConfig.copilotAgents;

export function CopilotPanel({ open, onClose, contextText, contextData, insertTargets }: Props) {
  const { host, provider } = useApp();
  const [agentId, setAgentId] = useState<string | undefined>(agents[0]?.id);
  const agent = useMemo(() => agents.find((a) => a.id === agentId), [agentId]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'ready' | 'error'>('idle');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string>();
  const [m365Available, setM365Available] = useState(false);
  const convRef = useRef<CopilotStudioConversation | null>(null);
  /** Unterhaltungs-ID des Connectors, damit Rückfragen im selben Gespräch bleiben */
  const connectorConvRef = useRef<string | undefined>(undefined);
  // Bevorzugt: Copilot-Studio-Connector (Anmeldung des Benutzers). Fallback: Direct Line.
  const useConnector = !!agent?.connectorAgentName && host.inPowerApps && connectorAvailable();
  const directLine = !useConnector && !!agent?.tokenEndpoint;
  /** Demo-Modus: simulierte Antworten, damit sich der Chat ohne Power Apps ausprobieren lässt */
  const demoChat = provider.mode === 'demo' && !useConnector && !directLine;
  const contextDataRef = useRef(contextData);
  useEffect(() => { contextDataRef.current = contextData; }, [contextData]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.inPowerApps) return;
    isCopilotEnabled().then(setM365Available).catch(() => setM365Available(false));
  }, [host.inPowerApps]);

  // Direct-Line-Unterhaltung aufbauen, sobald Panel offen und Agent mit Token-Endpoint gewählt
  useEffect(() => {
    if (!open || !agent?.tokenEndpoint || useConnector) return;
    const conv = new CopilotStudioConversation(agent.tokenEndpoint, (m) => setMessages((prev) => [...prev, m]));
    convRef.current = conv;
    void (async () => {
      await Promise.resolve();
      setMessages([]);
      setStatus('connecting');
      setError(undefined);
      try {
        await conv.start(host.userName, contextDataRef.current);
        setStatus('ready');
      } catch (e) {
        setStatus('error');
        setError((e as Error).message);
      }
    })();
    return () => conv.stop();
  }, [open, agent, host.userName, useConnector]);

  // Neues Gespräch, wenn Panel geöffnet oder Agent gewechselt wird
  useEffect(() => {
    connectorConvRef.current = undefined;
  }, [open, agentId]);

  // Nur den Chat-Bereich scrollen. scrollIntoView würde im Power-Apps-Player auch die
  // umgebende Seite verschieben – die App rutscht dann aus dem Bild (weißer Bildschirm).
  useEffect(() => {
    const box = endRef.current?.closest('.sheet-body');
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);

  const withContext = (prompt: string) => (contextText ? `${prompt}\n\n${contextText}` : prompt);

  /** display = Text in der Sprechblase, payload = was an den Agent geht (inkl. Kontext) */
  const send = async (display: string, payload = display) => {
    if (!display.trim()) return;
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), from: 'user', text: display, timestamp: new Date().toISOString() }]);
    setInput('');
    setError(undefined);
    try {
      if (demoChat) {
        setThinking(true);
        await new Promise((r) => setTimeout(r, 900));
        setMessages((prev) => [...prev, {
          id: crypto.randomUUID(), from: 'bot', timestamp: new Date().toISOString(),
          text: `Demo-Antwort zu „${display}“:\n\n• Kunde zeigt Interesse an einer Erweiterung\n• Angebot bis Freitag zusenden\n• Folgetermin in vier Wochen vereinbaren`,
        }]);
      } else if (useConnector) {
        // Berichtskontext jedes Mal mitschicken: er kann sich seit der letzten Frage geändert haben
        setThinking(true);
        const reply = await askAgentViaConnector(agent!.connectorAgentName!, withContext(payload), connectorConvRef.current);
        if (reply.conversationId) connectorConvRef.current = reply.conversationId;
        const texts = reply.responses.length ? reply.responses : reply.lastResponse ? [reply.lastResponse] : [];
        setMessages((prev) => [
          ...prev,
          ...(texts.length ? texts : ['(Der Agent hat keine Antwort geliefert.)']).map((t) => ({
            id: crypto.randomUUID(), from: 'bot' as const, text: t, timestamp: new Date().toISOString(),
          })),
        ]);
      } else {
        await convRef.current?.send(payload, contextData);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setThinking(false);
    }
  };

  const sendToM365 = async (prompt: string) => {
    await showCopilot();
    await sendPromptToCopilot(withContext(prompt), { agentId: agent?.m365AgentId || undefined, autoSubmit: true });
  };

  const m365 = !!agent?.m365AgentId && m365Available;
  const chatEnabled = useConnector || directLine || demoChat;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={<><BotSparkleRegular /> Copilot</>}
      subtitle={contextText ? 'Kennt den aktuellen Besuchsbericht' : 'Ihre Copilot-Studio-Agents'}
      headerExtra={
        agents.length > 1 ? (
          <div className="agent-select">
            <Select aria-label="Agent" value={agentId ?? ''} onChange={(e) => setAgentId(e.target.value)}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            {agent && <p>{agent.description}</p>}
          </div>
        ) : undefined
      }
    >
      <ErrorBoundary title="Der Copilot konnte die Antwort nicht anzeigen">
      <div className="copilot-hero">
        <BotSparkleRegular />
        <div><strong>{agent?.name ?? 'Kein Agent'}</strong><p>{agent?.description}</p></div>
      </div>
      {!chatEnabled && !m365 && (
        <Notice tone="info">
          {agent?.connectorAgentName
            ? host.inPowerApps
              ? 'Der Copilot-Studio-Connector ist noch nicht als Datenquelle in der App hinzugefügt.'
              : 'Der Agent ist verbunden, sobald die App in Power Apps läuft. Im Demo-Modus ist er nicht erreichbar.'
            : 'Dieser Agent ist noch nicht verbunden. Bitte Agent-Name, Token-Endpoint oder M365-Agent-ID in src/config/appConfig.ts eintragen.'}
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}

      <div className="quick">
        {agent?.quickPrompts.map((qp) => (
          <button
            key={qp.label}
            type="button"
            className="chip"
            disabled={!chatEnabled && !m365}
            onClick={() => (useConnector || demoChat ? send(qp.label, qp.prompt) : directLine ? send(qp.label, withContext(qp.prompt)) : sendToM365(qp.prompt))}
          >
            {qp.label}
          </button>
        ))}
        {m365 && <button type="button" className="chip" onClick={() => showCopilot()}><OpenRegular /> M365 Copilot öffnen</button>}
      </div>

      {chatEnabled && (
        <>
          <div className="chat">
            {directLine && status === 'connecting' && <Spinner size="sm" label="Verbinde mit Agent…" />}
            {messages.map((m) => (
              <div key={m.id} className={`bubble ${m.from}`}>
                <div>{toText(m.text)}</div>
                {m.from === 'bot' && m.text && insertTargets?.length ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {insertTargets.map((t) => (
                      <button key={t.label} type="button" className="insert" onClick={() => t.apply(toText(m.text))}><ArrowDownloadRegular /> {t.label}</button>
                    ))}
                  </div>
                ) : null}
                {m.suggestedActions && (
                  <div className="quick">
                    {m.suggestedActions.map((sa) => toText(sa)).map((sa) => <button key={sa} type="button" className="chip" onClick={() => send(sa)}>{sa}</button>)}
                  </div>
                )}
              </div>
            ))}
            {thinking && <Spinner size="sm" label={`${agent?.name ?? 'Agent'} denkt nach…`} />}
            <div ref={endRef} />
          </div>
          <div className="chat-input">
            <TextArea
              rows={1}
              value={input}
              placeholder="Nachricht an den Agent…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
            />
            <DictationButton onText={(t) => setInput((p) => (p ? `${p} ${t}` : t))} />
            <Button variant="primary" icon={<SendRegular />} disabled={useConnector || demoChat ? thinking : status !== 'ready'} onClick={() => send(input)} aria-label="Senden" />
          </div>
        </>
      )}
      </ErrorBoundary>
    </Sheet>
  );
}
