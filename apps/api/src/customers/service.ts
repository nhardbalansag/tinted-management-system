import { and, asc, count, desc, eq, getTableColumns, getTableName, or, sql } from 'drizzle-orm';
import { businessDefaults } from '@tint/shared-types';
import type { CustomerProfile, CustomerServiceEntry, CustomerServiceInput, CustomerSummary, CustomerVehicleInput } from '@tint/shared-types';
import type { catalogQuerySchema, customerHistoryQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { customers, customerServiceHistory, customerVehicles } from '../database/customers-schema.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { vehicleVariants } from '../database/vehicles-schema.js';

type Db = DatabaseConnection['db'];
const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });
const vehicle = getTableColumns(customerVehicles);
const vehicleFields = {
  id: vehicle.id, make: vehicle.make, model: vehicle.model, year: vehicle.year, plate: vehicle.plate,
  color: vehicle.color, variantId: vehicle.variantId, notes: vehicle.notes, revision: vehicle.revision,
};

export class CustomerError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

function customerNotFound(): never {
  throw new CustomerError(404, 'The customer was not found.');
}

export function requireCustomer(db: Pick<Db, 'select'>, id: number) {
  if (!db.select({ id: customers.id }).from(customers).where(eq(customers.id, id)).get()) customerNotFound();
}

export function listCustomers(db: Db, query: z.infer<typeof catalogQuerySchema>) {
  const { q } = query;
  const phone = /^[0-9+(). -]+$/.test(q) ? q.replace(/\D/g, '') : '';
  const plate = /^[a-z0-9 -]+$/i.test(q) ? q.replace(/[ -]/g, '') : '';
  const phoneDigits = sql`replace(replace(replace(replace(replace(replace(
    ${customers.phone}, '+', ''), '(', ''), ')', ''), '.', ''), ' ', ''), '-', '')`;
  const outerCustomerId = sql`${sql.identifier(getTableName(customers))}.${sql.identifier(customers.id.name)}`;
  const ownsVehicle = eq(customerVehicles.customerId, outerCustomerId);
  const vehicleMatch = search(q, sql`concat_ws(' ', ${customerVehicles.make}, ${customerVehicles.model})`);
  const where = q ? or(
    search(q, customers.name, customers.email, customers.phone),
    search(phone, phoneDigits),
    sql`exists (select 1 from ${customerVehicles}
      where ${ownsVehicle} and (${or(vehicleMatch, search(plate, customerVehicles.plate))}))`,
  ) : undefined;

  return db.transaction((tx) => {
    const items = tx.select({
      id: customers.id, name: customers.name, phone: customers.phone, email: customers.email,
      vehicleCount: sql<number>`(select count(*) from ${customerVehicles} where ${ownsVehicle})`,
    }).from(customers).where(where).orderBy(sql`lower(${customers.name})`, asc(customers.id))
      .limit(query.pageSize).offset(offset(query)).all() satisfies CustomerSummary[];
    const total = tx.select({ total: count() }).from(customers).where(where).get()?.total ?? 0;
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

export function getCustomer(db: Db, id: number): CustomerProfile {
  return db.transaction((tx) => {
    const profile = tx.select().from(customers).where(eq(customers.id, id)).get();
    if (!profile) customerNotFound();
    const vehicles = tx.select(vehicleFields).from(customerVehicles).where(eq(customerVehicles.customerId, id))
      .orderBy(sql`lower(${customerVehicles.make})`, sql`lower(${customerVehicles.model})`, asc(customerVehicles.id)).all();
    return { ...profile, vehicles };
  });
}

export function saveCustomerVehicle(db: Db, customerId: number, input: CustomerVehicleInput, existing?: { id: number; revision: number }) {
  try {
    return db.transaction((tx) => {
      requireCustomer(tx, customerId);
      if (input.variantId !== null) {
        const template = tx.select({ yearFrom: vehicleVariants.yearFrom, yearTo: vehicleVariants.yearTo })
          .from(vehicleVariants).where(eq(vehicleVariants.id, input.variantId)).get();
        if (!template) throw new CustomerError(400, 'Choose an existing measurement template.');
        if (input.year !== null && (input.year < template.yearFrom || input.year > template.yearTo)) {
          throw new CustomerError(400, 'The model year must be within the selected template’s year range.');
        }
      }

      if (!existing) {
        return tx.insert(customerVehicles).values({ ...input, customerId }).returning({ id: customerVehicles.id }).get();
      }

      const scope = and(eq(customerVehicles.customerId, customerId), eq(customerVehicles.id, existing.id));
      const result = tx.update(customerVehicles).set({ ...input, revision: existing.revision + 1 })
        .where(and(scope, eq(customerVehicles.revision, existing.revision))).run();
      if (!result.changes) {
        if (!tx.select({ id: customerVehicles.id }).from(customerVehicles).where(scope).get()) {
          throw new CustomerError(404, 'The vehicle was not found for this customer.');
        }
        throw new CustomerError(409, 'This vehicle changed in another session. Reopen it to edit the latest details.');
      }
      return { id: existing.id };
    }, { behavior: 'immediate' });
  } catch (error) {
    if (getSqliteCode(error) === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new CustomerError(409, 'This customer already has a vehicle with that plate.');
    }
    throw error;
  }
}

export function listCustomerHistory(db: Db, customerId: number, query: z.infer<typeof customerHistoryQuerySchema>) {
  const history = customerServiceHistory;
  const where = and(
    eq(history.customerId, customerId),
    query.vehicleId === undefined ? undefined : eq(history.vehicleId, query.vehicleId),
    search(query.q, history.service, history.reference),
  );

  return db.transaction((tx) => {
    requireCustomer(tx, customerId);
    const items = tx.select({
      id: history.id, serviceDate: history.serviceDate, service: history.service, reference: history.reference, notes: history.notes,
      vehicle: { id: customerVehicles.id, make: customerVehicles.make, model: customerVehicles.model, plate: customerVehicles.plate },
    }).from(history).leftJoin(customerVehicles, and(
      eq(history.vehicleId, customerVehicles.id), eq(history.customerId, customerVehicles.customerId),
    )).where(where).orderBy(desc(history.serviceDate), desc(history.id))
      .limit(query.pageSize).offset(offset(query)).all() satisfies CustomerServiceEntry[];
    const total = tx.select({ total: count() }).from(history).where(where).get()?.total ?? 0;
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

export function recordCustomerService(db: Db, customerId: number, input: CustomerServiceInput) {
  if (input.serviceDate > businessDate.format()) throw new CustomerError(400, 'Enter today’s date or an earlier date.');
  return db.transaction((tx) => {
    requireCustomer(tx, customerId);
    if (input.vehicleId !== null && !tx.select({ id: customerVehicles.id }).from(customerVehicles)
      .where(and(eq(customerVehicles.customerId, customerId), eq(customerVehicles.id, input.vehicleId))).get()) {
      throw new CustomerError(400, 'Choose a vehicle registered to this customer.');
    }
    return tx.insert(customerServiceHistory).values({ ...input, customerId })
      .returning({ id: customerServiceHistory.id }).get();
  }, { behavior: 'immediate' });
}
