(function () {
  'use strict';
  const standardTemplate = window.RH_TEMPLATE;
  let sample = new URLSearchParams(location.search).get('sample');
  window.RH_TEMPLATE = (text, root) => {
    const template = standardTemplate(text, root);
    if (!text.includes('АВТОЗАКЛЮЧЕНИЕ ШЕИ') || !['native', 'contrast'].includes(sample)) return template;

    const click = name => root.querySelector(`[data-update-target="toggle:${name}"]`).click();
    const update = (selector, value, event) => {
      const field = root.querySelector(selector);
      field.value = value;
      field.dispatchEvent(new Event(event, { bubbles: true }));
    };
    if (sample === 'contrast') {
      click('режим шеи');
      click('образование');
      update('select[aria-label="блок образования"]', 'глотка и гортань', 'change');
      update('select[aria-label="сторона образования"]', 'слева', 'change');
      update('input[aria-label="локализация образования"]', 'в области небной миндалины', 'input');
      update('input[aria-label="размеры образования"]', '24 x 18 x 21', 'input');
      update('input[aria-label="структура образования"]', 'Неровные контуры, неоднородная структура.', 'input');
      click('усиление образования');
      update('input[aria-label="накопление образования"]', 'неоднородное', 'input');
    }
    sample = null;
    root.querySelector('button.reset').click();
    return template;
  };
})();
