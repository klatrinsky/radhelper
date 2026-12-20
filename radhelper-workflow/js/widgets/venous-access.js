// Общий интерфейс для LabHelper и Workflow.
(() => {
  "use strict";

  const sites = {
    elbow: "Локтевая ямка",
    forearm: "Крупная вена предплечья",
    hand: "Кисть / запястье",
    other: "Другая локализация"
  };
  const note = "Перед введением проверьте проходимость венозного доступа и ограничения производителя катетера. " +
    "При сомнительном доступе контрастирование не начинать. При боли, отёке или подозрении на экстравазацию немедленно прекратите введение.";

  function ordinaryTargets({ targetFlows }) {
    return [
      { title: "Рутинное контрастирование", flow: targetFlows.routine },
      { title: "Многофазное контрастирование с артериальной фазой", flow: targetFlows.arterial }
    ];
  }

  function methodology({ standardFlowRange, accessThresholds, excludedGauges, formatMeasure }, compact) {
    const flows = standardFlowRange.map(formatMeasure).join("–");
    const thresholds = Object.entries(accessThresholds).flatMap(([gauge, locations]) =>
      Object.entries(locations).map(([site, [green, yellow]]) => {
        const agreement = yellow > green ? `, жёлтый свыше ${formatMeasure(green)} до ${formatMeasure(yellow)} мл/с` : "";
        return `<li>${gauge}, ${sites[site].toLowerCase()} — зелёный до ${formatMeasure(green)} мл/с${agreement}, красный свыше ${formatMeasure(yellow)} мл/с.</li>`;
      })).join("");
    return `
      ${compact ? "" : `<p class="venous-note">${note}</p>`}
      <details>
        <summary>Методика и источники</summary>
        <p>Штатный диапазон ${flows} мл/с для РКП и физраствора и матрица совместимости — консервативная авторская адаптация для взрослой гериатрической практики. Схема и матрица не прошли самостоятельную клиническую валидацию. Другие скорости в клинической практике могут применяться по решению врача.</p>
        <p>Венозный доступ подбирают под протокол исследования. Зелёный статус отражает соответствие местной методике. Ограничения производителя катетера и всех элементов системы имеют приоритет.</p>
        <p>Пороги статусов для штатных скоростей. На границе действует указанный статус, промежуточную скорость сравнивают с порогами напрямую.</p>
        <ul>${thresholds}<li>${excludedGauges.join(" и ")} в любой локализации, а также любой периферический катетер в кисти или запястье — красный статус.</li></ul>
        <p>Источники</p>
        <ul>
          <li>Проверка проходимости и выбор места доступа. <a href="https://www.acr.org/clinical-resources/clinical-tools-and-reference/contrast-manual">ACR Manual on Contrast Media</a></li>
          <li>Повышенный риск экстравазации на кисти и запястье, выбор катетера и прекращение введения при подозрении на экстравазацию. <a href="https://doi.org/10.1007/s00330-021-08433-4">Roditi и соавт., ESUR, 2022</a></li>
          <li>Выбор периферического доступа и проверка его проходимости. <a href="https://radiology.ucsf.edu/patient-care/patient-safety/ct-and-x-ray-contrast-guidelines/vascular-access-and-use-central-lines-and-ports-adults">UCSF Vascular Access Guidelines</a></li>
          <li>Оценка осуществимости инъекций через изученные катетеры 20G и 22G. Работа не валидирует локальную матрицу. <a href="https://pubmed.ncbi.nlm.nih.gov/19280548/">Schwab и соавт., 2009</a></li>
          <li>Пример параметров двухфазной КТ поджелудочной железы. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11203077/">PACT-UK, таблица 2</a></li>
          <li>Зависимость усиления лёгочных артерий от концентрации и скорости введения йода. Консенсус предусматривает 5 мл/с в отдельных сценариях, локальный потолок указан выше. <a href="https://doi.org/10.1148/radiol.243833">Консенсус по КТА лёгочных артерий, 2025</a></li>
        </ul>
      </details>`;
  }

  const compatible = "Венозный доступ соответствует протокольному ориентиру.";
  const incompatible = "Венозный доступ не соответствует штатному протоколу.";
  const replaceAccess = "Обеспечьте подходящий венозный доступ или обратитесь к врачу.";
  const guidance = {
    "select-access": ["Венозный доступ не оценён", "Выберите катетер и место установки."],
    "missing-flow": ["Венозный доступ не оценён", "Заполните параметры исследования, чтобы получить скорость введения."],
    individual: ["Требуется индивидуальная оценка доступа", "Уточните тип катетера, проверьте ограничения производителя и обратитесь к врачу до введения."],
    "outside-standard": ["Скорость вне штатного диапазона", "Согласуйте параметры с врачом до введения."],
    incompatible: [incompatible, replaceAccess],
    agreement: ["Повышенная нагрузка на венозный доступ.", "Согласуйте введение с врачом."],
    working: [compatible, ""]
  };

  function mount(container, core, targets = []) {
    const { accessGauges, assessVenousAccess, formatMeasure } = core;
    container.classList.add("venous-access");
    container.innerHTML = `
      <fieldset>
        <legend>Катетер</legend>
        <div class="venous-gauges">
          ${accessGauges.map(gauge => `<button type="button" class="pick" data-catheter="${gauge}" aria-pressed="false">${gauge}</button>`).join("")}
        </div>
      </fieldset>
      <label class="venous-location" hidden>Место установки
        <select aria-label="Место установки">
          <option value="">Выберите</option>
          ${Object.entries(sites).map(([id, label]) => `<option value="${id}">${label}</option>`).join("")}
        </select>
      </label>
      <div class="venous-feedback" aria-live="polite">
        <div class="venous-results"></div>
        <p class="venous-hand" hidden>Кисть / запястье — повышенный риск экстравазации. Согласуйте доступ с врачом до введения.</p>
      </div>
      ${methodology(core, container.hasAttribute("data-compact"))}`;

    const location = container.querySelector(".venous-location");
    const siteField = location.querySelector("select");
    const hand = container.querySelector(".venous-hand");
    const results = container.querySelector(".venous-results");
    const buttons = [...container.querySelectorAll("[data-catheter]")];
    let catheter = "";

    function update() {
      const site = siteField.value;
      location.hidden = !catheter;
      hand.hidden = site !== "hand";
      const rows = targets.map(({ title, flow }) => {
        const { status, reason, preferred } = assessVenousAccess(flow, { catheter, site });
        let speed = flow ? formatMeasure(flow) : "";
        if (speed) {
          const rounded = Number(speed.replace(/\s/g, "").replace(",", "."));
          if (rounded !== flow && assessVenousAccess(rounded, { catheter, site }).reason !== reason) {
            speed = String(flow).replace(".", ",");
          }
        }
        const [heading, instruction] = guidance[reason];
        const text = [
          instruction,
          preferred ? `Предпочтительно: катетер ${preferred.gauge}, ${sites[preferred.site].toLowerCase()}.` : ""
        ].filter(Boolean);
        const row = container.ownerDocument.createElement("div");
        row.className = "venous-result";
        row.dataset.status = status;
        const protocol = container.ownerDocument.createElement("b");
        protocol.textContent = [title, speed ? speed + " мл/с" : ""].filter(Boolean).join(" · ");
        const statusLabel = container.ownerDocument.createElement("strong");
        statusLabel.textContent = heading;
        row.append(protocol, statusLabel);
        for (const line of text) {
          const paragraph = container.ownerDocument.createElement("p");
          paragraph.textContent = line;
          row.append(paragraph);
        }
        return row;
      });
      if (rows.map(row => row.outerHTML).join("") !== results.innerHTML) results.replaceChildren(...rows);
    }

    buttons.forEach(button => button.addEventListener("click", () => {
      catheter = button.dataset.catheter;
      buttons.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
      update();
    }));
    siteField.addEventListener("change", update);
    update();
    return next => {
      targets = next;
      update();
    };
  }

  globalThis.RH_VENOUS_ACCESS = Object.freeze({ mount, methodology, ordinaryTargets });
})();
