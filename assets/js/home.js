(function () {
  const button = document.getElementById("homeTheme");
  const root = document.documentElement;
  const system = window.matchMedia?.("(prefers-color-scheme: dark)");
  const key = "rh-theme";

  try {
    const saved = localStorage.getItem(key);
    if (saved === "dark" || saved === "light") root.dataset.theme = saved;
  } catch {
    // При недоступном хранилище тема действует до перезагрузки.
  }

  const isDark = () => root.dataset.theme === "dark" || (!root.dataset.theme && system?.matches);
  function updateThemeButton() {
    const dark = isDark();
    button.textContent = dark ? "☀" : "☾";
    button.title = dark ? "Включить светлую тему" : "Включить тёмную тему";
    button.setAttribute("aria-label", button.title);
  }
  updateThemeButton();
  button.hidden = false;
  system?.addEventListener("change", updateThemeButton);
  button.addEventListener("click", () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    try { localStorage.setItem(key, root.dataset.theme); } catch {}
    updateThemeButton();
  });

  const q = document.getElementById("q");
  const body = document.body;
  q.addEventListener("input", () => {
    const searching = Boolean(q.value.trim());
    body.classList.toggle("home-searching", searching);
    if (searching) body.classList.remove("home");
  });
  q.form.addEventListener("submit", event => {
    event.preventDefault();
    const main = document.querySelector("main");
    const result = [...main.querySelectorAll("#study h2, #list > details > summary")].find(el => el.checkVisibility());
    if (!result) return q.focus();
    if (!result.matches("summary")) result.tabIndex = -1;
    result.focus();
  });
})();
