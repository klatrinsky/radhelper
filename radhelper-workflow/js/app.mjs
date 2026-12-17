import { $ } from "./dom.mjs";
import { loadCatalog } from "./catalog.mjs";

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

async function showCatalog(message) {
  const { renderCatalog } = await import("./anatomy.mjs");
  $("study").hidden = true;
  $("catalog-page").hidden = false;
  const status = $("catalog-status");
  status.hidden = !message;
  status.textContent = message || "";
  renderCatalog(catalog);
}

const params = new URLSearchParams(location.search);
const site = window.RH_SITE;
const includeDrafts = !site && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const catalog = await loadCatalog({ includeDrafts });
const fixedCard = site?.entry.startsWith("card:") ? site.entry.slice("card:".length) : null;
const studyId = fixedCard ?? params.get("study") ?? params.get("protocol");
const record = catalog.find(study => study.id === studyId);
if (record) {
  try {
    const [{ default: study }, { renderStudy }, { setupFigureViewer }] = await Promise.all([
      record.load(), import("./render.mjs"), import("./figures.mjs")
    ]);
    renderStudy(study, record.id);
    setupFigureViewer($("steps"), study.scanMarkers);
    $("study").hidden = false;
    const heading = $("study-title").parentElement;
    heading.classList.add("rh-share-heading");
    window.RH_SHARE.mount(heading, () => site?.publicUrl("card:" + record.id) ||
      new URL("?study=" + encodeURIComponent(record.id), location.href).href, $("study"));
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
