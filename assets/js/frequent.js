(function () {
  "use strict";

  const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
  const validId = id => typeof id === "string" && /^[a-z0-9_-]+$/i.test(id);

  function createHistory(lab, getStorage = () => window.localStorage, now = Date.now) {
    const key = "rh-frequent:" + (lab ? "lab" : "rad");

    function update(id) {
      try {
        const storage = getStorage();
        const raw = storage.getItem(key);
        let saved;
        try { saved = JSON.parse(raw); } catch { saved = null; }
        const time = now();
        const events = Array.isArray(saved) ? saved.filter(event => Array.isArray(event) &&
          event.length === 2 && validId(event[0]) && Number.isSafeInteger(event[1]) &&
          event[1] > time - MAX_AGE && event[1] <= time) : [];
        if (validId(id)) events.push([id, time]);
        if (events.length) {
          const value = JSON.stringify(events);
          if (value !== raw) storage.setItem(key, value);
        } else if (raw !== null) {
          storage.removeItem(key);
        }
        return events;
      } catch {
        return [];
      }
    }

    function clear() {
      try {
        getStorage().removeItem(key);
      } catch {
        // Хранилище может быть отключено настройками браузера.
      }
    }

    return { key, update, clear };
  }

  function rank(events, entries) {
    const stats = new Map();
    for (const [id, time] of events) {
      if (!entries.has(id)) continue;
      const item = stats.get(id) || { id, count: 0, latest: 0 };
      item.count++;
      item.latest = Math.max(item.latest, time);
      stats.set(id, item);
    }
    return [...stats.values()].filter(item => item.count >= 3)
      .sort((a, b) => b.count - a.count || b.latest - a.latest || a.id.localeCompare(b.id))
      .slice(0, 5).map(item => entries.get(item.id));
  }

  function mount(lab) {
    const section = document.getElementById("frequentlyUsed");
    const links = section.querySelector(".frequent-links");
    const history = createHistory(lab);
    let active = null;
    let entries = new Map();
    let timer;

    function render(events) {
      clearTimeout(timer);
      let expiry = Infinity;
      for (const [, time] of events) expiry = Math.min(expiry, time + MAX_AGE);
      if (Number.isFinite(expiry)) {
        timer = setTimeout(refresh, Math.min(2147483647, Math.max(0, expiry - Date.now())));
      }
      const items = rank(events, entries);
      links.replaceChildren(...items.map(({ title, href }) => {
        const link = document.createElement("a");
        link.textContent = title;
        link.href = href;
        return link;
      }));
      section.hidden = !items.length;
    }

    function refresh() { render(history.update()); }

    section.querySelector("button").addEventListener("click", () => {
      if (!window.confirm("Очистить историю открытий на этом устройстве?")) return;
      history.clear();
      refresh();
      if (section.hidden) {
        document.querySelector(lab ? "#labLinks summary" : "#catalog .search-group > summary")?.focus();
      }
    });
    window.addEventListener("storage", event => {
      if (event.key === history.key || event.key === null) refresh();
    });
    window.addEventListener("pageshow", refresh);
    refresh();

    const navigationType = performance.getEntriesByType?.("navigation")[0]?.type;
    return {
      countInitialOpening: navigationType !== "reload" && navigationType !== "back_forward",
      setEntries(items) {
        entries = new Map(items.map(item => [item.id, item]));
        refresh();
      },
      activate(id, count = true) {
        if (id === active) return;
        active = id;
        if (id && count) render(history.update(id));
      }
    };
  }

  const api = { createHistory, rank, mount, identifier: (id, fallback) => validId(id) ? id : fallback };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.RH_FREQUENT = api;
})();
