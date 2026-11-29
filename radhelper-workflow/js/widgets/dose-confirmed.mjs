import { validDlp, effectiveDose, decDose, totalDlpLabel } from "../calculators/dose.mjs";
import { $ } from "../dom.mjs";

export function setupConfirmedDose({ coefficient, maxDLP, phantom: expectedPhantom }) {
  const rows = $("dose-rows");
  const phantom = $("dose-phantom");
  const out = $("dose-result");
  const add = $("dose-add");
  const limitLabel = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 20 }).format(maxDLP).replace(/\s/g, " ");
  let sequence = 0;

  function addRow(focus = false) {
    const row = $("dose-row").content.firstElementChild.cloneNode(true);
    const input = row.querySelector("input");
    input.id = "dose-dlp-" + (++sequence);
    row.querySelector("label").htmlFor = input.id;
    row.querySelector("button").addEventListener("click", () => {
      const neighbor = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      show();
      neighbor?.querySelector("input").focus();
    });
    rows.append(row);
    show();
    if (focus) input.focus();
  }

  function show() {
    let totalDlp = 0;
    let invalid = false;
    let incomplete = false;
    for (const row of rows.children) {
      row.querySelector("button").hidden = rows.children.length < 2;
      const input = row.querySelector("input");
      const raw = input.value.trim().replace(",", ".");
      const value = Number(raw);
      const bad = raw !== "" && !validDlp(raw, maxDLP);
      input.setAttribute("aria-invalid", String(bad));
      invalid ||= bad;
      incomplete ||= raw === "";
      if (!bad && raw) totalDlp += value;
    }
    out.classList.toggle("bad", invalid);
    if (invalid || !totalDlp || incomplete || !phantom.checked) {
      out.textContent = invalid ? `Введите число больше 0 и не больше ${limitLabel} мГр·см.`
        : !totalDlp ? "Введите DLP из отчёта."
        : incomplete ? "Заполните или уберите пустые строки."
        : `Подтвердите фантом ${expectedPhantom} по дозовому отчёту.`;
      return;
    }

    const effective = effectiveDose(totalDlp, coefficient);
    const dose = document.createElement("span");
    dose.className = "w-num";
    dose.textContent = decDose(effective) + " мЗв";
    const hint = document.createElement("span");
    hint.className = "w-hint";
    hint.textContent = "DLP " + totalDlpLabel(totalDlp) + " мГр·см";
    out.replaceChildren(dose, hint);
  }

  rows.addEventListener("input", show);
  phantom.addEventListener("change", show);
  add.addEventListener("click", () => addRow(true));
  window.addEventListener("pageshow", show);
  addRow();
}
