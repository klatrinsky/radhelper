/* Калькуляторы шаблонов (RH_CALC): формулы, пороги переключателей, и сквозная проверка —
   ввёл поля в шаблон → какой текст уйдёт в заключение. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { openSite, read } = require("./env");

let W, C;
test.before(async () => { W = await openSite(); C = W.RH_CALC; });
test.after(() => W?.close());

const f = (name, ...a) => C[name].f(...a);
const pick = (name, x) => C[name].pick(x);

test("стеноз ВСА: NASCET и ECST", () => {
  assert.equal(Math.round(f("NASCET П", 1.5, 5)), 70);             // (1 − 1,5/5) × 100
  assert.equal(Math.round(f("ECST Л", 1.5, 7.5)), 80);
  assert.equal(f("NASCET", 5, 5), 0);
});

test("стеноз ВСА: градация < 50 / 50–69 / ≥ 70", () => {
  for (const [x, i] of [[49, 0], [50, 1], [69, 1], [70, 2], [99, 2]]) assert.equal(pick("NASCET П", x), i, String(x));
});

test("ТПС: парные расчёты по диаметрам, десятичная запятая и непригодный референс", () => {
  const right = C["ТПС П"], left = C["ТПС Л"];
  assert.notDeepEqual(right.inputs, left.inputs);
  const cases = [
    [["1,18", "4"], "до 70,5% по диаметру"],
    [["2", "4"], "до 50% по диаметру"],
    [["3,999", "4"], "менее 0,1% по диаметру"],
    [["0,002", "4"], "более 99,9% по диаметру"],
    ...[["", "4"], ["0", "4"], ["-1", "4"], ["4", "4"], ["5", "4"], ["1", "0"], ["1", ""], ["2 мм", "4"], ["1e-2", "4"]]
      .map(inputs => [inputs, "без количественной оценки"])
  ];
  for (const calc of [right, left]) {
    for (const [inputs, expected] of cases) assert.equal(calc.text(inputs.map(calc.parseInput)), expected, inputs.join(" / "));
  }
});

test("объём эллипсоида, КТИ, индекс Эванса", () => {
  assert.ok(Math.abs(f("ОБЪЁМ", 10, 20, 30) - 3.138) < 1e-9);       // 0,523 × 6000 мм³ → мл
  assert.equal(f("КТИ", 15, 30), 50);
  assert.equal(f("ЭВАНС", 30, 100), 0.3);
  assert.equal(pick("ЭВАНС", 0.3), 0);                               // > 0,3 — расширены, 0,30 — ещё норма
  assert.equal(pick("ЭВАНС", 0.31), 1);
  for (const [horns, skull] of [[180, 150], [150, 150], [30, 0], [0, 150], [-1, 150], [30, -150]]) {
    assert.ok(Number.isNaN(f("ЭВАНС", horns, skull)), `${horns}/${skull}`);
  }
});

test("L1 HU ≤ 110 — остеопороз; ADI > 2 мм — расширен", () => {
  assert.equal(pick("L1 HU", 110), 1);
  assert.equal(pick("L1 HU", 111), 0);
  assert.equal(pick("ADI", 2), 0);
  assert.equal(pick("ADI", 2.1), 1);
});

test("площадь дурального мешка: ≥ 100 без стеноза по критерию, ≥ 75 и < 100 относительный, < 75 абсолютный", () => {
  const calc = C["ОЦЕНКА СТЕНОЗА L4–L5"];
  const status = value => calc.text([calc.parseInput(value)], () => 0);
  const negative = "Центральный стеноз по планиметрическому критерию не выявлен.";
  for (const value of ["101", "100", "100,0"]) assert.equal(status(value), negative, value);
  for (const value of ["75", "99,9", "99.95", "99,999999999999999"]) assert.match(status(value), /^Относительный/, value);
  for (const value of ["0", "74", "74.99"]) assert.match(status(value), /^Абсолютный/, value);
  assert.equal(status(""), "Площадь не указана.");
  for (const value of ["-1", "75 кв.мм", "75,2,3"]) assert.match(status(value), /^Введите неотрицательное число/, value);
});

test("компрессионный перелом: снижение высоты и Genant", () => {
  const g = (h, H) => C["GENANT 1"].text(h, H);
  assert.equal(Math.round(f("ВЫСОТА 1", 16, 20)), 20);              // без округления 19,999… — поэтому сайт сравнивает округлённое
  assert.equal(g(16.2, 20), "0");                                    // 19%
  assert.equal(g(16, 20), "1");                                      // 20%
  assert.equal(g(15, 20), "1");                                      // 25%
  assert.equal(g(14.9, 20), "2");                                    // 25,5 → 26%
  assert.equal(g(12, 20), "2");                                      // 40%
  assert.equal(g(11.8, 20), "3");                                    // 41%
  assert.equal(g(21, 20), "");                                       // снижённая выше должной — не считаем
  for (let i = 1; i <= 6; i++) {
    const heightLoss = C["ВЫСОТА " + i];
    assert.equal(Math.round(heightLoss.f(16.2, 20)), 19);
    assert.equal(Math.round(heightLoss.f(14, 20)), 30);
    assert.equal(heightLoss.toggle, undefined);
  }
});

test("КТ-перфузия: отношения и словесная картина, порог ± 10%", () => {
  // [CBF П, CBV П, MTT П, CBF Л, CBV Л, MTT Л]
  const v = [39, 4, 7.7, 50, 4, 6];
  assert.equal(C["СМА КАРТИНА П/Л"].text(...v), "снижение CBF (0,78), удлинение MTT (1,28) без значимого изменения CBV");
  assert.equal(C["СМА КАРТИНА П/Л"].text(45, 4, 6, 50, 4, 6), "");  // 0,90 — ещё в норме
  assert.match(C["СМА КАРТИНА П/Л"].text(44.5, 4, 6, 50, 4, 6), /снижение CBF \(0,89\)/);
  assert.equal(C["СМА ВЫВОД"].set(v, () => 0)["СМА"], 2);
  assert.equal(C["СМА ВЫВОД"].set([50, 4, 6, 50, 4, 6], () => 0)["СМА"], 1);
  assert.equal(C["СМА ВЫВОД"].set([NaN, 4, 6, 50, 4, 6], () => 0)["СМА"], 0);
});

/* ---------- Денситометрия ---------- */
const D = C_ => C_["ДЕНСИТОМЕТРИЯ"];
// поля по именам → массив в порядке inputs; переключатели по именам → функция tg
function dxa(fields, toggles = {}) {
  const def = D(C);
  const v = def.inputs.map(n => (n in fields ? fields[n] : NaN));
  const tg = n => (n in toggles ? toggles[n] : 0);
  return { set: def.set(v, tg), crit: C["КРИТЕРИЙ"].text(v, tg), dyn: C["ДИНАМИКА"].text(v, tg) };
}
const WOMAN_POST = { "пол": 0, "менопауза": 0 }, WOMAN_PRE = { "пол": 0, "менопауза": 1 }, MAN = { "пол": 1 };

test("DXA: критерий — T у женщин в менопаузе и мужчин ≥ 50, иначе Z", () => {
  assert.equal(dxa({ "Возраст": 45 }, WOMAN_POST).crit, "T-критерий");
  assert.equal(dxa({ "Возраст": 55 }, WOMAN_PRE).crit, "Z-критерий");
  assert.equal(dxa({ "Возраст": 50 }, MAN).crit, "T-критерий");
  assert.equal(dxa({ "Возраст": 49 }, MAN).crit, "Z-критерий");
  assert.equal(dxa({}, MAN).crit, "введите возраст");
});

test("DXA: диагноз по T — норма ≥ −1, остеопения, остеопороз ≤ −2,5", () => {
  const mpk = t => dxa({ "Возраст": 68, "T позв": t }, WOMAN_POST).set["МПК"];
  assert.equal(mpk(-1.0), 1);
  assert.equal(mpk(-1.1), 2);
  assert.equal(mpk(-2.4), 2);
  assert.equal(mpk(-2.5), 3);
});

test("DXA: диагноз по Z — ниже ожидаемого при ≤ −2,0", () => {
  const mpk = z => dxa({ "Возраст": 40, "Z позв": z }, WOMAN_PRE).set["МПК"];
  assert.equal(mpk(-1.9), 4);
  assert.equal(mpk(-2.0), 5);
});

test("DXA: берётся худшая из видимых областей, скрытые не считаются", () => {
  assert.equal(dxa({ "Возраст": 68, "T позв": -1.2, "T шейка 1": -2.6 }, WOMAN_POST).set["МПК"], 3);
  // предплечье по умолчанию скрыто (переключатель «предплечье» = 0)
  assert.equal(dxa({ "Возраст": 68, "T позв": -0.5, "T предпл": -3.0 }, WOMAN_POST).set["МПК"], 1);
  assert.equal(dxa({ "Возраст": 68, "T позв": -0.5, "T предпл": -3.0 }, { ...WOMAN_POST, "предплечье": 1 }).set["МПК"], 3);
});

test("DXA: консультация и срок контроля", () => {
  let s = dxa({ "Возраст": 80, "T позв": -2.0 }, WOMAN_POST).set;
  assert.equal(s["консультация"], 1);                                // ≥ 75 — гериатр
  assert.equal(s["контроль через"], 0);                              // не норма — через 1 год
  s = dxa({ "Возраст": 60, "T позв": -2.0 }, WOMAN_POST).set;
  assert.equal(s["консультация"], 2);                                // эндокринолог
  s = dxa({ "Возраст": 60, "T позв": 0.5 }, WOMAN_POST).set;
  assert.equal(s["консультация"], 3);                                // норма — без консультации
  assert.equal(s["контроль через"], 1);                              // 2 года
});

test("DXA: динамика T% по каждой области в процентных пунктах", () => {
  const fields = { "Возраст": 68, "T% позв": 82.9, "было позв": 80, "T% шейка 1": 76.5, "было шейка 1": 80 };
  const result = dxa(fields, WOMAN_POST);
  assert.equal(result.dyn, "T% в поясничном отделе позвоночника +2,9 п. п., в шейке левой бедренной кости −3,5 п. п.");
  assert.equal(Object.hasOwn(result.set, "динамика"), false);
});

test("TBS: > 1,35 норма, 1,20–1,35 частичное нарушение, ≤ 1,20 полное", () => {
  const t = x => C["TBS ВЫВОД"].set([x])["TBS вывод"];
  assert.equal(t(1.36), 1);
  assert.equal(t(1.35), 2);   // ⚠ граница: по ISCD (Silva 2014) 1,350 — уже норма. Сверить с источником, поправить код и этот тест вместе
  assert.equal(t(1.21), 2);
  assert.equal(t(1.20), 3);
  assert.equal(t(NaN), 0);
});

test("FRAX: сравнение с порогом вмешательства для возраста, склонение «года/лет»", () => {
  const fx = (age, x) => C["FRAX ВЫВОД"].text([age, x]);
  assert.equal(fx(74, 25), "выше точки терапевтического вмешательства для возраста 74 лет");
  assert.equal(fx(71, 19.7), "на уровне точки терапевтического вмешательства для возраста 71 года");
  assert.equal(fx(81, 10), "ниже точки терапевтического вмешательства для возраста 81 года");
  assert.equal(fx(39, 10), "");
  assert.equal(fx(91, 10), "");
  assert.equal(fx(NaN, 10), "введите возраст");
  for (let a = 40; a <= 90; a++) assert.notEqual(fx(a, 15), "", "нет порога для " + a + " лет");   // таблица без дыр
  // копия таблицы порогов (округлено до 0,1, как сравнивает сайт). Меняете таблицу в calculators.js — меняйте и здесь,
  // сверив с КР «Остеопороз»: так случайная правка одной цифры не пройдёт незамеченной
  const IT = [10.8, 11.1, 11.3, 11.6, 11.9, 12.2, 12.5, 12.8, 13.1, 13.4, 13.6, 13.9, 14.1, 14.4, 14.7, 15, 15.3, 15.7, 16, 16.4,
    16.8, 17, 17.3, 17.6, 17.8, 18, 18.3, 18.6, 18.8, 19.1, 19.3, 19.7, 20.2, 20.7, 21.2, 21.7, 22.1, 22.4, 22.7, 22.8,
    22.9, 22.9, 22.7, 22.4, 21.8, 21.1, 20.4, 19.3, 18.1, 16.8, 15.7];
  IT.forEach((it, i) => assert.match(fx(40 + i, it), /^на уровне/, "порог для " + (40 + i) + " лет: " + it));
  const out = a => C["FRAX ВОЗРАСТ"].set([a])["FRAX вне 40–90 лет"];
  assert.deepEqual([39, 40, 90, 90.9, 91].map(out), [1, 0, 0, 0, 1]);
});

/* ---------- Сквозная проверка: шаблон целиком ---------- */
function template(file, modality) {
  const text = read("content/templates/" + file).replace(/\r/g, "").split("\n---\n").slice(1).join("\n---\n");
  const el = W.document.createElement("div");
  W.document.body.appendChild(el);
  const tpl = W.RH_TEMPLATE(text, el, modality);
  const input = n => el.querySelector('input[data-name="' + n + '"]');
  return {
    el, tpl,
    type(n, v) { const i = input(n); i.value = v; i.dispatchEvent(new W.Event("input", { bubbles: true })); },
    // нажать на переключатель, в котором лежит поле n, k раз
    cycle(n, k = 1) { const t = input(n).closest(".tg"); for (let j = 0; j < k; j++) t.dispatchEvent(new W.MouseEvent("click", { bubbles: true })); },
  };
}

test("Genant: группировка применяется только к трём и более переломам в заключении", () => {
  const cases = [
    ["ct-chest", [1, 2, 3], ["Th12", "Th11", "Th10"]],
    ["ct-cap", [1, 2, 3], ["Th12", "L1", "L2"]],
    ["ct-spine-thoracic", [1, 2, 3], ["Th12", "Th11", "Th10"]],
    ["ct-spine-lumbar", [1, 2, 3], ["L1", "L2", "L3"]],
    ["xr-spine-thoracic", [1, 2, 3], ["Th12", "Th11", "Th10"]],
    ["xr-spine-lumbar", [1, 2, 3], ["L1", "L2", "L3"]],
    ["xr-spine-thoracolumbar", [1, 2, 3, 4, 5, 6], ["Th12", "Th11", "Th10", "L1", "L2", "L3"]],
    ["xr-spine-thoracolumbar-short", [1, 2, 4], ["Th12", "Th11", "L1"]],
    ["ct-chest-short", [1], ["Th12"]],
    ["xr-spine-thoracic-short", [1, 2], ["Th12", "Th11"]],
    ["xr-spine-lumbar-short", [1], ["L1"]],
  ];
  for (const [file, slots, levels] of cases) {
    const { el, tpl, type, cycle } = template(file + ".md");
    try {
      const conclusion = () => tpl.text("conclusion");
      const section = el.querySelector(".tpl-conclusion");
      const oldPhrase = (vertebra, grade = 2) => "Компрессионный перелом тела " + vertebra + " позвонка, " + grade + " степень по Genant.";
      slots.forEach((slot, i) => {
        cycle("h " + slot);
        type("H " + slot, "30");
        type("h " + slot, "20");
        if (i < 2) assert.ok(conclusion().includes(oldPhrase(levels[i])), file);
      });
      if (slots.length < 3) continue;

      const joined = values => {
        const ordered = [...values.filter(level => level.startsWith("Th")).reverse(),
          ...values.filter(level => level.startsWith("L"))];
        return ordered.slice(0, -1).join(", ") + " и " + ordered.at(-1);
      };
      const same = "Переломы " + joined(levels) + " II ст. по Genant.";
      assert.ok(conclusion().includes(same), file + ": " + conclusion());
      assert.ok(section.textContent.includes(same), file);
      assert.equal((conclusion().match(/по Genant/g) || []).length, 1, file);
      assert.equal((tpl.text("protocol").match(/Снижение высоты тела/g) || []).length, slots.length, file);

      type("h " + slots.at(-1), "16");
      const mixed = "Переломы " + joined(levels.slice(0, -1)) + " (II ст.), " + levels.at(-1) + " (III ст.) по Genant.";
      assert.ok(conclusion().includes(mixed), file + ": " + conclusion());
      assert.ok(section.textContent.includes(mixed), file);

      for (const slot of slots.slice(2).reverse()) cycle("h " + slot);
      assert.doesNotMatch(conclusion(), /Переломы /, file);
      for (const level of levels.slice(0, 2)) assert.ok(conclusion().includes(oldPhrase(level)), file);
    } finally {
      el.remove();
    }
  }
});

test("Дополнительный перелом убирает норму только в соответствующем отделе", () => {
  for (const [file, slots, remaining] of [
    ["ct-cap", [2, 3], 0], ["ct-chest", [2, 3], 0],
    ["ct-spine-lumbar", [2, 3], 0], ["ct-spine-thoracic", [2, 3], 0],
    ["xr-spine-lumbar", [2, 3], 0], ["xr-spine-thoracic", [2, 3], 0],
    ["xr-spine-thoracolumbar", [2, 3, 5, 6], 1],
  ]) {
    const { el, tpl, type, cycle } = template(file + ".md");
    try {
      const protocol = () => tpl.text("protocol");
      const conclusion = () => tpl.text("conclusion");
      const normal = /Высота тел позвонков сохранена|Компрессионных деформаций тел позвонков нет/g;
      const normalConclusion = /признаков компрессионных[^.]+переломов тел[^.]+не выявлено\./gi;
      const initialProtocol = protocol();
      const initialConclusion = conclusion();
      assert.equal((initialProtocol.match(normal) || []).length, remaining + 1, file);
      for (const slot of slots) {
        cycle("h " + slot);
        type("H " + slot, "30");
        type("h " + slot, "20");
        assert.match(protocol(), /Снижение высоты тела/, file);
        assert.match(conclusion(), /компрессионный перелом/i, file);
        assert.equal((protocol().match(normal) || []).length, remaining, file);
        assert.equal((conclusion().match(normalConclusion) || []).length, remaining, file);
        cycle("h " + slot);
        assert.equal(protocol(), initialProtocol, file);
        assert.equal(conclusion(), initialConclusion, file);
      }
    } finally { el.remove(); }
  }
});

test("Плоскостопие для ВВК: включённые границы и дробные углы", () => {
  const longitudinal = C["ПЛОСКОСТОПИЕ ПРОДОЛЬНОЕ справа"];
  const transverse = C["ПЛОСКОСТОПИЕ ПОПЕРЕЧНОЕ слева"];
  const report = (definition, ...values) => definition.text(values.map(definition.parseInput));
  for (const [angles, result] of [
    [["", "124,9", "не число"], /^$/],
    [["125", "130", "130,49"], /свод правой стопы не снижен/],
    [["130.5", "131", "140", "140,49"], / I степени правой стопы/],
    [["140,5", "141", "155"], / II степени правой стопы/],
    [["155.01", "156"], / III степени правой стопы/],
  ]) {
    for (const angle of angles) assert.match(report(longitudinal, angle), result, angle);
  }
  for (const [ima, hva, result] of [
    ["9,99", "14.99", /левой стопы не выявлено/],
    ["10", "15", / I степени левой стопы/],
    ["14", "20", / I степени левой стопы/],
    ["14.01", "20,01", / II степени левой стопы/],
    ["15", "30", / II степени левой стопы/],
    ["15,01", "30.01", / III степени левой стопы/],
    ["20", "40", / III степени левой стопы/],
    ["20,01", "40.01", / IV степени левой стопы/],
    ["9", "25", /угол между I и II плюсневыми костями ниже порога I степени, угол отклонения I пальца — II степени/],
    ["14", "30", /соответствует I степени, угол отклонения I пальца — II степени/],
    ["", "25", /^$/],
    ["9", "", /^$/],
    ["9°", "25", /^$/],
  ]) {
    assert.match(report(transverse, ima, hva), result, ima + " / " + hva);
  }
});

test("Плоскостопие для ВВК: описание включает только введённые углы поперечного свода", t => {
  const { el, tpl, type } = template("xr-feet-flat.md", "Рентген");
  t.after(() => el.remove());
  const description = () => tpl.text("protocol");
  const transverseDegree = /[Пп]оперечно(?:е|го) плоскостопи|ниже порога/;

  assert.doesNotMatch(description(), /Поперечный свод|угол отклонения I пальца|угол между I и II плюсневыми/);
  type("IMA справа", "не число");
  type("HVA справа", " 19,5 ");
  assert.match(description(), /справа — угол отклонения I пальца 19,5°\./);
  assert.doesNotMatch(description(), /угол между I и II плюсневыми|не число/);
  assert.doesNotMatch(tpl.text("conclusion"), transverseDegree);
  assert.ok(tpl.missing("protocol").every(({ label }) => !/^(?:IMA|HVA) /.test(label)));

  type("HVA справа", "");
  type("IMA слева", "0");
  assert.match(description(), /слева — угол между I и II плюсневыми костями 0°\./);
  assert.doesNotMatch(description(), /угол отклонения I пальца/);
  assert.doesNotMatch(tpl.text("conclusion"), transverseDegree);
  type("HVA слева", "0");
  assert.match(description(), /слева — угол между I и II плюсневыми костями 0°, угол отклонения I пальца 0°\./);
  assert.match(tpl.text("conclusion"), /Поперечного плоскостопия левой стопы не выявлено\./);
});

test("МСКТ: начало заключения во всех вариантах КТ и КТА", () => {
  const { readdirSync } = require("node:fs");
  const files = readdirSync("content/templates").filter(file => file.endsWith(".md") &&
    /^Модальность: КТ$/m.test(read("content/templates/" + file)));
  assert.ok(files.length > 0, "Не найдены шаблоны с модальностью КТ");
  for (const file of files) {
    const { el, tpl } = template(file, "КТ");
    try {
      const copied = tpl.text("conclusion");
      if (file === "ct-neck.md") continue; // отдельный генератор подключается в приложении
      if (!copied) continue;
      assert.match(copied, /^МСКТ (картина|признаки)/, file + ": " + copied);
      assert.equal((copied.match(/МСКТ (?:картина|признаки)/g) || []).length, 1, file);
      assert.match(tpl.text(), /ЗАКЛЮЧЕНИЕ:\s+МСКТ (картина|признаки)/, file);
    } finally { el.remove(); }
  }

  const lung = template("cta-pulmonary.md", "КТ");
  assert.match(lung.tpl.text("conclusion"), /^МСКТ картина без признаков тромбоэмболии/);
  templateToggle(lung.el, "В сегментарных и субсегментарных лёгочных артериях дефектов наполнения не выявлено.").click();
  assert.match(lung.tpl.text("conclusion"), /^МСКТ картина без признаков тромбоэмболии.*\. Оценка сегментарных и субсегментарных ветвей ограничена/);

  const abdomen = template("ct-abdomen.md", "КТ");
  templateToggle(abdomen.el, "+ итог").click();
  const spleen = abdomen.el.querySelector('[data-organ-size="spleen"]');
  spleen.querySelectorAll("input").forEach((input, i) => {
    input.value = ["12", "9", "5"][i];
    input.dispatchEvent(new W.Event("input", { bubbles: true }));
  });
  spleen.querySelector("button").click();
  assert.equal(abdomen.tpl.text("conclusion"), "МСКТ признаки спленомегалии.");

  const manual = template("ct-chest-ldct.md", "КТ");
  assert.match(manual.tpl.text("conclusion"), /^МСКТ картина: Lung-RADS 1/);
  templateToggle(manual.el, "Очаговых образований в лёгких не выявлено.").click();
  assert.equal(manual.tpl.text("conclusion"), "");
  manual.el.querySelector(".tpl-conclusion input").value = "Ручной текст врача.";
  assert.equal(manual.tpl.text("conclusion"), "Ручной текст врача.");
});

test("Плотность конкремента почки копируется только для заполненного поля", () => {
  for (const [file, slots] of [
    ["ct-abdomen", 1], ["ct-abdomen-contrast", 1],
    ["ct-kidneys", 2], ["ct-kidneys-short", 2], ["ct-kidneys-contrast", 2],
  ]) {
    const { el, tpl } = template(file + ".md");
    try {
      if (slots === 2) {
        for (const side of ["правой", "левой"]) {
          templateToggle(el, "Конкременты в чашечно-лоханочной системе " + side + " почки не определяются.").click();
        }
      } else {
        const toggle = templateToggle(el, "+ патология почек");
        toggle.click();
        if (file.endsWith("contrast")) toggle.click();
      }
      const fields = [...el.querySelectorAll("label.tpl-field-label")]
        .filter(label => label.textContent === "Плотность, HU").map(label => label.querySelector("input"));
      assert.equal(fields.length, slots, file);
      assert.doesNotMatch(tpl.text("protocol"), /плотностью \[__\] HU/, file);
      assert.ok(tpl.missing("protocol").every(issue => !fields.includes(issue.el)), file);
      fields[0].value = "680";
      if (slots === 2) fields[1].value = "402,5";
      const result = tpl.text("protocol");
      assert.match(result, /мм, плотностью 680 HU\./, file);
      if (slots === 2) {
        assert.match(result, /правой почки[^\n]*680 HU/, file);
        assert.match(result, /левой почки[^\n]*402,5 HU/, file);
      }
      assert.doesNotMatch(tpl.text("conclusion"), /680 HU/, file);
      fields[0].value = "";
      assert.doesNotMatch(tpl.text("protocol"), /680 HU|плотностью \[__\]/, file);
      if (slots === 2) assert.match(tpl.text("protocol"), /402,5 HU/, file);
    } finally { el.remove(); }
  }
});

function templateToggle(el, prefix) {
  const toggle = [...el.querySelectorAll(".tg")].find(node => node.firstElementChild?.textContent.startsWith(prefix));
  assert.ok(toggle, prefix);
  return toggle;
}

test("Свободное описание конкрементов заменяет стандартный текст во всех вариантах", () => {
  const renalSides = [
    ["правой почки", /Конкременты в чашечно-лоханочной системе правой почки не определяются/],
    ["левой почки", /Конкременты в чашечно-лоханочной системе левой почки не определяются/],
  ];
  const cases = [
    ["ct-kidneys", [...renalSides, ["мочеточников", /Конкременты в мочеточниках не определяются/]]],
    ["ct-kidneys-short", renalSides],
    ["ct-kidneys-contrast", renalSides],
    ["ct-abdomen", [["почек", /почке определяется конкремент/, 1]]],
    ["ct-abdomen-contrast", [["почек", /Конкремент [^\n]*размером/, 2]]],
    ["ct-cap", [["почек", /Конкрементов нет/]]],
    ["ct-voiding-urethrography", [["почек и мочеточников", /Конкрементов нет/]]],
    ["xr-urography", [["на обзорной рентгенограмме", /теней, подозрительных на конкременты/]]],
  ];
  for (const [file, blocks] of cases) {
    const { el, tpl } = template(file + ".md");
    const protocol = () => tpl.text("protocol");
    try {
      for (const [scope, standard, clicks = 0] of blocks) {
        for (let i = 0; i < clicks; i++) el.querySelector('[data-update-target="toggle:патология почек"]').click();
        const toggle = el.querySelector('[data-update-target="toggle:свободное описание конкрементов ' + scope + '"]');
        const field = el.querySelector('textarea[aria-label="Конкременты ' + scope + '"]');
        const initial = protocol();
        assert.match(initial, standard, file + " " + scope);
        assert.ok(field.closest("[hidden]"), file);

        toggle.click();
        assert.equal(field.closest("[hidden]"), null, file);
        field.value = "  ";
        assert.doesNotMatch(protocol(), standard, file);
        assert.doesNotMatch(protocol(), /Конкременты:|Свободное описание/, file);
        assert.ok(tpl.missing("protocol").every(issue => issue.el !== field), file);

        field.value = " Два конкремента до 7 мм. ";
        assert.match(protocol(), /^Конкременты: Два конкремента до 7 мм\.$/m, file);
        assert.doesNotMatch(protocol(), standard, file);
        const conclusion = tpl.text("conclusion");
        const negative = scope === "мочеточников"
          ? /Конкременты в мочеточниках не выявлены/
          : /Конкременты в (?:почках|ЧЛС) не выявлены|Рентгеноконтрастных конкрементов не выявлено/;
        assert.doesNotMatch(conclusion, negative, file);

        toggle.click();
        assert.ok(field.closest("[hidden]"), file);
        assert.equal(protocol(), initial, file);
      }
    } finally { el.remove(); }
  }
});

test("вступление протокола сохраняет методику исследования и переходит к описанию", () => {
  const protocol = file => template(file).tpl.text("protocol");
  for (const file of ["cta-bca.md", "cta-bca-stenosis.md"]) {
    assert.match(protocol(file), /^Дуга аорты /, file);
  }
  assert.match(protocol("ct-coronary-calcium.md"), /^Сканирование выполнено с ЭКГ-синхронизацией\.[\n]/);
  assert.match(protocol("ct-spine-lumbar.md"), /^Поясничный лордоз сохранён\./);
  assert.match(protocol("ct-pelvis-f.md"), /размеры \[__\] x \[__\] x \[__\] мм/);
  assert.match(protocol("ct-perfusion.md"), /^Зона сканирования — 20 мм на уровне базальных ядер\. Постобработка syngo\.via/);
  assert.match(protocol("ct-voiding-urethrography.md"), /Отсроченное сканирование выполнено на 10-й минуте, микционная фаза — в положении на правом боку/);
  assert.match(protocol("xr-chest-supine.md"), /^Снимки выполнены в прямой и боковой проекциях в горизонтальном положении пациента\. Лёгочные поля/);
});

test("КТ почек: нативные находки, Bosniak и фазовая оценка копируются в нужном варианте", () => {
  const native = template("ct-kidneys.md");
  const nativeProtocol = () => native.tpl.text("protocol");
  assert.match(nativeProtocol(), /Утолщения стенок ЧЛС правой почки более 3 мм не выявлено/);
  assert.match(nativeProtocol(), /Утолщения стенок ЧЛС левой почки более 3 мм не выявлено/);
  assert.match(nativeProtocol(), /Кальциноз стенок почечных артерий не выявлен/);
  assert.doesNotMatch(nativeProtocol(), /Bosniak|кортикомедуллярн|вымывание/i);
  const stone = native.el.querySelector('[data-update-target="toggle:конкремент ЧЛС справа"]');
  stone.click();
  const inputs = stone.querySelectorAll("input");
  ["нижняя чашечка", "7", "610"].forEach((value, i) => {
    inputs[i].value = value;
    inputs[i].dispatchEvent(new W.Event("input"));
  });
  assert.match(nativeProtocol(), /Конкремент в чашечно-лоханочной системе правой почки, нижняя чашечка, размером 7 мм, плотностью 610 HU/);
  assert.doesNotMatch(nativeProtocol(), /Конкременты в чашечно-лоханочной системе правой почки не определяются/);
  assert.match(nativeProtocol(), /Конкременты в чашечно-лоханочной системе левой почки не определяются/);
  assert.equal(native.tpl.text("conclusion"), "Конкременты в мочеточниках не выявлены.\nЧЛС не расширены.\nМочеточники не расширены.\nКонкремент в чашечно-лоханочной системе правой почки, нижняя чашечка, размером 7 мм.");

  const contrast = template("ct-kidneys-contrast.md");
  const contrastProtocol = () => contrast.tpl.text("protocol");
  assert.match(contrastProtocol(), /В кортикомедуллярную фазу паренхима почек накапливает контрастное вещество симметрично/);
  assert.match(contrastProtocol(), /Контрастное вещество появляется в ЧЛС своевременно/);
  assert.match(contrastProtocol(), /На отсроченных изображениях вымывание контрастного вещества симметричное/);
  assert.doesNotMatch(contrastProtocol(), /в артериальную фазу/i);
  const arterial = contrast.el.querySelector('[data-update-target="toggle:артериальная фаза"]');
  arterial.click();
  assert.match(contrastProtocol(), /В артериальную фазу дефектов накопления контрастного вещества не выявлено/);

  const cyst = contrast.el.querySelector('[data-update-target="toggle:кистозное образование слева"]');
  cyst.click();
  const category = cyst.querySelector("select");
  category.value = "IIF";
  category.dispatchEvent(new W.Event("change"));
  const cystInputs = cyst.querySelectorAll("input");
  ["верхний сегмент", "18"].forEach((value, i) => {
    cystInputs[i].value = value;
    cystInputs[i].dispatchEvent(new W.Event("input"));
  });
  const leftCyst = "Кистозное образование левой почки, верхний сегмент, размером 18 мм, категория по Bosniak — IIF.";
  assert.ok(contrastProtocol().includes(leftCyst));
  assert.equal(contrast.tpl.text("conclusion"), "ЧЛС не расширены.\nМочеточники не расширены.\n" + leftCyst);

  const short = template("ct-kidneys-short.md").tpl.text("protocol");
  assert.match(short, /Очаговых образований правой почки не выявлено/);
  assert.match(short, /Очаговых образований левой почки не выявлено/);
  assert.match(short, /Костной деструкции в телах позвонков в зоне исследования не выявлено/);
  assert.doesNotMatch(short, /кортикомедуллярн|HU|вымывание/i);
});

test("КТ почек: автоматическое заключение сохраняет норму по остальным участкам", () => {
  for (const [file, adrenal, ureter] of [
    ["ct-kidneys.md", "Объёмных образований надпочечников", "Мочеточники не расширены."],
    ["ct-kidneys-contrast.md", "Объёмных образований надпочечников", "Мочеточники не расширены."],
    ["ct-kidneys-short.md", "Надпочечники без особенностей.", "Мочеточники не расширены."],
  ]) {
    const { el, tpl } = template(file);
    const normal = tpl.text("conclusion");
    assert.match(normal, /ЧЛС не расширены/);
    templateToggle(el, adrenal).click();
    assert.equal(tpl.text("conclusion"), normal, file);
    templateToggle(el, ureter).click();
    assert.equal(tpl.text("conclusion"), normal.split("\n").filter(line => line !== ureter).join("\n"), file);
  }
});

test("Агатстон: сумма, границы CAC-DRS и число артерий в описании и заключении", () => {
  const { el, tpl, type } = template("ct-coronary-calcium.md");
  const names = ["CAC LM", "CAC LAD", "CAC LCx", "CAC RCA"];
  const set = values => values.forEach((value, i) => type(names[i], value));
  const cases = [
    [["0", "0", "0", "0"], "0", "A0"],
    [["0", "0,1", "0", "0"], "0,1", "A1/N1"],
    [["0", "99,999", "0", "0"], "99,999", "A1/N1"],
    [["99,8", "0,1", "0.1", "0"], "100", "A2/N3"],
    [["150", "149,99", "0", "0"], "299,99", "A2/N2"],
    [["299,7", "0,1", "0.1", "0,1"], "300", "A3/N4"],
  ];
  assert.equal(tpl.missing("conclusion")[0].label, "CAC LM");
  const age = el.querySelector('input[placeholder="__"]');
  assert.equal(age.value, "");
  assert.match(tpl.text("protocol"), /Коронарный возраст — \[__\]\./);
  assert.ok(tpl.missing("protocol").some(field => field.label === "Коронарный возраст"));
  age.value = "64";
  age.dispatchEvent(new W.Event("input", { bubbles: true }));
  assert.match(tpl.text("protocol"), /Коронарный возраст — 64\./);
  assert.doesNotMatch(tpl.text("conclusion"), /Коронарный возраст/);
  for (const [values, sum, category] of cases) {
    set(values);
    for (const section of ["protocol", "conclusion"]) {
      const text = tpl.text(section);
      assert.ok(text.includes("Суммарный индекс Агатстона — " + sum + "."));
      assert.ok(text.includes("(CAC-DRS " + category + ")."));
      if (category.startsWith("A1/")) assert.ok(text.includes(". Коронарный кальциноз (CAC-DRS "));
      assert.equal(tpl.missing(section).length, 0);
    }
  }
  for (const value of ["", "-1", "25x", "1,2.3"]) {
    type("CAC RCA", value);
    assert.doesNotMatch(tpl.text("conclusion"), /CAC-DRS A/);
    assert.equal(tpl.missing("conclusion")[0].label, "CAC RCA");
  }
});

test("шаблон КТА БЦА: градация NASCET берётся из округлённого результата", () => {
  const t = template("cta-bca-stenosis.md");
  t.el.querySelector('[data-update-target="toggle:ВСА П"]').click();
  t.type("Dмин П", "3");
  t.type("Dдист П", "5");
  assert.match(t.tpl.text("conclusion"), /^Стеноз устья правой ВСА — 40% по NASCET\.$/m);
  t.type("Dмин П", "2,52");
  t.type("Dдист П", "5");
  assert.match(t.tpl.text("protocol"), /Стеноз устья ВСА 50% по NASCET/);
  assert.match(t.tpl.text("conclusion"), /Умеренный стеноз устья правой ВСА — 50% по NASCET/);
  t.type("Dмин П", "1,5");
  assert.match(t.tpl.text("conclusion"), /Выраженный стеноз устья правой ВСА — 70% по NASCET/);
  t.type("Dмин П", "0,02");
  assert.match(t.tpl.text("conclusion"), /Выраженный стеноз устья правой ВСА — более 99% по NASCET/);
  t.type("Dмин П", "0");
  assert.match(t.tpl.text("conclusion"), /Стеноз устья правой ВСА без количественной оценки/);
});

test("шаблон КТА БЦА: все поля стеноза по площади синхронизируют обе копии", () => {
  const t = template("cta-bca-stenosis.md");
  const segments = ["БЦС", ...["П", "Л"].flatMap(side =>
    ["ПкА", "ОСА", "дистальная ВСА", "НСА", "ПА"].map(vessel => vessel + " " + side))];
  for (const [index, segment] of segments.entries()) {
    const field = segment + " % по площади";
    t.cycle(field);
    t.type(field, index + ",5");
  }
  for (const section of ["protocol", "conclusion"]) {
    const report = t.tpl.text(section);
    for (const [index, segment] of segments.entries()) {
      assert.ok(report.includes("до " + index + ",5% по площади"), segment);
    }
    assert.doesNotMatch(report, /по диаметру|\{\{СТЕНОЗ/);
  }

  for (const input of ["", "–5", "23 мм", "0", "100", "120"]) {
    t.type("БЦС % по площади", input);
    for (const section of ["protocol", "conclusion"]) {
      const report = t.tpl.text(section);
      assert.match(report, /брахиоцефального ствола (?:стенозировано )?без количественной оценки\./i);
      assert.doesNotMatch(report, /(?:^| )0,5% по площади/);
    }
  }
});

test("шаблоны КТА БЦА: схема Виллизиева круга заполняет описание и заключение", () => {
  for (const file of ["cta-bca.md", "cta-bca-stenosis.md"]) {
    const { el, tpl } = template(file);
    assert.doesNotMatch(tpl.text(), /\{\{ВИЛЛИЗИЕВ|Виллизиев круг/i, file);
    const segment = el.querySelector('.willis-segment[aria-label="Передняя соединительная артерия"]');
    assert.ok(segment, file);
    if (file === "cta-bca-stenosis.md") {
      const panel = segment.closest("section");
      assert.ok(panel.hidden);
      [...el.querySelectorAll(".tpl-extra .tg")].find(node =>
        node.firstElementChild.textContent === "+ Интракраниальный сегмент").click();
      assert.equal(panel.hidden, false);
    }
    segment.dispatchEvent(new W.MouseEvent("click", { bubbles: true }));
    const [description, conclusion] = tpl.text().split("ЗАКЛЮЧЕНИЕ:");
    assert.match(description, /Не визуализируется передняя соединительная артерия\./, file);
    assert.match(conclusion, /Виллизиев круг частично полный по Krabbe-Hartkamp/, file);
    el.querySelector(".willis-clear").click();
    assert.doesNotMatch(tpl.text(), /Виллизиев круг|Не визуализируется передняя соединительная артерия/i, file);
  }
});

test("DXA: свёрнутые данные сравнения участвуют в расчёте и исключены из копируемого описания", () => {
  const t = template("dxa.md");
  const previous = t.el.querySelector("details.ctl");
  assert.ok(previous.hidden);
  const control = [...t.el.querySelectorAll(".ctl .tg")].find(node =>
    node.firstElementChild.textContent === "Первичное исследование");
  control.click();
  assert.equal(previous.hidden, false);
  assert.equal(previous.open, false);
  previous.open = true;
  const date = previous.querySelector('input[placeholder="дд.мм.гггг"]');
  date.value = "15.01.2026";
  date.dispatchEvent(new W.Event("input", { bubbles: true }));
  t.type("Возраст", "73");
  t.type("T% позв", "96,5");
  t.type("было позв", "92");
  const copy = t.tpl.text();
  const [description, conclusion] = copy.split("Заключение:");
  assert.doesNotMatch(description, /15\.01\.2026|92%|Данные предыдущего исследования|BMD/);
  assert.match(conclusion, /от 15\.01\.2026\.\nИзменение T% в поясничном отделе позвоночника \+4,5 п\. п\./);
  previous.open = false;
  assert.equal(t.tpl.text(), copy);
});

test("КТ брюшной полости: жировую инволюцию можно исключить из описания поджелудочной", () => {
  for (const file of ["ct-abdomen.md", "ct-abdomen-contrast.md"]) {
    const { el, tpl } = template(file);
    const toggles = [...el.querySelectorAll(".tg")];
    const involution = toggles.find(node => node.firstElementChild.textContent.startsWith("Жировая инволюция"));
    const pathology = toggles.find(node => node.firstElementChild.textContent === "+ патология ПЖ");
    const description = () => tpl.text("protocol");
    assert.match(description(), /Жировая инволюция в рамках возрастных изменений\./, file);
    involution.click();
    assert.match(description(), /Выраженная жировая инволюция\./, file);
    involution.click();
    assert.match(description(), /Атрофия паренхимы\./, file);
    involution.click();
    assert.doesNotMatch(description(), /инволюци|Атрофия паренхимы/i, file);
    assert.match(description(), /Окружающая клетчатка сохранна\.\nСелезёнка обычных размеров\./, file);
    pathology.click();
    pathology.click();
    assert.match(description(), /Главный панкреатический проток обычного калибра\. В железе и окружающей клетчатке отмечаются изменения \(описание\)\./, file);
    assert.doesNotMatch(description().split('\n').find(line => line.startsWith('Поджелудочная железа')), /Окружающая клетчатка сохранна/);
    involution.click();
    assert.match(description(), /Жировая инволюция в рамках возрастных изменений\./, file);
  }
});

test("КТА грудной аорты: форма просвета меняется только у выбранного уровня", () => {
  const { el, tpl } = template("cta-thoracic-aorta.md");
  const shapes = [...el.querySelectorAll("select")];
  assert.equal(shapes.length, 9);
  shapes[2].selectedIndex = 1;
  shapes[2].dispatchEvent(new W.Event("change"));
  const text = tpl.text();
  assert.match(text, /Восходящая аорта, максимально: \[__\] мм, форма просвета овальная\./);
  assert.equal((text.match(/форма просвета круглая/g) || []).length, 8);
  assert.doesNotMatch(text, /Плотность контрастирования|Периаортальной жидкости|Ветви дуги/);
});

test("КТА лёгочных артерий: дыхательные артефакты меняют описание и заключение", () => {
  const { el, tpl } = template("cta-pulmonary.md");
  assert.doesNotMatch(tpl.text(), /артефакт/i);
  const toggle = [...el.querySelectorAll(".tg")].find(node =>
    node.firstElementChild.textContent.startsWith("В сегментарных и субсегментарных"));
  toggle.click();
  const [description, conclusion] = tpl.text().split("ЗАКЛЮЧЕНИЕ:");
  assert.match(description, /На фоне артефактов от дыхательных движений/);
  assert.doesNotMatch(description, /В сегментарных и субсегментарных лёгочных артериях дефектов наполнения не выявлено/);
  assert.match(conclusion, /Оценка сегментарных и субсегментарных ветвей ограничена/);
});

test("КТА ног: правый и левый блоки отделены в описании и заключении", () => {
  for (const file of ["cta-legs-short.md", "cta-legs.md"]) {
    const { tpl } = template(file);
    for (const section of tpl.text().split("ЗАКЛЮЧЕНИЕ:")) {
      assert.match(section, /^Справа:\n[^\n]+[\s\S]*^Слева:\n[^\n]+/m, file);
    }
  }
});

test("КТА ног: норма относится к аорте и ветвям, блок аневризмы доступен после удаления эктазии", () => {
  const normal = /Аорта и (?:её ветви|оценённые висцеральные ветви): без гемодинамически значимых стенозов и окклюзий/;
  for (const [file, branches, aorta, stenosis] of [
    ["cta-legs.md", "Правая почечная артерия проходима", "(инфраренальный сегмент) не расширена", /Стеноз правой почечной артерии/],
    ["cta-legs-short.md", "без гемодинамически значимых стенозов", "проходима, аневризм нет", /Стеноз устья правой почечной артерии/],
  ]) {
    const { el, tpl } = template(file);
    assert.match(tpl.text("conclusion"), normal);
    templateToggle(el, branches).click();
    assert.doesNotMatch(tpl.text("conclusion"), normal);
    assert.match(tpl.text("conclusion"), stenosis);
    templateToggle(el, aorta).click();
    assert.match(tpl.text("protocol"), /инфраренальная веретенообразная аневризма/);
    assert.match(tpl.text("conclusion"), /Инфраренальная веретенообразная аневризма/);
    if (file === "cta-legs.md") {
      assert.match(tpl.text("protocol"), /Длина шейки[\s\S]*Диаметр ОБА/);
      assert.match(tpl.text("conclusion"), /КТ-признаков разрыва нет/);
    }
    assert.doesNotMatch(el.textContent, /эктази/i);
  }
});

test("КТА ног: все состояния схемы используют связанные поля подробного шаблона", () => {
  let assessment;
  const bind = W.bindLegArteriesTemplate;
  const { el, tpl } = template("cta-legs.md");
  const preview = tpl.text();
  const details = el.querySelector(".leg-arteries-toggle");
  try {
    W.bindLegArteriesTemplate = form => (assessment = bind(form));
    details.open = true;
    details.dispatchEvent(new W.Event("toggle"));
    assert.ok(assessment);
    assert.equal(assessment.count(), 0);
    const { vessels, visceralBranches } = W.RH_LEG_ARTERIES;
    for (const { id, optional } of [...vessels, ...visceralBranches]) {
      const initial = assessment.get(id);
      assert.equal(initial?.mode, optional ? undefined : "template-normal", id);
      for (const mode of assessment.options(id)) {
        assessment.setStatus(id, mode);
        assert.equal(assessment.get(id).mode, mode, id);
        const editor = assessment.editor(id);
        const values = { percent: "67,5", length: "21", diameter: "32", minimum: "1,3", reference: "4", plaque: "mixed", thrombus: "yes" };
        for (const key of editor.fields) {
          const value = key === "location" ? editor.location.slice(-1) : values[key];
          assert.notEqual(value, undefined, id + " " + key);
          assessment.setDetail(id, key, value);
          assert.deepEqual(assessment.get(id).lesions[0][key], value, id + " " + key);
        }
      }
      assessment.reset(id);
      assert.deepEqual(assessment.get(id), initial, id);
    }
    assessment.confirmUnmarked();
    assert.equal(assessment.count(), vessels.length + visceralBranches.filter(branch => !branch.optional).length);
    assert.equal(assessment.canConfirm(), false);
    assert.equal(tpl.text(), preview);
    assessment.clear();
    assert.equal(assessment.count(), 0);
    assert.equal(tpl.text(), preview);

    assessment.setStatus("inferior-mesenteric", "stenosis");
    assessment.setDetail("inferior-mesenteric", "percent", "75");
    const inferior = el.querySelector('[data-update-target="toggle:Нижняя брыжеечная артерия"]');
    inferior.click(); // Окклюзия.
    inferior.click(); // Пустой вариант.
    assert.equal(assessment.get("inferior-mesenteric"), undefined);
    assessment.clear();
    assessment.setStatus("inferior-mesenteric", "stenosis");
    assert.equal(assessment.get("inferior-mesenteric").lesions[0].percent, "");
  } finally {
    W.bindLegArteriesTemplate = bind;
    el.remove();
  }
});

test("Рентгенография ОГК: сторона релаксации синхронизируется с заключением", () => {
  const { el, tpl } = template("xr-chest-full.md");
  const toggles = () => [...el.querySelectorAll(".tg")];
  const diaphragm = toggles().find(node =>
    node.firstElementChild.textContent === "Диафрагма без особенностей.");
  assert.doesNotMatch(tpl.text(), /релаксация/i);
  diaphragm.click();
  assert.equal((tpl.text().match(/Релаксация правого купола диафрагмы\./g) || []).length, 2);
  toggles().find(node => node.firstElementChild.textContent === "правого купола").click();
  assert.equal((tpl.text().match(/Релаксация левого купола диафрагмы\./g) || []).length, 2);
});

test("КТ ОГК: фраза о свежих изменениях зависит от находок в паренхиме лёгких", () => {
  const fresh = /свежих (?:очаговых и )?инфильтративных изменений/gi;
  for (const [file, option, count] of [
    ["ct-chest.md", "+ консолидация", 2],
    ["ct-chest-short.md", "Подозрительных очагов нет.", 2],
    ["ct-cap.md", "+ очаги лёгких", 1],
  ]) {
    const { el, tpl } = template(file);
    const toggle = templateToggle(el, option);
    assert.equal(tpl.text().match(fresh)?.length, count, file);
    toggle.click();
    assert.equal(tpl.text().match(fresh), null, file);
    for (let i = 1; i < toggle.children.length; i++) toggle.click();
    assert.equal(tpl.text().match(fresh)?.length, count, file);
  }

  const { el, tpl, type } = template("ct-chest.md");
  templateToggle(el, "Сердце не увеличено").click();
  templateToggle(el, "+ бронхоэктазы").click();
  templateToggle(el, "Внутригрудные лимфатические узлы не увеличены").click();
  assert.equal(tpl.text().match(fresh)?.length, 2);
  for (const value of ["111", ""]) {
    type("L1 HU", "110");
    assert.equal(tpl.text().match(fresh)?.length, 2);
    assert.match(tpl.text("protocol"), /косвенные МСКТ-признаки остеопороза/);
    assert.match(tpl.text("conclusion"), /Косвенные МСКТ-признаки остеопороза/);
    type("L1 HU", value);
    assert.equal(tpl.text().match(fresh)?.length, 2);
    assert.doesNotMatch(tpl.text(), /остеопороз/i);
  }

  const short = template("ct-chest-short.md");
  templateToggle(short.el, "Плеврального выпота нет").click();
  assert.equal(short.tpl.text().match(fresh)?.length, 2);

  const combined = template("ct-cap.md");
  templateToggle(combined.el, "Дефектов контрастирования лёгочных артерий").click();
  assert.equal(combined.tpl.text().match(fresh)?.length, 1);

  const screening = template("ct-chest-ldct.md");
  const findings = screening.el.querySelector(".tg");
  assert.match(screening.tpl.text(), /Инфильтративных изменений нет\.[\s\S]*Lung-RADS 1/);
  findings.click();
  assert.doesNotMatch(screening.tpl.text(), /Инфильтративных изменений нет|Lung-RADS 1/);
  assert.equal(screening.tpl.missing().length, 2);
  findings.click();
  assert.match(screening.tpl.text(), /Lung-RADS 1/);
});

test("Сборная КТ: общая норма исчезает при находке, ручное заключение остаётся доступно", () => {
  const normal = /КТ-признаков объёмных образований, лимфаденопатии и вторичных изменений/;
  for (const [option, finding] of [
    ["Внутригрудные, надключичные и подмышечные", /Внутригрудная лимфаденопатия/],
    ["Очаговых образований нет.", /Образование .* печени/],
    ["Дефектов контрастирования лёгочных артерий", /тромбоэмболии/],
  ]) {
    const { el, tpl } = template("ct-cap.md");
    assert.match(tpl.text("conclusion"), normal);
    templateToggle(el, option).click();
    assert.doesNotMatch(tpl.text("conclusion"), normal);
    assert.match(tpl.text("conclusion"), finding);
    const manual = templateToggle(el, "+ итог");
    assert.equal(manual.closest(".ln").hidden, false);
    manual.click();
    manual.querySelector("input").value = "Заключение врача.";
    assert.match(tpl.text("conclusion"), /Заключение врача\./);
  }
});

test("КТ брюшной полости: свободные жидкость и газ выбираются независимо", () => {
  for (const file of ["ct-abdomen.md", "ct-abdomen-contrast.md"]) {
    const { el, tpl } = template(file);
    const protocol = () => tpl.text("protocol");
    const normal = /Свободные пространства брюшной полости без особенностей/;
    assert.match(protocol(), normal);
    assert.match(tpl.text("conclusion"), /острой патологии/);
    const liquid = templateToggle(el, "+ свободная жидкость");
    const gas = templateToggle(el, "+ свободный газ");
    liquid.click();
    liquid.querySelector("input").value = "в малом тазу";
    assert.match(protocol(), /Свободная жидкость в малом тазу/);
    assert.doesNotMatch(protocol(), /Свободный газ/);
    assert.doesNotMatch(protocol(), normal);
    gas.click();
    gas.querySelector("input").value = "под диафрагмой";
    assert.match(protocol(), /Свободная жидкость в малом тазу\. Свободный газ под диафрагмой\./);
    liquid.click();
    assert.match(protocol(), /Свободный газ под диафрагмой/);
    assert.doesNotMatch(protocol(), /Свободная жидкость/);
    assert.doesNotMatch(tpl.text("conclusion"), /острой патологии/);
    gas.click();
    assert.match(protocol(), normal);
    assert.match(tpl.text("conclusion"), /острой патологии/);
  }
});

test("Находка замещает норму по своему признаку и сохраняет независимую оценку", () => {
  const abdomen = [
    ["патология желчного пузыря", 2, "Стенка тонкая, содержимое однородное.", "конкременты", "Стенка тонкая."],
    ["патология желчного пузыря", 3, "Стенка тонкая, содержимое однородное.", "Стенка утолщена", "Содержимое однородное."],
    ["патология холедоха", 2, "и внепечёночные желчные протоки обычного калибра.", "Холедох расширен", "Внутрипечёночные желчные протоки обычного калибра."],
    ["патология почек", 4, "Чашечно-лоханочные системы обычного калибра.", "расширен", "Почки обычного положения и формы."],
    ["патология кишечника", 2, "Петли кишечника в зоне сканирования обычного калибра.", "расширены", "Стенки без грубых изменений"],
    ["патология кишечника", 3, "Стенки без грубых изменений", "утолщение стенки", "Петли кишечника в зоне сканирования обычного калибра."],
    ["дивертикулы", 3, "Стенки без грубых изменений", "дивертикул", "Петли кишечника в зоне сканирования обычного калибра."],
    ["аневризма", 2, "Брюшная аорта обычного калибра.", "Аневризматическое расширение", "Стенки аорты без выраженных обызвествлений."],
    ["лимфоузлы живота", 2, "Лимфатические узлы патологически не увеличены.", "Увеличены лимфатические узлы", "Брюшная аорта обычного калибра."],
  ];
  const cases = [
    ["ct-abdomen", abdomen], ["ct-abdomen-contrast", abdomen],
    ["ct-cap", [["печень", 2, "Печень контрастируется однородно.", "Гиподенсное образование", "Воротная вена проходима."]]],
    ["ct-voiding-urethrography", [["ТУР", 2, "Простатический отдел уретры не расширен", "Воронкообразное расширение простатического отдела", "бульбозный и висячий отделы обычного калибра"]]],
    ["mmg", [["фиброаденома", 2, "Объёмных образований не выявлено.", "обызвествлённая фиброаденома", "Подозрительных кальцинатов и асимметрий не выявлено."]]],
    ["xr-ankle", [["вилка", 2, "Суставные поверхности конгруэнтны.", "подвывих таранной кости", "Костно-деструктивных изменений не выявлено."]]],
    ["xr-shoulder-oa", [["деформация суставных поверхностей", 2, "Контуры суставных поверхностей ровные, чёткие.", "Деформация головки плечевой кости", "Суставная щель плечевого сустава не сужена."]]],
  ];
  for (const [file, scenarios] of cases) {
    for (const [name, variant, normal, finding, independent] of scenarios) {
      const { el, tpl } = template(file + ".md");
      const toggle = el.querySelector(`[data-update-target="toggle:${name}"]`);
      const protocol = () => tpl.text("protocol");
      const initial = protocol();
      const scenario = file + ": " + name + ", вариант " + variant;
      try {
        assert.ok(initial.includes(normal), scenario);
        for (let step = 1; step < variant; step++) toggle.click();
        const selected = protocol();
        assert.ok(!selected.includes(normal), scenario);
        assert.ok(selected.toLowerCase().includes(finding.toLowerCase()), scenario);
        assert.ok(selected.includes(independent), scenario);
        if (name === "дивертикулы") assert.doesNotMatch(tpl.text("conclusion"), /без признаков острой патологии|острой патологии.+не выявлено/, scenario);
      } finally { el.remove(); }
    }
  }
});

test("Рентгенография: находки стопы и мочеточника замещают общую норму в заключении", () => {
  for (const [file, name, normal, finding, independent] of [
    ["xr-feet", "остеопения", /патологических изменений/, /признаки остеопении/, /Суставные щели прослеживаются/],
    ["xr-urography", "мочеточник", /нарушения уродинамики не выявлено/, /Уретерогидронефроз/, /Выделительная функция почек своевременная/],
  ]) {
    const { el, tpl } = template(file + ".md");
    try {
      const conclusion = () => tpl.text("conclusion");
      const initial = conclusion();
      assert.match(initial, normal, file);
      const toggle = el.querySelector(`[data-update-target="toggle:${name}"]`);
      toggle.click();
      assert.doesNotMatch(conclusion(), normal, file);
      assert.match(conclusion(), finding, file);
      assert.match(tpl.text(), independent, file);
      toggle.click();
      assert.equal(conclusion(), initial, file);
    } finally { el.remove(); }
  }
});

test("КТ поясничного отдела: выбор оценки стеноза не зависит от находки в диске", () => {
  const { el, tpl } = template("ct-spine-lumbar.md");
  const level = "L4–L5";
  const scheme = el.querySelector(".disc-scheme");
  scheme.open = true;
  scheme.dispatchEvent(new W.Event("toggle"));
  const measurement = scheme.querySelector("[data-disc-canal-area]");
  const measure = value => {
    measurement.value = value;
    measurement.dispatchEvent(new W.Event("input"));
  };
  const disk = [...el.querySelectorAll(".ln")].find(line => line.textContent.startsWith(level + ":")).querySelector(".tg");
  const stenosis = templateToggle(el, "+ стеноз канала " + level);
  const conclusion = () => tpl.text("conclusion");
  disk.click();
  assert.match(conclusion(), /Протрузия диска L4–L5/);
  measure("75");
  assert.match(conclusion(), /Относительный центральный стеноз позвоночного канала на уровне L4–L5 \(площадь поперечного сечения дурального мешка 75 кв\.мм\)/);
  disk.click();
  assert.match(conclusion(), /Экструзия диска L4–L5/);
  measure("74");
  assert.match(conclusion(), /Абсолютный центральный стеноз позвоночного канала на уровне L4–L5/);
  assert.doesNotMatch(conclusion(), /центральный стеноз позвоночного канала на уровне L3–L4/);
  stenosis.click();
  const mode = stenosis.querySelector("select");
  mode.value = "Без стеноза";
  mode.dispatchEvent(new W.Event("change"));
  assert.doesNotMatch(conclusion(), /центральный стеноз позвоночного канала на уровне L4–L5/);
  assert.match(conclusion(), /Площадь поперечного сечения дурального мешка на уровне L4–L5 — 74 кв\.мм\./);
  assert.match(conclusion(), /Экструзия диска L4–L5/);
  stenosis.click();
  assert.match(conclusion(), /Абсолютный центральный стеноз позвоночного канала на уровне L4–L5/);
});

test("Шаблоны позвоночника описывают компрессионный перелом без блока оценки давности", () => {
  for (const file of [
    "ct-spine-lumbar.md", "ct-spine-thoracic.md", "xr-spine-lumbar.md",
    "xr-spine-thoracic.md", "xr-spine-thoracolumbar.md",
  ]) {
    const { el, tpl, type, cycle } = template(file);
    assert.doesNotMatch(el.textContent, /давност|свежий перелом|консолидированный перелом/i, file);
    cycle("h 1");
    type("h 1", "15");
    type("H 1", "25");
    assert.match(tpl.text("protocol"), /компрессионный перелом/i, file);
    assert.match(tpl.text("conclusion"), /Компрессионный перелом/i, file);
    assert.doesNotMatch(tpl.text(), /давност|свежий перелом|консолидированный перелом/i, file);
  }
});

test("конструктор переломов: формулировка диагноза объединяет суставное вовлечение и вколочение", () => {
  const dom = new JSDOM(read("pages/fractures.html"), { runScripts: "dangerously" });
  try {
    const { document, Event } = dom.window;
    const output = id => document.getElementById(id).textContent;
    const choose = (key, value) => {
      const field = document.querySelector(`[data-key="${key}"]`);
      field.value = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    assert.match(output("conclusion"), /^Перелом /);
    choose("morph", "oblique");
    choose("joint", "yes");
    choose("stepMm", "2");
    assert.match(output("conclusion"), /^Внутрисуставной косой перелом /);
    document.querySelector('[data-key="impacted"]').click();
    assert.match(output("description"), /Определяется вколочение костных отломков\./);
    assert.match(output("description"), /ступенька суставной поверхности до 2 мм/);
    assert.match(output("conclusion"), /^Внутрисуставной вколоченный косой перелом /);
    assert.doesNotMatch(output("conclusion"), /ступенька|суставная поверхность/i);
    choose("joint", "no");
    assert.match(output("conclusion"), /^Вколоченный косой перелом /);
    const findings = document.getElementById("additionalFindings");
    let clipboard;
    document.execCommand = () => { clipboard = document.activeElement.value; return true; };
    const copy = section => {
      document.querySelector('[data-copy="' + section + '"]').click();
      return clipboard;
    };
    assert.equal(findings.value, "");
    assert.equal(copy("description"), output("description"));
    findings.value = " \n \t ";
    assert.equal(copy("description"), output("description"));
    findings.value = " \nДополнительная находка. \n";
    const description = output("description") + "\n\nДополнительная находка.";
    assert.equal(copy("description"), description);
    assert.equal(copy("all"), description + "\n\nЗАКЛЮЧЕНИЕ: " + output("conclusion"));
    assert.equal(copy("conclusion"), output("conclusion"));
    document.getElementById("resetBtn").click();
    assert.equal(findings.value, "");
    assert.match(output("conclusion"), /^Перелом /);
  } finally { dom.window.close(); }
});
