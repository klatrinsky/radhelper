(function () {
  const root = document.querySelector("#hand-oa");
  const protocol = root.querySelector("#protocol");
  const conclusion = root.querySelector("#conclusion");
  const pending = root.querySelector("#pending");
  const reset = root.querySelector(".reset");
  const copyButtons = root.querySelectorAll(".copy, .copy-conclusion");
  const digits = ["II", "III", "IV", "V"];
  const groups = [
    { title: "Дистальные межфаланговые", abbreviation: "ДМФС", joints: digits,
      singular: "дистальном межфаланговом суставе", plural: "дистальных межфаланговых суставах" },
    { title: "Проксимальные межфаланговые", abbreviation: "ПМФС", joints: digits,
      singular: "проксимальном межфаланговом суставе", plural: "проксимальных межфаланговых суставах" },
    { title: "Межфаланговый сустав большого пальца", joints: ["МФС"],
      singular: "межфаланговом суставе большого пальца", plural: "межфаланговых суставах больших пальцев" },
    { title: "I запястно-пястный сустав", joints: ["ЗПС I"],
      singular: "первом запястно-пястном суставе", plural: "первых запястно-пястных суставах" },
  ];
  const sides = [
    { title: "Правая кисть", location: "правой кисти" },
    { title: "Левая кисть", location: "левой кисти" },
  ];
  const grades = [
    { value: "I", label: "сомнительные изменения",
      description: () => "отмечаются мелкие краевые костные выступы сомнительной значимости",
      conclusion: "Сомнительные рентгенологические признаки остеоартроза (I степень по Kellgren–Lawrence)" },
    { value: "II", label: "минимальные изменения",
      description: space => `отмечаются краевые остеофиты без сужения ${space}` },
    { value: "III", label: "умеренные изменения",
      description: space => `отмечается умеренное сужение ${space}` },
    { value: "IV", label: "выраженные изменения",
      description: space => `отмечаются выраженное сужение ${space} и субхондральный склероз` },
  ];
  const gradeOptions = grades.map(({ value, label }) => `<option value="${value}" aria-label="${value} — ${label}">${value}</option>`).join("");
  const handControls = root.querySelector(".hands");
  handControls.innerHTML = sides.map(side => `
    <section aria-label="${side.title}">
      <h2>${side.title}</h2>
      ${groups.map(group => `
        <fieldset class="joint-group">
          <legend>${group.title}</legend>
          <div class="ms-box">
            ${group.joints.map(joint => {
              const label = group.abbreviation ? `${group.abbreviation} ${joint}` : group.title;
              return `
                <span class="joint-choice">
                  <button type="button" class="ms-chip" aria-label="${label}" aria-pressed="false">${joint}</button>
                  <select class="sel" aria-label="Степень · ${side.title} · ${label}" required hidden>
                    <option value="">Степень</option>${gradeOptions}
                  </select>
                </span>`;
            }).join("")}
          </div>
        </fieldset>`).join("")}
    </section>`).join("");

  const controls = Array.from(handControls.children, hand =>
    Array.from(hand.querySelectorAll(".joint-group"), group =>
      Array.from(group.querySelectorAll(".joint-choice"), joint => ({
        chip: joint.querySelector("button"),
        grade: joint.querySelector("select"),
      }))));
  const joints = controls.flat(2);
  const normalDescription = "В оцениваемых суставах обеих кистей суставные щели сохранены. Краевых остеофитов и субхондрального склероза не выявлено.";
  const normalConclusion = "Рентгенологических признаков остеоартроза в оцениваемых суставах обеих кистей не выявлено.";

  function joinList(parts) {
    return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} и ${parts.at(-1)}`;
  }

  function location(group, jointNames, side, bilateral) {
    const plural = bilateral || jointNames.length > 1;
    const anatomy = plural ? group.plural : group.singular;
    const fingers = group.abbreviation ? ` ${joinList(jointNames)} ${plural ? "пальцев" : "пальца"}` : "";
    return `в ${anatomy}${fingers} ${side}`;
  }

  function locationsForGrade(value) {
    const locations = [];
    // У одноимённых суставов объединяем стороны только при совпадении степени.
    for (const [mask, side] of [[1, sides[0].location], [2, sides[1].location], [3, "обеих кистей"]]) {
      groups.forEach((group, groupIndex) => {
        const jointNames = group.joints.filter((_, jointIndex) => {
          const right = controls[0][groupIndex][jointIndex].grade.value === value;
          const left = controls[1][groupIndex][jointIndex].grade.value === value;
          return Number(right) + 2 * Number(left) === mask;
        });
        if (jointNames.length) locations.push(location(group, jointNames, side, mask === 3));
      });
    }
    return joinList(locations);
  }

  function render() {
    const chosen = joints.filter(({ grade }) => !grade.hidden);
    pending.hidden = chosen.every(({ grade }) => grade.value);
    pending.textContent = pending.hidden ? "" : "Укажите степень для всех выбранных суставов.";
    reset.disabled = !chosen.length;
    // Кнопки остаются в порядке Tab, чтобы показать, какие степени нужно заполнить.
    for (const button of copyButtons) button.setAttribute("aria-disabled", String(!pending.hidden));
    const descriptions = [];
    const conclusions = [];
    for (const grade of grades.toReversed()) {
      const locationText = locationsForGrade(grade.value);
      if (!locationText) continue;
      const count = chosen.filter(joint => joint.grade.value === grade.value).length;
      const space = count === 1 ? "суставной щели" : "суставных щелей";
      const statement = grade.conclusion || `Рентгенологические признаки остеоартроза ${grade.value} степени по Kellgren–Lawrence`;
      descriptions.push(`В${locationText.slice(1)} ${grade.description(space)}.`);
      conclusions.push(`${statement} ${locationText}.`);
    }
    protocol.textContent = chosen.length ? descriptions.join("\n") : normalDescription;
    conclusion.textContent = chosen.length ? conclusions.join("\n") : normalConclusion;
  }

  for (const { chip, grade } of joints) {
    chip.addEventListener("click", () => {
      grade.hidden = !grade.hidden;
      grade.value = "";
      grade.classList.remove("miss");
      chip.setAttribute("aria-pressed", String(!grade.hidden));
      render();
    });
    grade.addEventListener("change", render);
  }
  reset.addEventListener("click", () => {
    for (const { chip, grade } of joints) {
      chip.setAttribute("aria-pressed", "false");
      grade.hidden = true;
      grade.value = "";
      grade.classList.remove("miss");
    }
    render();
    joints[0].chip.focus();
  });
  window.RH_CLIPBOARD.bindForm(root);
  window.RH_CLIPBOARD.bindTemplate(root, {
    missing: () => joints.filter(({ grade }) => !grade.hidden && !grade.value)
      .map(({ grade }) => ({ el: grade, label: grade.getAttribute("aria-label"), required: true })),
    text: section => (section === "conclusion" ? conclusion : protocol).textContent,
  });
  render();
})();
