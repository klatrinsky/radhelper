import { positionFigure, preparationActions, scanCoverage, trackingFigures } from "../js/content.mjs";
import { venousAccess } from "./cta-access.mjs";
import { maxDLP } from "./dose-parameters.mjs";
import { doseTable } from "./dose-table.mjs";
import { contrastCore } from "../js/calculators/contrast.mjs";

const illustrations = "./illustrations/";
const doseSource = "https://meganorm.ru/Data2/0/4294789/4294789836.pdf#page=7";
const doseReference = ["МУ 2.6.1.3584-19, табл. 6.1 · эффективная доза взрослых", "", doseSource];
const contrastReferences = [
  ["ACR / NKF · йодсодержащий контраст при нарушении функции почек", "", "https://doi.org/10.1148/radiol.2019192094"],
  ["NIDDK · CKD-EPI 2021", "", "https://www.niddk.nih.gov/research-funding/research-programs/kidney-clinical-research-epidemiology/laboratory/glomerular-filtration-rate-equations/adults"]
];

const contrastDefaults = {
  concentrations: contrastCore.concentrations, validWeight: contrastCore.validWeight, maxVolume: contrastCore.maxVolume
};
const arterialContrast = {
  referenceConcentration: contrastCore.referenceConcentration, interpolationWeight: [60, 100],
  saline: contrastCore.saline, flow: contrastCore.maxFlow
};

function position(raisedArms, caption, callout) {
  const folder = raisedArms ? "cta-pulmonary" : "ct-brain";
  const arms = raisedArms ? "Руки подняты за голову." : "Руки вдоль туловища.";
  return positionFigure({
    image: illustrations + folder + "/position.webp", width: 1200, height: 600,
    alt: "На спине, головой к гентри. " + arms, caption, callout
  });
}

function tracking({ folder, level, vessel, avoid }) {
  const path = illustrations + folder + "/tracking-";
  return trackingFigures([
    { image: path + "scout.jpeg", alt: "Учебная топограмма. Линия мониторинга на уровне " + level + ".", caption: "Срез на уровне " + level },
    { image: path + "axial.svg", alt: "Схема аксиального среза. ROI в просвете: " + vessel + ". Вне ROI: " + avoid + ".", caption: "ROI · " + vessel }
  ]);
}

function checklist(items) {
  return `<div class="checklist" id="quality-checks" role="group" aria-labelledby="quality-title">
    ${[...items, "Серии и отчёт о дозе переданы в архив"].map(item => `<label><input type="checkbox">${item}</label>`).join("")}
  </div>
  <p class="mini-note checks-status" id="quality-status" role="status"></p>
  <p class="inline-warning">При ограниченной оценке покажите изображения врачу до решения о повторе.</p>`;
}

function regionalDose(keys) {
  const regions = Object.fromEntries(keys.map(key => [key, doseTable.regions[key]]));
  const studies = [["Анатомический охват", keys.map(key => [regions[key].name, key])]];
  return { regions, studies, defaultRegion: keys[0], maxDLP, guideline: doseSource };
}

export function adultCt(data) {
  const { title, prep, scan, contrast, position: positioning, roi, quality, dose, review, references } = data;
  const selectable = Boolean(contrast?.coefficients);
  const step = (id, title, extra) => ({ id, title, content: id, ...extra });
  const contrastClass = selectable ? "contrast-only" : undefined;
  const before = [
    step("preparation", "Подготовка", { widget: contrast ? "egfr" : undefined, tips: data.prepTips }),
    ...(contrast ? [
      { id: "contrast", title: selectable ? "Объём контраста" : "Контраст и инжектор",
        widget: contrast.protocol ? "contrast-cta" : "contrast-local",
        className: contrastClass, tips: data.contrastTips },
      step("access", "Венозный доступ", {
        className: contrastClass,
        tips: ["Сверьте допустимые скорость и давление для катетера и магистрали. Сомнительный доступ согласуйте до введения."]
      })
    ] : []),
    step("position", "Укладка пациента", { tips: data.positionTips })
  ];
  const during = [
    step("scan", "Границы на топограмме", { className: "coverage-block", tips: scan.tips }),
    ...(roi ? [step("tracking", "Bolus Tracking", { tips: roi.tips })] : []),
    ...(data.planning ? [step("planning", "Проверка перед запуском", { tips: data.planningTips })] : [])
  ];
  const after = [
    step("quality", "Контроль качества", {
      size: "wide",
      widget: roi ? "quality-arterial" : "quality-checklist",
      className: roi ? "quality-arterial" : undefined,
      tips: data.qualityTips
    }),
    step("dose", "Лучевая нагрузка", { size: "wide", className: "dose", widget: "dose-regional" })
  ];

  return {
    title, subtitle: "Исследование взрослых", sequence: true,
    ...(contrast && {
      contrast: contrast.protocol ? contrast : { ...contrastDefaults, ...(!selectable && arterialContrast), ...contrast },
      egfr: { notifyAt: 45, goodAbove: 60, mediumAt: 30, includeNotifyAt: false, includeGoodAt: true }
    }),
    ...(roi && { quality: { labels: quality.labels, acceptableHU: 200, goodHU: 250, maxInputHU: 1000 } }),
    dose: regionalDose(dose.regions),
    phases: [{ id: "before", steps: before }, { id: "during", steps: during }, { id: "after", steps: after }],
    scanMarkers: { left: 0.08, right: 0.92, showArrow: false, ...scan.markers },
    content: {
      preparation: (selectable ? `<div class="fields"><div>
        <label for="contrast-mode">Вариант исследования</label>
        <select id="contrast-mode"><option value="native">Без контраста</option><option value="enhanced">С внутривенным контрастом</option></select>
      </div></div>` : "") + preparationActions(prep) + (contrast ? `
        <p class="mini-note ${selectable ? "contrast-only" : ""}">Уточните реакции на йодсодержащий контраст и функцию почек. При ОПП или СКФ ниже 45 сообщите врачу. Порог уведомления взят из памятки RadHelper.</p>
      ` : ""),
      ...(contrast && { access: venousAccess({ angiography: !selectable }) }),
      position: position(...positioning),
      scan: scanCoverage({
        image: illustrations + scan.image,
        alt: `Учебная ${scan.projection} топограмма. Верхняя граница: ${scan.top}. Нижняя граница: ${scan.bottom}.`,
        fallback: "Границы сканирования указаны в подписи.",
        start: scan.top, end: scan.bottom, startLabel: "Верхняя граница", endLabel: "Нижняя граница",
        modes: scan.modes
      }),
      ...(roi && { tracking: tracking(roi) }),
      ...(data.planning && { planning: data.planning }),
      quality: (quality.note || "") + checklist(quality.checks),
      dose: `<p>${dose.note}</p>`
    },
    review: {
      title: "Спорные параметры · что согласовать с врачом",
      html: "<ul>" + review.map(item => "<li>" + item + "</li>").join("") + "</ul>"
    },
    references: [...references, doseReference, ...(contrast ? contrastReferences : [])]
  };
}
