export function displayValue(value: number | null | undefined, unit = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Bilinmiyor';
  return `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(value)}${unit ? ` ${unit}` : ''}`;
}
