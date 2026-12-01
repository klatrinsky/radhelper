(function () {
  "use strict";

  if (window.RH_LAB || location.protocol === "file:") return;

  const day = 24 * 60 * 60 * 1000;
  const duration = 14 * day;
  const labels = new Map([["new", "Новое"], ["updated", "Обновлено"]]);
  const marker = "[data-update-item], [data-update-target], [data-update-note]";
  const roots = ["catalog", "study", "list"].map(id => document.getElementById(id));
  const badges = new WeakMap();
  let config = new Map();
  let timer;
  let nextId = 0;

  // Дата публикации начинается в полночь по Москве.
  function publication(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const utc = Date.parse(value + "T00:00:00Z");
    if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== value) return null;
    return utc - 3 * 60 * 60 * 1000;
  }

  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  function readConfig(data) {
    const entries = new Map();
    if (!isObject(data)) return entries;
    for (const [key, record] of Object.entries(data)) {
      if (!/^(protocol|guide):[a-z0-9_-]+$/i.test(key) || !isObject(record)) continue;
      const start = publication(record.date);
      const item = labels.has(record.type) && start !== null ? { type: record.type, start, note: typeof record.note === "string" ? record.note.trim() : "" } : null;
      const elements = new Map();
      if (isObject(record.elements)) {
        for (const [id, date] of Object.entries(record.elements)) {
          const start = publication(date);
          if (/^(?:[a-z0-9_-]+|toggle:[\p{L}\d _-]+)$/iu.test(id) && start !== null) elements.set(id, { type: "new", start });
        }
      }
      if (item || elements.size) entries.set(key, { item, elements });
    }
    return entries;
  }

  const active = (entry, now) => entry && entry.start <= now && now < entry.start + duration;

  function findUpdate(host, now) {
    if (host.hasAttribute("data-update-target")) {
      const scope = host.closest("[data-update-scope]")?.dataset.updateScope;
      const entry = config.get(scope)?.elements.get(host.dataset.updateTarget);
      return active(entry, now) ? entry : null;
    }
    let latest = null;
    for (const key of host.dataset.updateItem.split(/\s+/)) {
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
    badge.textContent = labels.get(entry.type);
    if (previous) return;

    badge.id = "rh-update-badge-" + ++nextId;
    badge.setAttribute("aria-hidden", "true");
    const describedBy = host.getAttribute("aria-describedby");
    host.setAttribute("aria-describedby", describedBy ? describedBy + " " + badge.id : badge.id);
    if (host.hasAttribute("data-update-target")) host.classList.add("update-highlight");
    host.append(badge);
    badges.set(host, badge);
  }

  function scan(root, now) {
    if (root.matches(marker)) decorate(root, now);
    root.querySelectorAll(marker).forEach(host => decorate(host, now));
  }

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    roots.forEach(root => scan(root, now));
    let next = Infinity;
    for (const { item, elements } of config.values()) {
      for (const entry of [item, ...elements.values()]) {
        if (!entry) continue;
        if (entry.start > now) next = Math.min(next, entry.start);
        else if (active(entry, now)) next = Math.min(next, entry.start + duration);
      }
    }
    if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - now, 2147483647));
  }

  fetch("updates.json", { cache: "no-cache" }).then(response => {
    if (!response.ok) return null;
    return response.text().then(JSON.parse);
  }).then(data => {
    config = readConfig(data);
    if (!config.size) return;
    const observer = new MutationObserver(records => {
      const now = Date.now();
      for (const record of records) {
        if (record.type === "attributes") decorate(record.target, now);
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE && !node.classList.contains("update-badge")) scan(node, now);
        }
      }
    });
    roots.forEach(root => observer.observe(root, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ["data-update-item", "data-update-target"]
    }));
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    refresh();
  }).catch(() => {});
})();
