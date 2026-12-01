import { useState } from 'react';
import type { FormEvent } from 'react';
import { downloadBackup } from '../lib/api.js';
import { Field } from './calculator/calculator-inputs.js';
import { InventoryFormActions } from './inventory/inventory-controls.js';
import { CatalogDialog, catalogError } from './materials/catalog-controls.js';

export function BackupDialog({ close, downloaded }: { close: () => void; downloaded: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    form.reset();
    setPending(true);
    setError('');
    try {
      const { filename, file } = await downloadBackup(password);
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      downloaded();
    } catch (cause) {
      setError(catalogError(cause));
    } finally {
      setPending(false);
    }
  }

  return <CatalogDialog title="Download database backup" close={close} busy={pending}>
    <form onSubmit={(event) => void submit(event)}>
      <div className="catalog-fields">
        <p className="catalog-field-wide finance-form-hint">Confirm your owner password to export the workspace database.</p>
        <Field label="Owner password" wide>
          <input name="password" type="password" autoComplete="current-password" maxLength={128} required />
        </Field>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {pending && <p className="finance-form-hint" role="status">Preparing the database snapshot…</p>}
      <InventoryFormActions pending={pending} cancel={close} action="Download backup" />
    </form>
  </CatalogDialog>;
}
