import { calculateEgfr, validEgfrAge } from "../calculators/egfr.mjs";

export function setupEgfr(section, { notifyAt, goodAbove, mediumAt, includeNotifyAt = true, includeGoodAt = false }) {
  section.insertAdjacentHTML("beforeend", `
    <section class="egfr-panel" id="egfr" aria-labelledby="egfr-title">
      <h4 id="egfr-title">Расчётная СКФ</h4>
      <div id="egfr-widget"></div>
      <p class="mini-note"><a href="https://www.niddk.nih.gov/research-funding/research-programs/kidney-clinical-research-epidemiology/laboratory/glomerular-filtration-rate-equations/adults#equations" target="_blank" rel="noopener noreferrer">Формула CKD-EPI 2021 для взрослых</a></p>
    </section>
  `);
  const el = section.querySelector("#egfr-widget");
  el.innerHTML = `
    <div class="fields">
    <label class="w-field"><span class="w-label">Возраст, лет</span>
      <input class="w-input" data-age type="number" min="18" step="1" inputmode="numeric"></label>
    <label class="w-field"><span class="w-label">Пол</span>
      <select class="w-input" data-sex>
        <option value="">Выберите пол</option><option value="female">Женский</option><option value="male">Мужской</option>
      </select></label>
    <label class="w-field"><span class="w-label">Креатинин сыворотки, мкмоль/л</span>
      <input class="w-input" data-creatinine type="text" inputmode="decimal" autocomplete="off"></label>
    </div>
    <div class="w-out" role="status">
      <span class="w-num">—</span><span class="w-hint"></span><strong class="w-egfr-notice" hidden>Сообщить врачу</strong>
    </div>`;
  const age = el.querySelector("[data-age]");
  const sex = el.querySelector("[data-sex]");
  const creatinine = el.querySelector("[data-creatinine]");
  const out = el.querySelector(".w-out");
  const number = out.querySelector(".w-num");
  const hint = out.querySelector(".w-hint");
  const notice = out.querySelector(".w-egfr-notice");
  const format = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

  function update() {
    out.className = "w-out";
    number.textContent = "—";
    notice.hidden = true;
    hint.textContent = "Укажите возраст, пол и креатинин.";
    const ageText = age.value.trim();
    const invalidAge = age.validity.badInput || (ageText !== "" &&
      (!/^\d{1,3}$/.test(ageText) || !validEgfrAge(age.valueAsNumber)));
    age.setAttribute("aria-invalid", String(invalidAge));

    const raw = creatinine.value.trim().replace(",", ".");
    const serum = Number(raw);
    const invalidSerum = raw !== "" && (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(serum) || serum <= 0);
    creatinine.setAttribute("aria-invalid", String(invalidSerum));
    if (invalidAge) {
      hint.textContent = ageText && !/^\d{1,3}$/.test(ageText)
        ? "Введите возраст в полных годах, до трёх цифр."
        : "Укажите возраст в полных годах, от 18 лет.";
      return;
    }
    if (invalidSerum) {
      hint.textContent = "Введите креатинин больше нуля.";
      return;
    }
    if (!age.value || !sex.value || !raw) return;

    const egfr = calculateEgfr(serum, age.valueAsNumber, sex.value);
    if (!Number.isFinite(egfr)) {
      hint.textContent = "Проверьте введённые значения.";
      return;
    }
    // Цвет и предупреждение соответствуют отображаемой цифре.
    const value = Math.floor(egfr * 10) / 10;
    const good = value > goodAbove || (includeGoodAt && value === goodAbove);
    out.classList.add(good ? "q-good" : value >= mediumAt ? "q-ok" : "q-bad");
    number.textContent = format.format(value);
    hint.textContent = "мл/мин/1,73 кв.м";
    const shouldNotifyDoctor = value >= 0 && (value < notifyAt || (includeNotifyAt && value === notifyAt));
    notice.hidden = !shouldNotifyDoctor;
  }

  el.addEventListener("input", update);
  sex.addEventListener("change", update);
  window.addEventListener("pageshow", update);
  update();
}
