const buildingOperations = ['Windows open and close', 'Glass doors open and close', 'Latches and locks engage'] as const;

export const inspectionTypes = {
  vehicle: {
    label: 'Car or other vehicle',
    propertyLabel: 'Make, model and plate number',
    visible: ['Front windshield', 'Left front window', 'Right front window', 'Left rear window', 'Right rear window',
      'Rear windshield', 'Sunroof or other glass', 'Nearby trim, paint and seals'],
    operation: [
      'Each window raises and lowers', 'Headlights (low and high beam)', 'Turn signals and hazard lights',
      'Brake lights', 'Tail lights and reverse lights', 'Interior lights', 'Horn', 'Door locks and switches',
      'Wipers and washers', 'Dashboard warning and indicator lights', 'Dashboard LCD / instrument display',
      'Infotainment screen and controls', 'A/C cooling', 'Cabin fan / blower speeds', 'Rear window defogger',
    ],
  },
  ebike: {
    label: 'E-bike',
    propertyLabel: 'Make, model and serial number',
    visible: ['Windscreen or front shield', 'Side panels or canopy glass', 'Display or instrument cover',
      'Frame and surrounding panels', 'Nearby fittings and seals'],
    operation: ['Power switch and controls', 'Headlight', 'Turn signals', 'Brake light and tail light',
      'Dashboard indicators and LCD', 'Horn', 'Windows or canopy controls'],
  },
  home: {
    label: 'House windows or doors',
    propertyLabel: 'Property address and rooms',
    visible: ['Window glass and panes', 'Glass doors and sidelights', 'Frames and trim',
      'Hinges, handles and tracks', 'Seals and nearby surfaces'],
    operation: buildingOperations,
  },
  office: {
    label: 'Office windows or doors',
    propertyLabel: 'Site address, floor and rooms',
    visible: ['Window glass and panes', 'Glass doors and sidelights', 'Glass partitions',
      'Frames and trim', 'Handles, hinges and tracks', 'Seals and nearby surfaces'],
    operation: buildingOperations,
  },
} as const;

export const inspectionSections = {
  visible: {
    title: 'Visible condition',
    item: 'Area',
    field: 'Area or pane',
    notes: 'Damage, location and photo reference',
    results: { clear: 'No visible damage', damaged: 'Existing damage', skipped: 'Not inspected / N/A' },
  },
  operation: {
    title: 'Operation checks',
    item: 'Operation check',
    field: 'Component or function',
    notes: 'Issue, location and photo reference',
    results: { working: 'Working', issue: 'Issue found', notTested: 'Not tested / N/A' },
  },
} as const;

export type InspectionType = keyof typeof inspectionTypes;
export type InspectionSection = keyof typeof inspectionSections;
export const inspectionSectionOrder = Object.keys(inspectionSections) as InspectionSection[];

export interface InspectionArea {
  id: string;
  section: InspectionSection;
  name: string;
  result: keyof typeof inspectionSections.visible.results | keyof typeof inspectionSections.operation.results | '';
  notes: string;
}

export function initialInspectionAreas(type: InspectionType): InspectionArea[] {
  return inspectionSectionOrder.flatMap((section) => inspectionTypes[type][section].map((name, index) => ({
    id: section + '-' + index, section, name, result: '', notes: '',
  })));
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
export const inspectionAcknowledgement = 'We reviewed the checks and findings recorded on this checklist before work began.';
export const conditionInstructions = 'Mark one result per item. Describe any existing damage or operation issue and where it was observed.';
export const inspectionColumns = ['Area or check', 'Result', 'Notes and photo reference'] as const;

export function inspectionMetadata({ type, details }: Inspection) {
  return [
    ['Shop or business', details.shop],
    ['Job or quotation reference', details.reference],
    [inspectionTypes[type].propertyLabel, details.property],
    ['Inspection date and time', [details.date, details.time].filter(Boolean).join(' · ')],
  ] as const;
}
