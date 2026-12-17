export function setupQualityReview(section) {
  const checks = [...section.querySelectorAll("[data-quality-check]")];
  const status = section.querySelector("#quality-status");

  function update() {
    let remaining = 0;
    let issues = 0;
    for (const check of checks) {
      const answer = check.querySelector("input:checked")?.value;
      check.querySelector("[data-quality-issue]").hidden = answer !== "no";
      if (!answer) remaining += 1;
      if (answer === "no") issues += 1;
    }

    const progress = "Проверено " + (checks.length - remaining) + " из " + checks.length + ".";
    if (issues > 0) {
      status.textContent = progress + " Требуют внимания: " + issues + ".";
    } else {
      status.textContent = remaining > 0 ? progress : "Все пункты проверены. Замечаний по ответам нет.";
    }
  }

  section.addEventListener("change", update);
  window.addEventListener("pageshow", update);
  update();
}
