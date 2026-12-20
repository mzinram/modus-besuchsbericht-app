/**
 * Schlanker Direct-Line-Client für Copilot Studio Agents (REST + Polling, ohne WebSocket –
 * WebSockets werden in manchen Hosts/Proxys nicht unterstützt).
 *
 * Ablauf:
 * 1. Token vom Copilot-Studio-Token-Endpoint holen
 * 2. Regionalen Direct-Line-Endpunkt ermitteln
 * 3. Unterhaltung starten, Nachrichten senden, Antworten pollen
 *
 * CSP-Hinweis: Die Hosts des Token-Endpoints (*.environment.api.powerplatform.com) und
 * directline.botframework.com (bzw. regional) müssen unter connect-src freigegeben sein.
 */

export interface ChatMessage {
  id: string;
  from: 'user' | 'bot';
  text: string;
  timestamp: string;
  suggestedActions?: string[];
}

interface Activity {
  id: string;
  type: string;
  from: { id: string; role?: string };
  text?: string;
  timestamp: string;
  suggestedActions?: { actions: { title: string; value?: string }[] };
  attachments?: { contentType: string; content?: { body?: { text?: string }[] } }[];
}

const USER_ID = `dl_${crypto.randomUUID()}`;

function activityText(a: Activity): string {
  if (a.text) return a.text;
  // Adaptive Cards: Textblöcke extrahieren
  const texts = a.attachments?.flatMap((att) => att.content?.body?.map((b) => b.text).filter(Boolean) ?? []) ?? [];
  return texts.join('\n');
}

export class CopilotStudioConversation {
  private token = '';
  private domain = 'https://directline.botframework.com/v3/directline';
  private conversationId = '';
  private watermark?: string;
  private polling = false;
  private seen = new Set<string>();

  private tokenEndpoint: string;
  private onMessage: (m: ChatMessage) => void;

  constructor(tokenEndpoint: string, onMessage: (m: ChatMessage) => void) {
    this.tokenEndpoint = tokenEndpoint;
    this.onMessage = onMessage;
  }

  /** Name des Events, mit dem der Berichtskontext an den Agent geht (Trigger "Ereignis empfangen" in Copilot Studio) */
  static readonly CONTEXT_EVENT = 'besuchsbericht.kontext';

  async start(userName?: string, context?: Record<string, unknown>) {
    const base = new URL(this.tokenEndpoint);
    const apiVersion = base.searchParams.get('api-version') ?? '2022-03-01-preview';

    // Regionalen Direct-Line-Endpunkt ermitteln (Copilot Studio Best Practice)
    try {
      const settingsUrl = new URL(base.href.replace('/directline/token', '/regionalchannelsettings'));
      settingsUrl.searchParams.set('api-version', apiVersion);
      const s = await fetch(settingsUrl.href).then((r) => (r.ok ? r.json() : null));
      const dl = s?.channelUrlsById?.directline;
      if (dl) this.domain = `${dl.replace(/\/$/, '')}/v3/directline`;
    } catch {
      /* Standard-Endpunkt verwenden */
    }

    const tokenRes = await fetch(this.tokenEndpoint);
    if (!tokenRes.ok) throw new Error(`Token konnte nicht geladen werden (${tokenRes.status})`);
    this.token = (await tokenRes.json()).token;

    const conv = await this.api('POST', '/conversations');
    this.conversationId = conv.conversationId;
    this.token = conv.token ?? this.token;

    // Begrüßung des Agents auslösen
    await this.post({ type: 'event', name: 'startConversation', from: { id: USER_ID, name: userName }, locale: 'de-DE' });
    if (context) await this.setContext(context);
    this.polling = true;
    void this.poll();
  }

  async send(text: string, context?: Record<string, unknown>) {
    await this.post({
      type: 'message',
      from: { id: USER_ID },
      text,
      locale: 'de-DE',
      channelData: context ? { besuchsbericht: context } : undefined,
    });
  }

  /** Übergibt den aktuellen Besuchsbericht als strukturiertes Event (System.Activity.Value im Agent). */
  async setContext(context: Record<string, unknown>) {
    await this.post({ type: 'event', name: CopilotStudioConversation.CONTEXT_EVENT, from: { id: USER_ID }, value: context, locale: 'de-DE' });
  }

  stop() {
    this.polling = false;
  }

  private async post(activity: Record<string, unknown>) {
    await this.api('POST', `/conversations/${this.conversationId}/activities`, activity);
  }

  private async poll() {
    while (this.polling) {
      try {
        const q = this.watermark ? `?watermark=${this.watermark}` : '';
        const res = await this.api('GET', `/conversations/${this.conversationId}/activities${q}`);
        this.watermark = res.watermark;
        for (const a of res.activities as Activity[]) {
          if (this.seen.has(a.id) || a.type !== 'message' || a.from.id === USER_ID) continue;
          this.seen.add(a.id);
          this.onMessage({
            id: a.id,
            from: 'bot',
            text: activityText(a),
            timestamp: a.timestamp,
            suggestedActions: a.suggestedActions?.actions.map((x) => x.title),
          });
        }
      } catch {
        /* kurzzeitige Netzfehler ignorieren */
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  }

  private async api(method: string, path: string, body?: unknown) {
    const res = await fetch(this.domain + path, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`Direct Line ${res.status}`);
    return res.status === 204 ? {} : res.json();
  }
}
