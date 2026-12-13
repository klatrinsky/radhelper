(function () {
  "use strict";

  const noBleeding = "Внутричерепное кровоизлияние не выявлено.";
  const mcaTerritories = "в бассейнах средних мозговых артерий";
  const noIschemia = "Ранние КТ-признаки ишемии " + mcaTerritories + " не выявлены.";
  const negativeConclusion = "Внутричерепное кровоизлияние и ранние КТ-признаки ишемии " + mcaTerritories + " не выявлены.";
  const sideOptions = '<option value="">Выберите сторону</option><option>справа</option><option>слева</option><option>с обеих сторон</option>';
  const locationSides = new Map([
    ["справа", "справа"], ["правой", "справа"], ["правого", "справа"], ["правом", "справа"],
    ["слева", "слева"], ["левой", "слева"], ["левого", "слева"], ["левом", "слева"]
  ]);
  const namedAspectsZones = [
    ["I", /^(?:островков(?:ая|ой) кор[аеы]|остров(?:ок|к[аеу]))$/u],
    ["C", /^головк[аеи] хвостатого ядра$/u],
    ["L", /^чечевицеобразн(?:ое ядро|ом ядре|ого ядра)$/u],
    ["IC", /^внутренн(?:яя капсула|ей капсул[еы])$/u]
  ];
  const corticalAspectsZones = {
    передн: ["M1", "M4"], латеральн: ["M2", "M5"], задн: ["M3", "M6"]
  };

  const structureFields = ["mass-effect", "midline", "ventricles", "cisterns"];
  const ventricularFindings = {
    dilated: "Желудочковая система расширена.",
    compressed: "Желудочковая система сдавлена."
  };
  const cisternFindings = {
    compressed: "Базальные цистерны сдавлены.",
    effaced: "Базальные цистерны не прослеживаются."
  };

  function aspectsZoneForLocation(location, side) {
    // Проверяем только однозначную локализацию. Сторону берём из поля формы.
    const words = location.toLowerCase().replace(/[.,;:]+$/, "").split(/\s+/);
    if (words.some(word => locationSides.has(word) && locationSides.get(word) !== side)) return;
    const region = words.filter(word => !locationSides.has(word)).join(" ")
      .replace(/^во? (?:области )?/u, "");
    const code = region.match(/^(?:зон[ае] )?([a-zмс]+\d?)(?: по aspects)?$/u)?.[1];
    if (code) return code.toUpperCase().replace("М", "M").replace("С", "C");
    const cortical = region.match(/^(передн|латеральн|задн)(?:ей|ой|яя|ая) корков(?:ой зоне|ая зона) (на уровне|выше) базальных ядер$/u);
    if (cortical) return corticalAspectsZones[cortical[1]][cortical[2] === "выше" ? 1 : 0];
    return namedAspectsZones.find(([, pattern]) => pattern.test(region))?.[0];
  }

  window.createStrokeTemplate = function (root, onChange) {
    root.className = "stroke-template";
    root.innerHTML = `
      <button class="stroke-quick" type="button" data-update-target="stroke-confirm-normal">Подтвердить норму по нативной КТ</button>
      <div class="stroke-fields">
        <label>Внутричерепное кровоизлияние
          <select class="fld" name="bleeding">
            <option value="">Не оценено</option><option value="no">Не выявлено</option><option value="yes">Выявлено</option>
          </select>
        </label>
        <label>Ранние КТ-признаки ишемии
          <select class="fld" name="ischemia">
            <option value="">Не оценены</option><option value="no">Не выявлены в бассейнах СМА</option>
            <option value="doubtful">Сомнительные изменения</option><option value="yes">Убедительные признаки</option>
          </select>
        </label>
      </div>
      <fieldset data-bleeding hidden>
        <legend>Кровоизлияние</legend>
        <div class="stroke-fields">
          <label>Тип кровоизлияния
            <select class="fld" name="type">
              <option value="">Выберите тип</option>
              <option>Внутримозговое кровоизлияние</option><option>Субарахноидальное кровоизлияние</option>
              <option>Внутрижелудочковое кровоизлияние</option><option>Субдуральная гематома</option>
              <option>Эпидуральная гематома</option><option>Внутричерепное кровоизлияние</option>
            </select>
          </label>
          <label>Сторона кровоизлияния
            <select class="fld" name="bleeding-side">${sideOptions}<option value="midline">Срединное / без стороны</option></select>
          </label>
          <label>Локализация кровоизлияния
            <input class="fld" name="bleeding-location" type="text" placeholder="Например, в лобной доле">
          </label>
          <label>Размеры, мм
            <input name="size" type="text" placeholder="Например, 18 x 12 x 10">
          </label>
          <label>Дополнительные характеристики
            <input name="notes" type="text" placeholder="Например, с перифокальным отёком">
          </label>
        </div>
      </fieldset>
      <fieldset data-ischemia hidden>
        <legend>Ишемические изменения</legend>
        <div class="stroke-fields">
          <label>Сторона ишемических изменений
            <select class="fld" name="ischemia-side">${sideOptions}<option value="midline">Срединное / без стороны</option></select>
          </label>
          <label>Локализация ишемических изменений
            <input class="fld" name="ischemia-location" type="text" list="stroke-locations" placeholder="Например, в островковой коре">
          </label>
          <label>Наблюдаемые признаки
            <input name="signs" type="text" list="stroke-signs" placeholder="Например, снижение плотности">
          </label>
        </div>
        <datalist id="stroke-locations">
          <option value="в бассейне средней мозговой артерии"></option>
          <option value="в бассейне передней мозговой артерии"></option>
          <option value="в бассейне задней мозговой артерии"></option>
          <option value="в вертебробазилярном бассейне"></option>
          <option value="в островковой коре"></option>
          <option value="в области базальных ядер"></option>
        </datalist>
        <datalist id="stroke-signs">
          <option value="снижение плотности"></option>
          <option value="сглаженность границы серого и белого вещества"></option>
          <option value="сглаженность борозд"></option>
        </datalist>
      </fieldset>
      <fieldset>
        <legend data-update-target="stroke-structures">Масс-эффект и внутричерепные структуры</legend>
        <div class="stroke-fields">
          <label>Масс-эффект
            <select class="fld" name="mass-effect">
              <option value="">Не оценено</option><option value="normal">Не выявлен</option><option value="present">Выявлен</option>
            </select>
          </label>
          <label>Срединные структуры
            <select class="fld" name="midline">
              <option value="">Не оценено</option><option value="normal">Не смещены</option>
              <option value="right">Смещены вправо</option><option value="left">Смещены влево</option>
            </select>
          </label>
          <label data-shift-distance hidden>Величина смещения, мм
            <input name="shift-mm" type="number" min="0" step="any" inputmode="decimal">
          </label>
          <label>Желудочковая система
            <select class="fld" name="ventricles">
              <option value="">Не оценено</option><option value="normal">Не расширена</option>
              <option value="dilated">Расширена</option><option value="compressed">Сдавлена</option>
            </select>
          </label>
          <label>Базальные цистерны
            <select class="fld" name="cisterns">
              <option value="">Не оценено</option><option value="normal">Не сдавлены</option>
              <option value="compressed">Сдавлены</option><option value="effaced">Не прослеживаются</option>
            </select>
          </label>
        </div>
      </fieldset>
      <details></details>`;

    const field = name => root.querySelector('[name="' + name + '"]');
    const value = name => field(name).value.trim().replace(/×/g, "x");
    const bleeding = field("bleeding");
    const ischemia = field("ischemia");
    const bleedingFields = root.querySelector("[data-bleeding]");
    const ischemiaFields = root.querySelector("[data-ischemia]");
    let normalStudyConfirmed = false;

    const aspects = window.createAspectsPicker(root.querySelector("details"), mark => {
      if (ischemia.value === "no" && (mark === "affected" || mark === "doubtful")) ischemia.value = "";
      refresh();
    });
    const locations = root.querySelector("#stroke-locations");
    locations.append(
      new Option("", "в головке хвостатого ядра"),
      new Option("", "в чечевицеобразном ядре"),
      new Option("", "во внутренней капсуле"),
      ...aspects.codes.map(code => new Option("", "в зоне " + code + " по ASPECTS"))
    );

    function location(kind) {
      const side = value(kind + "-side");
      return [value(kind + "-location"), side === "midline" ? "" : side].filter(Boolean).join(" ");
    }

    function appendStructures(description, conclusion) {
      const midline = value("midline");
      const shifted = midline === "right" || midline === "left";
      root.querySelector("[data-shift-distance]").hidden = !shifted;
      const ventricles = value("ventricles");
      const cisterns = value("cisterns");
      if (normalStudyConfirmed && bleeding.value === "no" && ischemia.value === "no" &&
          structureFields.every(name => value(name) === "normal")) {
        description.push("Срединные структуры не смещены. КТ-признаков объёмного образования и масс-эффекта не выявлено.",
          "Желудочковая система не расширена. Базальные цистерны прослеживаются, не сдавлены.");
        return;
      }

      const findings = [];
      if (value("mass-effect") === "present") findings.push("Выявлен масс-эффект.");
      if (shifted) {
        const direction = midline === "right" ? "вправо" : "влево";
        const mm = value("shift-mm");
        const distance = Number(mm) > 0 ? " на " + mm.replace(".", ",") + " мм" : "";
        findings.push("Срединные структуры смещены " + direction + distance + ".");
      }
      if (ventricularFindings[ventricles]) findings.push(ventricularFindings[ventricles]);
      if (cisternFindings[cisterns]) findings.push(cisternFindings[cisterns]);
      description.push(...findings);
      conclusion.push(...findings);

      if (midline === "normal") description.push("Срединные структуры не смещены.");
      const compression = ventricles === "compressed" || Boolean(cisternFindings[cisterns]);
      if (value("mass-effect") === "normal" && !shifted && !compression) {
        description.push("КТ-признаков масс-эффекта не выявлено.");
      }
      if (ventricles === "normal") description.push("Желудочковая система не расширена.");
      if (cisterns === "normal") description.push("Базальные цистерны прослеживаются, не сдавлены.");
    }

    function refresh() {
      bleedingFields.hidden = bleeding.value !== "yes";
      ischemiaFields.hidden = !["yes", "doubtful"].includes(ischemia.value);
      const description = [];
      const conclusion = [];
      const signs = ischemiaFields.hidden ? "" : value("signs").replace(/[.]+$/, "");

      if (bleeding.value === "yes") {
        const finding = [value("type") || "Внутричерепное кровоизлияние", location("bleeding")].filter(Boolean).join(" ");
        const size = value("size");
        const notes = value("notes").replace(/[.]+$/, "");
        description.push(finding + (size ? ", размеры " + size + " мм" : "") + (notes ? ", " + notes : "") + ".");
        conclusion.push(finding + ".");
      } else if (bleeding.value === "no") {
        description.push(noBleeding);
      }

      if (ischemia.value === "no") {
        description.push("Ранние КТ-признаки ишемии " + mcaTerritories + " не определяются.");
        conclusion.push(noIschemia);
      } else if (!ischemiaFields.hidden) {
        const where = location("ischemia");
        const label = ischemia.value === "doubtful" ? "Сомнительные ранние КТ-признаки ишемии" : "Ранние КТ-признаки ишемии";
        const finding = [label, where].filter(Boolean).join(" ");
        description.push(finding + (signs ? " (" + signs + ")" : "") + ".");
        conclusion.push(finding + ".");
      }

      if (bleeding.value === "no") conclusion.push(noBleeding);
      if (bleeding.value === "no" && ischemia.value === "no") conclusion.splice(0, conclusion.length, negativeConclusion);

      appendStructures(description, conclusion);

      for (const { side, score, affected } of aspects.scores()) {
        const unit = score === 1 ? "балл" : score >= 2 && score <= 4 ? "балла" : "баллов";
        const line = `ASPECTS ${side} — ${score} ${unit}`;
        const zones = affected.join(", ");
        description.push(zones ? `${line} (${zones}).` : `${line}.`);
        const finding = /гиподенсив|снижени[ея] плотности/i.test(signs)
          ? "гиподенсивных изменений" : "ранних ишемических изменений";
        const where = affected.length === 1 ? "в зоне" : "в зонах";
        conclusion.push(zones ? `МСКТ-признаки ${finding} ${where} ${zones} ${side} (${line}).` : `${line}.`);
      }
      const recommendations = aspects.updateGuidance(bleeding.value);
      onChange({ description: description.join("\n"), conclusion: conclusion.join("\n"), recommendations });
    }

    function setNegativeIschemia() {
      ischemia.value = "no";
      aspects.clearAbnormal();
    }

    root.querySelector(".stroke-quick").addEventListener("click", () => {
      normalStudyConfirmed = true;
      bleeding.value = "no";
      setNegativeIschemia();
      const structures = structureFields.map(field);
      for (const select of structures) select.value = "normal";
      field("shift-mm").value = "";
      for (const select of [bleeding, ischemia, ...structures]) select.classList.remove("miss");
      refresh();
    });
    root.addEventListener("input", event => {
      if (event.target === ischemia && ischemia.value === "no") setNegativeIschemia();
      if (!event.target.closest(".aspects-picker")) refresh();
    });
    refresh();

    function aspectsConflict() {
      if (ischemia.value !== "yes") return;
      const side = value("ischemia-side");
      if (!side || side === "midline") return;
      const zone = aspectsZoneForLocation(value("ischemia-location"), side);
      if (!zone) return;
      const conflicts = aspects.normalSides(zone).filter(normalSide => side === normalSide || side === "с обеих сторон");
      if (!conflicts.length) return;
      return {
        el: field("ischemia-location"),
        required: true,
        message: `Убедительные признаки ишемии противоречат отметке зоны ${zone} «Без изменений» ${conflicts.join(" и ")}. Проверьте локализацию и схему ASPECTS.`
      };
    }

    return () => {
      const conflict = aspectsConflict();
      if (conflict) return [conflict];
      const required = ["bleeding", "ischemia", ...structureFields];
      if (!bleedingFields.hidden) required.push("type", "bleeding-side", "bleeding-location");
      if (!ischemiaFields.hidden) required.push("ischemia-side", "ischemia-location");
      return required.filter(name => !value(name)).map(name => {
        const el = field(name);
        return { el, label: el.labels[0].firstChild.textContent.trim() };
      });
    };
  };
})();
