(function () {
  const { startOf } = window.RH_PUBLICATION;
  const day = 86400000;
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
    const releases = [];
    let release, section, item;
    for (const raw of text.split(/\r?\n/)) {
      const row = raw.trim();
      const heading = row.match(/^# (.+) \{date=(\d{4}-\d{2}-\d{2}) week=(\d{4}-\d{2}-\d{2})(?: id=([a-z0-9-]+))?\}$/);
      if (row.startsWith("# ")) {
        release = section = item = null;
        if (!heading) continue;
        const [, title, date, week, id = date] = heading;
        const start = startOf(date);
        const monday = Date.parse(week + "T00:00:00Z");
        if (start === null || startOf(week) === null || new Date(monday).getUTCDay() !== 1) continue;
        release = { title, date, start, id: "release-" + id, monday, paragraphs: [], sections: [] };
        releases.push(release);
      } else if (!release) {
        continue;
      } else if (row.startsWith("## ")) {
        section = { title: row.slice(3).replace(/\s+\{date=[^{}]+\}$/, ""), items: [] };
        release.sections.push(section);
        item = null;
      } else if (/^[-*] /.test(row)) {
        if (!section) {
          section = { items: [] };
          release.sections.push(section);
        }
        item = { text: row.slice(2), notes: [] };
        section.items.push(item);
      } else if (row.startsWith("> ")) {
        if (item) item.notes.push({ text: row.slice(2) });
        else release.summary = row.slice(2);
      } else {
        const image = row.match(imagePattern);
        if (image) {
          const [, alt, src, dark] = image;
          if (item) item.notes.push({ image: { alt, src, dark } });
          else release.image ||= { alt, src, dark };
        } else if (row && !section) {
          release.paragraphs.push(row);
        }
      }
    }
    return releases.filter(release => release.paragraphs.length || release.sections.some(section => section.items.length))
      .sort((a, b) => b.start - a.start);
  }

  const thumbnail = config => config ? `<span data-news-image="${esc(config.src)}" data-alt="${esc(config.alt)}"${config.dark ? ` data-dark="${esc(config.dark)}"` : ""}></span>` : "";
  function heading(release) {
    return `<span class="news-title">${esc(release.title)}</span> <span class="news-badge" hidden>Новое</span>
      <span class="news-period">${dateFormat.formatRange(release.monday, release.monday + 6 * day)}</span>`;
  }
  function intro(release) {
    const [opening = release.summary || "", ...paragraphs] = release.paragraphs;
    return `<div class="news-intro"><p class="news-summary">${line(opening)}</p>${thumbnail(release.image)}</div>` +
      paragraphs.map(text => `<p class="news-paragraph">${line(text)}</p>`).join("");
  }
  function changes(release) {
    return release.sections.map(({ title, items }) =>
      (title ? `<p class="news-day">${esc(title)}</p>` : "") +
      "<ul>" + items.map(({ text, notes }) =>
        `<li>${line(text)}${notes.map(note => note.image ? thumbnail(note.image) :
          `<p class="news-past-summary">${line(note.text)}</p>`).join("")}</li>`
      ).join("") + "</ul>"
    ).join("");
  }
  function render(release, latest, archiveUrl) {
    if (latest) {
      return `<article class="news-release news-latest" id="${release.id}" data-news-start="${release.start}">
        <h3>${heading(release)}</h3>${intro(release)}
        ${release.paragraphs.length ? "" : changes(release)}</article>`;
    }
    return `<details class="news-release" id="${release.id}"><summary>${heading(release)}</summary>
      ${intro(release)}${changes(release)}
      <p class="news-meta"><time datetime="${release.date}">Опубликовано ${dateFormat.format(Date.parse(release.date))}</time>
      <a href="${archiveUrl}#${release.id}">Ссылка на выпуск</a></p></details>`;
  }

  function latestMarkup(release, archiveUrl) {
    return '<h2 id="newsTitle">Что нового</h2>' + render(release, true, archiveUrl) +
      `<a class="news-archive-link" href="${archiveUrl}">Предыдущие обновления</a>`;
  }

  if (typeof document === "undefined") {
    window.RH_NEWS_MARKUP = { parseNews, latestMarkup };
    return;
  }
  const box = document.getElementById("news");
  if (!box || location.protocol === "file:") return;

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

  const root = archive ? historyView.querySelector(".news-all") : box;
  function enhance(starts) {
    addThumbnails(root);
    const badges = [...root.querySelectorAll(".news-badge")];
    if (starts.length) watch(starts, now => badges.forEach((badge, index) => {
      badge.hidden = !isActive(starts[index], now, badgeDays);
    }), badgeDays);
  }

  const latest = box.querySelector("[data-news-start]");
  if (!archive && latest && box.dataset.audience === (lab ? "lab" : "rad")) {
    enhance([Number(latest.dataset.newsStart)]);
    return;
  }
  const source = lab ? "content/news_lab.md" : "content/news.md";
  fetch(source, { cache: "no-cache" }).then(response => {
    if (!response.ok) throw new Error("Не удалось загрузить выпуски");
    return response.text();
  }).then(text => {
    const releases = parseNews(text);
    const shown = archive ? releases : releases.slice(0, 1);
    root.innerHTML = archive ? shown.map(release => render(release, false, archiveUrl)).join("")
      : shown.length ? latestMarkup(shown[0], archiveUrl) : "";
    if (archive) {
      if (!shown.length) root.textContent = "Выпусков пока нет.";
      const openLinkedRelease = () => {
        const target = document.getElementById(location.hash.slice(1));
        if (!target?.matches(".news-all > .news-release")) return;
        target.open = true;
        target.scrollIntoView();
      };
      openLinkedRelease();
      window.addEventListener("hashchange", openLinkedRelease);
    } else if (shown.length) {
      root.hidden = false;
    }
    enhance(shown.map(release => release.start));
  }).catch(() => {
    if (archive) root.textContent = "Не удалось загрузить историю обновлений.";
  });
})();
