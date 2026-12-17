import { catalog } from "./catalog.mjs";
import { $, node } from "./dom.mjs";

const studiesByZone = {
  head: ["ct-brain", "ct-sinus"],
  neck: ["ct-neck", "cta-bca"],
  chest: ["cta-pulmonary", "cta-aorta-thoracic"],
  abdomen: ["ct-enterography", "cta-aorta-abdominal"],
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

export function renderCatalog() {
  $("catalog").replaceChildren(...catalog.map(studyItem));

  const panel = $("anatomy-panel");
  const title = $("anatomy-title");
  const list = $("anatomy-studies");
  const studiesById = new Map(catalog.map(study => [study.id, study]));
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
    const studyIds = studiesByZone[zone.dataset.anatomyZone] ?? [];
    const studies = studyIds.map(id => studiesById.get(id)).filter(Boolean);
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
