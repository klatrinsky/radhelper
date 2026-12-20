import { phaseTitles } from "./validate-study.mjs";

const escape = text => String(text).replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

function section(id, classes, level, title, body) {
  const headingClass = level === "h2" ? "phase-title" : "step-title";
  return `<section id="${escape(id)}" class="${escape(classes)}" aria-labelledby="${escape(id)}-title">
    <${level} id="${escape(id)}-title" class="${headingClass}">${escape(title)}</${level}>
    ${body}</section>`;
}

function disclosure(id, title, body) {
  return `<details id="${id}" class="sources"><summary>${escape(title)}</summary>${body}</details>`;
}

function stepMarkup(step, content) {
  const classes = ["step", step.size, step.className].filter(Boolean).join(" ");
  const tips = step.tips?.length
    ? `<details><summary aria-label="Подсказки · ${escape(step.title)}">Подсказки</summary>${step.tips.map(tip => `<p>${escape(tip)}</p>`).join("")}</details>`
    : "";
  return section(step.id, classes, "h3", step.title, (content[step.content] || "") + tips);
}

export function studyMarkup(study, anchorPath) {
  const phases = study.phases.filter(phase => phase.steps.length);
  const navigation = phases.map(({ id }) =>
    `<li><a href="${escape(anchorPath)}#${id}">${escape(phaseTitles[id])}</a></li>`).join("");
  const steps = phases.map(({ id, steps }) => {
    const deck = `<div class="phase-deck">${steps.map(step => stepMarkup(step, study.content)).join("")}</div>`;
    if (id !== "during" || !study.sequence) return section(id, "phase", "h2", phaseTitles[id], deck);
    if (study.sequence.html) {
      const sequence = section("sequence", "scan-sequence", "h3", "Последовательность сканирования", study.sequence.html);
      return section(id, "phase", "h2", phaseTitles[id], deck + sequence);
    }
    return section(id, "phase", "h2", phaseTitles[id], deck) +
      section("sequence", "phase sequence-placeholder", "h2", "Последовательность сканирования", "");
  }).join("");
  const references = (study.references || []).map(([title, description, url]) => url
    ? `<li><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(title)}</a></li>`
    : `<li><strong>${escape(title)}</strong><p>${escape(description ?? "")}</p></li>`).join("");
  const review = study.review ? disclosure("protocol-review", study.review.title, study.review.html || "") : "";
  const sources = study.sources ? disclosure("sources", study.sources.title, study.sources.html || "")
    : references ? disclosure("sources", "Источники и локальные материалы", `<ul id="references">${references}</ul>`) : "";
  return {
    navigation, steps, sources: review + sources,
    subtitle: study.subtitle ? `<p class="mini-note">${escape(study.subtitle)}</p>` : ""
  };
}
