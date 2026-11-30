import { Link, useNavigate } from 'react-router';
import { catalogError } from '../materials/catalog-controls.js';
import { useConvertQuotation, useJobForQuotation } from './job-api.js';

export function QuotationJobAction({ quotationId }: { quotationId: number }) {
  const job = useJobForQuotation(quotationId);
  const navigate = useNavigate();
  const convert = useConvertQuotation(({ id }) => { void navigate('/job-orders/' + id); });

  if (job.isPending) return <p className="quote-hint" role="status">Checking job order…</p>;
  if (job.isError) return <div className="quote-actions">
    <p role="alert">{catalogError(job.error)}</p>
    <button className="button-secondary" type="button" onClick={() => void job.refetch()}>Retry job lookup</button>
  </div>;
  if (job.data) return <Link className="button-primary catalog-add" to={'/job-orders/' + job.data.id}>Open job order</Link>;
  return (
    <div className="quote-actions">
      <button type="button" className="button-primary" disabled={convert.isPending} onClick={() => convert.mutate(quotationId)}>
        {convert.isPending ? 'Creating…' : 'Create job order'}
      </button>
      {convert.isError && <p className="form-error" role="alert">{catalogError(convert.error)}</p>}
    </div>
  );
}
