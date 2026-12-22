(function () {
  if (location.protocol === "file:") return;

  const { addKellgrenGuide, addPostopGuide, addTemporalGuide, addGcaGuide, addEvansGuide, addFootArchFigure } = window.RH_TEMPLATE_GUIDES;
  const lower = s => s.toLowerCase().replace(/ё/g, "е");

  /* ---------- Умные шаблоны: переключатели, поля, калькуляторы ----------
     В тексте шаблона:
       {нет|умеренный|выраженный}  — переключатель, первый вариант по умолчанию
       {#сердце: а|б}              — именованный: все {#сердце: ...} переключаются вместе
       {|фраза}                    — пустой вариант; строка из одних пустых при копировании убирается
       [__]                        — пустое поле
       [правой]                    — поле с текстом по умолчанию
       [Dмин]                      — поле для калькулятора (имя из списка CALC в assets/js/calculators.js)
       [Dмин::подпись]              — поле с постоянной HTML-подписью, скрытой визуально
       {{NASCET}}                  — посчитанное значение; можно и внутри переключателя:
                                     {норма|расширена, КТИ {{КТИ}}%}
       {{ПЕРЕЧЕНЬ: L4–L5, L5–S1 | 2 | Протрузия диска *. | Протрузии дисков *.}}
                                   — склейка: имена переключателей {#L4–L5: ...}, у которых выбран вариант №2,
                                     через запятую вместо *; одно — первая фраза, несколько — вторая; ни одного — строки нет
                                     (5-я фраза — ни одного, 6-я — все; «имя=подпись» — в текст идёт подпись)
       {{ВСЕ: а, б | 1 | фраза}}   — фраза, только если у всех переключателей выбран вариант №1
       {#позвонок: L1|L2|L3|L4|L5} — 5+ коротких вариантов без полей — выпадающий список; «+L3» — по умолчанию
       {*имя: +L4–L5|L5–S1}        — выбор нескольких, в текст через запятую
       [#имя] / [#имя = текст]     — связанное поле: все [#имя] заполняются вместе
       ((текст [поле]))            — видно на экране, в копию не идёт
  */

  const { CALC, DXA, PH, num, fmt, nativeBosniakDensityError } = window.RH_CALCULATORS;
  function msktOpening(text) {
    const substitutions = [
      [/^(?:МСКТ|КТ)[- ](признаки|картина)(?=\s|[.:,]|$)/i, match => match[0].replace(/^(?:МСКТ|КТ)[- ]/i, "МСКТ ")],
      [/^(?:МСКТ|КТ)[- ]признаков ([^.\n]+?) не выявлено(?=\.|$)/i, match => "МСКТ картина без признаков " + match[1]],
      [/^Свежих инфильтративных изменений в лёгких не выявлено/i, () => "МСКТ картина лёгких без свежих инфильтративных изменений"],
      [/^Спленомегалия(?=\.|$)/, () => "МСКТ признаки спленомегалии"],
      [/^Гепатомегалия(?=\.|$)/, () => "МСКТ признаки гепатомегалии"],
      [/^Периферический линейный пневмофиброз(?=\.|$)/, () => "МСКТ признаки периферического линейного пневмофиброза"],
      [/^Инволютивный пневмофиброз(?=\.|$)/, () => "МСКТ признаки инволютивного пневмофиброза"],
      [/^Справа:/, () => "МСКТ картина справа:"],
      [/^Признаки(?= )/, () => "МСКТ признаки"],
      [/^Множественные стриктуры уретры/, () => "МСКТ признаки множественных стриктур уретры"],
      [/^Стриктура(?= )/, () => "МСКТ признаки стриктуры"],
      [/^Асимметрия перфузии/, () => "МСКТ картина асимметрии перфузии"],
      [/^Компрессионный перелом тела/, () => "МСКТ признаки компрессионного перелома тела"],
      [/^Переломы(?= )/, () => "МСКТ признаки переломов"],
    ];
    for (const [pattern, replacement] of substitutions) {
      const match = text.match(pattern);
      if (match) return { before: match[0], after: replacement(match) };
    }
    return { before: "", after: "МСКТ картина: " };
  }

  window.RH_CALC = CALC;
  window.RH_TEMPLATE = (text, el, modality) => text.trim() === "{{КТ КРОВОТЕЧЕНИЕ}}"
    ? window.createBleedingTemplate(el)
    : buildTemplate(text, el, modality === "КТ");
  const INPUT_NAMES = new Set(Object.values(CALC).flatMap(c => c.inputs).concat(["T total", "T% total", "Z total", "Z% total"]));

  function groupedGenant(fractures) {
    const groups = new Map();
    for (const { vertebra, grade } of fractures) {
      if (!groups.has(grade)) groups.set(grade, []);
      groups.get(grade).push(vertebra);
    }
    const names = levels => {
      levels.sort((a, b) => Number(a.startsWith("L")) - Number(b.startsWith("L")) ||
        a.localeCompare(b, "en", { numeric: true }));
      return levels.length === 1 ? levels[0] : levels.slice(0, -1).join(", ") + " и " + levels.at(-1);
    };
    const roman = { 1: "I", 2: "II", 3: "III" };
    const text = [...groups.keys()].sort().map(grade => {
      const levels = names(groups.get(grade));
      const degree = roman[grade] + " ст.";
      return groups.size === 1 ? levels + " " + degree : levels + " (" + degree + ")";
    }).join(", ");
    return "Переломы " + text + " по Genant.";
  }

  function buildTemplate(text, el, mskt) {
    el.innerHTML = "";
    let reportSection = el;
    let conclusionSection;
    const msktRows = [];
    let openingPatch;

    function clearMsktOpening() {
      if (!openingPatch) return;
      const { node, original, rendered, marker } = openingPatch;
      if (marker) marker.remove();
      else if (node.data === rendered) node.data = original;
      openingPatch = undefined;
    }

    function updateMsktOpening() {
      clearMsktOpening();
      const previousMissing = missing;
      missing = [];
      const rows = msktRows.flatMap(row => {
        if (row.line.hidden) return [];
        const value = row.read().replace(/\u0000/g, "").trimStart();
        if (!/[^\s.]/.test(value.replace(/\[__\]/g, ""))) return [];
        const walker = document.createTreeWalker(row.line, NodeFilter.SHOW_TEXT);
        let node;
        if (!row.manual) {
          while ((node = walker.nextNode())) {
            const parent = node.parentElement;
            const hidden = parent.closest("[hidden]");
            if (/[\p{L}\p{N}]/u.test(node.data) && !(hidden && row.line.contains(hidden)) &&
              !parent.closest(".hid, .opt-empty, .tpl-field-label, .additional-findings, select, button, .update-badge")) break;
          }
        }
        return [{ row, value, node }];
      });
      missing = previousMissing;
      if (!rows.some(item => item.node)) return;

      // Для ручной строки перед автоматическими находками добавляем начало отдельно от поля.
      const { row, value, node } = rows[0];
      const firstText = node?.data.trimStart() || "";
      const rewrite = value.startsWith(firstText) && firstText ? msktOpening(firstText) : msktOpening("");
      openingPatch = { row, rewrite };
      if (rewrite.before) {
        const original = node.data;
        const rendered = original.slice(0, original.length - firstText.length) +
          rewrite.after + firstText.slice(rewrite.before.length);
        node.data = rendered;
        Object.assign(openingPatch, { node, original, rendered });
      } else {
        const marker = document.createTextNode(rewrite.after);
        row.line.prepend(marker);
        openingPatch.marker = marker;
      }
    }

    function conclusionRow(line, read, manual = false) {
      if (!mskt) return read;
      const row = { line, read, manual };
      msktRows.push(row);
      return () => {
        if (openingPatch?.row !== row) {
          const value = read();
          return /^[\s.\u0000]*(?:\[__\][\s.\u0000]*)+$/.test(value) ? EMPTY : value;
        }
        const { node, original, rendered, rewrite: { before, after } } = openingPatch;
        if (node) node.data = original;
        const value = read();
        if (node) node.data = rendered;
        const leading = value.match(/^[\s\u0000]*/)[0];
        return leading + after + value.slice(leading.length + before.length);
      };
    }
    const parts = [], calcs = [], named = {}, linked = {}, toggles = {}, lists = [], lineEls = [];
    const atlases = [];
    const groupListeners = new Map();
    const willisFields = new Map();
    const lungFields = [];
    let lungReport;
    const discFields = [];
    let discScheme;
    const strokeFields = [];
    let strokeReport;
    let strokeMissing;
    const embolismFields = new Map();
    let embolismReport;
    let embolism;
    const obstructionFields = [];
    let obstructionReport;
    let obstructionMissing;
    const genantFindings = [];
    const organSizes = new Map();
    let updateOrganConclusion;
    const textAreas = new Map();
    const watchedTextAreas = new Set();
    let refreshArteries;
    const visibleWhen = new Map();
    const PH_OF = new Map();                    // «+ имя» пустого варианта → { group, inst }
    let missing = [];                           // незаполненное в копируемом тексте: [{ label, el }] — собирается при каждом text()
    // В DXA предыдущие проценты храним отдельно для T и Z. При смене пациента не подменяем один критерий другим.
    const dxaPrevious = { T: {}, Z: {} };
    let dxaPreviousCrit = null;
    const EMPTY = "\u0000";                     // пустой вариант: строка, где только он, при копировании исчезает
    // {{калькулятор}} | {переключатель} — внутри него можно {{калькулятор}} и ещё один {переключатель} (одна вложенность) | [поле]
    const CALC_RE = String.raw`\{\{[^{}\n]*\}\}`;
    const INNER_RE = String.raw`\{(?:[^{}\n]|${CALC_RE})*\}`;                 // вложенный переключатель
    const PART_RE = String.raw`(?:[^{}\n]|${CALC_RE}|${INNER_RE})*`;
    // ((…)) — видно на экране, но не копируется: поля для расчётов прямо внутри фразы
    const re = new RegExp(String.raw`\{\{\s*([^{}]+?)\s*\}\}|\{(${PART_RE}\|${PART_RE})\}|\[([^\[\]\n]*)\]|\(\(((?:(?!\)\))[^\n])*)\)\)`, "g");
    // делит варианты по | только снаружи вложенных {…}
    function splitTop(str) {
      const res = []; let depth = 0, cur = "";
      for (const ch of str) {
        if (ch === "{") depth++;
        if (ch === "}") depth--;
        if (ch === "|" && depth === 0) { res.push(cur); cur = ""; } else cur += ch;
      }
      res.push(cur);
      return res;
    }

    // номер выбранного варианта именованного переключателя (0, если такого нет)
    const tg = n => { const g = toggles["#" + lower(n)]; return g ? g.i % Math.max(...g.insts.map(x => x.views.length)) : 0; };
    function recalc() {
      // Переключение T ↔ Z меняет и текущую базу сравнения, и поля прошлого исследования.
      if (named["Возраст"] && named["было позв"] && toggles["#пол"]) {
        const age = num(named["Возраст"][0].value);
        const crit = tg("пол") === 0 ? (tg("менопауза") === 0 ? "T" : "Z")
          : Number.isFinite(age) ? (age >= 50 ? "T" : "Z") : null;
        if (crit && dxaPreviousCrit && crit !== dxaPreviousCrit) {
          DXA.forEach(r => {
            const fields = named["было " + r.k];
            if (!fields) return;
            dxaPrevious[dxaPreviousCrit][r.k] = fields[0].value;
            const remembered = dxaPrevious[crit][r.k] || "";
            fields.forEach(f => { f.value = remembered; sizeField(f); });
          });
        }
        if (crit) dxaPreviousCrit = crit;
      }
      calcs.forEach(c => {
        const def = CALC[c.name];
        const parseInput = def.parseInput || num;
        const vals = def.discAreaLevel
          ? [parseInput(discScheme?.area(def.discAreaLevel) ?? "")]
          : def.inputs.map(n => parseInput(named[n]?.[0]?.value ?? ""));
        if (def.raw) {                                             // текст из любых значений (пустые — NaN) и переключателей
          c.value = def.text(vals, tg) || "";
          c.el.textContent = c.value || def.placeholder || (def.optional ? "" : "__");
          return;
        }
        if (def.text) {                                            // калькулятор, который пишет текст, а не число
          c.value = vals.every(x => isFinite(x) && x > 0) ? def.text(...vals) : "";
          c.el.textContent = c.value || "__";
          return;
        }
        const x = vals.every(isFinite) ? def.f(...vals) : NaN;
        c.value = isFinite(x) && x >= 0 ? fmt(x, def.digits) : "";
        c.el.textContent = c.value || "__";
        // порог: сравниваем уже округлённое значение, чтобы 0,30 на экране не считалось расширением
        const g = def.toggle && toggles["#" + lower(def.toggle)];
        if (g && c.value) { g.i = def.pick(def.pickRaw ? x : num(c.value)); g.show(); }
        else if (g && def.reset) { g.i = 0; g.show(); }
      });
      // невидимые калькуляторы: сами ставят переключатели, если все их поля есть в шаблоне
      Object.values(CALC).forEach(def => {
        if (!def.set || !def.inputs.every(n => named[n])) return;
        const vals = def.inputs.map(n => num(named[n][0].value));
        Object.entries(def.set(vals, tg)).forEach(([n, i]) => {
          const g = toggles["#" + lower(n)];
          if (g) { g.i = i; g.show(); }
        });
      });
      if (mskt || genantFindings.length || calcs.some(c => CALC[c.name].optional)) tidy();
    }
    // переключатели, от которых зависят невидимые калькуляторы (uses), при нажатии пересчитывают
    const USED = new Set(Object.values(CALC).flatMap(d => (d.uses || []).map(n => "#" + lower(n))));
    function sizeField(f) { f.style.width = Math.max(3, (f.value || f.placeholder).length + 1) + "ch"; }

    function selectGroup(group, key, index) {
      group.i = index;
      group.edited = true;
      group.show();
      if (USED.has(key)) recalc();
    }

    function atlasControl(name) {
      if (name.startsWith("#")) {
        const fields = linked[lower(name.slice(1))];
        if (!fields) return;
        const [field] = fields;
        return {
          read: () => field.value.trim(),
          write(value) {
            field.value = value;
            field.dispatchEvent(new Event("input", { bubbles: true }));
          },
          subscribe: update => fields.forEach(input => input.addEventListener("input", update))
        };
      }

      const key = "#" + lower(name);
      const group = toggles[key];
      if (!group) return;
      return {
        read: () => group.edited ? String(group.i + 1) : "",
        write(value) {
          const index = Number(value) - 1;
          if (Number.isInteger(index) && index >= 0 && group.insts.some(inst => index < inst.views.length)) {
            selectGroup(group, key, index);
          }
        },
        subscribe(update) {
          if (!groupListeners.has(group)) groupListeners.set(group, []);
          groupListeners.get(group).push(update);
        }
      };
    }

    function moveBetweenNumericFields(event) {
      if (event.defaultPrevented || event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
      const forward = event.key === "ArrowRight";
      if (!forward && event.key !== "ArrowLeft") return;
      const field = event.currentTarget;
      const edge = forward ? field.value.length : 0;
      if (field.selectionStart !== edge || field.selectionEnd !== edge) return;

      const fields = [...el.querySelectorAll('.fld[inputmode="decimal"]:enabled:not([readonly])')]
        .filter(input => !input.closest("[hidden], details:not([open])") && input.getClientRects().length);
      const next = fields[fields.indexOf(field) + (forward ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      next.focus();
      const caret = forward ? 0 : next.value.length;
      next.setSelectionRange(caret, caret);
    }

    // подпись пустого поля [__] для «Не заполнено: …»: до 3 слов перед ним в пределах фразы
    // («Атрофия по шкале GCA [__]» → «по шкале GCA»); у именованных полей и калькуляторов подпись — имя
    function labelOf(before) {
      const clause = before.replace(/\{\{[^{}]*\}\}/g, " ").replace(/\[[^\[\]]*\]/g, " ").replace(/[{}|#]/g, " ")
        .split(/[.;:,(=]/).pop();
      const w = clause.split(/\s+/).filter(x => /[A-Za-zА-Яа-яЁё0-9]/.test(x));
      while (w.length && w[w.length - 1].length <= 2) w.pop();            // «…позвонка на» → «…позвонка»
      return w.slice(-3).join(" ") || "поле";
    }

    function field(inner, target, out, before) {                  // [поле]
      inner = inner.trim();
      const annotated = inner.match(/^([^:]+)::\s*(\S.*)$/);
      if (annotated) inner = annotated[1].trim();
      if (inner.startsWith("@")) {
        const optional = inner.startsWith("@?");
        const name = inner.slice(optional ? 2 : 1).trim();
        const label = annotated?.[2] ?? name;
        const input = addTextArea(name, target, label);
        out.push(() => {
          const value = input.value.trim();
          if (value) return optional ? label + " " + value : value;
          if (optional) return EMPTY;
          missing.push({ label, el: input, required: true });
          return "[__]";
        });
        return;
      }
      const f = document.createElement("input");
      f.className = "fld"; f.type = "text"; f.autocomplete = "off";
      const lk = inner.match(/^#\s*([^=]+?)\s*(?:=\s*(.*))?$/);    // [#имя] или [#имя = текст] — связанное поле: все [#имя] заполняются вместе
      if (INPUT_NAMES.has(inner)) {
        f.placeholder = PH[inner] || inner; f.inputMode = "decimal"; f.dataset.name = inner;
        f.addEventListener("keydown", moveBetweenNumericFields);
        (named[inner] = named[inner] || []).push(f);
        f.addEventListener("input", () => {
          named[inner].forEach(o => { if (o !== f) { o.value = f.value; sizeField(o); } });
          recalc();
        });
      } else if (lk) {
        const k = lower(lk[1].trim());
        f.placeholder = ["дата предыдущего исследования", "дата операции"].includes(k) ? "дд.мм.гггг" : "__";
        if (lk[2]) f.value = lk[2].trim();
        if (annotated && !lk[2]) f.inputMode = "numeric";
        if (!annotated) f.setAttribute("aria-label", lk[1].trim());
        (linked[k] = linked[k] || []).push(f);
        f.addEventListener("input", () => linked[k].forEach(o => { if (o !== f) { o.value = f.value; sizeField(o); } }));
      } else if (!inner || /^_+$/.test(inner)) {
        f.placeholder = "__";
        if (annotated) f.inputMode = "numeric";
      } else {
        f.value = inner;
      }
      f.addEventListener("input", () => sizeField(f));
      sizeField(f);
      const label = INPUT_NAMES.has(inner) ? inner : labelOf(before || "");
      out.push(() => {
        if (f.value.trim()) return f.value.trim();
        missing.push({ label, el: f });
        return "[__]";
      });
      if (!annotated) {
        target.append(f);
        return f;
      }
      const fieldLabel = document.createElement("label");
      fieldLabel.className = "tpl-field-label";
      const caption = document.createElement("span");
      caption.textContent = annotated[2];
      fieldLabel.append(caption, f);
      target.append(fieldLabel);
      return f;
    }

    function toggle(inner, target, out, depth) {                         // {а|б|в} или {#имя: а|б|в}
      let name = null, multi = false;
      const ms = inner.match(/^\s*\*([^:|]*):\s*/);                       // {*имя: +а|б|в} — выбор нескольких
      const nm = inner.match(/^\s*(!#|[#!])([^:|]+):\s*/);
      const requiredText = nm?.[1] === "!#";
      const explicitSelect = !requiredText && inner.trimStart().startsWith("!");
      if (ms) { multi = true; name = ms[1].trim() || null; inner = inner.slice(ms[0].length); }
      else if (nm) { name = nm[2].trim(); inner = inner.slice(nm[0].length); }
      let opts = splitTop(inner).map(x => x.trim());
      // список: 5 и больше коротких вариантов без полей и скобок (позвонки) — выпадающий список; «+» — выбран по умолчанию
      const pick = explicitSelect || multi ||
        (!requiredText && opts.length >= 5 && opts.every(o => /^\+?[^\[\]{}()]{1,8}$/.test(o)));
      const def = pick ? opts.map((o, k) => o.startsWith("+") ? k : -1).filter(k => k >= 0) : [];
      if (pick) opts = opts.map(o => o.replace(/^\+\s*/, ""));
      const exclusive = multi ? opts.findIndex(o => o.startsWith("!")) : -1;
      if (exclusive >= 0) opts[exclusive] = opts[exclusive].slice(1).trim();
      // связаны переключатели с одним именем или с одинаковыми вариантами
      const key = (multi ? "*" : name ? "#" : "") + (name ? lower(name) : opts.join("|"));
      const fresh = !toggles[key];
      const group = toggles[key] = toggles[key] || { i: 0, insts: [], sel: new Set() };
      const defaults = def.includes(exclusive) ? [exclusive] : def;
      if (fresh && defaults.length) { group.i = defaults[0]; defaults.forEach(k => group.sel.add(k)); }
      if (multi) {
        if (fresh) {
          group.toggleOption = index => {
            if (group.sel.has(index)) group.sel.delete(index);
            else {
              if (index === exclusive) group.sel.clear();
              else group.sel.delete(exclusive);
              group.sel.add(index);
            }
            group.show();
          };
          group.setOptions = indices => {
            group.sel = new Set(indices.includes(exclusive) ? [exclusive] : indices);
            group.show();
          };
          group.resetOptions = () => group.setOptions(defaults);
        }
        return multiPick(opts, group, name, target, out);
      }
      if (pick) return dropdown(opts, group, key, target, out);

      const wrap = document.createElement("span");
      wrap.className = "tg"; wrap.tabIndex = 0; wrap.setAttribute("role", "button");
      if (name && (!conclusionSection || target.closest(".tpl-extra"))) wrap.dataset.updateTarget = "toggle:" + name;
      const replacedByDisc = () => discScheme?.replaces(name);
      const updateVisibility = () => {
        wrap.hidden = replacedByDisc() || Boolean(wrap.dataset.autoHideEmpty && group.i % views.length === 0);
      };
      if (discScheme && name) discFields.push(updateVisibility);
      // Автоматическая строка TBS не должна показывать служебное «+ TBS интерпретация».
      if (name === "TBS интерпретация") wrap.dataset.autoHideEmpty = "1";
      wrap.title = "Нажмите, чтобы сменить вариант";
      const genantName = depth === 0 && conclusionSection && conclusionSection === reportSection
        ? inner.match(/\{\{(GENANT [1-6])\}\}/)?.[1] : undefined;
      const calcStart = calcs.length;
      const views = opts.map(o => {
        const span = document.createElement("span");
        const p = [];
        if (!o) {
          span.className = "opt-empty";
          span.textContent = requiredText ? "Выбрать: " + name : name ? "+ " + name : "—";
        }
        else parse(o, span, p, depth + 1);
        wrap.append(span);
        return { span, p, empty: !o };
      });
      const inst = { views, update: () => {
        views.forEach((v, k) => { v.span.hidden = k !== group.i % views.length; });
        if (requiredText && !views[group.i % views.length].empty) wrap.classList.remove("miss");
        updateVisibility();
      } };
      views.forEach(v => { if (v.empty && !requiredText) PH_OF.set(v.span, { group, inst }); });
      group.insts.push(inst);
      const show = groupShow(group);
      const next = () => {
        selectGroup(group, key, (group.i + 1) % Math.max(...group.insts.map(g => g.views.length)));
      };
      // клик по вложенному переключателю меняет только его
      wrap.addEventListener("click", e => { if (!e.target.closest("input, select") && e.target.closest(".tg") === wrap) next(); });
      wrap.addEventListener("keydown", e => {
        if (e.target === wrap && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); }
      });
      show();
      const read = () => {
        if (replacedByDisc()) return EMPTY;
        const v = views[group.i % views.length];
        if (v.empty && requiredText) {
          missing.push({ label: name, el: wrap, required: true });
          return "[__]";
        }
        return v.empty ? EMPTY : v.p.map(f => f()).join("");
      };
      const calc = genantName && calcs.slice(calcStart).find(item => item.name === genantName);
      const vertebra = calc && wrap.querySelector('select[aria-label^="позвонок "]');
      if (vertebra) {
        const individual = document.createElement("span");
        const summary = document.createElement("span");
        individual.append(wrap);
        target.append(individual, summary);
        genantFindings.push({ individual, summary, read: () => {
          const hidden = calc.el.closest("[hidden]");
          if ((hidden && wrap.contains(hidden)) || visibleWhen.get(target)?.() === false) return null;
          return /^[1-3]$/.test(calc.value) && vertebra.value
            ? { grade: calc.value, vertebra: vertebra.value } : null;
        } });
        out.push(() => individual.hidden ? summary.textContent || EMPTY : read());
      } else {
        out.push(read);
        target.append(wrap);
      }
    }
    function groupShow(group) {
      return group.show = () => {
        group.insts.forEach(g => g.update());
        lists.forEach(f => f());                                  // переключатель сменился — пересобрать перечни
        tidy();
        refreshArteries?.();
        groupListeners.get(group)?.forEach(update => update());
      };
    }
    // Строка, где видно только «+ имя», а тот же переключатель уже показан выше с текстом (описание → заключение),
    // или только пустой перечень, на экране прячется: нажимать там нечего, а пустые строки мешают читать.
    function hasContent(node) {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { if (c.textContent.trim()) return true; continue; }
        if (c.nodeType !== 1 || c.hidden || PH_OF.has(c) || c.classList.contains("update-badge")) continue;
        if (c.tagName === "INPUT" || c.tagName === "SELECT" || hasContent(c)) return true;
      }
      return false;
    }
    function tidy() {
      clearMsktOpening();
      const candidates = genantFindings.map(finding => finding.read());
      const fractures = candidates.filter(Boolean);
      const levels = new Set(fractures.map(fracture => fracture.vertebra));
      const group = levels.size >= 3 && levels.size === fractures.length;
      let summary = group ? groupedGenant(fractures) : "";
      genantFindings.forEach((finding, i) => {
        finding.individual.hidden = group && Boolean(candidates[i]);
        finding.summary.textContent = finding.individual.hidden ? summary : "";
        if (finding.individual.hidden) summary = "";
      });
      updateOrganConclusion?.();
      lineEls.forEach(ln => {
        if (visibleWhen.has(ln) && !visibleWhen.get(ln)()) { ln.hidden = true; return; }
        if (!ln.children.length) { ln.hidden = false; return; }                        // пустая строка-разделитель из шаблона остаётся
        const phs = [...ln.querySelectorAll(".opt-empty")].filter(x => PH_OF.has(x) && !x.hidden);
        const echo = phs.every(x => {
          const { group, inst } = PH_OF.get(x);
          return group.insts.some(g => {
            if (g === inst || g.views.length < 2) return false;
            const v = g.views[group.i % g.views.length];
            // тот же переключатель уже виден выше: с текстом или своим «+ имя» — второй «+ имя» не нужен
            return !v.empty || !!(v.span.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
          });
        });
        // Скрываем пустые автоматические строки, оставляя обычные «+ ...» для ручного выбора.
        ln.hidden = (echo || !!ln.querySelector("[data-auto-hide-empty]")) && !hasContent(ln);
      });
      if (mskt) updateMsktOpening();
    }

    // выпадающий список: {#позвонок: L1|L2|L3|L4|L5} — варианты те же, что у переключателя, только выбираются из списка
    function dropdown(opts, group, key, target, out) {
      const sel = document.createElement("select");
      sel.className = "tg sel"; sel.title = "Выберите из списка";
      if (key.startsWith("#")) sel.setAttribute("aria-label", key.slice(1));
      opts.forEach(o => sel.add(new Option(o || "Выберите…", o)));
      const inst = { views: opts.map(() => ({})), update: () => { sel.selectedIndex = group.i % opts.length; } };
      group.insts.push(inst);
      const show = groupShow(group);
      sel.addEventListener("change", () => selectGroup(group, key, sel.selectedIndex));
      show();
      out.push(() => {
        const value = opts[group.i % opts.length];
        if (value) return value;
        missing.push({ label: key.slice(1), el: sel, required: true });
        return "[__]";
      });
      target.append(sel);
    }

    // выбор нескольких: {*имя: +L1|L2|L3} — тап раскрывает варианты, каждый включается и выключается; в текст — через запятую
    function multiPick(opts, group, name, target, out) {
      const wrap = document.createElement("span");
      wrap.className = "tg ms"; wrap.tabIndex = 0; wrap.setAttribute("role", "button");
      if (name && !conclusionSection) wrap.dataset.updateTarget = "multiselect:" + name;
      wrap.title = "Нажмите, чтобы выбрать";
      const val = document.createElement("span");
      const box = document.createElement("span");
      box.className = "ms-box"; box.hidden = true;
      const chips = opts.map((o, k) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "ms-chip"; b.textContent = o;
        b.addEventListener("click", e => {
          e.stopPropagation();
          group.toggleOption(k);
        });
        box.append(b);
        return b;
      });
      const done = document.createElement("button");
      done.type = "button"; done.className = "ms-done"; done.textContent = "готово";
      done.addEventListener("click", e => { e.stopPropagation(); close(); });
      box.append(done);
      wrap.append(val, box);
      const text = () => opts.filter((o, k) => group.sel.has(k)).join(", ");
      const inst = { views: [{}], update: () => {
        const t = text();
        val.textContent = t || "выбрать";
        val.className = t ? "" : "opt-empty ms-ph";
        chips.forEach((b, k) => b.setAttribute("aria-pressed", group.sel.has(k)));
      } };
      group.insts.push(inst);
      groupShow(group)();
      const outside = e => { if (!wrap.contains(e.target)) close(); };
      function close() { box.hidden = true; val.hidden = false; document.removeEventListener("click", outside, true); }
      function open() { box.hidden = false; val.hidden = true; document.addEventListener("click", outside, true); }
      wrap.addEventListener("click", e => { if (e.target.closest(".tg") === wrap && box.hidden) open(); });
      wrap.addEventListener("keydown", e => {
        if (e.target === wrap && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); box.hidden ? open() : close(); }
      });
      out.push(() => {
        const t = text();
        if (t) return t;
        missing.push({ label: "выбрать", el: wrap });
        return "[__]";
      });
      target.append(wrap);
    }

    // {{ПЕРЕЧЕНЬ: имена | № | одно | несколько | ни одного | все}} и {{ВСЕ: имена | № | текст}}
    // В ПЕРЕЧНЕ имя=подпись заменяет подпись. Во ВСЕ имя=1/3 задаёт допустимые варианты для этого переключателя.
    function list(spec, target, out, all) {
      const p = spec.split("|").map(x => x.trim());
      const n = +p[1];
      const items = p[0].split(",").map(x => x.trim()).filter(Boolean).map(x => {
        const [name, value] = x.split("=").map(s => s.trim());
        return { name, label: value || name, variants: all && value ? value.split("/").map(Number) : [n] };
      });
      const span = document.createElement("span");
      span.className = "calc";
      let text = "";
      lists.push(() => {
        const on = items.filter(({ name, variants }) => {
          const group = toggles["#" + lower(name)];
          return group && !discScheme?.replaces(name) && variants.includes(group.i + 1);
        }).map(x => x.label);
        if (all) text = on.length === items.length ? p[2] || "" : "";
        else if (on.length === items.length && p[5] !== undefined) text = p[5];
        else if (!on.length) text = p[4] || "";
        else text = (on.length > 1 ? p[3] : p[2]).replace("*", on.join(", "));
        span.textContent = text;
      });
      out.push(() => text || EMPTY);
      target.append(span);
    }

    function nativeBosniakCategory(label, target, out) {
      const inputs = linked[lower(label)];
      const input = inputs.at(-1);
      const span = document.createElement("span");
      const category = " (Bosniak II по нативным критериям)";
      target.append(span);
      function updateCategory() {
        const valid = !nativeBosniakDensityError(input.value);
        span.textContent = valid ? category : "";
        if (valid) input.classList.remove("miss");
      }
      updateCategory();
      el.addEventListener("input", event => {
        if (inputs.includes(event.target)) updateCategory();
      });
      out.push(() => {
        const reason = nativeBosniakDensityError(input.value);
        if (!reason) return category;
        const message = `Проверьте поле «${label}». ${reason}`;
        missing.push({ label, el: input, required: true, message });
        return "";
      });
    }

    function parse(str, target, out, depth) {          // depth: 0 — текст шаблона, 1 — внутри переключателя, 2 — внутри вложенного
      re.lastIndex = 0;
      const found = [];
      let m;
      while ((m = re.exec(str))) found.push([m.index, re.lastIndex, m[1], m[2], m[3], m[4], m[0]]);
      let last = 0;
      for (const [start, end, calc, tg, fld, hid, raw] of found) {
        if (start > last) { const t = str.slice(last, start); target.append(t); out.push(() => t); }
        last = end;
        if (hid !== undefined) {                                  // ((…)) — на экране есть, в копию не идёт
          const span = document.createElement("span");
          span.className = "hid"; span.title = "Не копируется";
          parse(hid, span, [], depth);
          target.append(span);
        } else if (/^РАЗМЕРЫ (ПЕЧЕНИ|СЕЛЕЗЁНКИ)(:|$)/.test(calc ?? "")) {
          const [name, normal = ""] = calc.split(": ");
          const organ = name === "РАЗМЕРЫ ПЕЧЕНИ" ? "liver" : "spleen";
          const control = window.RH_ABDOMEN_GUIDES.organSize(organ, normal, target, field,
            () => updateOrganConclusion?.());
          organSizes.set(organ, control);
          out.push(() => control.description() || EMPTY);
        } else if (calc === "ВИЛЛИЗИЕВ ОПИСАНИЕ" || calc === "ВИЛЛИЗИЕВ ЗАКЛЮЧЕНИЕ") {
          const span = document.createElement("span");
          const key = calc.endsWith("ОПИСАНИЕ") ? "description" : "conclusion";
          willisFields.set(key, span);
          if (key === "conclusion") span.setAttribute("aria-live", "polite");
          target.append(span);
          out.push(() => span.textContent || EMPTY);
        } else if (calc === "ЛЁГКИЕ ОПИСАНИЕ" || calc === "ЛЁГКИЕ ЗАКЛЮЧЕНИЕ" || calc?.startsWith("ЛЁГКИЕ БЕЗ НАХОДОК:")) {
          const span = document.createElement("span");
          const read = calc === "ЛЁГКИЕ ОПИСАНИЕ" ? () => lungReport?.description :
            calc === "ЛЁГКИЕ ЗАКЛЮЧЕНИЕ" ? () => lungReport?.conclusion :
            () => lungReport?.hideNegative ? "" : calc.slice("ЛЁГКИЕ БЕЗ НАХОДОК:".length).trim();
          const update = () => { span.textContent = read() || ""; };
          lungFields.push(update);
          update();
          target.append(span);
          out.push(() => read() || EMPTY);
        } else if (calc === "НЕПРОХОДИМОСТЬ ОПИСАНИЕ" || calc === "НЕПРОХОДИМОСТЬ ЗАКЛЮЧЕНИЕ") {
          const span = document.createElement("span");
          const key = calc === "НЕПРОХОДИМОСТЬ ОПИСАНИЕ" ? "description" : "conclusion";
          const update = () => { span.textContent = obstructionReport?.[key] || ""; };
          obstructionFields.push(update);
          update();
          target.append(span);
          out.push(() => span.textContent || EMPTY);
        } else if (calc === "ТЭЛА ОПИСАНИЕ" || calc === "ТЭЛА ЗАКЛЮЧЕНИЕ") {
          const span = document.createElement("span");
          const key = calc === "ТЭЛА ОПИСАНИЕ" ? "description" : "conclusion";
          embolismFields.set(key, span);
          span.textContent = embolismReport?.[key] || "";
          target.append(span);
          out.push(() => span.textContent || EMPTY);
        } else if (calc === "ОНМК ОПИСАНИЕ" || calc === "ОНМК ЗАКЛЮЧЕНИЕ" || calc === "ОНМК РЕКОМЕНДАЦИИ") {
          const span = document.createElement("span");
          const key = { "ОНМК ОПИСАНИЕ": "description", "ОНМК ЗАКЛЮЧЕНИЕ": "conclusion",
            "ОНМК РЕКОМЕНДАЦИИ": "recommendations" }[calc];
          const update = () => { span.textContent = strokeReport?.[key] || ""; };
          strokeFields.push(update);
          update();
          target.append(span);
          out.push(() => span.textContent || EMPTY);
        } else if (calc === "ДИСКИ ЗАКЛЮЧЕНИЕ" || calc === "ДИСКИ ОПИСАНИЕ" || calc?.startsWith("ДИСКИ ОПИСАНИЕ:")) {
          const span = document.createElement("span");
          const level = calc.split(":")[1]?.trim();
          const read = calc === "ДИСКИ ЗАКЛЮЧЕНИЕ" ? () => discScheme?.conclusion() : () => discScheme?.description(level);
          discFields.push(() => { span.textContent = read() || ""; });
          target.append(span);
          out.push(() => read() || EMPTY);
        } else if (calc?.startsWith("ТЕКСТ ПОЛЯ:")) {
          const key = lower(calc.slice("ТЕКСТ ПОЛЯ:".length).trim());
          const span = document.createElement("span");
          const input = textAreas.get(key);
          const read = () => input.value.trim();
          input.addEventListener("input", () => { span.textContent = read(); });
          target.append(span);
          out.push(read);
        } else if (calc === "ПЛОТНОСТЬ КОНКРЕМЕНТА" || calc?.startsWith("ОБЪЁМ ВЫПОТА:")) {
          const density = calc === "ПЛОТНОСТЬ КОНКРЕМЕНТА";
          const side = density ? "" : calc.slice("ОБЪЁМ ВЫПОТА:".length).trim();
          const prefix = density ? ", плотностью " : ", ориентировочно ";
          const unit = density ? " HU" : " мл";
          const label = density ? "Плотность, HU" : "Объём выпота " + side + ", мл";
          target.append(prefix);
          const input = field("__::" + label, target, []);
          input.inputMode = "decimal";
          target.append(unit);
          out.push(() => input.value.trim() ? prefix + input.value.trim() + unit : "");
        } else if (calc?.startsWith("НАТИВНЫЙ BOSNIAK II:")) {
          nativeBosniakCategory(calc.slice("НАТИВНЫЙ BOSNIAK II:".length).trim(), target, out);
        } else if (calc !== undefined && /^перечень\s*:/i.test(calc)) {  // {{ПЕРЕЧЕНЬ: имена | № варианта | одно | несколько}}
          list(calc.replace(/^перечень\s*:/i, ""), target, out);
        } else if (calc !== undefined && /^все\s*:/i.test(calc)) {       // {{ВСЕ: имена | № варианта | текст}}
          list(calc.replace(/^все\s*:/i, ""), target, out, true);
        } else if (calc !== undefined) {                          // {{КАЛЬКУЛЯТОР}}, в том числе внутри переключателя
          const key = Object.keys(CALC).find(k => lower(k) === lower(calc));
          const span = document.createElement("span");
          span.className = "calc";
          if (!key) {
            span.classList.add("bad"); span.textContent = raw;
            span.title = "Нет такого калькулятора. Есть: " + Object.keys(CALC).join(", ");
            out.push(() => raw);
          } else {
            const def = CALC[key];
            span.hidden = Boolean(def.copyOnly);
            const c = { name: key, el: span, value: "" };
            calcs.push(c);
            out.push(() => {
              if (c.value) return c.value;
              if (def.optional && !def.warnIfEmpty) return EMPTY;
              // Подсветить пустое или некорректно заполненное поле калькулятора.
              const invalid = input => !input.value.trim() || (def.parseInput && def.parseInput(input.value) === undefined);
              const n = def.inputs.find(n => named[n]?.some(invalid));
              missing.push(n ? { label: n, el: named[n].find(invalid) } : { label: key, el: span });
              return def.optional ? EMPTY : "[__]";
            });
          }
          target.append(span);
        } else if (tg !== undefined && depth < 2) {
          toggle(tg, target, out, depth);
        } else if (fld !== undefined) {
          field(fld, target, out, str.slice(0, start));
        } else {                                                  // скобки, которые здесь не работают, — как текст
          target.append(raw); out.push(() => raw);
        }
      }
      if (last < str.length) { const t = str.slice(last); target.append(t); out.push(() => t); }
    }

    function addTextArea(name, target, caption = name) {
      const label = document.createElement("label");
      label.className = "additional-findings";
      label.textContent = caption;
      const field = document.createElement("textarea");
      field.className = "fld";
      field.rows = 2;
      if (caption !== name) field.setAttribute("aria-label", name);
      label.append(field);
      target.append(label);
      const key = lower(name);
      textAreas.set(key, field);
      field.addEventListener("input", () => { if (watchedTextAreas.has(key)) tidy(); });
      return field;
    }

    function addAdditionalFindings(withConclusion = false) {
      const container = withConclusion ? document.createElement("div") : el;
      const field = addTextArea("Дополнительные находки", container);
      parts.push(() => {
        const findings = field.value.trim();
        return findings ? "\n" + findings + "\n\n" : "";
      });
      if (!withConclusion) return;

      container.className = "additional-findings-group";
      const label = document.createElement("label");
      label.className = "additional-findings-copy";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.autocomplete = "off";
      label.append(checkbox, "Скопировать в заключение");
      container.append(label);
      el.append(container);

      return section => {
        const preview = document.createElement("div");
        const read = () => checkbox.checked ? field.value.trim() : "";
        const update = () => {
          preview.textContent = formatText(read());
          preview.hidden = !preview.textContent;
          updateOrganConclusion?.();
          if (mskt) updateMsktOpening();
        };
        field.addEventListener("input", update);
        checkbox.addEventListener("change", update);
        section.append(preview);
        parts.push(conclusionRow(preview, () => {
          const findings = read();
          return findings ? "\n" + findings + "\n" : "";
        }, true));
        update();
      };
    }

    function conditionReader(spec) {
      const alternatives = spec.split(";").map(alternative => alternative.split(",").map(clause => {
        const [name, values = ""] = clause.trim().split("=").map(part => lower(part.trim()));
        if (name.startsWith("@")) {
          const key = name.slice(1);
          watchedTextAreas.add(key);
          return () => (textAreas.get(key)?.value.trim() ? "заполнено" : "пусто") === values;
        }
        const indices = values.split("/").map(value => Number(value) - 1);
        return () => indices.some(index => toggles["*" + name]?.sel.has(index) || toggles["#" + name]?.i === index);
      }));
      return () => alternatives.some(alternative => alternative.every(matches => matches()));
    }

    // строка «> …» — пульт: поля и переключатели для расчётов (пол, возраст…); видна, но в копируемый текст не попадает
    const lines = text.split("\n");
    let disclosure;
    let conclusionHeading, conclusionStart, conclusionEnd, appendFindingsToConclusion;
    lines.forEach((line, i) => {
      const conclusionTitle = line.match(/^Заключение:[ \t]*/i)?.[0];
      if (conclusionTitle) {
        if (!conclusionSection) appendFindingsToConclusion = addAdditionalFindings(true);
        conclusionHeading = parts.length;
        conclusionSection = reportSection = document.createElement("section");
        reportSection.className = "tpl-conclusion";
        reportSection.setAttribute("aria-label", "Заключение");
        el.append(reportSection);
      } else if (conclusionSection && reportSection === conclusionSection &&
        (/^(?:\{(?:#[^:]+:\s*)?(?:\|\s*)?)?Рекомендации:/i.test(line) || line === "{{ОНМК РЕКОМЕНДАЦИИ}}")) {
        finishConclusion();
        conclusionEnd = parts.length;
        reportSection = el;
      }
      const condition = line.match(/^\?([^>]+=.*?)>\s*/);
      const active = condition && conditionReader(condition[1]);
      if (condition) line = line.slice(condition[0].length);
      // «>> [Заголовок]» … «<<» сворачивает медицинские строки без изменения их вывода.
      if (line === "<<" && disclosure) {
        disclosure = undefined;
        return;
      }
      const compact = line.match(/^>>\s+(.*)$/);
      const disclosureTitle = compact?.[1].match(/^\[([^\]]+)\]$/);
      if (disclosureTitle) {
        disclosure = document.createElement("details");
        disclosure.className = "tpl-extra";
        const summary = document.createElement("summary");
        summary.textContent = disclosureTitle[1];
        summary.dataset.updateTarget = "details:" + disclosureTitle[1];
        disclosure.append(summary);
        reportSection.append(disclosure);
        return;
      }
      const ctl = line.match(/^>\s?(.*)$/);
      const folded = ctl?.[1].match(/^\[([^\]]+)\]\s+(.*)$/);
      const [guide, targets, mapping] = ctl?.[1].split("|").map(part => part.trim()) || [];
      const kl = guide?.match(/^Келлгрен — Лоуренс: (колено|ТБС)$/);
      const disc = ctl?.[1].match(/^\{\{СХЕМА ДИСКОВ: (cervical|thoracic|lumbar)\}\}$/);
      const values = mapping?.split(",").map(value => value.trim()) || [];
      let connectAtlas;
      const footArch = guide?.match(/^Иллюстрация свода: (продольный|поперечный)$/);
      if (footArch && disclosure) {
        addFootArchFigure(disclosure, footArch[1]);
      } else if (guide === "Атлас: чашка" || guide === "Атлас: стопа") {
        connectAtlas = addPostopGuide(el, guide === "Атлас: чашка", values);
      } else if (guide === "Атлас: височная кость") {
        addTemporalGuide(el);
      } else if (guide === "Атлас: GCA") {
        connectAtlas = addGcaGuide(reportSection, Boolean(targets));
      } else if (kl) {
        connectAtlas = addKellgrenGuide(el, kl[1], values);
      } else if (disc) {
        const details = document.createElement("details");
        reportSection.append(details);
        discScheme = window.createDiscLocationTemplate(details, disc[1], () => {
          discFields.forEach(update => update());
          lists.forEach(update => update());
          recalc();
          tidy();
        });
      } else if (line.trim() === "> {{КИШЕЧНАЯ НЕПРОХОДИМОСТЬ}}") {
        const panel = document.createElement("div");
        reportSection.append(panel);
        obstructionMissing = window.createBowelObstructionTemplate(panel, report => {
          obstructionReport = report;
          obstructionFields.forEach(update => update());
          tidy();
        });
      } else if (line.trim() === "> {{ТЭЛА}}") {
        const panel = document.createElement("div");
        reportSection.append(panel);
        embolism = window.createPulmonaryEmbolismTemplate(panel, report => {
          embolismReport = report;
          for (const [key, span] of embolismFields) span.textContent = report[key];
          tidy();
        });
      } else if (line.trim() === "> {{ОНМК}}") {
        const panel = document.createElement("div");
        reportSection.append(panel);
        strokeMissing = window.createStrokeTemplate(panel, report => {
          strokeReport = report;
          strokeFields.forEach(update => update());
          tidy();
        });
      } else if (line.trim() === "> {{ВИЛЛИЗИЕВ КРУГ}}") {
        const panel = document.createElement("section");
        if (condition) visibleWhen.set(panel, active);
        reportSection.append(panel);
        lineEls.push(panel);
        window.createWillisDiagram(panel, result => {
          for (const [key, span] of willisFields) span.textContent = result ? result[key] : "";
          tidy();
        });
      } else if (line.trim() === "> {{СХЕМА ЛЁГКИХ}}") {
        const details = document.createElement("details");
        details.className = "lung-findings-toggle";
        const summary = document.createElement("summary");
        summary.dataset.updateTarget = "lung-diagram";
        const title = document.createElement("span");
        title.textContent = "Схема лёгких";
        summary.append(title);
        const panel = document.createElement("div");
        details.append(summary, panel);
        reportSection.append(details);
        const mount = () => {
          if (!details.open) return;
          details.removeEventListener("toggle", mount);
          window.createLungFindings(panel, report => {
            lungReport = report;
            lungFields.forEach(update => update());
            tidy();
          });
        };
        details.addEventListener("toggle", mount);
      } else if (line.trim() === "> {{СХЕМА АРТЕРИЙ}}") {
        const details = document.createElement("details");
        details.className = "leg-arteries-toggle";
        const summary = document.createElement("summary");
        summary.dataset.updateTarget = "artery-diagram";
        const title = document.createElement("span");
        title.textContent = "Схема артерий";
        summary.append(title);
        const panel = document.createElement("div");
        details.append(summary, panel);
        reportSection.append(details);
        const mount = () => {
          if (!details.open) return;
          details.removeEventListener("toggle", mount);
          const group = name => toggles["#" + lower(name)];
          const inputs = name => linked[lower(name)] || named[name];
          const state = window.bindLegArteriesTemplate({
            group,
            multiGroup: name => toggles["*" + lower(name)],
            setGroup(name, i, edited = true) {
              const control = group(name);
              control.i = i;
              control.edited = edited;
              control.show();
            },
            field: name => inputs(name)[0].value,
            setField(name, value) {
              for (const field of inputs(name)) { field.value = value; sizeField(field); }
              if (named[name]) recalc();
            }
          });
          const render = window.createLegArteriesDiagram(panel, state);
          let scheduled = false;
          refreshArteries = () => {
            if (!details.open || scheduled) return;
            scheduled = true;
            queueMicrotask(() => { scheduled = false; if (details.open && panel.isConnected) render(); });
          };
          details.addEventListener("toggle", refreshArteries);
          el.addEventListener("input", event => { if (!panel.contains(event.target)) refreshArteries(); });
        };
        details.addEventListener("toggle", mount);
      } else if (ctl || compact) {
        const expandable = folded || compact?.[1].match(/^\[([^\]]+)\]\s+(.*)$/);
        const box = document.createElement(expandable ? "details" : "div");
        box.className = compact ? "tpl-extra" : "ctl";
        if (expandable) {
          const summary = document.createElement("summary");
          summary.textContent = expandable[1];
          if (compact) summary.dataset.updateTarget = "details:" + expandable[1];
          box.append(summary);
        }
        parse(expandable ? expandable[2] : (compact || ctl)[1], box, [], 0);
        const select = box.querySelector("select.sel[aria-label]");
        if (select && (!conclusionSection || compact)) box.dataset.updateTarget = "toggle:" + select.getAttribute("aria-label");
        if (condition) {
          visibleWhen.set(box, active);
          lineEls.push(box);
        }
        (disclosure || reportSection).append(box);
      } else {
        const ln = document.createElement("span");
        ln.className = "ln";
        // ?группа=номер> показывает и копирует строку только для выбранного варианта.
        const isMsktRow = mskt && conclusionSection && reportSection === conclusionSection;
        const output = condition || isMsktRow ? [] : parts;
        if (condition) visibleWhen.set(ln, active);
        if (conclusionTitle) {
          parts.push(() => conclusionTitle);
          conclusionStart = parts.length;
          line = line.slice(conclusionTitle.length);
          if (!line) {
            if (i < lines.length - 1) parts.push(() => "\n");
            return;
          }
        }
        parse(line + (i < lines.length - 1 ? "\n" : ""), ln, output, 0);
        const read = () => !condition || active() ? output.map(part => part()).join("") : "";
        if (isMsktRow) parts.push(conclusionRow(ln, read));
        else if (condition) parts.push(read);
        (disclosure || reportSection).append(ln);
        lineEls.push(ln);
      }
      if (connectAtlas) atlases.push({ connectAtlas, targets });
    });
    function finishConclusion() {
      appendFindingsToConclusion(conclusionSection);
      if (!organSizes.size) return;
      const manualParts = parts.slice(conclusionStart);
      const automatic = document.createElement("div");
      automatic.setAttribute("aria-live", "polite");
      conclusionSection.append(automatic);
      const read = () => {
        const previousMissing = missing;
        missing = [];
        const manual = formatText(manualParts.map(part => part()).join("")).toLowerCase();
        missing = previousMissing;
        const sentences = manual.split(/[.!?;\n]/).map(sentence => sentence.trim());
        return [...organSizes.values()].map(organ => organ.finding()).filter(finding =>
          finding && !sentences.includes(finding.slice(0, -1).toLowerCase())).join(" ");
      };
      updateOrganConclusion = () => {
        const value = read();
        // Keep the live region quiet while the conclusion stays the same.
        if (automatic.textContent !== value) automatic.textContent = value;
      };
      conclusionSection.addEventListener("input", updateOrganConclusion);
      parts.push(conclusionRow(automatic, () => {
        const value = read();
        return value ? "\n" + value + "\n" : "";
      }));
    }
    if (conclusionSection) {
      if (conclusionEnd === undefined) finishConclusion();
      const button = document.createElement("button");
      button.type = "button";
      button.className = "copy-conclusion";
      button.textContent = "Скопировать заключение";
      if (embolism || obstructionMissing) {
        const actions = document.createElement("div");
        actions.className = "conclusion-actions";
        actions.setAttribute("role", "group");
        actions.setAttribute("aria-label", "Копирование");
        actions.innerHTML = '<button type="button" class="copy">Скопировать протокол</button>';
        actions.append(button);
        conclusionSection.append(actions);
      } else conclusionSection.append(button);
    } else addAdditionalFindings();
    if (window.RH_ABDOMEN_GUIDES) window.RH_ABDOMEN_GUIDES.add(text, el);
    if (named["Рога"] && named["Череп"]) addEvansGuide(named["Рога"]);
    atlases.forEach(({ connectAtlas, targets }) => {
      const controls = targets?.split("/").map(name => atlasControl(name.trim())) || [];
      connectAtlas(controls.length <= 2 && controls.every(Boolean) ? controls : []);
    });
    if (mskt) el.addEventListener("input", updateMsktOpening);
    recalc();
    lists.forEach(f => f());
    tidy();
    function copyParts(section) {
      if (section === "conclusion" || section === true) return parts.slice(conclusionStart, conclusionEnd);
      if (section === "protocol" && conclusionHeading !== undefined) {
        return parts.slice(0, conclusionHeading).concat(parts.slice(conclusionEnd ?? parts.length));
      }
      return parts;
    }
    function formatText(text) {
      return text
        .split("\n").filter(l => !(l.includes(EMPTY) && !l.replace(/\u0000/g, "").trim())).join("\n")
        .replace(/\u0000/g, "")
        .replace(/×/g, "x")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n")
        .replace(/ +([.,;:])/g, "$1")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    return {
      // что осталось незаполненным в том тексте, который уйдёт при копировании (скрытые варианты {а|б} не считаются)
      missing: section => {
        missing = []; copyParts(section).forEach(p => p());
        const invalidDisc = section === "protocol" ? discScheme?.firstInvalid() : undefined;
        if (invalidDisc) missing.unshift(invalidDisc);
        if (strokeMissing) missing.push(...strokeMissing());
        if (embolism) missing.push(...embolism.missing());
        if (obstructionMissing) missing.push(...obstructionMissing());
        const byField = new Map();
        for (const issue of missing) {
          const previous = byField.get(issue.el);
          if (!previous || (issue.required && !previous.required)) byField.set(issue.el, issue);
        }
        missing = [];
        return [...byField.values()];
      },
      hasChanges: embolism && (() => embolism.hasChanges() || Boolean(textAreas.get("дополнительные находки")?.value)),
      text: section => {
        if (mskt) updateMsktOpening();
        return formatText(copyParts(section).map(p => p()).join(""));
      }
    };
  }
})();
