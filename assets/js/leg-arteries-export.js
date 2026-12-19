(function () {
  "use strict";

  const { fieldOptions, locations, numericValue } = window.RH_LEG_ARTERIES;
  const footer = "Изображение сформировано в Radhelper. Схематическое представление результатов исследования. Не для самостоятельной диагностики";
  const svgProperties = ["display", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-dasharray",
    "font-family", "font-size", "font-weight", "text-anchor"];

  async function diagramImage(svg) {
    const snapshot = svg.cloneNode(true);
    const { width, height } = svg.viewBox.baseVal;
    snapshot.setAttribute("width", width);
    snapshot.setAttribute("height", height);
    const originals = svg.querySelectorAll("path, rect, text");
    snapshot.querySelectorAll("path, rect, text").forEach((copy, index) => {
      if (copy.matches(".vessel-hit, .vessel-highlight")) {
        copy.remove();
        return;
      }
      const style = getComputedStyle(originals[index]);
      for (const property of svgProperties) copy.style.setProperty(property, style.getPropertyValue(property));
    });
    const markup = new XMLSerializer().serializeToString(snapshot);
    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function linesFor(ctx, text, width) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (ctx.measureText(line + char).width > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function markText({ label, lesion }) {
    if (!lesion) return label;
    const site = lesion.origin ? "от " + lesion.origin : lesion.location?.map(key =>
      key === "all" ? "на всём протяжении" : locations[key].toLowerCase() + " треть").join(", ");
    const extent = numericValue("length", lesion.length);
    const diameter = numericValue("diameter", lesion.diameter);
    const mm = value => String(value).replace(".", ",") + " мм";
    const plaque = fieldOptions.plaque[lesion.plaque];
    const thrombus = { yes: "с пристеночными тромботическими массами", no: "без пристеночных тромботических масс" }[lesion.thrombus];
    return [label, site, extent && "протяжённость " + mm(extent), diameter && "диаметр " + mm(diameter),
      plaque && plaque.toLowerCase() + " бляшка", thrombus].filter(Boolean).join(", ");
  }

  window.saveLegArteriesJpg = async function (svg, caption, legend, marks) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    const card = getComputedStyle(svg.parentElement);
    const colors = { background: card.backgroundColor, ink: card.color, line: card.borderTopColor };
    const items = [...legend.querySelectorAll("li")].map(item => {
      const swatch = item.querySelector(".swatch");
      const style = getComputedStyle(swatch);
      return { label: item.textContent.trim(), color: style.borderTopColor, dash: style.borderTopStyle,
        outline: swatch.dataset.visual === "occlusion" ? style.getPropertyValue("--occlusion-outline").trim() : "" };
    });
    const image = await diagramImage(svg);
    const width = 760;
    const margin = 24;
    const { width: diagramWidth, height: diagramHeight } = svg.viewBox.baseVal;
    const diagramTop = 67;
    const legendX = margin + diagramWidth + 26;
    const normal = "15px system-ui, sans-serif";
    const small = "13px system-ui, sans-serif";
    ctx.font = normal;
    const labels = items.map(item => linesFor(ctx, item.label, width - legendX - margin - 40));
    const annotations = marks.map(mark => linesFor(ctx, markText(mark), width - margin * 2 - 16));
    ctx.font = small;
    const footerLines = linesFor(ctx, footer, width - margin * 2);
    const marksTop = diagramTop + Math.max(diagramHeight, 38 + labels.flat().length * 20 + items.length * 9) + 10;
    const footerTop = marksTop + (marks.length ? 27 + annotations.flat().length * 20 + marks.length * 5 : 0) + 12;
    const height = footerTop + footerLines.length * 18 + margin;
    // Учитываем ограничение размеров холста в мобильных браузерах.
    const scale = Math.min(3, 4096 / height);
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.textBaseline = "top";

    function text(line, x, y, font = normal) {
      ctx.font = font;
      ctx.fillStyle = colors.ink;
      ctx.fillText(line, x, y);
    }
    function swatch(x, y, color, size) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 28, y);
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.stroke();
    }

    text("Схема брюшной аорты и артерий нижних конечностей", margin, 17, "bold 20px system-ui, sans-serif");
    text(caption, margin, 44, small);
    ctx.drawImage(image, margin, diagramTop, diagramWidth, diagramHeight);
    text("Условные обозначения", legendX, diagramTop + 1, "bold 16px system-ui, sans-serif");
    let y = diagramTop + 28;
    items.forEach((item, index) => {
      ctx.setLineDash(item.dash === "dashed" ? [7, 5] : item.dash === "dotted" ? [1, 5] : []);
      if (item.outline) swatch(legendX, y + 9, item.outline, 7);
      swatch(legendX, y + 9, item.color, 4);
      for (const line of labels[index]) {
        text(line, legendX + 38, y);
        y += 20;
      }
      y += 9;
    });
    if (annotations.length) {
      text("Отметки на схеме", margin, marksTop, "bold 16px system-ui, sans-serif");
      y = marksTop + 27;
      for (const lines of annotations) {
        text("•", margin, y);
        for (const line of lines) {
          text(line, margin + 16, y);
          y += 20;
        }
        y += 5;
      }
    }
    ctx.fillStyle = colors.line;
    ctx.fillRect(margin, footerTop, width - margin * 2, 1);
    footerLines.forEach((line, index) => text(line, margin, footerTop + 10 + index * 18, small));

    const jpg = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.98));
    if (jpg?.type !== "image/jpeg") throw new Error("JPEG export failed");
    const url = URL.createObjectURL(jpg);
    const link = document.createElement("a");
    link.href = url;
    link.download = "radhelper-cta-legs.jpg";
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  };
})();
