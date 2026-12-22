import "./venous-access.js";
import { node } from "../dom.mjs";
import { calculateFixedVolumeContrast, calculateLocalContrast, contrastCore } from "../calculators/contrast.mjs";

const formatter = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false
});
const format = value => formatter.format(value);
const metrics = [
  ["contrast-volume", "volume", " мл", String],
  ["injection-flow", "flow", " мл/с", format],
  ["saline-volume", "saline", " мл", String],
  ["contrast-time", "contrastTime", " с", format],
  ["saline-time", "salineTime", " с", format],
  ["total-time", "totalTime", " с", format]
];

const injectorTable = `
      <table class="injector">
        <caption>Программа инжектора</caption>
        <thead>
          <tr><th scope="col">Фаза</th><th scope="col">Объём</th><th scope="col">Скорость</th><th scope="col">Время</th></tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Контраст</th>
            <td id="contrast-volume">—</td>
            <td rowspan="2" title="Одинаковая скорость в обеих фазах" id="injection-flow">—</td>
            <td id="contrast-time">—</td>
          </tr>
          <tr>
            <th scope="row">Физраствор</th>
            <td id="saline-volume">—</td>
            <td id="saline-time">—</td>
          </tr>
        </tbody>
        <tfoot>
          <tr><th scope="row" colspan="3">Общее время введения</th><td id="total-time">—</td></tr>
        </tfoot>
      </table>`;

function mountAccess(section) {
  const access = section.closest("#study").querySelector("[data-venous-access]");
  return globalThis.RH_VENOUS_ACCESS.mount(access, contrastCore);
}

export function setupFixedVolumeContrast(section, { contrast: settings, title }) {
  const updateAccess = mountAccess(section);
  section.insertAdjacentHTML("beforeend", `
    <div class="fields">
      <div>
        <label for="contrast-flow">Скорость обеих фаз, мл/с</label>
        <input id="contrast-flow" type="text" inputmode="decimal" autocomplete="off" aria-describedby="contrast-feedback">
      </div>
    </div>
    <p class="feedback muted" id="contrast-feedback" role="status"></p>
    ${injectorTable}
  `);
  const field = section.querySelector("#contrast-flow");
  const feedback = section.querySelector("#contrast-feedback");
  const fields = metrics.map(([id, ...metric]) => [section.querySelector("#" + id), ...metric]);
  const range = settings.flowRange.map(contrastCore.formatMeasure).join("–");

  function update() {
    const { invalidFlow, result } = calculateFixedVolumeContrast(field.value, settings);
    field.setAttribute("aria-invalid", String(invalidFlow));
    feedback.classList.toggle("error", invalidFlow);
    feedback.textContent = invalidFlow ? "Введите скорость в диапазоне " + range + " мл/с."
      : result ? "Сверьте пригодность венозного доступа для выбранной скорости."
      : "Укажите скорость в диапазоне " + range + " мл/с.";
    for (const [output, key, unit, render] of fields) {
      const value = result?.[key] ?? settings[key];
      const formatValue = key === "flow" ? contrastCore.formatMeasure : render;
      output.textContent = value === undefined ? "—" : formatValue(value) + unit;
    }
    updateAccess([{ title, flow: result?.flow }]);
  }
  field.addEventListener("input", update);
  window.addEventListener("pageshow", update);
  update();
}

export function setupContrast(section, { contrast: settings, title }) {
  const updateAccess = mountAccess(section);
  const protocol = contrastCore.protocols[settings.protocol];
  const fieldNote = protocol?.fieldNote;
  const description = "contrast-feedback" + (fieldNote ? " contrast-field-note" : "");
  const intro = `<p class="mini-note">Калькулятор предназначен для взрослых пациентов (18+)</p>
      <p class="aside"></p>`;
  section.insertAdjacentHTML("beforeend", `
    <form id="contrast-form" novalidate>
      ${settings.collapseIntro ? `<details class="contrast-about">
        <summary>О калькуляторе</summary>
        ${intro}
      </details>` : intro}
      <div class="fields${settings.protocol === "pe" ? " pulmonary-contrast-fields" : ""}">
        <div>
          <label for="weight">Масса пациента, кг</label>
          <input id="weight" type="text" inputmode="decimal" autocomplete="off" placeholder="Например, 70" aria-describedby="${description}">
        </div>
        ${fieldNote ? `<div>
          <label for="height">Рост пациента, см</label>
          <input id="height" type="text" inputmode="decimal" autocomplete="off" placeholder="Например, 170" aria-describedby="${description}">
        </div>` : ""}
        <div>
          <label for="concentration">Концентрация, мг йода/мл</label>
          <select id="concentration" aria-describedby="contrast-feedback">
            <option value="">Выберите</option>
          </select>
        </div>
        ${settings.localFlow ? `<div>
          <label for="contrast-flow">Скорость по протоколу отделения, мл/с</label>
          <input id="contrast-flow" type="text" inputmode="decimal" autocomplete="off" aria-describedby="contrast-flow-feedback">
          <p class="feedback error" id="contrast-flow-feedback" role="status"></p>
        </div>` : ""}
      </div>
      ${fieldNote ? '<p class="mini-note" id="contrast-field-note"></p>' : ""}
      <p class="feedback muted" id="contrast-feedback" role="status"></p>
      ${settings.protocol === "pe" ? '<div id="contrast-result-status" role="status" aria-atomic="true"></div>' : ""}
      ${settings.coefficients ? `<div class="w-out contrast-volume-result" role="status">
        <span class="w-hint">Объём контраста</span>
        <span id="contrast-volume"><strong class="w-num">—</strong><span class="contrast-volume-unit"></span></span>
      </div>` : injectorTable}
      ${protocol ? `<p class="mini-note" id="contrast-bmi" role="status" hidden></p>
        <p class="mini-note" id="contrast-notice" role="status" hidden></p>` : ""}
      <ul class="warnings" id="contrast-warnings" aria-live="polite" hidden></ul>
      ${protocol ? `<details id="contrast-calculation" hidden>
        <summary>Как рассчитано</summary>
        <p data-protocol-note></p>
        <ul data-metrics></ul>
        <p data-explanation></p>
        <p data-access-note></p>
        <p>Медицинские источники</p>
        <ul data-sources></ul>
      </details>` : ""}
    </form>
  `);
  const form = section.querySelector("form");
  form.querySelector(".aside").textContent = settings.intro;
  const weight = form.querySelector("#weight");
  const height = form.querySelector("#height");
  const concentration = form.querySelector("#concentration");
  const localFlow = form.querySelector("#contrast-flow");
  const flowFeedback = form.querySelector("#contrast-flow-feedback");
  const feedback = form.querySelector("#contrast-feedback");
  const resultStatus = form.querySelector("#contrast-result-status");
  const volumeNumber = form.querySelector(".contrast-volume-result .w-num");
  const volumeUnit = form.querySelector(".contrast-volume-unit");
  const warnings = form.querySelector("#contrast-warnings");
  const details = form.querySelector("#contrast-calculation");
  const bmi = form.querySelector("#contrast-bmi");
  const notice = form.querySelector("#contrast-notice");
  if (fieldNote) form.querySelector("#contrast-field-note").textContent = fieldNote;
  if (details) {
    details.querySelector("[data-protocol-note]").textContent = contrastCore.adultProtocolNote;
    details.querySelector("[data-access-note]").textContent = contrastCore.vascularAccessNote;
    for (const [label, url] of protocol.sources) {
      const link = node("a", label);
      link.href = url;
      const item = node("li");
      item.append(link);
      details.querySelector("[data-sources]").append(item);
    }
  }
  const fields = metrics.map(([id, ...metric]) => [form.querySelector(".injector #" + id), ...metric])
    .filter(([field]) => field);
  for (const value of protocol ? contrastCore.concentrations : settings.concentrations) {
    const option = node("option", String(value));
    option.value = String(value);
    concentration.append(option);
  }

  function update() {
    const value = Number(concentration.value);
    const calculation = protocol
      ? contrastCore.calculate(settings.protocol, weight.value, height?.value ?? "", value)
      : calculateLocalContrast(weight.value, value, settings);
    let flow = settings.coefficients ? settings.flow : calculation.result?.flow;
    if (localFlow) {
      flow = contrastCore.inputNumber(localFlow.value, [Number.MIN_VALUE, Number.MAX_VALUE]);
      const invalid = Number.isNaN(flow);
      localFlow.setAttribute("aria-invalid", String(invalid));
      flowFeedback.textContent = invalid ? "Введите скорость больше нуля." : "";
    }
    updateAccess([{ title: settings.accessLabel ?? title, flow }]);
    const { result, error, warnings: items = [], invalidWeight, invalidHeight } = calculation;
    weight.setAttribute("aria-invalid", String(Boolean(invalidWeight)));
    height?.setAttribute("aria-invalid", String(Boolean(invalidHeight)));
    feedback.classList.toggle("error", Boolean(error));
    const prompt = settings.protocol === "pe" ? "Укажите концентрацию."
      : height ? "Укажите массу или рост и выберите концентрацию." : "Укажите массу и концентрацию.";
    feedback.textContent = error || (result ? "" : prompt);
    for (const [field, key, unit, render] of fields) {
      const formatValue = protocol && render === format ? contrastCore.formatOne : render;
      field.textContent = result ? formatValue(result[key]) + unit : "—";
    }
    if (volumeNumber) {
      volumeNumber.textContent = result?.volume ?? "—";
      volumeUnit.textContent = result ? " мл" : "";
    }
    if (resultStatus) {
      const { formatOne } = contrastCore;
      const message = result ? `Объём контраста ${result.volume} мл. Скорость ${formatOne(result.flow)} мл/с. ` +
        `Время введения контраста ${formatOne(result.contrastTime)} с.` : "";
      if (resultStatus.textContent !== message) resultStatus.textContent = message;
    }
    warnings.replaceChildren(...items.map(item => node("li", item)));
    warnings.hidden = items.length === 0;
    if (!details) return;

    bmi.hidden = result?.displayedBmi == null;
    bmi.textContent = bmi.hidden ? "" : "ИМТ " + contrastCore.formatOne(result.displayedBmi) + " кг/кв.м";
    notice.textContent = calculation.notices?.join(" ") || "";
    notice.hidden = !notice.textContent;
    details.hidden = !result;
    const { formatMeasure, referenceConcentration } = contrastCore;
    const lines = result ? [
      "При " + referenceConcentration + " мг йода/мл базовый объём " + formatMeasure(result.baseVolume) +
        " мл и скорость " + formatMeasure(result.baseFlow) + " мл/с",
      "Фактическая масса йода " + formatMeasure(result.iodine) + " г",
      "Скорость поступления йода (IDR) " + formatMeasure(result.idr) + " г/с",
      "Продолжительность введения РКП " + contrastCore.formatOne(result.contrastTime) + " с",
    ] : [];
    details.querySelector("[data-metrics]").replaceChildren(...lines.map(line => node("li", line)));
    details.querySelector("[data-explanation]").textContent = calculation.explanation || "";
  }

  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", update);
  concentration.addEventListener("change", update);
  window.addEventListener("pageshow", update);
  update();
}
