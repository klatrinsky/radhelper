import { validDlp, effectiveDose, decDose, dec, totalDlpLabel } from "../calculators/dose.mjs";
import { node } from "../dom.mjs";

export function setupFixedDose(el, settings) {
  el.innerHTML =
    '<p>' + settings.label + ' · ' + settings.phantom + '</p>' +
    '<p class="mini-note">Сверьте фантом с отчётом. Для каждого сканирования введите его DLP отдельно.</p>' +
    '<div class="w-rows"></div>' +
    '<button type="button" class="w-add">+ Ещё сканирование</button>' +
    '<div class="w-out" role="status"></div>' +
    '<details><summary>Подсказки</summary><p>Оценка для взрослых. Коэффициент пересчёта для ' + settings.region + ' ' +
    dec(settings.coefficient, settings.digits) + ' мЗв/(мГр·см). При другом фантоме или охвате согласуйте расчёт.</p></details>';
  const rows = el.querySelector(".w-rows");
  const out = el.querySelector(".w-out");
  let sequence = 0;

  function addRow() {
    const row = node("div");
    row.className = "w-row pulmonary-dose-row";
    const label = node("label", "DLP, мГр·см");
    const input = node("input");
    input.className = "w-input w-dlp";
    input.id = "w-dlp-" + (++sequence);
    input.type = "text";
    input.inputMode = "decimal";
    input.autocomplete = "off";
    label.htmlFor = input.id;
    const remove = node("button", "×");
    remove.type = "button";
    remove.className = "w-del";
    remove.setAttribute("aria-label", "Убрать строку");
    remove.addEventListener("click", () => {
      row.remove();
      show();
    });
    row.append(label, input, remove);
    rows.append(row);
    show();
  }

  function show() {
    const entries = [...rows.querySelectorAll(".w-row")];
    let total = 0, totalDlp = 0, invalid = false, incomplete = false;
    for (const row of entries) {
      row.querySelector(".w-del").hidden = entries.length < 2;
      const input = row.querySelector("input");
      const raw = input.value.trim().replace(",", ".");
      const value = Number(raw);
      const bad = raw !== "" && !validDlp(raw, settings.maxDLP);
      input.setAttribute("aria-invalid", String(bad));
      invalid ||= bad;
      incomplete ||= raw === "";
      if (bad || !raw) continue;
      totalDlp += value;
      total += effectiveDose(value, settings.coefficient);
    }
    out.classList.toggle("bad", invalid);
    if (invalid || !totalDlp) {
      out.textContent = invalid ? "Проверьте DLP в мГр·см." : "Введите DLP из отчёта.";
      return;
    }
    const dose = node("span", decDose(total) + " мЗв");
    dose.className = "w-num";
    const hint = node("span", "DLP " + totalDlpLabel(totalDlp) + " мГр·см");
    hint.className = "w-hint";
    out.replaceChildren(dose, hint);
    if (incomplete) out.append(node("p", "Неполная сумма. Заполните или уберите пустые строки."));
  }

  rows.addEventListener("input", show);
  el.querySelector(".w-add").addEventListener("click", addRow);
  window.addEventListener("pageshow", show);
  addRow();
}
