(function () {
  "use strict";

  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  function startOf(date) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const utc = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== date) return null;
    return utc - 3 * hour; // Полночь по Москве.
  }

  const isActive = (start, now, days = 14) => start !== null && start <= now && now < start + days * day;

  function watch(starts, render, days = 14) {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = Date.now();
      render(now);
      let next = Infinity;
      for (const start of starts) {
        if (start === null) continue;
        if (start > now) next = Math.min(next, start);
        else if (isActive(start, now, days)) next = Math.min(next, start + days * day);
      }
      if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - Date.now(), 2147483647));
    }

    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    refresh();
    return refresh;
  }

  window.RH_PUBLICATION = { startOf, isActive, watch };
})();
