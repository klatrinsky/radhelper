/* Контекстные подсказки КТ брюшной полости. Не входят в копируемый протокол. */
(function () {
  "use strict";
  const GUIDES = {
    liver: {
      title: "Размеры печени",
      html: '<p>На корональной МПР измерьте краниокаудальный размер правой доли по правой среднеключичной линии от купола до нижнего края. Более 16 см в этой точке — ориентир для оценки гепатомегалии. Учитывайте телосложение и форму печени.</p>',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8786943/', label: 'КТ и МРТ: линейные размеры печени'
    },
    gallbladder: {
      title: "Стенка желчного пузыря",
      html: '<p>Ориентир для хорошо растянутого пузыря: <b>до 3 мм</b>. При недостаточном наполнении возможно ложное утолщение стенки.</p><p>Оценивайте сочетание с перихолецистической инфильтрацией, жидкостью и конкрементами; утолщение стенки само по себе неспецифично.</p>',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7596646/', label: 'Обзор утолщения стенки'
    },
    bile: {
      title: "Калибр желчных протоков",
      html: '<p>На КТ общий желчный проток ориентировочно <b>до 7–8 мм</b> у взрослых с сохранённым желчным пузырём; возраст может увеличивать диаметр. После холецистэктомии расширение <b>до 10 мм</b> нередко физиологично.</p><p>Это ориентиры, а не абсолютная граница. Оценивайте внутрипечёночные протоки, динамику, билирубин и причину обструкции. Измеряйте диаметр перпендикулярно ходу протока.</p>',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11166583/', label: 'КТ после холецистэктомии'
    },
    pancreas: {
      title: "Главный панкреатический проток",
      html: '<p>Классический ориентир: <b>головка / тело / хвост ≈ 3 / 2 / 1 мм</b>. С возрастом проток может быть шире, без обструкции.</p><p>Особенно важны резкий обрыв протока, нарастающее расширение, атрофия паренхимы дистальнее предполагаемого препятствия и сочетанное расширение холедоха.</p>',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10237600/', label: 'Панкреатический проток и возраст'
    },
    spleen: {
      title: "Размеры селезёнки",
      html: '<p>Измерьте максимальную краниокаудальную длину на корональной МПР, поперечную ширину и переднезаднюю толщину на аксиальных срезах. Введите размеры в сантиметрах. Их произведение — селезёночный индекс. Значение более 440 куб.см — ориентир для оценки спленомегалии.</p>',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4371192/', label: 'Обзор визуализации селезёнки'
    },
    kidneys: {
      title: "Размеры почек",
      html: '<p>Средняя длина почки взрослого приблизительно <b>10–12 см</b>. Паренхима обычно около <b>15–20 мм</b>, корковый слой <b>7–10 мм</b>; значения зависят от методики.</p><p>Учитывайте возраст, рост, асимметрию, гидронефроз и толщину паренхимы, а не только длину.</p>',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2813848/', label: 'MDCT: размер почек'
    },
    adrenal: {
      title: "Инциденталома надпочечника",
      html: '<p><b>Однородное образование с плотностью ≤10 HU на нативной КТ</b> имеет признаки доброкачественного липид-богатого образования; дополнительные изображения обычно не нужны.</p><p>Плотность после контрастирования нельзя подставлять вместо нативной. При неоднородности, HU &gt;10 и подозрительных признаках необходима отдельная оценка по рекомендациям.</p>',
      url: 'https://academic.oup.com/ejendo/article/189/1/G1/7198474', label: 'ESE/ENSAT 2023'
    }
  };
  const LONG = [
    ['Желчный пузырь обычных размеров.', 'gallbladder'],
    ['Внутрипечёночные и внепечёночные желчные протоки обычного калибра.', 'bile'],
    ['Главный панкреатический проток обычного калибра.', 'pancreas'],
    ['Почки обычного положения и формы.', 'kidneys'],
    ['Надпочечники обычной формы, без особенностей.', 'adrenal']
  ];
  const SHORT = [
    ['Желчевыводящие и мочевыводящие пути обычного калибра.', 'bile'],
    ['Паренхиматозные органы брюшной полости без грубых структурных изменений.', 'kidneys']
  ];
  function insertAtText(line, needle, button) {
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (parent.closest('.tg, .fld, .measure-help')) continue;
      const pos = node.textContent.indexOf(needle);
      if (pos < 0) continue;
      if (parent.classList.contains('calc')) {
        parent.after(button);
        return true;
      }
      const after = node.splitText(pos + needle.length);
      after.parentNode.insertBefore(button, after);
      return true;
    }
    return false;
  }
  function addGuide(line, needle, key, serial) {
    const guide = GUIDES[key];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'measure-help-toggle abdominal-help-toggle';
    button.textContent = '? Нормы';
    button.setAttribute('aria-label', 'Справка: ' + guide.title);
    button.setAttribute('aria-expanded', 'false');
    const panel = document.createElement('div');
    panel.id = 'abdomen-guide-' + serial;
    panel.className = 'measure-help abdominal-help';
    panel.hidden = true;
    panel.innerHTML = '<div class="measure-help-copy"><strong>' + guide.title + '</strong>' + guide.html +
      '<p><a href="' + guide.url + '" target="_blank" rel="noopener noreferrer">Источник: ' + guide.label + '</a></p></div>';
    button.setAttribute('aria-controls', panel.id);
    if (typeof needle === 'string') {
      if (!insertAtText(line, needle, button)) return false;
    } else needle.append(button);
    line.after(panel);
    button.addEventListener('click', () => {
      const opening = panel.hidden;
      panel.hidden = !opening;
      button.setAttribute('aria-expanded', String(opening));
    });
    return true;
  }
  // Use decimal arithmetic so a product of exactly 440 cannot cross the threshold.
  function decimal(value) {
    const text = value.trim().replace(',', '.');
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    const [whole, fraction = ''] = text.split('.');
    const digits = BigInt(whole + fraction);
    return digits > 0n ? { digits, places: fraction.length, text: text.replace('.', ',') } : null;
  }

  const ORGANS = {
    liver: {
      prefix: 'Краниокаудальный размер печени ',
      dimensions: ['Краниокаудальный размер печени'],
      limit: 16n, action: 'Добавить гепатомегалию', finding: 'Гепатомегалия.', enlarged: 'Печень увеличена.'
    },
    spleen: {
      prefix: 'Размеры селезёнки ',
      dimensions: ['Длина селезёнки', 'Ширина селезёнки', 'Толщина селезёнки'],
      limit: 440n, action: 'Добавить спленомегалию', finding: 'Спленомегалия.', enlarged: 'Селезёнка увеличена.'
    }
  };

  function organSize(organ, normal, target, makeField, onChange) {
    const config = ORGANS[organ];
    const isSpleen = organ === 'spleen';
    const wrap = document.createElement('span');
    wrap.dataset.organSize = organ;
    const status = document.createElement('span');
    const index = document.createElement('span');
    if (isSpleen) index.setAttribute('aria-live', 'polite');
    wrap.append(status, config.prefix);
    const fields = config.dimensions.map((label, i) => {
      if (i) wrap.append(' / ');
      const field = makeField('__::' + label + ', см', wrap, []);
      field.inputMode = 'decimal';
      return field;
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'measure-help-toggle';
    add.textContent = config.action;
    wrap.append(' см.', index, add);
    target.append(wrap);

    let confirmed = false;
    let description = '';
    function update() {
      const values = fields.map(field => decimal(field.value));
      const complete = values.every(Boolean);
      const digits = complete ? values.reduce((product, value) => product * value.digits, 1n) : 0n;
      const places = values.reduce((count, value) => count + (value?.places ?? 0), 0);
      const above = digits > config.limit * 10n ** BigInt(places);
      if (!above) confirmed = false;
      status.textContent = confirmed ? config.enlarged + ' ' : '';
      add.hidden = !above || confirmed;
      let indexText = '';
      if (isSpleen && complete) {
        const digitsText = String(digits).padStart(places + 1, '0');
        const fraction = places ? digitsText.slice(-places).replace(/0+$/, '') : '';
        const integer = digitsText.slice(0, digitsText.length - places);
        indexText = 'Селезёночный индекс ' + integer + (fraction ? ',' + fraction : '') + ' куб.см.';
      }
      index.textContent = indexText ? ' ' + indexText : '';
      const measured = complete
        ? config.prefix + values.map(value => value.text).join(' x ') + ' см.'
        : values.flatMap((value, i) => value ? [config.dimensions[i] + ' ' + value.text + ' см.'] : []).join(' ');
      description = [confirmed ? config.enlarged : '', measured || normal].filter(Boolean).join(' ');
      onChange();
    }
    fields.forEach(field => field.addEventListener('input', update));
    add.addEventListener('click', () => {
      confirmed = true;
      update();
      fields[0].focus({ preventScroll: true });
    });
    update();
    return { description: () => description, finding: () => confirmed ? config.finding : '' };
  }

  window.RH_ABDOMEN_GUIDES = {
    organSize,
    add(text, el) {
      if (el.querySelector('.abdominal-help-toggle')) return;
      const lines = [...el.querySelectorAll('.ln')];
      let serial = 0;
      for (const anchor of el.querySelectorAll('[data-organ-size]')) {
        addGuide(anchor.closest('.ln'), anchor, anchor.dataset.organSize, ++serial);
      }
      if (!text.includes('Свободные пространства брюшной полости без особенностей.')) return;
      for (const [needle, key] of [...LONG, ...SHORT]) {
        const line = lines.find(x => x.textContent.includes(needle));
        if (line) addGuide(line, needle, key, ++serial);
      }
    }
  };
})();
