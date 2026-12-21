(function () {
  const site = window.RH_SITE;
  const entry = site?.entry;
  const selectedGuide = entry?.startsWith("guide:") ? entry.slice("guide:".length) : null;
  const fixedProtocol = /^(protocol|finding):/.test(entry) ? entry.split(":")[1] : null;
  const params = new URLSearchParams(location.search);
  const requestedProtocol = params.get("protocol");
  const protocol = fixedProtocol
    ? (site.protocolKey(requestedProtocol) === entry ? requestedProtocol : fixedProtocol)
    : requestedProtocol;
  window.RH_LAB = entry === "lab" || site?.page(entry)?.audience === "лаборант" ||
    /(^|[?&])lab(=|&|$)/i.test(location.search.slice(1));
  const hasProtocol = !window.RH_LAB && (Boolean(fixedProtocol) || params.has("protocol"));
  const chooseWorkspace = document.documentElement.dataset.workspaceEntry === "choose";
  document.body.classList.toggle("workspace-choice", chooseWorkspace);
  document.body.classList.toggle("lab", window.RH_LAB);
  document.body.classList.toggle("protocol-view", hasProtocol);
  document.body.classList.toggle("home", !hasProtocol && !selectedGuide &&
    (!location.hash || (!window.RH_LAB && location.hash === "#radhelper")));

  function configureEntry() {
    document.getElementById(window.RH_LAB ? "labWorkspace" : "radWorkspace").setAttribute("aria-current", "page");
    if (!chooseWorkspace && document.body.classList.contains("home") && !params.has("updates")) {
      try { localStorage.setItem("rh-workspace", window.RH_LAB ? "lab" : "rad"); } catch {}
    }
    const q = document.getElementById("q");
    q.placeholder = window.RH_LAB ? "Контраст, СКФ" : "КТ, рентген";
    if (window.RH_LAB) {
      if (entry !== "lab" && !selectedGuide) document.title = "Помощник лаборанта";
      document.querySelector("footer p").textContent = "Справочный материал для рентгенолаборантов, не клиническая рекомендация. Решения о введении контраста принимает врач.";
      document.querySelector(".home-history").href = "./?lab&updates";
    }
  }

  function bindLabSections(secs, q, none, frequent) {
    if (!window.RH_LAB) return;

    const catalog = secs.filter(s => !s.classList.contains("sos"));
    const sos = secs.filter(s => s.classList.contains("sos"));
    const sosButton = document.getElementById("sosFab");
    const sosSwitch = document.getElementById("sosSwitch");
    const nextGuide = sosSwitch.querySelector(".sos-next");
    const returnLink = sosSwitch.querySelector(".sos-return");
    const historyIds = new Map(catalog.map(s => [s.id, s.dataset.historyId]));
    const title = section => section.querySelector("summary .t").textContent;
    const canonicalGuides = new Set(["contrast-volume", "patient-positioning"]);
    const toolNav = document.querySelector(".lab-tool-nav");
    const markTool = (id = "") => {
      toolNav.dataset.activeTool = id;
      toolNav.querySelector("[aria-current]")?.removeAttribute("aria-current");
      toolNav.querySelector(`[data-lab-tool="${id}"]`)?.setAttribute("aria-current", "page");
    };
    let returnSection = null;
    frequent.setEntries(catalog.map(s => ({
      id: historyIds.get(s.id), title: title(s), href: site && canonicalGuides.has(s.id)
        ? site.url("guide:" + s.id).href : location.pathname + location.search + "#" + s.id
    })));
    q.addEventListener("input", () => {
      returnSection = null;
      sosSwitch.hidden = true;
      frequent.activate(null);
      markTool();
    });

    const only = (section, countOpening = true) => {
      const emergency = sos.includes(section);
      const focusHeading = emergency || !sosSwitch.hidden;
      sosButton.hidden = emergency || !sos.length;
      sosSwitch.hidden = !emergency;
      if (emergency) {
        const other = sos.find(s => s !== section);
        nextGuide.hidden = !other;
        if (other) {
          nextGuide.href = location.pathname + location.search + "#" + other.id;
          nextGuide.textContent = title(other);
        }
        returnLink.hidden = !returnSection;
        if (returnSection) {
          returnLink.href = location.pathname + location.search + "#" + returnSection.id;
          returnLink.textContent = "← " + title(returnSection);
        }
      } else {
        returnSection = section;
      }
      q.value = "";
      document.body.classList.remove("home", "home-searching");
      secs.forEach(s => { s.hidden = s !== section; s.open = !s.hidden; });
      none.hidden = true;
      if (selectedGuide !== section.id && location.hash !== "#" + section.id) {
        history.replaceState(null, "", location.pathname + location.search + "#" + section.id);
      }
      window.scrollTo(0, 0);
      if (focusHeading) section.querySelector("summary").focus({ preventScroll: true });
      markTool(section.id);
      frequent.activate(historyIds.get(section.id) ?? null, countOpening);
    };
    const navigateTo = section => {
      const hash = "#" + section.id;
      // Меняем адрес и открываем раздел за один обработчик, чтобы старый toggle не перезаписал адрес.
      if (location.hash !== hash) history.pushState(null, "", location.pathname + location.search + hash);
      only(section);
    };
    const nav = document.getElementById("labLinks");
    const sosNav = document.getElementById("sosLinks");
    const guideControl = section => {
      const canonical = site && canonicalGuides.has(section.id);
      const control = document.createElement(canonical ? "a" : "button");
      if (canonical) control.href = site.url("guide:" + section.id);
      else {
        control.type = "button";
        control.dataset.id = section.id;
      }
      control.dataset.updateItem = "guide:" + section.id;
      control.append(...section.querySelector(".t").cloneNode(true).childNodes);
      return control;
    };
    const calculatorIds = new Set(["contrast-volume", "egfr", "dose-dlp"]);
    const categories = [
      ["Калькуляторы", "Контраст, функция почек и доза", catalog.filter(s => calculatorIds.has(s.id))],
      ["Памятки и контроль качества", "Инжектор, катетеры и параметры КТ", catalog.filter(s => !calculatorIds.has(s.id))]
    ];
    const workflow = window.RH_CATALOG.category("Технологические карты КТ", "Укладка, сканирование, реконструкции");
    const workflowList = document.createElement("ul");
    const appendRow = (list, control) => {
      const row = list.appendChild(document.createElement("li"));
      row.append(control);
    };
    const workflowLink = document.createElement("a");
    workflowLink.href = "./radhelper-workflow/";
    workflowLink.textContent = "Все технологические карты";
    appendRow(workflowList, workflowLink);
    workflow.append(workflowList);
    workflow.addEventListener("toggle", () => {
      void import("../../radhelper-workflow/js/catalog.mjs").then(({ catalog }) => {
        for (const card of catalog) {
          const link = document.createElement("a");
          link.href = site?.url("card:" + card.id) || "./radhelper-workflow/?study=" + encodeURIComponent(card.id);
          link.textContent = card.title;
          appendRow(workflowList, link);
        }
      }).catch(() => { /* Ссылка на каталог Workflow доступна сразу. */ });
    }, { once: true });
    nav.replaceChildren(workflow, ...categories.map(([label, caption, entries]) => {
      const group = window.RH_CATALOG.category(label, caption);
      const list = document.createElement("ul");
      for (const section of entries) appendRow(list, guideControl(section));
      group.append(list);
      return group;
    }));
    nav.hidden = false;
    sosNav.replaceChildren(...sos.map(section => {
      const control = guideControl(section);
      if (section.id === "sos-anaphylaxis") control.textContent = "Анафилаксия";
      return control;
    }));
    sosNav.hidden = !sos.length;
    [nav, sosNav].forEach(n => n.addEventListener("click", e => {
      const b = e.target.closest("button[data-id]");
      if (b) navigateTo(secs.find(s => s.id === b.dataset.id));
    }));
    toolNav.addEventListener("click", event => {
      const link = event.target.closest("a[href]");
      if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.pathname !== location.pathname || link.search !== location.search) return;
      const section = secs.find(s => "#" + s.id === link.hash);
      if (!section) return;
      event.preventDefault();
      navigateTo(section);
    });
    if (sos.length) sosButton.addEventListener("click", () => navigateTo(sos[0]));
    sosSwitch.addEventListener("click", e => {
      const link = e.target.closest("a[href]");
      if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const section = secs.find(s => "#" + s.id === link.hash);
      if (!section) return;
      e.preventDefault();
      navigateTo(section);
    });

    // Прямые ссылки из новостей и переходы по истории внутри входа лаборанта.
    const openLinkedSection = countOpening => {
      const section = secs.find(s => "#" + s.id === location.hash || (!location.hash && s.id === selectedGuide));
      if (section) only(section, countOpening);
      else if (!location.hash) document.getElementById("homeBtn").click();
    };
    if (location.hash || selectedGuide) openLinkedSection(frequent.countInitialOpening);
    window.addEventListener("hashchange", () => openLinkedSection(true));
  }

  function bindSectionLinks(secs, q) {
    // В LabHelper адресом управляет bindLabSections: отложенный toggle может затереть адрес при переходе по истории.
    if (!window.RH_LAB) {
      if (selectedGuide) {
        secs.forEach(section => {
          section.hidden = section.id !== selectedGuide;
          section.open = !section.hidden;
        });
      }
      // открытый раздел попадает в адрес — ссылкой можно поделиться
      secs.forEach(s => s.addEventListener("toggle", () => {
        if (s.open && !q.value && s.id !== selectedGuide) {
          history.replaceState(null, "", location.pathname + location.search + "#" + s.id);
        }
      }));
      const findSection = hash => secs.find(s => "#" + s.id === hash);
      const openLinkedSection = () => {
        const target = findSection(location.hash);
        if (!target || document.body.classList.contains("protocol-view")) return;
        document.body.classList.remove("home", "home-searching");
        target.open = true;
        target.scrollIntoView();
      };
      openLinkedSection();
      window.addEventListener("hashchange", e => {
        if (findSection(location.hash)) openLinkedSection();
        else if (location.hash === "#radhelper" || (!location.hash && !q.value && findSection(new URL(e.oldURL).hash))) {
          document.getElementById("homeBtn").click();
        }
      });
      document.getElementById("catalog").addEventListener("click", e => {
        const link = e.target.closest("a[href]");
        if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
          link.pathname !== location.pathname || link.search !== location.search || !findSection(link.hash)) return;
        if (q.value && link.closest("#study")) {
          q.value = "";
          q.dispatchEvent(new Event("input"));
        }
        if (link.hash === location.hash) openLinkedSection();
      });
    }
  }

  /* Логотип или Esc в строке поиска очищает запрос и возвращает на главную.
     Esc работает только в строке поиска: в полях шаблона он стёр бы всё, что врач уже набрал. */
  function bindHome() {
    const q = document.getElementById("q");
    const fine = window.matchMedia && matchMedia("(pointer: fine)").matches;   // мышь, а не палец: ставить курсор в поиск

    function home(hash = "") {
      if (selectedGuide || (fixedProtocol && document.body.classList.contains("protocol-view"))) {
        const url = site.url(window.RH_LAB ? "lab" : "rad");
        url.hash = window.RH_LAB ? hash : hash || "#radhelper";
        location.assign(url);
        return;
      }
      q.value = "";
      q.dispatchEvent(new Event("input"));
      document.body.classList.add("home");
      history.replaceState(null, "", location.pathname + location.search + hash);
      window.scrollTo(0, 0);
      if (fine && !window.RH_LAB) q.focus();
    }
    document.getElementById("homeBtn").addEventListener("click", e => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      home(window.RH_LAB ? "" : e.currentTarget.hash);
    });
    document.getElementById("labHomeLink").addEventListener("click", e => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      home();
    });
    q.addEventListener("keydown", e => { if (e.key === "Escape" && (q.value || document.body.classList.contains("protocol-view"))) { e.preventDefault(); home(); } });
  }

  window.RH_NAVIGATION = { configureEntry, bindLabSections, bindSectionLinks, bindHome, protocol, fixedProtocol, selectedGuide };
})();
