import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { getWorkspaceSettings, ApiError, sessionKey, workspaceSettingsKey } from '../lib/api.js';
import { BackupDialog } from './workspace-backup.js';

export function WorkspaceSettings() {
  const queryClient = useQueryClient();
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupStarted, setBackupStarted] = useState(false);
  const settings = useQuery({
    queryKey: workspaceSettingsKey,
    queryFn: ({ signal }) => getWorkspaceSettings(signal),
    retry: false,
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Workspace settings</h1>
          <p>View the currency and timezone used for shop operations.</p>
        </div>
      </div>
      <section className="card panel settings-panel" aria-labelledby="business-defaults">
        <div className="panel-heading"><h2 id="business-defaults">Business defaults</h2></div>
        {settings.isPending && <p className="settings-state" role="status">Loading settings…</p>}
        {settings.isError && (
          <div className="settings-state">
            <p role="alert">{settings.error instanceof ApiError ? settings.error.message : 'Couldn’t load settings.'}</p>
            <button
              className="button-primary" disabled={settings.isFetching}
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: sessionKey });
                void settings.refetch();
              }}
            >Try again</button>
          </div>
        )}
        {settings.data && (
          <dl className="settings-list">
            <div><dt>Currency</dt><dd>{settings.data.currency}</dd></div>
            <div><dt>Business timezone</dt><dd>{settings.data.timezone}</dd></div>
          </dl>
        )}
      </section>
      <section className="card panel settings-panel" aria-labelledby="workspace-audit">
        <div className="panel-heading"><h2 id="workspace-audit">Audit history</h2>
          <p>Review account activity and recorded changes to shop records.</p>
        </div>
        <Link className="button-secondary settings-action" to="/settings/audit">View audit history</Link>
      </section>
      <section className="card panel settings-panel" aria-labelledby="workspace-backups">
        <div className="panel-heading"><h2 id="workspace-backups">Database backups</h2>
          <p>Backups include private customer and financial records. Store them in a private location.</p>
        </div>
        <button className="button-primary settings-action" onClick={() => {
          setBackupStarted(false);
          setBackupOpen(true);
        }}>Download database backup</button>
        {backupStarted && <p className="settings-state" role="status">Backup download started.</p>}
        <div className="settings-recovery">
          <h3>Restore to a new database</h3>
          <p>Run the recovery command from the checkout folder and point the workspace at the recovered file.</p>
          <code>npm run db:restore -- backup.sqlite recovered.sqlite</code>
        </div>
      </section>
      {backupOpen && <BackupDialog close={() => setBackupOpen(false)} downloaded={() => {
        setBackupOpen(false);
        setBackupStarted(true);
      }} />}
    </>
  );
}
