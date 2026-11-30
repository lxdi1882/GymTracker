export type WeightUnit = 'kg' | 'lb';

const kilogramsPerPound = 0.45359237;
const weightNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const decimalWeight = /^\d+(?:[.,]\d+)?$/;

export function displayWeight(kg: number, unit: WeightUnit) {
  return unit === 'lb' ? kg / kilogramsPerPound : kg;
}

export function formatWeight(kg: number, unit: WeightUnit, formatter = weightNumber) {
  return `${formatter.format(displayWeight(kg, unit))} ${unit}`;
}

export function weightInput(kg: number | undefined, unit: WeightUnit) {
  if (kg === undefined) return '';
  return unit === 'kg' ? String(kg) : String(Number(displayWeight(kg, unit).toFixed(2)));
}

export function parseWeightInput(value: string, unit: WeightUnit, originalKg?: number) {
  const text = value.trim();
  if (!decimalWeight.test(text)) return NaN;
  const amount = Number(text.replace(',', '.'));
  if (originalKg !== undefined && amount === Number(weightInput(originalKg, unit))) return originalKg;
  return unit === 'lb' ? amount * kilogramsPerPound : amount;
}
