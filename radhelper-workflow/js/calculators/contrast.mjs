const range = ([from, to]) => from + "–" + to;
const availableConcentration = (value, settings) =>
  Number.isFinite(value) && value > 0 && settings.concentrations.includes(value);
const invalidProgram = "Проверьте параметры программы инжектора.";

function injectorProgram(volume, flow, saline) {
  if (![volume, flow].every(value => Number.isFinite(value) && value > 0) ||
      !Number.isFinite(saline) || saline < 0) return null;
  const contrastTime = volume / flow;
  const salineTime = saline / flow;
  const totalTime = (volume + saline) / flow;
  if (![contrastTime, salineTime, totalTime].every(Number.isFinite)) return null;
  return { volume, flow, saline, contrastTime, salineTime, totalTime };
}

function inputNumber(raw, [min, max]) {
  if (!raw.trim()) return null;
  const value = Number(raw.trim().replace(",", "."));
  return /^\d+(?:[.,]\d+)?$/.test(raw.trim()) && value >= min && value <= max ? value : NaN;
}

function interpolate(value, [from, to], [low, high]) {
  const fraction = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return low + fraction * (high - low);
}

// Локальные правила RadHelper: contrast-volume / plain, bca, aorta-part, aorta-full.
export function calculateLocalContrast(rawWeight, rawHeight, concentration, settings) {
  const { validWeight, validHeight, maxVolume, coefficients } = settings;
  const kg = inputNumber(rawWeight, validWeight);
  const cm = validHeight ? inputNumber(rawHeight, validHeight) : null;
  const invalidWeight = Number.isNaN(kg), invalidHeight = Number.isNaN(cm);
  if (invalidWeight || invalidHeight) {
    return {
      invalidWeight, invalidHeight,
      error: invalidWeight ? "Введите массу от " + range(validWeight) + " кг." : "Введите рост от " + range(validHeight) + " см."
    };
  }
  if ((kg === null && cm === null) || !availableConcentration(concentration, settings)) return {};

  const estimates = [];
  const warnings = [];
  let rawVolume;
  if (coefficients) {
    rawVolume = kg * coefficients[concentration];
  } else {
    if (kg !== null) estimates.push(interpolate(kg, settings.interpolationWeight, settings.baseVolume));
    if (cm !== null) estimates.push(interpolate(cm, settings.interpolationHeight, settings.baseVolume));
    rawVolume = estimates.reduce((sum, value) => sum + value, 0) / estimates.length *
      settings.referenceConcentration / concentration;
    if (concentration < settings.minConcentration) {
      warnings.push("Концентрация ниже локального ориентира " + settings.minConcentration +
        " мг йода/мл. При том же потоке поступает меньше йода в секунду.");
    }
    const outside = (value, [min, max]) => value !== null && (value < min || value > max);
    if (outside(kg, settings.interpolationWeight) || (validHeight && outside(cm, settings.interpolationHeight))) {
      warnings.push("За пределами интерполяции использовано ближайшее крайнее значение.");
    }
  }

  const roundedVolume = Math.round(rawVolume);
  const volume = Math.min(maxVolume, roundedVolume);
  if (roundedVolume > maxVolume) warnings.push("Сработал предел объёма RadHelper " + maxVolume + " мл.");
  const result = coefficients ? { volume } : injectorProgram(volume, settings.flow, settings.saline);
  return result ? { result, warnings } : { error: invalidProgram };
}

export function calculateLegContrast(rawWeight, concentration, settings) {
  const input = rawWeight.trim();
  const kg = input === "" ? null : Number(input.replace(",", "."));
  if (kg !== null && (!/^\d+(?:[.,]\d+)?$/.test(input) ||
      !(kg >= settings.validWeight[0] && kg <= settings.validWeight[1]))) {
    return { error: "Введите массу числом от " + settings.validWeight[0] + " до " + settings.validWeight[1] + " кг." };
  }
  if (kg === null || !availableConcentration(concentration, settings)) return {};

  const [minKg, maxKg] = settings.interpolationWeight;
  const estimate = values => interpolate(kg, settings.interpolationWeight, values);
  const roundedVolume = Math.round(estimate(settings.baseVolume) * settings.referenceConcentration / concentration);
  const volume = Math.min(settings.maxVolume, roundedVolume);
  const flow = Math.round(Math.min(settings.maxFlow, estimate(settings.flow)) * 10) / 10;
  const saline = settings.saline;
  const result = injectorProgram(volume, flow, saline);
  if (!result) return { error: invalidProgram };
  const warnings = [];
  if (kg < minKg || kg > maxKg) {
    warnings.push("Масса вне интервала интерполяции " + range(settings.interpolationWeight) +
      " кг. Использовано ближайшее крайнее значение формулы. Согласуйте расчёт с врачом.");
  }
  if (concentration < settings.minConcentration) {
    warnings.push("Концентрация ниже ориентира RadHelper (" + settings.minConcentration +
      " мг йода/мл). При той же скорости поступает меньше йода в секунду. Согласуйте расчёт с врачом.");
  }
  if (roundedVolume > settings.maxVolume) {
    warnings.push("Расчётный объём " + roundedVolume + " мл ограничен до " + settings.maxVolume +
      " мл по формуле RadHelper. Согласуйте объём с врачом.");
  }
  return {
    result,
    warnings
  };
}

export function calculatePulmonaryContrast(concentration, settings) {
  if (!availableConcentration(concentration, settings)) return {};
  const belowReference = concentration < settings.referenceConcentration;
  const raw = belowReference
    ? settings.baseVolume * settings.referenceConcentration / concentration
    : settings.baseVolume;
  const volume = Math.min(settings.maxVolume, Math.round(raw));
  const { flow, saline } = settings;
  const result = injectorProgram(volume, flow, saline);
  if (!result) return { error: invalidProgram };
  return {
    result,
    warnings: belowReference
      ? ["Концентрация ниже ориентира схемы RadHelper (" + settings.referenceConcentration +
         " мг йода/мл). Даже после пересчёта объёма при том же потоке за секунду поступает меньше йода. Согласуйте с врачом."]
      : []
  };
}
