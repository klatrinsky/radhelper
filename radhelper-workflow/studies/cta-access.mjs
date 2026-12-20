export function venousAccess({ compact = false } = {}) {
  return `
    <figure class="figure-frame">
      <canvas class="access-canvas" id="access-figure" data-overlay="access" width="1200" height="600" data-illustration="./illustrations/venous-access.webp" role="img"
        aria-label="Расположение вен на руке. Точки у локтевого сгиба и на предплечье отмечены как предпочтительные, кисть — как вариант для согласования.">
        Предпочтительны локтевая вена и крупная вена предплечья. Кисть — согласовать.
      </canvas>
    </figure>
    <div data-venous-access${compact ? ' data-compact' : ''}></div>
    ${compact ? "" : '<p class="mini-note">Перед введением промойте катетер и удалите воздух из системы. При остановке по давлению сообщите врачу.</p>'}
  `;
}
