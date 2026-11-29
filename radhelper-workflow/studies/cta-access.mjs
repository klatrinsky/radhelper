export function venousAccess({ angiography = true } = {}) {
  return `
    <div class="access-layout">
      <figure class="figure-frame">
        <canvas class="access-canvas" id="access-figure" data-overlay="access" width="1200" height="600" data-illustration="./illustrations/venous-access.webp" role="img"
          aria-label="Расположение вен на руке. Точки у локтевого сгиба и на предплечье отмечены как предпочтительные, кисть — как вариант для согласования.">
          Предпочтительны локтевая вена и крупная вена предплечья. Кисть — согласовать.
        </canvas>
      </figure>
      <div>
        <dl class="access-data">
        ${angiography ? '<div><dt>Катетер</dt><dd class="catheter-gauges"><b class="catheter-green">18 G · зелёный</b><b class="catheter-pink">20 G · розовый</b></dd></div>' : '<div><dt>Катетер</dt><dd>Подберите по назначенной скорости и доступу.</dd></div>'}
        <div><dt>Предпочтительно</dt><dd>Локтевая вена</dd></div>
        <div><dt>Допустимо</dt><dd>Крупная вена предплечья</dd></div>
      </dl>
      <ul class="position-callouts">
        <li>Кисть · согласовать</li><li>Промыть и удалить воздух.</li>
      </ul>
      </div>
    </div>
    <p class="inline-warning">Боль, отёк или остановка по давлению → прекратить введение, сообщить врачу.</p>
  `;
}
