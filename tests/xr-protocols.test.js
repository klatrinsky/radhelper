const test = require("node:test");
const assert = require("node:assert/strict");
const { openSite } = require("./env");

async function protocol(t, id) {
  const w = await openSite({query: "?protocol=xr-" + id});
  t.after(() => w.close());
  const form = w.document.querySelector(".tpl");
  function copy(selector = "button.copy") {
    let result;
    w.document.execCommand = () => {
      result = w.document.querySelector("textarea[readonly]").value;
      return true;
    };
    const button = w.document.querySelector(selector);
    button.click();
    if (!result) button.click();
    assert.deepEqual(w.__errors, []);
    return result;
  }
  function input(field, value) {
    field.value = value;
    field.dispatchEvent(new w.Event("input", {bubbles: true}));
  }
  return {form, copy, copyConclusion: () => copy("button.copy-conclusion"), input};
}

test("стопа: сочетаемые операции и их параметры попадают в копию только при выборе", async t => {
  const {form, copy, copyConclusion, input} = await protocol(t, "foot-postop");
  input(form.querySelector('input[placeholder="дд.мм.гггг"]'), "11.11.2026");
  const choices = form.querySelectorAll(".ctl .ms-chip");
  choices[1].click();
  choices[2].click();
  const description = copy();
  assert.match(description, /Scarf-остеотомия I плюсневой кости, фиксация двумя винтами/);
  assert.match(description, /по Akin, без винтовой фиксации/);
  assert.match(description, /лучей: II\./);
  assert.match(copyConclusion(), /\(Scarf-остеотомия, остеотомия по Akin, подголовчатая остеотомия\) от 11.11.2026/);
  choices[1].click();
  choices[2].click();
  assert.doesNotMatch(copy(), /Akin|подголовчат|лучей|\?Вмешательства/);
  assert.doesNotMatch(copyConclusion(), /Akin|подголовчат|лучей|\?Вмешательства/);
});

test("рентгеноскопия желудка копирует описание и заключение для каждого типа ГПОД", async t => {
  const {form, copy, copyConclusion, input} = await protocol(t, "stomach");
  const select = form.querySelector('select[aria-label="гпод"]');
  const w = select.ownerDocument.defaultView;
  const cases = [
    [/грыжевого выпячивания .* не выявлено/i, /признаков грыжи .* не выявлено/i],
    [/Аксиальная кардиальная грыжа размерами 24 x 18 мм\./, /^Рентгенологические признаки аксиальной кардиальной грыжи .*\(тип I\)/],
    [/Параэзофагеальная грыжа размерами 24 x 18 мм\./, /^Рентгенологические признаки параэзофагеальной грыжи .*\(тип II\)/],
    [/Смешанная грыжа .* размерами 24 x 18 мм\./, /^Рентгенологические признаки смешанной грыжи .*\(тип III\)/],
    [/размерами 24 x 18 мм\. .* в грудную полость смещены часть желудка и поперечная ободочная кишка/, /^Рентгенологические признаки грыжи .* перемещением желудка и дополнительного органа \(тип IV\)/],
  ];
  assert.equal(select.selectedIndex, 0);
  assert.equal(select.options.length, cases.length);
  cases.forEach(([description, conclusion], i) => {
    select.selectedIndex = i;
    select.dispatchEvent(new w.Event("change", {bubbles: true}));
    const fields = [...form.querySelectorAll('input[placeholder="__"]')].filter(field => !field.closest("[hidden]"));
    const values = i === 0 ? [] : ["24", "18"];
    if (i === 4) values.push("поперечная ободочная кишка");
    assert.equal(fields.length, values.length);
    fields.forEach((field, index) => input(field, values[index]));
    const report = copy();
    assert.match(report, description);
    assert.match(copyConclusion(), conclusion);
    assert.doesNotMatch(report, /заключение:|Тип грыжи пищеводного отверстия|\[__\]/i);
  });
  select.selectedIndex = 0;
  select.dispatchEvent(new w.Event("change", {bubbles: true}));
  assert.doesNotMatch(copy(), /24 x 18 мм|поперечная ободочная кишка/);
  const normal = copy();
  assert.match(normal, /^Исследование выполнено при приёме контрастного препарата\./);
  assert.match(normal, /складки слизистой оболочки пищевода прослеживаются на всём протяжении/i);
  assert.match(normal, /Газовый пузырь желудка сформирован, обычных размеров\./);
  assert.match(normal, /Перистальтика прослеживается во всех отделах\./);
  assert.match(normal, /Эвакуация контрастного вещества из желудка своевременная\. Луковица двенадцатиперстной кишки не деформирована/);
  for (const label of ["на всём протяжении", "сформирован", "обычных размеров", "своевременная"]) {
    const toggle = [...form.querySelectorAll('.tg[role="button"]')].find(el => el.querySelector('span:not([hidden])')?.textContent.trim() === label);
    assert.ok(toggle, label);
    toggle.click();
  }
  const changed = copy();
  assert.match(changed, /складки слизистой оболочки пищевода прослеживаются фрагментарно/i);
  assert.match(changed, /Газовый пузырь желудка формируется в процессе исследования, увеличен\./);
  assert.match(changed, /Эвакуация контрастного вещества из желудка малыми порциями\./);
  assert.equal([...changed.matchAll(/Эвакуация контрастного вещества из желудка/g)].length, 1);
  const hints = w.document.querySelector(".study-hints");
  assert.equal(hints.open, false);
  assert.match(hints.querySelector('a[href*="sages.org"]').textContent, /SAGES/);
});

test("угол Кобба передаётся из описания в заключение", async t => {
  const {form, copy, copyConclusion, input} = await protocol(t, "spine-thoracic");
  const toggle = [...form.querySelectorAll(".tg")].find(e => e.textContent.startsWith("Ось позвоночника"));
  toggle.click();
  input(toggle.querySelectorAll("input")[1], "23");
  assert.match(copy(), /угол Кобба 23°/);
  assert.match(copyConclusion(), /угол Кобба 23°/);
});

test("Meyerding: границы степеней и сброс результата при очистке", async t => {
  const {form, copyConclusion, input} = await protocol(t, "spine-lumbar");
  const field = form.querySelector('[data-name="Смещение"]');
  field.closest(".tg").click();
  for (const [value, grade] of [["25","I"], ["25,1","II"], ["50","II"], ["75","III"], ["100","IV"], ["101","V"]]) {
    input(field, value);
    assert.ok(copyConclusion().includes(", " + grade + " степень по Meyerding"));
  }
  input(field, "");
  assert.doesNotMatch(copyConclusion(), /V степень по Meyerding/);
});

test("второй перелом в кратком шаблоне скрывается при возврате к норме", async t => {
  const {form, copy, copyConclusion} = await protocol(t, "spine-thoracic-short");
  const first = form.querySelector(".tg");
  first.click();
  const second = [...form.querySelectorAll(".opt-empty")].find(e => e.textContent === "+ ещё один перелом");
  second.click();
  assert.match(copy(), /Th11/);
  assert.match(copyConclusion(), /Th11/);
  first.click();
  assert.doesNotMatch(copy(), /Th11|Th12|\?перелом/);
  assert.doesNotMatch(copyConclusion(), /Th11|Th12|\?перелом/);
});

test("двусторонний коксартроз: методика меняет только начало протокола и возвращается при сбросе", async t => {
  const {form, copy, copyConclusion} = await protocol(t, "hip-oa-both");
  const document = form.ownerDocument;
  const technique = () => document.querySelector('select[aria-label="методика исследования"]');
  const direct = "На рентгенограмме костей таза и тазобедренных суставов, выполненной в прямой проекции:";
  const withAbduction = "На рентгенограммах костей таза и тазобедренных суставов, выполненных в прямой проекции и с отведением:";

  assert.equal(technique().value, "Прямая проекция");
  const initialReport = copy();
  assert.equal(initialReport.split("\n")[0], direct);
  assert.match(initialReport, /Справа: суставная щель/);
  assert.match(initialReport, /Слева: суставная щель/);
  const conclusion = copyConclusion();
  assert.match(conclusion, /справа — II стадия, слева — II стадия\./);

  technique().value = "Прямая проекция и с отведением";
  technique().dispatchEvent(new document.defaultView.Event("change", {bubbles: true}));
  assert.equal(copy(), initialReport.replace(direct, withAbduction));
  assert.equal(copyConclusion(), conclusion);

  document.querySelector("button.reset").click();
  assert.equal(technique().value, "Прямая проекция");
  assert.equal(copy(), initialReport);
});

test("таз: протокол и заключение учитывают стадию каждого сустава", async t => {
  const {form, copy, copyConclusion, input} = await protocol(t, "pelvis");
  function choose(name, value) {
    const field = form.querySelector(`select[aria-label="${name}"]`);
    field.value = value;
    field.dispatchEvent(new field.ownerDocument.defaultView.Event("change", {bubbles: true}));
  }
  const normal = "0 — норма";
  const normalConclusion = "Рентгенологических признаков патологических изменений костей таза и тазобедренных суставов не выявлено.";
  assert.equal(form.querySelector('select[aria-label="стадия справа"]').value, normal);
  assert.equal(form.querySelector('select[aria-label="стадия слева"]').value, normal);
  assert.equal(copy(), [
    "Рентгенография таза выполнена в прямой проекции с включением обоих тазобедренных суставов.",
    "",
    "Справа суставная щель не сужена, субхондральный склероз и краевые остеофиты не выявлены.",
    "",
    "Слева суставная щель не сужена, субхондральный склероз и краевые остеофиты не выявлены.",
    "",
    "Щель лонного сочленения не расширена. Контуры суставных поверхностей ровные, чёткие.",
    "Целостность костей таза сохранена. Травматических изменений не выявлено.",
    "Костно-деструктивных изменений не выявлено.",
  ].join("\n"));
  assert.equal(copyConclusion(), normalConclusion);

  choose("стадия справа", "II");
  assert.match(copy(), /Справа суставная щель незначительно сужена, субхондральный склероз не выражен, краевые остеофиты определяются\./);
  assert.match(copy(), /Слева суставная щель не сужена/);
  assert.equal(copyConclusion(), "Рентгенологические признаки коксартроза справа, II стадия по Kellgren–Lawrence.");

  choose("стадия слева", "IV");
  const leftFields = [...form.querySelectorAll(".ln:not([hidden]) input")].filter(field => field.closest(".ln").textContent.startsWith("Слева"));
  leftFields.slice(0, 3).forEach((field, index) => input(field, [
    "резко сужена в верхнелатеральном отделе",
    "выражен в крыше вертлужной впадины",
    "крупные по краю вертлужной впадины",
  ][index]));
  const bilateral = copy();
  assert.match(bilateral, /Справа суставная щель незначительно сужена, субхондральный склероз не выражен, краевые остеофиты определяются\./);
  assert.match(bilateral, /Слева суставная щель резко сужена в верхнелатеральном отделе, субхондральный склероз выражен в крыше вертлужной впадины, краевые остеофиты крупные по краю вертлужной впадины\./);
  assert.equal(copyConclusion(), "Рентгенологические признаки двустороннего коксартроза по Kellgren–Lawrence: справа — II стадия, слева — IV стадия.");

  choose("стадия справа", normal);
  assert.equal(copyConclusion(), "Рентгенологические признаки коксартроза слева, IV стадия по Kellgren–Lawrence.");
  choose("стадия справа", "I — сомнительные изменения");
  assert.match(copy(), /Справа суставная щель сомнительно сужена/);
  assert.equal(copyConclusion(), [
    "Рентгенологические признаки коксартроза слева, IV стадия по Kellgren–Lawrence.",
    "Сомнительные рентгенологические признаки коксартроза справа (I стадия по Kellgren–Lawrence).",
  ].join("\n"));

  choose("стадия справа", normal);
  choose("стадия слева", normal);
  assert.doesNotMatch(copy(), /резко сужена|множественные|верхнелатеральном отделе/);
  assert.equal(copyConclusion(), normalConclusion);
});
