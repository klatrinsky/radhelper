import test from "node:test";
import assert from "node:assert/strict";
import { calculateLocalContrast, contrastCore } from "../js/calculators/contrast.mjs";
import { calculateEgfr } from "../js/calculators/egfr.mjs";
import { decDose, effectiveDose, validDlp, enteredDlpLabel, totalDlpLabel } from "../js/calculators/dose.mjs";
import { legQuality, pulmonaryQuality } from "../js/calculators/quality.mjs";
import legs from "../studies/cta-legs.mjs";
import pulmonary from "../studies/cta-pulmonary.mjs";
import brain from "../studies/ct-brain.mjs";
import { catalog } from "../js/catalog.mjs";
import { validateStudy } from "../js/validate-study.mjs";
import { widgets } from "../js/widgets/index.mjs";
import { headDose, chestDose } from "../studies/dose-parameters.mjs";

test("каждая запись каталога загружается и проходит валидацию", async () => {
  assert.ok(catalog.length > 0);
  assert.equal(new Set(catalog.map(record => record.id)).size, catalog.length);
  for (const record of catalog) {
    const { default: data } = await record.load();
    assert.equal(record.title, data.title);
    assert.doesNotThrow(() => validateStudy(data, record.id, widgets));
  }
});

test("конфигурация сообщает исследование, блок и параметр ошибки", () => {
  const step = { id: "dose", title: "Доза", content: "description" };
  const example = { title: "Пример", phases: [{ id: "after", steps: [step] }], content: { description: "<p>Текст.</p>" } };
  const validate = study => validateStudy(study, "example", widgets);
  assert.doesNotThrow(() => validate(example));
  assert.throws(() => validate({ ...example, content: {} }), /example · after.dose.content.*description/);
  assert.throws(() => validate({ ...example, phases: [{ id: "after", steps: [step, step] }] }), /after.dose.id/);
  assert.throws(() => validate({ ...example, phases: [{ id: "other", steps: [step] }] }), /неизвестный этап/);
  assert.throws(() => validate({ ...example, sequence: true }), /sequence.*during/);
  assert.throws(() => validate({ ...example, phases: [{ id: "after", steps: [{ ...step, widget: "typo" }] }] }),
    /after.dose.widget.*typo/);
  assert.throws(() => validate({ ...pulmonary, contrast: { ...pulmonary.contrast, protocol: "typo" } }),
    /before.contrast.contrast.protocol/);
  assert.throws(() => validate({ ...legs, dose: { ...legs.dose, defaultRegion: "typo" } }),
    /after.dose.dose.defaultRegion/);
  assert.throws(() => validate({ ...legs, scanMarkers: { ...legs.scanMarkers, bottom: 0 } }), /scanMarkers/);
});

test("КТА ног: интерполяция, пересчёт, округление, предупреждения и ввод", () => {
  const { result, warnings } = contrastCore.calculate(legs.contrast.protocol, "70,0", "", 350);
  const { volume, flow, saline, contrastTime, salineTime, totalTime } = result;
  assert.deepEqual([volume, flow, saline, contrastTime, salineTime, totalTime],
    [92, 3.2, 50, 92 / 3.2, 50 / 3.2, 142 / 3.2]);
  assert.match(warnings.join(" "), /выраженном нарушении периферического кровотока/);
  const limited = contrastCore.calculate(legs.contrast.protocol, "140", "", 300);
  assert.equal(limited.result.volume, 150);
  assert.equal(limited.result.flow, 4.5);
  assert.match(limited.warnings.join(" "), /предел объёма.*предел скорости/);
  assert.match(limited.warnings.join(" "), /Согласуйте параметры с врачом/);
  const below = contrastCore.calculate("legs", "55", "", 400);
  assert.equal(below.result.flow, 2.6);
  assert.match(below.warnings.join(" "), /вне штатного диапазона 3–4,5 мл\/с/);
  const roundedToBoundary = contrastCore.calculate("legs", "80", "", 400);
  assert.equal(roundedToBoundary.result.flow, 3);
  assert.match(roundedToBoundary.warnings.join(" "), /вне штатного диапазона/);
  assert.ok(contrastCore.calculate("legs", "301", "", 350).error);
  assert.deepEqual(contrastCore.calculate("legs", "", "", 350), {});
});

test("КТА лёгочных артерий: фиксированный объём выше ориентира и пересчёт ниже", () => {
  assert.equal(contrastCore.calculate(pulmonary.contrast.protocol, "", "", 400).result.volume, 50);
  const { result, warnings } = contrastCore.calculate(pulmonary.contrast.protocol, "", "", 300);
  const { volume, flow, saline, contrastTime, salineTime, totalTime } = result;
  assert.deepEqual([volume, flow, saline, contrastTime, salineTime, totalTime], [58, 4.5, 50, 58 / 4.5, 50 / 4.5, 24]);
  assert.equal(warnings.length, 1);
  assert.deepEqual(contrastCore.calculate("pe", "", "", 0), {});
});

test("СКФ и дозовые коэффициенты перенесены с прежним отображением", () => {
  assert.equal(Math.floor(calculateEgfr(88.4, 60, "male") * 10) / 10, 86.1);
  assert.equal(Math.floor(calculateEgfr(200, 67, "female") * 10) / 10, 23.1);
  assert.equal(decDose(effectiveDose(750, brain.dose.coefficient)), "1,05");
  assert.equal(decDose(effectiveDose(500, pulmonary.dose.coefficient)), "6,00");
  assert.equal(decDose(effectiveDose(1000, legs.dose.regions.ctaLegs.k)), "6,20");
  for (const invalid of ["", "0", "-1", "20001", "1e3"]) assert.ok(!validDlp(invalid, 20000));
  assert.ok(validDlp("20000", 20000));
});

test("у каждой КТА собственные пороги и условия оценки качества", () => {
  assert.ok(legQuality("199", "yes", legs.quality).weak);
  assert.ok(legQuality("200", "no", legs.quality).distal);
  assert.ok(legQuality("250", "yes", legs.quality).strong);
  assert.ok(legQuality("1001", "yes", legs.quality).invalid);
  assert.ok(pulmonaryQuality("209", "", pulmonary.quality).weak);
  assert.equal(pulmonaryQuality("210", "", pulmonary.quality).weak, false);
  const brightAorta = pulmonaryQuality("250", "260", pulmonary.quality);
  assert.ok(brightAorta.strong && brightAorta.aortaBrighter);
});

test("нечисловые и недопустимые значения не дают расчёт", () => {
  for (const input of ["-1", "Infinity", "1e2", "9".repeat(400)]) {
    assert.ok(contrastCore.calculate("legs", input, "", 350).error);
    assert.ok(!validDlp(input, 20000));
  }
  for (const concentration of [0, -350, Infinity, NaN, 310]) {
    assert.deepEqual(contrastCore.calculate("legs", "70", "", concentration), {});
    assert.deepEqual(contrastCore.calculate("pe", "", "", concentration), {});
  }
  for (const [serum, age, sex] of [[-1, 60, "male"], [Infinity, 60, "male"], [88.4, 17, "male"],
    [88.4, 70.5, "male"], [88.4, 1000, "male"], [88.4, Infinity, "male"], [88.4, 60, "unknown"],
    [1e308, 60, "male"]]) {
    assert.ok(Number.isNaN(calculateEgfr(serum, age, sex)));
  }
  assert.equal(contrastCore.injectorProgram(50, Number.MIN_VALUE, 50), null);
  assert.equal(contrastCore.injectorProgram(92, 0, 50), null);
  assert.ok(Number.isFinite(calculateEgfr(88.4, 18, "male")));
  for (const input of ["Infinity", "−" + "9".repeat(400), "9".repeat(400)]) {
    assert.ok(legQuality(input, "yes", legs.quality).invalid);
    assert.ok(pulmonaryQuality("210", input, pulmonary.quality).invalid);
  }
  assert.equal(legQuality("−25,5", "yes", legs.quality).hu, -25.5);
  assert.equal(pulmonaryQuality("−25,5", "", pulmonary.quality).measured.value, -25.5);
});

test("таблица и карты используют одинаковые коэффициенты и сохраняют точность подписи", () => {
  assert.equal(brain.dose.coefficient, headDose.coefficient);
  assert.equal(legs.dose.regions.head.k, headDose.coefficient);
  assert.equal(pulmonary.dose.coefficient, chestDose.coefficient);
  assert.equal(legs.dose.regions.chest.k, chestDose.coefficient);
  assert.equal(decDose(effectiveDose(0.000001, chestDose.coefficient)), "< 0,0001");
  assert.equal(totalDlpLabel(0.00000001), "< 0,000001");
  assert.equal(enteredDlpLabel("0.040"), "0,040");
});

test("локальный расчёт контраста воспроизводит параметры основного RadHelper", async () => {
  const load = async id => (await catalog.find(study => study.id === id).load()).default.contrast;
  for (const [id, weight, height, concentration, volume, flow, saline] of [
    ["ct-neck", "70", "", 350, 98],
    ["ct-neck", "120", "", 300, 150],
    ["cta-bca", "70,5", "", 300, 64, 4.5, 50],
    ["cta-aorta-thoracic", "20", "", 350, 80, 4.5, 50],
    ["cta-aorta-abdominal", "300", "", 400, 88, 4.5, 50],
    ["cta-aorta-full", "70", "190", 350, 113, 4.5, 50],
    ["cta-aorta-full", "", "175", 350, 125, 4.5, 50],
    ["cta-aorta-full", "100", "190", 300, 150, 4.5, 50],
  ]) {
    const settings = await load(id);
    const { result } = settings.protocol
      ? contrastCore.calculate(settings.protocol, weight, height, concentration)
      : calculateLocalContrast(weight, concentration, settings);
    assert.equal(result.volume, volume, id);
    assert.equal(result.flow, flow, id);
    assert.equal(result.saline, saline, id);
    if (flow) assert.equal(result.totalTime, (volume + saline) / flow);
  }
  const { protocol } = await load("cta-aorta-full");
  assert.deepEqual(contrastCore.calculate(protocol, "", "", 350), {});
  assert.deepEqual(contrastCore.calculate(protocol, "70", "", 0), {});
  assert.equal(contrastCore.calculate(protocol, "7e1", "", 350).invalidWeight, true);
  assert.equal(contrastCore.calculate(protocol, "", "221", 350).invalidHeight, true);
  const capped = contrastCore.calculate(protocol, "101", "221", 300);
  assert.equal(capped.result.volume, 150);
  assert.match(capped.warnings.join(" "), /предел объёма/);
});

test("оценка венозного доступа соблюдает границы локальной матрицы", () => {
  const { assessVenousAccess } = contrastCore;
  const assess = (flow, catheter, site) => assessVenousAccess(flow, { catheter, site }).status;
  const cases = [
    ["16G", "elbow", ["green", "green", "green", "green"]],
    ["16G", "forearm", ["green", "green", "green", "yellow"]],
    ["18G", "elbow", ["green", "green", "green", "green"]],
    ["18G", "forearm", ["green", "green", "yellow", "red"]],
    ["20G", "elbow", ["green", "green", "yellow", "yellow"]],
    ["20G", "forearm", ["green", "yellow", "red", "red"]]
  ];
  const columns = [3, 3.5, 4, 4.5];
  for (const [gauge, site, expected] of cases) {
    assert.deepEqual(columns.map(flow => assess(flow, gauge, site)), expected, gauge + " " + site);
  }
  for (const gauge of contrastCore.accessGauges) {
    assert.ok(columns.every(flow => assess(flow, gauge, "hand") === "red"), gauge);
  }
  for (const gauge of ["22G", "24G"]) {
    for (const site of ["elbow", "forearm", "other"]) {
      assert.ok(columns.every(flow => assess(flow, gauge, site) === "red"), gauge + " " + site);
    }
  }
  assert.equal(assess(3.1, "20G", "forearm"), "yellow");
  assert.equal(assess(3.6, "20G", "forearm"), "red");
  assert.equal(assess(4.1, "16G", "forearm"), "yellow");
  assert.equal(assess(4.01, "18G", "forearm"), "red");
  assert.equal(assess(4.51, "18G", "elbow"), "red");
  assert.equal(assess(2.6, "18G", "elbow"), "yellow");
  assert.equal(assess(3, "18G", "other"), "neutral");
  assert.equal(assess(4.5), "neutral");
});
