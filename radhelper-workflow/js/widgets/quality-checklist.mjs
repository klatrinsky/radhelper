import { $ } from "../dom.mjs";
import { readHu } from "../calculators/quality.mjs";

export function setupChecklist(section, settings) {
  const checklist = $("quality-checks");
  const checks = [...checklist.querySelectorAll("input")];
  function show() {
    const count = checks.filter(check => check.checked).length;
    $("quality-status").textContent = "Отмечено " + count + " из " + checks.length;
  }
  checklist.addEventListener("change", show);
  window.addEventListener("pageshow", show);
  show();
  if (!settings) return;

  const { labels, acceptableHU, goodHU, maxInputHU } = settings;
  checklist.insertAdjacentHTML("beforebegin", `
    <p class="mini-note">Измерьте HU в просвете на диагностической серии, обходя стенку, кальцинаты, тромб и артефакты.</p>
    <div class="fields" id="quality-fields">
      ${labels.map((label, index) => `<div>
        <label for="quality-hu-${index}">${label}, HU</label>
        <input id="quality-hu-${index}" type="text" inputmode="decimal" autocomplete="off">
        <p class="feedback muted" id="quality-verdict-${index}" role="status"></p>
      </div>`).join("")}
    </div>
  `);
  labels.forEach((_, index) => {
    const field = section.querySelector("#quality-hu-" + index);
    const output = section.querySelector("#quality-verdict-" + index);
    field.setAttribute("aria-describedby", output.id);
    function update() {
      const { value, invalid } = readHu(field.value, maxInputHU);
      field.setAttribute("aria-invalid", String(invalid));
      output.className = "feedback muted";
      if (value === null || invalid) {
        output.textContent = invalid ? "Проверьте HU (до " + maxInputHU + ")." : "Введите HU.";
        output.classList.toggle("error", invalid);
        return;
      }
      const [tone, message] = value >= goodHU ? ["ok-tone", "Хорошее усиление"]
        : value >= acceptableHU ? ["warn-tone", "Пограничное усиление"] : ["bad-tone", "Слабое усиление"];
      output.classList.add(tone);
      output.textContent = message;
    }
    field.addEventListener("input", update);
    window.addEventListener("pageshow", update);
    update();
  });
}
