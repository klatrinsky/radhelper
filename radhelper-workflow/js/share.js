(function () {
  const origin = "https://radhelper.ru/";
  const icons = {
    share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
    link: '<path d="m10 13 4-4m-6 5-2 2a3 3 0 0 0 4 4l4-4a3 3 0 0 0 0-4m2-2 2-2a3 3 0 0 0-4-4l-4 4a3 3 0 0 0 0 4"/>',
    telegram: '<path d="m3 11.4 18-7-3.5 15L12 15l-3 3 .8-5.4L17 8m-7.2 4.6L3 11.4"/>',
    apps: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>'
  };
  const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[name] + '</svg>';
  let active;
  let nextId = 0;

  function withAnchor(route, scope) {
    const url = new URL(route, origin);
    try {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target && scope.contains(target) && !target.closest("[hidden]")) url.hash = location.hash;
    } catch {
      // A malformed fragment cannot identify a navigation target.
    }
    return url.href;
  }

  async function copyLink(url) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(url);
        return true;
      } catch {
        // Clipboard permissions can also be unavailable in a secure context.
      }
    }
    const input = document.createElement("textarea");
    input.value = url;
    input.readOnly = true;
    input.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0";
    document.body.append(input);
    input.select();
    try { return document.execCommand("copy"); }
    catch { return false; }
    finally { input.remove(); }
  }

  document.addEventListener("click", event => {
    if (active && !active.root.contains(event.target)) active.close();
  });

  function mount(parent, route, scope = parent) {
    const root = document.createElement("div");
    const id = "rh-share-actions-" + ++nextId;
    root.className = "rh-share";
    root.innerHTML =
      '<button class="rh-share-toggle" type="button" aria-label="Поделиться" title="Поделиться" aria-expanded="false" aria-controls="' + id + '">' + icon("share") + '</button>' +
      '<div id="' + id + '" class="rh-share-panel" hidden>' +
      '<button type="button" data-share-copy>' + icon("link") + 'Скопировать ссылку</button>' +
      '<a data-share-telegram target="_blank" rel="noopener noreferrer">' + icon("telegram") + 'Отправить в Telegram</a>' +
      (typeof navigator.share === "function" ? '<button type="button" data-share-apps>' + icon("apps") + 'Другие приложения</button>' : '') +
      '</div><span class="rh-share-status" role="status"></span>';
    parent.append(root);
    const button = root.querySelector(".rh-share-toggle");
    const panel = document.getElementById(id);
    const telegram = root.querySelector("[data-share-telegram]");
    const status = root.querySelector("[role=status]");
    const url = () => withAnchor(route(), scope);
    let timer;

    function close(focus = false) {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
      if (active?.root === root) active = null;
      if (focus) button.focus({ preventScroll: true });
    }

    function updateTelegram() {
      telegram.href = "https://t.me/share/url?" + new URLSearchParams({ url: url() });
    }

    function notify(message) {
      clearTimeout(timer);
      status.textContent = message;
      timer = setTimeout(() => { status.textContent = ""; }, 1800);
    }

    button.onclick = () => {
      if (!panel.hidden) return close();
      active?.close();
      status.textContent = "";
      updateTelegram();
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      active = { root, close };
    };
    root.addEventListener("keydown", event => {
      if (event.key === "Escape" && !panel.hidden) {
        event.stopPropagation();
        close(true);
      }
    });
    root.addEventListener("focusout", event => {
      if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
    });
    root.querySelector("[data-share-copy]").onclick = async () => {
      const copied = await copyLink(url());
      close(true);
      notify(copied ? "Ссылка скопирована" : "Не удалось скопировать ссылку");
    };
    telegram.onclick = () => {
      updateTelegram();
      close(true);
    };
    const apps = root.querySelector("[data-share-apps]");
    if (apps) apps.onclick = async () => {
      const data = { url: url() };
      close(true);
      try { await navigator.share(data); }
      catch (error) {
        if (error.name !== "AbortError") notify("Не удалось открыть приложения");
      }
    };
    return root;
  }

  window.RH_SHARE = { mount };
  for (const host of document.querySelectorAll("[data-share-page]")) {
    mount(host, () => document.querySelector('link[rel="canonical"]')?.href || host.dataset.sharePage,
      host.closest("main") || document.body);
  }
})();
