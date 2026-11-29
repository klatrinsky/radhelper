import { node } from "../dom.mjs";
import { setupContrast } from "./contrast.mjs";
import { setupEgfr } from "./egfr.mjs";
import { setupTableDose } from "./dose-table.mjs";
import { setupFixedDose } from "./dose-fixed.mjs";
import { setupConfirmedDose } from "./dose-confirmed.mjs";
import { setupLegQuality, setupPulmonaryQuality } from "./quality-cta.mjs";
import { setupChecklist } from "./quality-checklist.mjs";

function mountDose(section, settings, setup) {
  const container = node("div");
  container.id = "dose-widget";
  container.className = "dose";
  section.append(container);
  setup(container, settings);
}

export const widgets = new Map([
  ["egfr", (section, study) => setupEgfr(section, study.egfr)],
  ["contrast-legs", (section, study) => setupContrast(section, study.contrast, true)],
  ["contrast-pulmonary", (section, study) => setupContrast(section, study.contrast, false)],
  ["contrast-local", (section, study) => setupContrast(section, study.contrast, true, true)],
  ["quality-legs", (section, study) => setupLegQuality(study.quality)],
  ["quality-pulmonary", (section, study) => setupPulmonaryQuality(study.quality)],
  ["quality-checklist", section => setupChecklist(section)],
  ["quality-arterial", (section, study) => setupChecklist(section, study.quality)],
  ["dose-legs", (section, study) => mountDose(section, study.dose, setupTableDose)],
  ["dose-regional", (section, study) => mountDose(section, study.dose, setupTableDose)],
  ["dose-pulmonary", (section, study) => mountDose(section, study.dose, setupFixedDose)],
  ["dose-confirmed", (section, study) => setupConfirmedDose(study.dose)]
]);
