// DLP в мГр·см, коэффициент в мЗв/(мГр·см).
export function effectiveDose(dlp, coefficient) {
  return dlp * coefficient;
}

export function validDoseValue(raw, max = Infinity) {
  if (!/^\d+(\.\d+)?$/.test(raw)) return false;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && value <= max;
}

export const validDlp = (raw, maxDlp) => validDoseValue(raw, maxDlp);

export const dec = (value, digits) => value.toFixed(digits).replace(".", ",");
// Все вызовы относятся к положительному DLP и коэффициенту.
export const decDose = value => value < 0.0001 ? "< 0,0001" : dec(value, value < 0.001 ? 4 : value < 0.1 ? 3 : 2);
const dlpFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 6, useGrouping: false });
export const totalDlpLabel = value => value < 0.000001 ? "< 0,000001" : dlpFormat.format(value);
export const enteredDlpLabel = raw => raw.replace(".", ",");
