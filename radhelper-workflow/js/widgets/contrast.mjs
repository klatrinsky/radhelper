import { node } from "../dom.mjs";
import { calculateLegContrast, calculatePulmonaryContrast } from "../calculators/contrast.mjs";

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

export function setupContrast(section, settings, withWeight) {
  const weightField = withWeight ? `
    <div>
      <label for="weight">Масса пациента, кг</label>
      <input id="weight" type="text" inputmode="decimal" autocomplete="off" placeholder="Например, 70" aria-describedby="contrast-feedback">
    </div>
  ` : "";
  section.insertAdjacentHTML("beforeend", `
    <form id="contrast-form" novalidate>
      <p class="aside"></p>
      <div class="fields${withWeight ? "" : " pulmonary-contrast-fields"}">
        ${weightField}
        <div>
          <label for="concentration">Концентрация, мг йода/мл</label>
          <select id="concentration" aria-describedby="contrast-feedback">
            <option value="">Выберите</option>
          </select>
        </div>
      </div>
      <p class="feedback muted" id="contrast-feedback" role="status"></p>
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
      </table>
      <ul class="warnings" id="contrast-warnings" aria-live="polite" hidden></ul>
    </form>
  `);
  const form = section.querySelector("form");
  form.querySelector(".aside").textContent = settings.intro;
  const weight = form.querySelector("#weight");
  const concentration = form.querySelector("#concentration");
  const feedback = form.querySelector("#contrast-feedback");
  const warnings = form.querySelector("#contrast-warnings");
  for (const value of settings.concentrations) {
    const option = node("option", String(value));
    option.value = String(value);
    concentration.append(option);
  }

  function update() {
    const value = Number(concentration.value);
    const { result, error, warnings: items = [] } = withWeight
      ? calculateLegContrast(weight.value, value, settings)
      : calculatePulmonaryContrast(value, settings);
    weight?.setAttribute("aria-invalid", String(Boolean(error)));
    feedback.classList.toggle("error", Boolean(error));
    feedback.textContent = error || (result ? "" : withWeight ? "Укажите массу и концентрацию." : "Укажите концентрацию.");
    for (const [id, key, unit, format] of metrics) {
      form.querySelector("#" + id).textContent = result ? format(result[key]) + unit : "—";
    }
    warnings.replaceChildren(...items.map(item => node("li", item)));
    warnings.hidden = items.length === 0;
  }

  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", update);
  concentration.addEventListener("change", update);
  window.addEventListener("pageshow", update);
  update();
}
