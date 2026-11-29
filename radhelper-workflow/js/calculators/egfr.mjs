// Возраст вводится целым числом до трёх цифр. Верхний клинический предел отдельно не задан.
export function validEgfrAge(age) {
  return Number.isInteger(age) && age >= 18 && age < 1000;
}

// CKD-EPI 2021. serum в мкмоль/л.
export function calculateEgfr(serum, age, sex) {
  if (!Number.isFinite(serum) || serum <= 0 || !validEgfrAge(age) || !["female", "male"].includes(sex)) return NaN;
  const female = sex === "female";
  const ratio = serum / (88.4 * (female ? 0.7 : 0.9));
  const value = 142 * Math.min(ratio, 1) ** (female ? -0.241 : -0.302) *
    Math.max(ratio, 1) ** -1.2 * 0.9938 ** age * (female ? 1.012 : 1);
  return Number.isFinite(value) && value > 0 ? value : NaN;
}
