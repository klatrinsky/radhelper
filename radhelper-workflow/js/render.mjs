import { $, node } from "./dom.mjs";
import { widgets } from "./widgets/index.mjs";

import { phaseTitles, StudyConfigurationError, validateStudy } from "./validate-study.mjs";

const requiredFields = {
  "quality-legs": ["#quality-fields #quality-hu", 'input[name="quality-shins"][value="yes"]',
    'input[name="quality-shins"][value="no"]', "#quality-verdict"],
  "quality-pulmonary": ["#quality-fields #quality-hu", "#quality-fields #quality-aorta", "#quality-verdict"],
  "quality-checklist": ['#quality-checks input[type="checkbox"]', "#quality-status"],
  "quality-arterial": ['#quality-checks input[type="checkbox"]', "#quality-status"],
  "dose-confirmed": ["#dose-rows", "button#dose-add", "#dose-result"]
};

function sectionWithHeading(id, classes, level, title) {
  const section = node("section");
  section.id = id;
  section.className = classes;
  const heading = node(level, title);
  heading.id = id + "-title";
  heading.className = level === "h2" ? "phase-title" : "step-title";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  return section;
}

function disclosure(title, id, classes = "") {
  const details = node("details");
  details.className = classes;
  if (id) details.id = id;
  details.append(node("summary", title));
  return details;
}

function renderStep(section, step, study) {
  if (step.content) section.insertAdjacentHTML("beforeend", study.content[step.content]);
  if (step.widget) {
    for (const selector of requiredFields[step.widget] || []) {
      if (!section.querySelector(selector)) throw new Error("отсутствует элемент " + selector);
    }
    widgets.get(step.widget)(section, study);
  }
  if (step.tips?.length) {
    const details = disclosure("Подсказки");
    details.firstChild.setAttribute("aria-label", "Подсказки · " + step.title);
    details.append(...step.tips.map(tip => node("p", tip)));
    section.append(details);
  }
}

function appendDisclosure(id, data) {
  const details = disclosure(data.title, id, "sources");
  if (data.html) details.insertAdjacentHTML("beforeend", data.html);
  $("study").append(details);
  return details;
}

function renderReferences(references) {
  const details = appendDisclosure("sources", { title: "Источники и локальные материалы" });
  const list = node("ul");
  list.id = "references";
  for (const [title, description, url] of references) {
    const item = node("li");
    if (url) {
      const link = node("a", title);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(link);
    } else {
      item.append(node("strong", title), node("p", description));
    }
    list.append(item);
  }
  details.append(list);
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
  $("study-title").textContent = study.title;
  document.title = study.title + " · RadHelper Workflow";
  if (study.layout) document.body.dataset.layout = study.layout;
  if (study.subtitle) {
    const subtitle = node("p", study.subtitle);
    subtitle.className = "mini-note";
    $("prototype-label").after(subtitle);
  }

  for (const phase of study.phases) {
    if (!phase.steps.length) continue;
    const title = phaseTitles[phase.id];
    const category = node("li");
    const link = node("a", title);
    link.href = "#" + phase.id;
    category.append(link);
    $("navigation").append(category);

    const stage = sectionWithHeading(phase.id, "phase", "h2", title);
    const deck = node("div");
    deck.className = "phase-deck";
    stage.append(deck);
    $("steps").append(stage);
    for (const step of phase.steps) {
      const classes = ["step", step.size, step.className].filter(Boolean).join(" ");
      const section = sectionWithHeading(step.id, classes, "h3", step.title);
      deck.append(section);
      try {
        renderStep(section, step, study);
      } catch (error) {
        throw new StudyConfigurationError(studyId, phase.id + "." + step.id, error.message);
      }
    }

    if (phase.id === "during" && study.sequence) {
      const title = "Последовательность сканирования";
      const sequence = sectionWithHeading("sequence", "phase sequence-placeholder", "h2", title);
      if (study.sequence.html) {
        sequence.classList.remove("sequence-placeholder");
        sequence.insertAdjacentHTML("beforeend", study.sequence.html);
      }
      $("steps").append(sequence);
    }
  }

  if (study.review) appendDisclosure("protocol-review", study.review);
  if (study.sources) appendDisclosure("sources", study.sources);
  if (study.references?.length) renderReferences(study.references);
  setupContrastMode();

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
