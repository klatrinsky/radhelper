/* Виджеты — маленькие интерактивные калькуляторы внутри карточек content/guides/*.md.
   В карточке пишется отдельной строкой:  Виджет: имя
   Движок (index.html) ставит на это место пустой блок и вызывает RH_WIDGETS[имя](блок). */
window.RH_WIDGETS = window.RH_WIDGETS || {};

RH_WIDGETS["aortic-root-reference-draft"] = function (el) {
  el.innerHTML = `
    <label class="w-field"><span class="w-label">Уровень измерения</span>
      <select class="w-input" data-level>
        <option value="sinuses">Синусы Вальсальвы</option>
        <option value="junction">Синотубулярное соединение</option>
      </select>
    </label>
    <label class="w-field"><span class="w-label">Возраст, полных лет</span>
      <input class="w-input" data-age type="number" min="18" step="1" inputmode="numeric" autocomplete="off">
    </label>
    <label class="w-field"><span class="w-label">Пол</span>
      <select class="w-input" data-sex>
        <option value="">Выберите пол</option>
        <option value="female">Женский</option>
        <option value="male">Мужской</option>
      </select>
    </label>
    <p>ЭКГ-синхронизированная КТА в диастолу (около 75% интервала R–R). Максимальный диаметр просвета на срезе, перпендикулярном центральной линии аорты.</p>
    <p data-method></p>
    <label><input data-confirm-method type="checkbox"> Методика измерения совпадает</label>
    <p role="status"></p>`;

  const level = el.querySelector("[data-level]");
  const age = el.querySelector("[data-age]");
  const sex = el.querySelector("[data-sex]");
  const confirmed = el.querySelector("[data-confirm-method]");
  const method = el.querySelector("[data-method]");
  const status = el.querySelector('[role="status"]');
  const methods = {
    sinuses: "Измерьте от створки до противоположной комиссуры по внутренним краям.",
    junction: "Измерьте по внутренним краям в наиболее узкой точке перехода корня в восходящую аорту."
  };

  function update() {
    if (method.textContent !== methods[level.value]) {
      method.textContent = methods[level.value];
      confirmed.checked = false;
    }

    if (age.validity.badInput || (age.value && !age.validity.valid)) {
      status.textContent = "Укажите возраст взрослого пациента в полных годах.";
    } else if (age.value && age.valueAsNumber < 40) {
      status.textContent = "Пациенты моложе 40 лет не входили в выборку Pham et al.";
    } else if (!age.value || !sex.value || !confirmed.checked) {
      status.textContent = "Укажите возраст и пол, затем подтвердите методику измерения.";
    } else {
      status.textContent = "Для числового референса нужна сверка возрастной таблицы S1 из исследования Pham et al.";
    }
  }

  el.addEventListener("input", update);
  update();
};

RH_WIDGETS.egfr = function (el, { markupOnly = false } = {}) {
  el.innerHTML = `
    <label class="w-field"><span class="w-label">Возраст, лет</span>
      <input class="w-input" data-age type="number" min="18" step="1" inputmode="numeric"></label>
    <label class="w-field"><span class="w-label">Пол</span>
      <select class="w-input" data-sex>
        <option value="">Выберите пол</option><option value="female">Женский</option><option value="male">Мужской</option>
      </select></label>
    <label class="w-field"><span class="w-label">Креатинин сыворотки, мкмоль/л</span>
      <input class="w-input" data-creatinine type="text" inputmode="decimal" autocomplete="off"></label>
    <div class="w-out" role="status">
      <span class="w-num">—</span><span class="w-hint"></span><strong class="w-egfr-notice" hidden>Сообщить врачу</strong>
    </div>`;
  if (markupOnly) return;

  const age = el.querySelector("[data-age]");
  const sex = el.querySelector("[data-sex]");
  const creatinine = el.querySelector("[data-creatinine]");
  const out = el.querySelector(".w-out");
  const number = out.querySelector(".w-num");
  const hint = out.querySelector(".w-hint");
  const notice = out.querySelector(".w-egfr-notice");
  const format = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

  function update() {
    out.className = "w-out";
    number.textContent = "—";
    notice.hidden = true;
    hint.textContent = "Укажите возраст, пол и креатинин.";
    if (age.validity.badInput || (age.value && !age.validity.valid)) {
      hint.textContent = "Укажите возраст в полных годах, от 18 лет.";
      return;
    }
    const raw = creatinine.value.trim().replace(",", ".");
    const serum = Number(raw);
    if (raw && (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(serum) || serum <= 0)) {
      hint.textContent = "Введите креатинин больше нуля.";
      return;
    }
    if (!age.value || !sex.value || !raw) return;

    const female = sex.value === "female";
    const ratio = serum / (88.4 * (female ? 0.7 : 0.9));
    const egfr = 142 * Math.min(ratio, 1) ** (female ? -0.241 : -0.302) *
      Math.max(ratio, 1) ** -1.2 * 0.9938 ** age.valueAsNumber * (female ? 1.012 : 1);
    if (!Number.isFinite(egfr)) {
      hint.textContent = "Проверьте введённые значения.";
      return;
    }
    out.classList.add(egfr >= 60 ? "q-good" : egfr >= 30 ? "q-ok" : "q-bad");
    // Отображаемая десятая доля не должна переходить через пороги 30, 45 и 60.
    number.textContent = format.format(Math.floor(egfr * 10) / 10);
    hint.textContent = "мл/мин/1,73 кв.м";
    notice.hidden = egfr >= 45;
  }

  el.addEventListener("input", update);
  sex.addEventListener("change", update);
  update();
};

/* Интерфейс расчёта РКП. Медицинская логика КТА лёгочных артерий,
   всей аорты и ног общая с Workflow (contrast-core.js). */
RH_WIDGETS["contrast-volume"] = function (el, { markupOnly = false } = {}) {
  el.dataset.updateScope = "guide:contrast-volume";
  const core = globalThis.RH_CONTRAST;
  const { maxVolume: MAX, maxFlow: FLOW_MAX, saline: SALINE, referenceConcentration: REF,
    coefficients: K, inputNumber, validWeight, interpolate, formatOne: fmt } = core;
  const ZONES = [
    { id: "bca", name: "БЦА", title: "КТА БЦА", weightRange: [60, 100], volumeRange: [50, 70], minC: 320 },
    { id: "pe", name: "ТЭЛА", title: "КТА лёгочных артерий" },
    { id: "aorta-part", name: "Грудная или брюшная аорта", title: "КТА грудной или брюшной аорты", weightRange: [60, 100], volumeRange: [80, 100] },
    { id: "aorta-full", name: "Вся аорта", title: "КТА всей аорты" },
    { id: "arms", name: "Руки", title: "КТА верхних конечностей", fixedVolume: 80, warn: "Катетер — в руку, которую НЕ исследуют." },
    { id: "legs", name: "Ноги", title: "КТА нижних конечностей" },
  ];

  const access = globalThis.RH_VENOUS_ACCESS;
  const ordinaryTargets = access.ordinaryTargets(core);
  let conc = null, zone = null, angioFlow;

  const field = (id, label, ph) =>
    '<div class="w-field" data-f="' + id + '">' +
      '<label class="w-label" for="' + id + '">' + label + "</label>" +
      '<input id="' + id + '" class="w-input" type="text" inputmode="decimal" autocomplete="off" placeholder="' + ph + '">' +
    "</div>";

  el.innerHTML =
    '<div class="w-rule">Калькулятор предназначен для взрослых пациентов (18+)</div>' +
    '<div class="w-label">Концентрация контраста, мг йода/мл</div>' +
    '<div class="picks w-conc">' +
      Object.keys(K).map(c => '<button type="button" class="pick" data-c="' + c + '" aria-pressed="false">' + c + "</button>").join("") +
    "</div>" +
    '<div class="tabs w-mode" role="tablist" aria-label="Режим расчёта контраста">' +
      '<button type="button" class="tab" role="tab" data-mode="plain">Не ангиография</button>' +
      '<button type="button" class="tab" role="tab" data-mode="angio">Ангиография</button>' +
    "</div>" +
    // --- не ангиография ---
    '<div class="w-pane" data-pane="plain">' +
      field("w-weight", "Вес пациента, кг", "например, 70") +
      '<div class="w-out" aria-live="polite"></div>' +
      '<div class="w-rule">Вес × коэффициент: 300 → 1,6 · 320 → 1,5 · 350 → 1,4 · 370 → 1,3 · 400 → 1,2. Не больше ' + MAX + " мл</div>" +
    "</div>" +
    // --- ангиография ---
    '<div class="w-pane" data-pane="angio" hidden>' +
      '<div class="w-label">Что исследуем</div>' +
      '<div class="picks w-zone">' +
        ZONES.map(z => '<button type="button" class="pick" data-z="' + z.id + '" aria-pressed="false">' + z.name + "</button>").join("") +
      "</div>" +
      field("w-a-weight", "Вес пациента, кг", "например, 70") +
      field("w-a-height", "Рост пациента, см", "например, 170") +
      '<div class="w-field-note" id="w-angio-fields-note" hidden></div>' +
      '<div class="w-out w-a-out" aria-live="polite"></div>' +
      '<div class="w-a-more"></div>' +
    '</div><div class="w-venous" data-update-target="venous-access"></div>';

  if (markupOnly) {
    el.innerHTML += '<ul>' + ordinaryTargets.map(({ title, flow }) =>
      '<li>' + title + ' · ' + core.formatMeasure(flow) + ' мл/с</li>').join("") + '</ul>' +
      access.methodology(core);
    const references = new Map(Object.values(core.protocols).flatMap(protocol =>
      protocol.sources.map(([label, url]) => [url, label])));
    el.innerHTML += '<details><summary>Медицинские источники</summary><ul>' +
      [...references].map(([url, label]) => '<li><a href="' + url + '">' + label + "</a></li>").join("") +
      "</ul></details>";
    return;
  }

  const $ = s => el.querySelector(s);
  const wPlain = $("#w-weight"), wA = $("#w-a-weight"), hA = $("#w-a-height");
  const outPlain = $('[data-pane="plain"] .w-out'), outA = $(".w-a-out"), moreA = $(".w-a-more");
  const fieldNote = $(".w-field-note");

  const empty = (out, hint) => { out.className = out.className.replace(/\s*bad/g, ""); out.innerHTML = '<span class="w-num">—</span><span class="w-hint">' + hint + "</span>"; };
  const bad = (out, msg) => { out.classList.add("bad"); out.innerHTML = '<span class="w-hint">' + msg + "</span>"; };

  /* ---------- не ангиография ---------- */
  function showPlain() {
    outPlain.classList.remove("bad");
    const kg = inputNumber(wPlain.value, validWeight);
    if (!conc) return empty(outPlain, "выберите концентрацию");
    if (kg === null) return empty(outPlain, "введите вес");
    if (Number.isNaN(kg)) return bad(outPlain, "Проверьте вес: нужно число от 20 до 300 кг");
    const ml = Math.round(kg * K[conc]);
    const volume = ml > MAX
      ? '<span class="w-num">' + MAX + ' мл</span><span class="w-hint">максимум</span>'
      : '<span class="w-num">' + ml + " мл</span>";
    outPlain.innerHTML = volume;
  }

  /* ---------- ангиография ---------- */
  function angioDetails(protocol, { result, notices, warnings, explanation }) {
    const { formatMeasure } = core;
    const { displayedBmi, baseVolume, baseFlow, iodine, idr, contrastTime } = result;
    const bmi = displayedBmi === null ? "" : '<div class="w-hint">ИМТ ' + fmt(displayedBmi) + " кг/кв.м</div>";
    const links = protocol.sources.map(([label, url]) => '<li><a href="' + url + '">' + label + "</a></li>").join("");
    return bmi + notices.map(note => '<div class="w-hint">' + note + "</div>").join("") +
      warnings.map(note => '<div class="w-warn">' + note + "</div>").join("") +
      '<div class="w-rule">' + core.vascularAccessNote + "</div>" +
      '<details><summary data-update-target="angio-calculation">Как рассчитано</summary>' +
      "<p>" + core.adultProtocolNote + "</p>" +
      "<ul><li>При " + REF + " мг йода/мл базовый объём " + formatMeasure(baseVolume) + " мл и скорость " + formatMeasure(baseFlow) + " мл/с</li>" +
      "<li>Фактическая масса йода " + formatMeasure(iodine) + " г</li>" +
      "<li>Скорость поступления йода (IDR) " + formatMeasure(idr) + " г/с</li>" +
      "<li>Продолжительность введения РКП " + fmt(contrastTime) + " с</li></ul>" +
      "<p>" + explanation + "</p><p>Медицинские источники</p><ul>" + links + "</ul></details>";
  }

  function showProgram({ volume, flow, saline, volumeCapped, nominalVial }) {
    outA.innerHTML = '<span class="w-num">' + (nominalVial ? "1 флакон " : "") + volume + " мл</span>" +
      (volumeCapped ? '<span class="w-hint">максимум</span>' : "");
    moreA.innerHTML =
      '<div class="w-line"><b>Скорость: ' + fmt(flow) + " мл/с</b></div>" +
      '<div class="w-line">Физраствор: ' + saline + " мл, " + fmt(flow) + " мл/с</div>";
  }

  const updateAccess = access.mount($(".w-venous"), core, ordinaryTargets);
  function showAccess() {
    const title = ZONES.find(item => item.id === zone)?.title || "Ангиография";
    updateAccess($('[data-pane="angio"]').hidden ? ordinaryTargets : [{ title, flow: angioFlow }]);
  }

  function showAngio() {
    angioFlow = renderAngio();
    showAccess();
  }

  function renderAngio() {
    const z = ZONES.find(x => x.id === zone);
    const protocol = z && core.protocols[z.id];
    const needsHeight = Boolean(protocol?.fieldNote);
    const showWeight = Boolean(protocol || z?.weightRange);
    $('[data-f="w-a-weight"]').hidden = !showWeight;
    $('[data-f="w-a-height"]').hidden = !needsHeight;
    fieldNote.hidden = !needsHeight;
    fieldNote.textContent = protocol?.fieldNote || "";
    for (const input of [wA, hA]) {
      if (needsHeight) input.setAttribute("aria-describedby", fieldNote.id);
      else input.removeAttribute("aria-describedby");
    }
    outA.classList.remove("bad");
    moreA.innerHTML = "";
    if (!conc) return empty(outA, "выберите концентрацию");
    if (!z) return empty(outA, "выберите, что исследуем");

    const c = +conc;
    if (protocol) {
      const calculation = core.calculate(z.id, wA.value, hA.value, c);
      if (calculation.error) return bad(outA, calculation.error);
      if (!calculation.result) return empty(outA, needsHeight ? "введите рост или вес" : "введите вес");
      showProgram(calculation.result);
      moreA.insertAdjacentHTML("beforeend", angioDetails(protocol, calculation));
      return calculation.result.flow;
    }

    const kg = showWeight ? inputNumber(wA.value, validWeight) : null;
    if (Number.isNaN(kg)) return bad(outA, "Проверьте вес: нужно число от 20 до 300 кг");
    if (showWeight && kg === null) return empty(outA, "введите вес");
    const minC = z.minC || REF;
    const base = z.fixedVolume ?? interpolate(kg, z.weightRange, z.volumeRange);
    const rounded = Math.round(core.scaleForConcentration(base, c));
    showProgram({
      volume: Math.min(MAX, rounded), flow: FLOW_MAX, saline: SALINE, volumeCapped: rounded > MAX,
    });

    const basis = kg ? "Расчёт по массе (" + kg + " кг)" : "Фиксированный объём для этой зоны";
    const explanation = basis + ". Базовый объём при " + REF + " мг йода/мл — " + fmt(base) + " мл. " +
      "Поправка на концентрацию: базовый объём · " + REF + " / " + c + ", округление до целого мл." +
      " Скорость задана протоколом для этой зоны. Предел скорости — " + fmt(FLOW_MAX) + " мл/с.";
    moreA.insertAdjacentHTML("beforeend",
      (c < minC ? '<div class="w-warn">Для «' + z.name + '» нужна концентрация от ' + minC +
        ". С " + c + " контраст будет слабее даже с пересчитанным объёмом — сообщите врачу до введения.</div>" : "") +
      (z.warn ? '<div class="w-warn">' + z.warn + "</div>" : "") +
      '<div class="w-rule">Подходит: ' + (z.minC ? z.minC + "–370" : "350 и выше") +
        ". Объём пересчитан на " + c + " (база — " + REF + ").</div>" +
      '<details><summary>Как рассчитано</summary><p>Локальный протокол отделения · ' +
      z.name + ". " + explanation + "</p></details>");
    return FLOW_MAX;
  }

  /* ---------- переключатели ---------- */
  window.RH_TABS($(".w-mode"), el.querySelectorAll(".w-pane"), "contrast-mode", 0);
  $(".w-mode").addEventListener("click", showAccess);
  el.querySelectorAll(".w-conc .pick").forEach(b => b.addEventListener("click", () => {
    conc = b.dataset.c;
    el.querySelectorAll(".w-conc .pick").forEach(x => x.setAttribute("aria-pressed", x === b));
    showPlain();
    showAngio();
  }));
  el.querySelectorAll(".w-zone .pick").forEach(b => b.addEventListener("click", () => {
    zone = b.dataset.z;
    el.querySelectorAll(".w-zone .pick").forEach(x => x.setAttribute("aria-pressed", x === b));
    showAngio();
  }));
  wPlain.addEventListener("input", showPlain);
  wA.addEventListener("input", showAngio);
  hA.addEventListener("input", showAngio);
  showPlain();
  showAngio();
};

/* Доза КТ по DLP — МУ 2.6.1.3584-19 (изменения в МУ 2.6.1.2944-11), таблица 6.1, взрослые.
   E = Σ DLPᵢ × kᵢ (формула 6.7): каждое сканирование — своя строка.
   Лаборант выбирает не анатомическую область, а исследование (STUDIES) — сайт сам берёт область из таблицы МУ (REGIONS).
   Позвоночника в таблице МУ нет — отдел позвоночника считается по области, которую покрывает скан:
   шейный — шея, грудной — грудная клетка, поясничный — брюшная полость, грудной + поясничный — грудь + живот.
   Фантом (Head 16 / Body 32) указан в протоколе дозы аппарата и должен совпадать с подписью области.
   Для КТА ног с захватом аорты и таза в таблице МУ готового коэффициента нет:
   используем ориентировочный k=0,0062 из Saltybaeva et al., Radiology 2014 (PMID 24937693).
   Для КТ кисти k=0,00022 по Radiation Exposure in Patients with Isolated Limb Trauma, 2020 (PMCID 7696613).
   Для КТ всего позвоночника (шея, грудная клетка и брюшная полость) k=0,015 по таблице B12 UNSCEAR 2020/2021.
   Эти три коэффициента являются литературной оценкой, не нормативным расчётом по таблице 6.1 МУ. */
RH_WIDGETS["dose-dlp"] = function (el, { markupOnly = false } = {}) {
  const REGIONS = {                                    // таблица 6.1 МУ: область → коэффициент, мЗв/(мГр·см)
    head:       { name: "голова",                  ph: "Head 16", k: 0.0014,  t: "0,0014" },
    neck:       { name: "шея",                     ph: "Head 16", k: 0.0060,  t: "0,0060" },
    headneck:   { name: "голова + шея",            ph: "Head 16", k: 0.0025,  t: "0,0025" },
    chest:      { name: "грудная клетка",          ph: "Body 32", k: 0.012,   t: "0,012" },
    abd:        { name: "брюшная полость",         ph: "Body 32", k: 0.014,   t: "0,014" },
    pelvis:     { name: "таз",                     ph: "Body 32", k: 0.015,   t: "0,015" },
    chabd:      { name: "грудь + живот",           ph: "Body 32", k: 0.013,   t: "0,013" },
    fullSpine:  { name: "шея + грудь + живот",     ph: "Body 32", k: 0.015,   t: "0,015" },
    abdpel:     { name: "живот + таз",             ph: "Body 32", k: 0.015,   t: "0,015" },
    chabdpel:   { name: "грудь + живот + таз",     ph: "Body 32", k: 0.014,   t: "0,014" },
    // Коэффициент МУ применим только при облучении собственно нижних конечностей.
    legs:       { name: "нижние конечности",       ph: "Body 32", k: 0.00020, t: "0,00020",
                  note: "Коэффициент 0,00020 относится ТОЛЬКО к нижним конечностям без захвата живота и таза." },
    // В МУ 2.6.1.2944-11 (табл. 6.1) нет k для протяжённой КТА «аорта + таз + ноги».
    ctaLegs:    { name: "аорта + таз + ноги",       ph: "Body 32", k: 0.0062,  t: "0,0062",
                  note: "Ориентировочная оценка для КТА нижних конечностей с захватом аорты и таза (Saltybaeva et al., 2014). Это НЕ коэффициент таблицы 6.1 МУ. При ином охвате сканирования число может быть неверным." },
    hand:       { name: "кисть / запястье",        ph: "Body 32", k: 0.00022, t: "0,00022",
                  note: "Для кисти/запястья k=0,00022 взят из клинической литературы (2020), в таблице 6.1 МУ верхние конечности отсутствуют. Это ориентировочная оценка." },
    whole:      { name: "всё тело",                ph: "Body 32", k: 0.017,   t: "0,017" },
  };
  const STUDIES = [                                    // [группа, [исследование, область]]
    ["Голова и шея", [
      ["Головной мозг", "head"], ["КТ-перфузия головного мозга", "head"], ["Пазухи носа", "head"],
      ["Височные кости", "head"], ["Шея", "neck"], ["КТА БЦА", "neck"], ["Голова + шея одним сканом", "headneck"]]],
    ["Позвоночник", [
      ["Шейный отдел", "neck"], ["Грудной отдел", "chest"], ["Поясничный отдел", "abd"],
      ["Грудной + поясничный", "chabd"], ["Весь позвоночник одной серией", "fullSpine"]]],
    ["Грудь", [
      ["ОГК (лёгкие)", "chest"], ["КТА ТЭЛА", "chest"], ["КТА грудной аорты", "chest"]]],
    ["Живот и таз", [
      ["Брюшная полость", "abd"], ["Почки, в т. ч. нативно", "abd"], ["Почки + мочевой пузырь, писография", "abdpel"],
      ["КТА брюшной аорты", "abd"], ["Таз", "pelvis"], ["Живот + таз", "abdpel"]]],
    ["КТА нижних конечностей", [
      ["МСКТ АГ нижних конечностей (от аорты до стоп)", "ctaLegs"]]],
    ["КТ суставов конечностей", [
      ["КТ кисти / запястья", "hand"],
      ["КТ коленных суставов", "legs"],
      ["КТ голеностопного сустава", "legs"],
      ["КТ стопы", "legs"]]],
    ["Несколько областей одним сканом", [
      ["Грудь + живот", "chabd"], ["Грудь + живот + таз", "chabdpel"], ["Вся аорта (грудная + брюшная)", "chabdpel"],
      ["Всё тело", "whole"]]],
  ];
  const ALL = STUDIES.flatMap(([g, list]) => list.map(([name, r]) => ({ id: g + "|" + name, name, r: REGIONS[r] })));
  const SRC = "https://sudact.ru/law/mu-2612944-11-261-ioniziruiushchee-izluchenie-radiatsionnaia-bezopasnost/metodicheskie-ukazaniia/6/tablitsa-6.1/";
  const SRC_CTA = "https://pubmed.ncbi.nlm.nih.gov/24937693/";
  const SRC_HAND = "https://www.mdpi.com/2077-0383/9/11/3609";
  const SRC_FULL_SPINE = "https://www.unscear.org/unscear/uploads/documents/publications/UNSCEAR_2020_21_Annex-A.pdf#page=124";
  const dec = (n, d) => n.toFixed(d).replace(".", ",");
  // Для дистальных конечностей 0,00 мЗв было бы ложным нулём.
  const decDose = n => dec(n, n < 0.001 ? 4 : n < 0.1 ? 3 : 2);
  const esc = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  el.innerHTML =
    '<div class="w-label">Каждое сканирование из протокола дозы — отдельной строкой: исследование и его DLP</div>' +
    '<div class="w-rows"></div>' +
    '<button type="button" class="pick w-add">+ ещё сканирование</button>' +
    '<div class="w-out" aria-live="polite"></div>' +
    '<div class="w-a-more w-sum"></div>' +
    '<div class="w-rule">Фантом в скобках должен совпадать с протоколом дозы на аппарате (Head 16 / Body 32). ' +
      'Не совпадает — эта таблица не подходит, сообщите врачу. ' +
      'Позвоночника в таблице МУ нет — отдел считается по области, которую захватывает скан.<br>' +
      'Основной источник: <a href="' + SRC + '" target="_blank" rel="noopener">МУ 2.6.1.2944-11 (ред. 2019), таблица 6.1, взрослые</a>. ' +
      'Для КТА ног с захватом аорты и таза и для кисти в МУ нет отдельного коэффициента: ' +
      '<a href="' + SRC_CTA + '" target="_blank" rel="noopener">КТА ног (Radiology, 2014)</a>, ' +
      '<a href="' + SRC_HAND + '" target="_blank" rel="noopener">КТ кисти (J. Clin. Med., 2020)</a>. ' +
      'Эти значения — ориентировочная оценка эффективной дозы, а не нормативный коэффициент МУ.</div>';

  if (markupOnly) return;

  const rows = el.querySelector(".w-rows"), out = el.querySelector(".w-out"), sum = el.querySelector(".w-sum");
  let n = 0;

  function addRow() {
    const id = "w-dlp-" + (++n);
    const r = document.createElement("div");
    r.className = "w-row";
    r.innerHTML =
      '<select class="w-input w-sel" aria-label="Исследование">' +
        '<option value="">Что сканировали…</option>' +
        STUDIES.map(([g, list]) => '<optgroup label="' + esc(g) + '">' +
          list.map(([name, r]) => '<option value="' + esc(g + "|" + name) + '">' + esc(name) + " (" + REGIONS[r].ph + ")</option>").join("") +
          "</optgroup>").join("") +
      "</select>" +
      '<input id="' + id + '" class="w-input w-dlp" type="text" inputmode="decimal" autocomplete="off" placeholder="DLP" aria-label="DLP, мГр·см">' +
      '<span class="w-unit">мГр·см</span>' +
      '<button type="button" class="w-del" aria-label="Убрать строку">×</button>' +
      '<div class="w-study-note" aria-live="polite"></div>';
    const select = r.querySelector(".w-sel");
    const note = r.querySelector(".w-study-note");
    select.addEventListener("change", () => {
      note.innerHTML = ALL.find(study => study.id === select.value)?.r === REGIONS.fullSpine
        ? '<div class="w-rule">Ориентировочная эффективная доза для взрослых при фантоме Body 32. ' +
          '<mark>Используется зарубежный коэффициент 0,015 мЗв/(мГр·см). Источник — ' +
          '<a href="' + SRC_FULL_SPINE + '" target="_blank" rel="noopener">отчёт UNSCEAR 2020/2021, таблица B12</a>.</mark></div>'
        : "";
      show();
    });
    r.querySelector(".w-dlp").addEventListener("input", show);
    r.querySelector(".w-del").addEventListener("click", () => { r.remove(); show(); });
    rows.appendChild(r);
    show();
  }

  function show() {
    const list = Array.from(rows.querySelectorAll(".w-row"));
    list.forEach(r => { r.querySelector(".w-del").hidden = list.length < 2; });
    out.classList.remove("bad");
    sum.innerHTML = "";
    let total = 0, used = [], notices = new Set(), err = "";
    list.forEach(r => {
      const st = ALL.find(x => x.id === r.querySelector(".w-sel").value), reg = st && st.r;
      const raw = r.querySelector(".w-dlp").value.trim().replace(",", ".");
      if (!reg && !raw) return;                                        // пустая строка — пропускаем
      if (!reg) { err = err || "выберите исследование"; return; }
      if (!raw) { err = err || "введите DLP"; return; }
      if (!/^\d+(\.\d+)?$/.test(raw) || +raw <= 0 || +raw > 20000) { err = "Проверьте DLP: нужно число в мГр·см"; return; }
      const e = +raw * reg.k;
      total += e;
      used.push(st.name + " → " + reg.name + ": " + dec(+raw, raw.includes(".") ? 1 : 0) + " × " + reg.t + " = " + decDose(e) + " мЗв");
      if (reg.note) notices.add(reg.note);
    });
    if (err === "Проверьте DLP: нужно число в мГр·см") { out.classList.add("bad"); out.innerHTML = '<span class="w-hint">' + err + "</span>"; return; }
    if (!used.length || err) { out.innerHTML = '<span class="w-num">—</span><span class="w-hint">' + (err || "выберите исследование и введите DLP") + "</span>"; return; }
    out.innerHTML = '<span class="w-num">' + decDose(total) + " мЗв</span>";
    sum.innerHTML = used.map(t => '<div class="w-line w-small">' + t + "</div>").join("") +
      Array.from(notices).map(t => '<div class="w-rule"><strong>Важно:</strong> ' + t + "</div>").join("");
  }

  el.querySelector(".w-add").addEventListener("click", addRow);
  addRow();
};

/* Разбор исследования: получилось ли исследование.
   Пороги — из литературы, источники в карточке content/guides/quality.md:
   артерии: > 200 HU диагностично (Horehledova 2018), 250 HU — общепринятый «хороший» уровень (Radiopaedia, КТ-ангиография лёгочных артерий);
   ТЭЛА: лёгочный ствол 210–300 HU по разным работам, 250 — общепринятый; аорта ярче ствола — поздно;
   ноги: аорта > 200 HU (Horehledova 2018); артерии голеней не видны — болюс обогнали;
   БЦА: меряют дугу аорты (крупный сосуд, там же стоит триггер), пороги — как для любой артерии;
   живот, артериальная: аорта 290–360 HU типично (Radiopaedia, late arterial phase), > 280 HU — оптимально; < 200 — слабо;
   живот, венозная: печень > 110 HU (Radiopaedia, portal venous phase), приемлемо от 92 HU (опрос радиологов, цит. по Duke); пёстрая селезёнка — ещё артериальная (LI-RADS);
   почки: паренхиматозная — почка однородная, «двухцветная» = рано (Radiopaedia, CT renal mass);
   грудная клетка: HU-порога для рутинной КТ в литературе нет — чек-лист ошибок.
   MAX_HU 1000 — не порог качества, а защита от опечатки / ROI на кальцинате.
   Поле: { k, label, opt — необязательное, check — галочка «вижу проблему», fix — что делать }. */
RH_WIDGETS["quality-check"] = function (el, { markupOnly = false } = {}) {
  const hu = (k, label, opt) => ({ k, label, opt });
  const chk = (k, label, fix, plan) => ({ k, label, check: true, fix, plan });
  const CHEST = [
    chk("apex", "Верхушки лёгких обрезаны", "Начинать на 2–3 см выше ключиц."),
    chk("base", "Задние синусы обрезаны", "Заканчивать ниже задних синусов. Смотреть на боковой топограмме."),
    chk("breath", "Лёгкие «смазаны» дыханием", "«Вдохнуть и не дышать». Убедиться, что понял."),
    chk("arms", "Полосы от рук", "Руки за голову."),
  ];
  const ZONES = [
    { id: "bca",   name: "БЦА",   fields: [hu("a", "Дуга аорты, HU")], rule: "bca" },
    { id: "pe",    name: "ТЭЛА",  fields: [hu("a", "Лёгочный ствол, HU"), hu("b", "Аорта, HU (можно не мерить)", true)], rule: "pe" },
    { id: "aorta", name: "Аорта", fields: [hu("a", "Аорта, HU")], rule: "artery" },
    { id: "arms",  name: "Руки",  fields: [hu("a", "Плечевая артерия, HU")], rule: "artery" },
    { id: "legs",  name: "Ноги",  fields: [hu("a", "Брюшная аорта, HU"), { k: "shin", label: "Артерии голеней видны?", yesno: true }], rule: "legs" },
    { id: "abd",   name: "Живот", phases: [
      { id: "art", name: "Артериальная", fields: [hu("a", "Аорта на уровне чревного ствола, HU")], rule: "abdArt" },
      { id: "ven", name: "Венозная", when: "60–75 с", fields: [hu("a", "Печень, HU"), chk("spleen", "Селезёнка пёстрая")], rule: "abdVen" },
    ] },
    { id: "kid",   name: "Почки", phases: [
      { id: "par", name: "Паренхиматозная", when: "80–120 с", fields: [
        chk("two", "Почка «двухцветная»: край ярче середины", "Рано.", "early"),
      ], rule: "check" },
      { id: "exc", name: "Экскреторная", when: "5–10 минут", fields: [
        chk("pelvis", "В лоханках нет контраста", "Рано.", "early"),
      ], rule: "check" },
    ] },
    { id: "chest", name: "Грудная клетка", phases: [
      { id: "plain", name: "Без контраста", fields: CHEST, rule: "check" },
      { id: "cont",  name: "С контрастом", when: "60–70 с", fields: CHEST.concat([
        chk("vein", "Полосы от вен", "Рано.", "early"),
      ]), rule: "check" },
    ] },
  ];
  const GOOD = 250, OK = 200, PE_OK = 210, ABD_GOOD = 280, LIVER_GOOD = 110, LIVER_OK = 92, MAX_HU = 1000;

  el.innerHTML =
    '<div class="w-label">Что разбираем</div>' +
    '<div class="picks w-zone">' +
      ZONES.map(z => '<button type="button" class="pick" data-z="' + z.id + '" aria-pressed="false">' + z.name + "</button>").join("") +
    "</div>" +
    '<div class="w-qphase"></div>' +
    '<div class="w-qfields"></div>' +
    '<div class="w-out" aria-live="polite"></div>' +
    '<div class="w-a-more w-qmore"></div>' +
    '<div class="w-rule">Кружок — на полпросвета, не на стенке, не на кальцинате.</div>';

  if (markupOnly) return;

  const phaseBox = el.querySelector(".w-qphase"), box = el.querySelector(".w-qfields"),
        out = el.querySelector(".w-out"), more = el.querySelector(".w-qmore");
  let zone = null, step = null; // step — зона без фаз или выбранная фаза
  const num = i => { const r = i.value.trim().replace(",", ".").replace(/[−–]/, "-"); if (!r) return null; return /^-?\d+(\.\d+)?$/.test(r) ? +r : NaN; };
  const verdict = (cls, big, hint) => { out.className = "w-out q-" + cls; out.innerHTML = '<span class="w-num">' + big + "</span>" + (hint ? '<span class="w-hint">' + hint + "</span>" : ""); };
  const lines = arr => { more.innerHTML = arr.map(t => '<div class="w-line">' + t + "</div>").join(""); };
  const press = (sel, attr, id) => el.querySelectorAll(sel).forEach(x => x.setAttribute("aria-pressed", x.dataset[attr] === id));

  function pickZone(id) {
    zone = ZONES.find(z => z.id === id); step = null;
    press(".w-zone .pick", "z", id);
    box.innerHTML = "";
    if (zone.phases) {
      phaseBox.innerHTML = '<div class="w-label">Фаза</div><div class="picks w-ph">' +
        zone.phases.map(p => '<button type="button" class="pick" data-p="' + p.id + '" aria-pressed="false">' + p.name + "</button>").join("") + "</div>";
      phaseBox.querySelectorAll(".pick").forEach(b => b.addEventListener("click", () => pickStep(zone.phases.find(p => p.id === b.dataset.p))));
      if (zone.phases.length === 1) return pickStep(zone.phases[0]);
      return show();
    }
    phaseBox.innerHTML = "";
    pickStep(zone);
  }

  function pickStep(s) {
    step = s;
    if (zone.phases) press(".w-ph .pick", "p", s.id);
    box.innerHTML = s.fields.map(f => f.yesno
      ? '<fieldset class="w-field"><legend class="w-label">' + f.label + '</legend><label><input type="radio" name="q-' + f.k + '" value="yes"> Да</label> &nbsp; <label><input type="radio" name="q-' + f.k + '" data-k="' + f.k + '" value="no"> Нет</label></fieldset>'
      : f.check
      ? '<label class="w-chk"><input type="checkbox" data-k="' + f.k + '"> ' + f.label + "</label>"
      : '<div class="w-field"><label class="w-label" for="q-' + f.k + '">' + f.label + "</label>" +
        '<input id="q-' + f.k + '" data-k="' + f.k + '" class="w-input" type="text" inputmode="decimal" autocomplete="off" placeholder="HU"></div>').join("");
    if (s.rule === "check") box.insertAdjacentHTML("afterbegin", '<div class="w-label">Отметьте, что видите</div>');
    box.querySelectorAll("input").forEach(i => i.addEventListener(["checkbox", "radio"].includes(i.type) ? "change" : "input", show));
    show();
  }

  /* Работа над ошибками: что проверить по порядку, от частого к редкому */
  const ROI = "«Куда ставить триггер»", CATH = "«Частые вопросы о катетерах»", VOL = "«Расчёт объёма контраста»";
  const MON = "Где стоял кружок? Нужно в аорте (ТЭЛА — в лёгочном стволе), не в вене, не на кальцинате. → " + ROI;
  const DOC = "Всё было правильно? Покажите врачу — это может быть не ваша ошибка.";
  const PLANS = {
    pale: () => [
      MON,
      "Катетер синий или в кисти? Нужен зелёный или розовый, в локте. → " + CATH,
      "Объём совпал с калькулятором? → " + VOL,
      "Инжектор останавливался по давлению?",
      "Был отёк в месте укола?",
    ],
    late: () => [
      MON,
      "Запускали вручную? Жмите сразу, как пришёл контраст.",
      "Была пауза перед сканом?",
    ],
    early: w => [
      "Скан — через " + w + ".",
      "Время считать от начала введения, не от конца.",
    ],
    overtook: () => [
      "Сразу скажите врачу: нужен ещё скан голеней.",
      "Это не ваша ошибка.",
    ],
  };
  let plan = [];
  const todo = (key, arg) => { if (!plan.some(p => p[0] === key)) plan.push([key, arg]); };

  function artery(v, what) {
    if (v >= GOOD) return verdict("good", "Отлично", what + " " + v + " HU");
    if (v >= OK)   return verdict("ok", "Годится", what + " " + v + " HU — на грани");
    todo("pale");
    return verdict("bad", "Слабо", what + " " + v + " HU — мало");
  }

  function show() {
    plan = [];
    evaluate();
    if (!plan.length) return;
    const steps = [];
    plan.flatMap(([k, a]) => PLANS[k](a)).forEach(t => {
      if (t.startsWith(MON)) { if (steps.some(x => x.startsWith(MON))) return; }
      if (!steps.includes(t)) steps.push(t);
    });
    if (plan.some(([k]) => k !== "overtook")) steps.push(DOC);
    more.insertAdjacentHTML("beforeend",
      '<div class="w-steps"><div class="w-label">Что проверить</div><ol>' +
      steps.map(t => "<li>" + t + "</li>").join("") + "</ol></div>");
  }

  function evaluate() {
    more.innerHTML = "";
    if (!zone) return verdict("none", "—", "выберите, что разбираем");
    if (!step) return verdict("none", "—", "выберите фазу");

    if (step.rule === "check") {
      const bad = step.fields.filter(f => box.querySelector('[data-k="' + f.k + '"]').checked);
      if (!bad.length) return verdict("good", "Хорошо", "");
      verdict("bad", "Плохо", "");
      bad.forEach(f => f.plan && todo(f.plan, step.when));
      return lines(bad.map(f => "<b>" + f.label + ".</b> " + f.fix));
    }

    const v = {}, c = {};
    if (step.rule === "legs" && !box.querySelector('input[name="q-shin"]:checked')) return verdict("none", "—", "Укажите, видны ли артерии голеней");
    c.shin = !!box.querySelector('input[name="q-shin"][value="no"]:checked');
    box.querySelectorAll('input[type="checkbox"]').forEach(i => { c[i.dataset.k] = i.checked; });
    for (const i of box.querySelectorAll('input[type="text"]')) {
      v[i.dataset.k] = num(i);
      if (Number.isNaN(v[i.dataset.k])) return verdict("bad", "?", "Нужно число, например 280");
    }
    if (step.fields.some(f => !f.opt && !f.check && v[f.k] === null)) return verdict("none", "—", "введите HU");
    if (Object.values(v).some(x => x !== null && x > MAX_HU)) return verdict("bad", "?", "Больше 1000 HU — опечатка или кальцинат");

    switch (step.rule) {
      case "artery": return artery(v.a, "Артерия");

      case "bca": return artery(v.a, "Дуга аорты");          // мерим в дуге, а не в сонной: крупнее, проще попасть

      case "pe":
        if (v.a >= GOOD) verdict("good", "Отлично", "Лёгочный ствол " + v.a + " HU");
        else if (v.a >= PE_OK) verdict("ok", "Годится", "Лёгочный ствол " + v.a + " HU — на грани");
        else { verdict("bad", "Слабо", "Лёгочный ствол " + v.a + " HU — мало"); todo("pale"); }
        if (v.b !== null && v.b > v.a) { lines(["<b>Аорта ярче ствола — запуск поздно.</b>"]); todo("late"); }
        return;

      case "legs":
        if (v.a < OK) { todo("pale"); return verdict("bad", "Слабо", "Аорта " + v.a + " HU — мало"); }
        if (c.shin) {
          todo("overtook");
          verdict("bad", "Обогнали болюс", "Голени пустые");
          return;
        }
        return v.a >= GOOD ? verdict("good", "Отлично", "Аорта " + v.a + " HU")
                           : verdict("ok", "Годится", "Аорта " + v.a + " HU — на грани");

      case "abdArt":
        if (v.a >= ABD_GOOD) return verdict("good", "Отлично", "Аорта " + v.a + " HU");
        if (v.a >= OK) return verdict("ok", "Годится", "Аорта " + v.a + " HU — на грани");
        todo("pale");
        return verdict("bad", "Слабо", "Аорта " + v.a + " HU — мало");

      case "abdVen": {
        const tips = [];
        if (v.a < LIVER_OK) tips.push("Печень жирная (тёмная и без контраста)? Тогда это не ошибка.");
        if (c.spleen) todo("early", step.when);
        else if (v.a < LIVER_OK) todo("pale");
        if (c.spleen) verdict("bad", "Рано", "Ещё артериальная фаза");
        else if (v.a >= LIVER_GOOD) verdict("good", "Отлично", "Печень " + v.a + " HU");
        else if (v.a >= LIVER_OK) verdict("ok", "Годится", "Печень " + v.a + " HU — на грани");
        else verdict("bad", "Слабо", "Печень " + v.a + " HU — мало");
        return lines(tips);
      }

    }
  }

  el.querySelectorAll(".w-zone .pick").forEach(b => b.addEventListener("click", () => pickZone(b.dataset.z)));
  show();
};
