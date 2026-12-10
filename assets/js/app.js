(function () {
  const navigation = window.RH_NAVIGATION;
  navigation.configureEntry();

  function start() {
    const listEl = document.getElementById("list");
    const noteEl = document.getElementById("note");
    const q = document.getElementById("q");
    const none = document.getElementById("none");

    if (location.protocol === "file:") {
      listEl.innerHTML = '<p class="err">Страница открыта как файл с диска, а браузер не даёт ей читать соседние файлы. ' +
        'Смотрите опубликованный сайт или откройте репозиторий через github.dev.</p>';
      return;
    }

    const { esc, inline, parse: parseMarkdown, loadHintImages } = window.RH_MARKDOWN;
    const { GUIDE_DIR: DIR, TEMPLATE_DIR: TDIR, FINDINGS_DIR: FDIR, loadGuides, loadProtocol, loadVariants, createHintReader } = window.RH_LOADER;
    const { bindGuideSearch, groupStudies, queryWords, rankStudies, bestVariant, groupResults } = window.RH_SEARCH;
    const { copy, bindForm, bindTemplate } = window.RH_CLIPBOARD;
    const { RH_TEMPLATE: buildTemplate } = window;
    const { mount, identifier } = window.RH_FREQUENT;
    const frequent = mount(window.RH_LAB);

    document.addEventListener("toggle", event => {
      if (event.target instanceof HTMLDetailsElement && event.target.open) loadHintImages(event.target);
    }, true);

    q.addEventListener("input", () => {
      if (!document.body.classList.contains("protocol-view")) return;
      document.body.classList.remove("protocol-view");
      const url = new URL(location.href);
      url.searchParams.delete("protocol");
      history.replaceState(null, "", url);
    });

    /* ---------- Загрузка ---------- */
    const sections = {};
    const guidesReady = loadGuides().then(items => {
      listEl.innerHTML = "";
      const references = [];
      items.forEach(({ f, t }) => {
        if (t !== null) sections[f.replace(/\.md$/i, "")] = t;
        if (t === null) {
          listEl.insertAdjacentHTML("beforeend", '<p class="err">Не найден файл ' + esc(DIR + f) + ' — проверьте имя в order.txt</p>');
          return;
        }
        const d = parseMarkdown(t);
        // «Для:» врач (по умолчанию) / лаборант / оба — на чужом входе раздел не показываем
        if (d.who !== "оба" && d.who !== (window.RH_LAB ? "лаборант" : "врач")) return;
        if (f === "about.md") {
          noteEl.innerHTML = '<div class="note">' + d.html + "</div>";
          loadHintImages(noteEl);
          return;
        }
        const sec = document.createElement("details");
        sec.className = d.sos ? "sec sos" : "sec";
        if (!d.btn) sec.dataset.nobtn = "1";
        sec.id = f.replace(/\.md$/i, "");
        if (window.RH_LAB) sec.dataset.historyId = identifier(d.historyId, sec.id);
        sec.dataset.words = d.words;
        sec.innerHTML = "<summary><span class=\"t\">" + inline(d.title || f) + "</span>" +
          (d.sub ? '<span class="s">' + inline(d.sub) + "</span>" : "") + "</summary>" +
          '<div class="body">' + d.html +
          (d.sos ? '<button type="button" class="print-btn">🖨 Распечатать на стену</button>' : "") + "</div>";
        listEl.appendChild(sec);
        if (!window.RH_LAB) {
          references.push({
            title: sec.querySelector(".t").textContent,
            href: location.pathname + "#" + sec.id,
            updateKeys: "guide:" + sec.id,
            catalogGroup: d.catalogGroup,
            category: d.classification || sec.querySelector(".widget") ? "calculations" : "references"
          });
        }
      });
      listEl.querySelectorAll(".widget").forEach(el => {
        const fn = (window.RH_WIDGETS || {})[el.dataset.widget];
        if (fn) fn(el); else el.innerHTML = '<p class="err">Нет виджета «' + esc(el.dataset.widget) + '» в assets/js/widgets.js</p>';
      });
      return references;
    }).catch(() => {
      listEl.innerHTML = '<p class="err">Не удалось прочитать content/guides/order.txt.</p>';
      return [];
    }).then(references => {
      setup();
      return references;
    });

    /* ---------- Поиск, «раскрыть всё», ссылки на раздел ---------- */
    function setup() {
      const secs = Array.from(listEl.querySelectorAll(":scope > details.sec"));
      // Применяем текущий запрос к загруженным справочникам, не перестраивая открытую форму.
      if (searchTemplates) q.removeEventListener("input", searchTemplates);
      bindGuideSearch(secs, q, none);
      secs.forEach(sec => { sec.querySelector(".t").dataset.updateItem = "guide:" + sec.id; });
      if (q.value) q.dispatchEvent(new Event("input"));
      if (searchTemplates) q.addEventListener("input", searchTemplates);
      if (!studyEl.hidden) none.hidden = true;

      navigation.bindLabSections(secs, q, none, frequent);

      // «Распечатать на стену»: печатается только этот раздел, раскрытым и крупно
      document.querySelectorAll("details.sec.sos .print-btn").forEach(b => b.addEventListener("click", () => {
        const sec = b.closest("details.sec");
        sec.open = true;
        sec.classList.add("print-me");
        document.body.classList.add("print-sos");
        window.print();
      }));
      window.addEventListener("afterprint", () => {
        document.body.classList.remove("print-sos");
        document.querySelectorAll(".print-me").forEach(s => s.classList.remove("print-me"));
      });

      navigation.bindSectionLinks(secs, q);
    }

    /* ---------- Шаблоны заключений ---------- */
    const studyEl = document.getElementById("study");

    const protocolId = v => v.f.replace(/\.md$/i, "");
    const historyId = v => identifier(v.historyId, protocolId(v));
    const updateKey = v => "protocol:" + protocolId(v);
    const studyUpdateKeys = study => study.variants.map(updateKey).join(" ");
    function protocolUrl(v) {
      if (v.kind === "page") return new URL(v.page, location.href);
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set("protocol", protocolId(v));
      return url;
    }

    function templates() {
      let studies = [];
      let catalogStarted = false;
      let searchRequested = false;
      const hint = createHintReader(sections);
      const catalog = document.getElementById("catalog");
      const catalogHome = catalog.parentNode;
      const afterCatalog = catalog.nextElementSibling;
      let homeCatalogOpen = false;

      function restoreCatalog() {
        if (!studyEl.contains(catalog)) return;
        catalogHome.insertBefore(catalog, afterCatalog);
        catalog.open = homeCatalogOpen;
      }

      // Keep the live form and its calculation state together for each variant.
      const forms = new Map();
      let current = null;
      function searchChoices(found, active) {
        const pick = (study, index) => '<button type="button" class="pick" data-i="' + index +
          '" aria-pressed="' + (study === active) + '" data-update-item="' + esc(studyUpdateKeys(study)) + '">' +
          esc(study.title) + '</button>';
        if (found.length <= 3) {
          return found.length > 1 ? '<div class="picks">' + found.map(pick).join("") + "</div>" : "";
        }
        const groups = groupResults(found);
        return '<div class="search-groups"><div class="search-groups-head">Найдено: ' +
          found.length + ' · наиболее подходящий протокол открыт ниже.</div>' +
          [...groups].map(([category, items]) =>
            '<details class="search-group"><summary><span>' + esc(category) +
            '</span><span>' + items.length + '</span></summary><div class="search-group-list">' +
            items.map(({ x, i }) => pick(x, i)).join("") + '</div></details>'
          ).join("") + "</div>";
      }
      function show(found, words, keep, countOpening) {
        if (!found.length) {
          restoreCatalog();
          studyEl.hidden = true;
          studyEl.innerHTML = "";
          current = null;
          frequent.activate(null);
          return;
        }
        if (!keep || !found.includes(current)) current = found[0];
        const s = current;
        render(found, s, bestVariant(s, words), countOpening);
      }
      function renderTabs(found, s, vi) {
        const tabs = studyEl.querySelector(".tabs");
        tabs.hidden = s.variants.length < 2;
        if (tabs.hidden) return;
        tabs.innerHTML = s.variants.map(v =>
          '<button type="button" class="tab" role="tab" data-update-item="' + esc(updateKey(v)) + '">' +
          esc(v.variant) + "</button>"
        ).join("");
        const panelGroup = studyEl.querySelector(".study-panels");
        const activePanel = panelGroup.firstElementChild;
        [...panelGroup.children].slice(1).forEach(panel => panel.remove());
        const panels = s.variants.map((_, i) => {
          if (i === vi) return activePanel;
          const panel = document.createElement("div");
          panelGroup.append(panel);
          return panel;
        });
        window.RH_TABS(tabs, panels, "study-variant", vi, i => {
          render(found, s, i);
          return studyEl.querySelector('.tabs [aria-selected="true"]');
        });
      }
      function bindResetConfirmation(button, hasChanges, resetForm) {
        const dialog = document.createElement("dialog");
        dialog.className = "reset-confirm";
        dialog.setAttribute("aria-labelledby", "reset-confirm-title");
        dialog.setAttribute("aria-describedby", "reset-confirm-description");
        dialog.innerHTML = '<h3 id="reset-confirm-title">Сбросить заполненную форму?</h3>' +
          '<p id="reset-confirm-description">Введённые данные в этом варианте будут удалены.</p>' +
          '<form method="dialog"><button class="pick" type="submit" autofocus>Отмена</button>' +
          '<button class="pick" type="button">Сбросить форму</button></form>';
        studyEl.append(dialog);
        dialog.querySelector('button[type="button"]').onclick = () => {
          dialog.close();
          resetForm();
        };
        button.onclick = () => {
          if (!hasChanges()) {
            resetForm();
            return;
          }
          button.focus({ preventScroll: true });
          dialog.showModal();
        };
      }
      function render(found, s, vi, countOpening = true) {
        restoreCatalog();
        current = s;
        const v = s.variants[vi];
        studyEl.hidden = false;
        if (document.body.classList.contains("protocol-view") && v.kind === "template") {
          const url = new URL(location.href);
          url.searchParams.set("protocol", protocolId(v));
          history.replaceState(null, "", url);
        }
        const source = (v.kind === "tool" ? FDIR : TDIR) + v.f;
        studyEl.dataset.src = source;
        studyEl.dataset.updateScope = updateKey(v);
        const headingUpdate = found.length === 1 && !inProtocolView() ? studyUpdateKeys(s) : updateKey(v);
        studyEl.innerHTML =
          searchChoices(found, s) +
          '<div><h2 data-update-item="' + esc(headingUpdate) + '">' + esc(s.title) + "</h2>" +
          '<div class="study-meta">' +
            (v.kind === "tool" ? "" : '<button type="button" class="share-protocol">Скопировать ссылку</button>') +
          "</div></div>" +
          '<div class="tabs" role="tablist" aria-label="Варианты исследования" hidden></div>' +
          '<div class="study-panels"><div class="study-panel">' +
          (v.kind === "tool"
            ? '<div class="sheet finding"><div class="sheet-bar"><span>Повод задуматься · в заключение не копируется</span>' +
              '<span class="btns"><button type="button" class="reset">Сбросить</button></span></div><div class="fx"></div></div>'
            : v.kind === "page"
            ? '<div class="sheet"><div class="sheet-bar"><span>Интерактивный конструктор · отдельная страница Radhelper</span></div>' +
              '<p class="update-note" hidden data-update-note></p><div class="app-entry"><p>' + inline(v.text) + '</p><a href="' +
              esc(v.page) + '">' + esc(v.pageButtonLabel || "Открыть инструмент →") + '</a></div></div>'
            : (v.alert ? '<div class="alert">' + esc(v.alert) + '</div>' : "") +
              '<div class="sheet"><div class="sheet-bar actions">' +
              '<span class="btns"><button type="button" class="reset">Сбросить</button>' +
              '<button type="button" class="copy">Скопировать протокол</button></span></div><p class="update-note" hidden data-update-note></p><div class="tpl"></div></div>') +
          (v.hints.length ? '<details class="study-hints"><summary>Подсказки</summary><div class="hints"></div></details>' : "") +
          '</div></div>';
        homeCatalogOpen = catalog.open;
        catalog.open = false;
        studyEl.querySelector(".study-meta").prepend(catalog);
        const share = studyEl.querySelector(".share-protocol");
        if (share) share.onclick = () => copy(protocolUrl(v).href);
        if (v.kind === "tool") window.RH_FINDINGS.render(v.tool, studyEl.querySelector(".fx"));
        let tpl = null;
        const slot = studyEl.querySelector(".tpl");
        if (slot) {
          let form = forms.get(source);
          if (form) slot.replaceWith(form.root);
          else {
            form = { root: slot, api: buildTemplate(v.text, slot) };
            bindForm(form.root);
            forms.set(source, form);
          }
          tpl = form.api;
        }
        studyEl.querySelectorAll(".pick").forEach(b => b.onclick = () => render(found, found[+b.dataset.i], 0));
        renderTabs(found, s, vi);
        if (tpl) bindTemplate(studyEl, tpl);
        const reset = studyEl.querySelector(".reset");
        const resetForm = () => {
          if (tpl) forms.delete(source);
          if (current === s) render(found, s, vi);
          else render([current], current, current.variants.findIndex(item => item.f === v.f));
          if (tpl?.hasChanges) studyEl.querySelector(".reset")?.focus({ preventScroll: true });
        };
        if (reset && tpl?.hasChanges) bindResetConfirmation(reset, tpl.hasChanges, resetForm);
        else if (reset) reset.onclick = resetForm;
        const box = studyEl.querySelector(".hints");
        if (box) Promise.all(v.hints.map(hint)).then(texts => {
          if (!box.isConnected) return;
          texts.forEach((t, i) => {
            const d = document.createElement("details");
            d.className = "sec";
            if (t === null) { box.insertAdjacentHTML("beforeend", '<p class="err">Нет подсказки ' + esc(DIR + v.hints[i]) + '.md — проверьте строку «Подсказки:» в ' + esc(TDIR + v.f) + "</p>"); return; }
            const p = parseMarkdown(t);
            d.innerHTML = "<summary><span class=\"t\">" + inline(p.title || v.hints[i]) + "</span>" +
              (p.sub ? '<span class="s">' + inline(p.sub) + "</span>" : "") + "</summary>" +
              '<div class="body">' + p.html + "</div>";
            d.querySelector(".t").dataset.updateItem = "guide:" + v.hints[i];
            if (i === 0) d.open = true;
            box.appendChild(d);
            const referenceDraft = d.querySelector('[data-widget="aortic-root-reference-draft"]');
            if (referenceDraft) window.RH_WIDGETS["aortic-root-reference-draft"](referenceDraft);
          });
          loadHintImages(box);
        });
        frequent.activate(v.kind === "template" ? historyId(v) : null, countOpening);
      }

      function search(countOpening = true) {
        const words = queryWords(q.value);
        if (!words.length) { show([], words); return; }
        const found = rankStudies(studies, words);
        show(found, words, true, countOpening);
        if (found.length) none.hidden = true;
      }

      function startCatalog() {
        if (catalogStarted) return;
        catalogStarted = true;
        loadVariants().then(([tl, fl]) => {
          studies = groupStudies(tl.concat(fl));
          frequent.setEntries(studies.flatMap(study => {
            const variants = study.variants.filter(v => v.kind === "template");
            return variants.map(v => ({
              id: historyId(v),
              title: variants.length > 1 ? study.title + " · " + v.variant : study.title,
              href: protocolUrl(v).href
            }));
          }));
          if (inProtocolView()) {
            if (!current) return;
            const id = new URLSearchParams(location.search).get("protocol");
            const study = studies.find(s => s.variants.some(v => protocolId(v) === id));
            if (study) {
              current = study;
              renderTabs([study], study, study.variants.findIndex(v => protocolId(v) === id));
            }
          } else if (q.value) search(frequent.countInitialOpening || searchRequested);
        }).then(() => guidesReady).then(references => {
          window.RH_RENDER_CATALOG(studies, references, protocolUrl, studyUpdateKeys);
        });
      }

      const inProtocolView = () => document.body.classList.contains("protocol-view");
      function showStatus(message, retry) {
        restoreCatalog();
        studyEl.hidden = false;
        studyEl.innerHTML = '<p class="empty" role="status">' + esc(message) + "</p>";
        if (retry) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "pick";
          button.textContent = "Повторить";
          button.onclick = retry;
          studyEl.append(button);
        }
      }

      async function openProtocol(id) {
        showStatus("Загружается шаблон…");
        let variant;
        try {
          variant = await loadProtocol(id);
        } catch {
          if (inProtocolView()) showStatus("Не удалось загрузить шаблон. Повторите попытку.", () => openProtocol(id));
          return;
        }
        if (!inProtocolView()) return;
        if (variant) {
          const [study] = groupStudies([variant]);
          render([study], study, 0, frequent.countInitialOpening);
        } else {
          showStatus("Шаблон по этой ссылке не найден. Воспользуйтесь поиском.");
        }
        startCatalog();
      }

      if (inProtocolView()) openProtocol(new URLSearchParams(location.search).get("protocol"));
      else startCatalog();
      return () => {
        searchRequested = true;
        startCatalog();
        search();
      };
    }

    const searchTemplates = window.RH_LAB ? null : templates();
    if (searchTemplates) q.addEventListener("input", searchTemplates);
  }

  window.RH_APP = { start, bindHome: navigation.bindHome };
})();
