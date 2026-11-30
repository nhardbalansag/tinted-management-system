import { Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import { quotationLimits } from '@tint/shared-types';
import type { CustomerSummary, QuotationDetail, QuotationInput, ServiceDiscount } from '@tint/shared-types';
import { quotationInputSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { customerResource, useCustomer } from '../customers/customer-api.js';
import { customerVehicleName } from '../customers/customer-format.js';
import { CatalogDialog, CatalogLoadError, CatalogPager, CatalogSearch, catalogError, useCatalogPage } from '../materials/catalog-controls.js';
import { VehicleSelect } from '../services/pricing-fields.js';
import { useServiceOptions } from '../services/service-api.js';
import { useQuotationAction, useQuotationEstimate, useQuotationPackages, useSaveQuotation } from './quotation-api.js';
import { QuotationAmounts } from './quotation-summary.js';

interface LineDraft {
  key: string;
  packageId: string;
  type: ServiceDiscount['type'];
  amount: string;
}

function newLine(): LineDraft {
  return { key: crypto.randomUUID(), packageId: '', type: 'percent', amount: '0' };
}

function CustomerPicker({ close, choose }: { close: () => void; choose: (value: CustomerSummary) => void }) {
  const { query, search, changeSearch, setPage } = useCatalogPage(customerResource);
  return (
    <CatalogDialog title="Choose customer" close={close} busy={false}>
      <div className="quote-picker">
        <CatalogSearch label="Search customers" value={search} onChange={changeSearch} />
        {query.isPending && <p role="status">Loading customers…</p>}
        {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
        {query.data && (
          <>
            {query.data.items.length ? <ul>
              {query.data.items.map((customer) => (
                <li key={customer.id}><button type="button" className="button-secondary" onClick={() => choose(customer)}>
                  {customer.name}{(customer.phone || customer.email) && <small>{customer.phone || customer.email}</small>}
                </button></li>
              ))}
            </ul> : <p>{search ? 'No matching customers.' : 'Add a profile in Customers first.'}</p>}
            <CatalogPager data={query.data} onChange={setPage} />
          </>
        )}
      </div>
    </CatalogDialog>
  );
}

function useSettledPayload(payload: string | null) {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(payload), 240);
    return () => window.clearTimeout(timer);
  }, [payload]);
  return payload === settled ? settled : null;
}

function termsFields(source?: QuotationInput) {
  return {
    shopName: source?.shopName ?? '', shopContact: source?.shopContact ?? '',
    validUntil: source?.validUntil ?? '', terms: source?.terms ?? '', warranty: source?.warranty ?? '',
  };
}

export function QuotationEditor({ source }: { source?: QuotationDetail }) {
  const navigate = useNavigate();
  const [initial] = useState(source);
  const draft = initial?.draft;
  const [customerId, setCustomerId] = useState<number | undefined>(draft?.customerId);
  const [customerVehicleId, setCustomerVehicleId] = useState(String(draft?.customerVehicleId ?? ''));
  const [templateId, setTemplateId] = useState(String(draft?.templateId ?? ''));
  const [fields, setFields] = useState(() => termsFields(draft));
  const [lines, setLines] = useState<LineDraft[]>(() => draft?.lines.map(({ packageId, discount }) => ({
    key: String(packageId), packageId: String(packageId), type: discount.type, amount: decimalUnitInput(discount.value, 2),
  })) ?? [newLine()]);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState('');
  const customer = useCustomer(customerId);
  const packages = useQuotationPackages();
  const templateOptions = useServiceOptions();
  const save = useSaveQuotation(initial, (id) => { if (!initial) void navigate('/quotations/' + id, { replace: true }); });
  const action = useQuotationAction(initial?.id ?? 0);
  const vehicle = customer.data?.vehicles.find(({ id }) => String(id) === customerVehicleId);

  const input = quotationInputSchema.safeParse({
    customerId,
    customerVehicleId: customerVehicleId ? Number(customerVehicleId) : null,
    templateId: templateId ? Number(templateId) : null,
    ...fields,
    validUntil: fields.validUntil || null,
    lines: lines.map(({ packageId, type, amount }) => ({
      packageId: Number(packageId), discount: { type, value: parseDecimalUnits(amount, 2) },
    })),
  });
  const payload = input.success ? JSON.stringify(input.data) : null;
  const settled = useSettledPayload(payload);
  const preview = useQuotationEstimate(settled);
  const saved = !!draft && payload === JSON.stringify(draft);
  const busy = save.isPending || action.isPending;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? 'Check the quotation details.');
      return;
    }
    setError('');
    save.mutate(input.data);
  }

  function issue() {
    if (!initial || !preview.data || !saved || busy) return;
    action.mutate({ action: 'issue', input: { revision: initial.revision, token: preview.data.token } }, {
      onError: () => { void preview.refetch(); },
    });
  }

  function setField<K extends keyof typeof fields>(key: K, value: (typeof fields)[K]) {
    setFields((previous) => ({ ...previous, [key]: value }));
  }

  function changeLine(key: string, patch: Partial<LineDraft>) {
    setLines((previous) => previous.map((line) => line.key === key ? { ...line, ...patch } : line));
  }

  return (
    <div className="service-workbench">
      <form className="service-editor" onSubmit={submit} autoComplete="off">
        <section className="card panel quote-section" aria-labelledby="quote-customer-heading">
          <h2 id="quote-customer-heading">Customer and vehicle</h2>
          <div className="catalog-fields">
            <div className="catalog-field-wide quote-selected">
              {customerId && customer.isPending && <p role="status">Loading customer…</p>}
              {customer.isError && <p role="alert" className="form-error">{catalogError(customer.error)}</p>}
              {customer.data && <strong>{customer.data.name}</strong>}
              {!initial?.latestVersion && (
                <button type="button" className="button-secondary" onClick={() => setPicker(true)}>
                  <Search size={16} aria-hidden="true" />{customerId ? 'Change customer' : 'Choose customer'}
                </button>
              )}
            </div>
            <Field label="Customer vehicle" wide>
              <select value={customerVehicleId} disabled={!customer.data?.vehicles.length}
                onChange={(event) => { setCustomerVehicleId(event.target.value); setTemplateId(''); }}>
                <option value="">No registered vehicle selected</option>
                {customer.data?.vehicles.map((item) => <option key={item.id} value={item.id}>{customerVehicleName(item)}</option>)}
              </select>
            </Field>
            {templateOptions.data && <VehicleSelect label="Measurement template override" options={templateOptions.data.vehicles}
              value={templateId} change={setTemplateId} wide />}
            {templateOptions.isError && <p className="form-error catalog-field-wide" role="alert">{catalogError(templateOptions.error)}</p>}
            {vehicle?.variantId && !templateId ? <p className="quote-hint catalog-field-wide">Using this vehicle’s linked measurement template.</p> : null}
          </div>
        </section>

        <section className="card panel quote-section" aria-labelledby="quote-services-heading">
          <div className="quote-selected">
            <h2 id="quote-services-heading">Services</h2>
            <button type="button" className="button-secondary" disabled={lines.length >= quotationLimits.lines}
              onClick={() => setLines((previous) => [...previous, newLine()])}>
              <Plus size={16} aria-hidden="true" />Add service
            </button>
          </div>
          {packages.isPending && <p role="status">Loading service packages…</p>}
          {packages.isError && <CatalogLoadError error={packages.error} retry={() => void packages.refetch()} />}
          {packages.data?.length === 0 && <p className="quote-hint">Add a package in Services first.</p>}
          <div className="quote-line-editors">
            {lines.map((line, index) => (
              <fieldset className="calc-row catalog-fields" key={line.key}>
                <legend>Service {index + 1}</legend>
                <Field label="Service package" wide>
                  <select value={line.packageId} onChange={(event) => changeLine(line.key, { packageId: event.target.value })}>
                    <option value="">Choose a package</option>
                    {packages.data?.map((item) => <option key={item.id} value={item.id}
                      disabled={lines.some((row) => row.key !== line.key && row.packageId === String(item.id))}>{item.name}</option>)}
                  </select>
                </Field>
                <Field label="Discount type">
                  <select value={line.type} onChange={(event) => changeLine(line.key, {
                    type: event.target.value === 'fixed' ? 'fixed' : 'percent', amount: '0',
                  })}>
                    <option value="percent">Percentage</option><option value="fixed">Fixed amount</option>
                  </select>
                </Field>
                <Field label={line.type === 'percent' ? 'Discount (%)' : 'Discount (₱)'}>
                  <input inputMode="decimal" maxLength={16} value={line.amount}
                    onChange={(event) => changeLine(line.key, { amount: event.target.value })} />
                </Field>
                {lines.length > 1 && <button type="button" className="button-secondary" aria-label={'Remove service ' + (index + 1)}
                  onClick={() => setLines((previous) => previous.filter(({ key }) => key !== line.key))}>
                  <X size={16} aria-hidden="true" />Remove
                </button>}
              </fieldset>
            ))}
          </div>
        </section>

        <section className="card panel quote-section" aria-labelledby="quote-terms-heading">
          <h2 id="quote-terms-heading">Document details</h2>
          <div className="catalog-fields">
            <Field label="Shop name"><input value={fields.shopName} maxLength={120} onChange={(event) => setField('shopName', event.target.value)} /></Field>
            <Field label="Valid through"><input type="date" value={fields.validUntil} onChange={(event) => setField('validUntil', event.target.value)} /></Field>
            <Field label="Shop contact information" wide><textarea rows={2} value={fields.shopContact}
              maxLength={quotationLimits.shopContact} onChange={(event) => setField('shopContact', event.target.value)} /></Field>
            <Field label="Warranty" wide><textarea rows={3} value={fields.warranty} maxLength={quotationLimits.warranty}
              onChange={(event) => setField('warranty', event.target.value)} /></Field>
            <Field label="Terms" wide><textarea rows={4} value={fields.terms} maxLength={quotationLimits.terms}
              onChange={(event) => setField('terms', event.target.value)} /></Field>
          </div>
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
        {save.isError && <p className="form-error" role="alert">{catalogError(save.error)}</p>}
        <div className="quote-actions">
          <button type="submit" className="button-primary" disabled={busy || saved}>{save.isPending ? 'Saving…' : 'Save draft'}</button>
        </div>
      </form>

      <section className="card panel quote-section quote-preview" aria-labelledby="quote-preview-heading" id="quote-preview">
        <h2 id="quote-preview-heading">Pricing preview</h2>
        {!payload && <p className="quote-hint">Choose a customer and complete the service lines to calculate an estimate.</p>}
        {payload && (!settled || preview.isFetching) && <p role="status" className="quote-hint">Calculating current prices…</p>}
        {preview.isError && <CatalogLoadError error={preview.error} retry={() => void preview.refetch()} />}
        {preview.data && <QuotationAmounts snapshot={preview.data.snapshot} />}
        {initial && (
          <div className="quote-issue">
            <button type="button" className="button-primary" disabled={busy || !saved || !preview.data || preview.isFetching}
              onClick={issue}>{action.isPending ? 'Issuing…' : 'Issue quotation'}</button>
            {!saved && <p className="quote-hint">Save changes before issuing.</p>}
            {action.isError && <p className="form-error" role="alert">{catalogError(action.error)}</p>}
          </div>
        )}
      </section>

      {picker && <CustomerPicker close={() => setPicker(false)} choose={(selected) => {
        if (selected.id !== customerId) {
          setCustomerId(selected.id);
          setCustomerVehicleId('');
          setTemplateId('');
        }
        setPicker(false);
      }} />}
    </div>
  );
}
