export const inspectionTypes = {
  vehicle: {
    label: 'Car or other vehicle',
    propertyLabel: 'Make, model and plate number',
    areas: ['Front windshield', 'Left front window', 'Right front window', 'Left rear window', 'Right rear window',
      'Rear windshield', 'Sunroof or other glass', 'Nearby trim, paint and seals'],
  },
  ebike: {
    label: 'E-bike',
    propertyLabel: 'Make, model and serial number',
    areas: ['Windscreen or front shield', 'Side panels or canopy glass', 'Display or instrument cover',
      'Frame and surrounding panels', 'Nearby fittings and seals'],
  },
  home: {
    label: 'House windows or doors',
    propertyLabel: 'Property address and rooms',
    areas: ['Window glass and panes', 'Glass doors and sidelights', 'Frames and trim',
      'Hinges, handles and tracks', 'Seals and nearby surfaces'],
  },
  office: {
    label: 'Office windows or doors',
    propertyLabel: 'Site address, floor and rooms',
    areas: ['Window glass and panes', 'Glass doors and sidelights', 'Glass partitions',
      'Frames and trim', 'Handles, hinges and tracks', 'Seals and nearby surfaces'],
  },
} as const;

export const conditions = {
  clear: 'No visible damage',
  damaged: 'Existing damage',
  skipped: 'Not inspected / N/A',
} as const;

export type InspectionType = keyof typeof inspectionTypes;
export type InspectionCondition = keyof typeof conditions;

export interface InspectionArea {
  id: string;
  name: string;
  condition: InspectionCondition | '';
  notes: string;
}

export interface InspectionDetails {
  shop: string;
  reference: string;
  property: string;
  owner: string;
  installer: string;
  date: string;
  time: string;
  notes: string;
}

export interface Inspection {
  type: InspectionType;
  details: InspectionDetails;
  areas: InspectionArea[];
}

export const inspectionTitle = 'Pre-installation condition checklist';
export const ownerRole = 'Property owner or authorized representative';
export const installerRole = 'Installer or shop representative';
export const inspectionAcknowledgement = 'We reviewed the visible condition of the listed areas and the existing damage recorded on this checklist before work began.';
export const conditionInstructions = 'Mark one condition per area. Record the type and exact location of any existing damage.';

export function inspectionMetadata({ type, details }: Inspection) {
  return [
    ['Shop or business', details.shop],
    ['Job or quotation reference', details.reference],
    [inspectionTypes[type].propertyLabel, details.property],
    ['Inspection date and time', [details.date, details.time].filter(Boolean).join(' · ')],
  ] as const;
}
