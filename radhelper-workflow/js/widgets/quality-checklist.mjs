import { $ } from "../dom.mjs";

export function setupChecklist() {
  const checklist = $("quality-checks");
  const checks = [...checklist.querySelectorAll("input")];
  function show() {
    const count = checks.filter(check => check.checked).length;
    $("quality-status").textContent = "Отмечено " + count + " из " + checks.length;
  }
  checklist.addEventListener("change", show);
  window.addEventListener("pageshow", show);
  show();
}
