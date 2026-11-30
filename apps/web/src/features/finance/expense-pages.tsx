import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { paymentMethods } from '@tint/shared-types';
import type { Expense, ExpenseCategory } from '@tint/shared-types';
import { expenseCategoryInputSchema, expenseInputSchema, expenseReversalInputSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { InventoryFormActions } from '../inventory/inventory-controls.js';
import {
  CatalogDialog, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, catalogError, useCatalogPage, useCatalogSave,
} from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { expenseCategoryResource, expenseResource, useExpenseCategories } from './finance-api.js';
import { CashFields, FinanceDialog, formatCashDate, formValue, readCashFields, TransactionDate } from './finance-controls.js';

function ExpenseDialog({ categories, close }: { categories: ExpenseCategory[]; close: () => void }) {
  return (
    <FinanceDialog title="Record operating expense" action="Save expense" path="/expenses" close={close} schema={expenseInputSchema}
      fields={(data) => ({
        ...readCashFields(data), categoryId: Number(formValue(data, 'categoryId')),
        description: formValue(data, 'description'), payee: formValue(data, 'payee'), note: formValue(data, 'note'),
      })}>
      <Field label="Description" wide><input name="description" required maxLength={160} /></Field>
      <Field label="Expense category">
        <select name="categoryId" defaultValue="" required>
          <option value="">Choose a category</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </Field>
      <Field label="Payee"><input name="payee" maxLength={120} /></Field>
      <CashFields dateLabel="Date paid" />
      <Field label="Expense notes" wide><textarea name="note" rows={2} maxLength={500} /></Field>
    </FinanceDialog>
  );
}

function ReversalDialog({ entry, close }: { entry: Expense; close: () => void }) {
  return (
    <FinanceDialog title="Reverse expense" action="Save reversal" path={'/expenses/' + entry.id + '/reversal'}
      close={close} schema={expenseReversalInputSchema}
      fields={(data) => ({ occurredOn: formValue(data, 'occurredOn'), reason: formValue(data, 'reason') })}>
      <p className="finance-form-hint catalog-field-wide">{entry.description} · {formatPesos(entry.amountCentavos)}</p>
      <TransactionDate label="Reversal date" minimum={entry.occurredOn} />
      <Field label="Reversal reason" wide><textarea name="reason" rows={3} maxLength={500} required /></Field>
    </FinanceDialog>
  );
}

export function ExpensesPage() {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [reversing, setReversing] = useState<Expense>();
  const options = useExpenseCategories();
  const term = search.trim();
  const query = useQuery({
    queryKey: [...expenseResource.queryKey, 'expenses', term, page, categoryId],
    queryFn: ({ signal }) => expenseResource.list({ q: term, page, filters: categoryId ? { categoryId } : undefined }, signal),
    retry: false,
  });
  return (
    <section className="card catalog-card" aria-labelledby="finance-expenses-heading">
      <div className="catalog-toolbar">
        <div><h2 id="finance-expenses-heading">Operating expenses</h2><p>Track paid costs such as rent, utilities, and transport.</p></div>
        <button type="button" className="button-primary catalog-add" disabled={!options.data?.length} onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" />Record expense
        </button>
      </div>
      <div className="catalog-filters">
        <CatalogSearch label="Search expenses" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
        <label className="catalog-filter"><span className="sr-only">Filter expense category</span>
          <select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {options.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
      </div>
      {options.isError && <CatalogLoadError error={options.error} retry={() => void options.refetch()} />}
      {options.data?.length === 0 && <p className="catalog-empty"><Link className="customer-link" to="/finances/categories">Add an expense category</Link></p>}
      {query.isPending && <p role="status" className="catalog-empty">Loading expenses…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <>
        {query.data.items.length ? <CatalogRows label="Expense ledger">
          <thead><tr><th scope="col">Expense</th><th scope="col">Category</th><th scope="col">Date paid</th>
            <th scope="col">Method</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
          <tbody>{query.data.items.map((entry) => <tr key={entry.id}>
            <th scope="row">{entry.description}
              {entry.payee && <span className="catalog-cell-meta">{entry.payee}</span>}
              {entry.note && <span className="catalog-cell-meta">{entry.note}</span>}
            </th>
            <td>{entry.categoryName}</td>
            <td className="catalog-number">{formatCashDate(entry.occurredOn)}</td>
            <td>{paymentMethods[entry.method]}{entry.reference && <span className="catalog-cell-meta">{entry.reference}</span>}</td>
            <td className="catalog-number">{formatPesos(entry.amountCentavos)}</td>
            <td>{entry.reversal ? <>Reversed<span className="catalog-cell-meta">{formatCashDate(entry.reversal.occurredOn)} · {entry.reversal.reason}</span></>
              : 'Posted'}</td>
            <td>{entry.reversal ? '—' : <button type="button" className="button-secondary"
              aria-label={'Reverse expense ' + entry.description} onClick={() => setReversing(entry)}>Reverse</button>}</td>
          </tr>)}</tbody>
        </CatalogRows> : <p className="catalog-empty">{term || categoryId ? 'No matching expenses' : 'No expenses recorded'}</p>}
        <CatalogPager data={query.data} onChange={setPage} />
      </>}
      {adding && options.data && <ExpenseDialog categories={options.data} close={() => setAdding(false)} />}
      {reversing && <ReversalDialog entry={reversing} close={() => setReversing(undefined)} />}
    </section>
  );
}

function CategoryDialog({ source, close }: { source: ExpenseCategory | undefined; close: () => void }) {
  const [validation, setValidation] = useState('');
  const save = useCatalogSave(expenseCategoryResource, source?.id, close);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = expenseCategoryInputSchema.safeParse({ name: formValue(new FormData(event.currentTarget), 'name') });
    if (!parsed.success) {
      setValidation(parsed.error.issues[0]?.message ?? 'Check the category name.');
      return;
    }
    setValidation('');
    save.mutate(parsed.data);
  }
  return (
    <CatalogDialog title={source ? 'Rename expense category' : 'Add expense category'} close={close} busy={save.isPending}>
      <form onSubmit={submit}>
        <Field label="Category name"><input name="name" required maxLength={80} defaultValue={source?.name ?? ''} /></Field>
        {validation && <p className="form-error" role="alert">{validation}</p>}
        {save.isError && <p className="form-error" role="alert">{catalogError(save.error)}</p>}
        <InventoryFormActions pending={save.isPending} cancel={close} action="Save category" />
      </form>
    </CatalogDialog>
  );
}

export function ExpenseCategoriesPage() {
  const { query, search, changeSearch, setPage } = useCatalogPage(expenseCategoryResource);
  const [editing, setEditing] = useState<{ category?: ExpenseCategory }>();
  return (
    <section className="card catalog-card" aria-labelledby="expense-categories-heading">
      <div className="catalog-toolbar">
        <h2 id="expense-categories-heading">Expense categories</h2>
        <button className="button-primary catalog-add" type="button" onClick={() => setEditing({})}>
          <Plus size={16} aria-hidden="true" />Add expense category
        </button>
      </div>
      <div className="catalog-filters"><CatalogSearch value={search} onChange={changeSearch} label="Search expense categories" /></div>
      {query.isPending && <p role="status" className="catalog-empty">Loading expense categories…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <>
        {query.data.items.length ? <CatalogRows label="Expense categories">
          <thead><tr><th scope="col">Name</th><th scope="col">Actions</th></tr></thead>
          <tbody>{query.data.items.map((category) => <tr key={category.id}>
            <th scope="row">{category.name}</th>
            <td><button type="button" className="button-secondary" aria-label={'Rename ' + category.name}
              onClick={() => setEditing({ category })}>Rename</button></td>
          </tr>)}</tbody>
        </CatalogRows> : <p className="catalog-empty">No matching expense categories</p>}
        <CatalogPager data={query.data} onChange={setPage} />
      </>}
      {editing && <CategoryDialog source={editing.category} close={() => setEditing(undefined)} />}
    </section>
  );
}
