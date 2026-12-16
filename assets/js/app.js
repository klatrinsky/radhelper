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

    const site = window.RH_SITE;
    const { esc, inline, parse: parseMarkdown, loadHintImages } = window.RH_MARKDOWN;
    const { GUIDE_DIR: DIR, TEMPLATE_DIR: TDIR, FINDINGS_DIR: FDIR, loadGuides, loadProtocol, loadVariants, getGuide, initialTool, createHintReader } = window.RH_LOADER;
    const { bindGuideSearch, groupStudies, tokens, queryWords, rankStudies, bestVariant, groupResults } = window.RH_SEARCH;
    const { bindForm, bindTemplate } = window.RH_CLIPBOARD;
    const share = window.RH_SHARE;
    const { mount, identifier } = window.RH_FREQUENT;
    const frequent = mount(window.RH_LAB);
    let searchIndex;
    function loadSearchIndex() {
      if (!searchIndex) searchIndex = fetch("assets/js/search-index.json").then(response => {
        if (!response.ok) throw new Error(response.status);
        return response.json();
      }).catch(error => {
        searchIndex = null;
        throw error;
      });
      return searchIndex;
    }


    document.addEventListener("toggle", event => {
      if (event.target instanceof HTMLDetailsElement && event.target.open) {
        const card = event.target;
        if (card.matches("#catalog .search-group, #catalog .catalog-subgroup")) {
          for (const sibling of card.parentElement.children) {
            if (sibling !== card && sibling.matches("details[open]")) sibling.open = false;
          }
        }
        if (window.RH_GUIDE_INDEX && event.target.matches("#list > details.sec")) void activateGuide(event.target);
        loadHintImages(event.target);
      }
    }, true);

    q.addEventListener("input", () => {
      if (!document.body.classList.contains("protocol-view")) return;
      document.body.classList.remove("protocol-view");
      const url = new URL(location.href);
      url.searchParams.delete("protocol");
      if (navigation.fixedProtocol) {
        url.pathname = site.root.pathname;
        site.applyMetadata("rad");
      }
      history.replaceState(null, "", url);
    });

    /* ---------- Загрузка ---------- */
    const sections = {};
    function makeGuide(d, id) {
      const active = id === navigation.selectedGuide;
      const heading = active ? "h1" : "span";
      const sec = document.createElement("details");
      sec.className = d.sos ? "sec sos" : "sec";
      sec.id = id;
      if (!d.btn) sec.dataset.nobtn = "1";
      if (window.RH_LAB) sec.dataset.historyId = identifier(d.historyId, id);
      sec.dataset.words = d.words;
      const widget = d.widget || d.html?.match(/class="widget" data-widget="([^"]+)"/)?.[1];
      if (widget) sec.dataset.widget = widget;
      sec.innerHTML = "<summary><" + heading + ' class="t">' +
        inline(active ? site.page(site.entry).heading : d.title || id) + "</" + heading + ">" +
        (d.sub ? '<span class="s">' + inline(d.sub) + "</span>" : "") + "</summary>" +
        '<div class="body">' + (d.html || "") +
        (d.sos ? '<button type="button" class="print-btn">🖨 Распечатать на стену</button>' : "") + "</div>";
      if (d.html === undefined) sec.dataset.pending = "true";
      return sec;
    }

    const guideLoads = new WeakMap();
    function activateGuide(section) {
      if (guideLoads.has(section)) return guideLoads.get(section);
      if (!section.dataset.pending && !section.querySelector(".static-widget, .widget[data-widget]")) return;
      const body = section.querySelector(".body");
      const content = section.dataset.pending ? getGuide(section.id + ".md").then(text => {
        sections[section.id] = text;
        body.querySelector(".guide-load-error")?.remove();
        body.insertAdjacentHTML("afterbegin", parseMarkdown(text).html);
        delete section.dataset.pending;
      }) : Promise.resolve();
      const widget = section.dataset.widget;
      const widgetScript = widget === "renal-mass" ? "js/renal-mass.js" : "js/widgets.js";
      const scripts = widget && !window.RH_WIDGETS?.[widget] ? window.RH_COMPONENTS.load(widgetScript) : null;
      const needsAccess = widget === "contrast-volume" || widget === "injector-access";
      const contrast = needsAccess && !window.RH_CONTRAST
        ? window.RH_COMPONENTS.load("../radhelper-workflow/js/calculators/contrast-core.js") : null;
      const access = needsAccess && !window.RH_VENOUS_ACCESS
        ? window.RH_COMPONENTS.load("../radhelper-workflow/js/widgets/venous-access.js") : null;
      const ready = Promise.all([content, scripts, contrast, access]).then(() => {
        const fallback = section.querySelector(".static-widget");
        if (fallback) {
          const live = document.createElement("div");
          live.className = "widget";
          live.dataset.widget = widget;
          fallback.replaceWith(live);
        }
        section.querySelectorAll(".widget[data-widget]").forEach(el => window.RH_WIDGETS[el.dataset.widget](el));
        loadHintImages(section);
      }).catch(() => {
        guideLoads.delete(section);
        if (body.querySelector(".guide-load-error")) return;
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "guide-load-error pick";
        retry.textContent = "Не удалось загрузить раздел. Повторить";
        retry.onclick = () => { retry.remove(); activateGuide(section); };
        body.prepend(retry);
      });
      guideLoads.set(section, ready);
      return ready;
    }

    function addPublishedGuides(index) {
      const existing = listEl.firstElementChild;
      for (const d of index) {
        if (d.who !== "оба" && d.who !== (window.RH_LAB ? "лаборант" : "врач")) continue;
        const shell = makeGuide(d, d.id);
        if (existing?.id === d.id) {
          Object.assign(existing.dataset, shell.dataset);
          delete existing.dataset.pending;
          if (d.sos) existing.querySelector(".body").append(shell.querySelector(".print-btn"));
          listEl.append(existing);
        } else listEl.append(shell);
      }
    }

    const guidesReady = (site
      ? (window.RH_GUIDE_INDEX ? Promise.resolve() : window.RH_COMPONENTS.load("js/guide-index.js"))
        .then(() => addPublishedGuides(window.RH_GUIDE_INDEX))
      : loadGuides().then(items => {
        listEl.replaceChildren();
        for (const { f, t } of items) {
          const id = f.replace(/\.md$/i, "");
          if (t === null) {
            listEl.insertAdjacentHTML("beforeend", '<p class="err">Не найден файл ' + esc(DIR + f) + ' — проверьте имя в order.txt</p>');
            continue;
          }
          sections[id] = t;
          const d = parseMarkdown(t);
          if (d.who !== "оба" && d.who !== (window.RH_LAB ? "лаборант" : "врач")) continue;
          if (f === "about.md") {
            noteEl.innerHTML = '<div class="note">' + d.html + "</div>";
            loadHintImages(noteEl);
            continue;
          }
          listEl.append(makeGuide(d, id));
        }
        listEl.querySelectorAll(".widget").forEach(el => {
          const fn = (window.RH_WIDGETS || {})[el.dataset.widget];
          if (fn) fn(el); else el.innerHTML = '<p class="err">Нет виджета «' + esc(el.dataset.widget) + '» в assets/js/widgets.js</p>';
        });
      })).catch(() => {
      listEl.innerHTML = '<p class="err">Не удалось прочитать content/guides/order.txt.</p>';
    }).then(() => {
      setup();
      if (window.RH_LAB) return [];
      return [...listEl.querySelectorAll("details.sec")].map(sec => {
        const record = window.RH_GUIDE_INDEX?.find(guide => guide.id === sec.id) || parseMarkdown(sections[sec.id]);
        return {
          title: sec.querySelector(".t").textContent,
          href: site?.url("guide:" + sec.id)?.href || location.pathname + "#" + sec.id,
          updateKeys: "guide:" + sec.id,
          catalogGroup: record.catalogGroup,
          category: record.classification || sec.dataset.widget ? "calculations" : "references"
        };
      });
    });

    /* ---------- Поиск, «раскрыть всё», ссылки на раздел ---------- */
    function setup() {
      const secs = Array.from(listEl.querySelectorAll(":scope > details.sec"));
      // Применяем текущий запрос к загруженным справочникам, не перестраивая открытую форму.
      if (searchTemplates) q.removeEventListener("input", searchTemplates);
      bindGuideSearch(secs, q, none, window.RH_GUIDE_INDEX ? loadSearchIndex : null);
      if (navigation.selectedGuide) {
        const active = secs.find(section => section.id === navigation.selectedGuide);
        if (active) {
          active.open = true;
          if (window.RH_GUIDE_INDEX) void activateGuide(active);
          loadHintImages(active);
        }
      }
      secs.forEach(sec => {
        const key = "guide:" + sec.id;
        sec.querySelector(".t").dataset.updateItem = key;
        sec.classList.add("rh-share-guide");
        const control = share.mount(sec, () => {
          const address = site?.publicUrl(key);
          if (!address) return (window.RH_LAB ? "/?lab#" : "/#") + encodeURIComponent(sec.id);
          if (window.RH_LAB && site.page(key).audience === "оба") address.searchParams.set("lab", "");
          return address;
        });
        sec.firstElementChild.after(control);
      });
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
      if (v.kind === "page") return new URL(v.page, document.baseURI);
      const id = protocolId(v);
      const published = site?.protocolUrl(id);
      if (published) return published;
      const url = site ? new URL(site.root) : new URL(location.pathname, location.origin);
      url.searchParams.set("protocol", id);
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
      let selection = 0;
      function select(found, study, index, countOpening) {
        const ticket = ++selection;
        const variant = study.variants[index];
        if (!window.RH_COMPONENTS || variant.ready) {
          render(found, study, index, countOpening);
          return studyEl.querySelector('.tabs [aria-selected="true"]');
        }
        return prepare(variant).then(() => {
          if (ticket !== selection) return null;
          render(found, study, index, countOpening);
          return studyEl.querySelector('.tabs [aria-selected="true"]');
        }).catch(() => {
          if (ticket !== selection) return null;
          showStatus("Не удалось загрузить шаблон. Повторите попытку.", () => select(found, study, index, countOpening));
          return null;
        });
      }
      async function prepare(variant) {
        if (!window.RH_COMPONENTS || variant.ready) return;
        if (variant.text === undefined) Object.assign(variant, await loadProtocol(protocolId(variant)));
        if (variant.kind === "tool") await window.RH_COMPONENTS.load("js/findings.js");
        else if (variant.kind === "template") await window.RH_COMPONENTS.prepare(variant.text);
        variant.ready = true;
      }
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
          selection++;
          restoreCatalog();
          studyEl.hidden = true;
          studyEl.innerHTML = "";
          current = null;
          frequent.activate(null);
          return;
        }
        if (!keep || !found.includes(current)) current = found[0];
        const s = current;
        select(found, s, bestVariant(s, words), countOpening);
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
        window.RH_TABS(tabs, panels, "study-variant", vi, i => select(found, s, i));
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
        delete studyEl.dataset.preview;
        const pageKey = inProtocolView() && site?.protocolKey(protocolId(v));
        if (pageKey || (inProtocolView() && v.kind === "template")) {
          const url = pageKey ? protocolUrl(v) : new URL(location.href);
          if (!pageKey) url.searchParams.set("protocol", protocolId(v));
          url.hash = location.hash;
          if (pageKey) site.applyMetadata(pageKey);
          history.replaceState(null, "", url);
        }
        const source = (v.kind === "tool" ? FDIR : TDIR) + v.f;
        studyEl.dataset.src = source;
        studyEl.dataset.updateScope = updateKey(v);
        const headingUpdate = found.length === 1 && !inProtocolView() ? studyUpdateKeys(s) : updateKey(v);
        const heading = navigation.fixedProtocol && inProtocolView() ? "h1" : "h2";
        studyEl.innerHTML =
          searchChoices(found, s) +
          "<div><" + heading + ' data-update-item="' + esc(headingUpdate) + '">' + esc(pageKey ? site.page(pageKey).heading : s.title) + "</" + heading + ">" +
          '<div class="study-meta"></div></div>' +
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
        const meta = studyEl.querySelector(".study-meta");
        meta.prepend(catalog);
        share.mount(meta, () => site?.publicProtocolUrl(protocolId(v)) ||
          (v.kind === "page" ? "/" + v.page : "/?protocol=" + encodeURIComponent(protocolId(v))), studyEl);
        if (v.kind === "tool") window.RH_FINDINGS.render(v.tool, studyEl.querySelector(".fx"));
        let tpl = null;
        const slot = studyEl.querySelector(".tpl");
        if (slot) {
          let form = forms.get(source);
          if (form) slot.replaceWith(form.root);
          else {
            form = { root: slot, api: window.RH_TEMPLATE(v.text, slot, v.modality) };
            bindForm(form.root);
            forms.set(source, form);
          }
          tpl = form.api;
        }
        studyEl.querySelectorAll(".pick").forEach(b => b.onclick = () => select(found, found[+b.dataset.i], 0));
        renderTabs(found, s, vi);
        if (tpl) bindTemplate(studyEl, tpl);
        const reset = studyEl.querySelector(".reset");
        const resetForm = () => {
          const restore = tpl?.afterReset?.();
          if (tpl) forms.delete(source);
          if (current === s) render(found, s, vi);
          else render([current], current, current.variants.findIndex(item => item.f === v.f));
          restore?.(studyEl.querySelector(".tpl"));
          if (tpl?.hasChanges) studyEl.querySelector(".reset")?.focus({ preventScroll: true });
        };
        if (reset && tpl?.hasChanges) bindResetConfirmation(reset, tpl.hasChanges, resetForm);
        else if (reset) reset.onclick = resetForm;
        const box = studyEl.querySelector(".hints");
        async function displayHints() {
          const texts = await Promise.all(v.hints.map(hint));
          if (window.RH_COMPONENTS && texts.some(text => text?.includes("Виджет: aortic-root-reference-draft"))) {
            await window.RH_COMPONENTS.load("js/widgets.js").catch(() => null);
          }
          if (!box.isConnected) return;
          texts.forEach((t, i) => {
            const d = document.createElement("details");
            d.className = "sec";
            if (t === null) {
              box.insertAdjacentHTML("beforeend", '<p class="err">Нет подсказки ' + esc(DIR + v.hints[i]) + '.md — проверьте строку «Подсказки:» в ' + esc(TDIR + v.f) + "</p>");
              return;
            }
            const p = parseMarkdown(t);
            d.innerHTML = "<summary><span class=\"t\">" + inline(p.title || v.hints[i]) + "</span>" +
              (p.sub ? '<span class="s">' + inline(p.sub) + "</span>" : "") + "</summary>" +
              '<div class="body">' + p.html + "</div>";
            d.querySelector(".t").dataset.updateItem = "guide:" + v.hints[i];
            if (i === 0) d.open = true;
            box.appendChild(d);
            const referenceDraft = d.querySelector('[data-widget="aortic-root-reference-draft"]');
            if (referenceDraft) {
              const mountWidget = window.RH_WIDGETS?.["aortic-root-reference-draft"];
              if (mountWidget) mountWidget(referenceDraft);
              else referenceDraft.textContent = "Не удалось загрузить калькулятор.";
            }
          });
          loadHintImages(box);
        }
        if (box && window.RH_COMPONENTS) box.parentElement.addEventListener("toggle", function open() {
          if (!box.parentElement.open) return;
          box.parentElement.removeEventListener("toggle", open);
          void displayHints();
        });
        else if (box) void displayHints();
        frequent.activate(v.kind === "template" ? historyId(v) : null, countOpening);
      }

      let indexed = !site;
      function search(countOpening = true) {
        if (!indexed && q.value.trim()) {
          loadSearchIndex().then(index => {
            if (indexed || !studies.length) return;
            indexed = true;
            for (const study of studies) for (const variant of study.variants) {
              variant.words = tokens(index.templates[protocolId(variant)] || study.title);
            }
            search(countOpening);
          }, () => searchReady(countOpening));
          return;
        }
        searchReady(countOpening);
      }
      function searchReady(countOpening) {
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
            const id = studyEl.dataset.src?.split("/").at(-1).replace(/\.md$/, "");
            const study = studies.find(s => s.variants.some(v => protocolId(v) === id));
            if (study) {
              const activeIndex = study.variants.findIndex(v => protocolId(v) === id);
              if (window.RH_COMPONENTS) Object.assign(study.variants[activeIndex], current.variants.find(v => protocolId(v) === id));
              const sameTabs = current.variants.map(protocolId).join(" ") === study.variants.map(protocolId).join(" ");
              current = study;
              if (!sameTabs) renderTabs([study], study, activeIndex);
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
        if (!studyEl.hasAttribute("data-preview")) showStatus("Загружается шаблон…");
        let variant;
        try {
          variant = await loadProtocol(id);
          if (variant) await prepare(variant);
        } catch {
          if (inProtocolView()) showStatus("Не удалось загрузить шаблон. Повторите попытку.", () => openProtocol(id));
          return;
        }
        if (!inProtocolView()) return;
        if (variant) {
          const group = site ? initialTool()?.group : null;
          const [study] = groupStudies(group ? group.map(item => item.id === id ? variant : item) : [variant]);
          const selected = study.variants.findIndex(item => protocolId(item) === id);
          render([study], study, selected, frequent.countInitialOpening);
        } else {
          showStatus("Шаблон по этой ссылке не найден. Воспользуйтесь поиском.");
        }
        startCatalog();
      }

      if (inProtocolView()) openProtocol(navigation.protocol);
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
