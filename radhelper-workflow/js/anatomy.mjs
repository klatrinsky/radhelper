import { $, node } from "./dom.mjs";

const studiesByZone = {
  head: ["ct-brain", "ct-sinus"],
  neck: ["ct-neck", "cta-bca"],
  chest: ["cta-pulmonary", "cta-aorta-thoracic"],
  abdomen: ["ct-abdomen", "ct-enterography", "cta-aorta-abdominal"],
  torso: ["cta-aorta-full"],
  legs: ["cta-legs"]
};

function studyItem({ id, title }) {
  const item = node("li");
  const link = node("a", title);
  const site = window.RH_SITE;
  link.href = site?.url("card:" + id) || "?study=" + encodeURIComponent(id);
  item.append(link);
  return item;
}

function setupCatalogSearch(catalog) {
  const list = $("catalog");
  const panel = list.closest("details");
  const field = $("catalog-search");
  const status = $("catalog-search-status");
  const items = catalog.map(studyItem);
  const tokens = value => value.toLowerCase().replaceAll("ё", "е").match(/[a-zа-я0-9]+/g) || [];
  const terms = catalog.map(({ id, title, keywords }) => tokens([id, title, keywords].join(" ")));
  list.replaceChildren(...items);
  field.closest("label").hidden = false;

  function filter() {
    const query = tokens(field.value);
    let matches = 0;
    items.forEach((item, index) => {
      item.hidden = !query.every(word => terms[index].some(term => term.startsWith(word)));
      if (!item.hidden) matches++;
    });
    if (query.length) panel.open = true;
    status.textContent = query.length ? (matches ? "Найдено: " + matches : "Карты не найдены.") : "";
  }
  field.addEventListener("input", filter);
  filter();
}

export function renderCatalog(catalog) {
  setupCatalogSearch(catalog);

  const panel = $("anatomy-panel");
  const title = $("anatomy-title");
  const list = $("anatomy-studies");
  const zones = document.querySelectorAll(".anatomy-zone");
  let activeZone = null;

  function closePanel(restoreFocus = false) {
    if (!activeZone) return;
    activeZone.setAttribute("aria-expanded", "false");
    panel.hidden = true;
    if (restoreFocus) activeZone.focus();
    activeZone = null;
  }

  function selectZone(zone, studies, fromKeyboard) {
    if (zone === activeZone) {
      closePanel(fromKeyboard);
      return;
    }
    closePanel();
    activeZone = zone;
    zone.setAttribute("aria-expanded", "true");
    title.textContent = zone.getAttribute("aria-label");
    list.replaceChildren(...studies.map(studyItem));
    panel.hidden = false;
    if (fromKeyboard) title.focus();
    else panel.scrollIntoView({ block: "nearest" });
  }

  for (const zone of zones) {
    const zoneId = zone.dataset.anatomyZone;
    const studyIds = studiesByZone[zoneId] ?? [];
    const studies = catalog.filter(study => studyIds.includes(study.id) || study.zone === zoneId);
    if (!studies.length) {
      zone.remove();
      continue;
    }
    zone.addEventListener("click", event => selectZone(zone, studies, event.detail === 0));
    zone.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      if (!event.repeat) selectZone(zone, studies, true);
    });
  }

  $("anatomy-close").addEventListener("click", () => closePanel(true));
  document.addEventListener("click", event => {
    if (!event.target.closest(".anatomy-zone, #anatomy-panel")) closePanel();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closePanel(panel.contains(document.activeElement));
  });
}
