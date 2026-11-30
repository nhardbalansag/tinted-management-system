import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { ZodType } from 'zod';
import { parseDecimalUnits } from '@tint/calculation-engine';
import { businessDefaults, paymentMethods } from '@tint/shared-types';
import type { PaymentMethod } from '@tint/shared-types';
import { Field } from '../calculator/calculator-inputs.js';
import { InventoryFormActions } from '../inventory/inventory-controls.js';
import { CatalogDialog, catalogError } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { useFinanceWrite } from './finance-api.js';

const localDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: businessDefaults.timezone });
const viewDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });

export function formatCashDate(value: string) {
  return viewDate.format(new Date(value + 'T00:00:00Z'));
}

export function formValue(data: FormData, name: string) {
  return String(data.get(name) ?? '');
}

export function readCashFields(data: FormData) {
  return {
    occurredOn: formValue(data, 'occurredOn'),
    method: formValue(data, 'method'),
    amountCentavos: parseDecimalUnits(formValue(data, 'amount'), 2),
    reference: formValue(data, 'reference'),
  };
}

export function TransactionDate({ label, minimum }: { label: string; minimum?: string }) {
  const today = localDate.format();
  return <Field label={label}><input name="occurredOn" type="date" required defaultValue={today} min={minimum} max={today} /></Field>;
}

export function CashFields({ dateLabel, minimum, method = 'cash' }: { dateLabel: string; minimum?: string; method?: PaymentMethod }) {
  return (
    <>
      <Field label="Amount (₱)"><input name="amount" inputMode="decimal" maxLength={16} required /></Field>
      <TransactionDate label={dateLabel} minimum={minimum} />
      <Field label="Payment method">
        <select name="method" defaultValue={method}>
          {Object.entries(paymentMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field label="Reference"><input name="reference" maxLength={120} /></Field>
    </>
  );
}

export function FinanceDialog({ title, path, action, close, schema, fields, children }: {
  title: string;
  path: string;
  action: string;
  close: () => void;
  schema: ZodType<object>;
  fields: (data: FormData) => object;
  children: ReactNode;
}) {
  const [issue, setIssue] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const write = useFinanceWrite(path, close);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (write.isPending) return;
    const parsed = schema.safeParse({ requestId, ...fields(new FormData(event.currentTarget)) });
    if (!parsed.success) {
      setIssue(parsed.error.issues[0]?.message ?? 'Check the transaction details.');
      return;
    }
    setIssue('');
    write.mutate(parsed.data);
  }

  return (
    <CatalogDialog title={title} close={close} busy={write.isPending}>
      <form onSubmit={submit} autoComplete="off">
        <div className="catalog-fields">{children}</div>
        {issue && <p role="alert" className="form-error">{issue}</p>}
        {write.isError && <p role="alert" className="form-error">{catalogError(write.error)}</p>}
        <InventoryFormActions pending={write.isPending} cancel={close} action={action} />
      </form>
    </CatalogDialog>
  );
}

export function FinanceMetrics({ label, entries }: { label: string; entries: { label: string; value: number }[] }) {
  return (
    <dl className="finance-metrics" aria-label={label}>
      {entries.map((entry) => <div key={entry.label} className="card finance-metric">
        <dt>{entry.label}</dt><dd>{formatPesos(entry.value)}</dd>
      </div>)}
    </dl>
  );
}
