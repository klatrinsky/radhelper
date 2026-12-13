(function () {
  try {
    const saved = localStorage.getItem("rh-theme");
    if (saved === "dark" || saved === "light") document.documentElement.dataset.theme = saved;
  } catch {
    // При недоступном хранилище действует системная тема.
  }
})();
