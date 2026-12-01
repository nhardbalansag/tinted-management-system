import type { VehicleBody } from '@tint/shared-types';

export const firstReferenceYear = 2014;
export const lastReferenceYear = 2026;

export const referenceBodies = {
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  suv: 'SUV / crossover',
  pickup: 'Pickup',
  sports: 'Sports car',
  coupe: 'Coupe',
  convertible: 'Convertible',
  wagon: 'Wagon',
  mpv: 'MPV',
  van: 'Van',
  minivan: 'Minivan',
  truck: 'Truck',
} as const;

export type ReferenceBody = keyof typeof referenceBodies;
type Model = readonly [model: string, body: ReferenceBody, from: number, through?: number];

// Philippine-market nameplates. Years describe approximate local availability for lookup.
// Omit the end year only for a model represented through the catalog's last year.
const modelsByMake: Record<string, readonly Model[]> = {
  Toyota: [
    ['Wigo', 'hatchback', 2014], ['Yaris', 'hatchback', 2014, 2023],
    ['Vios', 'sedan', 2014], ['ATIV', 'sedan', 2025], ['Corolla Altis', 'sedan', 2014],
    ['Camry', 'sedan', 2014], ['Prius', 'hatchback', 2014, 2022], ['Prius C', 'hatchback', 2014, 2019],
    ['Raize', 'suv', 2022], ['Yaris Cross', 'suv', 2023], ['Corolla Cross', 'suv', 2020],
    ['RAV4', 'suv', 2014], ['Fortuner', 'suv', 2014], ['FJ Cruiser', 'suv', 2014, 2022],
    ['Land Cruiser', 'suv', 2014], ['Land Cruiser Prado', 'suv', 2014], ['Land Cruiser FJ', 'suv', 2026], ['bZ4X', 'suv', 2025],
    ['Rush', 'mpv', 2018, 2025], ['Avanza', 'mpv', 2014], ['Veloz', 'mpv', 2022],
    ['Innova', 'mpv', 2014], ['Zenix', 'mpv', 2023], ['Alphard', 'minivan', 2014],
    ['Previa', 'minivan', 2014, 2018],
    ['Hiace', 'van', 2014], ['Super Grandia', 'van', 2014], ['Coaster', 'van', 2014],
    ['Lite Ace', 'truck', 2022], ['Tamaraw', 'truck', 2024], ['Hilux', 'pickup', 2014],
    ['86', 'sports', 2014, 2021], ['GR86', 'sports', 2022], ['GR Yaris', 'hatchback', 2021],
    ['GR Supra', 'sports', 2019], ['GR Corolla', 'hatchback', 2025],
  ],
  Mitsubishi: [
    ['Mirage', 'hatchback', 2014], ['Mirage G4', 'sedan', 2014], ['Lancer EX', 'sedan', 2014, 2017],
    ['Lancer Evolution X', 'sedan', 2014, 2016],
    ['ASX', 'suv', 2014, 2019], ['Pajero', 'suv', 2014, 2021], ['Montero Sport', 'suv', 2014],
    ['Outlander PHEV', 'suv', 2020], ['Xforce', 'suv', 2024], ['Destinator', 'suv', 2025],
    ['Adventure', 'mpv', 2014, 2017], ['Xpander', 'mpv', 2018], ['Xpander Cross', 'mpv', 2020],
    ['Strada', 'pickup', 2014, 2023], ['Triton', 'pickup', 2024],
    ['L300', 'van', 2014], ['Versa Van', 'van', 2026],
  ],
  Honda: [
    ['Brio', 'hatchback', 2014], ['Brio Amaze', 'sedan', 2014, 2018], ['City', 'sedan', 2014],
    ['City Hatchback', 'hatchback', 2021], ['Jazz', 'hatchback', 2014, 2021], ['Civic', 'sedan', 2014],
    ['Civic Type R', 'hatchback', 2017, 2025], ['Accord', 'sedan', 2014, 2023],
    ['Legend', 'sedan', 2016, 2018], ['CR-Z', 'sports', 2014, 2016], ['Prelude', 'sports', 2026],
    ['CR-V', 'suv', 2014], ['HR-V', 'suv', 2015], ['BR-V', 'suv', 2016], ['Pilot', 'suv', 2014, 2018],
    ['Mobilio', 'mpv', 2015, 2021], ['Odyssey', 'minivan', 2014, 2021],
  ],
  Foton: [
    ['View TransVan', 'van', 2014], ['View Traveller', 'van', 2014, 2025], ['Toano', 'van', 2016, 2025],
    ['Gratour', 'mpv', 2017, 2025], ['Harabas TM300', 'truck', 2019], ['Tunland', 'pickup', 2014, 2022],
    ['Thunder', 'pickup', 2022, 2025], ['Tunland V7', 'pickup', 2025], ['Tunland V9', 'pickup', 2025],
    ['Toplander', 'suv', 2015, 2019], ['Tornado', 'truck', 2014], ['Aumark', 'truck', 2014, 2025],
    ['Auman', 'truck', 2014], ['EST-M', 'truck', 2018], ['EST-A', 'truck', 2018],
  ],
  Suzuki: [
    ['Alto 800', 'hatchback', 2014, 2019], ['Celerio', 'hatchback', 2014], ['Swift', 'hatchback', 2014],
    ['S-Presso', 'hatchback', 2020], ['Swift Dzire', 'sedan', 2014, 2018], ['Dzire', 'sedan', 2018],
    ['Ciaz', 'sedan', 2016, 2023], ['SX4', 'sedan', 2014, 2014], ['Kizashi', 'sedan', 2014, 2014],
    ['APV', 'mpv', 2014, 2024], ['Ertiga', 'mpv', 2014], ['XL7', 'mpv', 2020],
    ['Grand Vitara', 'suv', 2014, 2016], ['Vitara', 'suv', 2017, 2023], ['Fronx', 'suv', 2025], ['e Vitara', 'suv', 2026],
    ['Jimny 3-Door', 'suv', 2014], ['Jimny 5-Door', 'suv', 2024], ['Super Carry', 'truck', 2016, 2019],
    ['Carry', 'truck', 2019],
  ],
  Nissan: [
    ['Almera', 'sedan', 2014], ['Sylphy', 'sedan', 2014, 2020], ['Sentra', 'sedan', 2014, 2014],
    ['Teana', 'sedan', 2014, 2015], ['Altima', 'sedan', 2014, 2017],
    ['Juke', 'suv', 2015, 2019], ['X-Trail', 'suv', 2014, 2020], ['X-Trail', 'suv', 2026], ['Kicks', 'suv', 2022],
    ['Terra', 'suv', 2018], ['Patrol', 'suv', 2014], ['Navara', 'pickup', 2014],
    ['Urvan', 'van', 2014], ['Livina', 'mpv', 2022, 2025], ['Leaf', 'hatchback', 2021, 2025],
    ['GT-R', 'sports', 2016, 2025], ['370Z', 'sports', 2019, 2022], ['Z', 'sports', 2023],
  ],
  Ford: [
    ['Fiesta', 'hatchback', 2014, 2019], ['Fiesta', 'sedan', 2014, 2019],
    ['Focus', 'hatchback', 2014, 2019], ['Focus', 'sedan', 2014, 2019], ['EcoSport', 'suv', 2014, 2022],
    ['Escape', 'suv', 2014, 2019], ['Edge', 'suv', 2014, 2014], ['Territory', 'suv', 2020],
    ['Everest', 'suv', 2014], ['Explorer', 'suv', 2014, 2025], ['Expedition', 'suv', 2014, 2025],
    ['Bronco', 'suv', 2024], ['Ranger', 'pickup', 2014], ['Ranger Raptor', 'pickup', 2018],
    ['F-150', 'pickup', 2020, 2025], ['Mustang', 'sports', 2014], ['Mustang Mach-E', 'suv', 2025],
    ['Transit', 'van', 2019, 2025],
  ],
  Hyundai: [
    ['Eon', 'hatchback', 2014, 2019], ['i10', 'hatchback', 2014, 2015], ['Grand i10', 'hatchback', 2014, 2018],
    ['Accent', 'sedan', 2014, 2022], ['Accent', 'hatchback', 2014, 2018], ['Reina', 'sedan', 2019, 2022],
    ['Elantra', 'sedan', 2014, 2021], ['Sonata', 'sedan', 2014, 2020], ['Veloster', 'sports', 2016, 2020],
    ['Genesis Coupe', 'sports', 2014, 2016], ['Venue', 'suv', 2020, 2022], ['Kona', 'suv', 2018, 2022],
    ['Creta', 'suv', 2022], ['Tucson', 'suv', 2014], ['Santa Fe', 'suv', 2014], ['Palisade', 'suv', 2019],
    ['Ioniq 5', 'suv', 2022], ['Ioniq 6', 'sedan', 2023], ['Ioniq 9', 'suv', 2025],
    ['Custin', 'minivan', 2023], ['Grand Starex', 'van', 2014, 2021], ['Stargazer', 'mpv', 2022],
    ['Stargazer X', 'mpv', 2023], ['Staria', 'van', 2022], ['H-100', 'truck', 2014],
  ],
  Kia: [
    ['Picanto', 'hatchback', 2014, 2024], ['Rio', 'hatchback', 2014, 2020], ['Rio', 'sedan', 2014, 2020],
    ['Soluto', 'sedan', 2019], ['Forte', 'sedan', 2014, 2020], ['Optima', 'sedan', 2014, 2017],
    ['Stinger', 'sedan', 2019, 2022], ['Soul', 'hatchback', 2014, 2019], ['Carens', 'mpv', 2014, 2018],
    ['Carnival', 'minivan', 2014], ['Seltos', 'suv', 2019], ['Sonet', 'suv', 2024], ['Stonic', 'suv', 2020, 2025],
    ['Sportage', 'suv', 2014], ['Sorento', 'suv', 2014], ['EV6', 'suv', 2023], ['EV9', 'suv', 2024],
    ['K2500', 'truck', 2018], ['K2700', 'truck', 2014, 2017],
  ],
  Isuzu: [
    ['Crosswind', 'mpv', 2014, 2017], ['D-Max', 'pickup', 2014], ['mu-X', 'suv', 2014],
    ['N-Series', 'truck', 2014], ['F-Series', 'truck', 2014], ['C&E Series', 'truck', 2014], ['Traviz', 'truck', 2019],
  ],
  Mazda: [
    ['Mazda2', 'hatchback', 2014, 2025], ['Mazda2', 'sedan', 2014, 2022],
    ['Mazda3', 'hatchback', 2014], ['Mazda3', 'sedan', 2014], ['Mazda6', 'sedan', 2014, 2024], ['Mazda6', 'wagon', 2015, 2024],
    ['CX-3', 'suv', 2016, 2024], ['CX-5', 'suv', 2014], ['CX-7', 'suv', 2014, 2014], ['CX-8', 'suv', 2019, 2025],
    ['CX-9', 'suv', 2014, 2023], ['CX-30', 'suv', 2019], ['CX-60', 'suv', 2023], ['CX-80', 'suv', 2025],
    ['CX-90', 'suv', 2023], ['BT-50', 'pickup', 2014], ['MX-5', 'sports', 2014],
  ],
  Subaru: [
    ['Impreza', 'sedan', 2014, 2020], ['Impreza', 'hatchback', 2014, 2014], ['WRX', 'sedan', 2014],
    ['WRX STI', 'sedan', 2014, 2021], ['WRX Wagon', 'wagon', 2022], ['Legacy', 'sedan', 2014, 2019],
    ['Levorg', 'wagon', 2015, 2021], ['XV', 'suv', 2014, 2023], ['Crosstrek', 'suv', 2023],
    ['Forester', 'suv', 2014], ['Outback', 'wagon', 2014], ['Evoltis', 'suv', 2021, 2025], ['BRZ', 'sports', 2014],
  ],
  Chevrolet: [
    ['Spark', 'hatchback', 2014, 2022], ['Sonic', 'hatchback', 2014, 2016], ['Sonic', 'sedan', 2014, 2016],
    ['Sail', 'sedan', 2016, 2019], ['Cruze', 'sedan', 2014, 2017], ['Malibu', 'sedan', 2014, 2019],
    ['Trax', 'suv', 2015], ['Tracker', 'suv', 2021, 2025], ['Captiva', 'suv', 2014, 2017],
    ['Trailblazer', 'suv', 2014, 2024], ['Orlando', 'mpv', 2014, 2016], ['Spin', 'mpv', 2014, 2016],
    ['Tahoe', 'suv', 2014, 2025], ['Suburban', 'suv', 2014, 2025], ['Colorado', 'pickup', 2014, 2020],
    ['Camaro', 'sports', 2014, 2024], ['Corvette', 'sports', 2018, 2025],
  ],
  MG: [
    ['MG 3', 'hatchback', 2024], ['MG 4 EV', 'hatchback', 2023], ['MG 5', 'sedan', 2019], ['MG 6', 'sedan', 2018, 2022],
    ['MG GT', 'sedan', 2023], ['MG4 Urban', 'hatchback', 2026], ['ZS', 'suv', 2018], ['ZS EV', 'suv', 2023, 2025],
    ['HS', 'suv', 2022], ['RX5', 'suv', 2018, 2022], ['RX9 PHEV', 'suv', 2026],
    ['ONE', 'suv', 2024], ['Cyberster', 'sports', 2024],
  ],
  Geely: [
    ['Coolray', 'suv', 2019], ['Azkarra', 'suv', 2020, 2024], ['Okavango', 'mpv', 2020, 2025],
    ['Emgrand', 'sedan', 2022], ['GX3 Pro', 'suv', 2023], ['EX2', 'hatchback', 2026], ['EX5', 'suv', 2025],
  ],
  BYD: [
    ['F0', 'hatchback', 2014, 2016], ['F3', 'sedan', 2014, 2016], ['S6', 'suv', 2014, 2016],
    ['Seagull', 'hatchback', 2024], ['Dolphin', 'hatchback', 2022], ['Atto 3', 'suv', 2023],
    ['Seal', 'sedan', 2024], ['Seal 5 DM-i', 'sedan', 2024], ['Sealion 5 DM-i', 'suv', 2025],
    ['Sealion 6 DM-i', 'suv', 2024], ['Sealion 7', 'suv', 2026], ['Tang', 'suv', 2022],
    ['Han', 'sedan', 2022, 2025], ['M6', 'mpv', 2025], ['e6', 'mpv', 2014, 2016], ['Shark 6 DMO', 'pickup', 2025],
  ],
  GAC: [
    ['GA4', 'sedan', 2018, 2021], ['GA8', 'sedan', 2018, 2022], ['Empow', 'sedan', 2023],
    ['GS3', 'suv', 2019, 2022], ['GS3 Emzoom', 'suv', 2023], ['GS4', 'suv', 2018, 2023],
    ['Emkoo', 'suv', 2023], ['GS8', 'suv', 2018], ['GN6', 'minivan', 2021, 2023],
    ['GN8', 'minivan', 2018, 2022], ['M6 Pro', 'minivan', 2024], ['M8', 'minivan', 2024],
  ],
  Aion: [['Y Plus', 'mpv', 2024], ['ES', 'sedan', 2024], ['V', 'suv', 2025], ['UT', 'hatchback', 2025]],
  Omoda: [['C5', 'suv', 2025], ['E5', 'suv', 2025]],
  Jaecoo: [['J7 SHS', 'suv', 2025], ['EJ6', 'suv', 2025], ['J5', 'suv', 2026], ['J5 EV', 'suv', 2026]],
  Chery: [
    ['Tiggo 2', 'suv', 2019, 2023], ['Tiggo 2 Pro', 'suv', 2021], ['Tiggo 5X', 'suv', 2019, 2024],
    ['Tiggo 5X Pro', 'suv', 2023], ['Tiggo 7', 'suv', 2019, 2021], ['Tiggo 7 Pro', 'suv', 2021],
    ['Tiggo 8', 'suv', 2019, 2022], ['Tiggo 8 Pro', 'suv', 2022], ['Tiggo 9', 'suv', 2025],
  ],
  Changan: [
    ['Alsvin', 'sedan', 2020], ['CS35 Plus', 'suv', 2020], ['CS55 Plus', 'suv', 2022],
    ['CS75 Plus', 'suv', 2020, 2023], ['CS95', 'suv', 2020, 2025], ['UNI-T', 'suv', 2022, 2025],
    ['UNI-K', 'suv', 2022, 2025], ['X7 Plus', 'suv', 2025], ['Hunter', 'pickup', 2025],
  ],
  Haval: [['Jolion', 'suv', 2023], ['H6', 'suv', 2023], ['H9', 'suv', 2015, 2019]],
  GWM: [['Wingle', 'pickup', 2014, 2017], ['Cannon', 'pickup', 2023], ['Tank 300', 'suv', 2023]],
  JAC: [
    ['J2', 'hatchback', 2014, 2016], ['S2', 'suv', 2018, 2020], ['S3', 'suv', 2018, 2020],
    ['T6', 'pickup', 2018, 2020], ['T8', 'pickup', 2019, 2022], ['T9', 'pickup', 2024],
    ['JS2 Pro', 'suv', 2024], ['JS4', 'suv', 2024], ['JS6', 'suv', 2024], ['Ytterby', 'hatchback', 2024],
  ],
  Maxus: [
    ['V80', 'van', 2019, 2023], ['V90', 'van', 2023, 2025], ['G10', 'minivan', 2019, 2023],
    ['G50', 'mpv', 2020, 2025], ['D60', 'suv', 2021, 2024], ['T60', 'pickup', 2019, 2023],
    ['T90', 'pickup', 2023, 2025], ['MIFA 9', 'minivan', 2023, 2025],
  ],
  BAIC: [
    ['M20', 'mpv', 2015, 2018], ['BJ20', 'suv', 2017, 2019], ['B30e Dune', 'suv', 2024],
    ['B40 Ragnar', 'suv', 2024], ['B60 Beaumont', 'suv', 2024], ['X55 Verve', 'suv', 2024], ['X7 Grandeza', 'suv', 2024],
  ],
  Jetour: [
    ['X70', 'suv', 2023], ['X70 Plus', 'suv', 2023], ['Dashing', 'suv', 2023],
    ['T2', 'suv', 2024], ['T1', 'suv', 2025], ['Ice Cream EV', 'hatchback', 2023],
  ],
  Dongfeng: [
    ['Rich 6', 'pickup', 2023], ['EC35', 'van', 2023], ['Forthing Friday', 'suv', 2023],
    ['Aeolus Huge', 'suv', 2023], ['Aeolus Mage', 'suv', 2024], ['Nammi', 'hatchback', 2024],
  ],
  Wuling: [['Hongguang Mini EV', 'hatchback', 2022], ['Air EV', 'hatchback', 2023], ['Bingo', 'hatchback', 2024]],
  Tesla: [['Model 3', 'sedan', 2024], ['Model Y', 'suv', 2024]],
  VinFast: [
    ['VF 3', 'suv', 2024], ['VF 5', 'suv', 2024], ['VF 6', 'suv', 2025], ['VF 7', 'suv', 2025], ['VF 9', 'suv', 2025],
  ],
  Volkswagen: [
    ['Polo', 'hatchback', 2014, 2018], ['Polo', 'sedan', 2014, 2018], ['Beetle', 'hatchback', 2014, 2018],
    ['Golf', 'hatchback', 2015, 2018], ['Golf GTS', 'wagon', 2017, 2018], ['Jetta', 'sedan', 2014, 2018],
    ['Passat', 'sedan', 2015, 2018], ['Santana', 'sedan', 2018, 2023], ['Santana GTS', 'wagon', 2018, 2023],
    ['Lavida', 'sedan', 2018, 2023], ['Lamando', 'sedan', 2019, 2023], ['Tiguan', 'suv', 2014, 2023],
    ['Touareg', 'suv', 2014, 2018], ['T-Cross', 'suv', 2021, 2025],
    ['Tharu', 'suv', 2023, 2025], ['Multivan Kombi', 'minivan', 2021, 2024],
  ],
  Peugeot: [
    ['208 GTi', 'hatchback', 2014, 2017], ['308', 'hatchback', 2014, 2018], ['308 SW', 'wagon', 2015, 2018],
    ['301', 'sedan', 2014, 2018], ['508', 'sedan', 2014, 2018], ['RCZ', 'sports', 2014, 2016],
    ['2008', 'suv', 2022, 2025], ['3008', 'suv', 2014], ['5008', 'suv', 2017],
    ['5008', 'mpv', 2014, 2017], ['Traveller', 'van', 2018, 2025], ['Expert', 'van', 2014, 2017],
  ],
  Lexus: [
    ['CT', 'hatchback', 2014, 2020], ['IS', 'sedan', 2014], ['ES', 'sedan', 2014], ['GS', 'sedan', 2014, 2020],
    ['LS', 'sedan', 2014], ['RC', 'sports', 2014, 2025], ['LC', 'sports', 2017],
    ['NX', 'suv', 2014], ['RX', 'suv', 2014], ['GX', 'suv', 2014], ['LX', 'suv', 2014],
    ['UX', 'suv', 2018], ['LBX', 'suv', 2024], ['RZ', 'suv', 2023], ['LM', 'minivan', 2020],
  ],
  BMW: [
    ['1 Series', 'hatchback', 2014], ['2 Series', 'coupe', 2014], ['2 Series Active Tourer', 'mpv', 2015, 2022],
    ['2 Series Gran Coupe', 'sedan', 2020], ['3 Series', 'sedan', 2014], ['4 Series', 'coupe', 2014],
    ['5 Series', 'sedan', 2014], ['6 Series Gran Coupe', 'sedan', 2014, 2018], ['7 Series', 'sedan', 2014],
    ['8 Series', 'coupe', 2019, 2025], ['Z4', 'sports', 2014, 2025], ['X1', 'suv', 2014], ['X2', 'suv', 2018],
    ['X3', 'suv', 2014], ['X4', 'suv', 2014, 2025], ['X5', 'suv', 2014], ['X6', 'suv', 2014], ['X7', 'suv', 2019],
    ['i4', 'sedan', 2022], ['i5', 'sedan', 2023], ['i7', 'sedan', 2023], ['iX', 'suv', 2022], ['iX1', 'suv', 2023],
    ['M2', 'sports', 2016], ['M3', 'sedan', 2014], ['M4', 'sports', 2014], ['M5', 'sedan', 2014], ['XM', 'suv', 2023],
  ],
  'Mercedes-Benz': [
    ['A-Class', 'hatchback', 2014], ['A-Class', 'sedan', 2019, 2025], ['B-Class', 'mpv', 2014, 2019],
    ['C-Class', 'sedan', 2014], ['CLA', 'sedan', 2014], ['CLS', 'sedan', 2014, 2023],
    ['E-Class', 'sedan', 2014], ['S-Class', 'sedan', 2014], ['SL-Class', 'sports', 2014, 2020],
    ['AMG GT', 'sports', 2015], ['AMG SL', 'sports', 2023], ['CLE', 'coupe', 2024],
    ['GLA', 'suv', 2014], ['GLB', 'suv', 2020], ['GLC', 'suv', 2016], ['GLE', 'suv', 2015],
    ['GLS', 'suv', 2016], ['G-Class', 'suv', 2014], ['EQA', 'suv', 2023], ['EQB', 'suv', 2023],
    ['EQE', 'sedan', 2023], ['EQS', 'sedan', 2023], ['V-Class', 'minivan', 2015], ['Sprinter', 'van', 2014],
  ],
  Audi: [
    ['A1', 'hatchback', 2014, 2018], ['A3', 'sedan', 2014], ['A4', 'sedan', 2014, 2025],
    ['A5', 'coupe', 2014, 2024], ['A6', 'sedan', 2014], ['A7', 'sedan', 2014, 2025], ['A8', 'sedan', 2014],
    ['Q2', 'suv', 2017, 2025], ['Q3', 'suv', 2014], ['Q5', 'suv', 2014], ['Q7', 'suv', 2014], ['Q8', 'suv', 2018],
    ['Q8 e-tron', 'suv', 2023, 2025], ['e-tron GT', 'sedan', 2022], ['TT', 'sports', 2014, 2023],
    ['R8', 'sports', 2014, 2024], ['RS 6 Avant', 'wagon', 2020],
  ],
  Porsche: [
    ['911', 'sports', 2014], ['Boxster', 'convertible', 2014, 2016], ['Cayman', 'sports', 2014, 2016],
    ['718 Boxster', 'convertible', 2016, 2025], ['718 Cayman', 'sports', 2016, 2025],
    ['Macan', 'suv', 2014], ['Cayenne', 'suv', 2014], ['Panamera', 'sedan', 2014], ['Taycan', 'sedan', 2020],
  ],
  MINI: [
    ['3-Door', 'hatchback', 2014], ['5-Door', 'hatchback', 2014], ['Convertible', 'convertible', 2014],
    ['Clubman', 'wagon', 2016, 2024], ['Countryman', 'suv', 2014], ['Aceman', 'suv', 2025],
  ],
  Volvo: [
    ['S60', 'sedan', 2014, 2023], ['S90', 'sedan', 2017, 2025], ['V40', 'hatchback', 2014, 2019],
    ['V60', 'wagon', 2014, 2018], ['XC40', 'suv', 2018], ['XC60', 'suv', 2014], ['XC90', 'suv', 2014],
    ['C40 Recharge', 'suv', 2023, 2024], ['EX30', 'suv', 2024], ['EX40', 'suv', 2025], ['EC40', 'suv', 2025],
  ],
  'Land Rover': [
    ['Defender', 'suv', 2014, 2016], ['Defender', 'suv', 2020], ['Discovery', 'suv', 2014],
    ['Discovery Sport', 'suv', 2015], ['Freelander 2', 'suv', 2014, 2014], ['Range Rover', 'suv', 2014],
    ['Range Rover Evoque', 'suv', 2014], ['Range Rover Sport', 'suv', 2014], ['Range Rover Velar', 'suv', 2017],
  ],
  Jeep: [
    ['Wrangler', 'suv', 2014], ['Cherokee', 'suv', 2014, 2020], ['Grand Cherokee', 'suv', 2014, 2025],
    ['Compass', 'suv', 2014, 2022], ['Renegade', 'suv', 2020, 2024], ['Gladiator', 'pickup', 2020, 2025],
  ],
  Hino: [['300 Series', 'truck', 2014], ['500 Series', 'truck', 2014], ['700 Series', 'truck', 2014]],
  Fuso: [['Canter', 'truck', 2014], ['Fighter', 'truck', 2014], ['Super Great', 'truck', 2014]],
  Lamborghini: [['Huracán', 'sports', 2014, 2024], ['Aventador', 'sports', 2014, 2022], ['Urus', 'suv', 2018], ['Revuelto', 'sports', 2024]],
  Ferrari: [
    ['458', 'sports', 2014, 2015], ['488', 'sports', 2015, 2019], ['F8', 'sports', 2019, 2023],
    ['Roma', 'sports', 2020, 2025], ['296', 'sports', 2022], ['Purosangue', 'suv', 2023],
  ],
  McLaren: [
    ['650S', 'sports', 2014, 2017], ['570S', 'sports', 2015, 2021], ['720S', 'sports', 2017, 2023],
    ['Artura', 'sports', 2022], ['750S', 'sports', 2023],
  ],
};

export interface VehicleReference {
  id: string;
  make: string;
  model: string;
  body: ReferenceBody;
  from: number;
  through: number;
}

export const vehicleReferences: VehicleReference[] = Object.entries(modelsByMake).flatMap(([make, models]) =>
  models.map(([model, body, from, through = lastReferenceYear]) => ({
    id: [make, model, body, from].join('/'), make, model, body, from, through,
  })),
).sort((a, b) => a.make.localeCompare(b.make) || a.model.localeCompare(b.model) || a.from - b.from);

export function referenceTemplateBody(body: ReferenceBody): VehicleBody {
  switch (body) {
    case 'minivan': return 'van';
    case 'sports':
    case 'coupe':
    case 'convertible':
    case 'wagon': return 'custom';
    default: return body;
  }
}
