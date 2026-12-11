(function () {
  "use strict";

  if (location.protocol === "file:") return;

  const { startOf, isActive, watch } = window.RH_PUBLICATION;
  const configUrl = document.currentScript.dataset.config || "updates.json";
  const labels = new Map([["new", "Новое"], ["updated", "Обновлено"]]);
  const badgeDays = 7;
  const marker = "[data-update-item], [data-update-target], [data-update-note]";
  const roots = document.querySelectorAll("#catalog, #study, #list, #labLinks, #sosLinks, [data-update-item]");
  if (!roots.length) return;
  const badges = new WeakMap();
  const templateHighlights = new WeakMap();
  let config = new Map();
  let nextId = 0;

  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  function readConfig(data) {
    const entries = new Map();
    if (!isObject(data)) return entries;
    for (const [key, record] of Object.entries(data)) {
      if (!/^(protocol|guide|tool):[a-z0-9_-]+$/i.test(key) || !isObject(record)) continue;
      const start = startOf(record.date);
      const item = labels.has(record.type) && start !== null ? { type: record.type, start, note: typeof record.note === "string" ? record.note.trim() : "" } : null;
      const elements = new Map();
      if (isObject(record.elements)) {
        const type = record.elementType === "updated" ? "updated" : "new";
        for (const [id, date] of Object.entries(record.elements)) {
          const start = startOf(date);
          if (/^(?:[a-z0-9_-]+|toggle:[\p{L}\d _–-]+|details:[\p{L}\d ()·–-]+)$/iu.test(id) && start !== null) elements.set(id, { type, start });
        }
      }
      if (item || elements.size) entries.set(key, { item, elements });
    }
    return entries;
  }

  const active = (entry, now) => entry && isActive(entry.start, now, badgeDays);

  function findUpdate(host, now) {
    if (host.hasAttribute("data-update-target")) {
      const scope = host.closest("[data-update-scope]")?.dataset.updateScope;
      const entry = config.get(scope)?.elements.get(host.dataset.updateTarget);
      return active(entry, now) ? entry : null;
    }
    let latest = null;
    for (const key of (host.dataset.updateItem || "").split(/\s+/)) {
      const entry = config.get(key)?.item;
      if (!active(entry, now)) continue;
      if (!latest || entry.start > latest.start || (entry.start === latest.start && entry.type === "new")) latest = entry;
    }
    return latest;
  }

  function decorate(host, now) {
    if (host.hasAttribute("data-update-note")) {
      const item = config.get(host.closest("[data-update-scope]")?.dataset.updateScope)?.item;
      const note = active(item, now) ? item.note : "";
      if (host.textContent !== note) host.textContent = note;
      host.hidden = !note;
      return;
    }
    const entry = findUpdate(host, now);
    const previous = badges.get(host);
    if (!entry && !previous) return;
    if (!entry) {
      const remaining = (host.getAttribute("aria-describedby") || "").split(/\s+/)
        .filter(id => id && id !== previous.id);
      if (remaining.length) host.setAttribute("aria-describedby", remaining.join(" "));
      else host.removeAttribute("aria-describedby");
      host.classList.remove("update-highlight");
      previous.remove();
      badges.delete(host);
      return;
    }
    const badge = previous || document.createElement("span");
    badge.className = "update-badge update-badge--" + entry.type;
    const label = labels.get(entry.type);
    if (badge.textContent !== label) badge.textContent = label;
    if (previous) return;

    badge.id = "rh-update-badge-" + ++nextId;
    badge.setAttribute("aria-hidden", "true");
    const describedBy = host.getAttribute("aria-describedby");
    host.setAttribute("aria-describedby", describedBy ? describedBy + " " + badge.id : badge.id);
    if (host.hasAttribute("data-update-target")) {
      const template = host.closest("#study .tpl");
      if (template && !templateHighlights.has(template)) {
        templateHighlights.set(template, true);
        setTimeout(() => {
          templateHighlights.set(template, false);
          template.querySelectorAll(".update-highlight").forEach(element => element.classList.remove("update-highlight"));
        }, 5000);
      }
      if (!template || templateHighlights.get(template)) host.classList.add("update-highlight");
    }
    host.append(badge);
    badges.set(host, badge);
  }

  function scan(root, now) {
    if (root.matches(marker)) decorate(root, now);
    root.querySelectorAll(marker).forEach(host => decorate(host, now));
  }

  const observer = new MutationObserver(records => {
    const now = Date.now();
    for (const record of records) {
      if (record.type === "attributes") decorate(record.target, now);
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE && !node.classList.contains("update-badge")) scan(node, now);
      }
    }
  });
  const starts = new Set();
  let refresh;
  function applyConfig(data) {
    config = readConfig(data);
    starts.clear();
    for (const { item, elements } of config.values()) {
      if (item) starts.add(item.start);
      for (const entry of elements.values()) starts.add(entry.start);
    }
    if (refresh) {
      refresh();
      return;
    }
    if (!config.size) return;
    roots.forEach(root => observer.observe(root, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ["data-update-item", "data-update-target"]
    }));
    refresh = watch(starts, now => roots.forEach(root => scan(root, now)), badgeDays);
  }

  const initial = document.getElementById("initial-updates");
  if (initial) applyConfig(JSON.parse(initial.textContent));

  fetch(configUrl, { cache: "no-cache" }).then(response => {
    if (response.ok) return response.json().then(applyConfig);
  }).catch(() => {});
})();
