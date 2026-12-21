import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, Caption1, Dropdown, Field, Input, MessageBar, MessageBarBody, Option, Subtitle1, Subtitle2,
  Textarea, Spinner, Badge, Switch, Dialog, DialogSurface, DialogBody, DialogTitle, DialogActions, DialogContent,
} from '@fluentui/react-components';
import {
  ArrowLeftRegular, BotSparkleRegular, CheckmarkCircleRegular, LocationCheckmarkRegular, SaveRegular, DeleteRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { AnswerValue, VisitReport } from '../domain/types';
import { QuestionField } from '../components/QuestionField';
import { PhotoCapture } from '../components/PhotoCapture';
import { DictationButton } from '../components/DictationButton';
import { NavigateButton } from '../components/NavigateButton';
import { CopilotPanel } from '../components/CopilotPanel';
import { formatAddress } from '../lib/geo';
import { appConfig } from '../config/appConfig';

const reasons = appConfig.dataverse.visitReasons;

interface Props {
  reportId: string;
  onBack: () => void;
}

export function ReportEditor({ reportId, onBack }: Props) {
  const { reports, questionnaires, accountById, saveReport, syncReport, deleteReport, locate, online } = useApp();
  const initial = reports.find((r) => r.id === reportId);
  const [report, setReport] = useState<VisitReport | undefined>(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedAt, setSavedAt] = useState<string>();
  const dirty = useRef(false);

  const account = report ? accountById(report.accountId) : undefined;
  const questionnaire = questionnaires.find((q) => q.id === report?.questionnaireId);
  const readOnly = report?.status === 'synchronisiert';

  // Auto-Save: alle 1,5 s nach der letzten Änderung lokal sichern
  useEffect(() => {
    if (!report || !dirty.current) return;
    const t = setTimeout(async () => {
      await saveReport(report);
      dirty.current = false;
      setSavedAt(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
    }, 1500);
    return () => clearTimeout(t);
  }, [report, saveReport]);

  const update = (patch: Partial<VisitReport>) => {
    dirty.current = true;
    setReport((r) => (r ? { ...r, ...patch } : r));
  };
  const setAnswer = (qid: string, v: AnswerValue) => update({ answers: { ...report!.answers, [qid]: v } });

  const missing = useMemo(
    () =>
      questionnaire?.questions.filter((q) => {
        const v = report?.answers[q.id];
        return q.required && (v == null || v === '' || (Array.isArray(v) && v.length === 0));
      }) ?? [],
    [questionnaire, report],
  );

  /** Kontext für Copilot-Agents: Bericht als lesbarer Text */
  const contextText = useMemo(() => {
    if (!report) return '';
    const lines = [
      `Kunde: ${report.accountName}${account ? ` (${formatAddress(account)})` : ''}`,
      `Betreff: ${report.subject}`,
      `Datum: ${new Date(report.visitDate).toLocaleDateString('de-DE')}`,
      report.reason ? `Gesprächsgrund: ${reasons.find((r) => r.value === report.reason)?.label}` : null,
      report.initialAppointment ? 'Ersttermin: Ja' : null,
      questionnaire ? `Fragebogen: ${questionnaire.name}` : null,
      questionnaire?.aiInstruction ? `Hinweis für die Auswertung: ${questionnaire.aiInstruction}` : null,
      ...(questionnaire?.questions.map((q) => {
        const v = report.answers[q.id];
        return v == null || v === '' ? null : `${q.text}: ${Array.isArray(v) ? v.join(', ') : v === true ? 'Ja' : v === false ? 'Nein' : v}`;
      }) ?? []),
      report.notes ? `Gesprächsnotizen: ${report.notes}` : null,
      report.nextSteps ? `Weitere Vorgehensweise: ${report.nextSteps}` : null,
    ];
    return lines.filter(Boolean).join('\n');
  }, [report, account, questionnaire]);

  if (!report) {
    return (
      <div className="page">
        <Button icon={<ArrowLeftRegular />} onClick={onBack}>Zurück</Button>
        <MessageBar intent="error"><MessageBarBody>Bericht nicht gefunden.</MessageBarBody></MessageBar>
      </div>
    );
  }

  const checkIn = async () => {
    const p = await locate();
    if (p) update({ checkIn: { at: new Date().toISOString(), latitude: p.latitude, longitude: p.longitude } });
  };

  const saveAndBack = async () => {
    await saveReport(report);
    onBack();
  };

  const complete = async () => {
    if (missing.length) {
      setShowErrors(true);
      document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy(true);
    const ready = await saveReport({ ...report, status: 'bereit' });
    if (online) await syncReport(ready);
    setBusy(false);
    onBack();
  };

  return (
    <div className="page editor">
      <div className="editor-top">
        <Button appearance="subtle" icon={<ArrowLeftRegular />} onClick={saveAndBack} aria-label="Zurück" />
        <div className="editor-title">
          <Subtitle1>{report.accountName}</Subtitle1>
          <Caption1 className="muted">
            {account ? formatAddress(account) : ''}
            {savedAt && ` · gespeichert ${savedAt}`}
          </Caption1>
        </div>
        <Button appearance="primary" shape="circular" icon={<BotSparkleRegular />} onClick={() => setCopilotOpen(true)}>Copilot</Button>
      </div>

      <div className="editor-actions">
        {account && <NavigateButton account={account} />}
        <Button icon={<LocationCheckmarkRegular />} onClick={checkIn} disabled={readOnly}>
          {report.checkIn ? `Eingecheckt ${new Date(report.checkIn.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'Check-in'}
        </Button>
        {report.status !== 'entwurf' && <Badge appearance="tint" color={report.status === 'synchronisiert' ? 'success' : report.status === 'fehler' ? 'danger' : 'warning'}>{report.status}</Badge>}
      </div>

      {report.syncError && <MessageBar intent="error"><MessageBarBody>Übertragung fehlgeschlagen: {report.syncError}</MessageBarBody></MessageBar>}
      {showErrors && missing.length > 0 && (
        <MessageBar intent="warning"><MessageBarBody>Bitte noch {missing.length} Pflichtfeld(er) ausfüllen.</MessageBarBody></MessageBar>
      )}

      <fieldset disabled={readOnly} className="editor-form">
        <section className="form-section">
          <Field label="Betreff">
            <Input value={report.subject} onChange={(_, d) => update({ subject: d.value })} />
          </Field>
          <div className="two-col">
            <Field label="Besuchsdatum">
              <Input type="datetime-local" value={toLocalInput(report.visitDate)} onChange={(_, d) => update({ visitDate: new Date(d.value).toISOString() })} />
            </Field>
            <Field label="Fragebogen">
              <Dropdown
                value={questionnaire?.name ?? ''}
                selectedOptions={[report.questionnaireId]}
                onOptionSelect={(_, d) => d.optionValue && update({ questionnaireId: d.optionValue })}
              >
                {questionnaires.map((q) => <Option key={q.id} value={q.id}>{q.name}</Option>)}
              </Dropdown>
            </Field>
          </div>
          <div className="two-col">
            <Field label="Gesprächsgrund">
              <Dropdown
                placeholder="Bitte wählen"
                value={reasons.find((r) => r.value === report.reason)?.label ?? ''}
                selectedOptions={report.reason ? [String(report.reason)] : []}
                onOptionSelect={(_, d) => update({ reason: Number(d.optionValue) })}
              >
                {reasons.map((r) => <Option key={r.value} value={String(r.value)}>{r.label}</Option>)}
              </Dropdown>
            </Field>
            <Field label="Ersttermin">
              <Switch checked={!!report.initialAppointment} label={report.initialAppointment ? 'Ja' : 'Nein'} onChange={(_, d) => update({ initialAppointment: d.checked })} />
            </Field>
          </div>
        </section>

        {questionnaire && (
          <section className="form-section">
            <Subtitle2>{questionnaire.name}</Subtitle2>
            {questionnaire.description && <Caption1 className="muted">{questionnaire.description}</Caption1>}
            {[...questionnaire.questions].sort((a, b) => a.order - b.order).map((q) => (
              <QuestionField
                key={q.id}
                question={q}
                value={report.answers[q.id]}
                onChange={(v) => setAnswer(q.id, v)}
                invalid={showErrors && missing.some((m) => m.id === q.id)}
              />
            ))}
          </section>
        )}

        <section className="form-section">
          <div className="section-head">
            <Subtitle2>Gesprächsnotizen</Subtitle2>
            <DictationButton onText={(t) => update({ notes: report.notes ? `${report.notes} ${t}` : t })} />
          </div>
          <Textarea
            rows={6}
            resize="vertical"
            placeholder="Tippen oder per Mikrofon diktieren…"
            value={report.notes}
            onChange={(_, d) => update({ notes: d.value })}
          />
        </section>

        <section className="form-section">
          <div className="section-head">
            <Subtitle2>Weitere Vorgehensweise</Subtitle2>
            <DictationButton onText={(t) => update({ nextSteps: report.nextSteps ? `${report.nextSteps} ${t}` : t })} />
          </div>
          <Textarea
            rows={3}
            resize="vertical"
            placeholder="Nächste Schritte, Zuständigkeiten, Termine…"
            value={report.nextSteps ?? ''}
            onChange={(_, d) => update({ nextSteps: d.value })}
          />
        </section>

        <section className="form-section">
          <Subtitle2>Fotos</Subtitle2>
          <PhotoCapture photos={report.photos} onChange={(photos) => update({ photos })} />
        </section>
      </fieldset>

      <div className="editor-footer">
        <Button appearance="subtle" icon={<DeleteRegular />} onClick={() => setConfirmDelete(true)} aria-label="Löschen" />
        <Button icon={<SaveRegular />} onClick={saveAndBack}>Speichern</Button>
        {!readOnly && (
          <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <CheckmarkCircleRegular />} disabled={busy} onClick={complete}>
            {online ? 'Senden' : 'Abschließen'}
          </Button>
        )}
      </div>

      <CopilotPanel
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        contextText={contextText}
        contextData={{
          accountId: report.accountId,
          accountName: report.accountName,
          subject: report.subject,
          reason: reasons.find((r) => r.value === report.reason)?.label,
          questionnaire: questionnaire?.name,
          aiInstruction: questionnaire?.aiInstruction,
          answers: Object.fromEntries(
            (questionnaire?.questions ?? []).filter((q) => report.answers[q.id] != null).map((q) => [q.text, report.answers[q.id]]),
          ),
          notes: report.notes,
          nextSteps: report.nextSteps,
        }}
        onInsert={(t) => update({ notes: report.notes ? `${report.notes}\n\n${t}` : t })}
      />

      <Dialog open={confirmDelete} onOpenChange={(_, d) => setConfirmDelete(d.open)}>
        <DialogSurface>
          <DialogBody>
            <DialogTitle>Bericht löschen?</DialogTitle>
            <DialogContent>Der lokale Bericht wird vom Gerät entfernt. Bereits übertragene Daten in Dataverse bleiben erhalten.</DialogContent>
            <DialogActions>
              <Button onClick={() => setConfirmDelete(false)}>Abbrechen</Button>
              <Button appearance="primary" onClick={async () => { await deleteReport(report.id); onBack(); }}>Löschen</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
