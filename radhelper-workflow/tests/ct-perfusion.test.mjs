import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCatalog } from "../js/catalog.mjs";
import { calculateFixedVolumeContrast, contrastCore } from "../js/calculators/contrast.mjs";
import { effectiveDose } from "../js/calculators/dose.mjs";
import { validateStudy } from "../js/validate-study.mjs";
import { widgets } from "../js/widgets/index.mjs";

const localCatalog = await loadCatalog({ includeDrafts: true });
const { default: study } = await localCatalog.find(({ id }) => id === "ct-perfusion").load();

test("черновик перфузии загружается только в локальный каталог", async () => {
  const publicCatalog = await loadCatalog();
  assert.ok(localCatalog.some(({ id }) => id === "ct-perfusion"));
  assert.ok(!publicCatalog.some(({ id }) => id === "ct-perfusion"));
});

test("карта валидна, перепутанные границы скоростей и неполный список фантомов отклоняются", () => {
  assert.doesNotThrow(() => validateStudy(study, "ct-perfusion", widgets));
  assert.throws(() => validateStudy({
    ...study, contrast: { ...study.contrast, flowRange: [4.5, 4] }
  }, "ct-perfusion", widgets), /contrast\.flowRange/);
  assert.throws(() => validateStudy({
    ...study, dose: { ...study.dose, recordedPhantoms: ["Body 32"] }
  }, "ct-perfusion", widgets), /dose\.recordedPhantoms/);
});

test("фиксированные объёмы и времена инъекции на границах и внутри диапазона", () => {
  for (const [raw, requested] of [["4", 4], [" 4,25 ", 4.25], ["4.5", 4.5]]) {
    const { result, invalidFlow } = calculateFixedVolumeContrast(raw, study.contrast);
    assert.equal(invalidFlow, false);
    assert.deepEqual(result, {
      volume: 40, saline: 40, flow: requested, contrastTime: 40 / requested,
      salineTime: 40 / requested, totalTime: 80 / requested
    });
  }
  for (const raw of ["3,99", "4,51", "6", "4.5 мл/с", "Infinity"]) {
    assert.deepEqual(calculateFixedVolumeContrast(raw, study.contrast), { invalidFlow: true, result: null });
  }
  assert.deepEqual(calculateFixedVolumeContrast("", study.contrast), { invalidFlow: false, result: null });
});

test("оценка венозного доступа использует запрошенную скорость без подстановки меньшей", () => {
  const { result } = calculateFixedVolumeContrast("4,5", study.contrast);
  assert.equal(contrastCore.assessVenousAccess(result.flow, { catheter: "18G", site: "elbow" }).status, "green");
  assert.equal(contrastCore.assessVenousAccess(result.flow, { catheter: "20G", site: "elbow" }).status, "yellow");
  assert.equal(contrastCore.assessVenousAccess(result.flow, { catheter: "18G", site: "forearm" }).status, "red");
  assert.equal(result.flow, 4.5);
});

test("доза выбирается по отдельным регионам и коэффициентам фантома головы", () => {
  const { head, headneck, neck } = study.dose.regions;
  assert.equal(study.dose.defaultRegion, "head");
  assert.equal(head.ph, "Head 16");
  assert.equal(headneck.ph, "Head 16");
  assert.equal(neck.ph, "Head 16");
  assert.equal(effectiveDose(1200, head.k), 1.68);
  assert.equal(effectiveDose(500, headneck.k), 1.25);
  assert.equal(effectiveDose(500, neck.k), 3);
});
