import type { WindowPosition } from '@tint/shared-types';

interface GlassSource {
  publisher: string;
  url: string;
}

export interface PublishedPane {
  position: WindowPosition;
  name?: string;
  widthMm: number;
  heightMm: number;
  part: string;
  source: GlassSource;
}

export interface PublishedGlassFitment {
  from: number;
  through: number;
  fitment: string;
  panes: readonly PublishedPane[];
}

function tradeListing(path: string): GlassSource {
  return { publisher: 'Volza trade listing', url: 'https://www.volza.com/p/' + path + '/' };
}

function supplierCatalog(path: string): GlassSource {
  return { publisher: 'Szyby24 glass catalog', url: 'https://szyby24.pl/en/' + path };
}

const philippineGlass = tradeListing('glass-model/hsn-code-7007211000/import-data/imports-in-philippines');
const glassExports = tradeListing('glass-model/hsn-code-7007211000/export-data/exports-from-china/destination-philippines');
const thickGlass = tradeListing('thick-glass/import-data/imports-in-philippines/hsn-code-7007');
const toyotaExports = tradeListing('toyota-car-windshield/export-data/exports-from-china');
const sharedHiluxFortuner = {
  position: 'windshield', widthMm: 1432, heightMm: 852, part: 'UN126-L-VP LFW-X', source: toyotaExports,
} as const;
const avanzaVeloz = {
  from: 2022, through: 2025, fitment: 'Front-wheel-drive model (W100 series)',
  panes: [{ position: 'windshield', widthMm: 1379, heightMm: 946, part: 'AVANZA-22-L-CP LFW-X', source: toyotaExports }],
} as const;
const mirage = {
  from: 2014, through: 2025, fitment: 'Mirage or Mirage G4 windshield with the listed XYG pattern',
  panes: [{ position: 'windshield', widthMm: 1325, heightMm: 935, part: 'MIRAGE-12-VCP LFW-X',
    source: tradeListing('thick-glass/import-data/imports-in-philippines') }],
} as const;
const ertigaXl7 = {
  position: 'windshield', widthMm: 1420, heightMm: 995, part: 'MA-ERTIGA-19 LFW-X',
  source: tradeListing('windshield-seal/hsn-code-7007-2110/import-data'),
} as const;

// Values are the catalog or shipment description's glass dimensions in millimetres.
// Use the part and body information to distinguish runs sold in the same model year.
export const publishedGlassByVehicle: Readonly<Record<string, readonly PublishedGlassFitment[]>> = {
  'Toyota/Vios/sedan/2014': [
    { from: 2014, through: 2017, fitment: 'XP150 sedan, before the 2018 facelift', panes: [
      { position: 'windshield', widthMm: 1330, heightMm: 935, part: 'XP150-13-L-VCP LFW-X', source: philippineGlass },
      { position: 'frontSide', name: 'Left front door glass', widthMm: 988, heightMm: 483, part: 'SC30-SED FD-LH',
        source: tradeListing('toyota-door-glass/export-data/exports-from-china') },
    ] },
  ],
  'Toyota/Wigo/hatchback/2014': [
    { from: 2019, through: 2019, fitment: 'First-generation Wigo, 2019 listed application', panes: [
      { position: 'windshield', widthMm: 1270, heightMm: 764, part: 'SAIGLASS Wigo 2019',
        source: tradeListing('toyota-glass/import-data/origin-vietnam') },
    ] },
  ],
  'Toyota/Camry/sedan/2014': [
    { from: 2019, through: 2020, fitment: 'XV70 sedan, listed 190 mm bracket and rain sensor pattern', panes: [
      { position: 'windshield', widthMm: 1510, heightMm: 917, part: 'ACV70-L-VCS-1Z LFW-X',
        source: tradeListing('toyota-glass/hsn-code-70072110/export-data/exports-from-china') },
    ] },
  ],
  'Toyota/Corolla Cross/suv/2020': [
    { from: 2021, through: 2025, fitment: 'Corolla Cross with the listed camera and sensor glass', panes: [
      { position: 'windshield', widthMm: 1405, heightMm: 898, part: '56101-16906',
        source: supplierCatalog('cross-2021-/32226-toyota-corolla-cross-2021-akukamsens--0-5907191366531') },
    ] },
  ],
  'Toyota/RAV4/suv/2014': [
    { from: 2018, through: 2018, fitment: 'XA40, listed camera and heated glass', panes: [
      { position: 'windshield', widthMm: 1465, heightMm: 888, part: '56101-42B50',
        source: supplierCatalog('iv-2013-2019/29759-toyota-rav4-xa40-2018-akuantkamsensogrz--5907191309033') },
    ] },
    { from: 2019, through: 2025, fitment: 'XA50, listed camera and sensor windshield and privacy rear glass', panes: [
      { position: 'windshield', widthMm: 1490, heightMm: 938, part: '56101-42911',
        source: supplierCatalog('v-2019-/27653-toyota-rav4-xa50-2019-kamerasensor--0-5907191309354') },
      { position: 'rearWindshield', widthMm: 1307, heightMm: 514, part: '68105-42310',
        source: supplierCatalog('v-2019-/33780-toyota-rav4-xa50-2019-tylna-ciemnografitowa--5907191384498') },
    ] },
  ],
  'Toyota/Avanza/mpv/2014': [avanzaVeloz],
  'Toyota/Veloz/mpv/2022': [avanzaVeloz],
  'Toyota/Innova/mpv/2014': [
    { from: 2016, through: 2026, fitment: 'AN140 Innova', panes: [
      { position: 'windshield', widthMm: 1450, heightMm: 1057, part: 'AN140-L-VP LFW-X',
        source: tradeListing('toyota-innova/hsn-code-7007211000/export-data') },
      { position: 'rearWindshield', widthMm: 1465, heightMm: 487, part: 'AN140 RW-H-X', source: thickGlass },
    ] },
  ],
  'Toyota/Fortuner/suv/2014': [
    { from: 2016, through: 2019, fitment: 'AN150/AN160, before the 2020 facelift', panes: [sharedHiluxFortuner] },
  ],
  'Toyota/Hilux/pickup/2014': [
    { from: 2016, through: 2019, fitment: 'AN120/AN130 Revo, before the 2020 facelift', panes: [sharedHiluxFortuner] },
    { from: 2020, through: 2025, fitment: 'AN120/AN130 Revo facelift', panes: [
      { position: 'windshield', widthMm: 1432, heightMm: 852, part: 'UN126-19-L-VCP-1Z LFW-X',
        source: tradeListing('pick-glass/import/import-in-philippines/hsn-code-7007') },
    ] },
  ],
  'Toyota/Hiace/van/2014': [
    { from: 2014, through: 2018, fitment: 'H200 narrow-body, listed one-hole rear glass', panes: [
      { position: 'windshield', widthMm: 1478, heightMm: 787, part: 'RH200 LFW-X', source: thickGlass },
      { position: 'rearWindshield', widthMm: 1429, heightMm: 585, part: 'RH200 RW-X',
        source: tradeListing('automotive-glass-or-glass-ampoules/buyers-directory/buyers-in-philippines') },
    ] },
    { from: 2019, through: 2025, fitment: 'H300 body', panes: [
      { position: 'windshield', widthMm: 1699, heightMm: 949, part: 'RH300-VCP LFW-X', source: glassExports },
    ] },
  ],
  'Toyota/Raize/suv/2022': [
    { from: 2022, through: 2025, fitment: 'A200-series with the listed XYG pattern', panes: [
      { position: 'windshield', widthMm: 1358, heightMm: 881, part: 'TY-A200-2Z LFW-X',
        source: tradeListing('toyota-suv/hsn-code-70072110/import-data') },
    ] },
  ],
  'Toyota/Rush/mpv/2018': [
    { from: 2018, through: 2025, fitment: 'F800-series Rush', panes: [
      { position: 'windshield', widthMm: 1350, heightMm: 855, part: 'TY-F800 LFW-X',
        source: tradeListing('toyota-suv/hsn-code-70072110/import-data') },
    ] },
  ],
  'Mitsubishi/Mirage/hatchback/2014': [mirage],
  'Mitsubishi/Mirage G4/sedan/2014': [mirage],
  'Mitsubishi/Xpander/mpv/2018': [
    { from: 2018, through: 2018, fitment: '2018 body with the listed Benson windshield', panes: [
      { position: 'windshield', widthMm: 1417, heightMm: 1178, part: 'MIT-XPD-17-L-VP LFW-X (Benson)',
        source: tradeListing('xpd/import-data/imports-in-vietnam/origin-china') },
    ] },
    { from: 2019, through: 2019, fitment: '2019 Xpander with the listed replacement glass', panes: [
      { position: 'windshield', widthMm: 1408, heightMm: 1076, part: 'SAIGLASS Xpander 2019',
        source: tradeListing('mitsubishi/hsn-code-70071110/export-data/destination-vietnam') },
      { position: 'rearWindshield', widthMm: 1245, heightMm: 493, part: 'MIT-XPD-17 RW-H-X (Benson)',
        source: tradeListing('xpd/export-data/destination-vietnam') },
    ] },
  ],
  'Mitsubishi/Strada/pickup/2014': [
    { from: 2019, through: 2023, fitment: 'Facelift L200 / Strada with the listed camera and sensor glass', panes: [
      { position: 'windshield', widthMm: 1485, heightMm: 828, part: '6102B836',
        source: supplierCatalog('l200-v-2015-/25807-mitsubishi-l200-2019-kamerasensor--5907191205076') },
    ] },
  ],
  'Honda/City/sedan/2014': [
    { from: 2015, through: 2015, fitment: 'GM6 sedan, 2015 listed application', panes: [
      { position: 'windshield', widthMm: 1377, heightMm: 1022, part: 'SAIGLASS City 2015',
        source: tradeListing('medway-or-city-or-estat/hsn-code-70071110/export-data') },
    ] },
    { from: 2020, through: 2025, fitment: 'GN sedan, with the listed XYG pattern', panes: [
      { position: 'windshield', widthMm: 1406, heightMm: 1091, part: 'HON-CITY-20-L-CP LFW-X',
        source: tradeListing('honda-city/hsn-code-7007211000/import-data/origin-china') },
    ] },
  ],
  'Honda/City Hatchback/hatchback/2021': [
    { from: 2021, through: 2025, fitment: 'GN hatchback with the listed XYG pattern', panes: [
      { position: 'windshield', widthMm: 1406, heightMm: 1091, part: 'HON-CITY-20-L-VCP LFW-X',
        source: tradeListing('honda-city/hsn-code-7007-2110/import-data') },
    ] },
  ],
  'Honda/Civic/sedan/2014': [
    { from: 2016, through: 2021, fitment: '10th-generation Civic sedan (FC), listed 2SV-L glass', panes: [
      { position: 'windshield', widthMm: 1470, heightMm: 1017, part: '2SV-L LFW',
        source: tradeListing('honda-or-cbr/hsn-code-7007-2110/suppliers-directory') },
    ] },
  ],
  'Honda/CR-V/suv/2014': [
    { from: 2014, through: 2015, fitment: 'Fourth-generation RM1–RM4 body', panes: [
      { position: 'windshield', widthMm: 1466, heightMm: 1060, part: 'RM4-L-VCP LFW-X', source: philippineGlass },
    ] },
    { from: 2017, through: 2022, fitment: 'Fifth-generation RW body, listed camera pattern', panes: [
      { position: 'windshield', widthMm: 1452, heightMm: 1019, part: 'CRV-17-L-VCS-1Z LFW-X',
        source: tradeListing('thick-glass/export-data/destination-philippines') },
    ] },
  ],
  'Foton/View Traveller/van/2014': [
    { from: 2014, through: 2018, fitment: 'View G9 / CS2 with the BJ6549 chassis code', panes: [
      { position: 'windshield', widthMm: 1711, heightMm: 790, part: 'BJ6549-CP LFW-X',
        source: tradeListing('view-glass/export-data/destination-philippines') },
    ] },
  ],
  'Suzuki/Ertiga/mpv/2014': [
    { from: 2019, through: 2025, fitment: 'Second-generation Ertiga (NC)', panes: [ertigaXl7] },
  ],
  'Suzuki/XL7/mpv/2020': [
    { from: 2020, through: 2025, fitment: 'Ertiga-based XL7', panes: [ertigaXl7] },
  ],
  'Suzuki/Swift/hatchback/2014': [
    { from: 2018, through: 2023, fitment: '2017-generation Swift hatchback', panes: [
      { position: 'windshield', widthMm: 1387, heightMm: 868, part: 'Y.S.A.-VLFW/X (Benson)',
        source: tradeListing('suzuki/hsn-code-70072100/export-data/exports-from-china') },
    ] },
  ],
  'Nissan/Navara/pickup/2014': [
    { from: 2016, through: 2025, fitment: 'D23 / NP300 body', panes: [
      { position: 'windshield', widthMm: 1433, heightMm: 862, part: 'NI-D23-VCP LFW-X', source: glassExports },
    ] },
  ],
  'Nissan/Urvan/van/2014': [
    { from: 2015, through: 2025, fitment: 'E26 narrow-body NV350 with the listed no-hole rear glass', panes: [
      { position: 'rearWindshield', widthMm: 1437, heightMm: 593, part: 'NI-E26-NH RW-X', source: thickGlass },
    ] },
  ],
  'Hyundai/Accent/sedan/2014': [
    { from: 2019, through: 2022, fitment: 'HC sedan', panes: [
      { position: 'windshield', widthMm: 1387, heightMm: 971, part: 'HYU-HC-L-VCPS LFW-X',
        source: tradeListing('hyundai-accent/hsn-code-7007/import-data/origin-china') },
    ] },
  ],
  'Hyundai/Tucson/suv/2014': [
    { from: 2016, through: 2020, fitment: 'TL body with the listed camera and sensor glass', panes: [
      { position: 'windshield', widthMm: 1510, heightMm: 968, part: '86110-D7220',
        source: supplierCatalog('tucson-2015-2020/29494-hyundai-tucson-2015-2020-kamerasensor--0-5907191135380') },
    ] },
  ],
  'Kia/Sportage/suv/2014': [
    { from: 2014, through: 2015, fitment: 'SL body', panes: [
      { position: 'windshield', widthMm: 1450, heightMm: 875, part: '86110-3U010',
        source: supplierCatalog('iii-2010-2015/11544-kia-sportage-2010-15-5907191153629') },
    ] },
  ],
  'Mazda/CX-5/suv/2014': [
    { from: 2017, through: 2025, fitment: 'KF body with the listed camera windshield and laminated left door glass', panes: [
      { position: 'windshield', widthMm: 1545, heightMm: 940, part: 'Szyby24 5907191172613',
        source: supplierCatalog('ii-2017-/20437-mazda-cx5-2017-kamerasensor--0-5907191172613') },
      { position: 'frontSide', name: 'Left front door glass', widthMm: 896, heightMm: 502, part: 'KB7W-59-510',
        source: supplierCatalog('ii-2017-/31921-mazda-cx5-2017-lewa-przednia-laminowana--0-5907191362328') },
    ] },
  ],
  'Mazda/CX-9/suv/2014': [
    { from: 2017, through: 2023, fitment: 'TC body, listed XYG camera pattern', panes: [
      { position: 'windshield', widthMm: 1566, heightMm: 1058, part: 'CX9-17-L-VCS-3Z LFW-X', source: philippineGlass },
    ] },
  ],
  'Tesla/Model Y/suv/2024': [
    { from: 2024, through: 2024, fitment: '2020–2024 body, before Juniper', panes: [
      { position: 'windshield', widthMm: 1450, heightMm: 1150, part: '1619889-99-E',
        source: supplierCatalog('model-y-2020-/29734-tesla-model-y-2020-2024-akustycznagrzanakamera--0-5907191294377') },
    ] },
  ],
};

export function publishedGlassForYear(vehicleId: string, year: number) {
  return publishedGlassByVehicle[vehicleId]?.find(({ from, through }) => year >= from && year <= through);
}
