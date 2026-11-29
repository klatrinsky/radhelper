import test from "node:test";
import assert from "node:assert/strict";
import { calculateLegContrast, calculateLocalContrast, calculatePulmonaryContrast } from "../js/calculators/contrast.mjs";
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
  assert.throws(() => validate({ ...pulmonary, contrast: { ...pulmonary.contrast, flow: 0 } }),
    /before.contrast.contrast.flow/);
  assert.throws(() => validate({ ...legs, dose: { ...legs.dose, defaultRegion: "typo" } }),
    /after.dose.dose.defaultRegion/);
  assert.throws(() => validate({ ...legs, scanMarkers: { ...legs.scanMarkers, bottom: 0 } }), /scanMarkers/);
});

test("КТА ног: интерполяция, пересчёт, округление, предупреждения и ввод", () => {
  const { result, warnings } = calculateLegContrast("70,0", 350, legs.contrast);
  assert.deepEqual(result, { volume: 92, flow: 3.2, saline: 50, contrastTime: 92 / 3.2, salineTime: 50 / 3.2, totalTime: 142 / 3.2 });
  assert.deepEqual(warnings, []);
  const limited = calculateLegContrast("140", 300, legs.contrast);
  assert.equal(limited.result.volume, 150);
  assert.equal(limited.result.flow, 4.2);
  assert.equal(limited.warnings.length, 3);
  assert.ok(calculateLegContrast("301", 350, legs.contrast).error);
  assert.deepEqual(calculateLegContrast("", 350, legs.contrast), {});
});

test("КТА лёгочных артерий: фиксированный объём выше ориентира и пересчёт ниже", () => {
  assert.equal(calculatePulmonaryContrast(400, pulmonary.contrast).result.volume, 50);
  const { result, warnings } = calculatePulmonaryContrast(300, pulmonary.contrast);
  assert.deepEqual(result, { volume: 58, flow: 4.5, saline: 50, contrastTime: 58 / 4.5, salineTime: 50 / 4.5, totalTime: 24 });
  assert.equal(warnings.length, 1);
  assert.deepEqual(calculatePulmonaryContrast(0, pulmonary.contrast), {});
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
    assert.ok(calculateLegContrast(input, 350, legs.contrast).error);
    assert.ok(!validDlp(input, 20000));
  }
  for (const concentration of [0, -350, Infinity, NaN, 310]) {
    assert.deepEqual(calculateLegContrast("70", concentration, legs.contrast), {});
    assert.deepEqual(calculatePulmonaryContrast(concentration, pulmonary.contrast), {});
  }
  for (const [serum, age, sex] of [[-1, 60, "male"], [Infinity, 60, "male"], [88.4, 17, "male"],
    [88.4, 70.5, "male"], [88.4, 1000, "male"], [88.4, Infinity, "male"], [88.4, 60, "unknown"],
    [1e308, 60, "male"]]) {
    assert.ok(Number.isNaN(calculateEgfr(serum, age, sex)));
  }
  assert.ok(calculatePulmonaryContrast(350, { ...pulmonary.contrast, flow: Number.MIN_VALUE }).error);
  assert.ok(calculateLegContrast("70", 350, { ...legs.contrast, maxFlow: 0.01 }).error);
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
    ["cta-aorta-full", "70", "190", 350, 131, 4.5, 50],
    ["cta-aorta-full", "", "175", 350, 125, 4.5, 50],
    ["cta-aorta-full", "100", "190", 300, 150, 4.5, 50],
  ]) {
    const { result } = calculateLocalContrast(weight, height, concentration, await load(id));
    assert.equal(result.volume, volume, id);
    assert.equal(result.flow, flow, id);
    assert.equal(result.saline, saline, id);
    if (flow) assert.equal(result.totalTime, (volume + saline) / flow);
  }
  const settings = await load("cta-aorta-full");
  assert.deepEqual(calculateLocalContrast("", "", 350, settings), {});
  assert.deepEqual(calculateLocalContrast("70", "", 0, settings), {});
  assert.equal(calculateLocalContrast("7e1", "", 350, settings).invalidWeight, true);
  assert.equal(calculateLocalContrast("70", "221", 350, settings).invalidHeight, true);
  const capped = calculateLocalContrast("101", "190", 300, settings);
  assert.equal(capped.warnings.length, 3);
});
