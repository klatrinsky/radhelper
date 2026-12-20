export function scanSequence(stages) {
  const cards = stages.map(({ id, title, trigger }) => `
    <li class="scan-stage">
      ${trigger ? `<span class="scan-stage-trigger">${trigger}</span>` : ""}
      <button type="button" class="scan-stage-card" id="sequence-card-${id}"
        aria-controls="sequence-tip-${id}" aria-expanded="false" disabled>${title}</button>
    </li>`).join("");
  const tips = stages.map(({ id, title, tip }) => `
    <section class="scan-stage-tip" id="sequence-tip-${id}" aria-labelledby="sequence-tip-title-${id}">
      <h4 id="sequence-tip-title-${id}">${title}</h4>
      ${tip}
    </section>`).join("");
  return `<p class="mini-note">Вариант с нативной серией</p>
    <ol class="scan-stages" role="list">${cards}</ol>
    <div class="scan-stage-tips">${tips}</div>`;
}

export function setupScanSequence(root) {
  const cards = [...root.querySelectorAll(".scan-stage-card")];
  const tips = cards.map(card => document.getElementById(card.getAttribute("aria-controls")));
  function select(index) {
    cards.forEach((card, position) => {
      const expanded = position === index;
      card.setAttribute("aria-expanded", String(expanded));
      tips[position].hidden = !expanded;
    });
  }
  select(-1);
  cards.forEach((card, index) => {
    card.disabled = false;
    card.addEventListener("click", () => select(card.getAttribute("aria-expanded") === "true" ? -1 : index));
  });
}
