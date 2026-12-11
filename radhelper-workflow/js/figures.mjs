import { $, node } from "./dom.mjs";

function drawAccessMarkers(g, width, height) {
  const teal = "#62eee2";
  const amber = "#ffd186";
  const size = width / 420;
  g.lineWidth = 1.4 * size;
  g.font = "650 " + 17 * size + "px system-ui";
  g.textAlign = "center";
  for (const [x, y, labelY, text, color] of [
    [.214, .487, .23, "Локоть", teal],
    [.47, .449, .76, "Предплечье", teal],
    [.735, .56, .25, "Кисть", amber]
  ]) {
    const [cx, cy, ty] = [x * width, y * height, labelY * height];
    g.strokeStyle = color;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx, ty + (ty < cy ? 4 : -15) * size);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 4.5 * size, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 3.5 * size;
    g.strokeStyle = "#131b28";
    g.strokeText(text, cx, ty);
    g.fillText(text, cx, ty);
    g.lineWidth = 1.4 * size;
  }
}

function drawScanMarkers(g, width, height, markers) {
  const start = markers.top * height;
  const end = markers.bottom * height;
  const right = markers.right * width;
  const left = markers.left * width;
  const size = width / 300;
  g.strokeStyle = "#62eee2";
  g.lineWidth = 1.7 * size;
  g.setLineDash([5 * size, 4 * size]);
  g.beginPath();
  g.moveTo(left, start);
  g.lineTo(right, start);
  g.moveTo(left, end);
  g.lineTo(right, end);
  g.stroke();
  g.setLineDash([]);
  if (markers.showArrow === false) return;
  g.beginPath();
  g.moveTo(right, start);
  g.lineTo(right, end);
  if (markers.arrowAtTop) {
    g.moveTo(right - 6 * size, start + 9 * size);
    g.lineTo(right, start);
    g.lineTo(right + 6 * size, start + 9 * size);
  }
  g.moveTo(right - 6 * size, end - 9 * size);
  g.lineTo(right, end);
  g.lineTo(right + 6 * size, end - 9 * size);
  g.stroke();
}

async function loadMarkedDiagram(canvas, scanMarkers) {
  const image = new Image();
  image.src = canvas.dataset.illustration;
  await image.decode();
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const g = canvas.getContext("2d");
  g.drawImage(image, 0, 0);
  if (canvas.dataset.overlay === "access") drawAccessMarkers(g, canvas.width, canvas.height);
  if (canvas.dataset.overlay === "scan" && scanMarkers) drawScanMarkers(g, canvas.width, canvas.height, scanMarkers);
}

function loadFigure(source, scanMarkers) {
  if (source instanceof HTMLCanvasElement) return loadMarkedDiagram(source, scanMarkers);
  if (source instanceof HTMLImageElement) return source.decode();
  return Promise.all([...source.querySelectorAll("image")].map(layer => {
    const image = new Image();
    image.src = layer.href.baseVal;
    return image.decode();
  }));
}

function enlargedDiagram(source) {
  if (source instanceof SVGElement) {
    const copy = source.cloneNode(true);
    const { width, height } = source.viewBox.baseVal;
    copy.style.setProperty("--image-aspect", width / height);
    return copy;
  }

  const image = node("img");
  const canvas = source instanceof HTMLCanvasElement;
  image.alt = source.getAttribute("alt") || source.getAttribute("aria-label");
  const aspect = canvas ? source.width / source.height : source.naturalWidth / source.naturalHeight;
  if (Number.isFinite(aspect) && aspect > 0) image.style.setProperty("--image-aspect", aspect);
  image.src = canvas ? source.toDataURL() : source.currentSrc || source.src;
  return image;
}

export function setupFigureViewer(root, scanMarkers) {
  const dialog = $("figure-viewer");
  const picture = $("viewer-picture");
  const title = $("viewer-title");
  let activeButton = null;
  let pressOutside = false;
  const outside = event => !event.target.closest("#viewer-picture img, #viewer-picture svg, #viewer-close");

  for (const source of root.querySelectorAll('figure :is(img, canvas, svg.diagram, svg[role="img"])')) {
    const canvas = source instanceof HTMLCanvasElement;
    const figure = source.closest("figure");
    const heading = source.closest(".step, .phase")?.querySelector("h2, h3")?.textContent;
    const caption = figure.querySelector("figcaption")?.textContent.trim();
    let button = source.closest(".figure-zoom");
    const fallback = source.getAttribute("alt") || source.getAttribute("aria-label") || "Иллюстрация";
    const label = ((button || canvas) ? heading : caption || heading) || fallback;
    if (!button) {
      button = node("button");
      button.type = "button";
      button.className = "figure-zoom";
      button.setAttribute("aria-label", "Увеличить: " + label);
      button.setAttribute("aria-haspopup", "dialog");
      source.before(button);
      button.append(source);
    }
    function showError() {
      if (button.hidden) return false;
      button.disabled = true;
      button.hidden = true;
      const notice = node("p", "Не удалось загрузить иллюстрацию. " + fallback);
      notice.className = "inline-warning";
      notice.setAttribute("role", "status");
      button.after(notice);
      return false;
    }

    let loading;
    const prepare = () => loading ??= loadFigure(source, scanMarkers).then(() => true, showError);
    if (source instanceof HTMLImageElement && source.loading === "lazy") {
      source.addEventListener("error", showError, { once: true });
    } else prepare();
    button.addEventListener("click", async () => {
      if (!await prepare() || dialog.open) return;
      let enlarged;
      try {
        enlarged = enlargedDiagram(source);
      } catch {
        showError();
        return;
      }
      title.textContent = label;
      picture.replaceChildren(enlarged);
      activeButton = button;
      dialog.showModal();
    });
  }

  $("viewer-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("pointerdown", event => { pressOutside = outside(event); });
  dialog.addEventListener("pointerup", event => { pressOutside = pressOutside && outside(event); });
  dialog.addEventListener("click", event => {
    if (outside(event) && pressOutside) dialog.close();
    pressOutside = false;
  });
  dialog.addEventListener("close", () => {
    picture.replaceChildren();
    activeButton?.focus({ preventScroll: true });
    activeButton = null;
  });
}
