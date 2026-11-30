import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import { businessDefaults } from '@tint/shared-types';
import type {
  QuotationDecisionKind, QuotationDetail, QuotationInput, QuotationStatus, QuotationSummary, QuotationVersion, QuotationVersionSummary,
} from '@tint/shared-types';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { customers } from '../database/customers-schema.js';
import { quotationDecisions, quotationItems, quotations, quotationVersions } from '../database/quotations-schema.js';
import { estimateQuotation, QuotationError, quotationSubject } from './pricing.js';

type Db = DatabaseConnection['db'];

const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });
const decision = {
  outcome: quotationDecisions.outcome, recordedAt: quotationDecisions.recordedAt, reference: quotationDecisions.reference,
};

export function listQuotations(db: Db, query: { q: string; page: number; pageSize: number; status?: QuotationStatus }) {
  const where = and(search(query.q, customers.name, quotations.number),
    query.status ? eq(quotations.status, query.status) : undefined);
  return db.transaction((tx) => {
    const items: QuotationSummary[] = tx.select({
      id: quotations.id, number: quotations.number, customerName: customers.name, status: quotations.status,
      latestVersion: quotations.latestVersion, updatedAt: quotations.updatedAt,
      sellingCentavos: sql<number | null>`case when ${quotations.status} = 'draft' then null else ${quotationVersions.sellingCentavos} end`,
    }).from(quotations).innerJoin(customers, eq(customers.id, quotations.customerId))
      .leftJoin(quotationVersions, and(eq(quotationVersions.quotationId, quotations.id), eq(quotationVersions.version, quotations.latestVersion)))
      .where(where).orderBy(desc(quotations.updatedAt), desc(quotations.id)).limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(quotations).innerJoin(customers, eq(customers.id, quotations.customerId))
      .where(where).get()?.total ?? 0;
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

function getQuote(db: Db, id: number) {
  const row = db.select().from(quotations).where(eq(quotations.id, id)).get();
  if (!row) throw new QuotationError(404, 'The quotation was not found.');
  return row;
}

function readDraft(db: Db, quote: typeof quotations.$inferSelect): QuotationInput {
  const { id, customerId, customerVehicleId, templateId, shopName, shopContact, validUntil, terms, warranty } = quote;
  const lines = db.select({ packageId: quotationItems.packageId, type: quotationItems.discountType, value: quotationItems.discountValue })
    .from(quotationItems).where(eq(quotationItems.quotationId, id)).orderBy(asc(quotationItems.position)).all();
  return {
    customerId, customerVehicleId, templateId, shopName, shopContact, validUntil, terms, warranty,
    lines: lines.map(({ packageId, type, value }) => ({ packageId, discount: { type, value } })),
  };
}

const versionSummary = {
  version: quotationVersions.version, issuedAt: quotationVersions.issuedAt, issuedOn: quotationVersions.issuedOn,
  sellingCentavos: quotationVersions.sellingCentavos, validUntil: quotationVersions.validUntil, decision,
};
const versionDecisionJoin = and(
  eq(quotationVersions.quotationId, quotationDecisions.quotationId), eq(quotationVersions.version, quotationDecisions.version),
);

export function getQuotation(db: Db, id: number): QuotationDetail {
  return db.transaction((tx) => {
    const quote = getQuote(tx, id);
    const customer = tx.select({ name: customers.name }).from(customers).where(eq(customers.id, quote.customerId)).get();
    const versions: QuotationVersionSummary[] = tx.select(versionSummary).from(quotationVersions)
      .leftJoin(quotationDecisions, versionDecisionJoin).where(eq(quotationVersions.quotationId, id))
      .orderBy(desc(quotationVersions.version)).all();
    const { number, status, latestVersion, revision, updatedAt } = quote;
    return { id, number, status, latestVersion, revision, updatedAt, customerName: customer?.name ?? '', draft: readDraft(tx, quote), versions };
  });
}

export function getQuotationVersion(db: Db, id: number, version: number): QuotationVersion {
  const row = db.select({ ...versionSummary, number: quotations.number, snapshot: quotationVersions.snapshot }).from(quotationVersions)
    .innerJoin(quotations, eq(quotations.id, quotationVersions.quotationId))
    .leftJoin(quotationDecisions, versionDecisionJoin)
    .where(and(eq(quotationVersions.quotationId, id), eq(quotationVersions.version, version))).get();
  if (!row?.number) throw new QuotationError(404, 'The issued quotation version was not found.');
  return { ...row, number: row.number };
}

function checkRevision(quote: typeof quotations.$inferSelect, revision: number) {
  if (quote.revision !== revision) {
    throw new QuotationError(409, 'This quotation changed in another session. Reopen it to load the latest version.');
  }
}

function checkDraft(quote: typeof quotations.$inferSelect, revision: number) {
  checkRevision(quote, revision);
  if (quote.status !== 'draft') throw new QuotationError(409, 'Only a draft quotation can be edited or issued.');
}

export function saveQuotation(db: Db, input: QuotationInput, previous?: { id: number; revision: number }) {
  return db.transaction((tx) => {
    const { lines, ...fields } = input;
    if (previous) {
      const quote = getQuote(tx, previous.id);
      checkDraft(quote, previous.revision);
      if (quote.latestVersion && quote.customerId !== input.customerId) {
        throw new QuotationError(409, 'A revised quotation keeps the original customer.');
      }
    }
    quotationSubject(tx, input);
    const updatedAt = Date.now();
    let id: number;
    if (previous) {
      id = previous.id;
      tx.update(quotations).set({ ...fields, updatedAt, revision: previous.revision + 1 }).where(eq(quotations.id, id)).run();
      tx.delete(quotationItems).where(eq(quotationItems.quotationId, id)).run();
    } else {
      id = tx.insert(quotations).values({ ...fields, updatedAt }).returning({ id: quotations.id }).get().id;
    }
    tx.insert(quotationItems).values(lines.map(({ packageId, discount }, position) => ({
      quotationId: id, packageId, position, discountType: discount.type, discountValue: discount.value,
    }))).run();
    return { id };
  }, { behavior: 'immediate' });
}

export function issueQuotation(db: Db, id: number, revision: number, token: string) {
  return db.transaction((tx) => {
    const quote = getQuote(tx, id);
    checkDraft(quote, revision);
    const draft = readDraft(tx, quote);
    const issuedAt = Date.now();
    const issuedOn = dateFormat.format(issuedAt);
    if (!draft.shopName || !draft.terms || !draft.warranty) {
      throw new QuotationError(400, 'Enter the shop name, terms and warranty before issuing.');
    }
    if (!draft.validUntil || draft.validUntil < issuedOn) {
      throw new QuotationError(400, 'Enter a quotation expiry date of today or later.');
    }
    const { snapshot, token: currentToken } = estimateQuotation(tx, draft);
    if (token !== currentToken) throw new QuotationError(409, 'Pricing or requirements changed. Review the refreshed preview before issuing.');
    const version = quote.latestVersion + 1;
    const number = quote.number ?? 'QT-' + issuedOn.slice(0, 4) + '-' + String(id).padStart(4, '0');
    tx.insert(quotationVersions).values({
      quotationId: id, version, issuedOn, issuedAt, validUntil: draft.validUntil,
      sellingCentavos: snapshot.totals.sellingCentavos, snapshot,
    }).run();
    tx.update(quotations).set({
      status: 'issued', latestVersion: version, number, revision: revision + 1, updatedAt: issuedAt,
    }).where(eq(quotations.id, id)).run();
    return { version, number };
  }, { behavior: 'immediate' });
}

export function reviseQuotation(db: Db, id: number, revision: number) {
  db.transaction((tx) => {
    const quote = getQuote(tx, id);
    checkRevision(quote, revision);
    if (quote.status !== 'issued' && quote.status !== 'declined') {
      throw new QuotationError(409, 'Only an issued or declined quotation can be revised.');
    }
    tx.update(quotations).set({ status: 'draft', revision: revision + 1, updatedAt: Date.now() }).where(eq(quotations.id, id)).run();
  }, { behavior: 'immediate' });
}

export function decideQuotation(db: Db, id: number, input: {
  revision: number; version: number; outcome: QuotationDecisionKind; reference: string;
}) {
  db.transaction((tx) => {
    const quote = getQuote(tx, id);
    checkRevision(quote, input.revision);
    if (quote.status !== 'issued' || input.version !== quote.latestVersion) {
      throw new QuotationError(409, 'Only the latest issued version can receive a decision.');
    }
    const version = getQuotationVersion(tx, id, input.version);
    const recordedAt = Date.now();
    if (input.outcome === 'approved' && version.validUntil < dateFormat.format(recordedAt)) {
      throw new QuotationError(409, 'This quotation has expired. Issue a new version before recording approval.');
    }
    tx.insert(quotationDecisions).values({
      quotationId: id, version: input.version, outcome: input.outcome, recordedAt, reference: input.reference,
    }).run();
    tx.update(quotations).set({
      status: input.outcome, revision: input.revision + 1, updatedAt: recordedAt,
    }).where(eq(quotations.id, id)).run();
  }, { behavior: 'immediate' });
}
