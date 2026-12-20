const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluate, number, difference, cystSentence } = require("../assets/js/renal-mass");

const appearance = {
  size: 20, small: "no", structure: "homogeneous", margin: "clear",
  fat: "no", calc: "no", wall: "thin", septa: "no", node: "no"
};
const assess = (hu, features) => evaluate({ ...appearance, hu, ...features });

test("ACR: характеристики на нативной КТ не переносятся на постконтрастную фазу", () => {
  for (const [hu, expected] of [[-10, "benign"], [-10.1, "indeterminate"], [20, "benign"],
    [20.1, "indeterminate"], [69.9, "indeterminate"], [70, "benign"]]) {
    assert.equal(assess({ native: hu }).kind, expected);
  }
  assert.equal(assess({ portal: 70 }).kind, "indeterminate");
  assert.equal(assess({ native: 70 }, { structure: "heterogeneous" }).kind, "indeterminate");
  assert.equal(assess({ native: 10 }, { node: "yes" }).kind, "indeterminate");
  assert.equal(assess({ portal: 30 }).kind, "benign");
  assert.equal(assess({ portal: 30.1 }).kind, "indeterminate");
  assert.equal(assess({ nephrographic: 30 }).kind, "indeterminate");
  assert.equal(assess({ native: 14, portal: NaN }).kind, "");
});

test("ACR: слишком маленькое образование оценивается по морфологии и относительной плотности", () => {
  const hu = { native: NaN };
  assert.equal(assess(hu, { size: 5, small: "yes", relative: "high" }).kind, "benign");
  assert.match(assess(hu, { size: 5, small: "yes", relative: "unknown" }).plan, /6–12/);
  assert.match(assess(hu, { size: 5, small: "yes", relative: "low", node: "yes" }).plan, /МРТ почек/);
  assert.equal(assess({ portal: NaN }, { size: 5, small: "yes", relative: "low" }).kind, "benign");
});

test("ACR: усиление солидной ткани, размеры и динамика меняют тактику", () => {
  const solid = { diagnostic: true, tissue: "solid" };
  assert.equal(assess({ native: 25.3, arterial: 32, portal: 45.3 }, solid).kind, "suspicious");
  assert.equal(assess({ native: 25, portal: 44.9 }, solid).kind, "indeterminate");
  assert.equal(assess({ native: 25, portal: 45 }, { ...solid, diagnostic: false }).kind, "indeterminate");
  const hu = { native: 30, portal: 52 };
  assert.match(assess(hu, { ...solid, size: 9.9 }).plan, /6–12/);
  assert.match(assess(hu, { ...solid, size: 10 }).plan, /уролога/);
  assert.match(assess(hu, { ...solid, size: 9.9, prior: { growth: 4 } }).plan, /уролога/);
  assert.match(assess(hu, { ...solid, size: 9.9, prior: { years: 5, growth: 3, morphology: "same" } }).reason, /длительно стабильно/);
  assert.equal(assess({ native: 30 }, { prior: { years: 4.9, growth: 0, morphology: "same" } }).kind, "indeterminate");
});

test("ACR: жир и кальцинаты оцениваются совместно", () => {
  const hu = { native: NaN };
  assert.equal(assess(hu, { fat: "yes", calc: "yes" }).kind, "suspicious");
  assert.equal(assess(hu, { fat: "yes", calc: "unknown" }).kind, "");
  assert.match(assess(hu, { fat: "yes", amlRisk: "no", size: 39.9 }).plan, /не требуются/);
  assert.match(assess(hu, { fat: "yes", amlRisk: "no", size: 40 }).plan, /уролога/);
  assert.match(assess(hu, { fat: "yes", amlRisk: "no", prior: { growth: 1 } }).plan, /уролога/);
});

test("Bosniak v2019: класс принимается при достаточных данных и согласованной морфологии", () => {
  const hu = { native: 28, nephrographic: 35 };
  const cystic = { diagnostic: true, tissue: "cystic", septa: "yes" };
  assert.equal(assess(hu, cystic).kind, "indeterminate");
  assert.equal(assess(hu, { ...cystic, bosniak: "II" }).kind, "benign");
  const iif = { ...cystic, bosniak: "IIF" };
  assert.match(assess(hu, iif).plan, /6 и 12/);
  assert.match(assess(hu, { ...iif, prior: { morphology: "changed" } }).plan, /уролога/);
  assert.match(assess(hu, { ...iif, prior: { years: 5, morphology: "same" } }).plan, /не требуются/);
  assert.match(assess(hu, { ...cystic, bosniak: "III" }).plan, /уролога/);
  assert.equal(assess(hu, { ...cystic, bosniak: "IV" }).kind, "");
  assert.equal(assess(hu, { ...cystic, bosniak: "IV", node: "yes" }).kind, "suspicious");
  assert.doesNotMatch(assess({ ...hu, nephrographic: NaN }, { ...cystic, bosniak: "IV", node: "yes" }).reason, /Bosniak IV/);
  assert.doesNotMatch(assess(hu, { ...cystic, bosniak: "II", calc: "obscures" }).reason, /Bosniak II/);
});

test("Bosniak I: сопоставимый прирост плотности содержимого от 20 HU требует сверки", () => {
  const cystic = { size: 22, diagnostic: true, tissue: "cystic", bosniak: "I" };
  for (const portal of [32, 50]) {
    const outcome = assess({ native: 12, arterial: 13, portal }, cystic);
    assert.equal(outcome.kind, "conflict");
    assert.match(outcome.reason, /Сверьте категорию и замеры/);
    assert.equal(outcome.plan, "");
  }
  assert.notEqual(assess({ native: 12, portal: 31.999 }, cystic).kind, "conflict");
  assert.notEqual(assess({ native: 12, portal: 50 }, { ...cystic, diagnostic: false }).kind, "conflict");
  assert.match(assess({ native: 12, portal: 13 }, cystic).plan, /не требуются/);
});

test("Измерения принимают русскую десятичную запятую и не округляют пограничный прирост", () => {
  assert.equal(number("−9,5"), -9.5);
  for (const value of ["", "45 HU", "1e2", "1.2222"]) assert.ok(Number.isNaN(number(value)));
  assert.equal(difference(45.29, 25.3), 19.99);
  assert.equal(difference(45.3, 25.3), 20);
});


test("Простые кисты группируются по почкам с правильной формой числа", () => {
  assert.equal(cystSentence("левой", 1, 8), "В левой почке 1 простая киста размером 8 мм.");
  assert.equal(cystSentence("правой", 4, 18.5), "В правой почке 4 простые кисты размером до 18,5 мм.");
  assert.equal(cystSentence("левой", 11), "В левой почке 11 простых кист.");
  assert.equal(cystSentence("правой", 21), "В правой почке 21 простая киста.");
});
