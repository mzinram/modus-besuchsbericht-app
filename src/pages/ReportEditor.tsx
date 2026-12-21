import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRegular, BotSparkleRegular, BuildingRegular, DeleteRegular, ClipboardTaskListLtrRegular,
  PersonWalkingRegular, SearchRegular, CallRegular, EditRegular, InfoRegular, CheckmarkRegular, ArrowRightRegular,
  SendRegular, SaveRegular, LightbulbFilamentRegular, SparkleRegular, CloudCheckmarkRegular, ChevronRightRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { Account, AnswerValue, Contact, CrmActivity, VisitMode, VisitReport } from '../domain/types';
import { QuestionField } from '../components/QuestionField';
import { CheckInBar } from '../components/CheckInBar';
import { CustomerOverlay } from '../components/CustomerOverlay';
import { ActivitiesStep } from '../components/ActivitiesStep';
import { itemKinds } from '../components/itemKinds';
import { clock } from '../lib/checkIn';
import { isAnswered } from '../domain/answers';
import { PhotoCapture } from '../components/PhotoCapture';
import { DictationButton } from '../components/DictationButton';
import { NavigateButton } from '../components/NavigateButton';
import { CopilotPanel, type SituationPrompt } from '../components/CopilotPanel';
import { Avatar, Badge, Button, Dialog, Field, LinkButton, Notice, Select, TextArea, TextInput, Toggle, cx, type Tone } from '../components/ui';
import { distanceKm, formatAddress, formatDistance } from '../lib/geo';
import { appConfig } from '../config/appConfig';

const reasons = appConfig.dataverse.visitReasons;
const LIMIT = { subject: 100, location: 100, agreements: 2000, nextSteps: 2000 };
const steps = [
  { title: 'Kunde & Anlass', hint: 'Wer, wann, worum' },
  { title: 'Gespräch begleiten', hint: 'Fragebogen & Notizen' },
  { title: 'Aktivitäten', hint: 'Aufgaben, Chancen, Kontakte' },
  { title: 'Ergebnis festhalten', hint: 'Vereinbarungen & Senden' },
];
/** MOVI situativ: Vorschläge passend zum aktuellen Schritt */
const stepSituations: { title: string; hint: string; cta: string; prompts: SituationPrompt[] }[] = [
  {
    title: 'Vorbereitung auf den Besuch', hint: 'MOVI hilft vor dem Termin', cta: 'Briefing, Gesprächsziele, Fragen an den Kunden',
    prompts: [
      { label: 'Briefing vor dem Termin', description: 'Was ich über den Kunden wissen sollte', prompt: 'Gib mir ein kurzes Briefing für meinen Besuch bei diesem Kunden: Wer ist der Kunde, was lief zuletzt, worauf sollte ich achten?' },
      { label: 'Gesprächsziele vorschlagen', description: 'Was ich aus dem Termin mitnehmen sollte', prompt: 'Schlage mir 3–5 konkrete Ziele für diesen Besuch vor, passend zu Thema und Gesprächsgrund.' },
      { label: 'Fragen für das Gespräch', description: 'Gute Einstiegs- und Bedarfsfragen', prompt: 'Welche Fragen sollte ich dem Kunden in diesem Gespräch stellen? Bitte gegliedert nach Einstieg, Bedarf und Abschluss.' },
    ],
  },
  {
    title: 'Während des Gesprächs', hint: 'MOVI hilft beim Mitschreiben', cta: 'Notizen ordnen, Rückfragen, Einwände',
    prompts: [
      { label: 'Notizen strukturieren', description: 'Stichpunkte sauber gliedern', prompt: 'Strukturiere meine Gesprächsnotizen und die Antworten aus dem Fragebogen übersichtlich in Stichpunkten (Ausgangslage, Bedarf, Themen, offene Punkte).' },
      { label: 'Was sollte ich noch fragen?', description: 'Lücken im Gespräch erkennen', prompt: 'Welche wichtigen Punkte habe ich in diesem Gespräch noch nicht geklärt? Schlage mir gezielte Rückfragen vor, die ich jetzt noch stellen kann.' },
      { label: 'Einwand behandeln', description: 'Argumente für typische Bedenken', prompt: 'Welche Einwände könnte der Kunde auf Basis des bisherigen Gesprächs haben, und wie kann ich jeweils kurz und überzeugend darauf antworten?' },
      { label: 'Fragebogen auswerten', description: 'Kernaussagen der Antworten', prompt: 'Werte die Antworten aus dem Fragebogen aus: Was sind die Kernaussagen, und welche Chancen ergeben sich daraus?' },
    ],
  },
  {
    title: 'Aktivitäten des Kunden', hint: 'MOVI kennt die bisherigen Aktivitäten aus dem CRM', cta: 'Aktivitäten zusammenfassen, offene Punkte, Vorschläge',
    prompts: [
      { label: 'Aktivitäten zusammenfassen', description: 'Was ist bisher beim Kunden passiert?', prompt: 'Fasse die bisherigen Aktivitäten bei diesem Kunden kurz zusammen: Was ist zuletzt passiert, welche Themen ziehen sich durch, wer war beteiligt?' },
      { label: 'Offene und überfällige Punkte', description: 'Was ist noch zu erledigen?', prompt: 'Welche Aktivitäten bei diesem Kunden sind noch offen oder überfällig? Liste sie mit Zuständigem und Fälligkeit auf und sage mir, was ich im Gespräch ansprechen sollte.' },
      { label: 'Letzte E-Mails zusammenfassen', description: 'Worum ging es in der Korrespondenz?', prompt: 'Fasse die letzten E-Mails mit diesem Kunden zusammen: Worum ging es, was wurde zugesagt, was ist offen?' },
      { label: 'Nächste Aktivitäten vorschlagen', description: 'Aufgaben für mich und den Innendienst', prompt: 'Schlage mir auf Basis dieses Besuchs und der bisherigen Aktivitäten konkrete nächste Aktivitäten vor (Aufgabe, Telefonat oder Termin), jeweils mit Betreff, Zuständigkeit (ich oder Innendienst) und Fälligkeit.' },
    ],
  },
  {
    title: 'Ergebnis festhalten', hint: 'MOVI formuliert für Sie', cta: 'Vereinbarungen, nächste Schritte, Follow-up-Mail',
    prompts: [
      { label: 'Vereinbarungen formulieren', description: 'Aus den Notizen ableiten', prompt: 'Formuliere aus meinen Notizen die getroffenen Vereinbarungen mit dem Kunden – kurz, konkret, als Stichpunkte.' },
      { label: 'Nächste Schritte vorschlagen', description: 'Wer macht was bis wann', prompt: 'Schlage auf Basis dieses Besuchsberichts konkrete nächste Schritte vor – jeweils mit Verantwortlichem und Termin.' },
      { label: 'Follow-up-Mail an den Kunden', description: 'Freundliche Zusammenfassung zum Versenden', prompt: 'Formuliere eine freundliche Follow-up-E-Mail an den Kunden zu diesem Besuch mit Dank, Zusammenfassung, Vereinbarungen und nächsten Schritten.' },
      { label: 'Bericht zusammenfassen', description: 'Kurzfassung für das CRM', prompt: 'Fasse diesen Besuchsbericht kurz und prägnant zusammen (max. 5 Sätze).' },
      { label: 'Fehlende Infos prüfen', description: 'Ist der Bericht vollständig?', prompt: 'Welche wichtigen Informationen fehlen in diesem Besuchsbericht noch? Stelle mir gezielte Rückfragen.' },
    ],
  },
];

/** HTML (E-Mails) als kurzer Klartext für den MOVI-Kontext */
const plain = (html?: string, max = 400) => {
  if (!html) return '';
  const t = /<[a-z]/i.test(html) ? new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '' : html;
  const c = t.replace(/\s+/g, ' ').trim();
  return c.length > max ? `${c.slice(0, max)}…` : c;
};

/** MOVI aus der Kundenübersicht heraus */
const customerSituation = {
  title: 'Kunde im Überblick', hint: 'MOVI kennt Stammdaten, Chancen, Tickets, Kontakte und Aktivitäten',
  prompts: [
    { label: 'Gesamtzusammenfassung des Kunden', description: 'Alles Wichtige auf einen Blick', prompt: 'Erstelle eine Gesamtzusammenfassung dieses Kunden: Wer ist der Kunde, wie ist die Geschäftsbeziehung, was läuft gerade (Verkaufschancen, Tickets, Aktivitäten), und was ist für meinen Besuch wichtig?' },
    { label: 'Chancen und Risiken', description: 'Wo liegt Potenzial, wo hakt es?', prompt: 'Welche Chancen (Up- und Cross-Selling) und welche Risiken (z. B. offene Tickets, verlorene Chancen, lange kein Kontakt) siehst du bei diesem Kunden? Bitte kurz begründen.' },
    { label: 'Gesprächsaufhänger', description: 'Womit ich ins Gespräch einsteige', prompt: 'Nenne mir 3–5 konkrete Gesprächsaufhänger für meinen Besuch bei diesem Kunden auf Basis der aktuellen Chancen, Tickets und Aktivitäten.' },
    { label: 'Service-Lage', description: 'Was ist im Service los?', prompt: 'Fasse die Service-Situation dieses Kunden zusammen: aktive Tickets, Prioritäten, wiederkehrende Themen – und was ich im Gespräch dazu sagen sollte.' },
  ] as SituationPrompt[],
};

const statusInfo: Record<VisitReport['status'], { label: string; tone: Tone }> = {
  entwurf: { label: 'Entwurf', tone: 'neutral' },
  bereit: { label: 'Wartet auf Netz', tone: 'warning' },
  synchronisiert: { label: 'Im CRM gespeichert', tone: 'success' },
  fehler: { label: 'Senden fehlgeschlagen', tone: 'danger' },
};

interface Props {
  reportId: string;
  onBack: () => void;
  onNew: (mode: VisitMode) => void;
}

export function ReportEditor({ reportId, onBack, onNew }: Props) {
  const { reports, questionnaires, accounts, accountById, saveReport, syncReport, deleteReport, online, provider, position } = useApp();
  const initial = reports.find((r) => r.id === reportId);
  const [report, setReport] = useState<VisitReport | undefined>(initial);
  const [step, setStep] = useState(initial?.accountId ? 1 : 0);
  const [showErrors, setShowErrors] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [moviPrompt, setMoviPrompt] = useState<SituationPrompt>();
  const [showCustomer, setShowCustomer] = useState(false);
  /** Kundenübersicht als MOVI-Kontext (nur für den aktuell gewählten Kunden) */
  const [customerCtx, setCustomerCtx] = useState<{ accountId?: string; text: string }>();
  const [moviMode, setMoviMode] = useState<'step' | 'customer'>('step');
  const [loadedActivities, setLoadedActivities] = useState<{ accountId?: string; list: CrmActivity[] }>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedAt, setSavedAt] = useState<string>();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [changingCustomer, setChangingCustomer] = useState(!initial?.accountId);
  const dirty = useRef(false);
  const clearMoviPrompt = useCallback(() => setMoviPrompt(undefined), []);

  const account = report?.accountId ? accountById(report.accountId) : undefined;
  // nur Aktivitäten des aktuell gewählten Kunden als MOVI-Kontext
  const customerActivities = loadedActivities?.accountId === report?.accountId ? loadedActivities?.list : undefined;
  const questionnaire = questionnaires.find((q) => q.id === report?.questionnaireId);
  const questions = useMemo(() => [...(questionnaire?.questions ?? [])].sort((a, b) => a.order - b.order), [questionnaire]);

  // Auto-Save: 1,2 s nach der letzten Änderung lokal sichern (offlinefähig)
  useEffect(() => {
    if (!report || !dirty.current) return;
    const t = setTimeout(async () => {
      await saveReport(report);
      dirty.current = false;
      setSavedAt(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
    }, 1200);
    return () => clearTimeout(t);
  }, [report, saveReport]);

  // Ansprechpartner der Firma
  useEffect(() => {
    if (!report?.accountId) return;
    let cancelled = false;
    provider.getContacts(report.accountId).then((c) => !cancelled && setContacts(c)).catch(() => !cancelled && setContacts([]));
    return () => { cancelled = true; };
  }, [provider, report?.accountId]);

  useEffect(() => { document.getElementById('scroll')?.scrollTo({ top: 0, behavior: 'smooth' }); }, [step]);

  const update = (patch: Partial<VisitReport>) => {
    dirty.current = true;
    // Ein bereits gesendeter Bericht wird durch Änderungen wieder zum Entwurf (Update beim nächsten Senden)
    setReport((r) => (r ? { ...r, ...patch, status: r.status === 'synchronisiert' || r.status === 'fehler' ? 'entwurf' : r.status, syncError: undefined } : r));
  };
  const setAnswer = (qid: string, v: AnswerValue) => update({ answers: { ...report!.answers, [qid]: v } });

  const answered = questions.filter((q) => isAnswered(report?.answers[q.id])).length;
  const missing = questions.filter((q) => q.required && !isAnswered(report?.answers[q.id]));
  const step0Missing = [!report?.accountId && 'Kunde', !report?.subject.trim() && 'Thema'].filter(Boolean) as string[];

  /** Kontext für Copilot-Agents: Bericht als lesbarer Text */
  const contextText = useMemo(() => {
    if (!report) return '';
    const lines = [
      `Kunde: ${report.accountName}${account ? ` (${formatAddress(account)})` : ''}`,
      `Thema: ${report.subject}`,
      `Datum: ${new Date(report.visitDate).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}`,
      report.location ? `Ort: ${report.location}` : null,
      report.contactName ? `Ansprechpartner: ${report.contactName}` : null,
      report.reason ? `Gesprächsgrund: ${reasons.find((r) => r.value === report.reason)?.label}` : null,
      report.initialAppointment ? 'Ersttermin: Ja' : null,
      questionnaire ? `Fragebogen: ${questionnaire.name}` : 'Spontanbesuch ohne Fragebogen',
      questionnaire?.aiInstruction ? `Hinweis für die Auswertung: ${questionnaire.aiInstruction}` : null,
      ...questions.map((q) => {
        const v = report.answers[q.id];
        return !isAnswered(v) ? null : `${q.text}: ${Array.isArray(v) ? v.join(', ') : v === true ? 'Ja' : v === false ? 'Nein' : v}`;
      }),
      report.notes ? `Gesprächsnotizen: ${report.notes}` : null,
      report.agreements ? `Vereinbarungen: ${report.agreements}` : null,
      report.nextSteps ? `Weitere Vorgehensweise: ${report.nextSteps}` : null,
      ...(customerActivities?.length
        ? [
            `Bisherige Aktivitäten des Kunden im CRM (neueste zuerst, ${Math.min(customerActivities.length, 30)} von ${customerActivities.length}):`,
            ...customerActivities.slice(0, 30).map((a) =>
              `- ${a.typeLabel} | ${a.date ? new Date(a.date).toLocaleDateString('de-DE') : 'ohne Datum'} | ${a.state} | ${a.owner ?? '–'} | ${a.subject}${a.description ? ` – ${plain(a.description)}` : ''}`),
          ]
        : []),
      ...(report.createdItems ?? []).map((c) => `Im CRM angelegt: ${itemKinds[c.kind].label} „${c.title}“${c.ownerName ? ` für ${c.ownerName}` : ''}`),
    ];
    const ctx = customerCtx?.accountId === report.accountId ? customerCtx?.text : undefined;
    return [...lines, ctx ? `\n${ctx}` : null].filter(Boolean).join('\n');
  }, [report, account, questionnaire, questions, customerActivities, customerCtx]);

  if (!report) {
    return (
      <>
        <div className="editor-nav"><Button variant="ghost" icon={<ArrowLeftRegular />} onClick={onBack}>Zur Übersicht</Button></div>
        <Notice tone="danger">Bericht nicht gefunden.</Notice>
      </>
    );
  }

  const isEmptyDraft = !report.remoteId && !report.accountId && !report.notes && Object.keys(report.answers).length === 0 && report.photos.length === 0;

  const leave = async () => {
    // Leere, nie begonnene Entwürfe nicht liegen lassen
    if (isEmptyDraft) await deleteReport(report.id);
    else if (dirty.current) await saveReport(report);
    onBack();
  };

  const startNew = async (mode: VisitMode) => {
    if (isEmptyDraft) await deleteReport(report.id);
    else await saveReport(report);
    onNew(mode);
  };

  const pickAccount = (a: Account) => {
    update({
      accountId: a.id,
      accountName: a.name,
      contactId: undefined,
      contactName: undefined,
      location: report.location || a.city,
      subject: report.subject || (report.mode === 'spontaneous' ? `Spontanbesuch ${a.name}` : `Besuch ${a.name}`),
    });
    setChangingCustomer(false);
  };

  const setMode = (mode: VisitMode) => {
    const spont = questionnaires.find((q) => q.name === 'Spontantermin');
    update(
      mode === 'spontaneous'
        ? { mode, questionnaireId: spont?.id ?? '', reason: report.reason ?? 4 }
        : { mode, questionnaireId: report.questionnaireId && report.questionnaireId !== spont?.id ? report.questionnaireId : (questionnaires.find((q) => q.id !== spont?.id)?.id ?? '') },
    );
  };

  const saveDraft = async () => {
    await saveReport(report);
    dirty.current = false;
    setSavedAt(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
  };

  const goStep = (n: number) => {
    if (n > 0 && step0Missing.length) { setShowErrors(true); setStep(0); return; }
    setStep(n);
  };

  const send = async () => {
    if (step0Missing.length) { setShowErrors(true); setStep(0); return; }
    if (missing.length) { setShowErrors(true); setStep(1); return; }
    setBusy(true);
    const ready = await saveReport({ ...report, status: 'bereit' });
    dirty.current = false;
    if (online) {
      const result = await syncReport(ready);
      setReport(result);
      setBusy(false);
      if (result.status === 'synchronisiert') onBack();
    } else {
      setBusy(false);
      onBack();
    }
  };

  const date = new Date(report.visitDate);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateValue = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const timeValue = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const setDateTime = (d: string, t: string) => {
    const next = new Date(`${d}T${t || '00:00'}`);
    if (!Number.isNaN(next.getTime())) update({ visitDate: next.toISOString() });
  };
  const status = statusInfo[report.status];
  const fill = (i: number) =>
    i === 0 ? (step0Missing.length ? 50 : 100) : i === 1 ? (questions.length ? Math.round((answered / questions.length) * 100) : report.notes ? 100 : 0) : i === 2 ? (report.createdItems?.length ? 100 : 0) : report.agreements || report.nextSteps ? 100 : 0;

  return (
    <>
      <div className="editor-nav">
        <Button variant="ghost" icon={<ArrowLeftRegular />} onClick={leave}>Zur Übersicht</Button>
        <span style={{ flex: 1 }} />
        <Button size="sm" variant="ghost" className="hide-sm" icon={<ClipboardTaskListLtrRegular />} onClick={() => startNew('questionnaire')}>Neuer Fragebogenbesuch</Button>
        <Button size="sm" variant="ghost" className="hide-sm" icon={<PersonWalkingRegular />} onClick={() => startNew('spontaneous')}>Neuer Spontanbesuch</Button>
      </div>

      <div className="editor-head">
        <div>
          {report.accountId ? (
            <button type="button" className="customer-link" onClick={() => setShowCustomer(true)} title="Kunde im Überblick">
              <h1>{report.accountName}</h1>
              <span className="customer-link-hint"><BuildingRegular /> Kunde im Überblick</span>
            </button>
          ) : (
            <h1>{report.mode === 'spontaneous' ? 'Neuer Spontanbesuch' : 'Neuer Besuch'}</h1>
          )}
          <div className="sub">
            <Badge tone={status.tone} dot>{status.label}</Badge>
            <Badge tone={report.mode === 'spontaneous' ? 'warning' : 'brand'}>{report.mode === 'spontaneous' ? 'Spontanbesuch' : 'Mit Fragebogen'}</Badge>
            {report.remoteId && <span>im CRM vorhanden</span>}
          </div>
        </div>
      </div>

      <nav className="stepper" aria-label="Schritte">
        {steps.map((s, i) => (
          <button key={s.title} type="button" className={cx('step', i === step && 'current', i < step && 'done')} style={{ ['--fill' as string]: `${fill(i)}%` }} onClick={() => goStep(i)} aria-current={i === step ? 'step' : undefined}>
            <span className="step-num">{i < step ? <CheckmarkRegular /> : i + 1}</span>
            <span className="step-text"><small>Schritt {i + 1}</small><strong>{s.title}</strong></span>
          </button>
        ))}
      </nav>

      {report.syncError && <Notice tone="danger" title="Übertragung fehlgeschlagen">{report.syncError}</Notice>}

      <div className="editor-grid">
        <div className="editor-main">
          {(report.accountId || report.checkIn) && <CheckInBar report={report} account={account} onChange={update} />}
          {step === 0 && (
            <>
              <section className="panel">
                <div className="panel-title"><span className="panel-tag">01</span><div className="grow"><h2>Kunde</h2><p>Für welche Firma ist der Besuch?</p></div></div>
                {account && !changingCustomer ? (
                  <div className="customer-card">
                    <Avatar name={account.name} size={48} tone="navy" />
                    <div className="info">
                      <strong>{account.name}</strong>
                      <span>{formatAddress(account) || 'Keine Adresse hinterlegt'}</span>
                      {position && account.latitude != null && <span>{formatDistance(distanceKm(position.latitude, position.longitude, account.latitude, account.longitude!))} entfernt</span>}
                    </div>
                    <div className="actions">
                      <NavigateButton account={account} variant="secondary" />
                      {account.phone && <LinkButton href={`tel:${account.phone}`} icon={<CallRegular />} aria-label="Anrufen" />}
                      {!report.remoteId && <Button variant="ghost" icon={<EditRegular />} onClick={() => setChangingCustomer(true)} aria-label="Kunde ändern" />}
                    </div>
                  </div>
                ) : (
                  <CustomerPicker accounts={accounts} onPick={pickAccount} invalid={showErrors && !report.accountId} onCancel={account ? () => setChangingCustomer(false) : undefined} />
                )}
              </section>

              <section className="panel">
                <div className="panel-title"><span className="panel-tag">02</span><div className="grow"><h2>Anlass</h2><p>Thema, Zeitpunkt und Gesprächspartner</p></div></div>
                <Field label="Thema" required error={showErrors && !report.subject.trim() ? 'Bitte ein Thema angeben' : undefined} counter={`${report.subject.length}/${LIMIT.subject}`}>
                  {(id) => <TextInput id={id} maxLength={LIMIT.subject} value={report.subject} placeholder="z. B. Jahresgespräch Business Central" onChange={(e) => update({ subject: e.target.value })} />}
                </Field>
                <div className="grid-3">
                  <Field label="Datum">{(id) => <TextInput id={id} type="date" value={dateValue} onChange={(e) => setDateTime(e.target.value, timeValue)} />}</Field>
                  <Field label="Uhrzeit">{(id) => <TextInput id={id} type="time" value={timeValue} onChange={(e) => setDateTime(dateValue, e.target.value)} />}</Field>
                  <Field label="Ort">{(id) => <TextInput id={id} maxLength={LIMIT.location} value={report.location ?? ''} placeholder="Vor Ort, Teams, …" onChange={(e) => update({ location: e.target.value })} />}</Field>
                </div>
                <div className="grid-2">
                  <Field label="Ansprechpartner" hint={report.accountId && contacts.length === 0 ? 'Keine aktiven Kontakte an dieser Firma' : undefined}>
                    {(id) => (
                      <Select id={id} value={report.contactId ?? ''} disabled={!report.accountId} onChange={(e) => {
                        const c = contacts.find((x) => x.id === e.target.value);
                        update({ contactId: c?.id, contactName: c?.name });
                      }}>
                        <option value="">{report.accountId ? 'Bitte wählen' : 'Erst Kunde wählen'}</option>
                        {report.contactId && !contacts.some((c) => c.id === report.contactId) && <option value={report.contactId}>{report.contactName}</option>}
                        {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{c.jobTitle ? ` · ${c.jobTitle}` : ''}</option>)}
                      </Select>
                    )}
                  </Field>
                  <Field label="Gesprächsgrund">
                    {(id) => (
                      <Select id={id} value={report.reason ?? ''} onChange={(e) => update({ reason: e.target.value ? Number(e.target.value) : undefined })}>
                        <option value="">Bitte wählen</option>
                        {reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </Select>
                    )}
                  </Field>
                </div>
                <Toggle checked={!!report.initialAppointment} onChange={(v) => update({ initialAppointment: v })} label="Ersttermin bei diesem Kunden" />
              </section>

              <section className="panel">
                <div className="panel-title"><span className="panel-tag">03</span><div className="grow"><h2>Art des Besuchs</h2><p>Mit Fragebogen oder spontan</p></div></div>
                <div className="chips">
                  <button type="button" className={cx('chip', report.mode === 'questionnaire' && 'chip-on')} onClick={() => setMode('questionnaire')}><ClipboardTaskListLtrRegular /> Mit Fragebogen</button>
                  <button type="button" className={cx('chip', report.mode === 'spontaneous' && 'chip-on')} onClick={() => setMode('spontaneous')}><PersonWalkingRegular /> Spontanbesuch</button>
                </div>
                <Field label="Fragebogen" hint={questionnaire?.description}>
                  {(id) => (
                    <Select id={id} value={report.questionnaireId} onChange={(e) => update({ questionnaireId: e.target.value })}>
                      <option value="">Ohne Fragebogen</option>
                      {questionnaires.map((q) => <option key={q.id} value={q.id}>{q.name} ({q.questions.length} Fragen)</option>)}
                    </Select>
                  )}
                </Field>
                {report.mode === 'spontaneous' && (
                  <div className="info-box"><InfoRegular /><div>Bei einem Spontanbesuch genügen Kunde, Thema und ein paar Notizen. Diktieren Sie einfach im nächsten Schritt, was besprochen wurde.</div></div>
                )}
              </section>
            </>
          )}

          {step === 1 && (
            <>
              {questionnaire && questions.length > 0 && (
                <section className="panel">
                  <div className="panel-title"><span className="panel-tag">01</span><div className="grow"><h2>{questionnaire.name}</h2><p>{questionnaire.description || 'Fragen während des Gesprächs beantworten'}</p></div></div>
                  <div className="q-progress">
                    <div className="bar"><i style={{ width: `${(answered / questions.length) * 100}%` }} /></div>
                    <span>{answered} von {questions.length} Fragen beantwortet</span>
                  </div>
                  {showErrors && missing.length > 0 && <Notice tone="warning">Bitte noch {missing.length} Pflichtfrage{missing.length > 1 ? 'n' : ''} beantworten.</Notice>}
                  {questions.map((q, i) => (
                    <QuestionField key={q.id} index={i + 1} question={q} value={report.answers[q.id]} onChange={(v) => setAnswer(q.id, v)} invalid={showErrors && missing.some((m) => m.id === q.id)} />
                  ))}
                </section>
              )}

              <section className="panel">
                <div className="panel-title">
                  <span className="panel-tag">{questionnaire ? '02' : '01'}</span>
                  <div className="grow"><h2>Gesprächsnotizen</h2><p>Tippen oder per Mikrofon diktieren</p></div>
                  <DictationButton label="Diktieren" onText={(t) => update({ notes: report.notes ? `${report.notes} ${t}` : t })} />
                </div>
                <Field label="Notizen" counter={`${report.notes.length.toLocaleString('de-DE')} Zeichen`}>
                  {(id) => <TextArea id={id} rows={8} value={report.notes} placeholder="Was wurde besprochen? Stimmung, Themen, Wettbewerb, Budget…" onChange={(e) => update({ notes: e.target.value })} />}
                </Field>
              </section>

              <section className="panel">
                <div className="panel-title"><span className="panel-tag">{questionnaire ? '03' : '02'}</span><div className="grow"><h2>Fotos</h2><p>Whiteboard, Visitenkarte, Situation vor Ort</p></div></div>
                <PhotoCapture photos={report.photos} onChange={(photos) => update({ photos })} />
              </section>
            </>
          )}

          {step === 2 && <ActivitiesStep report={report} account={account} onChange={update} onActivitiesLoaded={(list) => setLoadedActivities({ accountId: report.accountId, list })} onSummarize={() => { setMoviPrompt(stepSituations[2].prompts[0]); setCopilotOpen(true); }} />}

          {step === 3 && (
            <>
              <section className="panel">
                <div className="panel-title">
                  <span className="panel-tag">01</span>
                  <div className="grow"><h2>Ergebnis</h2><p>Was wurde vereinbart, wie geht es weiter?</p></div>
                  <Button variant="secondary" icon={<SparkleRegular />} onClick={() => setCopilotOpen(true)}>Mit MOVI formulieren</Button>
                </div>
                <Field label="Vereinbarungen" counter={`${(report.agreements ?? '').length}/${LIMIT.agreements}`} action={<DictationButton size="sm" onText={(t) => update({ agreements: (report.agreements ? `${report.agreements} ${t}` : t).slice(0, LIMIT.agreements) })} />}>
                  {(id) => <TextArea id={id} rows={4} maxLength={LIMIT.agreements} value={report.agreements ?? ''} placeholder="Zusagen, Angebote, Preise, Fristen…" onChange={(e) => update({ agreements: e.target.value })} />}
                </Field>
                <Field label="Weitere Vorgehensweise" counter={`${(report.nextSteps ?? '').length}/${LIMIT.nextSteps}`} action={<DictationButton size="sm" onText={(t) => update({ nextSteps: (report.nextSteps ? `${report.nextSteps} ${t}` : t).slice(0, LIMIT.nextSteps) })} />}>
                  {(id) => <TextArea id={id} rows={4} maxLength={LIMIT.nextSteps} value={report.nextSteps ?? ''} placeholder="Nächste Schritte, Zuständigkeiten, Folgetermin…" onChange={(e) => update({ nextSteps: e.target.value })} />}
                </Field>
                <Field label="Zusammenfassung" action={<DictationButton size="sm" onText={(t) => update({ summary: report.summary ? `${report.summary} ${t}` : t })} />}>
                  {(id) => <TextArea id={id} rows={3} value={report.summary ?? ''} placeholder="Kurzfassung für Kollegen und Management" onChange={(e) => update({ summary: e.target.value })} />}
                </Field>
                {report.aiSummary && (
                  <div className="ai-box"><strong><SparkleRegular /> KI-Zusammenfassung aus dem CRM</strong>{report.aiSummary}</div>
                )}
              </section>

              <section className="panel">
                <div className="panel-title"><span className="panel-tag">02</span><div className="grow"><h2>Prüfen & senden</h2><p>So landet der Bericht in MODUS Master</p></div></div>
                <div className="review">
                  <div><small>Kunde</small><span>{report.accountName || '–'}</span></div>
                  <div><small>Thema</small><span>{report.subject || '–'}</span></div>
                  <div><small>Termin</small><span>{date.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}{report.location ? ` · ${report.location}` : ''}</span></div>
                  <div><small>Ansprechpartner</small><span>{report.contactName || '–'}</span></div>
                  <div><small>Fragebogen</small><span>{questionnaire ? `${questionnaire.name} · ${answered}/${questions.length} beantwortet` : 'Ohne Fragebogen'}</span></div>
                  <div><small>Notizen & Fotos</small><span>{report.notes ? `${report.notes.length} Zeichen` : 'keine Notizen'} · {report.photos.length} Foto{report.photos.length === 1 ? '' : 's'}</span></div>
                </div>
                {(step0Missing.length > 0 || missing.length > 0) && (
                  <Notice tone="warning" title="Noch nicht vollständig">
                    {[...step0Missing, ...(missing.length ? [`${missing.length} Pflichtfrage(n)`] : [])].join(', ')} fehlen.
                  </Notice>
                )}
                {!online && <Notice tone="info">Sie sind offline. Der Bericht wird gespeichert und automatisch gesendet, sobald wieder Netz da ist.</Notice>}
              </section>
            </>
          )}
        </div>

        <aside className="aside">
          <div className="aside-card">
            <div className="aside-head">
              <small>Ihr Besuch</small>
              {report.accountId
                ? <button type="button" className="aside-customer" onClick={() => setShowCustomer(true)}>{report.accountName} <ChevronRightRegular /></button>
                : <strong>Kunde noch offen</strong>}
              <span>{date.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })} · {timeValue} Uhr</span>
            </div>
            <div className="aside-list">
              <div className="aside-row"><span>Thema</span><span>{report.subject || '–'}</span></div>
              <div className="aside-row"><span>Ansprechpartner</span><span>{report.contactName || '–'}</span></div>
              <div className="aside-row"><span>Gesprächsgrund</span><span>{reasons.find((r) => r.value === report.reason)?.label ?? '–'}</span></div>
              <div className="aside-row"><span>Fragebogen</span><span>{questionnaire ? `${answered}/${questions.length}` : 'ohne'}</span></div>
              <div className="aside-row"><span>Fotos</span><span>{report.photos.length}</span></div>
              <div className="aside-row"><span>Vor Ort</span><span>{report.checkIn ? `${clock(report.checkIn.at)}${report.checkOut ? `–${clock(report.checkOut.at)}` : ''}` : '–'}</span></div>
            </div>
          </div>
          <button type="button" className="copilot-cta" onClick={() => setCopilotOpen(true)}>
            <BotSparkleRegular />
            <div><strong>MOVI fragen</strong><span>{stepSituations[step]?.cta}</span></div>
            <ChevronRightRegular style={{ marginLeft: 'auto' }} />
          </button>
          <div className="tip">
            <LightbulbFilamentRegular />
            <div>
              {step === 0 && 'Tipp: Ein Termin aus dem Kalender übernimmt Kunde und Thema automatisch.'}
              {step === 1 && 'Tipp: Antworten per Chip antippen – ein zweiter Tipp nimmt die Auswahl wieder zurück.'}
              {step === 2 && 'Tipp: Aufgaben für den Innendienst über „Zuständig“ zuweisen – alles landet sofort beim Kunden im CRM.'}
              {step === 3 && 'Tipp: MOVI kann aus Ihren Notizen Vereinbarungen und nächste Schritte vorschlagen.'}
            </div>
          </div>
          {!report.remoteId && !isEmptyDraft && (
            <Button variant="ghost" icon={<DeleteRegular />} onClick={() => setConfirmDelete(true)}>Entwurf verwerfen</Button>
          )}
        </aside>
      </div>

      <div className="editor-footer">
        <Button variant="secondary" className="btn-hide-label-sm" icon={<SaveRegular />} onClick={saveDraft} aria-label="Entwurf speichern">Entwurf speichern</Button>
        <span className="saved">{savedAt ? <><CloudCheckmarkRegular /> lokal gesichert {savedAt}</> : 'Wird automatisch gesichert'}</span>
        <span className="spacer" />
        {step > 0 && <Button variant="ghost" size="lg" onClick={() => setStep(step - 1)}>Zurück</Button>}
        {step < 3 ? (
          <Button variant="primary" size="lg" icon={<ArrowRightRegular />} onClick={() => goStep(step + 1)}>Weiter</Button>
        ) : (
          <Button variant="accent" size="lg" icon={<SendRegular />} busy={busy} onClick={send}>
            {online ? (report.remoteId ? 'Änderungen senden' : 'Bericht senden') : 'Für später speichern'}
          </Button>
        )}
      </div>

      <CopilotPanel
        open={copilotOpen}
        onClose={() => { setCopilotOpen(false); setMoviPrompt(undefined); setMoviMode('step'); }}
        contextText={contextText}
        situation={moviMode === 'customer' ? customerSituation : stepSituations[step]}
        pendingPrompt={moviPrompt}
        onPendingHandled={clearMoviPrompt}
        contextLabel={[report.accountName || 'Neuer Besuch', report.subject].filter(Boolean).join(' – ')}
        contextData={{
          accountId: report.accountId,
          accountName: report.accountName,
          subject: report.subject,
          contact: report.contactName,
          reason: reasons.find((r) => r.value === report.reason)?.label,
          questionnaire: questionnaire?.name,
          aiInstruction: questionnaire?.aiInstruction,
          answers: Object.fromEntries(questions.filter((q) => isAnswered(report.answers[q.id])).map((q) => [q.text, report.answers[q.id]])),
          notes: report.notes,
          agreements: report.agreements,
          nextSteps: report.nextSteps,
        }}
        insertTargets={[
          { label: 'In Notizen', apply: (t) => update({ notes: report.notes ? `${report.notes}\n\n${t}` : t }) },
          { label: 'Als Zusammenfassung', apply: (t) => update({ summary: t }) },
          { label: 'In Vereinbarungen', apply: (t) => update({ agreements: (report.agreements ? `${report.agreements}\n${t}` : t).slice(0, LIMIT.agreements) }) },
          { label: 'In nächste Schritte', apply: (t) => update({ nextSteps: (report.nextSteps ? `${report.nextSteps}\n${t}` : t).slice(0, LIMIT.nextSteps) }) },
        ]}
      />

      {showCustomer && report.accountId && (
        <CustomerOverlay
          accountId={report.accountId}
          accountName={report.accountName}
          onClose={() => setShowCustomer(false)}
          onAskMovi={(text) => {
            setCustomerCtx({ accountId: report.accountId, text });
            setMoviMode('customer');
            setMoviPrompt(customerSituation.prompts[0]);
            setCopilotOpen(true);
          }}
        />
      )}

      <Dialog
        open={confirmDelete}
        title="Entwurf verwerfen?"
        onClose={() => setConfirmDelete(false)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Weiter bearbeiten</Button>
            <Button variant="danger" icon={<DeleteRegular />} onClick={async () => { await deleteReport(report.id); onBack(); }}>Verwerfen</Button>
          </>
        }
      >
        Der Entwurf und seine Fotos werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.
      </Dialog>
    </>
  );
}

/** Kundensuche mit Initialen-Avatar – Firmen in der Nähe zuerst */
function CustomerPicker({ accounts, onPick, invalid, onCancel }: { accounts: Account[]; onPick: (a: Account) => void; invalid?: boolean; onCancel?: () => void }) {
  const { position } = useApp();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return accounts
      .filter((a) => !s || a.name.toLowerCase().includes(s) || a.city?.toLowerCase().includes(s) || a.postalCode?.startsWith(s))
      .map((a) => ({ a, d: position && a.latitude != null ? distanceKm(position.latitude, position.longitude, a.latitude, a.longitude!) : undefined }))
      .sort((x, y) => (s ? x.a.name.localeCompare(y.a.name) : (x.d ?? 1e9) - (y.d ?? 1e9)))
      .slice(0, 40);
  }, [accounts, q, position]);

  return (
    <div className="picker">
      <Field label="Kunde suchen" required error={invalid ? 'Bitte einen Kunden wählen' : undefined} action={onCancel && <Button size="sm" variant="ghost" onClick={onCancel}>Abbrechen</Button>}>
        {(id) => (
          <div className="input-icon">
            <SearchRegular />
            <TextInput id={id} type="search" autoFocus placeholder="Name, Ort oder PLZ" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
      </Field>
      <div className="picker-list">
        {list.length === 0 && <div className="empty" style={{ padding: 20 }}>Keine Firma gefunden.</div>}
        {list.map(({ a, d }) => (
          <button key={a.id} type="button" className="picker-item" onClick={() => onPick(a)}>
            <Avatar name={a.name} size={36} tone={a.kind === 'interessent' ? 'orange' : undefined} />
            <span className="info"><strong>{a.name}</strong><span>{formatAddress(a) || a.industry || '–'}</span></span>
            {d != null && <span className="acc-dist">{formatDistance(d)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
