(function () {
  'use strict';

  const standardTemplate = window.RH_TEMPLATE;
  const autoMarker = 'АВТОЗАКЛЮЧЕНИЕ ШЕИ';

  window.RH_TEMPLATE = (text, root) => {
    const standard = standardTemplate(text, root);
    return text.includes(autoMarker) ? mount(root) : standard;
  };

  function mount(root) {
    // The standard engine creates and switches the controls. This adapter assembles
    // the clinical text, omitting unfilled fields and hidden branches.
    const anatomy = new Map([
      ['глотка и гортань', ['Глотка и гортань', 'описание глотки и гортани']],
      ['слюнные железы', ['Слюнные железы', 'описание слюнных желёз']],
      ['щитовидная железа', ['Щитовидная железа', 'описание щитовидной железы']],
      ['клетчаточные пространства шеи', ['Клетчаточные пространства шеи', 'описание клетчаточных пространств']],
      ['лимфоузлы', ['Лимфоузлы', 'описание лимфоузлов']],
      ['сосуды', ['Сосуды', 'описание сосудов']],
      ['кости', ['Кости', 'описание костей']],
      ['смежные структуры', ['Смежные структуры', 'описание смежных структур']]
    ]);
    const conclusion = root.querySelector('.tpl-conclusion');
    const auto = [...conclusion.querySelectorAll('.ln')].find(line => line.textContent.includes(autoMarker));
    const draft = conclusion.querySelector('textarea');
    const heading = document.createElement('strong');
    heading.textContent = 'Заключение';
    conclusion.prepend(heading);
    const extra = root.querySelector('.additional-findings-group textarea');
    const copyExtra = root.querySelector('.additional-findings-copy input');

    const group = name => root.querySelector(`[data-update-target="toggle:${name}"]`);
    const selected = name => [...group(name).children].findIndex(view => !view.hidden);
    const option = name => root.querySelector(`select[aria-label="${name}"]`);
    const field = name => root.querySelector(`input[aria-label="${name}"], input[title="${name}"]`) ||
      [...root.querySelectorAll('label.tpl-field-label')].find(label => label.textContent.trim() === name)?.querySelector('input');
    const clean = value => value.trim().replace(/×/g, 'x');
    const value = name => clean(field(name)?.value || option(name)?.value || '');
    const sentence = text => /[.!?]$/.test(text) ? text : text + '.';
    const contrast = () => selected('режим шеи') === 1;
    const visible = name => selected(name) === 1;
    const manual = () => selected('заключение') === 1;

    function describeTechnique() {
      const technique = ['МСКТ мягких тканей шеи выполнена ' +
        (contrast() ? 'с внутривенным введением контрастного вещества.' : 'без введения контрастного вещества.')];
      if (visible('границы и ограничения') && value('ограничения')) {
        technique.push(sentence('Границы или ограничения оценки — ' + value('ограничения')));
      }
      return technique.join(' ');
    }

    function lesion(kind, heading, diagnosis, morphology, enhancementGroup, enhancementField) {
      const location = ['локализация ' + kind, 'сторона ' + kind].map(value).filter(Boolean).join(' ');
      const size = value('размеры ' + kind);
      const extent = visible('распространённость ' + kind) && value('распространение ' + kind);
      const enhancement = contrast() && visible(enhancementGroup) && value(enhancementField);
      return {
        block: value('блок ' + kind), location, heading, diagnosis, morphology: value(morphology),
        size: size && 'размеры ' + size + ' мм', extent, enhancement
      };
    }

    function readFindings() {
      const findings = [];
      if (visible('образование')) findings.push(lesion('образования', 'Образование', 'образования',
        'структура образования', 'усиление образования', 'накопление образования'));
      if (visible('воспалительные изменения')) findings.push(lesion('воспаления', 'Воспалительные изменения',
        'воспалительных изменений', 'характер воспаления', 'усиление при воспалении', 'накопление при воспалении'));
      if (visible('изменённый лимфоузел')) {
        const shortAxis = value('Короткая ось, мм');
        findings.push({
          block: 'лимфоузлы', heading: 'Изменённый лимфоузел', diagnosis: 'изменённого лимфоузла',
          location: ['уровень лимфоузла', 'сторона лимфоузла'].map(value).filter(Boolean).join(' '),
          morphology: value('морфология лимфоузла'), size: shortAxis && 'короткая ось ' + shortAxis + ' мм',
          extent: visible('окружающие ткани') && value('окружающие ткани лимфоузла'),
          enhancement: contrast() && visible('усиление лимфоузла') && value('накопление лимфоузла')
        });
      }
      return findings.filter(finding => finding.location || finding.morphology || finding.size ||
        finding.extent || finding.enhancement);
    }

    function describeFinding(finding) {
      const { heading, location, size, morphology, extent, enhancement, block } = finding;
      return [
        sentence([heading + (location ? ' ' + location : ''), size].filter(Boolean).join(', ')),
        morphology && sentence(morphology),
        extent && sentence((block === 'лимфоузлы' ? 'Отношение к окружающим тканям' : 'Распространённость') + ' — ' + extent),
        enhancement && sentence('Контрастное усиление — ' + enhancement)
      ].filter(Boolean).join(' ');
    }

    function buildReport(findings) {
      const report = [describeTechnique()];
      const free = [];
      const unassigned = findings.some(finding => !finding.block);
      let allNormal = true;
      for (const [key, [title, name]] of anatomy) {
        const state = selected(key);
        const affected = findings.filter(finding => finding.block === key);
        if (state !== 1 || affected.length) allNormal = false;
        if (!unassigned && state === 1 && !affected.length) report.push(group(key).children[1].textContent);
        const text = state === 2 && value(name);
        if (text) {
          const line = title + '. ' + sentence(text);
          free.push(line);
          report.push(line);
        }
        report.push(...affected.map(describeFinding));
      }
      report.push(...findings.filter(finding => !finding.block).map(describeFinding));
      const generated = findings.map(({ diagnosis, location }) => sentence(
        'МСКТ-признаки ' + diagnosis + (location ? ' ' + location : '')
      ));
      if (!generated.length && free.length) generated.push('МСКТ-картина описанных изменений.', ...free);
      if (allNormal && !findings.length) {
        generated.push('МСКТ-картина мягких тканей шеи без видимых патологических изменений в пределах зоны исследования.');
      }
      if (clean(extra.value)) report.push(clean(extra.value));
      return { protocol: report.join('\n\n'), conclusion: generated.join('\n') };
    }

    const fillNormal = document.createElement('button');
    fillNormal.type = 'button';
    fillNormal.className = 'reset';
    fillNormal.textContent = 'Заполнить норму';
    const normalLine = document.createElement('div');
    normalLine.className = 'tpl-extra';
    normalLine.append(fillNormal);
    group('глотка и гортань').closest('.ln').before(normalLine);

    let currentMode = contrast();
    let editing = false;
    let updating = false;
    const drafts = new Map();
    function refresh() {
      if (updating) return;
      updating = true;
      const findings = readFindings();
      const affected = new Set(findings.map(finding => finding.block));
      // A negative sentence for a block would contradict an active finding in it.
      for (const key of anatomy.keys()) {
        if (selected(key) === 1 && affected.has(key)) {
          group(key).click();
          group(key).click();
        }
      }
      fillNormal.disabled = affected.has('');
      const nextMode = contrast();
      const nextEditing = manual();
      const report = buildReport(findings);
      if (editing && currentMode !== nextMode) drafts.set(currentMode, draft.value);
      if (nextEditing && (!editing || nextMode !== currentMode)) {
        draft.value = drafts.get(nextMode) ?? report.conclusion;
      }
      if (editing && !nextEditing) drafts.delete(currentMode);
      currentMode = nextMode;
      editing = nextEditing;
      auto.textContent = report.conclusion;
      updating = false;
    }

    fillNormal.addEventListener('click', () => {
      const affected = new Set(readFindings().map(finding => finding.block));
      for (const key of anatomy.keys()) {
        if (selected(key) === 0 && !affected.has(key)) group(key).click();
      }
      refresh();
    });
    root.addEventListener('input', refresh);
    root.addEventListener('change', refresh);
    root.addEventListener('click', refresh);
    root.addEventListener('keydown', refresh);

    refresh();

    return {
      missing: () => [],
      text(section) {
        const report = buildReport(readFindings());
        if (section !== 'conclusion') return report.protocol;
        return [manual() ? clean(draft.value) : report.conclusion, copyExtra.checked && clean(extra.value)]
          .filter(Boolean).join('\n\n');
      }
    };
  }
})();
