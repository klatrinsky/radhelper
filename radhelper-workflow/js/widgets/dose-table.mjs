import { validDlp, validDoseValue, effectiveDose, decDose, dec, totalDlpLabel, enteredDlpLabel } from "../calculators/dose.mjs";

export function setupTableDose(el, settings) {
  const { regions: REGIONS, studies: STUDIES, guideline: SRC, ctaLegsSource: SRC_CTA, handSource: SRC_HAND,
    defaultRegion, maxDLP, recordedPhantoms } = settings;
  const ALL = STUDIES.flatMap(([g, list]) => list.map(([name, r]) => ({ id: g + "|" + name, name, r: REGIONS[r] })));
  const esc = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  const phantoms = [...new Set(Object.values(REGIONS).map(region => region.ph))].join(" / ");
  const localReferences = SRC_CTA && SRC_HAND;

  el.innerHTML =
    '<div class="w-label">' + (recordedPhantoms ? 'Добавьте по строке на каждую серию из отчёта.'
      : 'По строке на каждое сканирование. Сверьте фантом с отчётом.') + '</div>' +
    '<div class="w-rows"></div>' +
    '<button type="button" class="w-add">+ ещё сканирование</button>' +
    '<div class="w-out" aria-live="polite"></div>' +
    '<div class="w-sum"></div>' +
    '<details><summary>Подсказки</summary><div class="w-rule">Фантом в скобках должен совпадать с протоколом дозы на аппарате (' + esc(phantoms) + '). ' +
      'Не совпадает — эта таблица не подходит, сообщите врачу. ' +
      (localReferences ? 'Позвоночника в таблице МУ нет — отдел считается по области, которую захватывает скан.<br>' : '') +
      'Основной источник: <a href="' + SRC + '" target="_blank" rel="noopener">МУ 2.6.1.2944-11 (ред. 2019), таблица 6.1, взрослые</a>. ' +
      (localReferences ? 'Для КТА ног с захватом аорты и таза и для кисти в МУ нет отдельного коэффициента: ' +
      '<a href="' + SRC_CTA + '" target="_blank" rel="noopener">КТА ног (Radiology, 2014)</a>, ' +
      '<a href="' + SRC_HAND + '" target="_blank" rel="noopener">КТ кисти (J. Clin. Med., 2020)</a>. ' +
      'Эти значения — ориентировочная оценка эффективной дозы, а не нормативный коэффициент МУ.' :
      'Для серий с разным охватом выбирайте область по каждой серии. При другом охвате согласуйте расчёт.') + '</div></details>';

  const rows = el.querySelector(".w-rows"), out = el.querySelector(".w-out"), sum = el.querySelector(".w-sum");
  let n = 0;

  function addRow(initialStudy = "") {
    const id = "w-dlp-" + (++n);
    const r = document.createElement("div");
    r.className = "w-row";
    if (recordedPhantoms) r.classList.add("w-row-with-ctdi");
    r.innerHTML =
      '<select class="w-input w-sel" aria-label="Исследование">' +
        '<option value="">Что сканировали…</option>' +
        STUDIES.map(([g, list]) => '<optgroup label="' + esc(g) + '">' +
          list.map(([name, r]) => {
            const label = REGIONS[r].short || name;
            const phantomLabel = recordedPhantoms ? "" : " (" + REGIONS[r].ph + ")";
            return '<option value="' + esc(g + "|" + name) + '">' + esc(label + phantomLabel) + "</option>";
          }).join("") +
          "</optgroup>").join("") +
      "</select>" +
      (recordedPhantoms ? `<label class="w-field">Фантом из отчёта
        <select class="w-input w-phantom"><option value="">Выберите</option>
          ${recordedPhantoms.map(phantom => `<option value="${esc(phantom)}">${esc(phantom)} см</option>`).join("")}
        </select></label>
        <label class="w-field">CTDIvol, мГр
          <input class="w-input w-ctdi" type="text" inputmode="decimal" autocomplete="off">
        </label>
        <label class="w-field">DLP, мГр·см
          <input class="w-input w-dlp" type="text" inputmode="decimal" autocomplete="off">
        </label>` :
        '<input id="' + id + '" class="w-input w-dlp" type="text" inputmode="decimal" autocomplete="off" placeholder="DLP" aria-label="DLP, мГр·см">' +
        '<span class="w-unit">мГр·см</span>') +
      '<button type="button" class="w-del" aria-label="Убрать строку">×</button>';
    const select = r.querySelector(".w-sel");
    select.value = initialStudy;
    select.addEventListener("change", show);
    r.querySelector(".w-phantom")?.addEventListener("change", show);
    r.querySelector(".w-ctdi")?.addEventListener("input", show);
    r.querySelector(".w-dlp").addEventListener("input", show);
    r.querySelector(".w-del").addEventListener("click", () => { r.remove(); show(); });
    rows.appendChild(r);
    show();
  }

  function show() {
    const list = Array.from(rows.querySelectorAll(".w-row"));
    list.forEach(r => { r.querySelector(".w-del").hidden = list.length < 2; });
    out.classList.remove("bad");
    sum.innerHTML = "";
    let total = 0, totalDlp = 0, err = "", incomplete = false;
    const used = [], notices = new Set();
    const invalidValue = "Проверьте DLP: нужно число в мГр·см";
    list.forEach(r => {
      const select = r.querySelector(".w-sel");
      const input = r.querySelector(".w-dlp");
      const phantom = r.querySelector(".w-phantom");
      const ctdiInput = r.querySelector(".w-ctdi");
      const st = ALL.find(x => x.id === select.value), reg = st && st.r;
      const raw = input.value.trim().replace(",", ".");
      const ctdi = ctdiInput?.value.trim().replace(",", ".");
      const invalid = Boolean(raw) && !validDlp(raw, maxDLP);
      const invalidCtdi = Boolean(ctdi) && !validDoseValue(ctdi);
      const hasDose = Boolean(raw || ctdi);
      const mismatchedPhantom = Boolean(phantom && reg && hasDose && phantom.value !== reg.ph);
      input.setAttribute("aria-invalid", String(invalid));
      select.setAttribute("aria-invalid", String(hasDose && !reg));
      ctdiInput?.setAttribute("aria-invalid", String(invalidCtdi));
      phantom?.setAttribute("aria-invalid", String(mismatchedPhantom));
      if (!reg && !hasDose && !phantom?.value) { incomplete = true; return; }
      if (invalid) { err = invalidValue; return; }
      if (invalidCtdi) { err ||= "Проверьте CTDIvol: нужно положительное число в мГр."; return; }
      if (!reg) { err ||= "выберите исследование"; return; }
      if (mismatchedPhantom) {
        err ||= phantom.value ? "Для этого охвата и фантома коэффициент не задан. Согласуйте расчёт."
          : "Выберите фантом по отчёту о дозе.";
        return;
      }
      if (!raw) { err ||= "введите DLP"; return; }
      const e = effectiveDose(+raw, reg.k);
      total += e;
      totalDlp += Number(raw);
      const ctdiLabel = ctdi ? " · CTDIvol " + enteredDlpLabel(ctdi) + " мГр" : "";
      used.push(st.name + " → " + reg.name + ": " + enteredDlpLabel(raw) + " · " + dec(reg.k, reg.digits) + " = " + decDose(e) + " мЗв" + ctdiLabel);
      if (reg.note) notices.add(reg.note);
    });
    if (err === invalidValue) { out.classList.add("bad"); out.innerHTML = '<span class="w-hint">' + err + "</span>"; return; }
    if (!used.length || err) { out.innerHTML = '<span class="w-num">—</span><span class="w-hint">' + (err || "выберите исследование и введите DLP") + "</span>"; return; }
    const effective = decDose(total);
    const dlp = totalDlpLabel(totalDlp);
    out.innerHTML = '<span class="w-num">' + effective + ' мЗв</span><span class="w-hint">DLP ' + dlp + ' мГр·см</span>';
    if (incomplete) out.insertAdjacentHTML("beforeend", "<p>Неполная сумма. Заполните или уберите пустые строки.</p>");
    sum.innerHTML = used.map(t => '<div class="w-line w-small">' + t + "</div>").join("") +
      Array.from(notices).map(t => '<div class="w-rule"><strong>Важно.</strong> ' + t + "</div>").join("");
  }

  el.querySelector(".w-add").addEventListener("click", () => addRow());
  addRow(ALL.find(study => study.r === REGIONS[defaultRegion]).id);
  window.addEventListener("pageshow", show);
}
