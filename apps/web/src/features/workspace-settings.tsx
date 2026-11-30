import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getWorkspaceSettings, ApiError, sessionKey, workspaceSettingsKey } from '../lib/api.js';

export function WorkspaceSettings() {
  const queryClient = useQueryClient();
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
    </>
  );
}
