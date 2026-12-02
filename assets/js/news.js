/* «Что нового»: content/news.md у врача, content/news_lab.md у лаборанта. «# … {date=ГГГГ-ММ-ДД}» — дата, «- …» — новость.
   «  > **Заголовок** Описание [ссылка](?protocol=…)» — анонс под полной записью; описание до 160 знаков.
   «  ![Подпись](assets/img/news/файл.webp)» добавляет миниатюру к анонсу.
   После изображения можно указать {dark=assets/img/news/файл-dark.webp}.
   [[слово]] подставляет запрос в поиск врача; [текст](?lab#раздел) открывает раздел у лаборанта.
   Записи идут от новых к старым. В новых датах указываем год. */
(function () {
  const box = document.getElementById("news");
  const q = document.getElementById("q");
  const dlg = document.getElementById("newsArchive");
  const all = document.getElementById("newsArchiveBody");
  if (!box || location.protocol === "file:") return;
  const { startOf, isActive, watch } = window.RH_PUBLICATION;
  const lab = window.RH_LAB;
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const line = s => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[([^\]]+)\]\]/g, '<span class="try" role="button" tabindex="0" data-q="$1">«$1»</span>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\[([^\]]+)\]\(((?:\?|\.\/|\/)[^)\s]*)\)/g, '<a href="$2">$1</a>');   // ссылка внутри сайта, например ?lab
  const list = (items, render = line) => "<ul>" + items.map(i => "<li>" + render(i) + "</li>").join("") + "</ul>";
  function parseNews(text) {
    const blocks = [];
    let item, preview;
    for (const raw of text.split(/\r?\n/)) {
      const row = raw.trim();
      if (row.startsWith("# ")) {
        const [title, date] = row.slice(2).split(/\s+\{date=([^{}]*)\}$/);
        blocks.push({ title, start: startOf(date), items: [] });
        item = preview = null;
      } else if (/^[-*] /.test(row)) {
        if (!blocks.length) blocks.push({ title: "", start: null, items: [] });
        item = { text: row.slice(2), previews: [] };
        blocks.at(-1).items.push(item);
        preview = null;
      } else if (item) {
        const teaser = row.match(/^> \*\*([^*]+)\*\* (.+)$/);
        const image = row.match(/^!\[([^\]]+)\]\((assets\/img\/news\/[a-z0-9_-]+\.(?:webp|png|jpe?g))\)(?:\s+\{dark=(assets\/img\/news\/[a-z0-9_-]+\.(?:webp|png|jpe?g))\})?$/i);
        if (teaser) {
          preview = { title: teaser[1], text: teaser[2], start: blocks.at(-1).start };
          item.previews.push(preview);
        } else if (image) {
          const owner = preview || item;
          owner.image ||= { alt: image[1], src: image[2], dark: image[3] };
        }
      }
    }
    return blocks.filter(block => block.items.length);
  }

  function legacyTeaser(item) {
    const titled = item.text.match(/^\*\*([^*]+)\*\*[.!?]?\s+(.+)$/);
    return titled ? { title: titled[1], text: titled[2], image: item.image } : item;
  }

  function limitSummary(summary) {
    const walker = document.createTreeWalker(summary, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement.closest("a, .try") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const text = [];
    while (walker.nextNode()) text.push(walker.currentNode);
    const characters = text.map(node => Array.from(node.data));
    if (characters.reduce((sum, chars) => sum + chars.length, 0) <= 160) return;
    let remaining = 159;
    characters.forEach((chars, index) => {
      if (chars.length > remaining && remaining >= 0) {
        text[index].data = chars.slice(0, remaining).join("").trimEnd() + "…";
        remaining = -1;
      } else {
        text[index].data = remaining < 0 ? "" : text[index].data;
        remaining -= chars.length;
      }
    });
  }

  function addThumbnails(recent, items) {
    const zoom = document.getElementById("newsImage");
    const modal = typeof zoom?.showModal === "function";
    const full = modal ? zoom.querySelector("img") : null;
    const theme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const renderImages = [];
    let zoomed;

    recent.forEach(({ image: config }, index) => {
      if (!config) return;
      const { alt, src, dark } = config;
      const link = document.createElement("a");
      const image = document.createElement("img");
      link.className = "news-thumbnail-link";
      link.setAttribute("aria-label", "Увеличить изображение. " + alt);
      image.className = "news-thumbnail";
      image.alt = alt;
      link.append(image);
      items[index].append(link);
      let darkFailed = false;

      function render() {
        const override = document.documentElement.dataset.theme;
        const isDark = override === "dark" || (override !== "light" && theme?.matches);
        const source = dark && !darkFailed && isDark ? dark : src;
        if (image.getAttribute("src") !== source) image.src = source;
        link.href = source;
        if (full && zoom.open && zoomed === link) full.src = source;
      }

      image.addEventListener("error", () => {
        if (dark && image.getAttribute("src") === dark && dark !== src) {
          darkFailed = true;
          render();
        } else {
          link.remove();
        }
      });
      renderImages.push(render);
      render();
      if (!modal) return;
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        zoomed = link;
        full.alt = alt;
        full.src = link.href;
        zoom.showModal();
      });
    });

    if (recent.some(item => item.image?.dark)) {
      const render = () => renderImages.forEach(update => update());
      theme?.addEventListener("change", render);
      new MutationObserver(render).observe(document.documentElement, {
        attributes: true, attributeFilter: ["data-theme"]
      });
    }
    if (!modal || !renderImages.length) return;
    zoom.querySelector("button").addEventListener("click", () => zoom.close());
    zoom.addEventListener("click", event => { if (event.target === zoom) zoom.close(); });
  }

  // [[слово]] — подставить в поиск (из архива — сначала закрыть окно)
  function tryHandlers(root, before) {
    const go = el => { if (before) before(); q.value = el.dataset.q; q.dispatchEvent(new Event("input")); q.focus(); };
    root.addEventListener("click", e => { const el = e.target.closest(".try"); if (el) go(el); });
    root.addEventListener("keydown", e => { const el = e.target.closest(".try"); if (el && e.key === "Enter") go(el); });
  }
  const close = () => {
    if (!dlg.open) return;
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  };

  fetch(lab ? "content/news_lab.md" : "content/news.md", { cache: "no-cache" }).then(r => r.ok ? r.text() : "").then(t => {
    const blocks = parseNews(t);
    const entries = blocks.flatMap(block => block.items);
    const teasers = entries.flatMap(item => item.previews);
    const recent = (teasers.length ? teasers : entries.map(legacyTeaser)).slice(0, 5);
    if (!recent.length) return;

    box.innerHTML = "<h2>Что нового</h2>" + list(recent, ({ title, text, start }) =>
      '<div class="news-copy">' +
      (start != null ? '<span class="news-badge" hidden>Новое</span> ' : "") +
      (title ? `<strong class="news-title">${esc(title)}</strong>` : "") +
      `<div class="news-summary">${line(text)}</div></div>`);
    box.querySelectorAll(".news-summary").forEach(limitSummary);
    const items = box.querySelectorAll("li");
    const starts = recent.map(item => item.start ?? null);
    if (starts.some(start => start !== null)) {
      watch(starts, now => items.forEach((item, index) => {
        const badge = item.querySelector(".news-badge");
        if (badge) badge.hidden = !isActive(starts[index], now);
      }));
    }
    addThumbnails(recent, items);
    box.hidden = false;
    tryHandlers(box);

    const heading = box.querySelector("h2");
    if (!dlg) return;
    all.innerHTML = blocks.map(b => (b.title ? "<h2>" + line(b.title) + "</h2>" : "") + list(b.items, item => line(item.text))).join("");
    tryHandlers(all, close);
    all.addEventListener("click", e => {
      if (e.target.closest('a[href^="?lab#"]')) close();
    });
    const link = document.createElement("a");
    link.href = "#newsArchive";
    link.textContent = heading.textContent;
    link.setAttribute("aria-haspopup", "dialog");
    heading.replaceChildren(link);
    const openArchive = () => {
      if (dlg.open) return;
      if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
      dlg.scrollTop = 0;
    };
    link.addEventListener("click", event => { event.preventDefault(); openArchive(); });
    if (location.hash === link.hash) openArchive();
    dlg.querySelector(".news-arch-x").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });   // клик мимо окна
  }).catch(() => {});
})();
