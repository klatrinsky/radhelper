(function () {
  const scriptUrl = document.currentScript?.src;
  if (!scriptUrl) return;
  const root = new URL("../../", scriptUrl);
  if (location.pathname !== root.pathname && location.pathname !== root.pathname + "index.html") return;
  const state = document.documentElement.dataset;
  if (/(^|[?&])lab(=|&|$)/i.test(location.search.slice(1))) {
    state.workspaceEntry = "lab-link";
    return;
  }
  if (location.hash || (location.search && location.search !== "?choose")) return;

  if (!location.search) {
    let saved;
    try { saved = localStorage.getItem("rh-workspace"); } catch {}
    if (saved === "rad") {
      history.replaceState(null, "", "?rad");
      return;
    }
    if (saved === "lab") {
      state.workspaceEntry = "redirect";
      location.replace(new URL("lab/", root));
      return;
    }
    history.replaceState(null, "", "?choose");
  }
  state.workspaceEntry = "choose";
})();
