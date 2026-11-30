const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const area = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 6 });

export function formatPesos(centavos: number) {
  const cents = BigInt(centavos);
  const fraction = String(cents % 100n).padStart(2, '0');
  return peso.formatToParts(cents / 100n).map((part) => part.type === 'fraction' ? fraction : part.value).join('');
}

export function formatArea(areaMm2: number) {
  return area.format(areaMm2 / 1_000_000) + ' m²';
}
