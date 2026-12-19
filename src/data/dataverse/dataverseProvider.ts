import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import type { DataProvider } from '../provider';
import type { Account, Question, QuestionType, Questionnaire, VisitReport } from '../../domain/types';
import { appConfig } from '../../config/appConfig';
import { boundingBox } from '../../lib/geo';
import { dataSourcesInfo } from './dataSourcesInfo';

type Row = Record<string, unknown>;

const cfg = appConfig.dataverse;
const client = () => getClient(dataSourcesInfo);

async function unwrap<T>(p: Promise<IOperationResult<T>>): Promise<T> {
  const res = await p;
  if (!res.success) {
    const e = res.error as { message?: string } | undefined;
    throw new Error(e?.message ?? 'Dataverse-Aufruf fehlgeschlagen');
  }
  return res.data;
}

const num = (v: unknown) => (typeof v === 'number' ? v : v == null || v === '' ? undefined : Number(v));
const str = (v: unknown) => (v == null ? undefined : String(v));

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
    industry: str(r[`${a.industry}@OData.Community.Display.V1.FormattedValue`] ?? r[a.industry]),
    kind: 'kunde',
  };
}

const accountSelect = Object.entries(cfg.accounts)
  .filter(([k]) => k !== 'dataSource')
  .map(([, v]) => v);

/**
 * TODO (Modus Master): Optionswerte des Fragetyp-Auswahlfelds abgleichen.
 * Fallback: der formatierte Text des Optionssatzes wird interpretiert.
 */
function toQuestionType(raw: unknown, formatted?: unknown): QuestionType {
  const s = String(formatted ?? raw ?? '').toLowerCase();
  if (s.includes('mehrfach') || s.includes('multi')) return 'multichoice';
  if (s.includes('auswahl') || s.includes('choice')) return 'choice';
  if (s.includes('ja') || s.includes('yes') || s.includes('bool')) return 'yesno';
  if (s.includes('zahl') || s.includes('number')) return 'number';
  if (s.includes('bewert') || s.includes('rating')) return 'rating';
  if (s.includes('datum') || s.includes('date')) return 'date';
  if (s.includes('lang') || s.includes('memo')) return 'longtext';
  return 'text';
}

export const dataverseProvider: DataProvider = {
  mode: 'dataverse',

  async getAccounts() {
    const rows = await unwrap(
      client().retrieveMultipleRecordsAsync<Row>(cfg.accounts.dataSource, {
        select: accountSelect,
        filter: 'statecode eq 0',
        orderBy: [`${cfg.accounts.name} asc`],
        top: 500,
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

  async getPlannedVisits() {
    // TODO: Termine (appointments) des angemeldeten Benutzers für heute laden.
    return [];
  },

  async getQuestionnaires() {
    const q = cfg.questionnaire;
    const f = cfg.question;
    const [qRows, fRows] = await Promise.all([
      unwrap(client().retrieveMultipleRecordsAsync<Row>(q.dataSource, { select: [q.id, q.name], filter: 'statecode eq 0' })),
      unwrap(
        client().retrieveMultipleRecordsAsync<Row>(f.dataSource, {
          select: [f.id, f.text, f.type, f.options, f.required, f.order, f.questionnaire],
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
          type: toQuestionType(fr[f.type], fr[`${f.type}@OData.Community.Display.V1.FormattedValue`]),
          options: str(fr[f.options])?.split(/[;\n]/).map((o) => o.trim()).filter(Boolean),
          required: Boolean(fr[f.required]),
          order: num(fr[f.order]) ?? i,
        }));
      return { id: qid, name: String(qr[q.name] ?? ''), questions };
    });
  },

  async submitReport(report: VisitReport) {
    const v = cfg.visitReport;
    const ans = cfg.answer;
    const record: Row = {
      [v.subject]: report.subject,
      [v.visitDate]: report.visitDate,
      [v.summary]: report.notes,
      [`${v.account}@odata.bind`]: `/${v.accountEntitySet}(${report.accountId})`,
    };
    const created = report.remoteId
      ? await unwrap(client().updateRecordAsync<Row, Row>(v.dataSource, report.remoteId, record))
      : await unwrap(client().createRecordAsync<Row, Row>(v.dataSource, record));
    const remoteId = report.remoteId ?? String(created[v.id]);

    // Antworten je Frage
    for (const [questionId, value] of Object.entries(report.answers)) {
      if (value == null || value === '') continue;
      await unwrap(
        client().createRecordAsync<Row, Row>(ans.dataSource, {
          [ans.value]: Array.isArray(value) ? value.join('; ') : String(value),
          [`${ans.question}@odata.bind`]: `/${ans.questionEntitySet}(${questionId})`,
          [`${ans.visitReport}@odata.bind`]: `/${ans.visitReportEntitySet}(${remoteId})`,
        }),
      );
    }

    // Fotos als Notizen mit Anhang
    for (const photo of report.photos) {
      await unwrap(
        client().createRecordAsync<Row, Row>(cfg.notes.dataSource, {
          subject: photo.caption || photo.fileName,
          filename: photo.fileName,
          mimetype: 'image/jpeg',
          documentbody: photo.dataUrl.split(',')[1],
          [`objectid_${v.dataSource}@odata.bind`]: `/${v.dataSource}(${remoteId})`,
        }),
      );
    }
    return remoteId;
  },
};
