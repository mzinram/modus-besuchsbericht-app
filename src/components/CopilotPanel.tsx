import { useEffect, useMemo, useRef, useState } from 'react';
import { DocumentTextRegular, SendRegular, BotSparkleRegular, OpenRegular, ArrowDownloadRegular, SparkleRegular, ChevronRightRegular } from '@fluentui/react-icons';
import { isCopilotEnabled, sendPromptToCopilot, showCopilot } from '@microsoft/power-apps/copilot';
import { appConfig, type CopilotAgentConfig } from '../config/appConfig';
import { CopilotStudioConversation, type ChatMessage } from '../lib/directLine';
import { askAgentViaConnector, connectorAvailable, toText } from '../lib/copilotConnector';
import { ErrorBoundary } from './ErrorBoundary';
import { redirectUri } from '../lib/authPopup';
import type { AgentsSdkConversation, SdkAgentSettings } from '../lib/agentsSdk';

/** Agents SDK + MSAL erst laden, wenn MOVI gebraucht wird (großes Paket) */
const loadSdk = () => import('../lib/agentsSdk');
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
  /** Kurzbezeichnung des Kontexts für die Anzeige, z. B. „Besuch bei Kunde X – Thema“ */
  contextLabel?: string;
  contextData?: Record<string, unknown>;
  /** Wohin eine Agent-Antwort im Bericht übernommen werden kann */
  insertTargets?: InsertTarget[];
  /** Situative Vorschläge passend zur aktuellen Seite (z. B. Schritt „Aktivitäten“) */
  situation?: { title: string; hint?: string; prompts: SituationPrompt[] };
  /** Beim Öffnen direkt diese Frage stellen */
  pendingPrompt?: SituationPrompt;
  onPendingHandled?: () => void;
}

export interface SituationPrompt { label: string; prompt: string; description?: string }

const agents: CopilotAgentConfig[] = appConfig.copilotAgents;

export function CopilotPanel({ open, onClose, contextText, contextLabel, contextData, insertTargets, situation, pendingPrompt, onPendingHandled }: Props) {
  const { host, provider, agentClientIds } = useApp();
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
  // Agents SDK (direkt, für Agents im „Microsoft Copilot harness“), sonst Copilot-Studio-Connector, sonst Direct Line
  const sdkSettings = useMemo<SdkAgentSettings | undefined>(() => {
    const cfg = agent?.agentsSdk;
    const clientId = cfg?.clientId || (agent ? agentClientIds[agent.id] : undefined);
    return cfg && clientId ? { environmentId: cfg.environmentId, schemaName: cfg.schemaName, tenantId: cfg.tenantId, clientId } : undefined;
  }, [agent, agentClientIds]);
  const useSdk = !!sdkSettings;
  /** Agent braucht das SDK, aber die App-Registrierung ist noch nicht hinterlegt */
  const sdkSetupNeeded = !!agent?.agentsSdk && !sdkSettings && provider.mode === 'dataverse';
  const [signedIn, setSignedIn] = useState<boolean>();
  const sdkConvRef = useRef<AgentsSdkConversation | null>(null);
  const useConnector = !useSdk && !agent?.agentsSdk && !!agent?.connectorAgentName && host.inPowerApps && connectorAvailable();
  const directLine = !useSdk && !useConnector && !!agent?.tokenEndpoint;
  /** Demo-Modus: simulierte Antworten, damit sich der Chat ohne Power Apps ausprobieren lässt */
  const demoChat = provider.mode === 'demo' && !useSdk && !useConnector && !directLine;
  const contextDataRef = useRef(contextData);
  useEffect(() => { contextDataRef.current = contextData; }, [contextData]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.inPowerApps) return;
    isCopilotEnabled().then(setM365Available).catch(() => setM365Available(false));
  }, [host.inPowerApps]);

  // Direct-Line-Unterhaltung aufbauen, sobald Panel offen und Agent mit Token-Endpoint gewählt
  useEffect(() => {
    if (!open || !directLine || !agent?.tokenEndpoint) return;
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
  }, [open, agent, host.userName, directLine]);

  // Neues Gespräch, wenn Panel geöffnet oder Agent gewechselt wird
  useEffect(() => {
    connectorConvRef.current = undefined;
    sdkConvRef.current = null;
  }, [open, agentId]);

  // Agents SDK: prüfen, ob schon eine Anmeldung im Cache liegt (ohne Popup)
  useEffect(() => {
    if (!open || !sdkSettings) return;
    let cancelled = false;
    loadSdk()
      .then(({ getAgentToken }) => getAgentToken(sdkSettings, false))
      .then((t) => !cancelled && setSignedIn(!!t))
      .catch(() => !cancelled && setSignedIn(false));
    return () => { cancelled = true; };
  }, [open, sdkSettings]);

  /** Anmeldung im Popup – direkt aus dem Klick heraus, damit der Browser das Popup zulässt */
  const signIn = async () => {
    if (!sdkSettings) return;
    setError(undefined);
    try {
      const { getAgentToken } = await loadSdk();
      const t = await getAgentToken(sdkSettings, true);
      setSignedIn(!!t);
    } catch (e) {
      setError(`Anmeldung fehlgeschlagen: ${(e as Error).message}`);
    }
  };

  // Nur den Chat-Bereich scrollen. scrollIntoView würde im Power-Apps-Player auch die
  // umgebende Seite verschieben – die App rutscht dann aus dem Bild (weißer Bildschirm).
  useEffect(() => {
    const box = endRef.current?.closest('.sheet-body');
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);

  // Kontext klar abgrenzen, damit der Agent weiß, worauf sich die Frage bezieht
  const withContext = (prompt: string) =>
    contextText
      ? `${prompt}\n\n---\nKontext: Ich bin Vertriebsmitarbeiter bei MODUS Consult und bearbeite gerade den folgenden Besuchsbericht. ` +
        `Beziehe dich auf diesen Besuch, ohne dass ich ihn noch einmal erklären muss.\n${contextText}\n---`
      : prompt;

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
      } else if (useSdk) {
        setThinking(true);
        const { AgentsSdkConversation: Conv } = await loadSdk();
        if (!sdkConvRef.current) sdkConvRef.current = new Conv(sdkSettings!);
        let reply;
        try {
          reply = await sdkConvRef.current.ask(withContext(payload));
        } catch (e) {
          // Abgelaufenes Token o. Ä.: einmal mit neuer Unterhaltung wiederholen
          if (!/40[13]/.test((e as Error).message)) throw e;
          sdkConvRef.current = new Conv(sdkSettings!);
          reply = await sdkConvRef.current.ask(withContext(payload));
        }
        setSignedIn(true);
        setMessages((prev) => [
          ...prev,
          ...(reply.texts.length ? reply.texts : ['(Der Agent hat keine Antwort geliefert.)']).map((t, i, all) => ({
            id: crypto.randomUUID(), from: 'bot' as const, text: t, timestamp: new Date().toISOString(),
            suggestedActions: i === all.length - 1 && reply.suggestions.length ? reply.suggestions : undefined,
          })),
        ]);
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

  const chatEnabled = useSdk || useConnector || directLine || demoChat;

  /** Vorschlag ausführen – gleicher Weg wie die Schnellfragen */
  const runPrompt = (qp: SituationPrompt) =>
    useSdk || useConnector || demoChat ? send(qp.label, qp.prompt) : directLine ? send(qp.label, withContext(qp.prompt)) : sendToM365(qp.prompt);
  const runPromptRef = useRef(runPrompt);
  useEffect(() => { runPromptRef.current = runPrompt; });

  // Direkt beim Öffnen gestellte Frage (z. B. „Aktivitäten zusammenfassen“) – erst nach der Anmeldung
  useEffect(() => {
    if (!open || !pendingPrompt || !(chatEnabled || m365) || (useSdk && signedIn !== true)) return;
    const t = window.setTimeout(() => { void runPromptRef.current(pendingPrompt); onPendingHandled?.(); }, 50);
    return () => window.clearTimeout(t);
  }, [open, pendingPrompt, chatEnabled, m365, useSdk, signedIn, onPendingHandled]);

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
      {contextText && (
        <div className="copilot-context">
          <DocumentTextRegular />
          <span><strong>Bezieht sich auf diesen Besuch</strong>{contextLabel ? ` · ${contextLabel}` : ''}</span>
        </div>
      )}
      {!chatEnabled && !m365 && !sdkSetupNeeded && (
        <Notice tone="info">
          {agent?.connectorAgentName
            ? host.inPowerApps
              ? 'Der Copilot-Studio-Connector ist noch nicht als Datenquelle in der App hinzugefügt.'
              : 'Der Agent ist verbunden, sobald die App in Power Apps läuft. Im Demo-Modus ist er nicht erreichbar.'
            : 'Dieser Agent ist noch nicht verbunden. Bitte Agent-Name, Token-Endpoint oder M365-Agent-ID in src/config/appConfig.ts eintragen.'}
        </Notice>
      )}
      {sdkSetupNeeded && <SdkSetupNotice agentName={agent!.name} variable={agent!.agentsSdk!.clientIdVariable} />}
      {useSdk && signedIn === false && (
        <Notice tone="info" title="Einmal bei MOVI anmelden" action={<Button variant="primary" onClick={signIn}>Anmelden</Button>}>
          MOVI läuft mit Ihrem Microsoft-Konto. Es öffnet sich ein kleines Anmeldefenster; danach bleibt die Anmeldung gespeichert.
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}

      {situation && situation.prompts.length > 0 && (
        <div className="situation">
          <div className="situation-head"><SparkleRegular /><div><strong>{situation.title}</strong>{situation.hint && <span>{situation.hint}</span>}</div></div>
          <div className="situation-list">
            {situation.prompts.map((qp) => (
              <button key={qp.label} type="button" className="situation-item" disabled={(!chatEnabled && !m365) || thinking} onClick={() => runPrompt(qp)}>
                <span className="info"><strong>{qp.label}</strong>{qp.description && <small>{qp.description}</small>}</span>
                <ChevronRightRegular />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="quick">
        {!situation && agent?.quickPrompts.map((qp) => (
          <button
            key={qp.label}
            type="button"
            className="chip"
            disabled={!chatEnabled && !m365}
            onClick={() => runPrompt(qp)}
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
            <Button variant="primary" icon={<SendRegular />} disabled={useSdk || useConnector || demoChat ? thinking : status !== 'ready'} onClick={() => send(input)} aria-label="Senden" />
          </div>
        </>
      )}
      </ErrorBoundary>
    </Sheet>
  );
}

/** Hinweis mit allem, was für die App-Registrierung gebraucht wird – inklusive der Redirect-URI dieser App */
function SdkSetupNotice({ agentName, variable }: { agentName: string; variable?: string }) {
  const uri = redirectUri();
  const [copied, setCopied] = useState(false);
  return (
    <Notice
      tone="warning"
      title={`${agentName}: Anmeldung noch nicht eingerichtet`}
      action={<Button size="sm" variant="secondary" onClick={() => { void navigator.clipboard?.writeText(uri).then(() => setCopied(true)); }}>{copied ? 'Kopiert' : 'URI kopieren'}</Button>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span>Dieser Agent läuft im „Microsoft Copilot harness“ und wird direkt über das Agents SDK angesprochen. Dafür fehlt noch die Client-ID der App-Registrierung{variable ? ` (Umgebungsvariable ${variable})` : ''}.</span>
        <span>Redirect-URI für die App-Registrierung (Plattform „Single-Page-Anwendung“):</span>
        <code style={{ wordBreak: 'break-all', background: 'rgba(0,0,0,.05)', padding: '6px 8px', borderRadius: 6, userSelect: 'all' }}>{uri}</code>
      </div>
    </Notice>
  );
}
