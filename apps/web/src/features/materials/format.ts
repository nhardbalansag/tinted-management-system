const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const area = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 6 });

export function formatPesos(centavos: number) {
  const signed = BigInt(centavos);
  const cents = signed < 0n ? -signed : signed;
  const fraction = String(cents % 100n).padStart(2, '0');
  return (signed < 0n ? '−' : '') + peso.formatToParts(cents / 100n).map((part) => part.type === 'fraction' ? fraction : part.value).join('');
}

export function formatArea(areaMm2: number) {
  return area.format(areaMm2 / 1_000_000) + ' m²';
}
