const test = require("node:test");
const assert = require("node:assert/strict");
const { createHistory, identifier, rank } = require("../assets/js/frequent");

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse("2026-12-04T12:00:00+03:00");

function fixture() {
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
  return { data, history: lab => createHistory(lab, () => storage, () => now) };
}

test("хранит только пары идентификатор–время в скользящем окне 30 дней", () => {
  const { data, history } = fixture();
  const rad = history(false);
  const recent = now - 30 * DAY + 1;
  data.set(rad.key, JSON.stringify([
    ["expired", recent - 1], ["more-expired", recent - DAY], ["current", recent],
    ["future", now + DAY], ["invalid timestamp", now], ["current", "not a time"],
    ["current", now, "лишнее поле"], null
  ]));
  assert.deepEqual(rad.update("new"), [["current", recent], ["new", now]]);
  assert.deepEqual(JSON.parse(data.get(rad.key)), [["current", recent], ["new", now]]);

  data.set(rad.key, '[["current",');
  assert.deepEqual(rad.update(), []);
  assert.equal(data.has(rad.key), false);
  data.set(rad.key, JSON.stringify([["expired", now - 30 * DAY]]));
  assert.deepEqual(rad.update(), []);
  assert.equal(data.has(rad.key), false);
});

test("выбирает до пяти доступных вариантов с тремя открытиями, при равенстве учитывает давность", () => {
  const ids = ["high", "recent", "older", "tie-a", "tie-b", "tie-c", "seldom"];
  const entries = new Map(ids.map(id => [id, { id, title: "Текущее название " + id }]));
  const opens = (id, count, latest) => Array.from({ length: count }, (_, i) => [id, latest - i]);
  const events = [
    ...opens("deleted", 9, now), ...opens("high", 4, now - 30),
    ...opens("recent", 3, now - 10), ...opens("older", 3, now - 15),
    ...opens("tie-c", 3, now - 20), ...opens("tie-b", 3, now - 20), ...opens("tie-a", 3, now - 20),
    ...opens("seldom", 2, now)
  ];
  assert.deepEqual(rank(events, entries), ids.slice(0, 5).map(id => entries.get(id)));
  assert.equal(identifier("old-filename", "new-filename"), "old-filename");
  assert.equal(identifier("недопустимый", "new-filename"), "new-filename");
});

test("очистка истории лаборанта сохраняет статистику врача", () => {
  const { data, history } = fixture();
  const rad = history(false);
  const lab = history(true);
  rad.update("same-id");
  lab.update("same-id");
  lab.update("same-id");
  assert.deepEqual(rad.update(), [["same-id", now]]);
  assert.deepEqual(lab.update(), [["same-id", now], ["same-id", now]]);
  lab.clear();
  assert.equal(data.has(lab.key), false);
  assert.deepEqual(rad.update(), [["same-id", now]]);
});

test("сбой доступа к localStorage и отказ записи не мешают продолжить работу", () => {
  const denied = () => { throw new Error("storage denied"); };
  const throwsOnWrite = () => ({ getItem: () => null, setItem: denied, removeItem: denied });
  for (const getStorage of [denied, throwsOnWrite]) {
    const history = createHistory(false, getStorage, () => now);
    assert.deepEqual(history.update("template"), []);
    assert.doesNotThrow(history.clear);
  }
});
