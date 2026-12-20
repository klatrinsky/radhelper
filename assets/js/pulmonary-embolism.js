(function () {
  "use strict";

  const { fmt, parsePositiveLength } = window.RH_CALCULATORS;
  const levels = {
    "в лёгочном стволе": 4, "в бифуркации лёгочного ствола": 4,
    "в правой лёгочной артерии": 4, "в левой лёгочной артерии": 4,
    "в междолевой артерии справа": 3, "в междолевой артерии слева": 3,
    "в долевых артериях справа": 3, "в долевых артериях слева": 3,
    "в сегментарных артериях справа": 2, "в сегментарных артериях слева": 2,
    "в субсегментарных артериях справа": 1, "в субсегментарных артериях слева": 1
  };
  const qualityText = {
    "0": "Острая ТЭЛА не выявлена. Лёгочные артерии оценены до субсегментарных ветвей включительно.",
    "0L": "В доступных оценке артериях острая ТЭЛА не выявлена. Оценка сегментарных или субсегментарных ветвей ограничена.",
    N: "Качество КТА не позволяет исключить острую ТЭЛА даже в центральных лёгочных артериях."
  };
  const obstruction = {
    partial: "с частичной обтурацией просвета",
    complete: "с полной обтурацией просвета"
  };
  const character = {
    "": "тромбоэмболии",
    acute: "острой тромбоэмболии",
    chronic: "хронических тромбоэмболических изменений",
    mixed: "острой тромбоэмболии на фоне хронических тромбоэмболических изменений",
    septic: "септической эмболии",
    uncertain: "тромбоэмболии неопределённой давности",
    other: "иного дефекта наполнения"
  };
  const chestDescription = [
    { key: "lungs", label: "Лёгкие без свежих очагов и инфильтратов", text: "Свежих очаговых и инфильтративных изменений в лёгких не выявлено." },
    { key: "airways", label: "Трахея и главные бронхи проходимы", text: "Трахея и главные бронхи проходимы." },
    { key: "pleura", label: "Без плеврального выпота", text: "Плеврального выпота нет." },
    { key: "nodes", label: "Внутригрудные лимфоузлы не увеличены", text: "Увеличенных внутригрудных лимфатических узлов не выявлено." },
    { key: "pericardium", label: "Без выпота в перикарде", text: "Патологического количества жидкости в полости перикарда не выявлено." },
    { key: "bones", label: "Без свежих переломов и костной деструкции", text: "В костях в зоне исследования свежих переломов и деструктивных изменений не выявлено." }
  ];

  window.createPulmonaryEmbolismTemplate = function (root, onChange) {
    root.className = "pulmonary-embolism";
    root.innerHTML = `
      <div data-emboli></div>
      <button type="button" class="pe-add">Добавить локализацию</button>
      <fieldset class="pe-checks">
        <legend>Сосудистые находки</legend>
        <label data-quality data-update-target="pe-quality">Оценка КТА при отсутствии подтверждённой острой ТЭЛА
          <select class="fld" name="quality">
            <option value="">Не указана</option>
            <option value="0">Полноценная оценка, острой ТЭЛА нет</option>
            <option value="0L">Ограничена оценка сегментарных или субсегментарных ветвей</option>
            <option value="N">Нельзя исключить даже центральную ТЭЛА</option>
          </select>
        </label>
        <label><input type="checkbox" value="Посттромботический стеноз лёгочной артерии"> Посттромботический стеноз</label>
        <label><input type="checkbox" value="Посттромботическая окклюзия лёгочной артерии"> Посттромботическая окклюзия</label>
        <label><input type="checkbox" value="Расширение лёгочного ствола"> Расширение лёгочного ствола</label>
        <label><input type="checkbox" name="heart-clot" value="Тромб в правых камерах сердца"> Тромб в правых камерах сердца</label>
      </fieldset>
      <fieldset class="pe-checks">
        <legend>Лёгочные и плевральные находки</legend>
        <label><input type="checkbox" name="infarct" value="КТ-признаки инфаркта лёгкого"> Инфаркт лёгкого</label>
        <label><input type="checkbox" value="Мозаичная плотность лёгочной паренхимы"> Мозаичная плотность лёгочной паренхимы</label>
        <label><input type="checkbox" name="pleural-effusion" value="Плевральный выпот"> Плевральный выпот</label>
      </fieldset>
      <fieldset>
        <legend>Отношение ПЖ/ЛЖ</legend>
        <label><input type="checkbox" name="limited"> Оценка ПЖ/ЛЖ ограничена</label>
        <div class="pe-fields" data-diameters>
          <label>Диаметр ПЖ, мм <input class="fld" name="rv" type="text" inputmode="decimal" autocomplete="off"></label>
          <label>Диаметр ЛЖ, мм <input class="fld" name="lv" type="text" inputmode="decimal" autocomplete="off"></label>
        </div>
        <label class="pe-field" data-limitation hidden>Причина ограничения (необязательно)
          <input class="fld" name="reason" type="text" autocomplete="off">
        </label>
        <output class="pe-ratio calc" aria-live="polite"></output>
      </fieldset>
      <fieldset class="pe-checks" data-chest-description>
        <legend>Описание органов грудной клетки</legend>
        <button type="button" class="pe-confirm">Подтвердить нормальные находки</button>
        ${chestDescription.map(({ key, label }) => '<label><input type="checkbox" name="' + key + '"> ' + label + '</label>').join("")}
      </fieldset>`;
    const add = root.querySelector(".pe-add");
    const emboli = root.querySelector("[data-emboli]");
    const diameters = root.querySelector("[data-diameters]");
    const limitation = root.querySelector("[data-limitation]");
    const limited = root.querySelector("[name=limited]");
    const reason = root.querySelector("[name=reason]");
    const [rv, lv] = diameters.querySelectorAll("input");
    const result = root.querySelector("output");
    const chest = root.querySelector("[data-chest-description]");
    const normalFields = [...chest.querySelectorAll("input")];
    const contradictoryFindings = [
      [chest.querySelector("[name=lungs]"), root.querySelector("[name=infarct]")],
      [chest.querySelector("[name=pleura]"), root.querySelector("[name=pleural-effusion]")]
    ];
    let missing = [];

    function openClotAgeHint() {
      const hints = root.closest("#study")?.querySelector(".study-hints");
      if (!hints) return;
      hints.open = true;
      const section = hints.querySelector('[data-update-item="guide:pe-clot-age"]')?.closest("details");
      if (section) section.open = true;
      (section || hints).querySelector("summary").focus();
    }

    function addEmbolus() {
      const vessel = document.createElement("fieldset");
      vessel.innerHTML = `
        <legend>Эмбол</legend>
        <div class="pe-fields">
          <label>Локализация
            <select class="fld" name="location">
              <option value="">Выберите локализацию</option>
              ${Object.keys(levels).map(location => '<option>' + location + '</option>').join("")}
            </select>
          </label>
          <label>Уточнение локализации
            <input class="fld" name="detail" type="text" placeholder="Например, S10" autocomplete="off">
          </label>
          <label>Степень обтурации
            <select class="fld" name="obstruction">
              <option value="">Не указана</option>
              <option value="partial">Частичная</option>
              <option value="complete">Полная</option>
            </select>
          </label>
          <div>
            <label data-update-target="pe-character">Характер тромбоэмболии
              <select class="fld" name="character">
                <option value="">Не указан</option>
                <option value="acute">Острая</option>
                <option value="chronic">Хронические изменения</option>
                <option value="mixed">Острая на фоне хронических изменений</option>
                <option value="septic">Септическая эмболия</option>
                <option value="other">Иной дефект наполнения (уточните характер в описании)</option>
                <option value="uncertain">Давность неопределённа</option>
              </select>
            </label>
            <button type="button" class="pe-clot-age">Как оценить давность?</button>
          </div>
        </div>
        <button type="button" class="pe-remove">Удалить локализацию</button>`;
      vessel.querySelector(".pe-clot-age").onclick = openClotAgeHint;
      vessel.querySelector(".pe-remove").onclick = () => {
        vessel.remove();
        add.focus();
        refresh();
      };
      emboli.append(vessel);
      return vessel.querySelector("[name=location]");
    }

    let enlarged = false;
    function ratioText() {
      enlarged = false;
      diameters.hidden = limited.checked;
      limitation.hidden = !limited.checked;
      result.textContent = "";
      if (limited.checked) {
        const explanation = reason.value.trim();
        return "Оценка отношения ПЖ/ЛЖ ограничена" + (explanation ? " (" + explanation + ")" : "") + ".";
      }
      if (!rv.value.trim() && !lv.value.trim()) return "";
      const right = parsePositiveLength(rv.value);
      const left = parsePositiveLength(lv.value);
      if (right === undefined) missing.push({ label: "Диаметр ПЖ", el: rv, required: true });
      if (left === undefined) missing.push({ label: "Диаметр ЛЖ", el: lv, required: true });
      const ratio = right / left;
      if (!Number.isFinite(ratio) || ratio <= 0) {
        if (right !== undefined && left !== undefined) {
          missing.push({ label: "Диаметры ПЖ и ЛЖ", el: rv, required: true });
        }
        result.textContent = "Введите два корректных положительных диаметра.";
        return "";
      }
      enlarged = ratio >= 1;
      const rounded = fmt(ratio, 2);
      const value = !enlarged && rounded === "1,00" ? "<1,00" : rounded === "0,00" ? "<0,01" : rounded;
      const measurement = "ПЖ/ЛЖ " + value;
      result.textContent = measurement + " (ориентир ≥1,0)";
      return enlarged ? "Увеличение правого желудочка (" + measurement + ")." : measurement + ".";
    }

    function refresh() {
      missing = [];
      const description = [], conclusion = [];
      let acute = 0, uncertain = 0;
      let exception = false;
      let septicEmbolism = false;
      for (const vessel of emboli.children) {
        const [location, detail, degree, type] = vessel.querySelectorAll("select, input");
        if (type.value === "septic") septicEmbolism = true;
        const details = detail.value.trim();
        if (!location.value) {
          if (details || degree.value || type.value) {
            uncertain = Infinity;
            missing.push({ label: "Локализация эмбола", el: location, required: true });
          }
          continue;
        }
        const level = levels[location.value];
        if (["acute", "mixed"].includes(type.value)) acute = Math.max(acute, level);
        if (!type.value || type.value === "uncertain") uncertain = Math.max(uncertain, level);
        if (["chronic", "mixed", "other"].includes(type.value)) exception = true;
        const site = location.value + (details ? " (" + details + ")" : "");
        const extent = degree.value ? " " + obstruction[degree.value] : "";
        const morphology = type.value ? " (признаки " + character[type.value] + ")" : "";
        description.push("Дефект наполнения " + site + extent + morphology + ".");
        conclusion.push("КТ-признаки " + character[type.value] + " " + site + extent + ".");
      }
      const quality = root.querySelector("[name=quality]");
      quality.disabled = acute > 0 || uncertain > 0;
      quality.closest("label").hidden = quality.disabled;
      const code = uncertain > acute ? "" : String(acute || quality.value);
      if (code && !acute) {
        description.push(qualityText[code]);
        conclusion.push(qualityText[code]);
      }
      const findings = [...root.querySelectorAll(".pe-checks:not([data-chest-description]) input:checked")].map(input => input.value + ".");
      const ratio = ratioText();
      description.push(...findings);
      conclusion.push(...findings);
      if (ratio) {
        description.push(ratio);
        conclusion.push(ratio);
      }
      for (const [normal, positive] of contradictoryFindings) {
        normal.disabled = positive.checked;
        if (normal.disabled) normal.checked = false;
      }
      description.push(...chestDescription.filter((_, index) => normalFields[index].checked).map(({ text }) => text));
      if (code && !septicEmbolism) {
        const parts = [code];
        if (exception) parts.push("E");
        if (code !== "0" && enlarged) parts.push("RV+");
        if (root.querySelector("[name=heart-clot]").checked) parts.push("T+");
        conclusion.push("PE-RADS " + parts.join("/"));
      }
      onChange({ description: description.join("\n"), conclusion: conclusion.join("\n") });
    }

    add.onclick = () => addEmbolus().focus();
    chest.querySelector(".pe-confirm").onclick = () => {
      for (const field of normalFields) field.checked = !field.disabled;
      refresh();
    };
    root.addEventListener("input", refresh);
    addEmbolus();
    refresh();
    return {
      missing: () => missing,
      hasChanges: () => emboli.childElementCount !== 1 ||
        [...root.querySelectorAll("input, select")].some(field =>
          field.type === "checkbox" ? field.checked : field.value !== "")
    };
  };
})();
