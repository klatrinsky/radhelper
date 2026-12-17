import { contrastCore } from "./calculators/contrast.mjs";

export const phaseTitles = Object.freeze({
  before: "До исследования",
  during: "Исследование",
  after: "После исследования"
});

export class StudyConfigurationError extends Error {
  constructor(studyId, path, reason) {
    super(`${studyId} · ${path}: ${reason}`);
    this.name = "StudyConfigurationError";
  }
}

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = value => typeof value === "string" && Boolean(value.trim());
const positive = value => Number.isFinite(value) && value > 0;
const nonNegative = value => Number.isFinite(value) && value >= 0;
const digits = value => Number.isInteger(value) && value >= 0 && value <= 20;
const pair = value => Array.isArray(value) && value.length === 2 && value.every(positive);
const id = value => typeof value === "string" && /^[a-z][a-z0-9-]*$/.test(value);
const httpUrl = value => {
  if (typeof value !== "string") return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const concentrations = values => Array.isArray(values) && values.length > 0 && values.every(positive) &&
  new Set(values).size === values.length;

const widgetSettings = {
  egfr: ["egfr", { notifyAt: nonNegative, goodAbove: nonNegative, mediumAt: nonNegative }],
  "contrast-cta": ["contrast", { intro: text, protocol: value => Object.hasOwn(contrastCore.protocols, value) }],
  "contrast-local": ["contrast", { intro: text, concentrations, validWeight: pair, maxVolume: positive }],
  "contrast-fixed-volume": ["contrast", { volume: positive, saline: positive, flowRange: pair }],
  "quality-legs": ["quality", {
    acceptableHU: Number.isFinite, goodHU: Number.isFinite, maxInputHU: Number.isFinite,
    messages: object, weakChecks: values => Array.isArray(values) && values.every(item =>
      Array.isArray(item) && text(item[0]) && (item[1] === undefined || text(item[1])))
  }],
  "quality-pulmonary": ["quality", {
    acceptableHU: Number.isFinite, goodHU: Number.isFinite, maxInputHU: Number.isFinite, messages: object
  }],
  "quality-arterial": ["quality", {
    labels: values => Array.isArray(values) && values.length > 0 && values.every(text),
    acceptableHU: Number.isFinite, goodHU: Number.isFinite, maxInputHU: Number.isFinite
  }],
  "dose-legs": ["dose", {
    regions: object, studies: values => Array.isArray(values) && values.length > 0,
    defaultRegion: text, maxDLP: positive, guideline: httpUrl, ctaLegsSource: httpUrl, handSource: httpUrl
  }],
  "dose-regional": ["dose", {
    regions: object, studies: values => Array.isArray(values) && values.length > 0,
    defaultRegion: text, maxDLP: positive, guideline: httpUrl
  }],
  "dose-pulmonary": ["dose", { coefficient: positive, digits, maxDLP: positive, phantom: text, label: text, region: text }],
  "dose-confirmed": ["dose", { coefficient: positive, maxDLP: positive, phantom: text }]
};

function validateWidget(widget, study, fail) {
  const schema = widgetSettings[widget];
  if (!schema) return;
  const [name, fields] = schema;
  const settings = study[name];
  if (!object(settings)) fail(name, "ожидается объект настроек");
  for (const [key, check] of Object.entries(fields)) {
    if (!check(settings[key])) fail(name + "." + key, "отсутствует или имеет недопустимый формат");
  }

  if (name === "egfr" && settings.mediumAt > settings.goodAbove) {
    fail(name, "mediumAt должно быть не больше goodAbove");
  }
  if (name === "egfr" && [settings.includeNotifyAt, settings.includeGoodAt]
      .some(value => value !== undefined && typeof value !== "boolean")) {
    fail("egfr", "настройки включения границ должны быть логическими значениями");
  }
  if (widget === "contrast-fixed-volume" && settings.flowRange[0] >= settings.flowRange[1]) {
    fail("contrast.flowRange", "границы скорости должны возрастать");
  }
  if (widget === "contrast-local") {
    const within = (range, bounds) => pair(range) && range[0] < range[1] &&
      range[0] >= bounds[0] && range[1] <= bounds[1];
    if (settings.validWeight[0] >= settings.validWeight[1]) fail("contrast.validWeight", "границы массы должны возрастать");
    if (settings.localFlow !== undefined && (typeof settings.localFlow !== "boolean" ||
        (settings.localFlow && settings.coefficients === undefined))) {
      fail("contrast.localFlow", "ввод скорости доступен при расчёте объёма по коэффициентам");
    }
    if (settings.coefficients !== undefined) {
      if (!object(settings.coefficients) || !settings.concentrations.every(c => positive(settings.coefficients[c]))) {
        fail("contrast.coefficients", "нужен положительный коэффициент для каждой концентрации");
      }
    } else {
      if (!within(settings.interpolationWeight, settings.validWeight) || !pair(settings.baseVolume) ||
          ![settings.referenceConcentration, settings.minConcentration, settings.flow].every(positive) ||
          !nonNegative(settings.saline)) fail("contrast", "проверьте параметры артериальной программы");
    }
  }

  if (name === "quality") {
    if (!(settings.acceptableHU <= settings.goodHU && settings.goodHU <= settings.maxInputHU)) {
      fail(name, "пороги должны идти в порядке acceptableHU ≤ goodHU ≤ maxInputHU");
    }
    if (widget === "quality-arterial") return;
    const messages = widget === "quality-legs"
      ? { high: "function", invalid: "string", incomplete: "string", aorta: "function", weak: "string",
          distal: "string", strong: "string", borderline: "string", distalHint: "string" }
      : { invalid: "function", incomplete: "string", weak: "string", strong: "string", borderline: "string",
          aortaBrighter: "string", weakHint: "string", review: "string" };
    for (const [key, type] of Object.entries(messages)) {
      const value = settings.messages[key];
      if (typeof value !== type || (type === "string" && !text(value))) fail("quality.messages." + key, "ожидается " + type);
    }
  }

  if (widget === "dose-legs" || widget === "dose-regional") {
    for (const [key, region] of Object.entries(settings.regions)) {
      if (!object(region) || !text(region.name) || !text(region.ph) || !positive(region.k) ||
          !digits(region.digits)) {
        fail("dose.regions." + key, "ожидаются название, фантом, положительный коэффициент и точность подписи");
      }
    }
    if (settings.recordedPhantoms !== undefined &&
        (!Array.isArray(settings.recordedPhantoms) || !settings.recordedPhantoms.every(text) ||
        !Object.values(settings.regions).every(region => settings.recordedPhantoms.includes(region.ph)))) {
      fail("dose.recordedPhantoms", "в списке должны быть фантомы всех выбранных областей");
    }
    const keys = new Set();
    let hasDefault = false;
    for (const group of settings.studies) {
      if (!Array.isArray(group) || !text(group[0]) || !Array.isArray(group[1]) || !group[1].length) {
        fail("dose.studies", "ожидаются группы с названиями и непустыми списками исследований");
      }
      for (const entry of group[1]) {
        if (!Array.isArray(entry) || !text(entry[0]) || !Object.hasOwn(settings.regions, entry[1])) {
          fail("dose.studies", "каждое исследование должно ссылаться на известную область");
        }
        const key = group[0] + "|" + entry[0];
        if (keys.has(key)) fail("dose.studies", "повторяется запись " + key);
        keys.add(key);
        hasDefault ||= entry[1] === settings.defaultRegion;
      }
    }
    if (!hasDefault) fail("dose.defaultRegion", "область по умолчанию отсутствует в списке исследований");
  }
}

export function validateStudy(study, studyId, widgets) {
  const fail = (path, reason) => { throw new StudyConfigurationError(studyId, path, reason); };
  if (!object(study)) fail("study", "ожидается объект исследования");
  if (!text(study.title)) fail("title", "ожидается заголовок");
  if (study.subtitle !== undefined && !text(study.subtitle)) fail("subtitle", "ожидается текст");
  if (study.layout !== undefined && !id(study.layout)) fail("layout", "ожидается идентификатор");
  if (!Array.isArray(study.phases) || !study.phases.length) fail("phases", "ожидается непустой список этапов");
  if (study.content !== undefined && !object(study.content)) fail("content", "ожидается словарь HTML-фрагментов");

  const ids = new Set(["before", "before-title", "during", "during-title", "after", "after-title",
    "sequence", "sequence-title", "sources", "protocol-review"]);
  const phases = new Set();
  const usedWidgets = new Set();
  for (const [index, phase] of study.phases.entries()) {
    const path = `phases[${index}]`;
    if (!object(phase) || !Object.hasOwn(phaseTitles, phase.id)) fail(path, "неизвестный этап");
    if (phases.has(phase.id)) fail(path, "повторяется этап " + phase.id);
    phases.add(phase.id);
    if (!Array.isArray(phase.steps) || !phase.steps.length) fail(path + ".steps", "ожидается непустой список блоков");
    for (const [position, step] of phase.steps.entries()) {
      const at = `${phase.id}.steps[${position}]`;
      if (!object(step) || !id(step.id)) fail(at + ".id", "ожидается идентификатор блока");
      const block = phase.id + "." + step.id;
      if (ids.has(step.id) || ids.has(step.id + "-title")) fail(block + ".id", "идентификатор повторяется или зарезервирован");
      ids.add(step.id);
      ids.add(step.id + "-title");
      if (!text(step.title)) fail(block + ".title", "ожидается заголовок блока");
      if (step.size !== undefined && !text(step.size)) fail(block + ".size", "ожидается имя класса");
      if (step.className !== undefined && !text(step.className)) fail(block + ".className", "ожидается имя класса");
      if (step.content === undefined && step.widget === undefined) fail(block, "укажите контент или виджет");
      if (step.content !== undefined && (!text(step.content) || !study.content ||
          !Object.hasOwn(study.content, step.content) || !text(study.content[step.content]))) {
        fail(block + ".content", `HTML-фрагмент «${String(step.content)}» отсутствует или пуст`);
      }
      if (step.tips !== undefined && (!Array.isArray(step.tips) || !step.tips.every(text))) {
        fail(block + ".tips", "ожидается список текстовых подсказок");
      }
      if (step.widget !== undefined) {
        if (!widgets.has(step.widget)) fail(block + ".widget", `неизвестный виджет «${String(step.widget)}»`);
        if (usedWidgets.has(step.widget)) fail(block + ".widget", "виджет уже подключён к этой карте");
        usedWidgets.add(step.widget);
        validateWidget(step.widget, study, (path, reason) => fail(block + "." + path, reason));
      }
    }
  }
  if (study.sequence !== undefined && study.sequence !== false) {
    if (!phases.has("during")) fail("sequence", "требуется этап during");
    if (study.sequence !== true && !(object(study.sequence) && text(study.sequence.html))) {
      fail("sequence", "ожидается true для заглушки или объект с непустым html");
    }
  }

  for (const key of ["review", "sources"]) {
    const section = study[key];
    if (section !== undefined && (!object(section) || !text(section.title) || !text(section.html))) {
      fail(key, "ожидаются непустые title и html");
    }
  }
  if (study.references !== undefined && (!Array.isArray(study.references) ||
      !study.references.every(row => Array.isArray(row) && text(row[0]) &&
        (row[2] === undefined ? text(row[1]) : httpUrl(row[2]))))) {
    fail("references", "ожидаются название и описание или HTTP(S)-ссылка");
  }
  if (study.sources && study.references?.length) fail("sources", "выберите sources или references");
  if (study.scanMarkers !== undefined) {
    const markers = study.scanMarkers;
    const keys = ["top", "bottom", "left", "right"];
    if (!object(markers) || !keys.every(key => nonNegative(markers[key]) && markers[key] <= 1) ||
        markers.top >= markers.bottom || markers.left >= markers.right ||
        [markers.arrowAtTop, markers.showArrow].some(value => value !== undefined && typeof value !== "boolean")) {
      fail("scanMarkers", "координаты должны идти по возрастанию и лежать от 0 до 1");
    }
  }
}
