// Помощники разметки для локальных данных технологических карт.
export function preparationActions(actions) {
  return `<div class="action-list">
    ${actions.map(([label, detail]) => `<div><strong>${label}</strong><p>${detail}</p></div>`).join("\n    ")}
  </div>`;
}

export function positionFigure({ image, alt, caption, callout, width, height }) {
  const size = width && height ? ` width="${width}" height="${height}"` : "";
  return `<figure class="position-diagram">
    <div class="figure-frame">
      <img src="${image}"${size} alt="${alt}">
    </div>
    <figcaption class="diagram-caption">${caption}</figcaption>
    ${callout ? `<ul class="position-callouts"><li>${callout}</li></ul>` : ""}
  </figure>`;
}

export function trackingFigures(figures) {
  return `<div class="diagram roi-grid">
    ${figures.map(({ image, alt, caption }) => `<figure>
      <img src="${image}" alt="${alt}">
      <figcaption>${caption}</figcaption>
    </figure>`).join("\n    ")}
  </div>`;
}

export function scanCoverage({ image, alt, fallback, start, end, startLabel, endLabel, direction, modes, note }) {
  return `<figure class="scan-visual figure-frame">
    <canvas id="scan-figure" data-overlay="scan" width="600" height="900" data-illustration="${image}"
      role="img" aria-label="${alt}">${fallback}</canvas>
    <figcaption class="scan-labels">
      <p class="start"><small>${startLabel}</small><span>${start}</span></p>
      ${direction ? `<p class="scan-direction">${direction}</p>` : ""}
      <p class="end"><small>${endLabel}</small><span>${end}</span></p>
    </figcaption>
  </figure>
  ${modes?.length ? `<ul class="scan-modes">${modes.map(mode => `<li>${mode}</li>`).join("")}</ul>` : ""}
  ${note ? `<p class="mini-note inline-warning">${note}</p>` : ""}`;
}
