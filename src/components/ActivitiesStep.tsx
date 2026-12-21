import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { itemKinds } from './itemKinds';
import { SharePointOverlay } from './SharePointOverlay';
import { looksLikeHtml, sanitizeHtml } from '../lib/safeHtml';
import {
  TaskListSquareLtrRegular, CallRegular, CalendarLtrRegular,
  MailRegular, NoteRegular, ArrowClockwiseRegular, CheckmarkCircleRegular, DismissCircleRegular, CircleRegular, ChevronDownRegular, PersonRegular,
  AddRegular, SparkleRegular, DatabaseRegular, FolderOpenRegular, ChevronRightRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { Account, CreatedCrmItem, CrmActivity, CrmUser, EmailHeader, NewCrmItem, NewItemKind, VisitReport } from '../domain/types';
import { Badge, Button, EmptyState, Field, Notice, Segmented, Sheet, Spinner, TextArea, TextInput, cx } from './ui';

/** Neuanlage in zwei Gruppen: Aufgaben (Aktivitäten) und CRM-Datensätze */
const createGroups: { id: string; title: string; hint: string; icon: ReactNode; kinds: NewItemKind[] }[] = [
  { id: 'tasks', title: 'Aufgaben & Aktivitäten', hint: 'To-dos für Sie oder Kollegen, z. B. den Innendienst', icon: <TaskListSquareLtrRegular />, kinds: ['task', 'phonecall', 'appointment'] },
  { id: 'records', title: 'Datensätze', hint: 'Neue Verkaufschance, Lead oder Ansprechpartner beim Kunden', icon: <DatabaseRegular />, kinds: ['opportunity', 'lead', 'contact'] },
];

const typeIcon = (type: string) =>
  type === 'task' ? <TaskListSquareLtrRegular /> : type === 'phonecall' ? <CallRegular /> : type === 'appointment' ? <CalendarLtrRegular /> : type === 'email' ? <MailRegular /> : <NoteRegular />;

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fmtDate = (iso?: string, withTime = false) =>
  iso ? new Date(iso).toLocaleString('de-DE', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }) : '';

interface Props {
  report: VisitReport;
  account?: Account;
  onChange: (patch: Partial<VisitReport>) => void;
  /** Geladene Aktivitäten melden (Kontext für MOVI) */
  onActivitiesLoaded?: (activities: CrmActivity[]) => void;
  /** MOVI die Aktivitäten zusammenfassen lassen */
  onSummarize?: () => void;
}

type Filter = 'alle' | 'offen' | 'erledigt';

/** Schritt „Aktivitäten“: Neues für mich oder Kollegen anlegen, bisherige Aktivitäten des Kunden ansehen. */
export function ActivitiesStep({ report, account, onChange, onActivitiesLoaded, onSummarize }: Props) {
  const { provider, online } = useApp();
  const [creating, setCreating] = useState<NewItemKind>();
  const [showDocs, setShowDocs] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; items?: CrmActivity[]; error?: string }>();
  const [filter, setFilter] = useState<Filter>('alle');
  const [openId, setOpenId] = useState<string>();
  const [shown, setShown] = useState(8);
  const [reload, setReload] = useState(0);
  const created = report.createdItems ?? [];
  const onActivitiesLoadedRef = useRef(onActivitiesLoaded);
  useEffect(() => { onActivitiesLoadedRef.current = onActivitiesLoaded; });

  useEffect(() => {
    if (!report.accountId || !online) return;
    let cancelled = false;
    const key = `${report.accountId}|${reload}`;
    provider
      .getActivities(report.accountId)
      .then((items) => { if (cancelled) return; setLoaded({ key, items }); onActivitiesLoadedRef.current?.(items); })
      .catch((e: Error) => !cancelled && setLoaded({ key, error: e.message }));
    return () => { cancelled = true; };
  }, [provider, report.accountId, online, reload]);
  const current = loaded?.key === `${report.accountId}|${reload}` ? loaded : undefined;
  const activities = current?.items;
  const loadError = current?.error;

  const list = useMemo(() => (activities ?? []).filter((a) => filter === 'alle' || (filter === 'offen' ? a.state === 'offen' : a.state !== 'offen')), [activities, filter]);
  const counts = {
    alle: activities?.length ?? 0,
    offen: activities?.filter((a) => a.state === 'offen').length ?? 0,
    erledigt: activities?.filter((a) => a.state !== 'offen').length ?? 0,
  };

  const added = (item: CreatedCrmItem) => {
    onChange({ createdItems: [...created, item] });
    setCreating(undefined);
    if (item.kind === 'task' || item.kind === 'phonecall' || item.kind === 'appointment') setReload((r) => r + 1);
  };

  return (
    <>
      <button type="button" className="sp-entry" onClick={() => setShowDocs(true)} disabled={!online || !report.accountId}>
        <span className="sp-icon"><FolderOpenRegular /></span>
        <span className="info">
          <strong>Dokumente in SharePoint</strong>
          <small>{online ? `Ordner und Dateien von ${report.accountName || 'diesem Kunden'} ansehen` : 'Nur online verfügbar'}</small>
        </span>
        <ChevronRightRegular />
      </button>

      <section className="panel">
        <div className="panel-title">
          <span className="panel-tag">01</span>
          <div className="grow"><h2>Neu anlegen</h2><p>Für Sie oder Kollegen – direkt im CRM beim Kunden {report.accountName || ''}</p></div>
        </div>
        {!online && <Notice tone="info">Im Offline-Modus können keine CRM-Datensätze angelegt werden.</Notice>}
        {!report.accountId && <Notice tone="warning">Bitte zuerst in Schritt 1 den Kunden wählen.</Notice>}
        {createGroups.map((g) => (
          <div key={g.id} className={cx('create-group', `group-${g.id}`)}>
            <div className="create-group-head">
              <span className="create-group-icon">{g.icon}</span>
              <div><strong>{g.title}</strong><small>{g.hint}</small></div>
            </div>
            <div className="create-grid">
              {g.kinds.map((k) => (
                <button key={k} type="button" className={cx('create-tile', `tone-${itemKinds[k].tone}`)} disabled={!online || !report.accountId} onClick={() => setCreating(k)}>
                  <span className="create-icon">{itemKinds[k].icon}</span>
                  <span className="create-text"><strong>{itemKinds[k].label}</strong><small>{itemKinds[k].hint}</small></span>
                  <AddRegular className="create-plus" />
                </button>
              ))}
            </div>
          </div>
        ))}
        {created.length > 0 && (
          <div className="created-list">
            <span className="eyebrow">In diesem Besuch angelegt</span>
            {created.map((c) => (
              <div key={c.id} className="created-row">
                <span className={cx('act-icon', `tone-${itemKinds[c.kind].tone}`)}>{itemKinds[c.kind].icon}</span>
                <span className="info">
                  <strong>{c.title}</strong>
                  <small>{[itemKinds[c.kind].label, c.ownerName ? `für ${c.ownerName}` : 'für mich', c.date && fmtDate(c.date)].filter(Boolean).join(' · ')}</small>
                </span>
                <Badge tone="success" dot>Im CRM</Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title">
          <span className="panel-tag">02</span>
          <div className="grow"><h2>Bisherige Aktivitäten</h2><p>Was gab es zuletzt bei {report.accountName || 'diesem Kunden'}?</p></div>
          {onSummarize && (
            <button type="button" className="movi-inline" onClick={onSummarize} disabled={!activities?.length}>
              <SparkleRegular /> Mit MOVI zusammenfassen
            </button>
          )}
          <Button variant="ghost" size="sm" icon={<ArrowClockwiseRegular />} onClick={() => setReload((r) => r + 1)} disabled={!online || !report.accountId} aria-label="Aktualisieren" />
        </div>
        <Segmented
          label="Filter"
          value={filter}
          onChange={(f) => { setFilter(f); setShown(8); }}
          options={[
            { value: 'alle', label: 'Alle', count: counts.alle },
            { value: 'offen', label: 'Offen', count: counts.offen },
            { value: 'erledigt', label: 'Erledigt', count: counts.erledigt },
          ]}
        />
        {loadError && <Notice tone="danger" title="Aktivitäten konnten nicht geladen werden">{loadError}</Notice>}
        {!activities && !loadError && online && report.accountId && <Spinner label="Lade Aktivitäten…" />}
        {activities && list.length === 0 && (
          <EmptyState icon={<NoteRegular />} title="Keine Aktivitäten">{filter === 'alle' ? 'Zu diesem Kunden gibt es noch keine Aktivitäten.' : 'In dieser Auswahl ist nichts dabei.'}</EmptyState>
        )}
        <div className="act-list">
          {list.slice(0, shown).map((a) => {
            const open = openId === a.id;
            return (
              <div key={a.id} className={cx('act-row', open && 'open', a.state)}>
                <button type="button" className="act-head" onClick={() => setOpenId(open ? undefined : a.id)} aria-expanded={open}>
                  <span className="act-icon">{typeIcon(a.type)}</span>
                  <span className="info">
                    <strong>{a.subject}</strong>
                    <small>{[a.typeLabel, fmtDate(a.date), a.owner].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span className="act-state" title={a.state}>
                    {a.state === 'offen' ? <CircleRegular /> : a.state === 'erledigt' ? <CheckmarkCircleRegular /> : <DismissCircleRegular />}
                  </span>
                  <ChevronDownRegular className="act-chevron" />
                </button>
                {open && (
                  <div className="act-body">
                    {a.type === 'email' && <EmailHead emailId={a.id} subject={a.subject} />}
                    {a.description?.trim() ? (
                      looksLikeHtml(a.description) ? <div className="act-html" dangerouslySetInnerHTML={{ __html: sanitizeHtml(a.description) }} /> : <p>{a.description.trim()}</p>
                    ) : <p className="muted">Keine Beschreibung hinterlegt.</p>}
                    <small>Status: {a.state === 'offen' ? 'Offen' : a.state === 'erledigt' ? 'Erledigt' : 'Abgebrochen'}{a.date ? ` · ${fmtDate(a.date, true)}` : ''}</small>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {list.length > shown && <Button variant="secondary" onClick={() => setShown((n) => n + 10)}>Weitere {Math.min(10, list.length - shown)} anzeigen</Button>}
      </section>

      {showDocs && report.accountId && <SharePointOverlay accountId={report.accountId} accountName={report.accountName} onClose={() => setShowDocs(false)} />}

      {creating && (
        <CreateItemSheet kind={creating} report={report} account={account} onClose={() => setCreating(undefined)} onCreated={added} />
      )}
    </>
  );
}

/** Formular für einen neuen Datensatz – nur die wichtigsten Felder */
function CreateItemSheet({ kind, report, account, onClose, onCreated }: { kind: NewItemKind; report: VisitReport; account?: Account; onClose: () => void; onCreated: (c: CreatedCrmItem) => void }) {
  const { provider } = useApp();
  const meta = itemKinds[kind];
  const [f, setF] = useState(() => ({
    subject:
      kind === 'task' ? `Nachfassen: ${report.accountName}` :
      kind === 'phonecall' ? `Rückruf ${report.accountName}` :
      kind === 'appointment' ? `Folgetermin ${report.accountName}` :
      kind === 'opportunity' ? `${report.accountName}: ` :
      kind === 'lead' ? `Interesse ${report.accountName}` : '',
    description: report.subject ? `Aus Besuch „${report.subject}“` : '',
    date: isoDate(new Date(Date.now() + (kind === 'opportunity' ? 90 : 1) * 86400000)),
    from: '10:00',
    to: '11:00',
    location: account?.city ?? '',
    phone: account?.phone ?? '',
    email: '',
    firstName: '',
    lastName: '',
    jobTitle: '',
    value: '',
  }));
  const [owner, setOwner] = useState<CrmUser>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const needsSubject = kind !== 'contact';
  const needsName = kind === 'contact' || kind === 'lead';
  const canOwner = kind !== 'contact';
  const valid = (!needsSubject || f.subject.trim()) && (!needsName || f.lastName.trim());

  const save = async () => {
    if (!valid) { setError(needsName && !f.lastName.trim() ? 'Bitte einen Nachnamen angeben.' : 'Bitte einen Betreff angeben.'); return; }
    setBusy(true);
    setError(undefined);
    const at = (t: string) => new Date(`${f.date}T${t}`).toISOString();
    const item: NewCrmItem = {
      kind,
      accountId: report.accountId,
      accountName: report.accountName,
      subject: f.subject.trim() || undefined,
      description: f.description.trim() || undefined,
      ownerId: owner?.id,
      ownerName: owner?.name,
      ...(kind === 'task' || kind === 'phonecall' ? { start: at('12:00') } : {}),
      ...(kind === 'appointment' ? { start: at(f.from), end: at(f.to), location: f.location || undefined } : {}),
      ...(kind === 'phonecall' || kind === 'lead' || kind === 'contact' ? { phone: f.phone || undefined } : {}),
      ...(kind === 'lead' || kind === 'contact' ? { firstName: f.firstName || undefined, lastName: f.lastName || undefined, jobTitle: f.jobTitle || undefined, email: f.email || undefined } : {}),
      ...(kind === 'opportunity' ? { estimatedValue: f.value ? Number(f.value.replace(/\./g, '').replace(',', '.')) : undefined, closeDate: f.date } : {}),
    };
    try {
      onCreated(await provider.createCrmItem(item));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={<>{meta.icon} {meta.label} anlegen</>} subtitle={`Bezug: ${report.accountName}`}>
      <div className="create-form">
        {needsSubject && (
          <Field label={kind === 'opportunity' ? 'Thema' : 'Betreff'} required>
            {(id) => <TextInput id={id} value={f.subject} onChange={set('subject')} autoFocus />}
          </Field>
        )}
        {needsName && (
          <div className="form-row">
            <Field label="Vorname">{(id) => <TextInput id={id} value={f.firstName} onChange={set('firstName')} autoFocus={kind === 'contact'} />}</Field>
            <Field label="Nachname" required>{(id) => <TextInput id={id} value={f.lastName} onChange={set('lastName')} />}</Field>
          </div>
        )}
        {needsName && (
          <div className="form-row">
            <Field label="Position">{(id) => <TextInput id={id} value={f.jobTitle} onChange={set('jobTitle')} />}</Field>
            <Field label="E-Mail">{(id) => <TextInput id={id} type="email" value={f.email} onChange={set('email')} />}</Field>
          </div>
        )}
        {(kind === 'phonecall' || needsName) && (
          <Field label="Telefon">{(id) => <TextInput id={id} type="tel" value={f.phone} onChange={set('phone')} />}</Field>
        )}
        {(kind === 'task' || kind === 'phonecall' || kind === 'appointment' || kind === 'opportunity') && (
          <div className="form-row">
            <Field label={kind === 'appointment' ? 'Datum' : kind === 'opportunity' ? 'Abschluss bis' : 'Fällig am'}>
              {(id) => <TextInput id={id} type="date" value={f.date} onChange={set('date')} />}
            </Field>
            {kind === 'appointment' && <Field label="Von">{(id) => <TextInput id={id} type="time" value={f.from} onChange={set('from')} />}</Field>}
            {kind === 'appointment' && <Field label="Bis">{(id) => <TextInput id={id} type="time" value={f.to} onChange={set('to')} />}</Field>}
            {kind === 'opportunity' && <Field label="Geschätzter Umsatz (€)">{(id) => <TextInput id={id} inputMode="decimal" value={f.value} onChange={set('value')} placeholder="z. B. 25.000" />}</Field>}
          </div>
        )}
        {kind === 'appointment' && <Field label="Ort">{(id) => <TextInput id={id} value={f.location} onChange={set('location')} />}</Field>}
        {canOwner && <OwnerPicker value={owner} onChange={setOwner} />}
        {kind !== 'contact' && (
          <Field label="Beschreibung">{(id) => <TextArea id={id} rows={3} value={f.description} onChange={set('description')} />}</Field>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="create-actions">
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" icon={meta.icon} busy={busy} onClick={save}>{meta.label} anlegen</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** „Zuständig“: ich oder ein Kollege aus dem CRM */
function OwnerPicker({ value, onChange }: { value?: CrmUser; onChange: (u?: CrmUser) => void }) {
  const { provider } = useApp();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; users: CrmUser[] }>();
  const term = q.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      provider.searchUsers(term).then((users) => !cancelled && setFound({ q: term, users })).catch(() => !cancelled && setFound({ q: term, users: [] }));
    }, 300);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [provider, term]);
  const results = term.length >= 2 && found?.q === term ? found.users : [];
  const searching = term.length >= 2 && found?.q !== term;

  return (
    <Field label="Zuständig" hint="Leer lassen = Sie selbst. Für Kollegen, z. B. den Innendienst, Namen suchen.">
      {(id) =>
        value ? (
          <div className="owner-chip">
            <PersonRegular /><span><strong>{value.name}</strong>{value.title ? ` · ${value.title}` : ''}</span>
            <Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>Ändern</Button>
          </div>
        ) : (
          <div className="owner-search">
            <TextInput id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ich – oder Kollegen suchen…" />
            {searching && <small className="muted">Suche…</small>}
            {results.length > 0 && (
              <div className="owner-results">
                {results.map((u) => (
                  <button key={u.id} type="button" onClick={() => { onChange(u); setQ(''); }}>
                    <PersonRegular /><span><strong>{u.name}</strong><small>{[u.title, u.email].filter(Boolean).join(' · ')}</small></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      }
    </Field>
  );
}

/** Kopfzeilen einer E-Mail (Von, An, Gesendet, Betreff) – wird beim Aufklappen nachgeladen */
function EmailHead({ emailId, subject }: { emailId: string; subject: string }) {
  const { provider } = useApp();
  const [h, setH] = useState<EmailHeader | null>();
  useEffect(() => {
    let cancelled = false;
    provider.getEmailHeader(emailId).then((r) => !cancelled && setH(r)).catch(() => !cancelled && setH(null));
    return () => { cancelled = true; };
  }, [provider, emailId]);
  if (h === undefined) return <div className="mail-head"><Spinner size="sm" label="Lade Kopfzeilen…" /></div>;
  const rows: [string, ReactNode][] = [
    ['Von', h?.from ? <>{h.from}{h.fromAddress && <span className="muted"> &lt;{h.fromAddress}&gt;</span>}</> : '–'],
    ['An', h?.to || '–'],
    ['Gesendet', h?.sentAt ? fmtDate(h.sentAt, true) : '–'],
    ['Betreff', subject],
  ];
  return (
    <div className="mail-head">
      <dl>
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {h && (h.direction || !!h.attachments) && (
        <div className="mail-tags">
          {h.direction && <Badge tone={h.direction === 'eingehend' ? 'info' : 'brand'}>{h.direction === 'eingehend' ? 'Eingehend' : 'Ausgehend'}</Badge>}
          {!!h.attachments && <Badge>{h.attachments} Anhang{h.attachments > 1 ? 'e' : ''}</Badge>}
        </div>
      )}
    </div>
  );
}
