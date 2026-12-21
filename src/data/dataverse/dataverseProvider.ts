import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import type { DataProvider } from '../provider';
import type { Account, AnswerValue, PlannedVisit, Question, Questionnaire, VisitReport } from '../../domain/types';
import { appConfig } from '../../config/appConfig';
import { boundingBox } from '../../lib/geo';
import { dataSourcesInfo } from './dataSourcesInfo';

type Row = Record<string, unknown>;

const cfg = appConfig.dataverse;
const client = () => getClient(dataSourcesInfo);
const FORMATTED = '@OData.Community.Display.V1.FormattedValue';
const LOOKUP_TYPE = '@Microsoft.Dynamics.CRM.lookuplogicalname';

async function unwrap<T>(p: Promise<IOperationResult<T>>): Promise<T> {
  const res = await p;
  if (!res.success) {
    const e = res.error as { message?: string } | undefined;
    throw new Error(e?.message ?? 'Dataverse-Aufruf fehlgeschlagen');
  }
  return res.data;
}

const num = (v: unknown) => (typeof v === 'number' ? v : v == null || v === '' ? undefined : Number(v));
const str = (v: unknown) => (v == null || v === '' ? undefined : String(v));
const bind = (entitySet: string, id: string) => `/${entitySet}(${id})`;

function toAccount(r: Row): Account {
  const a = cfg.accounts;
  return {
    id: String(r[a.id]),
    name: String(r[a.name] ?? ''),
    street: str(r[a.street]),
    postalCode: str(r[a.postalCode]),
    city: str(r[a.city]),
    latitude: num(r[a.latitude]),
    longitude: num(r[a.longitude]),
    phone: str(r[a.phone]),
    industry: str(r[`${a.industry}${FORMATTED}`] ?? r[a.industry]),
    kind: 'kunde',
  };
}

const accountSelect = Object.entries(cfg.accounts)
  .filter(([k]) => k !== 'dataSource')
  .map(([, v]) => v);

/** Antwortwert der App → Text in modus_antwort */
function answerToText(q: Question | undefined, v: AnswerValue): string {
  if (Array.isArray(v)) return v.join('; ');
  if (typeof v === 'boolean') return v ? 'Ja' : 'Nein';
  if (q?.type === 'rating' && typeof v === 'number') return `${v} von 5`;
  return String(v);
}

export const dataverseProvider: DataProvider = {
  mode: 'dataverse',

  async getAccounts() {
    const rows = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>(cfg.accounts.dataSource, {
        select: accountSelect,
        filter: 'statecode eq 0',
        orderBy: [`${cfg.accounts.name} asc`],
        top: 1000,
      }),
    );
    return rows.map(toAccount);
  },

  async getAccountsInArea(lat, lng, radiusKm) {
    const b = boundingBox(lat, lng, radiusKm);
    const a = cfg.accounts;
    const rows = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>(a.dataSource, {
        select: accountSelect,
        filter:
          `statecode eq 0 and ${a.latitude} ge ${b.minLat} and ${a.latitude} le ${b.maxLat}` +
          ` and ${a.longitude} ge ${b.minLng} and ${a.longitude} le ${b.maxLng}`,
        top: 250,
      }),
    );
    return rows.map(toAccount);
  },

  /** Termine (appointments) von heute bis in 14 Tagen, deren "Bezug" eine Firma ist */
  async getPlannedVisits() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 15);
    const rows = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>(cfg.appointments.dataSource, {
        select: ['activityid', 'subject', 'scheduledstart', '_regardingobjectid_value'],
        filter: `scheduledstart ge ${start.toISOString()} and scheduledstart lt ${end.toISOString()} and statecode ne 2`,
        orderBy: ['scheduledstart asc'],
        top: 100,
      }),
    );
    // Fehlt die Typ-Annotation, entscheidet später die Zuordnung zur Firmenliste
    return rows
      .filter((r) => r._regardingobjectid_value && (r[`_regardingobjectid_value${LOOKUP_TYPE}`] ?? 'account') === 'account')
      .map<PlannedVisit>((r) => ({
        id: String(r.activityid),
        accountId: String(r._regardingobjectid_value),
        start: String(r.scheduledstart),
        subject: String(r.subject ?? ''),
      }));
  },

  /** Aktueller Wert hat Vorrang vor dem Standardwert der Definition */
  async getEnvironmentVariable(schemaName) {
    const safe = schemaName.replace(/'/g, "''");
    const defs = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>('environmentvariabledefinitions', {
        select: ['environmentvariabledefinitionid', 'defaultvalue'],
        filter: `schemaname eq '${safe}'`,
        top: 1,
      }),
    );
    const def = defs[0];
    if (!def) return undefined;
    const values = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>('environmentvariablevalues', {
        select: ['value'],
        filter: `_environmentvariabledefinitionid_value eq ${String(def.environmentvariabledefinitionid)}`,
        top: 1,
      }),
    );
    return str(values[0]?.value) ?? str(def.defaultvalue);
  },

  async getQuestionnaires() {
    const q = cfg.questionnaire;
    const f = cfg.question;
    const [qRows, fRows] = await Promise.all([
      unwrap(
        client().retrieveMultipleRecordsAsync<Row>(q.dataSource, {
          select: [q.id, q.name, q.description, q.aiInstruction],
          filter: 'statecode eq 0',
          orderBy: [`${q.name} asc`],
        }),
      ),
      unwrap(
        client().retrieveMultipleRecordsAsync<Row>(f.dataSource, {
          select: [f.id, f.text, f.type, f.options, f.required, f.order, f.helpText, f.questionnaire],
          filter: 'statecode eq 0',
          orderBy: [`${f.order} asc`],
        }),
      ),
    ]);
    return qRows.map<Questionnaire>((qr) => {
      const qid = String(qr[q.id]);
      const questions = fRows
        .filter((fr) => String(fr[f.questionnaire]) === qid)
        .map<Question>((fr, i) => ({
          id: String(fr[f.id]),
          text: String(fr[f.text] ?? ''),
          type: cfg.questionTypes[num(fr[f.type]) ?? -1] ?? 'longtext',
          options: str(fr[f.options])?.split(/[;\n]/).map((o) => o.trim()).filter(Boolean),
          required: Boolean(fr[f.required]),
          order: num(fr[f.order]) ?? i,
          helpText: str(fr[f.helpText]),
        }));
      return {
        id: qid,
        name: String(qr[q.name] ?? ''),
        description: str(qr[q.description]),
        aiInstruction: str(qr[q.aiInstruction]),
        questions,
      };
    });
  },

  async submitReport(report: VisitReport) {
    const v = cfg.visitReport;
    const ans = cfg.answer;

    const record: Row = {
      [v.subject]: report.subject,
      [v.visitDate]: report.visitDate,
      [v.notes]: report.notes,
      [`${v.accountNav}@odata.bind`]: bind(v.accountEntitySet, report.accountId),
    };
    if (report.questionnaireId) record[`${v.questionnaireNav}@odata.bind`] = bind(v.questionnaireEntitySet, report.questionnaireId);
    if (report.appointmentId) record[`${v.appointmentNav}@odata.bind`] = bind(v.appointmentEntitySet, report.appointmentId);
    if (report.reason != null) record[v.reason] = report.reason;
    if (report.initialAppointment != null) record[v.initialAppointment] = report.initialAppointment;
    if (report.nextSteps) record[v.nextSteps] = report.nextSteps;
    if (report.summary) record[v.summary] = report.summary;
    if (report.checkIn) {
      record[v.latitude] = report.checkIn.latitude.toFixed(6);
      record[v.longitude] = report.checkIn.longitude.toFixed(6);
    }

    let remoteId = report.remoteId;
    if (remoteId) {
      await unwrap(client().updateRecordAsync<Row, Row>(v.dataSource, remoteId, record));
    } else {
      const created = await unwrap(client().createRecordAsync<Row, Row>(v.dataSource, record));
      remoteId = String(created[v.id]);
    }

    // Antworten: vorhandene Antworten je Frage aktualisieren statt doppelt anzulegen
    const questions = (await this.getQuestionnaires()).find((q) => q.id === report.questionnaireId)?.questions ?? [];
    const existing = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>(ans.dataSource, {
        select: [ans.id, ans.questionValue],
        filter: `${ans.visitReportValue} eq ${remoteId}`,
      }),
    );
    const existingByQuestion = new Map(existing.map((r) => [String(r[ans.questionValue]), String(r[ans.id])]));

    for (const q of questions) {
      const value = report.answers[q.id];
      if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) continue;
      const row: Row = {
        [ans.name]: q.text.slice(0, 100),
        [ans.value]: answerToText(q, value),
        [ans.order]: q.order,
      };
      const existingId = existingByQuestion.get(q.id);
      if (existingId) {
        await unwrap(client().updateRecordAsync<Row, Row>(ans.dataSource, existingId, row));
      } else {
        await unwrap(
          client().createRecordAsync<Row, Row>(ans.dataSource, {
            ...row,
            [`${ans.questionNav}@odata.bind`]: bind(ans.questionEntitySet, q.id),
            [`${ans.visitReportNav}@odata.bind`]: bind(ans.visitReportEntitySet, remoteId),
          }),
        );
      }
    }

    // Fotos als Notizen mit Anhang (nur neue Fotos hochladen)
    for (const photo of report.photos.filter((p) => !p.uploaded)) {
      await unwrap(
        client().createRecordAsync<Row, Row>(cfg.notes.dataSource, {
          subject: photo.caption || photo.fileName,
          filename: photo.fileName,
          mimetype: 'image/jpeg',
          documentbody: photo.dataUrl.split(',')[1],
          [`objectid_${v.logicalName}@odata.bind`]: bind(v.entitySet, remoteId),
        }),
      );
      photo.uploaded = true;
    }
    return remoteId;
  },
};
