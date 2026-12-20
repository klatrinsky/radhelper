(function () {
  "use strict";

  const phases = {
    native: "Нативная",
    arterial: "Артериальная / кортикомедуллярная",
    nephrographic: "Нефрографическая",
    portal: "Портально-венозная",
    delayed: "Отсроченная"
  };
  const labels = {
    benign: "Вероятно доброкачественное образование",
    indeterminate: "Неопределённое образование",
    suspicious: "Образование с подозрительными характеристиками",
    conflict: "Требуется сверка"
  };
  const format = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 });
  const result = (kind, reason, plan) => ({ kind, reason, plan });
  const pending = reason => result("", reason, "");
  const noFollowUp = "Дополнительная визуализация и динамический контроль по поводу этой находки не требуются.";
  const unchanged = reason => result("indeterminate",
    reason + " Образование длительно стабильно по критериям ACR.", noFollowUp);
  const urology = "Рекомендована консультация уролога.";
  const mri = "Рекомендована МРТ почек без и с внутривенным контрастированием.";
  const ct = "Рекомендована КТ или МРТ почек без и с внутривенным контрастированием по протоколу оценки почечного образования.";
  const smallFollowUp = "Рекомендована МРТ (предпочтительно) или КТ почек без и с внутривенным контрастированием через 6–12 мес.";
  const known = value => value && value !== "unknown";

  function difference(after, before) {
    // Убираем шум представления десятичных чисел при сравнении с порогами.
    return Number((after - before).toFixed(9));
  }

  function evaluate(data) {
    const { hu, size, prior, fat, calc, wall, septa, node, structure, margin, small, relative, tissue, bosniak } = data;
    const native = Object.hasOwn(hu, "native");
    const enhanced = Object.entries(hu).filter(([phase]) => phase !== "native");
    const paired = native && enhanced.length > 0;
    const completeHU = Object.values(hu).every(Number.isFinite);
    const grew = prior?.growth > 0;
    const changed = prior?.morphology === "changed";
    const stable = prior?.years >= 5 && prior.growth <= 3 && prior.morphology === "same";
    const workup = size < 15 ? mri : ct;
    const classify = reason => result("indeterminate", reason, workup);
    const benign = reason => changed
      ? classify("Морфология изменилась в динамике. Требуется повторная характеристика образования.")
      : result("benign", reason, noFollowUp);
    const uncharacterized = reason => stable ? unchanged(reason) : classify(reason);
    const simple = structure === "homogeneous" && margin === "clear" && calc === "no" &&
      wall === "thin" && septa === "no" && node === "no";

    if (!Object.keys(hu).length || !Number.isFinite(size) || size <= 0) {
      return pending("Укажите размеры образования и доступные фазы КТ.");
    }
    if (fat === "yes" && (calc === "yes" || calc === "obscures")) {
      return result("suspicious", "В образовании сочетаются макроскопический жир и кальцинаты.",
        (data.diagnostic && paired ? "" : ct + " ") + urology);
    }
    if (fat === "yes" && calc === "no") {
      if (!data.amlRisk) return pending("Уточните факторы, влияющие на тактику при вероятной ангиомиолипоме.");
      const referral = size >= 40 || data.amlRisk === "yes" || grew || changed;
      return result("benign", "Макроскопический жир без кальцинатов характерен для ангиомиолипомы.",
        referral ? urology : noFollowUp);
    }
    if (calc === "obscures" && fat === "no") {
      return result("indeterminate", "Кальцинаты мешают оценить потенциально усиливающиеся компоненты.", mri);
    }
    if (fat !== "no") return pending("Уточните наличие макроскопического жира и кальцинатов.");

    if (small === "yes") {
      if (!structure || !margin || !relative) return pending("Укажите видимую структуру, контуры и плотность относительно паренхимы.");
      const bland = structure === "homogeneous" && margin === "clear" &&
        (calc === "no" || (paired && calc === "yes")) &&
        wall !== "thick" && septa !== "yes" && node !== "yes";
      const typicalDensity = relative === "low" || (native && relative === "high");
      if (bland && typicalDensity) {
        return benign("Образование слишком мало для достоверной характеристики. Однородность, чёткие контуры и плотность относительно паренхимы соответствуют вероятной кисте.");
      }
      const reason = "Образование слишком мало для достоверной характеристики.";
      if (stable) return unchanged(reason);
      const complex = structure === "heterogeneous" || margin === "unclear" ||
        wall === "thick" || septa === "yes" || node === "yes" || changed;
      return result("indeterminate", reason, complex ? workup : smallFollowUp);
    }
    if (!completeHU) return pending("Введите плотность во всех выбранных фазах или отметьте, что образование слишком мало для измерения.");
    if (!known(structure) || !known(margin) || !known(calc) || !known(wall) || !known(septa) || !known(node) || !known(small)) {
      return pending("Уточните структуру, контуры, морфологические признаки и измеримость образования.");
    }

    if (!paired) {
      if (native) {
        if (simple && ((hu.native >= -10 && hu.native <= 20) || hu.native >= 70)) {
          return benign(`Однородное образование с чёткими контурами и нативной плотностью ${format.format(hu.native)} HU соответствует вероятной кисте по ACR.`);
        }
        return uncharacterized("На нативной КТ образование не имеет однозначных признаков доброкачественной кисты.");
      }
      if (simple && enhanced.every(([, value]) => value >= -10 && value <= 20)) {
        return benign("Однородное образование с чёткими контурами и жидкостной плотностью на постконтрастной КТ соответствует вероятной кисте по ACR.");
      }
      if (simple && enhanced.length === 1 && hu.portal >= 21 && hu.portal <= 30) {
        return benign("Однородное образование с чёткими контурами и плотностью 21–30 HU в портально-венозную фазу соответствует доброкачественной кисте по Bosniak v2019.");
      }
      return uncharacterized("Без нативной фазы усиление количественно не оценивается. Постконтрастных признаков для уверенной характеристики недостаточно.");
    }

    const deltas = enhanced.map(([, value]) => difference(value, hu.native));
    if (data.diagnostic && tissue === "cystic" && bosniak) {
      if (bosniak === "I" && deltas.some(delta => delta >= 20)) {
        return result("conflict", "Измеримое усиление содержимого расходится с Bosniak I. Сверьте категорию и замеры.", "");
      }
      const reason = `Кистозное образование, Bosniak ${bosniak} (v2019), по оценке врача.`;
      if ((bosniak === "IV" && node !== "yes") ||
          (bosniak === "I" && !simple) ||
          (bosniak === "II" && (wall !== "thin" || margin !== "clear")) ||
          ((bosniak === "IIF" || bosniak === "III") && wall === "thin" && septa === "no")) {
        return pending("Выбранный класс Bosniak расходится с описанной морфологией. Сверьте признаки с памяткой.");
      }
      if (bosniak === "III" || bosniak === "IV") return result("suspicious", reason, urology);
      if (bosniak === "IIF") {
        if (changed) return result("suspicious", reason + " Морфология изменилась в динамике.", urology);
        if (prior?.years >= 5 && prior.morphology === "same") return unchanged(reason);
        return result("indeterminate", reason, "Рекомендован контроль КТ или МРТ без и с внутривенным контрастированием через 6 и 12 мес., затем ежегодно до 5 лет от исходного исследования.");
      }
      return benign(reason);
    }

    if (!data.diagnostic) {
      return classify("Сопоставимость фаз и качество оценки усиления не подтверждены.");
    }
    if (tissue === "solid" && (data.visual || deltas.some(delta => delta >= 20))) {
      const reason = data.visual
        ? "Солидное образование с отчётливым визуальным усилением."
        : "Солидное образование с приростом плотности не менее 20 HU.";
      if (size >= 10 || changed || prior?.growth >= 4) return result("suspicious", reason, urology);
      if (stable) return unchanged(reason);
      return result("suspicious", reason, smallFollowUp + " Затем ежегодно до 5 лет от исходного исследования.");
    }
    if (simple && tissue === "cystic" && hu.native >= -10 && hu.native <= 20 &&
        deltas.every(delta => Math.abs(delta) < 10)) {
      return benign("Тонкостенное однородное образование жидкостной плотности без достоверного усиления соответствует простой кисте.");
    }
    if (tissue === "cystic") {
      return result("indeterminate", "Для кистозного образования класс Bosniak v2019 не подтверждён.",
        "Сверьте морфологию и усиление компонентов с памяткой Bosniak v2019. Если КТ недостаточно для оценки, рекомендована МРТ почек без и с внутривенным контрастированием.");
    }
    if (deltas.some(delta => delta >= 20)) return result("indeterminate",
      "Определяется прирост плотности не менее 20 HU. Солидный или кистозный характер не подтверждён.", mri);
    return result("indeterminate", deltas.some(delta => delta >= 10)
      ? "Прирост плотности от 10 до менее 20 HU не позволяет уверенно подтвердить усиление."
      : "Парные измерения не позволяют уверенно охарактеризовать образование.", mri);
  }

  function number(raw) {
    const value = raw.trim().replace("−", "-").replace(",", ".");
    if (!/^[+-]?(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(value)) return NaN;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  const plural = new Intl.PluralRules("ru-RU");
  const cystForms = { one: "простая киста", few: "простые кисты", many: "простых кист" };

  function cystSentence(kidney, count, size) {
    const measurement = size ? ` размером ${count === 1 ? "" : "до "}${format.format(size)} мм` : "";
    return `В ${kidney} почке ${format.format(count)} ${cystForms[plural.select(count)]}${measurement}.`;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { evaluate, number, difference, cystSentence };
    return;
  }

  const select = (name, label, options) => `<label class="w-field">${label}
    <select class="w-input" name="${name}"><option value="">Не указано</option>${Object.entries(options).map(([id, text]) =>
      `<option value="${id}">${text}</option>`).join("")}</select></label>`;
  const input = (name, label) => `<label class="w-field">${label}
    <input class="w-input" name="${name}" type="text" inputmode="decimal" autocomplete="off"></label>`;
  const check = (name, label) => `<label class="w-chk"><input name="${name}" type="checkbox"> ${label}</label>`;
  const yesNo = { no: "Нет", yes: "Есть", unknown: "Не оценено" };
  const sides = { right: "правой почки", left: "левой почки" };
  const kidneys = { right: "правой", left: "левой" };
  const locations = { upper: "верхний полюс", middle: "средний сегмент", lower: "нижний полюс" };

  window.RH_WIDGETS = window.RH_WIDGETS || {};
  window.RH_WIDGETS["renal-mass"] = function (el, { markupOnly = false, bosniakHref = "./#bosniak" } = {}) {
    el.innerHTML = `
      <h3>Простые кисты</h3>
      ${Object.entries(kidneys).map(([side, kidney]) => `<label class="w-field">Число простых кист в ${kidney} почке
        <input class="w-input" name="cysts-${side}" type="number" min="0" step="1" inputmode="numeric" autocomplete="off">
      </label>`).join("")}
      ${Object.entries(kidneys).map(([side, kidney]) => `<div class="w-pane" data-cyst-size="${side}" hidden>
        ${input("cyst-size-" + side, "Размер наибольшей кисты в " + kidney + " почке, мм (необязательно)")}
      </div>`).join("")}
      <details class="tpl-extra" data-lesion>
        <summary>Оценить отдельное образование</summary>
        <div class="w-pane">
          <div class="w-pane">
            ${select("side", "Сторона", { right: "Правая почка", left: "Левая почка" })}
            ${select("location", "Локализация", locations)}
            ${input("size1", "Наибольший размер, мм")}
            ${input("size2", "Второй размер, мм")}
            ${input("size3", "Третий размер, мм")}
          </div>
          <h3>Доступные фазы КТ</h3>
          <p>Для кистозного образования введите плотность содержимого в сопоставимой области на всех фазах. Оценивайте стенку отдельно.</p>
          ${Object.entries(phases).map(([phase, label]) => `<div class="w-pane">
            ${check("use-" + phase, label)}
            <div class="w-pane" data-density="${phase}" hidden>${input(phase, label + ", HU")}</div>
          </div>`).join("")}
          <p data-mode></p>
          <p data-deltas hidden></p>
          <h3>Морфология</h3>
          <p><a data-bosniak-link href="${bosniakHref}" target="_blank" rel="noopener">Памятка Bosniak v2019</a></p>
          ${select("small", "Слишком маленькое для достоверной характеристики", yesNo)}
          <div class="w-pane" data-relative hidden></div>
          ${select("structure", "Структура", { homogeneous: "Однородная", heterogeneous: "Неоднородная", unknown: "Не оценена" })}
          ${select("margin", "Контуры", { clear: "Чёткие", unclear: "Нечёткие", unknown: "Не оценены" })}
          ${select("fat", "Макроскопический жир", yesNo)}
          <div class="w-pane" data-aml hidden>
            ${select("amlRisk", "Множественные образования, симптомы или сосудистая аневризма >5 мм", { no: "Нет", yes: "Есть" })}
          </div>
          ${select("calc", "Кальцинаты", { ...yesNo, obscures: "Мешают оценить усиление" })}
          ${select("wall", "Стенка", { thin: "Тонкая гладкая или не видна", thick: "Утолщённая или неровная", unknown: "Не оценена" })}
          ${select("septa", "Перегородки", yesNo)}
          ${select("node", "Узловой компонент", yesNo)}
          <div class="w-pane" data-paired hidden>
            ${check("diagnostic", "Фазы сопоставимы, измерения выполнены в одной области, усиление компонентов оценимо")}
            ${select("tissue", "Тип образования по фазам", {
              solid: "Солидное",
              cystic: "Кистозное (усиливающаяся ткань занимает менее 25%)",
              unknown: "Не определён"
            })}
            <div data-visual hidden>${check("visual", "Отчётливое визуальное усиление солидной ткани")}</div>
            <div data-wall-enhancement data-update-target="wall-enhancement" hidden>${check("wall-enhancement", "Тонкая гладкая стенка усиливается")}</div>
            <div data-bosniak hidden>${select("bosniak", "Класс, подтверждённый по памятке Bosniak v2019", {
              I: "I", II: "II", IIF: "IIF", III: "III", IV: "IV"
            })}</div>
          </div>
          <h3>Динамика</h3>
          ${select("comparison", "Предыдущие исследования", { no: "Нет", yes: "Доступно сравнение", unknown: "Сравнение невозможно" })}
          <div class="w-pane" data-prior hidden>
            ${input("previous", "Наибольший размер ранее, мм")}
            ${input("interval", "Интервал между исследованиями, лет")}
            ${select("morphology", "Морфология в динамике", { same: "Без изменений", changed: "Изменилась" })}
          </div>
          <div><button class="pick" type="button" data-clear-lesion>Убрать оценку образования</button></div>
        </div>
      </details>
      <div class="w-pane" role="status">
        <strong data-verdict></strong>
        <p data-cysts hidden></p>
        <p data-report>Укажите число простых кист или откройте оценку отдельного образования.</p>
        <p data-cyst-error hidden></p>
      </div>
      <div><button class="pick" type="button" data-copy disabled>Скопировать заключение</button>
        <button class="pick" type="button" data-reset>Сбросить</button></div>`;
    if (markupOnly) return;

    const get = selector => el.querySelector(selector);
    const guide = window.RH_SITE?.url("guide:bosniak");
    if (guide) get("[data-bosniak-link]").href = guide.href;
    const field = name => get(`[name="${name}"]`);
    const value = name => field(name).value;
    const checked = name => field(name).checked;
    const report = get("[data-report]");
    const verdict = get("[data-verdict]");
    const copy = get("[data-copy]");
    const lesion = get("[data-lesion]");
    const cysts = get("[data-cysts]");
    const cystError = get("[data-cyst-error]");
    let reportText = "";
    let phaseContext;
    let relativeContext;
    let diagnosisContext;

    function updateCysts() {
      const statements = [];
      const errors = [];
      for (const [side, kidney] of Object.entries(kidneys)) {
        const countField = field("cysts-" + side);
        const count = countField.valueAsNumber;
        const valid = countField.validity.valid && (countField.value === "" || Number.isSafeInteger(count));
        const active = valid && count > 0;
        const sizeField = field("cyst-size-" + side);
        const size = number(sizeField.value);
        const badSize = active && sizeField.value.trim() !== "" && !(size > 0);
        get(`[data-cyst-size="${side}"]`).hidden = !active;
        countField.setAttribute("aria-invalid", String(!valid));
        sizeField.setAttribute("aria-invalid", String(badSize));
        if (!valid) errors.push(`Укажите целое неотрицательное число кист в ${kidney} почке.`);
        if (badSize) errors.push(`Укажите положительный размер кисты в ${kidney} почке.`);
        if (active && !badSize) statements.push(cystSentence(kidney, count, size));
      }
      cysts.textContent = statements.join(" ");
      cysts.hidden = !statements.length;
      cystError.textContent = errors.join(" ");
      cystError.hidden = !errors.length;
      return { statements, valid: !errors.length };
    }

    function update() {
      const simpleCysts = updateCysts();
      const phaseIds = Object.keys(phases).filter(id => checked("use-" + id));
      const native = phaseIds.includes("native");
      const paired = native && phaseIds.length > 1;
      const small = value("small");
      for (const id of Object.keys(phases)) {
        get(`[data-density="${id}"]`).hidden = small === "yes" || !phaseIds.includes(id);
      }
      get("[data-mode]").textContent = paired ? "Ветка ACR: КТ до и после контрастирования."
        : native ? "Ветка ACR: нативная КТ."
        : phaseIds.length ? "Ветка ACR: только постконтрастная КТ." : "";
      const relativePane = get("[data-relative]");
      relativePane.hidden = small !== "yes" || !phaseIds.length;
      const nextRelative = paired ? "paired" : native ? "native" : "post";
      if (relativeContext !== nextRelative) {
        relativeContext = nextRelative;
        relativePane.innerHTML = select("relative", "Плотность относительно паренхимы", {
          low: paired ? "Заметно ниже на доступной фазе" : "Заметно ниже",
          ...(native ? { high: "Заметно выше в нативную фазу" } : {}), unknown: "Сходная или не оценена"
        });
      }
      get("[data-aml]").hidden = value("fat") !== "yes" || value("calc") !== "no";
      get("[data-paired]").hidden = !paired || small !== "no";
      get("[data-prior]").hidden = value("comparison") !== "yes";

      const hu = Object.fromEntries(phaseIds.map(id => [id, small === "yes" ? NaN : number(value(id))]));
      const nextPhases = JSON.stringify([phaseIds, small]);
      if (phaseContext !== nextPhases) {
        phaseContext = nextPhases;
        field("diagnostic").checked = false;
        field("tissue").value = "";
      }
      const diagnostic = paired && small === "no" && checked("diagnostic");
      const tissue = diagnostic ? value("tissue") : "";
      const assessThinWall = tissue === "cystic" && value("wall") === "thin";
      get("[data-wall-enhancement]").hidden = !assessThinWall;
      if (!assessThinWall) field("wall-enhancement").checked = false;
      const context = JSON.stringify([phaseIds, hu, small, diagnostic, tissue, ...["fat", "calc", "structure", "margin",
        "wall", "septa", "node"].map(value)]);
      if (diagnosisContext !== context) {
        diagnosisContext = context;
        field("bosniak").value = "";
        field("visual").checked = false;
      }
      const allowBosniak = tissue === "cystic" && value("fat") === "no" && value("calc") !== "obscures" &&
        Object.values(hu).every(Number.isFinite) &&
        ["calc", "structure", "margin", "wall", "septa", "node"].every(name => known(value(name)));
      get("[data-bosniak]").hidden = !allowBosniak;
      get("[data-visual]").hidden = tissue !== "solid";

      const deltas = paired && Number.isFinite(hu.native)
        ? phaseIds.filter(id => id !== "native" && Number.isFinite(hu[id])).map(id => {
          const delta = difference(hu[id], hu.native);
          return `${phases[id]} ${delta > 0 ? "+" : ""}${format.format(delta)} HU`;
        }) : [];
      get("[data-deltas]").hidden = !deltas.length;
      get("[data-deltas]").textContent = deltas.length ? "Изменение относительно нативной фазы: " + deltas.join(", ") + "." : "";

      const dimensions = ["size1", "size2", "size3"].map(value);
      const entered = dimensions.filter(text => text.trim()).map(number).sort((a, b) => b - a);
      const size = entered.every(n => n > 0) && dimensions[0].trim() ? entered[0] : NaN;
      const previous = number(value("previous"));
      const years = number(value("interval"));
      const morphology = value("morphology");
      const prior = value("comparison") === "yes" && previous > 0 && years > 0 && morphology
        ? { years, growth: difference(size, previous) / years, morphology } : null;
      const data = Object.fromEntries(["fat", "amlRisk", "calc", "wall", "septa", "node", "structure", "margin"].map(name => [name, value(name)]));
      const side = value("side");
      const location = value("location");
      let outcome;
      if (!side || !location) {
        outcome = pending("Укажите сторону и локализацию образования.");
      } else if (value("comparison") === "yes" && !prior) {
        outcome = pending("Для сравнения введите прежний размер, интервал и изменение морфологии.");
      } else {
        outcome = evaluate({ ...data, hu, size, prior, small, relative: value("relative"), tissue, diagnostic,
          visual: tissue === "solid" && checked("visual"), bosniak: allowBosniak ? value("bosniak") : "" });
      }
      const hasLesion = [...lesion.querySelectorAll("input, select")].some(control =>
        control.type === "checkbox" ? control.checked : control.value.trim() !== "");
      const heading = labels[outcome.kind] || "Недостаточно данных";
      const conflict = outcome.kind === "conflict";
      verdict.textContent = hasLesion ? heading : "";
      verdict.toggleAttribute("data-insufficient", hasLesion && (!outcome.kind || conflict));
      const densities = phaseIds.filter(id => Number.isFinite(hu[id])).map(id => `${phases[id]} ${format.format(hu[id])} HU`);
      const component = tissue === "cystic" ? " содержимого" : "";
      const measurements = densities.length && small !== "yes" ? ` Плотность${component}: ${densities.join(", ")}.` : "";
      const enhancement = diagnostic && deltas.length ? ` Изменение плотности${component}: ${deltas.join(", ")}.` : "";
      const wallEnhancement = checked("wall-enhancement") ? " Тонкая гладкая стенка усиливается." : "";
      const dynamics = prior ? ` Ранее ${format.format(previous)} мм, интервал ${format.format(years)} г., ` +
        (morphology === "same" ? "без изменения морфологии." : "морфология изменилась.") : "";
      const description = `Образование ${sides[side]}, ${locations[location]}, ${entered.map(n => format.format(n)).join(" x ")} мм.`;
      const findings = measurements + enhancement + wallEnhancement + dynamics;
      const lesionText = conflict ? description + findings
        : outcome.kind ? `${description} ${heading}. ${outcome.reason}${findings} ${outcome.plan}` : "";
      const complete = simpleCysts.valid && (!hasLesion || Boolean(lesionText));
      reportText = complete ? [...simpleCysts.statements, lesionText].filter(Boolean).join("\n") : "";
      report.hidden = !hasLesion && (simpleCysts.statements.length > 0 || !simpleCysts.valid);
      report.textContent = hasLesion ? (conflict ? `${outcome.reason} ${lesionText}` : lesionText || outcome.reason)
        : "Укажите число простых кист или откройте оценку отдельного образования.";
      copy.disabled = !reportText;
      copy.textContent = conflict ? "Скопировать описание" : "Скопировать заключение";
    }

    el.addEventListener("input", update);
    copy.addEventListener("click", () => window.RH_CLIPBOARD.copy(reportText));
    function clear(root) {
      root.querySelectorAll("input, select").forEach(control => {
        if (control.type === "checkbox") control.checked = false;
        else control.value = "";
      });
      lesion.open = false;
      update();
    }

    get("[data-clear-lesion]").addEventListener("click", () => {
      clear(lesion);
      lesion.querySelector("summary").focus();
    });
    get("[data-reset]").addEventListener("click", () => clear(el));
    update();
  };
})();
