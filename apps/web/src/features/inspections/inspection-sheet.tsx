import {
  conditionInstructions, inspectionAcknowledgement, inspectionColumns, inspectionMetadata, inspectionSectionOrder,
  inspectionSections, inspectionTitle, inspectionTypes, installerRole, ownerRole,
} from './inspection-data.js';
import type { Inspection } from './inspection-data.js';

function Signature({ role, name }: { role: string; name: string }) {
  return (
    <div className="inspection-signature">
      <h4>{role}</h4>
      <p className="inspection-signature-name">Printed name <span>{name.trim()}</span></p>
      <p className="inspection-signature-line">Signature</p>
      <p className="inspection-signature-date">Date <span /></p>
    </div>
  );
}

export function InspectionSheet({ inspection, preview }: { inspection: Inspection; preview: boolean }) {
  const { type, details, areas } = inspection;

  return (
    <article id="inspection-sheet" className="inspection-print-sheet" data-preview={preview} aria-labelledby="inspection-sheet-title">
      <header className="inspection-sheet-header">
        <h2 id="inspection-sheet-title">{inspectionTitle}</h2>
        <p>{inspectionTypes[type].label}</p>
      </header>
      <dl className="inspection-sheet-details">
        {inspectionMetadata(inspection).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.trim()}</dd></div>)}
      </dl>
      <section className="inspection-sheet-items" aria-labelledby="inspection-items-title">
        <h3 id="inspection-items-title">Checks before work</h3>
        <p>{conditionInstructions}</p>
        <table className="inspection-table">
          <colgroup><col className="inspection-area-col" /><col className="inspection-condition-col" /><col /></colgroup>
          <thead><tr>{inspectionColumns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          {inspectionSectionOrder.map((section) => {
            const rows = areas.filter((area) => area.section === section);
            if (!rows.length) return null;
            const { title, item, results } = inspectionSections[section];
            return <tbody key={section}>
              <tr className="inspection-sheet-section"><th scope="rowgroup" colSpan={3}>{title}</th></tr>
              {rows.map((area) => (
                <tr key={area.id}>
                  <th scope="row">{area.name.trim() || 'Other ' + item.toLowerCase()}</th>
                  <td><ul className="inspection-condition-marks">{Object.entries(results).map(([value, label]) => {
                    const checked = value === area.result;
                    return <li key={value}>
                      <span className="inspection-mark" aria-hidden="true">{checked ? 'X' : ''}</span>
                      {checked && <span className="sr-only">Selected result </span>}{label}
                    </li>;
                  })}</ul></td>
                  <td className="inspection-sheet-notes">{area.notes.trim()}</td>
                </tr>
              ))}
            </tbody>;
          })}
        </table>
      </section>
      <section className="inspection-sheet-extra" aria-labelledby="inspection-notes-title">
        <h3 id="inspection-notes-title">Additional notes and photo references</h3>
        <p className="inspection-sheet-notes">{details.notes.trim()}</p>
      </section>
      <section className="inspection-signoff" aria-labelledby="inspection-signoff-title">
        <h3 id="inspection-signoff-title">Sign-off before installation</h3>
        <p>{inspectionAcknowledgement}</p>
        <div className="inspection-signatures">
          <Signature role={ownerRole} name={details.owner} />
          <Signature role={installerRole} name={details.installer} />
        </div>
      </section>
    </article>
  );
}
