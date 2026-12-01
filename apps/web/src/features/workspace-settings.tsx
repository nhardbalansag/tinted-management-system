import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { getWorkspaceSettings, ApiError, workspaceSettingsKey } from '../lib/api.js';
import { BackupDialog } from './workspace-backup.js';

export function WorkspaceSettings() {
  const queryClient = useQueryClient();
  const [backupMode, setBackupMode] = useState<'backup' | 'restore'>();
  const [backupStatus, setBackupStatus] = useState('');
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
              onClick={() => void settings.refetch()}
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
          <p>Review recorded changes to shop records.</p>
        </div>
        <Link className="button-secondary settings-action" to="/settings/audit">View audit history</Link>
      </section>
      <section className="card panel settings-panel" aria-labelledby="workspace-backups">
        <div className="panel-heading"><h2 id="workspace-backups">Database backups</h2>
          <p>Records are saved in this browser. Download a backup to keep a copy or move the workspace to another browser.</p>
        </div>
        <button className="button-primary settings-action" onClick={() => {
          setBackupStatus('');
          setBackupMode('backup');
        }}>Download database backup</button>
        <div className="settings-recovery">
          <button className="button-secondary" onClick={() => {
            setBackupStatus('');
            setBackupMode('restore');
          }}>Restore from backup</button>
        </div>
        {backupStatus && <p className="settings-state" role="status">{backupStatus}</p>}
      </section>
      {backupMode && <BackupDialog mode={backupMode} close={() => setBackupMode(undefined)} completed={() => {
        if (backupMode === 'restore') void queryClient.invalidateQueries();
        setBackupStatus(backupMode === 'restore' ? 'Workspace restored.' : 'Backup download started.');
        setBackupMode(undefined);
      }} />}
    </>
  );
}
