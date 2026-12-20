import { $ } from "./dom.mjs";
import { studyMarkup } from "./study-markup.mjs";
import { setupScanSequence } from "./scan-sequence.mjs";
import { widgets } from "./widgets/index.mjs";

import { StudyConfigurationError, validateStudy } from "./validate-study.mjs";

const requiredFields = {
  "quality-legs": ["#quality-fields #quality-hu", 'input[name="quality-shins"][value="yes"]',
    'input[name="quality-shins"][value="no"]', "#quality-verdict"],
  "quality-pulmonary": ["#quality-fields #quality-hu", "#quality-fields #quality-aorta", "#quality-verdict"],
  "quality-checklist": ['#quality-checks input[type="checkbox"]', "#quality-status"],
  "quality-review": ["[data-quality-check] input[value=yes]", "[data-quality-check] input[value=no]",
    "[data-quality-issue]", "#quality-status"],
  "quality-arterial": ['#quality-checks input[type="checkbox"]', "#quality-status"],
  "dose-confirmed": ["#dose-rows", "button#dose-add", "#dose-result"]
};

function mountStep(section, step, study) {
  if (!step.widget) return;
  for (const selector of requiredFields[step.widget] || []) {
    if (!section.querySelector(selector)) throw new Error("отсутствует элемент " + selector);
  }
  widgets.get(step.widget)(section, study);
}

function setupContrastMode() {
  const mode = $("contrast-mode");
  if (!mode) return;
  const contrast = $("study").querySelectorAll(".contrast-only, #egfr");
  const plain = $("study").querySelectorAll(".native-only");
  const checklist = $("quality-checks");
  function update() {
    const enhanced = mode.value === "enhanced";
    contrast.forEach(element => { element.hidden = !enhanced; });
    plain.forEach(element => { element.hidden = enhanced; });
  }
  mode.addEventListener("change", () => {
    update();
    if (checklist) {
      checklist.querySelectorAll("input[type=checkbox]").forEach(check => { check.checked = false; });
      checklist.dispatchEvent(new Event("change"));
    }
  });
  window.addEventListener("pageshow", update);
  update();
}

export function renderStudy(study, studyId) {
  validateStudy(study, studyId, widgets);
  let heading = $("study-title");
  if (heading.localName !== "h1") {
    const title = document.createElement("h1");
    title.id = heading.id;
    heading.replaceWith(title);
    heading = title;
  }
  if (!heading.textContent.trim()) heading.textContent = study.title;
  if (!window.RH_SITE?.entry.startsWith("card:")) document.title = study.title + " · RadHelper Workflow";
  if (study.layout) document.body.dataset.layout = study.layout;

  if (!$("steps").firstElementChild) {
    const markup = studyMarkup(study, "");
    heading.insertAdjacentHTML("afterend", markup.subtitle);
    $("navigation").innerHTML = markup.navigation;
    $("steps").innerHTML = markup.steps;
    $("study").insertAdjacentHTML("beforeend", markup.sources);
  }

  for (const phase of study.phases) {
    for (const step of phase.steps) {
      try {
        mountStep($(step.id), step, study);
      } catch (error) {
        throw new StudyConfigurationError(studyId, phase.id + "." + step.id, error.message);
      }
    }
  }
  setupContrastMode();
  setupScanSequence($("steps"));

  const ids = new Set();
  for (const element of document.querySelectorAll("[id]")) {
    if (ids.has(element.id)) {
      const block = element.closest(".step, .phase, .sources")?.id || "html";
      throw new StudyConfigurationError(studyId, block, "повторяется HTML-идентификатор " + element.id);
    }
    ids.add(element.id);
  }
  if (!study.scanMarkers && $("steps").querySelector('canvas[data-overlay="scan"]')) {
    throw new StudyConfigurationError(studyId, "scanMarkers", "для топограммы нужны координаты разметки");
  }
}
