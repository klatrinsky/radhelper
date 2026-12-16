const test = require("node:test");
const assert = require("node:assert/strict");
const { openSite, read } = require("./env");

function search(w, text) {
  const q = w.document.getElementById("q");
  q.value = text;
  q.dispatchEvent(new w.Event("input"));
}

test("индекс шаблонов одинаково обрабатывает регистр, е/ё и ъ/ь", async t => {
  const w = await openSite();
  t.after(() => w.close());
  const { groupStudies, queryWords, rankStudies, bestVariant } = w.RH_SEARCH;
  const studies = groupStudies([
    { study: "Обзор", variant: "Подробно", searchText: "объёмный обзор" },
    { study: "Расчёт объёма", variant: "Кратко", searchText: "объёмный расчёт" },
    { study: "Расчёт объёма", variant: "Подробно", searchText: "ОБЪЁМ, дозировка, подьём" }
  ]);

  for (const query of ["объем", "объём", "обьем", "обьём", "ОБЪЁМ"]) {
    const words = queryWords(query);
    const ranked = rankStudies(studies, words);
    assert.deepEqual(Array.from(ranked, study => study.title), ["Расчёт объёма", "Обзор"], query);
    assert.equal(ranked[0].variants[bestVariant(ranked[0], words)].variant, "Подробно", query);
  }
  for (const query of ["КТ ДОЗИРОВКА", "подъём"]) {
    assert.equal(rankStudies(studies, queryWords(query))[0].title, "Расчёт объёма", query);
  }
  assert.deepEqual(Array.from(rankStudies(studies, queryWords("ОБЬ")), study => study.title), ["Обзор", "Расчёт объёма"]);
});

test("прямая ссылка выбирает вкладку, а кнопка копирует адрес активного варианта", async t => {
  const w = await openSite({ query: "?protocol=ct-brain-short" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  assert.deepEqual(w.__errors, []);
  assert.equal($("#study").dataset.src, "content/templates/ct-brain-short.md");
  assert.equal($(".tab[aria-selected=true]").firstChild.textContent, "Кратко");
  assert.ok($(".hints details"));

  let clipboard;
  w.document.execCommand = command => {
    assert.equal(command, "copy");
    clipboard = $("textarea[readonly]").value;
    return true;
  };
  $(".rh-share-toggle").click();
  $("[data-share-copy]").click();
  assert.equal(clipboard, "https://radhelper.ru/?protocol=ct-brain-short");
  $(".tab:not([aria-selected=true])").click();
  $(".rh-share-toggle").click();
  $("[data-share-copy]").click();
  assert.equal(clipboard, "https://radhelper.ru/?protocol=ct-brain");
  assert.equal(w.location.search, "?protocol=ct-brain");

  search(w, "денситометрия");
  assert.equal(w.location.search, "");
  assert.equal($("#study").dataset.src, "content/templates/dxa.md");
  $("#homeBtn").click();
  assert.equal(w.location.hash, "#radhelper");
  assert.equal($("#study").hidden, true);
  assert.ok(w.document.body.classList.contains("home"));
});

test("неизвестная ссылка оставляет доступ к поиску и каталогу переломов", async t => {
  const w = await openSite({ query: "?protocol=unknown" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  assert.match($("#study [role=status]").textContent, /не найден/);
  search(w, "переломы");
  const app = $("#study .app-entry a");
  assert.equal(app.textContent, "Открыть конструктор переломов →");
  assert.equal(app.getAttribute("href"), "pages/fractures.html");
  w.document.execCommand = () => {
    assert.equal($("textarea[readonly]").value, "https://radhelper.ru/pages/fractures.html");
    return true;
  };
  $("#study .rh-share-toggle").click();
  $("#study [data-share-copy]").click();
  await Promise.resolve();
  assert.equal($("#study .rh-share-status").textContent, "Ссылка скопирована");
});

test("сброс очищает текущий вариант, а переходы между вкладками сохраняют данные", async t => {
  const w = await openSite({ query: "?protocol=ct-brain-short" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  const field = () => $('.tpl input[data-name="Рога"]');
  const notes = () => $(".additional-findings textarea");
  const fill = (horns, findings) => {
    field().value = horns;
    field().dispatchEvent(new w.Event("input", { bubbles: true }));
    notes().value = findings;
  };
  const switchTab = () => $(".tab:not([aria-selected=true])").click();

  fill("23", "Краткий вариант");
  switchTab();
  fill("28", "Подробный вариант");
  switchTab();
  assert.equal(field().value, "23");
  assert.equal(notes().value, "Краткий вариант");

  $(".reset").click();
  assert.equal(field().value, "");
  assert.equal(notes().value, "");
  assert.deepEqual([...w.document.querySelectorAll(".sheet-bar button")].map(button => button.textContent),
    ["Сбросить", "Скопировать протокол"]);
  assert.equal(w.location.search, "?protocol=ct-brain-short");
  switchTab();
  assert.equal(field().value, "28");
  assert.equal(notes().value, "Подробный вариант");
  switchTab();
  assert.equal(field().value, "");
  assert.equal(notes().value, "");
});

test("сохранённая форма снимает подсветку один раз и подтверждает копирование в течение восьми секунд", async t => {
  const w = await openSite({ query: "?protocol=ct-brain-short" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  const field = $('.tpl input[data-name="Рога"]');
  const switchTab = () => $(".tab:not([aria-selected=true])").click();
  switchTab();
  switchTab();
  assert.equal($('.tpl input[data-name="Рога"]'), field);

  let now = w.Date.now();
  w.Date.now = () => now;
  const copied = [];
  w.document.execCommand = () => {
    copied.push($("textarea[readonly]").value);
    return true;
  };
  const button = $(".copy");
  button.click();
  assert.deepEqual(copied, []);
  assert.equal(button.textContent, "Всё равно скопировать");
  assert.equal($("#toast").textContent, "Не заполнено: Рога, по шкале GCA");
  assert.equal(w.document.activeElement, field);
  assert.ok(field.classList.contains("miss"));

  const removeHighlight = t.mock.method(field.classList, "remove");
  field.value = "23";
  field.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(removeHighlight.mock.calls.filter(call => call.arguments.includes("miss")).length, 1);
  assert.equal(field.classList.contains("miss"), false);
  assert.ok($(".tpl input.miss"));

  now += 8000;
  button.click();
  assert.deepEqual(copied, []);
  assert.equal(button.textContent, "Всё равно скопировать");
  now += 7999;
  button.click();
  assert.equal(copied.length, 1);
  assert.match(copied[0], /индекс Эванса/);
  assert.equal(button.textContent, "Скопировать протокол");
  assert.equal($("#toast").textContent, "Скопировано");
});

test("кнопки маммографии раздельно копируют протокол и заключение", async t => {
  const w = await openSite({ query: "?protocol=mmg-ds" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  let clipboard;
  w.document.execCommand = command => {
    assert.equal(command, "copy");
    clipboard = $("textarea[readonly]").value;
    return true;
  };

  $(".copy").click();
  assert.match(clipboard, /^Обзорные снимки обеих молочных желёз выполнены в стандартных косых и прямых проекциях\./);
  assert.doesNotMatch(clipboard, /заключение:/i);
  assert.equal(clipboard.match(/BI-RADS 1/g).length, 2);
  assert.match(clipboard, /Рекомендации: контрольная маммография через 12 месяцев\.$/);
  const protocol = clipboard;
  const findings = $(".additional-findings textarea");
  assert.equal(findings.value, "");
  const findingsGroup = findings.closest(".additional-findings-group");
  assert.ok(findingsGroup.nextElementSibling.matches(".tpl-conclusion"));
  assert.equal(findingsGroup.querySelector('input[type="checkbox"]').checked, false);

  findings.value = " \n \t ";
  $(".copy").click();
  assert.equal(clipboard, protocol);
  findings.value = " \nПервая дополнительная находка.\nВторая дополнительная находка. \n";
  $(".copy").click();
  assert.equal(clipboard, protocol.replace(/\n+Рекомендации:/,
    "\n\nПервая дополнительная находка.\nВторая дополнительная находка.\n\nРекомендации:"));

  $(".copy-conclusion").click();
  assert.equal(clipboard, "Левая молочная железа: BI-RADS 1.\nПравая молочная железа: BI-RADS 1.");
});

test("КТ почек: можно вернуться к автоматическому заключению и сохранить ручной текст", async t => {
  for (const [id, normal] of [
    ["ct-kidneys", "МСКТ картина: Конкременты в почках не выявлены.\nКонкременты в мочеточниках не выявлены.\nЧЛС не расширены.\nМочеточники не расширены."],
    ["ct-kidneys-contrast", "МСКТ картина: Объёмные образования почек не выявлены.\nЧЛС не расширены.\nМочеточники не расширены."],
  ]) {
    const w = await openSite({ query: "?protocol=" + id });
    t.after(() => w.close());
    const $ = selector => w.document.querySelector(selector);
    const mode = $(".tpl-conclusion .tpl-extra .tg");
    const field = $(".tpl-conclusion .hid + input");
    const conclusion = $(".copy-conclusion");
    let clipboard;
    w.document.execCommand = () => {
      clipboard = $("textarea[readonly]").value;
      return true;
    };
    assert.equal($("#study").dataset.src, "content/templates/" + id + ".md");
    assert.equal(mode.querySelector("span:not([hidden])").textContent, "Редактировать заключение");
    assert.ok(field.closest(".ln").hidden);
    conclusion.click();
    assert.equal(clipboard, normal);

    const filling = [...w.document.querySelectorAll(".tpl .tg")]
      .find(toggle => toggle.firstElementChild?.textContent.startsWith("удовлетворительно."));
    $(".copy").click();
    assert.match(clipboard, /Мочевой пузырь наполнен удовлетворительно\. Стенка не утолщена, объёмные образования и конкременты не определяются\./);
    filling.click();
    $(".copy").click();
    assert.match(clipboard, /Мочевой пузырь наполнен неудовлетворительно\./);
    assert.doesNotMatch(clipboard, /Мочевой пузырь наполнен неудовлетворительно\. Стенка|Стенка не утолщена, объёмные образования и конкременты/);
    conclusion.click();
    assert.equal(clipboard, normal);
    filling.click();
    $(".copy").click();
    assert.match(clipboard, /Мочевой пузырь наполнен удовлетворительно\. Стенка не утолщена, объёмные образования и конкременты не определяются\./);

    mode.click();
    assert.equal(field.closest(".ln").hidden, false);
    conclusion.click();
    assert.equal(conclusion.textContent, "Всё равно скопировать");
    field.value = "Текст заключения врача.";
    field.dispatchEvent(new w.Event("input", { bubbles: true }));
    conclusion.click();
    assert.equal(clipboard, field.value);

    mode.click();
    conclusion.click();
    assert.equal(clipboard, normal);
    mode.click();
    conclusion.click();
    assert.equal(clipboard, "Текст заключения врача.");
    $(".copy").click();
    assert.match(clipboard, id === "ct-kidneys"
      ? /^Исследование выполнено без внутривенного контрастирования\./
      : /^Применено внутривенное болюсное контрастирование \(нативная, кортикомедуллярная, нефрографическая и экскреторная фазы\)\./);
    assert.doesNotMatch(clipboard, /заключение|вручную/i);

    mode.click();
    const kidneys = $('[data-update-target="toggle:размеры почки справа"]');
    kidneys.click();
    conclusion.click();
    assert.equal(clipboard, normal);
    mode.click();
    conclusion.click();
    assert.equal(clipboard, "Текст заключения врача.");
  }
});

test("КТ поясничного отдела синхронизирует угол Кобба в описании и заключении", async t => {
  const w = await openSite({ query: "?protocol=ct-spine-lumbar" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  const scoliosis = [...w.document.querySelectorAll(".tpl .tg")]
    .find(toggle => toggle.firstElementChild?.textContent.startsWith("Ось позвоночника"));
  let clipboard;
  w.document.execCommand = () => {
    clipboard = $("textarea[readonly]").value;
    return true;
  };
  $(".copy-conclusion").click();
  assert.doesNotMatch(clipboard, /угол Кобба/);

  scoliosis.click();
  const angle = scoliosis.querySelector('input[placeholder="__"]');
  const reflected = [...w.document.querySelectorAll(".tpl-conclusion .tg")]
    .find(toggle => toggle.textContent.includes("угол Кобба")).querySelector("input");
  const fill = value => {
    angle.value = value;
    angle.dispatchEvent(new w.Event("input", { bubbles: true }));
    assert.equal(reflected.value, value);
  };
  for (const value of ["23", "18,5"]) {
    fill(value);
    for (const selector of [".copy", ".copy-conclusion"]) {
      $(selector).click();
      assert.ok(clipboard.includes("угол Кобба " + value + "°"));
    }
  }

  fill("");
  clipboard = undefined;
  $(".copy-conclusion").click();
  assert.equal(clipboard, undefined);
  assert.equal($(".copy-conclusion").textContent, "Всё равно скопировать");
  $(".copy-conclusion").click();
  assert.match(clipboard, /угол Кобба \[__\]°/);
  assert.doesNotMatch(clipboard, /18,5|23°/);
});

test("каждый вариант из каталога имеет уникальный идентификатор ссылки", () => {
  const files = read("content/templates/order.txt").split("\n").map(line => line.trim())
    .filter(line => line && !line.startsWith("#"));
  const ids = files.map(file => file.replace(/\.md$/i, ""));
  assert.equal(new Set(ids).size, ids.length);
});

test("история сохраняет полные записи, анонсы и иллюстрации обеих лент", async t => {
  for (const [query, filename] of [["?updates", "news.md"], ["?lab&updates", "news_lab.md"]]) {
    const w = await openSite({ query });
    t.after(() => w.close());
    const $ = selector => w.document.querySelector(selector);
    const archive = $("#newsArchive");
    assert.equal(archive.hidden, false);
    assert.equal($("#news"), null);
    const source = read("content/" + filename);
    const datedEntries = [...source.matchAll(/^# (\d{4}-\d{2}-\d{2})\r?$/gm)].map(match => match[1]);
    const releaseDates = [...source.matchAll(/\{date=(\d{4}-\d{2}-\d{2})/g)].map(match => match[1]);
    const dates = [...new Set([...datedEntries, ...releaseDates])].sort().reverse();
    assert.deepEqual([...archive.querySelectorAll("h2 time")].map(time => time.dateTime), dates);
    for (const date of datedEntries) {
      assert.equal(archive.querySelector(`#news-${date}`)?.closest(".news-day").querySelector("time").dateTime, date);
    }
    assert.equal(archive.querySelector("details"), null);
    const entries = source.split("\n").filter(line => /^[-*] /.test(line));
    assert.equal(archive.querySelectorAll("li").length, entries.length);
    assert.equal(archive.querySelectorAll(".news-past-summary").length, [...source.matchAll(/^  > /gm)].length);
    const images = [...source.matchAll(/^ *!\[[^\]]+\]\(([^)]+)\)/gm)].map(match => match[1]).sort();
    assert.deepEqual([...archive.querySelectorAll(".news-all img")].map(img => img.getAttribute("src")).sort(), images);
    if (filename === "news.md") {
      assert.match(archive.textContent, /Вычитание из десяти мы доверили сайту/);
      assert.match(archive.textContent, /Внесены правки в 70 шаблонов/);
    } else {
      assert.match(archive.textContent, /Котик в логотипе LabHelper/);
    }
    assert.equal($("footer #newsArchiveBtn"), null);
    assert.equal($('footer p:nth-child(2) a[href="pages/terms.html"]').textContent, "Условия использования RadHelper");
    assert.equal($('footer p:nth-child(2) a[href="pages/about.html"]').textContent, "О проекте");
    assert.equal($("footer #lastUpdate"), null);
  }
  assert.match(read("LICENSE"), /CC BY-NC 4\.0/);
});

test("КТ височных костей: галерея открывает локальные снимки поверх шаблона", async t => {
  const w = await openSite({ query: "?protocol=ct-temporal" });
  t.after(() => w.close());
  const guide = w.document.querySelector(".tpl .kl-guide");
  const dialog = guide.querySelector("dialog");
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  assert.equal(guide.open, false);
  assert.equal(guide.querySelectorAll(".kl-zoom").length, 3);
  const images = guide.querySelectorAll(".kl-zoom img");
  images.forEach(image => assert.equal(image.hasAttribute("src"), false));
  const opened = new Promise(resolve => guide.addEventListener("toggle", resolve, { once: true }));
  guide.open = true;
  await opened;
  for (const image of images) {
    const src = image.getAttribute("src");
    assert.match(src, /^assets\/img\/temporal\//);
    image.closest("button").click();
    assert.ok(dialog.open);
    assert.equal(dialog.querySelector("img").getAttribute("src"), src);
    dialog.querySelector("button").click();
    assert.equal(dialog.open, false);
  }
  assert.equal(w.location.search, "?protocol=ct-temporal");
});

test("КТ височных костей: описание хирургических ориентиров сохраняет нормальное заключение", async t => {
  const w = await openSite({ query: "?protocol=ct-temporal" });
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  const toggles = [...w.document.querySelectorAll("#study .tpl .tg")];
  const find = prefix => toggles.find(toggle => toggle.firstElementChild?.textContent.startsWith(prefix));
  let clipboard;
  w.document.execCommand = () => {
    clipboard = $("textarea[readonly]").value;
    return true;
  };
  const copyConclusion = $(".copy-conclusion");
  const normal = "МСКТ картина без признаков патологических изменений височных костей.";
  copyConclusion.click();
  assert.equal(clipboard, normal);
  for (const side of ["справа", "слева"]) {
    const landmarks = find("+ хирургические ориентиры " + side);
    landmarks.click();
    landmarks.querySelector("input").value = "без особенностей";
  }
  $(".copy").click();
  assert.equal((clipboard.match(/Канал лицевого нерва и сосудистые ориентиры: без особенностей/g) || []).length, 2);
  copyConclusion.click();
  assert.equal(clipboard, normal);
  find("Наружный слуховой проход свободен").click();
  clipboard = "Прежнее содержимое буфера";
  copyConclusion.click();
  assert.equal(clipboard, "Прежнее содержимое буфера");
  assert.equal($("#toast").textContent, "Заключение пустое. Копирование пропущено.");
});
