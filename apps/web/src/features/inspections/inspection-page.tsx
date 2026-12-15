import { useMutation } from '@tanstack/react-query';
import { businessDefaults } from '@tint/shared-types';
import { Download, Plus, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { saveDownload } from '../../lib/download.js';
import { initialInspectionAreas, inspectionSectionOrder, inspectionSections, inspectionTypes, installerRole, ownerRole } from './inspection-data.js';
import type { Inspection, InspectionArea, InspectionDetails, InspectionSection, InspectionType } from './inspection-data.js';
import { InspectionSheet } from './inspection-sheet.js';
import './inspection.css';

const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });

export function InspectionPage() {
  const [type, setType] = useState<InspectionType>('vehicle');
  const [preview, setPreview] = useState(false);
  const [drafts, setDrafts] = useState<Partial<Record<InspectionType, InspectionArea[]>>>({});
  const [properties, setProperties] = useState<Partial<Record<InspectionType, string>>>({});
  const [details, setDetails] = useState<Omit<InspectionDetails, 'property'>>(() => ({
    shop: '', reference: '', owner: '', installer: '', date: businessDate.format(), time: '', notes: '',
  }));
  const areas = drafts[type] ?? initialInspectionAreas(type);
  const property = properties[type] ?? '';
  const inspection = { type, details: { ...details, property }, areas };
  const download = useMutation({
    mutationFn: async (value: Inspection) => {
      const { inspectionPdf } = await import('./inspection-pdf.js');
      return { file: await inspectionPdf(value), filename: 'inspection-' + value.type + (value.details.date ? '-' + value.details.date : '') + '.pdf' };
    },
    onSuccess: saveDownload,
  });
  const fields = [
    ['shop', 'Shop or business'],
    ['reference', 'Job or quotation reference'],
    ['owner', ownerRole],
    ['installer', installerRole],
  ] as const;

  function changeDetails(field: keyof typeof details, value: string) {
    setDetails((current) => ({ ...current, [field]: value }));
  }

  function changeAreas(update: (current: InspectionArea[]) => InspectionArea[]) {
    setDrafts((current) => ({ ...current, [type]: update(current[type] ?? initialInspectionAreas(type)) }));
  }

  function changeArea(id: string, patch: Partial<Omit<InspectionArea, 'id'>>) {
    changeAreas((current) => current.map((area) => area.id === id ? { ...area, ...patch } : area));
  }

  function addArea(section: InspectionSection) {
    const area: InspectionArea = { id: crypto.randomUUID(), section, name: '', result: '', notes: '' };
    changeAreas((current) => [...current, area]);
  }

  return (
    <div className="inspection-page">
      <div className="page-heading inspection-screen">
        <div>
          <h1>Inspection checklists</h1>
          <p>Check the property with the owner before installation. Enter your findings here or print a blank checklist.</p>
        </div>
        <div className="inspection-actions">
          <button type="button" className="button-secondary" aria-controls="inspection-sheet" aria-expanded={preview}
            onClick={() => setPreview((current) => !current)}>
            {preview ? 'Edit checklist' : 'Preview'}
          </button>
          <button type="button" className="button-secondary" onClick={() => window.print()}>
            <Printer size={17} aria-hidden="true" /> Print
          </button>
          <button type="button" className="button-primary catalog-add" disabled={download.isPending}
            onClick={() => download.mutate(inspection)}>
            <Download size={17} aria-hidden="true" /> {download.isPending ? 'Preparing PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>
      {download.isError && <p role="alert" className="form-error inspection-screen">Couldn’t generate the PDF. Try again or use Print.</p>}
      {!preview && (
        <div className="inspection-editor inspection-screen">
          <section className="card panel" aria-labelledby="inspection-details-title">
            <header className="panel-heading"><h2 id="inspection-details-title">Inspection details</h2></header>
            <div className="catalog-fields">
              <label className="catalog-field">
                <span>Property type</span>
                <select value={type} onChange={(event) => setType(event.target.value as InspectionType)}>
                  {Object.entries(inspectionTypes).map(([value, category]) => <option key={value} value={value}>{category.label}</option>)}
                </select>
              </label>
              <label className="catalog-field">
                <span>{inspectionTypes[type].propertyLabel}</span>
                <input maxLength={180} value={property} onChange={(event) => {
                  const { value } = event.target;
                  setProperties((current) => ({ ...current, [type]: value }));
                }} />
              </label>
              {fields.map(([field, label]) => <label key={field} className="catalog-field">
                <span>{label}</span>
                <input maxLength={120} value={details[field]} onChange={(event) => changeDetails(field, event.target.value)} />
              </label>)}
              <label className="catalog-field">
                <span>Inspection date</span>
                <input type="date" value={details.date} onChange={(event) => changeDetails('date', event.target.value)} />
              </label>
              <label className="catalog-field">
                <span>Inspection time</span>
                <input type="time" value={details.time} onChange={(event) => changeDetails('time', event.target.value)} />
              </label>
            </div>
          </section>
          <section className="card panel" aria-labelledby="condition-editor-title">
            <header className="panel-heading">
              <h2 id="condition-editor-title">Checks before work</h2>
              <p>Describe any existing damage or operation issue. Include its location and a photo reference if available.</p>
            </header>
            {inspectionSectionOrder.map((section) => {
              const labels = inspectionSections[section];
              return <section className="inspection-editor-section" key={section} aria-labelledby={'inspection-edit-' + section}>
                <h3 id={'inspection-edit-' + section}>{labels.title}</h3>
                {areas.filter((area) => area.section === section).map((area, index) => (
                  <fieldset className="vehicle-window" key={area.id}>
                    <legend>{labels.item} {index + 1}</legend>
                    <div className="catalog-fields">
                      <label className="catalog-field">
                        <span>{labels.field}</span>
                        <input value={area.name} maxLength={100} onChange={(event) => changeArea(area.id, { name: event.target.value })} />
                      </label>
                      <label className="catalog-field">
                        <span>Result</span>
                        <select value={area.result}
                          onChange={(event) => changeArea(area.id, { result: event.target.value as InspectionArea['result'] })}>
                          <option value="">Leave blank for on-site inspection</option>
                          {Object.entries(labels.results).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      <label className="catalog-field catalog-field-wide">
                        <span>{labels.notes}</span>
                        <textarea rows={2} maxLength={500} value={area.notes}
                          onChange={(event) => changeArea(area.id, { notes: event.target.value })} />
                      </label>
                    </div>
                    {areas.length > 1 && <div className="vehicle-window-actions">
                      <button type="button" className="button-secondary" aria-label={'Remove ' + labels.item.toLowerCase() + ' ' + (index + 1)}
                        onClick={() => changeAreas((current) => current.filter((row) => row.id !== area.id))}>
                        <Trash2 size={16} aria-hidden="true" /> Remove
                      </button>
                    </div>}
                  </fieldset>
                ))}
                <button type="button" className="button-secondary" onClick={() => addArea(section)}>
                  <Plus size={16} aria-hidden="true" /> Add {labels.item.toLowerCase()}
                </button>
              </section>;
            })}
            <label className="catalog-field inspection-extra-editor">
              <span>Additional notes and photo references</span>
              <textarea rows={3} maxLength={1500} value={details.notes} onChange={(event) => changeDetails('notes', event.target.value)} />
            </label>
          </section>
          <p className="calc-help">Print or save the checklist before leaving this page. Both parties can sign the printed copy.</p>
        </div>
      )}
      <InspectionSheet inspection={inspection} preview={preview} />
    </div>
  );
}
