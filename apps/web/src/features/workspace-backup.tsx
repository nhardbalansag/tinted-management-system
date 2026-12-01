import { useState } from 'react';
import type { FormEvent } from 'react';
import { saveDownload } from '../lib/download.js';
import { InventoryFormActions } from './inventory/inventory-controls.js';
import { CatalogDialog, catalogError } from './materials/catalog-controls.js';

export function BackupDialog({ mode, close, completed }: {
  mode: 'backup' | 'restore'; close: () => void; completed: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    setError('');
    try {
      const { exportWorkspace, importWorkspace } = await import('../workspace/database.js');
      if (mode === 'restore') {
        const file = new FormData(form).get('file');
        if (!(file instanceof File) || !file.size) throw new Error('Choose a Tint Shop backup file.');
        await importWorkspace(file);
      } else {
        saveDownload(await exportWorkspace());
      }
      completed();
    } catch (cause) {
      setError(catalogError(cause));
    } finally {
      setPending(false);
    }
  }

  const restoring = mode === 'restore';
  return <CatalogDialog title={restoring ? 'Restore workspace backup' : 'Download database backup'} close={close} busy={pending}>
    <form onSubmit={(event) => void submit(event)}>
      <div className="catalog-fields">
        {restoring ? <>
          <p className="catalog-field-wide finance-form-hint">The backup will replace the records in this browser. Download a backup of your current records first if you need to keep them.</p>
          <label className="catalog-field-wide">
            Backup file
            <input name="file" type="file" accept=".sqlite,.sqlite3,.db" required />
          </label>
        </> : <p className="catalog-field-wide finance-form-hint">The backup contains your shop records. Keep it somewhere private.</p>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {pending && <p className="finance-form-hint" role="status">{restoring ? 'Validating and saving records…' : 'Preparing the database snapshot…'}</p>}
      <InventoryFormActions pending={pending} cancel={close} action={restoring ? 'Replace workspace' : 'Download backup'} />
    </form>
  </CatalogDialog>;
}
