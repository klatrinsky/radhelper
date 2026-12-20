(function () {
  const marker = '<nav class="lab-tool-nav" aria-label="Инструменты LabHelper"></nav>';
  const items = [
    ["workflow", "Карты КТ", "radhelper-workflow/"],
    ["contrast-volume", "Объём контраста", "?lab#contrast-volume"],
    ["egfr", "Расчёт СКФ", "?lab#egfr"],
    ["dose-dlp", "Доза КТ", "?lab#dose-dlp"]
  ];

  function renderLinks(href, active, showUpdates = true) {
    return items.map(([id, label, fallback]) => {
      const updates = id === "workflow" && showUpdates
        ? ' class="lab-workflow-entry" data-update-item="tool:radhelper-workflow"' : "";
      const current = active === id ? ' aria-current="page"' : "";
      return `<a href="${href(id, fallback)}" data-lab-tool="${id}"${updates}${current}>${label}</a>`;
    }).join("");
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { marker, renderLinks };
    return;
  }

  const nav = document.querySelector(".lab-tool-nav");
  if (nav && !nav.children.length) {
    const script = document.currentScript;
    const root = new URL("../../", script.src);
    const workflow = script.hasAttribute("data-workflow");
    const active = workflow ? "workflow" :
      nav.dataset.activeTool ?? location.hash.slice(1);
    nav.innerHTML = renderLinks((_, path) => new URL(path, root).href, active, !workflow);
  }
})();
