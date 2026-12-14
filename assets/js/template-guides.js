(function () {
  const { esc, loadHintImages } = window.RH_MARKDOWN;
  const ccBy4 = { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" };

  function creditLink(label, href) {
    return '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
  }

  function imageCredits(items) {
    const credits = new Map(items.map(({ src, credit }) => [src, credit]));
    return [...credits].map(([src, { author, citation, url, license, changes }]) => {
      const licenseText = license ? creditLink(license.name, license.url) : "Лицензия не подтверждена";
      return '<span data-image-credit="' + esc(src) + '">' + esc(author) + ' · ' +
        creditLink(citation, url) + ' · ' + licenseText +
        (changes ? ' · ' + esc(changes) : '') + '</span>';
    }).join(' · ');
  }

  function addClassificationGuide(el, title, items, options) {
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
    const guide = addImageGuide(el, title, figures, items, imageLabel, wholeImage);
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
    const items = Array.from({ length: 5 }, (_, grade) => ({
      src: "assets/img/" + folder + "/kl-" + grade + ".jpg",
      alt: "Рентгенограмма " + anatomy + ", степень " + grade,
      label: "Степень " + grade,
      credit: knee ? {
        author: "© 2025 D. J. Solomon, P. McLoughlin",
        citation: "Cureus, рис. " + (grade + 1),
        url: "https://www.cureus.com/articles/420801-radiographic-severity-and-clinical-implications-of-knee-osteoarthritis-in-adults-under-55-incidence-and-insight-into-potential-candidates-for-geniculate-artery-embolisation.pdf#page=" + (grade + 3),
        license: ccBy4,
        changes: "Снимок уменьшен."
      } : {
        author: "© 2025 R. M. Huzum и соавт.",
        citation: "Diagnostics, рис. 2, степень " + grade,
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC12345908/#diagnostics-15-01932-f002",
        license: ccBy4,
        changes: "Панель выделена из общего рисунка."
      }
    }));
    return addClassificationGuide(el, "Сравнить степени Келлгрена — Лоуренса", items, { values });
  }

  function addPostopGuide(el, hip, values) {
    const images = hip ? [
      ["hip-7.jpg", "Цементная чашка. Треугольные метки указывают на цементную мантию вокруг вертлужного компонента.", "7"],
      ["hip-4.jpg", "Бесцементная чашка (press-fit). Металлическая оболочка прилежит к ложу без цементной мантии.", "4"],
      ["hip-6.jpg", "Бесцементная чашка с винтом. Винт проходит из чашки в подвздошную кость. Цемент вокруг ножки относится к бедренному компоненту.", "6"]
    ] : [
      ["scarf-akin.jpg", "Scarf и Akin на одном снимке. Чёрные стрелки указывают на фиксацию I плюсневой кости после Scarf, белая — на остеотомию проксимальной фаланги I пальца по Akin.", "3"],
      ["weil.jpg", "Пример подголовчатой остеотомии по Weil. Чёрные стрелки указывают на винты в дистальном отделе II плюсневой кости. Белая стрелка отмечает отдельное вмешательство на пальце.", "4"]
    ];
    const items = images.map(([file, caption, figure]) => ({
      src: "assets/img/postop/" + file, caption,
      credit: hip ? {
        author: "J. Vanrusselt и соавт., 2015",
        citation: "Insights into Imaging, рис. " + figure,
        url: "https://link.springer.com/article/10.1007/s13244-015-0438-5#Fig" + figure,
        license: ccBy4,
        changes: "Перекодировано в JPEG."
      } : {
        author: "© 2022 M. Soltanolkotabi и соавт.",
        citation: "Diagnostics, рис. " + figure + "B",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9139293/#diagnostics-12-01090-f00" + figure,
        license: ccBy4,
        changes: "Панель выделена и уменьшена."
      }
    }));
    if (hip && values.length) {
      const labels = ["Цементная чашка", "Бесцементная чашка (press-fit)", "Бесцементная чашка с винтом"];
      const choices = items.map((item, index) => ({ ...item, alt: item.caption, label: labels[index] }));
      return addClassificationGuide(el, "Как различить фиксацию чашки?", choices, { values });
    }
    addImageGuide(el, hip ? "Как различить фиксацию чашки?" : "Как выглядят остеотомии?", zoomableFigures(items), items);
  }

  function addTemporalGuide(el) {
    const touska = "https://link.springer.com/article/10.1007/s00330-024-11021-x";
    const items = [
      {
        src: "assets/img/temporal/middle-ear.png",
        caption: "Среднее ухо. A–C: сохранная шпора, воздушный эпитимпанум и сочленение наковальни со стременем. D–I: примеры холестеатомы и хронического отита.",
        credit: { author: "P. Touska, S. E. J. Connor, 2025", citation: "European Radiology, рис. 1", url: touska + "#Fig1", license: ccBy4 }
      },
      {
        src: "assets/img/temporal/inner-ear.jpg",
        caption: "Внутреннее ухо и канал лицевого нерва. На аксиальных срезах отмечены улитка, преддверие, полукружные каналы, внутренний слуховой проход (IAC) и сегменты канала VII нерва.",
        credit: {
          author: "P. Feraco, S. Piccinini, C. Gagliardo, 2021",
          citation: "La Radiologia Medica, рис. 3",
          url: "https://link.springer.com/article/10.1007/s11547-021-01387-z#Fig3",
          license: ccBy4
        }
      },
      {
        src: "assets/img/temporal/tegmen-labyrinth.png",
        caption: "Эрозии при холестеатоме. A–B: латеральный полукружный канал, C: крыша барабанной полости, D: базальный завиток улитки.",
        credit: { author: "P. Touska, S. E. J. Connor, 2025", citation: "European Radiology, рис. 3", url: touska + "#Fig3", license: ccBy4 }
      }
    ];
    addImageGuide(el, "Ориентиры на КТ височных костей", zoomableFigures(items), items, "Увеличенный снимок КТ");
  }

  function zoomableFigures(items) {
    return items.map(({ src, caption }) =>
      '<figure><button type="button" class="kl-zoom" aria-haspopup="dialog" aria-label="Увеличить: ' +
      esc(caption) + '"><img data-hint-src="' + esc(src) + '" loading="lazy" alt="' + esc(caption) +
      '"></button><figcaption>' + esc(caption) + '</figcaption></figure>').join("");
  }

  function addImageGuide(el, title, figures, items, imageLabel = "Увеличенная рентгенограмма", wholeImage) {
    const guide = document.createElement("details");
    guide.className = "kl-guide";
    guide.innerHTML = '<summary class="measure-help-toggle">' + title + '</summary>' +
      '<div class="kl-panel"><div class="kl-images">' + figures + '</div>' + (wholeImage
        ? '<button type="button" class="measure-help-toggle kl-zoom" aria-haspopup="dialog">' +
          esc(wholeImage.label) + '</button>' : '') +
      '<p class="kl-source">' + imageCredits(items) + '</p></div>' +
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
    const credit = {
      author: "© 2023 G. Brugnara и соавт.",
      citation: "European Radiology, 2024, рис. 1",
      url: "https://link.springer.com/article/10.1007/s00330-023-10107-2#Fig1",
      license: ccBy4,
      changes: "Выделен верхний ряд. Изображение сохранено в WebP."
    };
    if (interactive) {
      const values = ["0", "1", "2", "3"];
      const items = values.map(value => ({
        src, credit, label: "Степень " + value, alt: "Корковая атрофия, степень " + value + " по GCA на КТ"
      }));
      return addClassificationGuide(el, title, items, {
        values, imageClass: "gca-panel", imageLabel, wholeImage: { label: "Увеличить рисунок GCA", caption }
      });
    }
    const figure = '<figure class="gca-figure"><button type="button" class="kl-zoom" aria-haspopup="dialog" aria-label="Увеличить рисунок GCA">' +
      '<img data-hint-src="' + src + '" width="1773" height="691" loading="lazy" alt="' + caption + '"></button>' +
      '<figcaption>' + caption + '</figcaption></figure>';
    addImageGuide(el, title, figure, [{ src, credit }], imageLabel);
  }

  function addEvansGuide(fields) {
    // Кнопка стоит снаружи переключателя «Желудочки».
    const control = fields[0].closest(".tg") || fields[0].closest(".hid");
    const line = control?.closest(".ln");
    const disclosure = fields[0].closest("details.tpl-extra");
    if (!line && !disclosure) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "measure-help-toggle";
    button.textContent = "Как измерить?";
    button.setAttribute("aria-label", "Как измерить индекс Эванса?");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "evans-guide");
    if (disclosure) disclosure.append(" ", button);
    else control.after(button);

    const panel = document.createElement("div");
    panel.id = "evans-guide";
    panel.className = "measure-help";
    panel.hidden = true;
    panel.innerHTML = '<img data-hint-src="assets/img/evans-index.svg" width="210" height="175" loading="lazy" alt="Схема аксиального среза с линиями A и B">' +
      '<div class="measure-help-copy"><p><strong>Индекс Эванса = A / B</strong></p>' +
      '<p><b>A</b> — максимальная ширина передних рогов боковых желудочков.</p>' +
      '<p><b>B</b> — максимальный внутренний поперечник черепа на том же аксиальном срезе.</p>' +
      '<p><a href="https://doi.org/10.2176/nmc.st.2020-0292">Источник методики</a></p></div>';
    if (disclosure) disclosure.append(panel);
    else line.after(panel);
    button.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) loadHintImages(panel);
    });
  }

  const footArchFigures = {
    продольный: {
      src: "assets/img/flatfoot-longitudinal.jpg", width: 956, height: 519,
      alt: "Боковая рентгенограмма стопы стоя. Отмечены точки A, B и C, угол 5 и перпендикуляр h.",
      caption: "A — нижняя точка головки I плюсневой кости, B — нижняя точка ладьевидно-клиновидного сочленения, C — нижняя точка пяточного бугра. Угол 5 при вершине B — угол продольного свода. Высота h — перпендикуляр из B к линии AC.",
      credit: {
        author: "А. В. Сапоговский, А. Е. Бойко",
        citation: "Ортопедия, травматология и восстановительная хирургия детского возраста, рис. 2а",
        url: "https://journals.eco-vector.com/turner/article/downloadSuppFile/41830/30208",
        license: ccBy4,
        changes: "Выделен фрагмент 2а, добавлены точки и построение высоты."
      }
    },
    поперечный: {
      src: "assets/img/flatfoot-transverse.jpg", width: 414, height: 697,
      alt: "Прямая рентгенограмма стопы под нагрузкой с осями I и II плюсневых костей и основной фаланги I пальца.",
      caption: "α (HVA) — угол отклонения I пальца между осью I плюсневой кости и осью основной фаланги I пальца. β (IMA) — угол между осями I и II плюсневых костей.",
      credit: {
        author: "S.-P. Wang, C.-M. Shih, Y.-H. Wu, Y.-S. Chen",
        citation: "Life, 2024, рис. 2а",
        url: "https://mdpi-res.com/life/life-14-00718/article_deploy/html/images/life-14-00718-g002.png",
        license: ccBy4,
        changes: "Выделен фрагмент 2а."
      }
    }
  };

  function addFootArchFigure(details, arch) {
    const item = footArchFigures[arch];
    const { src, width, height, alt, caption } = item;
    const figure = document.createElement("figure");
    figure.className = "foot-arch-figure";
    const method = arch === "продольный" ? " · " + creditLink("Построение высоты, А. С. Беляев, рис. 1Б",
      "https://www.sechenov.ru/upload/iblock/fb8/Dissertatsiya-Belyaeva-A.S..pdf#page=34") : "";
    figure.innerHTML = '<img data-hint-src="' + esc(src) + '" width="' + width + '" height="' + height +
      '" loading="lazy" alt="' + esc(alt) + '"><figcaption>' + esc(caption) +
      '<div class="kl-source">' + imageCredits([item]) + method + '</div></figcaption>';
    details.append(figure);
    details.addEventListener("toggle", () => loadHintImages(details));
  }

  window.RH_TEMPLATE_GUIDES = { addKellgrenGuide, addPostopGuide, addTemporalGuide, addGcaGuide, addEvansGuide, addFootArchFigure };
})();
