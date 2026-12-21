import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, Dropdown, Option, OverlayDrawer, DrawerHeader, DrawerHeaderTitle, DrawerBody,
  MessageBar, MessageBarBody, Textarea, Spinner, Caption1,
} from '@fluentui/react-components';
import { DismissRegular, SendRegular, BotSparkleRegular, OpenRegular } from '@fluentui/react-icons';
import { isCopilotEnabled, sendPromptToCopilot, showCopilot } from '@microsoft/power-apps/copilot';
import { appConfig, type CopilotAgentConfig } from '../config/appConfig';
import { CopilotStudioConversation, type ChatMessage } from '../lib/directLine';
import { askAgentViaConnector, connectorAvailable } from '../lib/copilotConnector';
import { DictationButton } from './DictationButton';
import { useApp } from '../AppState';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Textueller Kontext (z. B. aktueller Besuchsbericht), der an Prompts angehängt wird */
  contextText?: string;
  contextData?: Record<string, unknown>;
  /** Übernimmt eine Agent-Antwort in den Bericht */
  onInsert?: (text: string) => void;
}

const agents: CopilotAgentConfig[] = appConfig.copilotAgents;

export function CopilotPanel({ open, onClose, contextText, contextData, onInsert }: Props) {
  const { host } = useApp();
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

  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), [messages]);

  const withContext = (prompt: string) => (contextText ? `${prompt}\n\n${contextText}` : prompt);

  /** display = Text in der Sprechblase, payload = was an den Agent geht (inkl. Kontext) */
  const send = async (display: string, payload = display) => {
    if (!display.trim()) return;
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), from: 'user', text: display, timestamp: new Date().toISOString() }]);
    setInput('');
    setError(undefined);
    try {
      if (useConnector) {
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
  const chatEnabled = useConnector || directLine;

  return (
    <OverlayDrawer open={open} onOpenChange={(_, d) => !d.open && onClose()} position="end" size="medium" className="copilot-drawer">
      <DrawerHeader>
        <DrawerHeaderTitle action={<Button appearance="subtle" icon={<DismissRegular />} onClick={onClose} aria-label="Schließen" />}>
          <BotSparkleRegular /> Copilot
        </DrawerHeaderTitle>
        <Dropdown value={agent?.name} selectedOptions={agentId ? [agentId] : []} onOptionSelect={(_, d) => setAgentId(d.optionValue)}>
          {agents.map((a) => <Option key={a.id} value={a.id} text={a.name}>{a.name}</Option>)}
        </Dropdown>
        {agent && <Caption1>{agent.description}</Caption1>}
      </DrawerHeader>
      <DrawerBody className="copilot-body">
        {!chatEnabled && !m365 && (
          <MessageBar intent="info">
            <MessageBarBody>
              {agent?.connectorAgentName
                ? host.inPowerApps
                  ? 'Der Copilot-Studio-Connector ist noch nicht als Datenquelle in der App hinzugefügt.'
                  : 'Der Agent ist verbunden, sobald die App in Power Apps läuft (lokal: „pa app run“). Im Demo-Modus ist er nicht erreichbar.'
                : 'Dieser Agent ist noch nicht verbunden. Bitte Agent-Name, Token-Endpoint oder M365-Agent-ID in src/config/appConfig.ts eintragen.'}
            </MessageBarBody>
          </MessageBar>
        )}
        {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}

        <div className="quick-prompts">
          {agent?.quickPrompts.map((qp) => (
            <Button
              key={qp.label}
              size="small"
              shape="circular"
              disabled={!chatEnabled && !m365}
              onClick={() => (useConnector ? send(qp.label, qp.prompt) : directLine ? send(qp.label, withContext(qp.prompt)) : sendToM365(qp.prompt))}
            >
              {qp.label}
            </Button>
          ))}
          {m365 && (
            <Button size="small" shape="circular" icon={<OpenRegular />} onClick={() => showCopilot()}>
              M365 Copilot öffnen
            </Button>
          )}
        </div>

        {chatEnabled && (
          <>
            <div className="chat">
              {directLine && status === 'connecting' && <Spinner size="small" label="Verbinde mit Agent…" />}
              {messages.map((m) => (
                <div key={m.id} className={`bubble ${m.from}`}>
                  <div className="bubble-text">{m.text}</div>
                  {m.from === 'bot' && onInsert && m.text && (
                    <Button size="small" appearance="transparent" onClick={() => onInsert(m.text)}>In Bericht übernehmen</Button>
                  )}
                  {m.suggestedActions && (
                    <div className="quick-prompts">
                      {m.suggestedActions.map((s) => <Button key={s} size="small" shape="circular" onClick={() => send(s)}>{s}</Button>)}
                    </div>
                  )}
                </div>
              ))}
              {thinking && <Spinner size="tiny" label="MOVI denkt nach…" labelPosition="after" />}
              <div ref={endRef} />
            </div>
            <div className="chat-input">
              <Textarea
                value={input}
                placeholder="Nachricht an den Agent…"
                onChange={(_, d) => setInput(d.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
                resize="none"
              />
              <DictationButton onText={(t) => setInput((p) => (p ? `${p} ${t}` : t))} />
              <Button appearance="primary" icon={<SendRegular />} disabled={useConnector ? thinking : status !== 'ready'} onClick={() => send(input)} aria-label="Senden" />
            </div>
          </>
        )}
      </DrawerBody>
    </OverlayDrawer>
  );
}
