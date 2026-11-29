import { $ } from "./dom.mjs";
import { renderCatalog } from "./anatomy.mjs";
import { catalog } from "./catalog.mjs";
import { setupFigureViewer } from "./figures.mjs";

function setupTheme() {
  const theme = $("theme");
  const system = matchMedia("(prefers-color-scheme: dark)");
  const key = "radhelper-workflow-theme";
  function restore() {
    try {
      const saved = localStorage.getItem(key);
      if (["system", "light", "dark"].includes(saved)) theme.value = saved;
    } catch {
      // Тема работает в текущем документе при недоступном хранилище.
    }
    apply();
  }
  function apply() {
    document.documentElement.dataset.theme = theme.value === "system"
      ? (system.matches ? "dark" : "light")
      : theme.value;
  }
  theme.addEventListener("change", () => {
    try {
      localStorage.setItem(key, theme.value);
    } catch {
      // Выбор действует в текущем документе.
    }
    apply();
  });
  system.addEventListener("change", apply);
  window.addEventListener("pageshow", restore);
  restore();
}

function hashTarget() {
  try {
    return $(decodeURIComponent(location.hash.slice(1)));
  } catch {
    return null;
  }
}

function setupNavigation() {
  const navigation = $("navigation").closest("nav");
  const links = navigation.querySelectorAll("a");
  let previousHeight = 0;
  function updateNavigationHeight() {
    const { height, top, bottom } = navigation.getBoundingClientRect();
    document.documentElement.style.setProperty("--navigation-height", height + "px");
    if (previousHeight && height > previousHeight && top <= 0) {
      const target = hashTarget();
      const targetTop = target?.getBoundingClientRect().top;
      if (targetTop >= top + previousHeight - 1 && targetTop < bottom) target.scrollIntoView();
    }
    previousHeight = height;
  }
  updateNavigationHeight();
  new ResizeObserver(updateNavigationHeight).observe(navigation, { box: "border-box" });

  function markPhase() {
    const phase = hashTarget()?.closest(".phase");
    const id = phase?.id === "sequence" ? "during" : phase?.id;
    for (const link of links) {
      if (link.hash === "#" + id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  window.addEventListener("hashchange", markPhase);
  hashTarget()?.scrollIntoView();
  markPhase();
}

function showCatalog(message) {
  $("study").hidden = true;
  $("catalog-page").hidden = false;
  const status = $("catalog-status");
  status.hidden = !message;
  status.textContent = message || "";
  renderCatalog();
}

setupTheme();
const params = new URLSearchParams(location.search);
const studyId = params.get("study") ?? params.get("protocol");
const record = catalog.find(study => study.id === studyId);
if (record) {
  try {
    const [{ default: study }, { renderStudy }] = await Promise.all([record.load(), import("./render.mjs")]);
    renderStudy(study, record.id);
    setupFigureViewer($("steps"), study.scanMarkers);
    $("study").hidden = false;
    setupNavigation();
  } catch (error) {
    console.error(error);
    document.title = "RadHelper Workflow";
    showCatalog(error.name === "StudyConfigurationError"
      ? "Ошибка конфигурации карты. " + error.message
      : "Не удалось открыть технологическую карту «" + record.title + "».");
  }
} else {
  showCatalog(studyId ? "Технологическая карта не найдена." : "");
}
