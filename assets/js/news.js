(function () {
  const { startOf } = window.RH_PUBLICATION;
  const badgeDays = 7;
  const dateFormat = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
  const imagePattern = /^!\[([^\]]+)\]\((assets\/img\/news\/[a-z0-9_-]+\.(?:webp|png|jpe?g))\)(?:\s+\{dark=(assets\/img\/news\/[a-z0-9_-]+\.(?:webp|png|jpe?g))\})?$/i;
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const line = s => s.replace(
    /\*\*([^*]+)\*\*|\[\[([^\]]+)\]\]|\[([^\]]+)\]\(((?:https?:\/\/|\?|\.\/|\/)[^)\s]*)\)|[^\[*]+|./g,
    (token, bold, search, label, href) => {
      if (bold) return `<strong>${esc(bold)}</strong>`;
      if (search) return `<a href="./?news-search=${encodeURIComponent(search)}">«${esc(search)}»</a>`;
      if (href) {
        const external = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "";
        const url = href.startsWith("?") ? "./" + href : href;
        return `<a href="${esc(url)}"${external}>${esc(label)}</a>`;
      }
      return esc(token);
    }
  );

  function parseNews(text) {
    const entries = [];
    let release, entry, item;
    function addEntry(date, title = "", id = "") {
      const start = startOf(date);
      if (start === null) return null;
      const entry = { date, start, title, id, paragraphs: [], items: [] };
      entries.push(entry);
      return entry;
    }

    for (const raw of text.split(/\r?\n/)) {
      const row = raw.trim();
      if (row.startsWith("# ")) {
        const dated = row.match(/^# (\d{4}-\d{2}-\d{2})$/);
        const legacy = row.match(/^# (.+) \{date=(\d{4}-\d{2}-\d{2})(?: week=\d{4}-\d{2}-\d{2})?(?: id=([a-z0-9-]+))?\}$/);
        release = entry = dated ? addEntry(dated[1], "", "news-" + dated[1])
          : legacy ? addEntry(legacy[2], legacy[1], "release-" + (legacy[3] || legacy[2])) : null;
        item = null;
      } else if (release && row.startsWith("## ")) {
        const date = row.match(/\{date=(\d{4}-\d{2}-\d{2})\}$/)?.[1];
        entry = date && date !== release.date ? addEntry(date) : release;
        item = null;
      } else if (!entry || !row) {
        continue;
      } else if (/^[-*] /.test(row)) {
        item = { text: row.slice(2), notes: [] };
        entry.items.push(item);
      } else if (row.startsWith("> ")) {
        if (item) item.notes.push({ text: row.slice(2) });
        else entry.summary = row.slice(2);
      } else {
        const image = row.match(imagePattern);
        if (image) {
          const [, alt, src, dark] = image;
          if (item) item.notes.push({ image: { alt, src, dark } });
          else entry.image ||= { alt, src, dark };
        } else if (!item) {
          entry.paragraphs.push(row);
        }
      }
    }
    const days = new Map();
    for (const entry of entries.sort((a, b) => b.start - a.start)) {
      if (!entry.paragraphs.length && !entry.items.length) continue;
      if (!days.has(entry.date)) days.set(entry.date, { date: entry.date, start: entry.start, entries: [] });
      days.get(entry.date).entries.push(entry);
    }
    return [...days.values()];
  }

  const thumbnail = config => config ? `<span data-news-image="${esc(config.src)}" data-alt="${esc(config.alt)}"${config.dark ? ` data-dark="${esc(config.dark)}"` : ""}></span>` : "";
  function intro(entry) {
    const [opening, ...paragraphs] = entry.summary ? [entry.summary, ...entry.paragraphs] : entry.paragraphs;
    const lead = opening || entry.image
      ? `<div class="news-intro">${opening ? `<p class="news-summary">${line(opening)}</p>` : ""}${thumbnail(entry.image)}</div>`
      : "";
    return lead +
      paragraphs.map(text => `<p class="news-paragraph">${line(text)}</p>`).join("");
  }

  function changes(items) {
    return items.length ? "<ul>" + items.map(({ text, notes }) =>
        `<li>${line(text)}${notes.map(note => note.image ? thumbnail(note.image) :
          `<p class="news-past-summary">${line(note.text)}</p>`).join("")}</li>`
      ).join("") + "</ul>" : "";
  }

  function renderEntry(entry, archiveUrl) {
    const content = intro(entry) + changes(entry.items);
    if (!entry.id) return content;
    const title = entry.title ? `<h3 class="news-title">${esc(entry.title)}</h3>` : "";
    return `<div class="news-entry" id="${entry.id}">${title}${content}
      <a class="news-permalink" href="${archiveUrl}#${entry.id}">Ссылка на запись</a></div>`;
  }

  function renderDay({ date, entries }, archiveUrl) {
    return `<section class="news-day"><h2><time datetime="${date}">${dateFormat.format(Date.parse(date))}</time>
      <span class="news-badge" hidden>Новое</span></h2>
      ${entries.map(entry => renderEntry(entry, archiveUrl)).join("")}</section>`;
  }

  if (location.protocol === "file:") return;

  const lab = window.RH_LAB;
  const homeUrl = lab ? "./?lab" : "./";
  const archiveUrl = lab ? "./?lab&updates" : "./?updates";
  const params = new URLSearchParams(location.search);
  const oldArchiveLink = location.hash === "#newsArchive";
  const archive = oldArchiveLink || params.has("updates");
  const historyView = document.getElementById("newsArchive");
  const { isActive, watch } = window.RH_PUBLICATION;
  function addThumbnails(root) {
    const zoom = document.getElementById("newsImage");
    const modal = typeof zoom?.showModal === "function";
    const full = modal ? zoom.querySelector("img") : null;
    const theme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const renderImages = [];
    let zoomed;

    root.querySelectorAll("[data-news-image]").forEach(slot => {
      const { alt, newsImage: src, dark } = slot.dataset;
      const link = document.createElement("a");
      const image = document.createElement("img");
      link.className = "news-thumbnail-link";
      link.setAttribute("aria-label", "Увеличить изображение. " + alt);
      image.className = "news-thumbnail";
      image.loading = "lazy";
      image.alt = alt;
      link.append(image);
      slot.replaceWith(link);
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

    if (renderImages.length) {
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

  if (archive) {
    const name = lab ? "LabHelper" : "RadHelper";
    document.body.classList.remove("home");
    document.body.classList.add("news-history");
    document.getElementById("q").removeAttribute("autofocus");
    document.title = "История обновлений " + name;
    historyView.querySelector("h1, h2").textContent = document.title;
    historyView.hidden = false;
    if (oldArchiveLink) history.replaceState(null, "", archiveUrl);
  } else if (!lab && params.has("news-search")) {
    document.addEventListener("DOMContentLoaded", () => {
      const q = document.getElementById("q");
      q.value = params.get("news-search");
      history.replaceState(null, "", homeUrl);
      q.dispatchEvent(new Event("input"));
    }, { once: true });
  }

  if (!archive) return;
  const root = historyView.querySelector(".news-all");
  function enhance(starts) {
    addThumbnails(root);
    const badges = [...root.querySelectorAll(".news-badge")];
    if (starts.length) watch(starts, now => badges.forEach((badge, index) => {
      badge.hidden = !isActive(starts[index], now, badgeDays);
    }), badgeDays);
  }

  const source = lab ? "content/news_lab.md" : "content/news.md";
  fetch(source, { cache: "no-cache" }).then(response => {
    if (!response.ok) throw new Error("Не удалось загрузить новости");
    return response.text();
  }).then(text => {
    const days = parseNews(text);
    root.innerHTML = days.length ? days.map(day => renderDay(day, archiveUrl)).join("") : "Обновлений пока нет.";
    const scrollToEntry = () => {
      const target = document.getElementById(location.hash.slice(1));
      if (target?.matches(".news-entry")) target.scrollIntoView();
    };
    enhance(days.map(day => day.start));
    scrollToEntry();
    window.addEventListener("hashchange", scrollToEntry);
  }).catch(() => {
    root.textContent = "Не удалось загрузить историю обновлений.";
  });
})();
