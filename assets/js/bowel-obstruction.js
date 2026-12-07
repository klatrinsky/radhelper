(function () {
  "use strict";

  const { parsePositiveLength } = window.RH_CALCULATORS;
  const segments = [
    ["small", "Тонкая кишка", "петель тонкой кишки"],
    ["duodenum", "Двенадцатиперстная кишка", "двенадцатиперстной кишки"],
    ["jejunum", "Тощая кишка", "петель тощей кишки"],
    ["ileum", "Подвздошная кишка", "петель подвздошной кишки"],
    ["colon", "Толстая кишка", "толстой кишки"],
    ["cecum", "Слепая кишка", "слепой кишки"],
    ["ascending", "Восходящая ободочная кишка", "восходящей ободочной кишки"],
    ["transverse", "Поперечная ободочная кишка", "поперечной ободочной кишки"],
    ["descending", "Нисходящая ободочная кишка", "нисходящей ободочной кишки"],
    ["sigmoid", "Сигмовидная кишка", "сигмовидной кишки"],
    ["rectum", "Прямая кишка", "прямой кишки"],
    ["both", "Тонкая и толстая кишка", "тонкой и толстой кишки"]
  ];
  const causes = [
    ["adhesion", "Спаечный процесс"], ["external-hernia", "Наружная грыжа"],
    ["internal-hernia", "Внутренняя грыжа"], ["tumor", "Опухолевое сужение"],
    ["volvulus", "Заворот"], ["intussusception", "Инвагинация"],
    ["stricture", "Неопухолевая стриктура"], ["intraluminal", "Внутрипросветная обтурация"]
  ];
  const presence = [["", "Не оценено"], ["no", "Не выявлено"], ["yes", "Выявлено"]];
  const nativeLimitation = "Оценка ишемии ограничена нативной методикой: контрастное усиление стенки кишки не оценено.";
  const nativeSuspicion = "КТ-картина подозрительна на ишемию кишечника по нативным признакам. Контрастное усиление стенки кишки не оценено.";

  function select(label, name, options) {
    return '<label>' + label + '<select class="fld" name="' + name + '">' +
      options.map(([value, title]) => '<option value="' + value + '">' + title + '</option>').join("") +
      '</select></label>';
  }

  function finding(label, text) {
    return '<label><input type="checkbox" data-bowel-finding="' + text + '"> ' + label + '</label>';
  }

  window.createBowelObstructionTemplate = function (root, onChange) {
    root.className = "bowel-obstruction";
    root.innerHTML = `
      <div class="bowel-fields">
        ${select("Методика", "method", [["native", "Без внутривенного контрастирования"], ["contrast", "С внутривенным контрастированием"]])}
      </div>
      <fieldset>
        <legend>Уровень и причина</legend>
        <div class="bowel-fields">
          ${select("Оценка непроходимости", "diagnosis", [["", "Не выбрана"], ["yes", "Механическая непроходимость"], ["suspected", "Подозрение на механическую непроходимость"]])}
          ${select("Расширенный отдел кишечника", "segment", [["", "Не указан"], ...segments])}
          <label>Максимальный диаметр расширенных петель, мм
            <input class="fld" type="text" name="diameter" inputmode="decimal" autocomplete="off">
            <small data-diameter-error hidden>Введите положительное число в мм.</small>
          </label>
          ${select("Переходная зона", "transition", [["", "Не оценена"], ["none", "Не определяется"], ["one", "Одна"], ["two", "Две"]])}
          <label hidden>Локализация первой переходной зоны
            <input class="fld" type="text" name="first-transition" autocomplete="off">
          </label>
          <label hidden>Локализация второй переходной зоны
            <input class="fld" type="text" name="second-transition" autocomplete="off">
          </label>
          ${select("Предполагаемая причина", "cause", [["", "Не оценена"], ["unknown", "Не установлена"], ...causes, ["other", "Другая"]])}
          <label hidden>Уточнение причины
            <input class="fld" type="text" name="cause-detail" autocomplete="off">
          </label>
        </div>
      </fieldset>
      <fieldset class="bowel-checks">
        <legend>Замкнутая петля и брыжейка</legend>
        ${finding("Непроходимость по типу замкнутой петли", "КТ-признаки непроходимости по типу замкнутой петли.")}
        ${finding("С- или U-образная расширенная петля", "С- или U-образная конфигурация расширенной петли кишечника.")}
        ${finding("Схождение брыжеечных сосудов", "Схождение брыжеечных сосудов к зоне обструкции.")}
        ${finding("Завихрение брыжеечных сосудов", "Завихрение брыжеечных сосудов.")}
        ${finding("Отёк брыжейки", "Отёк брыжейки.")}
        ${finding("Полнокровие сосудов брыжейки", "Полнокровие сосудов брыжейки.")}
      </fieldset>
      <fieldset>
        <legend>Стенка кишки, газ и жидкость</legend>
        <div class="bowel-fields">
          ${select("Оценка ишемии", "ischemia", [["", "Не выбрана"], ["suspected", "Подозрение на ишемию кишечника"], ["limited", "Оценка ограничена"]])}
          ${select("Контрастное усиление стенки кишки", "enhancement", [["", "Не оценено"], ["normal", "Сохранено"], ["reduced", "Снижено"], ["absent", "Отсутствует"]])}
          ${select("Пневматоз кишечника", "pneumatosis", presence)}
          ${select("Свободный газ", "gas", presence)}
          ${select("Свободная жидкость", "fluid", presence)}
          <label hidden>Локализация свободного газа
            <input class="fld" type="text" name="gas-detail" autocomplete="off">
          </label>
          <label hidden>Локализация и количество свободной жидкости
            <input class="fld" type="text" name="fluid-detail" autocomplete="off">
          </label>
        </div>
        <div class="bowel-checks">
          ${finding("Утолщение стенки кишки", "Утолщение стенки кишки.")}
          ${finding("Повышенная плотность стенки на нативных изображениях", "Повышенная плотность стенки кишки на нативных изображениях.")}
          ${finding("Газ в портомезентериальных венах", "Газ в портомезентериальных венах.")}
        </div>
      </fieldset>
      <fieldset class="bowel-checks" data-bowel-review data-update-target="findings-review" hidden>
        <legend>Проверка сочетаний перед копированием</legend>
        <ul id="bowel-review-warnings" aria-live="polite"></ul>
        <label><input type="checkbox" aria-describedby="bowel-review-warnings"> Подтверждаю выбранные сочетания</label>
      </fieldset>`;
    const fields = Object.fromEntries([...root.querySelectorAll("[name]")].map(input => [input.name, input]));
    const read = name => fields[name].value.trim();
    const diameterError = root.querySelector("[data-diameter-error]");
    const review = root.querySelector("[data-bowel-review]");
    const warningList = review.querySelector("ul");
    const confirmed = review.querySelector("input");
    let previousWarnings = "";
    let missing = [];

    function showField(name, visible) {
      fields[name].closest("label").hidden = !visible;
      fields[name].disabled = !visible;
    }

    function reviewFindings(warnings) {
      const currentWarnings = warnings.join("\n");
      if (currentWarnings !== previousWarnings) {
        previousWarnings = currentWarnings;
        confirmed.checked = false;
        confirmed.classList.remove("miss");
        review.hidden = !warnings.length;
        warningList.replaceChildren(...warnings.map(text => {
          const item = document.createElement("li");
          item.textContent = text;
          return item;
        }));
      }
      if (warnings.length && !confirmed.checked) {
        missing.push({ label: "Подтверждение выбранных сочетаний", el: confirmed, required: true });
      }
    }

    function refresh() {
      missing = [];
      const native = read("method") === "native";
      const diagnosis = read("diagnosis");
      const transition = read("transition");
      const cause = read("cause");
      const enhancement = native ? "" : read("enhancement");
      const ischemia = read("ischemia");
      showField("enhancement", !native);
      showField("first-transition", transition === "one" || transition === "two");
      showField("second-transition", transition === "two");
      showField("cause-detail", Boolean(cause && cause !== "unknown"));
      showField("gas-detail", read("gas") === "yes");
      showField("fluid-detail", read("fluid") === "yes");

      const description = [native ? "Исследование выполнено без внутривенного контрастирования." :
        "Исследование выполнено с внутривенным контрастированием."];
      const conclusion = [];
      const both = text => {
        description.push(text);
        conclusion.push(text);
      };
      if (diagnosis === "yes") conclusion.push("КТ-признаки механической кишечной непроходимости.");
      if (diagnosis === "suspected") conclusion.push("КТ-картина подозрительна на механическую кишечную непроходимость.");

      const rawDiameter = read("diameter");
      const validDiameter = parsePositiveLength(rawDiameter) !== undefined;
      const invalid = Boolean(rawDiameter && !validDiameter);
      diameterError.hidden = !invalid;
      fields.diameter.setAttribute("aria-invalid", String(invalid));
      if (invalid) missing.push({ label: "Максимальный диаметр расширенных петель, мм", el: fields.diameter, required: true });
      const segment = segments.find(([value]) => value === read("segment"));
      const diameter = validDiameter ? " до " + rawDiameter.replace(/^\+/, "").replace(".", ",") + " мм" : "";
      if (segment || diameter) both("Расширение " + (segment?.[2] || "петель кишечника") + diameter + ".");

      const first = read("first-transition");
      const second = read("second-transition");
      if (transition === "none") description.push("Переходная зона не определяется.");
      if (transition === "one") both(first ? "Переходная зона — " + first + "." : "Определяется одна переходная зона.");
      if (transition === "two") {
        const locations = [first && "первая — " + first, second && "вторая — " + second].filter(Boolean).join(", ");
        both("Определяются две переходные зоны" + (locations ? " (" + locations + ")" : "") + ".");
      }

      const causeDetail = read("cause-detail");
      if (cause === "unknown") both("Причина непроходимости по данным КТ не установлена.");
      if (cause === "other") {
        if (causeDetail) both("Предполагаемая причина — " + causeDetail + ".");
        else missing.push({ label: "Уточнение причины", el: fields["cause-detail"], required: true });
      }
      const selectedCause = causes.find(([value]) => value === cause);
      if (selectedCause) {
        both("Предполагаемая причина — " + selectedCause[1].toLowerCase() +
          (causeDetail ? " (" + causeDetail + ")" : "") + ".");
      }

      root.querySelectorAll("[data-bowel-finding]:checked").forEach(input => both(input.dataset.bowelFinding));
      if (enhancement === "normal") description.push("Контрастное усиление стенки кишки сохранено.");
      if (enhancement === "reduced") both("Снижено контрастное усиление стенки кишки.");
      if (enhancement === "absent") both("Отсутствует контрастное усиление стенки кишки.");
      for (const [name, positive, negative] of [
        ["pneumatosis", "Пневматоз кишечника", "Пневматоза кишечника не выявлено."],
        ["gas", "Свободный газ", "Свободного газа не выявлено."],
        ["fluid", "Свободная жидкость", "Свободной жидкости не выявлено."]
      ]) {
        if (read(name) === "no") description.push(negative);
        if (read(name) === "yes") {
          const detail = fields[name + "-detail"]?.value.trim();
          both(positive + (detail ? " (" + detail + ")" : "") + ".");
        }
      }
      if (native) both(ischemia === "suspected" ? nativeSuspicion : nativeLimitation);
      else if (ischemia === "suspected") both("КТ-картина подозрительна на ишемию кишечника.");
      else if (ischemia === "limited") both("Оценка ишемии кишечника ограничена.");

      const warnings = [];
      if (diagnosis === "yes" && transition === "none") {
        warnings.push("Выбрана механическая непроходимость, переходная зона не определяется. Проверьте основания для заключения.");
      }
      if (enhancement === "normal" && ischemia === "suspected") {
        warnings.push("Усиление стенки сохранено. Проверьте, какие другие признаки обосновывают подозрение на ишемию.");
      }
      if (enhancement === "normal" && ischemia === "limited") {
        warnings.push("Усиление стенки сохранено. Проверьте основания для ограничения оценки ишемии.");
      }
      if (native && ischemia === "suspected") {
        warnings.push("Выбрано подозрение на ишемию при нативной КТ. Проверьте признаки, на которых основано подозрение.");
      }
      reviewFindings(warnings);
      onChange({ description: description.join("\n"), conclusion: conclusion.join("\n") });
    }

    root.addEventListener("input", refresh);
    refresh();
    return () => missing;
  };
})();
