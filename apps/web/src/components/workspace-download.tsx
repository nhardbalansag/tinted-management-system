import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { getWorkspaceDownload } from '../lib/api.js';
import { saveDownload } from '../lib/download.js';

export function WorkspaceDownload({ path, className, label, children }: {
  path: string; className: string; label?: string; children: ReactNode;
}) {
  const download = useMutation({
    mutationFn: () => getWorkspaceDownload(path),
    onSuccess: saveDownload,
  });
  return <span>
    <button type="button" className={className} aria-label={label} disabled={download.isPending} onClick={() => download.mutate()}>
      {download.isPending ? 'Preparing…' : children}
    </button>
    {download.isError && <small role="alert" className="form-error">
      {download.error instanceof Error ? download.error.message : 'Couldn’t prepare the download.'}
    </small>}
  </span>;
}
