export function legQuality(input, visible, settings) {
  const { value: hu, invalid } = readHu(input, settings.maxInputHU);
  if (invalid || !["yes", "no"].includes(visible) || hu === null) {
    return { invalid, high: hu > settings.maxInputHU };
  }
  const weak = hu < settings.acceptableHU;
  return {
    hu, weak,
    distal: !weak && visible === "no",
    strong: hu >= settings.goodHU
  };
}

export function readHu(input, max) {
  const raw = input.trim().replace(",", ".").replace(/[−–]/g, "-");
  const value = Number(raw);
  const invalid = raw !== "" && (!/^-?\d+(\.\d+)?$/.test(raw) || !Number.isFinite(value) || value > max);
  return { value: raw === "" ? null : value, invalid };
}

export function pulmonaryQuality(trunk, aorta, settings) {
  const measured = readHu(trunk, settings.maxInputHU);
  const comparison = readHu(aorta, settings.maxInputHU);
  const result = { measured, comparison, invalid: measured.invalid || comparison.invalid };
  if (result.invalid || measured.value === null) return result;
  return {
    ...result,
    weak: measured.value < settings.acceptableHU,
    strong: measured.value >= settings.goodHU,
    aortaBrighter: comparison.value !== null && comparison.value > measured.value
  };
}
