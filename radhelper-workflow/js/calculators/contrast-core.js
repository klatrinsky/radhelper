// Общие расчёты Workflow и LabHelper. Файл загружается как обычный скрипт
// в LabHelper и как импорт с побочным эффектом в модульной точке входа Workflow.
(() => {
  "use strict";

  const referenceConcentration = 350;
  const maxVolume = 150;
  const maxFlow = 4.5;
  const saline = 50;
  const coefficients = Object.freeze({ 300: 1.6, 320: 1.5, 350: 1.4, 370: 1.3, 400: 1.2 });
  const concentrations = Object.freeze(Object.keys(coefficients).map(Number));
  const validWeight = Object.freeze([20, 300]);
  const validHeight = Object.freeze([120, 220]);
  const adultProtocolNote = "Локальный протокол для взрослых. Адаптируйте параметры к оборудованию и клинической ситуации.";
  const vascularAccessNote = "Катетер в кисти или вена сомнительная — сообщите врачу до введения.";
  const protocols = {
    pe: {
      baseVolume: 50,
      baseFlow: maxFlow,
      fieldNote: "Масса и рост необязательны. Заполните оба поля, чтобы узнать ИМТ.",
      sources: [["Консенсус ESC/Fleischner Society/EACVI, 2025", "https://doi.org/10.1148/radiol.243833"]],
    },
    "aorta-full": {
      weightRange: [60, 100],
      heightRange: [160, 190],
      volumeRange: [100, 150],
      baseFlow: maxFlow,
      fieldNote: "Введите массу тела. Если масса неизвестна, введите рост.",
      sources: [["Рекомендации BSCI/BSCCT по КТ при остром аортальном синдроме", "https://pmc.ncbi.nlm.nih.gov/articles/PMC4985448/"]],
    },
    legs: {
      weightRange: [55, 130],
      volumeRange: [80, 140],
      flowRange: [3.0, 4.2],
      sources: [
        ["Kock и соавт. КТА периферических артерий", "https://pmc.ncbi.nlm.nih.gov/articles/PMC2077918/"],
        ["Horehledova и соавт. КТА ног с малым объёмом контраста", "https://pmc.ncbi.nlm.nih.gov/articles/PMC6182764/"],
        ["Tian и соавт. Раздельный болюс при КТА ног", "https://doi.org/10.1093/bjr/tqae036"],
      ],
    },
  };

  function inputNumber(raw, [min, max]) {
    const text = raw.trim().replace(",", ".");
    if (!text) return null;
    const value = Number(text);
    return /^\d+(\.\d+)?$/.test(text) && value >= min && value <= max ? value : NaN;
  }

  function interpolate(value, [from, to], [low, high]) {
    const fraction = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return low + fraction * (high - low);
  }

  function injectorProgram(volume, flow, saline) {
    if (![volume, flow].every(value => Number.isFinite(value) && value > 0) ||
        !Number.isFinite(saline) || saline < 0) return null;
    const contrastTime = volume / flow;
    const salineTime = saline / flow;
    const totalTime = (volume + saline) / flow;
    if (![contrastTime, salineTime, totalTime].every(Number.isFinite)) return null;
    return { volume, flow, saline, contrastTime, salineTime, totalTime };
  }

  const roundOne = value => Math.round(value * 10) / 10;
  const formatOne = value => roundOne(value).toFixed(1).replace(".", ",");
  const formatMeasure = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format;
  const outside = (value, [from, to]) => value < from || value > to;
  const range = ([from, to]) => from + "–" + to;
  const scaleForConcentration = (value, concentration, reference = referenceConcentration) => value * reference / concentration;

  const targetFlows = Object.freeze({ routine: 3, arterial: 4, perfusion: maxFlow });

  const standardFlowRange = Object.freeze([targetFlows.routine, maxFlow]);

  // Верхние включительные границы зелёного и жёлтого статусов для штатных скоростей.
  const accessThresholds = Object.freeze({
    "20G": Object.freeze({ elbow: Object.freeze([3.5, maxFlow]), forearm: Object.freeze([3, 3.5]) }),
    "18G": Object.freeze({ elbow: Object.freeze([maxFlow, maxFlow]), forearm: Object.freeze([3.5, 4]) }),
    "16G": Object.freeze({ elbow: Object.freeze([maxFlow, maxFlow]), forearm: Object.freeze([4, maxFlow]) })
  });
  const excludedGauges = Object.freeze(["24G", "22G"]);
  const accessGauges = Object.freeze([...excludedGauges, ...Object.keys(accessThresholds)]);
  const positive = value => Number.isFinite(value) && value > 0;
  const preferredAccess = (flow) => {
    const gauge = ["18G", "20G", "16G"].find(candidate => flow <= accessThresholds[candidate].elbow[0]);
    return gauge ? { gauge, site: "elbow" } : undefined;
  };

  function assessVenousAccess(flow, { catheter, site } = {}) {
    if (!accessGauges.includes(catheter) || !site) {
      return { status: "neutral", reason: "select-access" };
    }
    if (!positive(flow)) return { status: "neutral", reason: "missing-flow" };
    if (flow > maxFlow) return { status: "red", reason: "outside-standard" };
    const limits = Object.hasOwn(accessThresholds, catheter) && Object.hasOwn(accessThresholds[catheter], site)
      ? accessThresholds[catheter][site] : null;
    const excluded = excludedGauges.includes(catheter) || site === "hand";
    if (excluded || (limits && flow > limits[1])) {
      return { status: "red", reason: "incompatible", preferred: preferredAccess(flow) };
    }
    if (!limits) return { status: "neutral", reason: "individual" };
    if (flow < standardFlowRange[0]) return { status: "yellow", reason: "outside-standard" };
    if (limits && flow > limits[0]) return { status: "yellow", reason: "agreement" };
    return { status: "green", reason: "working" };
  }

  function calculate(id, rawWeight, rawHeight, concentration) {
    const protocol = Object.hasOwn(protocols, id) ? protocols[id] : null;
    if (!protocol || !concentrations.includes(concentration)) return {};

    const pe = id === "pe", aorta = id === "aorta-full", legs = id === "legs";
    const kg = inputNumber(rawWeight, validWeight);
    if (Number.isNaN(kg)) return { invalidWeight: true, error: "Проверьте вес: нужно число от 20 до 300 кг" };
    const cm = pe || (aorta && kg === null) ? inputNumber(rawHeight, validHeight) : null;
    if (Number.isNaN(cm)) return { invalidHeight: true, error: "Проверьте рост: нужно число от 120 до 220 см" };
    if (!pe && kg === null && cm === null) return {};

    const byHeight = aorta && kg === null;
    const input = byHeight ? cm : kg;
    const inputRange = byHeight ? protocol.heightRange : protocol.weightRange;
    const baseVolume = pe ? protocol.baseVolume : interpolate(input, inputRange, protocol.volumeRange);
    const baseFlow = legs ? interpolate(kg, protocol.weightRange, protocol.flowRange) : protocol.baseFlow;
    const nominalVial = pe && concentration >= referenceConcentration;
    const rawVolume = nominalVial ? baseVolume : scaleForConcentration(baseVolume, concentration);
    const rawFlow = legs && concentration !== referenceConcentration ? scaleForConcentration(baseFlow, concentration) : baseFlow;
    const volume = Math.min(maxVolume, Math.round(rawVolume));
    const flow = roundOne(Math.min(maxFlow, rawFlow));
    const volumeCapped = rawVolume > maxVolume;
    const bmi = pe && kg !== null && cm !== null ? kg * 10000 / cm ** 2 : null;
    const displayedBmi = bmi === null ? null : bmi < 30 ? Math.min(bmi, 29.9) : bmi;
    const notices = [];
    const warnings = [];
    const limits = [];
    const reasons = [];

    if (pe && bmi >= 30) {
      warnings.push("При ожирении стандартного объёма РКП может быть недостаточно. Согласуйте параметры контрастирования с врачом");
    }
    if (nominalVial) reasons.push("При " + concentration + " мг йода/мл используется номинальный объём " + baseVolume + " мл.");
    if (aorta) {
      if (byHeight) notices.push("Ориентировочный расчёт по росту. Используйте массу тела, если она известна.");
      const basis = byHeight ? "росту: " + range(inputRange) + " см" : "массе: " + range(inputRange) + " кг";
      reasons.push("Эмпирическая зависимость по " + basis + " → " + range(protocol.volumeRange) + " мл.");
      if (outside(input, inputRange)) reasons.push("За пределами интервала использовано ближайшее крайнее значение.");
      reasons.push("Объём РКП и длительность болюса должны соответствовать протяжённости и продолжительности сканирования.");
    }
    if (legs) {
      if (outside(kg, inputRange)) reasons.push("Масса вне интервала " + range(inputRange) + " кг. Использовано ближайшее крайнее значение.");
      warnings.push("При выраженном нарушении периферического кровотока согласуйте параметры сканирования с врачом.");
    }
    if (volumeCapped) limits.push("Сработал предел объёма " + maxVolume + " мл. Расчётная масса йода не обеспечивается полностью.");
    if (legs && outside(rawFlow, standardFlowRange)) {
      const flowRange = standardFlowRange.map(formatMeasure).join("–");
      const message = "Индивидуальная скорость до округления вне штатного диапазона " + flowRange +
        " мл/с. Согласуйте параметры с врачом до введения.";
      limits.push(rawFlow > maxFlow ? message + " Сработал предел скорости " + formatMeasure(maxFlow) +
        " мл/с. Расчётная скорость поступления йода не достигается, длительность болюса может отличаться от базовой."
        : message);
    }
    if (!legs && concentration < referenceConcentration) limits.push("Концентрация ниже локального ориентира " + referenceConcentration +
      " мг йода/мл. При заданной скорости поступает меньше йода в секунду. Согласуйте параметры с врачом.");
    if (!nominalVial && concentration !== referenceConcentration) {
      reasons.push((legs ? "Базовый объём и скорость умножены" : "Базовый объём умножен") +
        " на " + referenceConcentration + " / " + concentration + ".");
    }
    reasons.push("Объём округлён до целого мл" + (legs ? ", скорость — до 0,1 мл/с." : ". Скорость задана локальным протоколом."));
    reasons.push("Пределы объёма и скорости: " + maxVolume + " мл и " + formatOne(maxFlow) + " мл/с.");

    const result = {
      ...injectorProgram(volume, flow, saline), baseVolume, baseFlow, nominalVial, volumeCapped, displayedBmi,
      iodine: volume * concentration / 1000, idr: flow * concentration / 1000,
    };
    return { result, notices, warnings: warnings.concat(limits), explanation: reasons.concat(limits).join(" ") };
  }

  globalThis.RH_CONTRAST = Object.freeze({
    referenceConcentration, maxVolume, maxFlow, saline, concentrations, coefficients, validWeight,
    protocols, adultProtocolNote, vascularAccessNote, inputNumber, interpolate, injectorProgram,
    scaleForConcentration, formatOne, formatMeasure, calculate, targetFlows, standardFlowRange, accessThresholds, excludedGauges, accessGauges, assessVenousAccess,
  });
})();
