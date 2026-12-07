(function () {
  const { esc, loadHintImages } = window.RH_MARKDOWN;

  function addClassificationGuide(el, title, items, source, options) {
    const { values, imageLabel, imageClass = "", wholeImage } = options;
    const figures = items.map(({ src, alt, label, caption = label }, index) => {
      const image = '<img data-hint-src="' + esc(src) + '" loading="lazy" alt="' + esc(alt) + '">';
      const selectable = values[index] && values[index] !== "—";
      const select = selectable
        ? '<button type="button" class="classification-choice" data-value="' + esc(values[index]) +
          '" aria-label="' + esc(label) + '" aria-pressed="false">' + image + '</button>'
        : image;
      const zoom = wholeImage ? "" :
        '<button type="button" class="measure-help-toggle kl-zoom" aria-haspopup="dialog" aria-label="Увеличить: ' +
        esc(label) + '">Увеличить</button>';
      return '<figure class="' + imageClass + '">' + select +
        '<figcaption>' + esc(caption) + '</figcaption>' + zoom + '</figure>';
    }).join("");
    const guide = addImageGuide(el, title, figures, source, imageLabel, wholeImage);
    guide.classList.add("classification-guide");
    const choices = [...guide.querySelectorAll(".classification-choice")];
    return controls => {
      const bySide = controls.length === 2;
      let active = bySide ? null : controls[0];
      const sides = [];
      if (bySide) {
        const sidePicker = document.createElement("div");
        sidePicker.className = "classification-sides";
        sidePicker.setAttribute("role", "group");
        sidePicker.setAttribute("aria-label", "Выберите сторону");
        controls.forEach((control, index) => {
          const label = index === 0 ? "Справа" : "Слева";
          const button = document.createElement("button");
          button.type = "button";
          button.className = "measure-help-toggle";
          button.addEventListener("click", () => { active = control; render(); });
          sides.push({ control, button, label });
          sidePicker.append(button);
        });
        guide.querySelector(".kl-panel").prepend(sidePicker);
      }

      function render() {
        const value = active?.read();
        choices.forEach(button => {
          button.disabled = !active;
          button.setAttribute("aria-pressed", String(value === button.dataset.value));
        });
        sides.forEach(({ control, button, label }) => {
          const value = control.read();
          const selected = choices.find(choice => choice.dataset.value === value);
          button.textContent = selected ? label + " · " + selected.getAttribute("aria-label") : label;
          button.setAttribute("aria-pressed", String(active === control));
        });
      }

      choices.forEach(button => button.addEventListener("click", () => active?.write(button.dataset.value)));
      controls.forEach(control => control.subscribe(render));
      render();
    };
  }

  function addKellgrenGuide(el, joint, values) {
    const knee = joint === "колено";
    const folder = knee ? "kellgren-knee" : "kellgren-hip";
    const anatomy = knee ? "коленного сустава" : "тазобедренного сустава";
    const source = knee
      ? 'D. J. Solomon, P. McLoughlin. <a href="https://assets.cureus.com/uploads/original_article/pdf/420801/20251029-207681-fherkc.pdf#page=3" target="_blank" rel="noopener">Cureus, 2025, рис. 1–5</a> · Размер снимков уменьшен.'
      : 'R. M. Huzum и соавт. <a href="https://mdpi-res.com/d_attachment/diagnostics/diagnostics-15-01932/article_deploy/diagnostics-15-01932.pdf?version=1753970717#page=5" target="_blank" rel="noopener">Diagnostics, 2025, рис. 2</a> · Панели разделены на отдельные снимки.';
    const items = Array.from({ length: 5 }, (_, grade) => ({
      src: "assets/img/" + folder + "/kl-" + grade + ".jpg",
      alt: "Рентгенограмма " + anatomy + ", степень " + grade,
      label: "Степень " + grade
    }));
    return addClassificationGuide(el, "Сравнить степени Келлгрена — Лоуренса", items, source, { values });
  }

  function addPostopGuide(el, hip, values) {
    const images = hip ? [
      ["hip-7.jpg", "Цементная чашка. Треугольные метки указывают на цементную мантию вокруг вертлужного компонента."],
      ["hip-4.jpg", "Бесцементная чашка (press-fit). Металлическая оболочка прилежит к ложу без цементной мантии."],
      ["hip-6.jpg", "Бесцементная чашка с винтом. Винт проходит из чашки в подвздошную кость. Цемент вокруг ножки относится к бедренному компоненту."]
    ] : [
      ["scarf-akin.jpg", "Scarf и Akin на одном снимке. Чёрные стрелки указывают на фиксацию I плюсневой кости после Scarf, белая — на остеотомию проксимальной фаланги I пальца по Akin."],
      ["weil.jpg", "Пример подголовчатой остеотомии по Weil. Чёрные стрелки указывают на винты в дистальном отделе II плюсневой кости. Белая стрелка отмечает отдельное вмешательство на пальце."]
    ];
    const source = hip
      ? 'J. Vanrusselt и соавт. <a href="https://doi.org/10.1007/s13244-015-0438-5" target="_blank" rel="noopener">Insights into Imaging, 2015, рис. 7, 4 и 6</a>.'
      : 'M. Soltanolkotabi и соавт. <a href="https://doi.org/10.3390/diagnostics12051090" target="_blank" rel="noopener">Diagnostics, 2022, рис. 3B и 4B</a>. Панели выделены и уменьшены.';
    if (hip && values.length) {
      const labels = ["Цементная чашка", "Бесцементная чашка (press-fit)", "Бесцементная чашка с винтом"];
      const items = images.map(([file, alt], index) => ({
        src: "assets/img/postop/" + file, alt, label: labels[index], caption: alt
      }));
      return addClassificationGuide(el, "Как различить фиксацию чашки?", items, source, { values });
    }
    const figures = images.map(([file, caption]) =>
      '<figure><button type="button" class="kl-zoom" aria-haspopup="dialog" aria-label="Увеличить: ' +
      caption + '"><img data-hint-src="assets/img/postop/' + file + '" loading="lazy" alt="' + caption +
      '"></button><figcaption>' + caption + '</figcaption></figure>').join("");
    addImageGuide(el, hip ? "Как различить фиксацию чашки?" : "Как выглядят остеотомии?", figures, source);
  }

  function addTemporalGuide(el) {
    const images = [
      ["middle-ear.png", "Среднее ухо. A–C: сохранная шпора, воздушный эпитимпанум и сочленение наковальни со стременем. D–I: примеры холестеатомы и хронического отита."],
      ["inner-ear.jpg", "Внутреннее ухо и канал лицевого нерва. На аксиальных срезах отмечены улитка, преддверие, полукружные каналы, внутренний слуховой проход (IAC) и сегменты канала VII нерва."],
      ["tegmen-labyrinth.png", "Эрозии при холестеатоме. A–B: латеральный полукружный канал, C: крыша барабанной полости, D: базальный завиток улитки."]
    ];
    const figures = images.map(([file, caption]) =>
      '<figure><button type="button" class="kl-zoom" aria-haspopup="dialog" aria-label="Увеличить: ' +
      caption + '"><img data-hint-src="assets/img/temporal/' + file + '" loading="lazy" alt="' + caption +
      '"></button><figcaption>' + caption + '</figcaption></figure>').join("");
    const source = 'P. Touska, S. E. J. Connor. <a href="https://link.springer.com/article/10.1007/s00330-024-11021-x#Fig1" target="_blank" rel="noopener">European Radiology, 2025, рис. 1</a> и <a href="https://link.springer.com/article/10.1007/s00330-024-11021-x#Fig3" target="_blank" rel="noopener">рис. 3</a>. ' +
      'P. Feraco, S. Piccinini, C. Gagliardo. <a href="https://link.springer.com/article/10.1007/s11547-021-01387-z#Fig3" target="_blank" rel="noopener">La Radiologia Medica, 2021, рис. 3</a>.';
    addImageGuide(el, "Ориентиры на КТ височных костей", figures, source, "Увеличенный снимок КТ");
  }

  function addImageGuide(el, title, figures, source, imageLabel = "Увеличенная рентгенограмма", wholeImage) {
    const guide = document.createElement("details");
    guide.className = "kl-guide";
    guide.innerHTML = '<summary class="measure-help-toggle">' + title + '</summary>' +
      '<div class="kl-panel"><div class="kl-images">' + figures + '</div>' + (wholeImage
        ? '<button type="button" class="measure-help-toggle kl-zoom" aria-haspopup="dialog">' +
          esc(wholeImage.label) + '</button>' : '') +
      '<p class="kl-source">' + source + ' <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p></div>' +
      '<dialog class="kl-viewer" aria-label="' + imageLabel + '">' +
      '<div class="kl-viewer-bar"><strong></strong><button type="button" class="measure-help-toggle" autofocus>Закрыть</button></div><img alt=""></dialog>';
    const dialog = guide.querySelector("dialog");
    const enlarged = dialog.querySelector("img");
    guide.querySelectorAll(".kl-zoom").forEach(button => {
      button.addEventListener("click", () => {
        const figure = button.closest("figure");
        const image = figure?.querySelector("img") || guide.querySelector(".kl-images img");
        const caption = figure ? figure.querySelector("figcaption").textContent : wholeImage.caption;
        dialog.querySelector("strong").textContent = caption;
        const src = image.getAttribute("src") || image.dataset.hintSrc;
        if (enlarged.getAttribute("src") !== src) enlarged.src = src;
        enlarged.alt = figure ? image.alt : caption;
        dialog.showModal();
      });
    });
    dialog.querySelector("button").addEventListener("click", () => dialog.close());
    enlarged.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
    el.append(guide);
    return guide;
  }

  function addGcaGuide(el, interactive) {
    const caption = "Корковая атрофия от 0 до 3 степени слева направо. Аксиальные срезы бесконтрастной КТ.";
    const src = "assets/img/gca-ct.webp";
    const title = "Степени атрофии по GCA на КТ";
    const imageLabel = "Увеличенный рисунок GCA на КТ";
    const source = '© 2023 Brugnara и соавт. <a href="https://link.springer.com/article/10.1007/s00330-023-10107-2#Fig1" ' +
      'target="_blank" rel="noopener">European Radiology, рис. 1</a>. Показан верхний ряд оригинала.';
    if (interactive) {
      const values = ["0", "1", "2", "3"];
      const items = values.map(value => ({
        src, label: "Степень " + value, alt: "Корковая атрофия, степень " + value + " по GCA на КТ"
      }));
      return addClassificationGuide(el, title, items, source, {
        values, imageClass: "gca-panel", imageLabel, wholeImage: { label: "Увеличить рисунок GCA", caption }
      });
    }
    const figure = '<figure class="gca-figure"><button type="button" class="kl-zoom" aria-haspopup="dialog" aria-label="Увеличить рисунок GCA">' +
      '<img data-hint-src="' + src + '" width="1773" height="691" loading="lazy" alt="' + caption + '"></button>' +
      '<figcaption>' + caption + '</figcaption></figure>';
    addImageGuide(el, title, figure, source, imageLabel);
  }

  function addEvansGuide(fields) {
    // Кнопка стоит снаружи переключателя «Желудочки».
    const control = fields[0].closest(".tg") || fields[0].closest(".hid");
    const line = control?.closest(".ln");
    if (!line) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "measure-help-toggle";
    button.textContent = "Как измерить?";
    button.setAttribute("aria-label", "Как измерить индекс Эванса?");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "evans-guide");
    control.after(button);

    const panel = document.createElement("div");
    panel.id = "evans-guide";
    panel.className = "measure-help";
    panel.hidden = true;
    panel.innerHTML = '<img data-hint-src="assets/img/evans-index.svg" width="210" height="175" loading="lazy" alt="Схема аксиального среза с линиями A и B">' +
      '<div class="measure-help-copy"><p><strong>Индекс Эванса = A / B</strong></p>' +
      '<p><b>A</b> — максимальная ширина передних рогов боковых желудочков.</p>' +
      '<p><b>B</b> — максимальный внутренний поперечник черепа на том же аксиальном срезе.</p>' +
      '<p><a href="https://doi.org/10.2176/nmc.st.2020-0292">Источник методики</a></p></div>';
    line.after(panel);
    button.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) loadHintImages(panel);
    });
  }

  window.RH_TEMPLATE_GUIDES = { addKellgrenGuide, addPostopGuide, addTemporalGuide, addGcaGuide, addEvansGuide };
})();
