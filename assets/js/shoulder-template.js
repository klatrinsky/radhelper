(function () {
  "use strict";

  const { build, projections, fractureSites, directions } = window.RH_SHOULDER_REPORT;
  const labels = entries => Object.entries(entries).map(([key, data]) => [key, data[0]]);
  const select = (name, label, options, placeholder = "Выберите вариант") => `
    <label>${label}<select name="${name}" class="fld">${placeholder ? `<option value="">${placeholder}</option>` : ""}
      ${options.map(([value, text]) => `<option value="${value}">${text}</option>`).join("")}</select></label>`;
  const input = (name, label, numeric = false) => `<label>${label}<input class="fld" name="${name}" autocomplete="off"${numeric ? ' inputmode="decimal"' : ""}></label>`;
  const check = (name, label) => `<label class="shoulder-check"><input type="checkbox" name="${name}">${label}</label>`;
  const note = (name, label) => `<label>${label}<textarea class="fld" name="${name}" rows="2"></textarea></label>`;
  const limited = ["limited", "Оценка ограничена"];
  const normalAlignment = ["normal", "Сохранены"];
  const subluxation = ["subluxation", "Подвывих"];
  const dislocation = ["dislocation", "Вывих"];
  const degeneration = [["normal", "Изменений нет"], ["signs", "Описать признаки"], limited];
  const surfaces = [["head", "Головка плечевой кости"], ["glenoid", "Суставная впадина лопатки"], ["both", "Обе суставные поверхности"]];
  const chooseDirection = (name, keys) => select(name, "Направление смещения",
    keys.map(key => [key, directions[key][0]]), "");

  const fractureMarkup = `
    <legend></legend>
    ${select("result", "Характер находки", [["confirmed", "Перелом"], ["suspected", "Подозрение на перелом"]], "")}
    ${select("site", "Локализация перелома", labels(fractureSites))}
    <div data-other-site hidden>${input("otherSite", "Другая локализация (с указанием стороны)")}</div>
    <div data-confirmed hidden>
      ${select("displacement", "Смещение отломков", [["none", "Без видимого смещения"], ["present", "Со смещением"], ["limited", "Достоверно не оценивается"]], "Не указано")}
      <div data-displacement hidden>
        ${input("fragmentDirection", "Направление смещения отломков")}
        ${input("fragmentDistance", "Величина смещения, мм", true)}
      </div>
      ${check("comminuted", "Многооскольчатый перелом")}
      ${check("articular", "Линия перелома выходит на суставную поверхность")}
    </div>
    <button type="button" class="reset" data-remove-fracture>Удалить перелом</button>`;

  function values(scope) {
    return Object.fromEntries([...scope.querySelectorAll("input, select, textarea")]
      .filter(field => !field.closest("[hidden]"))
      .map(field => [field.name, field.type === "checkbox" ? field.checked : field.value.trim().replace(/×/g, "x")]));
  }

  window.createShoulderTemplate = function (root, onChange) {
    root.className = "shoulder-template";
    root.innerHTML = `
      ${select("side", "Сторона", [["right", "Правый плечевой сустав"], ["left", "Левый плечевой сустав"]])}
      <fieldset><legend>Выполненные проекции</legend>
        ${labels(projections).map(([key, label]) => check(key, label)).join("")}
      </fieldset>
      <fieldset><legend>Плечевой сустав</legend>
        ${select("alignment", "Суставные взаимоотношения", [normalAlignment, subluxation, dislocation, limited])}
        <div data-group="shift" hidden>
          ${chooseDirection("direction", ["unspecified", "anterior", "posterior", "inferior", "superior", "other"])}
          <div data-group="otherDirection" hidden>${input("otherDirection", "Уточните направление вывиха")}</div>
        </div>
        <div data-group="alignmentReason" hidden>${input("alignmentReason", "Причина ограничения оценки суставных взаимоотношений")}</div>
        ${select("degeneration", "Дегенеративные изменения плечевого сустава", degeneration)}
        <div data-group="degeneration" hidden>
          <div data-group="jointSpace">
            ${select("jointSpace", "Суставная щель плечевого сустава", [["normal", "Не сужена"], ["narrowed", "Сужена"], ["uneven", "Неравномерно сужена"], ["severe", "Резко сужена"], ["limited", "Достоверно не оценивается"]], "Не указана")}
          </div>
          ${select("osteophytes", "Краевые костные разрастания", surfaces, "Не отмечены")}
          ${check("sclerosis", "Субхондральный склероз")}
          ${check("cysts", "Субхондральная кистовидная перестройка")}
          ${select("deformity", "Деформация суставных поверхностей", surfaces, "Не отмечена")}
          ${input("degenerationNotes", "Уточнение дегенеративных признаков плечевого сустава")}
          ${check("arthrosis", "Включить остеоартроз плечевого сустава в заключение")}
        </div>
        <div data-group="degenerationReason" hidden>${input("degenerationReason", "Причина ограничения оценки дегенеративных изменений плечевого сустава")}</div>
      </fieldset>
      <fieldset><legend>Травматические повреждения</legend>
        ${select("fractures", "Свежие переломы", [["normal", "Не выявлены"], ["findings", "Перелом / подозрение"], limited])}
        <div data-group="fractures" hidden>
          <div data-fracture-list></div>
          <button type="button" class="reset" data-add-fracture>Добавить перелом</button>
        </div>
        <div data-group="fractureReason" hidden>${input("fractureReason", "Причина ограничения оценки костных структур")}</div>
      </fieldset>
      <fieldset><legend>Акромиально-ключичное сочленение</legend>
        ${select("acAlignment", "Взаимоотношения в АКС", [normalAlignment, subluxation, dislocation, ["other", "Нарушены, тип неясен"], limited])}
        <div data-group="acShift" hidden>
          ${chooseDirection("acDirection", ["unspecified", "superior", "posterior", "inferior", "combined"])}
          <div data-group="acCombined" hidden>${input("acCombined", "Компоненты смещения ключицы")}</div>
        </div>
        <div data-group="acAlignmentReason" hidden>${input("acAlignmentReason", "Причина ограничения оценки взаимоотношений в АКС")}</div>
        ${select("acSpace", "Суставная щель АКС", [["normal", "Не изменена"], ["narrowed", "Сужена"], ["widened", "Расширена"], ["limited", "Достоверно не оценивается"]])}
        ${input("ccDistance", "Клювовидно-ключичное расстояние на исследуемой стороне, мм", true)}
        ${input("ccOther", "Клювовидно-ключичное расстояние на противоположной стороне, мм", true)}
        ${select("acDegeneration", "Дегенеративные изменения АКС", degeneration)}
        <div data-group="acDegeneration" hidden>
          ${check("acOsteophytes", "Краевые костные разрастания АКС")}
          ${check("acSclerosis", "Субхондральный склероз АКС")}
          ${check("acCysts", "Субхондральная кистовидная перестройка АКС")}
          ${input("acNotes", "Уточнение дегенеративных признаков АКС")}
          ${check("acArthrosis", "Включить остеоартроз АКС в заключение")}
        </div>
        <div data-group="acDegenerationReason" hidden>${input("acDegenerationReason", "Причина ограничения оценки дегенеративных изменений АКС")}</div>
      </fieldset>
      <div data-group="limits" hidden>${check("includeLimits", "Включить ограничения оценки в заключение")}</div>
      ${note("extraDescription", "Дополнение к протоколу")}
      ${note("extraConclusion", "Дополнение к заключению")}`;

    const list = root.querySelector("[data-fracture-list]");
    const field = name => root.querySelector(`[name="${name}"]`);
    const value = name => field(name).value;
    const show = (name, visible) => { root.querySelector(`[data-group="${name}"]`).hidden = !visible; };
    let report;
    let state;

    function renameFractures() {
      [...list.children].forEach((row, i) => {
        row.querySelector("legend").textContent = "Перелом " + (i + 1);
        row.querySelector("[data-remove-fracture]").hidden = list.children.length === 1;
      });
    }

    function addFracture() {
      const row = document.createElement("fieldset");
      row.innerHTML = fractureMarkup;
      list.append(row);
      renameFractures();
      return row;
    }

    function refresh() {
      const alignment = value("alignment");
      const shift = ["subluxation", "dislocation"].includes(alignment);
      for (const [direction, type] of [["superior", "subluxation"], ["other", "dislocation"]]) {
        const option = field("direction").querySelector(`[value="${direction}"]`);
        option.hidden = option.disabled = alignment !== type;
        if (option.disabled && value("direction") === direction) field("direction").value = "unspecified";
      }
      show("shift", shift);
      show("otherDirection", shift && value("direction") === "other");
      show("jointSpace", alignment !== "dislocation");
      for (const [name, reason] of [["alignment", "alignmentReason"], ["degeneration", "degenerationReason"], ["fractures", "fractureReason"], ["acAlignment", "acAlignmentReason"], ["acDegeneration", "acDegenerationReason"]]) {
        show(reason, value(name) === "limited");
      }
      show("degeneration", value("degeneration") === "signs");
      show("acDegeneration", value("acDegeneration") === "signs");
      const acShift = ["subluxation", "dislocation", "other"].includes(value("acAlignment"));
      show("acShift", acShift);
      show("acCombined", acShift && value("acDirection") === "combined");
      show("limits", ["alignment", "degeneration", "fractures", "acAlignment", "acDegeneration", "acSpace", "jointSpace"]
        .some(name => value(name) === "limited" && !field(name).closest("[hidden]")));

      const fracturesShown = value("fractures") === "findings";
      show("fractures", fracturesShown);
      if (fracturesShown && !list.firstElementChild) addFracture();
      const rows = [...list.children];
      for (const row of rows) {
        const selected = name => row.querySelector(`[name="${name}"]`).value;
        row.querySelector("[data-other-site]").hidden = selected("site") !== "other";
        row.querySelector("[data-confirmed]").hidden = selected("result") !== "confirmed";
        row.querySelector("[data-displacement]").hidden = selected("displacement") !== "present";
      }
      state = values(root);
      report = build(state, rows.map(values));
      onChange(report);
    }

    function missing(section) {
      const fields = [];
      const require = (el, label, condition = !el.value.trim()) => {
        if (condition && !el.closest("[hidden]")) fields.push({ el, label });
      };
      for (const name of ["side", "alignment", "degeneration", "fractures", "acAlignment", "acSpace", "acDegeneration", "otherDirection"]) {
        const el = field(name);
        require(el, el.labels[0].firstChild.textContent.trim());
      }
      require(field("direct"), "Выполненные проекции", !Object.keys(projections).some(key => state[key]));
      require(field("ccDistance"), "Расстояние на исследуемой стороне", !!state.ccOther && !state.ccDistance);
      for (const el of root.querySelectorAll('[inputmode="decimal"]')) {
        require(el, el.labels[0].firstChild.textContent.trim(), !!el.value.trim() && !/^\d+(?:[.,]\d+)?$/.test(el.value.trim()));
      }
      for (const row of list.children) {
        require(row.querySelector('[name="site"]'), "Локализация перелома");
        require(row.querySelector('[name="otherSite"]'), "Другая локализация перелома");
      }
      const jointSigns = ["narrowed", "uneven", "severe"].includes(state.jointSpace) ||
        state.osteophytes || state.sclerosis || state.cysts || state.deformity || state.degenerationNotes;
      const acSigns = state.acSpace === "narrowed" || state.acOsteophytes || state.acSclerosis || state.acCysts || state.acNotes;
      require(field("degenerationNotes"), "Признаки дегенеративных изменений плечевого сустава", state.degeneration === "signs" && !jointSigns);
      require(field("acNotes"), "Признаки дегенеративных изменений АКС", state.acDegeneration === "signs" && !acSigns);
      if (!fields.length && section === "conclusion" && !report.conclusion) {
        require(field("extraConclusion"), "Дополнение к заключению");
      }
      return fields;
    }

    root.addEventListener("input", refresh);
    root.addEventListener("click", event => {
      if (event.target.matches("[data-add-fracture]")) {
        const row = addFracture();
        refresh();
        row.querySelector('[name="site"]').focus();
      } else if (event.target.matches("[data-remove-fracture]")) {
        event.target.closest("fieldset").remove();
        renameFractures();
        refresh();
        root.querySelector("[data-add-fracture]").focus();
      }
    });
    refresh();
    return missing;
  };
})();
