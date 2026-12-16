(function () {
  'use strict';

  const { CALC, fmt, parsePositiveLength } = window.RH_CALCULATORS;
  const phases = [
    ['native', 'Нативная', 'нативной'],
    ['arterial', 'Артериальная', 'артериальной'],
    ['venous', 'Венозная', 'венозной'],
    ['delayed', 'Отсроченная', 'отсроченной']
  ];
  const contrastPhases = phases.slice(1);
  const localizations = [
    ['retroperitoneal', 'Забрюшинная', 'в забрюшинном пространстве'],
    ['intraperitoneal', 'Внутрибрюшная', 'в брюшной полости'],
    ['iliopsoas', 'Подвздошно-поясничная мышца', 'в подвздошно-поясничной мышце'],
    ['abdominal-wall', 'Передняя брюшная стенка', 'в передней брюшной стенке'],
    ['groin', 'Паховая область', 'в паховой области'],
    ['limb', 'Мягкие ткани конечностей', 'в мягких тканях конечности'],
    ['other', 'Другая локализация', '']
  ];
  const axes = [['ap', 'Переднезадний'], ['transverse', 'Поперечный'], ['cc', 'Краниокаудальный']];
  const changeOptions = [
    ['larger', 'Увеличивается', 'очаг экстравазации увеличивается'],
    ['same', 'Без изменения', 'размеры очага экстравазации без изменений'],
    ['smaller', 'Уменьшается', 'очаг экстравазации уменьшается'],
    ['invisible', 'Не прослеживается', 'очаг экстравазации не прослеживается']
  ];
  const findingOptions = [['yes', 'Выявлена'], ['no', 'Не выявлена']];
  const clean = value => value.trim().replace(/×/g, 'x');
  const sentence = text => /[.!?]$/.test(text) ? text : text + '.';
  const lines = parts => parts.filter(Boolean).join('\n');
  const field = (root, name) => root.querySelector('[name="' + name + '"]');
  const value = (root, name) => clean(field(root, name).value);
  const labeled = (label, text) => text && sentence(label + ' — ' + text);
  const option = ([key, label]) => '<option value="' + key + '">' + label + '</option>';
  const select = (name, label, options, empty) => '<label>' + label +
    ' <select class="fld" name="' + name + '">' + option(['', empty]) + options.map(option).join('') + '</select></label>';
  const input = (name, label, attributes = '') => '<label>' + label +
    ' <input class="fld" type="text" name="' + name + '" ' + attributes + '></label>';

  function addHematoma(container, addButton, refresh) {
    const row = document.createElement('fieldset');
    row.className = 'bleeding-hematoma';
    row.innerHTML = `
      <legend>Гематома</legend>
      <div class="bleeding-row">${select('location', 'Локализация', localizations, 'Выберите')}
        ${input('detail', 'Уточнение локализации', 'placeholder="Сторона, уровень или область"')}
      </div>
      <div class="bleeding-row">
        ${axes.map(([key, label]) => input(key, label + ' размер, мм', 'inputmode="decimal" size="5"')).join('')}
        <output></output>
      </div>
      <div class="bleeding-row">
        ${input('density', 'Плотность, HU', 'placeholder="Например, 45–60"')}
        ${input('compression', 'Компрессия', 'placeholder="Какие структуры сдавлены"')}
      </div>
      <button class="reset" type="button">Удалить гематому</button>`;
    row.querySelector('button').addEventListener('click', () => {
      const next = row.nextElementSibling;
      row.remove();
      refresh();
      (next?.querySelector('select') || addButton).focus();
    });
    container.append(row);
    field(row, 'location').focus();
    refresh();
  }

  function evaluateHematoma(row, requireField) {
    const location = localizations.find(([key]) => key === value(row, 'location'));
    const detail = value(row, 'detail');
    requireField(field(row, 'location'), !location, 'Выберите локализацию гематомы.');
    requireField(field(row, 'detail'), location?.[0] === 'other' && !detail, 'Уточните локализацию гематомы.');
    const dimensions = axes.map(([key, label]) => {
      const input = field(row, key);
      const raw = clean(input.value);
      const length = parsePositiveLength(raw);
      requireField(input, raw && length === undefined, 'Введите положительный размер гематомы в миллиметрах.');
      return { label: label.toLowerCase(), length, text: raw.replace(/^\+/, '').replace('.', ',') };
    });
    const measured = dimensions.filter(axis => axis.length !== undefined);
    const complete = measured.length === axes.length;
    const volume = complete && CALC['ОБЪЁМ'].f(...measured.map(axis => axis.length));
    requireField(field(row, 'cc'), complete && !Number.isFinite(volume), 'Проверьте размеры гематомы для расчёта объёма.');
    const estimate = complete && Number.isFinite(volume)
      ? 'ориентировочный объём ' + (fmt(volume, 1) === '0,0' ? 'менее 0,1' : fmt(volume, 1)) + ' мл'
      : '';
    const output = row.querySelector('output');
    if (output.textContent !== estimate) output.textContent = estimate;
    if (!location || (location[0] === 'other' && !detail)) return {};
    const heading = location[0] === 'other'
      ? 'Гематома: ' + detail
      : 'Гематома ' + location[2] + (detail ? ' (' + detail + ')' : '');
    const size = complete ? 'размеры ' + measured.map(axis => axis.text).join(' x ') + ' мм'
      : measured.map(axis => axis.label + ' размер ' + axis.text + ' мм').join(', ');
    const compression = labeled('Компрессия прилежащих структур', value(row, 'compression'));
    const density = value(row, 'density');
    return {
      description: [sentence([heading, size, density && 'плотность ' + density + ' HU', estimate]
        .filter(Boolean).join(', ')), compression].filter(Boolean).join(' '),
      conclusion: [sentence(heading), compression].filter(Boolean).join(' ')
    };
  }

  window.createBleedingTemplate = function (root) {
    root.classList.add('bleeding-template');
    root.innerHTML = `
      <div class="bleeding-row">
        ${select('context', 'Клинический контекст', [
          ['postop', 'Подозрение на послеоперационное кровотечение'],
          ['access', 'Подозрение на постпункционное кровотечение'],
          ['spontaneous', 'Подозрение на спонтанное кровотечение'],
          ['trauma', 'Подозрение на травматическое кровотечение']
        ], 'Не указан')}
        ${input('intervention', 'Вмешательство или уточнение', 'placeholder="Вид, дата, доступ"')}
      </div>
      <fieldset class="bleeding-phases">
        <legend>Выполненные фазы</legend>
        <div class="bleeding-row">
          ${phases.map(([key, label]) => '<label><input type="checkbox" name="' + key + '"> ' + label + '</label>').join('')}
        </div>
      </fieldset>
      <div data-hematomas></div>
      <button type="button" class="reset bleeding-add">+ Гематома</button>
      <div class="bleeding-row">
        ${select('assessment', 'Активная экстравазация', [
          ['positive', 'Выявлена'], ['negative', 'Не выявлена'], ['limited', 'Оценка ограничена']
        ], 'Выберите результат')}
      </div>
      <div data-extravasation hidden>
        <div class="bleeding-row">
          ${input('focus', 'Локализация экстравазации')}
          ${select('first-phase', 'Фаза первого выявления', contrastPhases, 'Выберите фазу')}
          ${input('first-size', 'Размеры очага в первой фазе, мм')}
        </div>
        ${contrastPhases.slice(1).map(([key, label]) => `
          <div class="bleeding-row" data-later="${key}" hidden>
            ${select(key + '-change', label + ' фаза', changeOptions, 'Динамика не указана')}
            ${input(key + '-size', 'Размеры очага (' + label.toLowerCase() + ' фаза), мм')}
          </div>`).join('')}
        <div class="bleeding-row">${input('source', 'Предполагаемый сосуд-источник')}</div>
      </div>
      <div class="bleeding-row" data-limit hidden>
        ${input('limit', 'Технические ограничения', 'placeholder="Например, артефакты от металла"')}
      </div>
      <details class="tpl-extra">
        <summary>Псевдоаневризма</summary>
        <div class="bleeding-row">${select('pseudo', 'Псевдоаневризма', findingOptions, 'Не оценена')}</div>
        <div data-pseudo hidden>
          <div class="bleeding-row">
            ${input('pseudo-size', 'Размеры псевдоаневризмы, мм')}
            ${input('neck', 'Ширина шейки, мм')}
            ${input('feeding', 'Питающий сосуд')}
            ${select('thrombus', 'Тромбирование', [
              ['нет', 'Без признаков тромбирования'], ['частичное', 'Частичное'], ['полное', 'Полное']
            ], 'Не указано')}
          </div>
        </div>
      </details>
      <details class="tpl-extra">
        <summary>Артериовенозная фистула</summary>
        <div class="bleeding-row">${select('avf', 'Артериовенозная фистула', findingOptions, 'Не оценена')}</div>
        <div class="bleeding-row" data-avf hidden>${input('avf-detail', 'Локализация и сообщающиеся сосуды')}</div>
      </details>
      <details class="tpl-extra">
        <summary>Стенты, шунты и анастомозы</summary>
        <div class="bleeding-row">
          ${input('stent', 'Стенты', 'placeholder="Положение, проходимость, изменения"')}
          ${input('graft', 'Шунты', 'placeholder="Ход, проходимость, изменения"')}
          ${input('anastomosis', 'Сосудистые анастомозы', 'placeholder="Локализация и состояние"')}
        </div>
      </details>
      <details class="tpl-extra">
        <summary>Сравнение с предыдущим исследованием</summary>
        <label class="additional-findings">Дата и динамика <textarea name="comparison" class="fld" rows="2"></textarea></label>
      </details>
      <details class="tpl-extra">
        <summary>Описание</summary>
        <div data-description></div>
      </details>
      <section class="tpl-conclusion" aria-label="Заключение">
        <strong>Заключение</strong>
        <div data-conclusion aria-live="polite"></div>
        <div class="conclusion-actions" role="group" aria-label="Копирование">
          <button type="button" class="copy">Скопировать протокол</button>
          <button type="button" class="copy-conclusion">Скопировать заключение</button>
        </div>
      </section>`;

    const get = name => field(root, name);
    const read = name => value(root, name);
    const hematomas = root.querySelector('[data-hematomas]');
    const addButton = root.querySelector('.bleeding-add');
    const assessment = get('assessment');
    const firstPhase = get('first-phase');
    const description = root.querySelector('[data-description]');
    const conclusion = root.querySelector('[data-conclusion]');
    let report;
    let issues;

    function requireField(el, invalid, message) {
      if (invalid) issues.push({ el, required: true, message });
      else el.classList.remove('miss');
    }

    function refresh() {
      issues = [];
      const performed = phases.filter(([key]) => get(key).checked);
      const enhanced = performed.filter(([key]) => key !== 'native');
      requireField(get('native'), !performed.length, 'Отметьте выполненные фазы КТ.');
      for (const option of [...assessment.options].slice(1, 3)) option.disabled = !enhanced.length;
      if (assessment.selectedOptions[0].disabled) assessment.value = '';
      for (const option of [...firstPhase.options].slice(1)) {
        option.disabled = !enhanced.some(([key]) => key === option.value);
      }
      if (firstPhase.selectedOptions[0].disabled) firstPhase.value = '';

      const status = assessment.value;
      const positive = status === 'positive';
      root.querySelector('[data-extravasation]').hidden = !positive;
      root.querySelector('[data-limit]').hidden = status !== 'limited';
      root.querySelector('[data-pseudo]').hidden = read('pseudo') !== 'yes';
      root.querySelector('[data-avf]').hidden = read('avf') !== 'yes';
      requireField(assessment, !status, 'Выберите результат оценки активной экстравазации.');
      requireField(get('focus'), positive && !read('focus'), 'Укажите локализацию экстравазации.');
      requireField(firstPhase, positive && !firstPhase.value, 'Укажите фазу первого выявления экстравазации.');
      const limit = read('limit');
      requireField(get('limit'), status === 'limited' && enhanced.length && !limit, 'Укажите техническое ограничение оценки.');

      const firstIndex = contrastPhases.findIndex(([key]) => key === firstPhase.value);
      const changes = contrastPhases.slice(1).map(([key, , phase], index) => {
        const row = root.querySelector('[data-later="' + key + '"]');
        row.hidden = !(positive && firstIndex >= 0 && index + 1 > firstIndex && get(key).checked);
        const change = read(key + '-change');
        const size = get(key + '-size');
        size.closest('label').hidden = change === 'invisible';
        if (row.hidden) return '';
        const measured = change !== 'invisible' && clean(size.value);
        const finding = changeOptions.find(([value]) => value === change)?.[2];
        return (finding || measured) && sentence('В ' + phase + ' фазе ' +
          [finding, measured && 'размеры очага ' + measured + ' мм'].filter(Boolean).join(', '));
      });
      const firstSize = read('first-size');
      const focus = positive && read('focus');
      const phase = contrastPhases[firstIndex]?.[2];
      const extravasation = focus && sentence('Экстравазация контрастного вещества: ' + focus +
        (phase ? ', впервые определяется в ' + phase + ' фазе' : '') +
        (firstSize ? ', размеры очага ' + firstSize + ' мм' : ''));
      const source = positive && labeled('Предполагаемый сосуд-источник', read('source'));
      const limitations = [!enhanced.length && 'выполнена только нативная фаза', limit].filter(Boolean).join(', ');
      const assessmentText = {
        positive: 'Признаки продолжающегося кровотечения выявлены.',
        negative: 'Признаки активной экстравазации на момент исследования в выполненных контрастных фазах не выявлены.',
        limited: labeled('Оценка активного кровотечения ограничена техническими особенностями исследования',
          performed.length ? limitations : limit) || 'Оценка активного кровотечения ограничена техническими особенностями исследования.'
      }[status];

      const pseudoSize = read('pseudo-size');
      const neck = read('neck');
      const thrombus = read('thrombus');
      const pseudo = {
        no: 'Псевдоаневризма в исследуемой зоне не выявлена.',
        yes: sentence(['Псевдоаневризма',
          pseudoSize && 'размеры ' + pseudoSize + ' мм',
          neck && 'ширина шейки ' + neck + ' мм',
          read('feeding') && 'питающий сосуд — ' + read('feeding'),
          thrombus === 'нет' ? 'без признаков тромбирования' : thrombus && thrombus + ' тромбирование'
        ].filter(Boolean).join(', '))
      }[read('pseudo')];
      const avf = {
        no: 'Артериовенозная фистула в исследуемой зоне не выявлена.',
        yes: labeled('Артериовенозная фистула', read('avf-detail')) || 'Выявлена артериовенозная фистула.'
      }[read('avf')];
      const devices = [
        labeled('Стенты', read('stent')), labeled('Шунты', read('graft')),
        labeled('Сосудистые анастомозы', read('anastomosis'))
      ];
      const comparison = labeled('Сравнение с предыдущим исследованием', read('comparison'));
      const findings = [...hematomas.children].map(row => evaluateHematoma(row, requireField));
      const context = get('context');
      report = {
        protocol: lines([
          read('context') && sentence(context.selectedOptions[0].textContent),
          labeled('Клинические сведения', read('intervention')),
          performed.length && labeled('Выполненные фазы КТ', performed.map(([, phase]) => phase.toLowerCase()).join(', ')),
          ...findings.map(finding => finding.description),
          positive ? extravasation : assessmentText, ...changes, source, pseudo, avf, ...devices, comparison
        ]),
        conclusion: lines([
          assessmentText, positive && focus && sentence('Локализация экстравазации: ' + focus),
          source, ...findings.map(finding => finding.conclusion),
          read('pseudo') === 'yes' && pseudo, read('avf') === 'yes' && avf, ...devices, comparison
        ])
      };
      description.textContent = report.protocol || 'Описание появится после ввода данных.';
      const result = report.conclusion || 'Выберите результат оценки активной экстравазации.';
      if (conclusion.textContent !== result) conclusion.textContent = result;
    }

    root.addEventListener('input', refresh);
    addButton.addEventListener('click', () => addHematoma(hematomas, addButton, refresh));
    refresh();
    return {
      text: section => report[section],
      missing: () => issues,
      hasChanges: () => Boolean(hematomas.children.length) ||
        [...root.querySelectorAll('input, select, textarea')].some(control =>
          control.type === 'checkbox' ? control.checked : Boolean(control.value))
    };
  };
})();
