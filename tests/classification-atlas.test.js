const test = require("node:test");
const assert = require("node:assert/strict");
const { openSite, read } = require("./env");

function template(window, id) {
  const root = window.document.createElement("div");
  const content = read("content/templates/" + id + ".md").split("\n---\n")[1];
  const api = window.RH_TEMPLATE(content, root);
  const choice = value => root.querySelector('.classification-choice[aria-label="' + value + '"]');
  const selected = () => root.querySelector('.classification-choice[aria-pressed="true"]');
  return { root, api, choice, selected };
}

test("Односторонние атласы Kellgren–Lawrence выбирают существующие степени I–IV", async t => {
  const window = await openSite();
  t.after(() => window.close());
  for (const id of ["xr-knee-oa", "xr-hip-oa"]) {
    const { root, api, choice, selected } = template(window, id);
    assert.equal(selected(), null);
    assert.equal(choice("Степень 0"), null);
    assert.equal(root.querySelectorAll(".kl-images img").length, 5);
    for (const [grade, roman] of ["I", "II", "III", "IV"].entries()) {
      const illustrated = choice("Степень " + (grade + 1));
      illustrated.click();
      assert.equal(selected(), illustrated);
      assert.match(api.text("conclusion"), new RegExp(", " + roman + " стадия по Kellgren–Lawrence"));
    }
    const manual = root.querySelector('[data-update-target="toggle:стадия"]');
    manual.click();
    assert.equal(selected(), choice("Степень 1"));
    assert.match(api.text("protocol"), /сомнительно сужена/);
  }
});

test("Двусторонние атласы меняют только указанную сторону", async t => {
  const window = await openSite();
  t.after(() => window.close());
  for (const id of ["xr-knee-oa-both", "xr-hip-oa-both", "xr-pelvis"]) {
    const { root, api, choice, selected } = template(window, id);
    const [right, left] = root.querySelectorAll(".classification-sides button");
    const original = api.text("conclusion");
    assert.equal(choice("Степень 4").disabled, true);
    choice("Степень 4").click();
    assert.equal(api.text("conclusion"), original);
    right.click();
    choice("Степень 4").click();
    left.click();
    assert.equal(selected(), null);
    choice("Степень 3").click();
    assert.match(api.text("conclusion"), /справа — IV стадия, слева — III стадия/);
    assert.match(api.text("protocol"), /Слева суставная щель неравномерно сужена|Слева: суставная щель неравномерно сужена/);
    right.click();
    assert.equal(selected(), choice("Степень 4"));
    choice("Степень 0").click();
    assert.equal(selected(), choice("Степень 0"));
    assert.match(right.textContent, /Степень 0/);
    assert.match(left.textContent, /Степень 3/);
  }
});

test("GCA синхронизируется с ручным вводом и остаётся справкой в перфузии", async t => {
  const window = await openSite();
  t.after(() => window.close());
  for (const id of ["ct-brain", "ct-brain-short"]) {
    const { root, api, choice, selected } = template(window, id);
    const input = [...root.querySelectorAll("input")].find(field =>
      field.previousSibling?.textContent.endsWith("по шкале GCA ") ||
      field.labels[0]?.textContent.includes("корковой атрофии по шкале GCA"));
    assert.ok(input);
    const conclusion = api.text("conclusion");
    choice("Степень 0").click();
    assert.equal(input.value, "0");
    assert.match(api.text("protocol"), /Атрофия по шкале GCA 0\./);
    assert.equal(api.text("conclusion"), conclusion);
    for (const value of ["3", "другое", ""]) {
      input.value = value;
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
      assert.equal(selected(), value === "3" ? choice("Степень 3") : null);
    }
  }
  const { root } = template(window, "ct-perfusion");
  assert.ok(root.querySelector(".gca-figure .kl-zoom img"));
  assert.equal(root.querySelector(".classification-choice"), null);
});

test("Атлас эндопротеза различает три типа фиксации, справочные атласы остаются справочными", async t => {
  const window = await openSite();
  t.after(() => window.close());
  const { api, choice, selected } = template(window, "xr-hip-tha");
  const conclusion = api.text("conclusion");
  const cases = [
    ["Цементная чашка", "с помощью цементирующего вещества"],
    ["Бесцементная чашка (press-fit)", "по типу press-fit."],
    ["Бесцементная чашка с винтом", "по типу press-fit с дополнительной фиксацией"]
  ];
  for (const [label, report] of cases) {
    choice(label).click();
    assert.equal(selected(), choice(label));
    assert.ok(api.text("protocol").includes(report));
    assert.equal(api.text("conclusion"), conclusion);
  }
  for (const id of ["xr-foot-postop", "ct-temporal"]) {
    const { root } = template(window, id);
    assert.ok(root.querySelector(".kl-zoom img"));
    assert.equal(root.querySelector(".classification-choice"), null);
  }
});

test("У каждого файла атласа своя запись об источнике, лицензии и изменениях", async t => {
  const window = await openSite();
  t.after(() => window.close());
  const cases = [
    ["xr-knee-oa", Array.from({ length: 5 }, (_, grade) => [
      "kellgren-knee/kl-" + grade + ".jpg", "рис. " + (grade + 1), "#page=" + (grade + 3), "Снимок уменьшен"
    ])],
    ["xr-hip-oa", Array.from({ length: 5 }, (_, grade) => [
      "kellgren-hip/kl-" + grade + ".jpg", "рис. 2, степень " + grade, "#diagnostics-15-01932-f002", "Панель выделена"
    ])],
    ["xr-hip-tha", [7, 4, 6].map(figure => ["postop/hip-" + figure + ".jpg", "рис. " + figure, "#Fig" + figure, "Перекодировано в JPEG"])],
    ["xr-foot-postop", [
      ["postop/scarf-akin.jpg", "рис. 3B", "#diagnostics-12-01090-f003", "Панель выделена"],
      ["postop/weil.jpg", "рис. 4B", "#diagnostics-12-01090-f004", "Панель выделена"]
    ]],
    ["ct-temporal", [
      ["temporal/middle-ear.png", "рис. 1", "s00330-024-11021-x#Fig1"],
      ["temporal/inner-ear.jpg", "рис. 3", "s11547-021-01387-z#Fig3"],
      ["temporal/tegmen-labyrinth.png", "рис. 3", "s00330-024-11021-x#Fig3"]
    ]],
    ...["ct-brain", "ct-brain-short", "ct-perfusion"].map(id => [id, [
      ["gca-ct.webp", "рис. 1", "s00330-023-10107-2#Fig1", "Выделен верхний ряд"]
    ]])
  ];
  for (const [id, expected] of cases) {
    const { root, api } = template(window, id);
    const credits = [...root.querySelectorAll(".kl-source [data-image-credit]")];
    const images = [...root.querySelectorAll(".kl-images img")].map(image => image.dataset.hintSrc);
    const paths = expected.map(([file]) => "assets/img/" + file);
    assert.deepEqual([...new Set(images)], paths, id);
    assert.deepEqual(credits.map(credit => credit.dataset.imageCredit), paths, id);
    expected.forEach(([, figure, fragment, changes], index) => {
      const credit = credits[index];
      const [source, license] = credit.querySelectorAll("a");
      assert.ok(source.textContent.includes(figure), id);
      assert.ok(source.href.endsWith(fragment), id);
      assert.equal(license.textContent, "CC BY 4.0");
      assert.equal(license.href, "https://creativecommons.org/licenses/by/4.0/");
      if (changes) assert.ok(credit.textContent.includes(changes), id);
    });
    assert.doesNotMatch(api.text("protocol"), /CC BY/);
    assert.doesNotMatch(api.text("conclusion"), /CC BY/);
  }
});
