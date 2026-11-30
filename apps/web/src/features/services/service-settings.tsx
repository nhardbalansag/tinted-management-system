import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Timer } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import type { LaborRate, PricingDefaults } from '@tint/shared-types';
import { laborRateInputSchema, pricingDefaultsSchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { Field } from '../calculator/calculator-inputs.js';
import {
  CatalogDeleteDialog, CatalogDialog, catalogError, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch,
  RowActions, useCatalogPage, useCatalogSave,
} from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { Amount, parseRule, PriceRuleFields, ruleDraft } from './pricing-fields.js';
import { laborResource, serviceKey, usePricingDefaults } from './service-api.js';

function LaborDialog({ rate, close, saved }: { rate: LaborRate | null; close: () => void; saved: () => void }) {
  const [name, setName] = useState(rate?.name ?? '');
  const [hourly, setHourly] = useState(decimalUnitInput(rate?.hourlyCentavos ?? null, 2));
  const [error, setError] = useState('');
  const save = useCatalogSave(laborResource, rate?.id, saved);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const result = laborRateInputSchema.safeParse({ name, hourlyCentavos: parseDecimalUnits(hourly, 2) });
    if (!result.success) {
      setError('Enter a name and a valid hourly amount.');
      return;
    }
    setError('');
    save.mutate(result.data);
  }

  return (
    <CatalogDialog title={rate ? 'Edit labor rate' : 'Add labor rate'} close={close} busy={save.isPending}>
      <form onSubmit={submit}>
        <div className="catalog-fields">
          <Field label="Labor rate name"><input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Amount label="Hourly cost (₱)" value={hourly} change={setHourly} />
        </div>
        {(error || save.isError) && <p className="form-error" role="alert">{error || catalogError(save.error)}</p>}
        <div className="catalog-dialog-actions">
          <button type="button" className="button-secondary" onClick={close} disabled={save.isPending}>Cancel</button>
          <button className="button-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save labor rate'}</button>
        </div>
      </form>
    </CatalogDialog>
  );
}

export function LaborRatesPage() {
  const { query, search, changeSearch, page, setPage } = useCatalogPage(laborResource);
  const [editor, setEditor] = useState<LaborRate | null | undefined>();
  const [deleting, setDeleting] = useState<LaborRate>();
  const [feedback, setFeedback] = useState('');
  const data = query.data;

  return (
    <section className="card catalog-card" aria-labelledby="labor-rates-title">
      <div className="catalog-toolbar">
        <div><h2 id="labor-rates-title">Labor rates</h2><p>Hourly costs used by service packages.</p></div>
        <button className="button-primary catalog-add" onClick={() => { setFeedback(''); setEditor(null); }}>
          <Plus size={17} aria-hidden="true" /> Add labor rate
        </button>
      </div>
      <div className="catalog-filters"><CatalogSearch label="Search labor rates" value={search} onChange={changeSearch} /></div>
      {feedback && <p role="status" className="catalog-status">{feedback}</p>}
      {query.isPending && <p className="catalog-empty" role="status">Loading labor rates…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <CatalogRows label="Labor rates">
              <thead><tr><th scope="col">Rate</th><th scope="col">Hourly cost</th><th scope="col">Actions</th></tr></thead>
              <tbody>{data.items.map((item) => <tr key={item.id}>
                <th scope="row">{item.name}</th><td>{formatPesos(item.hourlyCentavos)}</td>
                <td><RowActions name={item.name} onEdit={() => { setFeedback(''); setEditor(item); }}
                  onDelete={() => { setFeedback(''); setDeleting(item); }} /></td>
              </tr>)}</tbody>
            </CatalogRows>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile"><Timer size={19} aria-hidden="true" /></span>
              <strong>{search.trim() ? 'No matching labor rates' : 'No labor rates yet'}</strong>
            </div>
          )}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
      {editor !== undefined && <LaborDialog rate={editor} close={() => setEditor(undefined)}
        saved={() => { setEditor(undefined); setFeedback('Labor rate saved.'); }} />}
      {deleting && <CatalogDeleteDialog resource={laborResource} entity="Labor rate" record={deleting}
        close={() => setDeleting(undefined)} removed={() => {
          if (page > 1 && data?.items.length === 1) setPage(page - 1);
          setDeleting(undefined);
          setFeedback('Labor rate deleted.');
        }} />}
    </section>
  );
}

function DefaultsForm({ defaults }: { defaults: PricingDefaults }) {
  const client = useQueryClient();
  const [rule, setRule] = useState(() => ruleDraft(defaults.rule));
  const [minimum, setMinimum] = useState(() => decimalUnitInput(defaults.minimumProfitCentavos, 2));
  const [maxDiscount, setMaxDiscount] = useState(() => decimalUnitInput(defaults.maxDiscountBasisPoints, 2));
  const [rounding, setRounding] = useState(() => decimalUnitInput(defaults.roundingCentavos, 2));
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const save = useMutation({
    mutationFn: (input: PricingDefaults) => request('/services/defaults', { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: serviceKey });
      setFeedback('Pricing defaults saved.');
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    setFeedback('');
    setError('');
    const result = pricingDefaultsSchema.safeParse({
      rule: parseRule(rule),
      minimumProfitCentavos: parseDecimalUnits(minimum, 2),
      maxDiscountBasisPoints: parseDecimalUnits(maxDiscount, 2),
      roundingCentavos: parseDecimalUnits(rounding, 2),
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Check the pricing defaults.');
      return;
    }
    save.mutate(result.data);
  }

  return (
    <section className="card panel service-section service-defaults" aria-labelledby="pricing-defaults-title">
      <div className="panel-heading"><h2 id="pricing-defaults-title">Shop pricing defaults</h2>
        <p>Set the fallback price rule and the discount and profit warning thresholds.</p></div>
      <form onSubmit={submit} onChange={() => { setFeedback(''); setError(''); }}>
        <div className="catalog-fields">
          <PriceRuleFields draft={rule} change={setRule} />
          <Amount label="Minimum profit (₱)" value={minimum} change={setMinimum} />
          <Amount label="Discount warning above (%)" value={maxDiscount} change={setMaxDiscount} />
          <Amount label="Round list price to nearest (₱)" value={rounding} change={setRounding} />
        </div>
        <p className="calc-help">List prices round before discounts. Enter 0.01 for centavo rounding.</p>
        {(error || save.isError) && <p role="alert" className="form-error">{error || catalogError(save.error)}</p>}
        {feedback && <p role="status" className="calc-help">{feedback}</p>}
        <div className="service-save-actions">
          <button className="button-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save pricing defaults'}</button>
        </div>
      </form>
    </section>
  );
}

export function PricingDefaultsPage() {
  const query = usePricingDefaults();
  if (query.isPending) return <p className="catalog-empty" role="status">Loading pricing defaults…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  return <DefaultsForm defaults={query.data} />;
}
