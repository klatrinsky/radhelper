/* Калькуляторы лаборанта из assets/js/widgets.js — проверяем так, как ими пользуются: нажали кнопку, ввели число, прочитали ответ.
   Ожидаемые цифры посчитаны руками по правилам из комментариев assets/js/widgets.js, а не скопированы из кода. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { widget } = require("./env");

/* ---------- Объём контраста ---------- */
function contrast() {
  const w = widget("contrast-volume");
  return {
    ...w,
    conc: c => w.click('.w-conc [data-c="' + c + '"]'),
    angio: () => w.click('.w-mode [data-mode="angio"]'),
    zone: z => w.click('.w-zone [data-z="' + z + '"]'),
    plain: () => w.text('[data-pane="plain"] .w-out'),
    plainVolume: () => w.text('[data-pane="plain"] .w-num'),
    out: () => w.text(".w-a-out"),
    more: () => w.text(".w-a-more"),
    warnings: () => [...w.el.querySelectorAll(".w-a-more .w-warn")].map(node => node.textContent).join(" "),
    details: () => w.text(".w-a-more details"),
  };
}

function checkBolus(c, concentration, volume, flow) {
  const decimal = value => String(value).replace(".", ",");
  const rate = decimal(flow.toFixed(1));
  assert.match(c.out(), new RegExp("(^| )" + volume + " мл"));
  assert.ok(c.more().includes("Скорость: " + rate + " мл/с"));
  assert.ok(c.more().includes("Физраствор: 50 мл, " + rate + " мл/с"));
  assert.ok(c.details().includes("Фактическая масса йода " + decimal(volume * concentration / 1000) + " г"));
  assert.ok(c.details().includes("Скорость поступления йода (IDR) " + decimal(Math.round(flow * concentration) / 1000) + " г/с"));
  assert.ok(c.details().includes("Продолжительность введения РКП " + decimal((volume / flow).toFixed(1)) + " с"));
  assert.match(c.details(), /Локальный протокол для взрослых/);
}

test("контраст: без концентрации ничего не считает", () => {
  const c = contrast();
  c.type("#w-weight", "70");
  assert.match(c.plain(), /выберите концентрацию/);
});

test("контраст, не ангио: вес × коэффициент, округление до мл", () => {
  const cases = [  // [концентрация, вес, мл]
    [350, "70", "98 мл"], [300, "70", "112 мл"], [320, "70", "105 мл"], [370, "70", "91 мл"], [400, "70", "84 мл"],
    [350, "70,5", "99 мл"],      // 98,7 → 99, запятая как разделитель
    [350, "70.5", "99 мл"],
  ];
  for (const [conc, kg, ml] of cases) {
    const c = contrast(); c.conc(conc); c.type("#w-weight", kg);
    assert.equal(c.plainVolume(), ml, conc + " мг/мл, " + kg + " кг");
  }
});

test("контраст, не ангио: потолок 150 мл", () => {
  const c = contrast(); c.conc(300); c.type("#w-weight", "120");     // 192 → 150
  assert.equal(c.plainVolume(), "150 мл");
  assert.equal(c.text('[data-pane="plain"] .w-out > span.w-hint'), "максимум");
  c.conc(350); c.type("#w-weight", "107");                           // 149,8 → 150 — ровно на потолке, без «максимум»
  assert.equal(c.plainVolume(), "150 мл");
  assert.doesNotMatch(c.plain(), /максимум/);
});

test("контраст, не ангио: мусор и нереальный вес — ошибка, а не число", () => {
  for (const kg of ["15", "301", "7o", "70 кг", "-70"]) {
    const c = contrast(); c.conc(350); c.type("#w-weight", kg);
    assert.match(c.plain(), /Проверьте вес/, "вес «" + kg + "»");
  }
});

test("контраст: коэффициенты дают одну и ту же дозу йода (≈480 мг/кг)", () => {
  for (const conc of [300, 320, 350, 370, 400]) {
    const c = contrast(); c.conc(conc); c.type("#w-weight", "50");   // 50 кг — без потолка
    const mgPerKg = parseInt(c.plainVolume(), 10) * conc / 50;
    assert.ok(mgPerKg >= 470 && mgPerKg <= 500, conc + ": " + mgPerKg + " мг йода/кг");
  }
});

test("контраст, ангио БЦА: 60–100 кг → 50–70 мл при 350, пересчёт на другую концентрацию", () => {
  let c = contrast(); c.conc(350); c.angio(); c.zone("bca"); c.type("#w-a-weight", "80");
  assert.equal(c.out(), "60 мл");
  assert.match(c.more(), /Скорость: 4,5 мл\/с/);
  assert.doesNotMatch(c.more(), /нужна концентрация/);

  c = contrast(); c.conc(320); c.angio(); c.zone("bca"); c.type("#w-a-weight", "80");
  assert.equal(c.out(), "66 мл");                                    // 60 × 350 / 320 = 65,6
  assert.doesNotMatch(c.more(), /нужна концентрация/);               // 320 для БЦА допустима

  c = contrast(); c.conc(300); c.angio(); c.zone("bca"); c.type("#w-a-weight", "80");
  assert.equal(c.out(), "70 мл");                                    // 60 × 350 / 300
  assert.match(c.more(), /нужна концентрация от 320/);
});

test("контраст, ангио ТЭЛА: флакон 50 мл при 350+, ниже — пересчёт и предупреждение", () => {
  const c = contrast(); c.angio(); c.zone("pe");
  assert.equal(c.$("#w-a-weight").parentElement.hidden, false);
  assert.equal(c.$("#w-a-height").parentElement.hidden, false);
  for (const [conc, ml] of [[300, 58], [320, 55], [350, 50], [370, 50], [400, 50]]) {
    c.conc(conc);
    assert.equal(c.out(), conc < 350 ? ml + " мл" : "1 флакон 50 мл");
    checkBolus(c, conc, ml, 4.5);
    assert.match(c.details(), /базовый объём 50 мл и скорость 4,5 мл\/с/);
    assert.equal(c.warnings().includes("меньше йода в секунду"), conc < 350);
    assert.doesNotMatch(c.more(), /47–48|ИМТ|При ожирении/);
  }
});

test("контраст, ангио ТЭЛА: ИМТ и предупреждение с 30 кг/кв.м без изменения объёма", () => {
  const c = contrast(); c.conc(350); c.angio(); c.zone("pe");
  c.type("#w-a-weight", "97,2");
  assert.doesNotMatch(c.more(), /ИМТ/);
  c.type("#w-a-height", "180");
  for (const [kg, bmi, warn] of [["97,19", "29,9", false], ["97,2", "30,0", true], ["100", "30,9", true]]) {
    c.type("#w-a-weight", kg);
    assert.ok(c.more().includes("ИМТ " + bmi + " кг/кв.м"));
    assert.equal(c.warnings(), warn ?
      "При ожирении стандартного объёма РКП может быть недостаточно. Согласуйте параметры контрастирования с врачом" : "");
    checkBolus(c, 350, 50, 4.5);
  }
  c.type("#w-a-weight", "");
  assert.equal(c.out(), "1 флакон 50 мл");
  assert.doesNotMatch(c.more(), /ИМТ|При ожирении/);
});

test("контраст, ангио ноги: объём и скорость растут с весом, за краями — крайние значения", () => {
  const cases = [["55", "80 мл", "3,0"], ["92,5", "110 мл", "3,6"], ["130", "140 мл", "4,2"], ["40", "80 мл", "3,0"], ["160", "140 мл", "4,2"]];
  for (const [kg, ml, flow] of cases) {
    const c = contrast(); c.conc(350); c.angio(); c.zone("legs"); c.type("#w-a-weight", kg);
    assert.equal(c.out(), ml, kg + " кг");
    assert.match(c.more(), new RegExp("Скорость: " + flow + " мл/с"), kg + " кг");
  }
});

test("контраст, ангио ноги: пересчёт обеих величин при всех концентрациях", () => {
  const c = contrast(); c.angio(); c.zone("legs");
  const cases = [
    [300, [[93, 3.5], [128, 4.2], [150, 4.5]]],
    [320, [[88, 3.3], [120, 3.9], [150, 4.5]]],
    [350, [[80, 3], [110, 3.6], [140, 4.2]]],
    [370, [[76, 2.8], [104, 3.4], [132, 4]]],
    [400, [[70, 2.6], [96, 3.2], [123, 3.7]]],
  ];
  for (const [conc, results] of cases) {
    c.conc(conc);
    for (const [index, kg] of ["55", "92,5", "130"].entries()) {
      c.type("#w-a-weight", kg);
      checkBolus(c, conc, ...results[index]);
      assert.match(c.warnings(), /выраженном нарушении периферического кровотока/);
      const capped = index === 2 && conc < 350;
      assert.equal(c.warnings().includes("Расчётная масса йода не обеспечивается полностью"), capped);
      assert.equal(c.warnings().includes("Расчётная скорость поступления йода не достигается"), capped);
      assert.doesNotMatch(c.warnings(), /меньше йода в секунду/);
    }
  }
  c.conc(300);
  c.type("#w-a-weight", "112");
  checkBolus(c, 300, 147, 4.5);
  assert.match(c.warnings(), /Сработал предел скорости 4,5 мл\/с/);
  assert.doesNotMatch(c.warnings(), /предел объёма/);
  assert.match(c.details(), /базовый объём 125,6 мл и скорость 3,912 мл\/с/);
  assert.match(c.details(), /Сработал предел скорости/);
});

test("контраст, ангио вся аорта: масса имеет приоритет, рост даёт ориентировочную оценку", () => {
  const c = contrast(); c.conc(350); c.angio(); c.zone("aorta-full");
  assert.match(c.out(), /введите рост или вес/);
  const cases = [
    [300, [117, 146, 150]], [320, [109, 137, 150]], [350, [100, 125, 150]],
    [370, [95, 118, 142]], [400, [88, 109, 131]],
  ];
  for (const [conc, volumes] of cases) {
    c.conc(conc);
    c.type("#w-a-weight", "");
    for (const [index, cm] of ["160", "175", "190"].entries()) {
      c.type("#w-a-height", cm);
      checkBolus(c, conc, volumes[index], 4.5);
      assert.match(c.more(), /Ориентировочный расчёт по росту/);
      assert.match(c.details(), /Эмпирическая зависимость по росту/);
    }
    for (const [index, kg] of ["60", "80", "100"].entries()) {
      c.type("#w-a-weight", kg);
      checkBolus(c, conc, volumes[index], 4.5);
      assert.doesNotMatch(c.more(), /Ориентировочный/);
      assert.match(c.details(), /Эмпирическая зависимость по массе/);
      assert.match(c.details(), /протяжённости и продолжительности сканирования/);
      assert.equal(c.warnings().includes("Расчётная масса йода не обеспечивается полностью"), index === 2 && conc < 350);
    }
  }
  c.conc(300);
  c.type("#w-a-weight", "83,6"); // 129,5 × 350 / 300 > 150, при округлении получилось бы 151
  assert.equal(c.out(), "150 млмаксимум");
  assert.match(c.details(), /Сработал предел объёма 150 мл/);
  c.type("#w-a-weight", "83"); // 128,75 × 350 / 300 > 150, при округлении получилось бы 150
  assert.match(c.warnings(), /Расчётная масса йода не обеспечивается полностью/);
});

test("контраст, ангио: пустые и некорректные поля, очистка предыдущего результата", () => {
  const c = contrast(); c.conc(350); c.angio();
  for (const zone of ["pe", "aorta-full", "legs"]) {
    c.zone(zone);
    c.type("#w-a-height", "");
    c.type("#w-a-weight", "");
    if (zone === "pe") assert.equal(c.out(), "1 флакон 50 мл");
    else {
      assert.match(c.out(), /введите/);
      assert.equal(c.details(), "");
    }
    for (const input of ["19", "301", "80 кг", "1e2", "Infinity"]) {
      c.type("#w-a-weight", input);
      assert.match(c.out(), /Проверьте вес/);
      assert.equal(c.more(), "");
    }
    c.type("#w-a-weight", "");
    for (const input of ["119", "221", "170 см", "NaN"]) {
      c.type("#w-a-height", input);
      if (zone === "legs") assert.match(c.out(), /введите вес/);
      else assert.match(c.out(), /Проверьте рост/);
      assert.equal(c.more(), "");
    }
    c.type("#w-a-weight", "80");
    if (zone === "aorta-full") assert.equal(c.out(), "125 мл");
    if (zone === "legs") assert.equal(c.out(), "100 мл");
  }
});

test("контраст, ангио руки и часть аорты: прежние объёмы, скорость и промывка", () => {
  const c = contrast(); c.angio();
  c.type("#w-a-weight", "80");
  for (const [conc, aorta, arms] of [[300, 105, 93], [320, 98, 88], [350, 90, 80], [370, 85, 76], [400, 79, 70]]) {
    c.conc(conc);
    for (const [zone, ml] of [["aorta-part", aorta], ["arms", arms]]) {
      c.zone(zone);
      assert.equal(c.out(), ml + " мл");
      assert.match(c.more(), /Скорость: 4,5 мл\/с/);
      assert.match(c.more(), /Физраствор: 50 мл, 4,5 мл\/с/);
      assert.equal(c.warnings().includes("нужна концентрация от 350"), conc < 350);
      assert.equal(c.warnings().includes("Катетер — в руку"), zone === "arms");
      assert.doesNotMatch(c.details(), /IDR/);
    }
  }
});

test("контраст, ангио: ни одна зона ни при какой концентрации не превышает 150 мл и 4,5 мл/с", () => {
  for (const conc of [300, 320, 350, 370, 400])
    for (const z of ["bca", "pe", "aorta-part", "aorta-full", "arms", "legs"])
      for (const kg of ["20", "60", "100", "300"]) {
        const c = contrast(); c.conc(conc); c.angio(); c.zone(z);
        c.type("#w-a-weight", kg); c.type("#w-a-height", "220");
        const ml = parseInt(c.out(), 10), flow = parseFloat(c.more().match(/Скорость: ([\d,]+)/)[1].replace(",", "."));
        if (!isNaN(ml)) assert.ok(ml <= 150, z + " " + conc + " " + kg + ": " + ml);
        assert.ok(flow <= 4.5, z + " " + conc + " " + kg + ": " + flow);
      }
});

/* ---------- Доза по DLP ---------- */
test("доза: одно сканирование, DLP × коэффициент области", () => {
  const w = widget("dose-dlp");
  w.select(".w-sel", "Грудь|ОГК (лёгкие)");
  w.type(".w-dlp", "400");
  assert.equal(w.text(".w-out"), "4,80 мЗв");                        // 400 × 0,012
});

test("доза: несколько сканирований складываются", () => {
  const w = widget("dose-dlp");
  w.select(".w-row:nth-child(1) .w-sel", "Голова и шея|Головной мозг");
  w.type(".w-row:nth-child(1) .w-dlp", "1000");                      // 1,40
  w.click(".w-add");
  w.select(".w-row:nth-child(2) .w-sel", "Голова и шея|КТА БЦА");
  w.type(".w-row:nth-child(2) .w-dlp", "500,5");                     // 3,003
  assert.equal(w.text(".w-out"), "4,40 мЗв");
});

test("доза: весь позвоночник использует коэффициент UNSCEAR и показывает источник сразу", () => {
  const w = widget("dose-dlp");
  w.select(".w-sel", "Позвоночник|Весь позвоночник одной серией");
  assert.match(w.text(".w-study-note"), /0,015.*таблица B12/);
  w.type(".w-dlp", "600");
  assert.equal(w.text(".w-out"), "9,00 мЗв");
  w.select(".w-sel", "Позвоночник|Грудной + поясничный");
  assert.equal(w.text(".w-study-note"), "");
  assert.equal(w.text(".w-out"), "7,80 мЗв");
  assert.match(w.text(".w-sum"), /600 × 0,013/);
});

test("доза: КТ коленных суставов использует коэффициент нижних конечностей", () => {
  const w = widget("dose-dlp");
  const study = "КТ суставов конечностей|КТ коленных суставов";
  w.select(".w-row:nth-child(1) .w-sel", study);
  w.type(".w-row:nth-child(1) .w-dlp", "80,5");
  assert.equal(w.text(".w-out"), "0,016 мЗв");
  assert.match(w.text(".w-sum"), /КТ коленных суставов → нижние конечности: 80,5 × 0,00020 = 0,016 мЗв/);
  w.click(".w-add");
  w.select(".w-row:nth-child(2) .w-sel", study);
  w.type(".w-row:nth-child(2) .w-dlp", "44,5");
  assert.equal(w.text(".w-out"), "0,025 мЗв");
});

test("доза: КТА БЦА и позвоночник берут коэффициент области скана, а не головы", () => {
  const cases = [["Голова и шея|КТА БЦА", 0.006], ["Позвоночник|Поясничный отдел", 0.014], ["Позвоночник|Шейный отдел", 0.006],
    ["Несколько областей одним сканом|Вся аорта (грудная + брюшная)", 0.014]];
  for (const [study, k] of cases) {
    const w = widget("dose-dlp"); w.select(".w-sel", study); w.type(".w-dlp", "1000");
    assert.equal(w.text(".w-out"), (1000 * k).toFixed(2).replace(".", ",") + " мЗв", study);
  }
});

test("доза: ошибки ввода", () => {
  let w = widget("dose-dlp");
  assert.match(w.text(".w-out"), /—/);
  w.type(".w-dlp", "300");
  assert.match(w.text(".w-out"), /выберите исследование/);
  for (const bad of ["0", "abc", "25000"]) {
    w = widget("dose-dlp"); w.select(".w-sel", "Грудь|ОГК (лёгкие)"); w.type(".w-dlp", bad);
    assert.match(w.text(".w-out"), /Проверьте DLP/, bad);
  }
});

/* ---------- Получилось ли исследование ---------- */
function quality(zone, phase) {
  const w = widget("quality-check");
  w.click('.w-zone [data-z="' + zone + '"]');
  if (phase) w.click('.w-ph [data-p="' + phase + '"]');
  return { ...w, hu: (k, v) => w.type('[data-k="' + k + '"]', v), verdict: () => w.text(".w-out .w-num"), more: () => w.text(".w-qmore") };
}

test("качество, артерии: ≥ 250 отлично, 200–249 годится, < 200 слабо", () => {
  for (const zone of ["aorta", "arms", "bca"])
    for (const [hu, v] of [["250", "Отлично"], ["249", "Годится"], ["200", "Годится"], ["199", "Слабо"], ["-5", "Слабо"]]) {
      const q = quality(zone); q.hu("a", hu);
      assert.equal(q.verdict(), v, zone + " " + hu);
    }
  const q = quality("aorta"); q.hu("a", "150");
  assert.match(q.more(), /Что проверить/);
});

test("качество, ТЭЛА: порог ствола 210, аорта ярче ствола — поздно", () => {
  let q = quality("pe"); q.hu("a", "210"); assert.equal(q.verdict(), "Годится");
  q = quality("pe"); q.hu("a", "209"); assert.equal(q.verdict(), "Слабо");
  q = quality("pe"); q.hu("a", "300"); q.hu("b", "350");
  assert.equal(q.verdict(), "Отлично");
  assert.match(q.more(), /Аорта ярче ствола/);
  q = quality("pe"); q.hu("a", "300"); q.hu("b", "");
  assert.doesNotMatch(q.more(), /Аорта ярче/);
});

test("качество, ноги: пустые голени при хорошей аорте — обогнали болюс", () => {
  const q = quality("legs"); q.hu("a", "320"); q.check('[data-k="shin"]');
  assert.equal(q.verdict(), "Обогнали болюс");
  assert.match(q.more(), /нужен ещё скан голеней/);
});

test("качество, живот: артериальная ≥ 280, венозная — печень ≥ 110 / ≥ 92, пёстрая селезёнка — рано", () => {
  for (const [hu, v] of [["280", "Отлично"], ["279", "Годится"], ["199", "Слабо"]]) {
    const q = quality("abd", "art"); q.hu("a", hu); assert.equal(q.verdict(), v, "арт " + hu);
  }
  for (const [hu, v] of [["110", "Отлично"], ["109", "Годится"], ["92", "Годится"], ["91", "Слабо"]]) {
    const q = quality("abd", "ven"); q.hu("a", hu); assert.equal(q.verdict(), v, "вен " + hu);
  }
  const q = quality("abd", "ven"); q.hu("a", "120"); q.check('[data-k="spleen"]');
  assert.equal(q.verdict(), "Рано");
  assert.match(q.more(), /Скан — через 60–75 с/);
});

test("качество: > 1000 HU и мусор — не оценка, а ошибка", () => {
  let q = quality("aorta"); q.hu("a", "1001"); assert.equal(q.verdict(), "?");
  q = quality("aorta"); q.hu("a", "2o0"); assert.equal(q.verdict(), "?");
  q = quality("aorta"); q.hu("a", "−50"); assert.equal(q.verdict(), "Слабо");   // типографский минус
});

test("качество, чек-листы: ничего не отмечено — хорошо, отмечено — плохо и что исправить", () => {
  let q = quality("kid", "par"); assert.equal(q.verdict(), "Хорошо");
  q.check('[data-k="two"]');
  assert.equal(q.verdict(), "Плохо");
  assert.match(q.more(), /Скан — через 80–120 с/);
  q = quality("chest", "cont"); q.check('[data-k="apex"]');
  assert.match(q.more(), /2–3 см выше ключиц/);
});
