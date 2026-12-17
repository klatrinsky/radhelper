import "./contrast-core.js";

export const contrastCore = globalThis.RH_CONTRAST;

// Карты БЦА, грудной/брюшной аорты и обычная КТ используют настройки своей карты.
export function calculateLocalContrast(rawWeight, concentration, settings) {
  const { validWeight, maxVolume, coefficients } = settings;
  const kg = contrastCore.inputNumber(rawWeight, validWeight);
  if (Number.isNaN(kg)) {
    return { invalidWeight: true, error: "Введите массу от " + validWeight.join("–") + " кг." };
  }
  if (kg === null || !settings.concentrations.includes(concentration)) return {};

  const warnings = [];
  let rawVolume;
  if (coefficients) {
    rawVolume = kg * coefficients[concentration];
  } else {
    const baseVolume = contrastCore.interpolate(kg, settings.interpolationWeight, settings.baseVolume);
    rawVolume = contrastCore.scaleForConcentration(baseVolume, concentration, settings.referenceConcentration);
    if (concentration < settings.minConcentration) {
      warnings.push("Концентрация ниже локального ориентира " + settings.minConcentration +
        " мг йода/мл. При том же потоке поступает меньше йода в секунду.");
    }
    const [min, max] = settings.interpolationWeight;
    if (kg < min || kg > max) warnings.push("За пределами интерполяции использовано ближайшее крайнее значение.");
  }

  const roundedVolume = Math.round(rawVolume);
  const volume = Math.min(maxVolume, roundedVolume);
  if (roundedVolume > maxVolume) warnings.push("Сработал предел объёма RadHelper " + maxVolume + " мл.");
  const result = coefficients ? { volume } : contrastCore.injectorProgram(volume, settings.flow, settings.saline);
  return result ? { result, warnings } : { error: "Проверьте параметры программы инжектора." };
}
export function calculateFixedVolumeContrast(rawFlow, { flowRange, volume, saline }) {
  const flow = contrastCore.inputNumber(rawFlow, flowRange);
  return {
    invalidFlow: Number.isNaN(flow),
    result: contrastCore.injectorProgram(volume, flow, saline)
  };
}
