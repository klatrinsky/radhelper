(function () {
  // Вход для лаборантов: адрес с ?lab (короткий вход /lab/ перекидывает сюда же).
  // Свой заголовок и подсказка в поле, только разделы с «Для: лаборант» или «Для: оба», без шаблонов заключений.
  window.RH_LAB = /(^|[?&])lab(=|&|$)/i.test(location.search.slice(1));
  if (window.RH_LAB) document.body.classList.add("lab");
  const hasProtocol = !window.RH_LAB && new URLSearchParams(location.search).has("protocol");
  if (hasProtocol) document.body.classList.add("protocol-view");
  else if (!location.hash || (!window.RH_LAB && location.hash === "#radhelper")) document.body.classList.add("home");

  function configureEntry() {
    if (window.RH_LAB) {
      document.title = "Помощник лаборанта";
      document.getElementById("q").removeAttribute("autofocus");
      document.querySelector("footer p").textContent = "Справочный материал для рентгенолаборантов, не клиническая рекомендация. Решения о введении контраста принимает врач.";
      const side = document.getElementById("sideLink");
      side.href = "./"; side.textContent = "Помощник рентгенолога →";
    } else if (hasProtocol) {
      document.getElementById("q").removeAttribute("autofocus");
    }
  }

  function bindLabSections(secs, q, none, frequent) {
    // Лаборант: на главной — кнопки всех разделов, чтобы не набирать слова руками
    if (!window.RH_LAB) return;

    const catalog = secs.filter(s => !s.classList.contains("sos") && !s.dataset.nobtn);
    const sos = secs.filter(s => s.classList.contains("sos"));
    const sosButton = document.getElementById("sosFab");
    const sosSwitch = document.getElementById("sosSwitch");
    const nextGuide = sosSwitch.querySelector(".sos-next");
    const returnLink = sosSwitch.querySelector(".sos-return");
    const historyIds = new Map(catalog.map(s => [s.id, s.dataset.historyId]));
    const title = section => section.querySelector("summary .t").textContent;
    let returnSection = null;
    frequent.setEntries(catalog.map(s => ({
      id: historyIds.get(s.id), title: title(s), href: "#" + s.id
    })));
    q.addEventListener("input", () => {
      returnSection = null;
      sosSwitch.hidden = true;
      frequent.activate(null);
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
          nextGuide.href = "#" + other.id;
          nextGuide.textContent = title(other);
        }
        returnLink.hidden = !returnSection;
        if (returnSection) {
          returnLink.href = "#" + returnSection.id;
          returnLink.textContent = "← " + title(returnSection);
        }
      } else {
        returnSection = section;
      }
      q.value = "";
      document.body.classList.remove("home");
      secs.forEach(s => { s.hidden = s !== section; s.open = !s.hidden; });
      none.hidden = true;
      if (location.hash !== "#" + section.id) history.replaceState(null, "", "#" + section.id);
      window.scrollTo(0, 0);
      if (focusHeading) section.querySelector("summary").focus({ preventScroll: true });
      frequent.activate(historyIds.get(section.id) ?? null, countOpening);
    };
    const navigateTo = section => {
      const hash = "#" + section.id;
      // Меняем адрес и открываем раздел за один обработчик, чтобы старый toggle не перезаписал адрес.
      if (location.hash !== hash) history.pushState(null, "", hash);
      only(section);
    };
    const btns = list => list.map(s => '<button type="button" data-id="' + s.id + '" data-update-item="guide:' + s.id + '">' +
      s.querySelector("summary .t").innerHTML + "</button>").join("");
    const nav = document.getElementById("labLinks");
    nav.innerHTML = btns(catalog);
    nav.hidden = false;
    const sosNav = document.getElementById("sosLinks");
    sosNav.innerHTML = btns(sos);
    sosNav.hidden = !sos.length;
    [nav, sosNav].forEach(n => n.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (b) only(secs.find(s => s.id === b.dataset.id));
    }));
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
      const section = secs.find(s => "#" + s.id === location.hash);
      if (section) only(section, countOpening);
      else if (!location.hash) document.getElementById("homeBtn").click();
    };
    if (location.hash) openLinkedSection(frequent.countInitialOpening);
    window.addEventListener("hashchange", () => openLinkedSection(true));
  }

  function bindSectionLinks(secs, q) {
    // В LabHelper адресом управляет bindLabSections: отложенный toggle может затереть адрес при переходе по истории.
    if (!window.RH_LAB) {
      // открытый раздел попадает в адрес — ссылкой можно поделиться
      secs.forEach(s => s.addEventListener("toggle", () => {
        if (s.open && !q.value) history.replaceState(null, "", "#" + s.id);
      }));
      const findSection = hash => secs.find(s => "#" + s.id === hash);
      const openLinkedSection = () => {
        const target = findSection(location.hash);
        if (!target || document.body.classList.contains("protocol-view")) return;
        document.body.classList.remove("home");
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

  window.RH_NAVIGATION = { configureEntry, bindLabSections, bindSectionLinks, bindHome };
})();
