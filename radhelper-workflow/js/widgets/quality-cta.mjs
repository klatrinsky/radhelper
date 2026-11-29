import { $, node } from "../dom.mjs";
import { legQuality, pulmonaryQuality } from "../calculators/quality.mjs";

export function setupLegQuality(settings) {
  const { messages } = settings;
  const field = $("quality-hu");
  const fields = $("quality-fields");
  const output = $("quality-verdict");

  function update() {
    const visible = fields.querySelector('input[name="quality-shins"]:checked')?.value;
    const { hu, invalid = false, high, weak, distal, strong } = legQuality(field.value, visible, settings);
    field.setAttribute("aria-invalid", String(invalid));
    output.replaceChildren();
    output.className = invalid ? "bad-tone" : "";
    output.dataset.tone = invalid ? "error" : "idle";
    if (hu === undefined) {
      output.textContent = invalid
        ? (high
          ? messages.high(settings.maxInputHU)
          : messages.invalid)
        : messages.incomplete;
      return;
    }

    const aorta = messages.aorta(hu, weak, strong);
    const title = weak ? messages.weak : distal ? messages.distal : strong ? messages.strong : messages.borderline;
    output.dataset.tone = "result";
    output.className = weak ? "bad-tone" : distal || !strong ? "warn-tone" : "ok-tone";
    output.append(node("strong", title));
    output.append(node("p", distal
      ? messages.distalHint
      : aorta));
    if (weak) {
      const checks = node("ol");
      for (const [text, href] of settings.weakChecks) {
        const item = node("li");
        if (href) {
          const link = node("a", text);
          link.href = href;
          item.append(link);
        } else {
          item.textContent = text;
        }
        checks.append(item);
      }
      output.append(checks);
    }
  }

  fields.addEventListener("input", update);
  window.addEventListener("pageshow", update);
  update();
}

export function setupPulmonaryQuality(settings) {
  const { messages } = settings;
  const trunk = $("quality-hu");
  const aorta = $("quality-aorta");
  const output = $("quality-verdict");

  function update() {
    const { measured, comparison, invalid, weak, strong, aortaBrighter } =
      pulmonaryQuality(trunk.value, aorta.value, settings);
    trunk.setAttribute("aria-invalid", String(measured.invalid));
    aorta.setAttribute("aria-invalid", String(comparison.invalid));
    output.replaceChildren();
    output.className = invalid ? "bad-tone" : "";
    output.dataset.tone = invalid ? "error" : "idle";
    if (invalid || measured.value === null) {
      output.textContent = invalid
        ? messages.invalid(settings.maxInputHU)
        : messages.incomplete;
      return;
    }

    output.dataset.tone = "result";
    output.className = weak ? "bad-tone" : !strong || aortaBrighter ? "warn-tone" : "ok-tone";
    const title = node("strong", weak ? messages.weak : strong ? messages.strong : messages.borderline);
    if (strong && aortaBrighter) title.className = "ok-tone";
    output.append(title);
    if (aortaBrighter) output.append(node("p", messages.aortaBrighter));
    if (weak) output.append(node("p", messages.weakHint));
    output.append(node("p", messages.review));
  }

  $("quality-fields").addEventListener("input", update);
  window.addEventListener("pageshow", update);
  update();
}
