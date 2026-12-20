(function () {
  const dialog = document.getElementById("newsImage");
  const viewport = dialog.querySelector(".image-viewport");
  const full = viewport.querySelector("img");
  const heading = document.getElementById("newsImageTitle");
  const theme = window.matchMedia?.("(prefers-color-scheme: dark)");
  const attached = new Map();
  let active;

  function refresh() {
    const override = document.documentElement.dataset.theme;
    const dark = override === "dark" || (!override && theme?.matches);
    for (const [link, item] of attached) {
      if (!link.isConnected) {
        attached.delete(link);
        continue;
      }
      const source = dark && !item.darkFailed ? link.dataset.imageDark || item.light : item.light;
      if (item.image.getAttribute("src") !== source) item.image.src = source;
      link.setAttribute("href", source);
      if (active === link && dialog.open) full.src = source;
    }
  }

  function attach(link, { title, pan = false, removeOnError = false }) {
    if (attached.has(link)) return;
    const light = link.getAttribute("href");
    const image = link.querySelector("img");
    const item = { light, image, darkFailed: false };
    attached.set(link, item);
    link.setAttribute("aria-label", "Увеличить изображение. " + image.alt);
    image.addEventListener("error", () => {
      if (link.dataset.imageDark && image.getAttribute("src") === link.dataset.imageDark) {
        item.darkFailed = true;
        refresh();
      } else if (removeOnError) {
        attached.delete(link);
        link.remove();
      }
    });
    refresh();
    if (typeof dialog.showModal !== "function") return;
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      active = link;
      heading.textContent = title;
      dialog.classList.toggle("image-pan", pan);
      if (pan) viewport.tabIndex = 0;
      else viewport.removeAttribute("tabindex");
      full.alt = image.alt;
      full.src = link.href;
      dialog.showModal();
      viewport.scrollTo(0, 0);
    });
  }

  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { active = null; });
  theme?.addEventListener?.("change", refresh);
  new MutationObserver(refresh).observe(document.documentElement, {
    attributes: true, attributeFilter: ["data-theme"]
  });
  window.RH_IMAGE_VIEWER = { attach };
})();
