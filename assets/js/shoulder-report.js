(function () {
  "use strict";

  const projections = {
    direct: ["Прямая", "в прямой проекции"],
    oblique: ["Косая", "в косой проекции"],
    multiple: ["Мультипозиционные проекции", "в мультипозиционных проекциях"]
  };

  const fractureSites = {
    head: ["Головка плечевой кости", "головки {side} плечевой кости"],
    anatomical: ["Анатомическая шейка", "анатомической шейки {side} плечевой кости"],
    surgical: ["Хирургическая шейка", "хирургической шейки {side} плечевой кости"],
    greater: ["Большой бугорок", "большого бугорка {side} плечевой кости"],
    lesser: ["Малый бугорок", "малого бугорка {side} плечевой кости"],
    glenoid: ["Суставная впадина лопатки", "суставной впадины {side} лопатки"],
    scapularNeck: ["Шейка лопатки", "шейки {side} лопатки"],
    body: ["Тело лопатки", "тела {side} лопатки"],
    acromion: ["Акромион", "акромиона {side} лопатки"],
    coracoid: ["Клювовидный отросток", "клювовидного отростка {side} лопатки"],
    clavicle: ["Акромиальный конец ключицы", "акромиального конца {side} ключицы"],
    other: ["Другая локализация"]
  };

  const directions = {
    anterior: ["Переднее", "кпереди", "передний"],
    posterior: ["Заднее", "кзади", "задний"],
    inferior: ["Нижнее", "книзу", "нижний"],
    superior: ["Верхнее", "кверху", "верхний"],
    combined: ["Комбинированное", "в нескольких направлениях"],
    other: ["Другое"],
    unspecified: ["Не уточнено"]
  };

  const surfaces = {
    head: "головки плечевой кости",
    glenoid: "суставной впадины лопатки",
    both: "обеих суставных поверхностей"
  };

  function sentence(text) {
    return /[.!?]$/.test(text) ? text : text + ".";
  }

  function limitation(subject, reason) {
    return sentence(`Оценка ${subject} ограничена${reason ? " (" + reason + ")" : ""}`);
  }

  function jointAlignment(fields, side, description, conclusion, limits) {
    if (fields.alignment === "normal") {
      description.push("Суставные поверхности головки плечевой кости и суставной впадины лопатки конгруэнтны.");
    }
    if (fields.alignment === "limited") {
      limits.push(limitation("суставных взаимоотношений плечевого сустава", fields.alignmentReason));
      description.push(limits.at(-1));
    }
    if (!["subluxation", "dislocation"].includes(fields.alignment)) return;
    const subluxation = fields.alignment === "subluxation";
    const direction = fields.direction === "other" ? fields.otherDirection : directions[fields.direction]?.[1];
    const shift = direction ? " " + direction : "";
    const head = `головки ${side.bone} плечевой кости`;
    const qualifier = directions[fields.direction]?.[2];
    if (subluxation) {
      description.push(`Головка плечевой кости частично смещена${shift} относительно суставной впадины лопатки. Конгруэнтность суставных поверхностей нарушена.`);
      conclusion.push(qualifier
        ? `Рентгенологические признаки ${qualifier.slice(0, -2)}его подвывиха ${head}.`
        : `Рентгенологические признаки подвывиха ${head}.`);
    } else {
      description.push(`Головка плечевой кости смещена${shift} за пределы суставной впадины лопатки. Суставные поверхности разобщены.`);
      const label = qualifier ? qualifier[0].toUpperCase() + qualifier.slice(1) + " вывих" : "Вывих";
      conclusion.push(sentence(`${label} ${head}${fields.direction === "other" && direction ? " (" + direction + ")" : ""}`));
    }
  }

  function describeFracture(fields, side, description, conclusion) {
    const site = fields.site === "other" ? fields.otherSite : fractureSites[fields.site]?.[1]?.replace("{side}", side.bone);
    if (!site) return;
    if (fields.result === "suspected") {
      description.push(`В области ${site} определяются изменения, подозрительные на перелом.`);
      conclusion.push(`Рентгенологическое подозрение на перелом ${site}.`);
      return;
    }
    description.push(`Определяется перелом ${site}.`);
    let displacement = "";
    if (fields.displacement === "none") {
      description.push("Без видимого смещения отломков.");
      displacement = " без видимого смещения отломков";
    }
    if (fields.displacement === "present") {
      const details = [fields.fragmentDirection, fields.fragmentDistance && fields.fragmentDistance + " мм"].filter(Boolean);
      description.push(`Со смещением отломков${details.length ? " (" + details.join(", ") + ")" : ""}.`);
      displacement = " со смещением отломков";
    }
    if (fields.displacement === "limited") description.push("Смещение отломков достоверно не оценивается.");
    if (fields.comminuted) description.push("Перелом многооскольчатый.");
    if (fields.articular) description.push("Линия перелома распространяется на суставную поверхность.");
    conclusion.push(`Перелом ${site}${displacement}.`);
  }

  function build(fields, fractures) {
    const side = fields.side === "left"
      ? { joint: "левого", bone: "левой", locative: "левом", where: "слева" }
      : { joint: "правого", bone: "правой", locative: "правом", where: "справа" };
    const description = [], conclusion = [], limits = [], arthrosis = [];
    const views = Object.keys(projections).filter(key => fields[key]).map(key => projections[key][1]);
    if (fields.side && views.length) {
      const last = views.pop();
      const names = views.length ? views.join(", ") + " и " + last : last;
      description.push(`Рентгенография ${side.joint} плечевого сустава выполнена ${names}.`);
    }

    jointAlignment(fields, side, description, conclusion, limits);
    const jointSpace = {
      normal: "не сужена", narrowed: "сужена", uneven: "неравномерно сужена",
      severe: "резко сужена", limited: "достоверно не оценивается"
    };
    if (fields.degeneration === "normal") {
      if (fields.alignment !== "dislocation") description.push("Суставная щель плечевого сустава не сужена.");
      description.push("Краевых костных разрастаний, субхондрального склероза и кистовидной перестройки не выявлено.");
    }
    if (fields.degeneration === "signs") {
      if (fields.alignment !== "dislocation" && fields.jointSpace) {
        const line = `Суставная щель плечевого сустава ${jointSpace[fields.jointSpace]}.`;
        description.push(line);
        if (fields.jointSpace === "limited") limits.push(line);
      }
      if (fields.osteophytes) description.push(`Краевые костные разрастания ${surfaces[fields.osteophytes]}.`);
      if (fields.sclerosis) description.push("Субхондральный склероз суставных поверхностей.");
      if (fields.cysts) description.push("Кистовидная перестройка субхондральных отделов.");
      if (fields.deformity) description.push(`Деформация ${surfaces[fields.deformity]}.`);
      if (fields.degenerationNotes) description.push(sentence(fields.degenerationNotes));
      if (fields.arthrosis) arthrosis.push(`Рентгенологические признаки остеоартроза ${side.joint} плечевого сустава.`);
    }
    if (fields.degeneration === "limited") {
      const subject = fields.alignment === "dislocation" ? "дегенеративных изменений плечевого сустава" : "суставной щели и суставных поверхностей плечевого сустава";
      const line = limitation(subject, fields.degenerationReason);
      description.push(line);
      limits.push(line);
    }

    if (fields.fractures === "normal") {
      description.push("На представленных снимках признаков свежих переломов в пределах исследуемой области не выявлено.");
    }
    if (fields.fractures === "findings") fractures.forEach(fracture => describeFracture(fracture, side, description, conclusion));
    if (fields.fractures === "limited") {
      const line = limitation("костных структур", fields.fractureReason);
      description.push(line);
      limits.push(line);
    }

    if (fields.acAlignment === "normal") {
      description.push("Суставные поверхности акромиально-ключичного сочленения конгруэнтны.");
    }
    if (["subluxation", "dislocation", "other"].includes(fields.acAlignment)) {
      description.push("Конгруэнтность суставных поверхностей акромиально-ключичного сочленения нарушена.");
      const shift = fields.acDirection === "combined" ? fields.acCombined || directions.combined[1] : directions[fields.acDirection]?.[1];
      if (shift) description.push(`Акромиальный конец ключицы смещён ${shift} относительно акромиона.`);
      const findings = {
        subluxation: `Подвывих акромиального конца ${side.bone} ключицы.`,
        dislocation: `Вывих акромиального конца ${side.bone} ключицы.`,
        other: `Нарушение взаимоотношений в ${side.locative} акромиально-ключичном сочленении.`
      };
      conclusion.push(findings[fields.acAlignment]);
    }
    if (fields.acAlignment === "limited" || fields.acDegeneration === "limited") {
      const reason = [...new Set([fields.acAlignment === "limited" && fields.acAlignmentReason,
        fields.acDegeneration === "limited" && fields.acDegenerationReason].filter(Boolean))].join(", ");
      const line = limitation("акромиально-ключичного сочленения", reason);
      description.push(line);
      limits.push(line);
    }
    if (fields.acSpace) {
      const space = { normal: "не изменена", narrowed: "сужена", widened: "расширена", limited: "достоверно не оценивается" };
      const line = `Суставная щель акромиально-ключичного сочленения ${space[fields.acSpace]}.`;
      description.push(line);
      if (fields.acSpace === "limited") limits.push(line);
      if (fields.acSpace === "widened" && fields.acAlignment === "normal") {
        conclusion.push(`Расширение суставной щели ${side.joint} акромиально-ключичного сочленения.`);
      }
    }
    if (fields.ccDistance) {
      description.push(`Клювовидно-ключичное расстояние ${side.where} — ${fields.ccDistance} мм.`);
      if (fields.ccOther) description.push(`На противоположной стороне — ${fields.ccOther} мм.`);
    }
    if (fields.acDegeneration === "normal") {
      description.push("Рентгенологических признаков остеоартроза акромиально-ключичного сочленения не выявлено.");
    }
    if (fields.acDegeneration === "signs") {
      if (fields.acOsteophytes) description.push("Краевые костные разрастания суставных поверхностей акромиально-ключичного сочленения.");
      if (fields.acSclerosis) description.push("Субхондральный склероз суставных поверхностей акромиально-ключичного сочленения.");
      if (fields.acCysts) description.push("Кистовидная перестройка субхондральных отделов акромиально-ключичного сочленения.");
      if (fields.acNotes) description.push(sentence(fields.acNotes));
      if (fields.acArthrosis) arthrosis.push(`Рентгенологические признаки остеоартроза ${side.joint} акромиально-ключичного сочленения.`);
    }

    if (fields.extraDescription) description.push(fields.extraDescription);
    conclusion.push(...arthrosis);
    if (fields.includeLimits) conclusion.push(...limits);
    if (fields.extraConclusion) conclusion.push(fields.extraConclusion);
    const normal = ["alignment", "degeneration", "fractures", "acAlignment", "acSpace", "acDegeneration"]
      .every(key => fields[key] === "normal");
    if (normal && !fields.extraDescription && !fields.extraConclusion) {
      conclusion.push(`На представленных рентгенограммах патологических изменений ${side.joint} плечевого сустава и ${side.joint} акромиально-ключичного сочленения не выявлено.`);
    }
    return {
      description: fields.side ? description.join("\n") : "",
      conclusion: fields.side ? conclusion.join("\n") : ""
    };
  }

  window.RH_SHOULDER_REPORT = { build, projections, fractureSites, directions };
})();
