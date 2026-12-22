import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import type { DataProvider, ReportPage } from '../provider';
import type { Account, AnswerValue, Contact, PlannedVisit, Question, Questionnaire, RemoteReportSummary, VisitReport } from '../../domain/types';
import { appConfig } from '../../config/appConfig';
import { boundingBox } from '../../lib/geo';
import { dataSourcesInfo } from './dataSourcesInfo';
import { createCrmItem, getActivities, getEmailHeader, searchUsers } from './crmItems';
import { getSharePointUrl } from './sharePoint';
import { getCustomerOverview } from './customer360';
import { deleteTour, listTours, loadTour, saveTour } from './tours';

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

/**
 * Antwortwert der App → Text in modus_antwort.
 * Format wie im bestehenden Besuchsassistenten: "Ja"/"Nein", Bewertung als "1"–"5", Mehrfachauswahl mit "; ".
 */
export function answerToText(_q: Question | undefined, v: AnswerValue): string {
  if (v == null) return '';
  if (Array.isArray(v)) return v.join('; ');
  if (typeof v === 'boolean') return v ? 'Ja' : 'Nein';
  return String(v);
}

/** Text aus modus_antwort → Antwortwert der App (Gegenstück zu answerToText) */
export function textToAnswer(q: Question, text: string): AnswerValue {
  const t = text.trim();
  if (!t) return null;
  switch (q.type) {
    case 'yesno':
      return /^(ja|yes|true|1)$/i.test(t) ? true : /^(nein|no|false|0)$/i.test(t) ? false : null;
    case 'rating': {
      const n = Number.parseInt(t, 10); // auch ältere Werte wie "3 von 5"
      return n >= 1 && n <= 5 ? n : null;
    }
    case 'number': {
      const n = Number(t.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    }
    case 'multichoice':
      return t.split(/;\s*/).filter(Boolean);
    default:
      return t;
  }
}

const isEmpty = (v: AnswerValue | undefined) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

const reportSelect = () => {
  const v = cfg.visitReport;
  return [
    v.id, v.subject, v.visitDate, v.location, `_${v.accountNav}_value`, `_${v.contactNav}_value`,
    `_${v.questionnaireNav}_value`, v.reason, 'modifiedon',
  ];
};

function toSummary(r: Row): RemoteReportSummary {
  const v = cfg.visitReport;
  return {
    remoteId: String(r[v.id]),
    subject: String(r[v.subject] ?? ''),
    visitDate: str(r[v.visitDate]) ?? '',
    accountId: str(r[`_${v.accountNav}_value`]) ?? '',
    accountName: str(r[`_${v.accountNav}_value${FORMATTED}`]) ?? '',
    contactName: str(r[`_${v.contactNav}_value${FORMATTED}`]),
    location: str(r[v.location]),
    questionnaireId: str(r[`_${v.questionnaireNav}_value`]),
    reason: num(r[v.reason]),
    modifiedOn: str(r.modifiedon),
  };
}

/** Check-in/-out aus einem Besuchsbericht; Position aus Breite/Länge (Text), sofern vorhanden */
function checkInFromRow(r: Row): Pick<VisitReport, 'checkIn' | 'checkOut'> {
  const v = cfg.visitReport;
  const at = str(r[v.checkIn]);
  if (!at) return {};
  const lat = Number(String(r[v.latitude] ?? '').replace(',', '.'));
  const lon = Number(String(r[v.longitude] ?? '').replace(',', '.'));
  const out = str(r[v.checkOut]);
  return {
    checkIn: { at, latitude: Number.isFinite(lat) ? lat : 0, longitude: Number.isFinite(lon) ? lon : 0 },
    ...(out ? { checkOut: { at: out } } : {}),
  };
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
  async getPlannedVisits(range) {
    const start = range ? new Date(range.from) : new Date();
    start.setHours(0, 0, 0, 0);
    const end = range ? new Date(range.to) : new Date(start);
    if (range) end.setHours(23, 59, 59, 999);
    else end.setDate(end.getDate() + 15);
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

  async getContacts(accountId) {
    const rows = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>('contacts', {
        select: ['contactid', 'fullname', 'jobtitle', 'emailaddress1', 'telephone1'],
        filter: `_parentcustomerid_value eq ${accountId} and statecode eq 0`,
        orderBy: ['fullname asc'],
        top: 200,
      }),
    );
    return rows.map<Contact>((r) => ({
      id: String(r.contactid),
      name: str(r.fullname) ?? 'Kontakt ohne Namen',
      jobTitle: str(r.jobtitle),
      email: str(r.emailaddress1),
      phone: str(r.telephone1),
    }));
  },

  async listReports(search, next): Promise<ReportPage> {
    const v = cfg.visitReport;
    const q = search.trim().replace(/'/g, "''");
    const res = await client().retrieveMultipleRecordsAsync<Row>(v.dataSource, {
      select: reportSelect(),
      filter: `statecode eq 0${q ? ` and contains(${v.subject},'${q}')` : ''}`,
      orderBy: [`${v.visitDate} desc`, `${v.id} asc`],
      maxPageSize: 30,
      skipToken: next,
    });
    if (!res.success) {
      const e = res.error as { message?: string } | undefined;
      throw new Error(e?.message ?? 'Besuchsberichte konnten nicht geladen werden');
    }
    return { items: (res.data ?? []).map(toSummary), next: res.skipToken };
  },

  async loadReport(remoteId, questionnaires) {
    const v = cfg.visitReport;
    const ans = cfg.answer;
    const r = await unwrap(
      client().retrieveRecordAsync<Row>(v.dataSource, remoteId, {
        select: [
          ...reportSelect(), v.notes, v.summary, v.nextSteps, v.agreements, v.initialAppointment,
          v.aiSummary, `_${v.appointmentNav}_value`, v.checkIn, v.checkOut, v.latitude, v.longitude,
        ],
      }),
    );
    const sum = toSummary(r);
    const questionnaire = questionnaires.find((x) => x.id === sum.questionnaireId);
    const answers: Record<string, AnswerValue> = {};
    if (questionnaire) {
      const rows = await unwrap(
        client().retrieveMultipleRecordsAsync<Row>(ans.dataSource, {
          select: [ans.questionValue, ans.value],
          filter: `${ans.visitReportValue} eq ${remoteId} and statecode eq 0`,
        }),
      );
      for (const row of rows) {
        const qn = questionnaire.questions.find((x) => x.id === String(row[ans.questionValue]));
        if (qn) answers[qn.id] = textToAnswer(qn, String(row[ans.value] ?? ''));
      }
    }
    const reason = num(r[v.reason]);
    return {
      id: crypto.randomUUID(),
      remoteId,
      mode: sum.questionnaireId ? 'questionnaire' : 'spontaneous',
      accountId: sum.accountId,
      accountName: sum.accountName,
      questionnaireId: sum.questionnaireId ?? '',
      contactId: str(r[`_${v.contactNav}_value`]),
      contactName: sum.contactName,
      location: sum.location,
      appointmentId: str(r[`_${v.appointmentNav}_value`]),
      subject: sum.subject,
      visitDate: sum.visitDate || new Date().toISOString(),
      notes: str(r[v.notes]) ?? '',
      summary: str(r[v.summary]),
      aiSummary: str(r[v.aiSummary]),
      nextSteps: str(r[v.nextSteps]),
      agreements: str(r[v.agreements]),
      ...checkInFromRow(r),
      reason,
      initialAppointment: typeof r[v.initialAppointment] === 'boolean' ? (r[v.initialAppointment] as boolean) : undefined,
      answers,
      photos: [],
      status: 'synchronisiert',
      remoteModifiedOn: sum.modifiedOn,
      updatedAt: new Date().toISOString(),
    };
  },

  getActivities,
  searchUsers,
  createCrmItem,
  getEmailHeader,
  getSharePointUrl,
  getCustomerOverview,
  listTours,
  loadTour,
  saveTour,
  deleteTour,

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
      [v.subject]: (report.subject || `Besuch ${report.accountName}`).slice(0, 100),
      [v.visitDate]: report.visitDate,
      [v.notes]: report.notes,
      [`${v.accountNav}@odata.bind`]: bind(v.accountEntitySet, report.accountId),
    };
    if (report.questionnaireId) record[`${v.questionnaireNav}@odata.bind`] = bind(v.questionnaireEntitySet, report.questionnaireId);
    if (report.appointmentId) record[`${v.appointmentNav}@odata.bind`] = bind(v.appointmentEntitySet, report.appointmentId);
    if (report.reason != null) record[v.reason] = report.reason;
    if (report.initialAppointment != null) record[v.initialAppointment] = report.initialAppointment;
    // Textfelder immer schreiben, damit auch Löschungen ankommen
    record[v.nextSteps] = report.nextSteps ?? '';
    record[v.agreements] = report.agreements ?? '';
    record[v.location] = (report.location ?? '').slice(0, 100);
    if (report.contactId) record[`${v.contactNav}@odata.bind`] = bind(v.contactEntitySet, report.contactId);
    if (report.summary) record[v.summary] = report.summary;
    if (report.checkIn) {
      record[v.latitude] = report.checkIn.latitude.toFixed(6);
      record[v.longitude] = report.checkIn.longitude.toFixed(6);
    }
    // Check-in/-out und Dauer immer schreiben, damit auch Zurücknahmen ankommen
    record[v.checkIn] = report.checkIn?.at ?? null;
    record[v.checkOut] = report.checkOut?.at ?? null;
    record[v.visitMinutes] =
      report.checkIn && report.checkOut
        ? Math.max(0, Math.round((new Date(report.checkOut.at).getTime() - new Date(report.checkIn.at).getTime()) / 60000))
        : null;

    let remoteId = report.remoteId;
    if (remoteId) {
      // Online-first: Berichte werden beim Öffnen frisch aus dem CRM geladen; kein Abgleich über modifiedon
      // (Flows/Plug-ins ändern den Datensatz nach dem Speichern, das führte zu Fehlalarmen).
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
      const existingId = existingByQuestion.get(q.id);
      // Leere Antworten nur schreiben, wenn es schon eine gibt (dann wird sie geleert)
      if (isEmpty(value) && !existingId) continue;
      const row: Row = {
        [ans.name]: q.text.slice(0, 500),
        [ans.value]: answerToText(q, value ?? null),
        [ans.order]: q.order,
      };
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
    const after = await client().retrieveRecordAsync<Row>(v.dataSource, remoteId, { select: ['modifiedon'] });
    return { remoteId, modifiedOn: after.success ? str(after.data?.modifiedon) : undefined };
  },
};
