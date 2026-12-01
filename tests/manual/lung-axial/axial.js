(function () {
  "use strict";

  const { sides, lobes, segments, normalize, isSelected, toggle } = window.RH_LUNG_LOCATION;
  const slices = window.RH_LUNG_AXIAL_SLICES;
  const segmentsById = new Map(segments.map(segment => [segment.id, segment]));
  const lobesById = new Map(lobes.map(lobe => [lobe.id, lobe]));
  const namespace = "http://www.w3.org/2000/svg";
  const gallery = document.getElementById("axial-slices");
  const selectionList = document.getElementById("axial-selection");
  const catalog = document.getElementById("axial-catalog");
  const reset = document.getElementById("axial-reset");
  const controls = [];
  let selection = normalize();

  function svgNode(tag, attributes, label) {
    const node = document.createElementNS(namespace, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (label) node.textContent = label;
    return node;
  }

  function button(label, action) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.addEventListener("click", action);
    return node;
  }

  // Кривизна плеврального контура рассчитывается один раз на ребро.
  // Обратный обход меняет порядок опорных точек той же кривой.
  function lungPaths(points) {
    const ring = points.slice(0, 8);
    const curves = ring.map((point, index) => {
      const previous = ring.at(index - 1);
      const next = ring[(index + 1) % ring.length];
      const after = ring[(index + 2) % ring.length];
      return [
        point.map((coordinate, axis) => coordinate + (next[axis] - previous[axis]) * .14),
        next.map((coordinate, axis) => coordinate - (after[axis] - point[axis]) * .14)
      ];
    });

    function edge(start, end) {
      if (start < ring.length && end < ring.length) {
        if ((start + 1) % ring.length === end) return "C" + [...curves[start], points[end]].join(" ");
        if ((end + 1) % ring.length === start) return "C" + [...curves[end].toReversed(), points[end]].join(" ");
      }
      return "L" + points[end];
    }

    return (vertices, close = true) => {
      let path = "M" + points[vertices[0]];
      for (let index = 1; index < vertices.length; index++) path += edge(vertices[index - 1], vertices[index]);
      if (close) path += edge(vertices.at(-1), vertices[0]) + "Z";
      return path;
    };
  }

  function drawLandmarks(svg, slice) {
    const [rx, ry] = slice.frame;
    const anatomy = svgNode("g", { "aria-hidden": "true", class: "axial-landmarks" });
    anatomy.append(
      svgNode("ellipse", { cx: 320, cy: 195, rx, ry, class: "axial-wall" }),
      svgNode("ellipse", { cx: 320, cy: 195, rx: rx - 8, ry: ry - 8, class: "axial-inner-wall" }),
      svgNode("ellipse", { cx: 320, cy: 170 + ry, rx: 24, ry: 13, class: "axial-bone" }),
      svgNode("path", { d: `M308 ${184 + ry}l12 10 12-10`, class: "axial-spine" })
    );
    if (slice.id !== "recesses") {
      anatomy.append(svgNode("rect", { x: 305, y: 205 - ry, width: 30, height: 11, rx: 5, class: "axial-bone" }));
    }
    for (const [type, cx, cy, width, height, rotation = 0] of slice.anatomy) {
      anatomy.append(svgNode("ellipse", {
        cx, cy, rx: width, ry: height, transform: `rotate(${rotation} ${cx} ${cy})`, class: "axial-" + type
      }));
    }
    svg.append(anatomy);
  }

  function drawLung(svg, side, anatomy) {
    const regions = svgNode("g", { "data-side": side, role: "group", "aria-label": sides[side].name });
    const path = lungPaths(anatomy.points);
    const outline = path([0, 1, 2, 3, 4, 5, 6, 7]);
    regions.append(svgNode("path", { d: outline, class: "axial-lung-base", "aria-hidden": "true" }));
    for (const { code, vertices, x, y } of anatomy.regions) {
      const id = side + "-s" + code;
      const segment = segmentsById.get(id);
      const lobe = lobesById.get(segment.lobe);
      const name = segment.code + " · " + segment.name + " · " + sides[side].name;
      const color = side === "left" && ["4", "5"].includes(code) ? "middle" : lobe.region;
      const region = svgNode("g", {
        class: "axial-segment", "data-segment": id, "data-lobe": color,
        role: "button", tabindex: 0, "aria-label": name
      });
      region.append(svgNode("title", {}, name), svgNode("path", { d: path(vertices) }),
        svgNode("text", { x, y, "aria-hidden": "true" }, segment.code));
      region.addEventListener("click", () => selectSegment(id));
      region.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) selectSegment(id);
      });
      controls.push({ node: region, id });
      regions.append(region);
    }
    for (const fissure of anatomy.fissures) {
      regions.append(svgNode("path", { d: path(fissure, false), class: "axial-fissure", "aria-hidden": "true" }));
    }
    regions.append(svgNode("path", { d: outline, class: "axial-outline", "aria-hidden": "true" }));
    svg.append(regions);
  }

  function renderSlice(slice, index) {
    const name = (index + 1) + ". " + slice.title;
    const svg = svgNode("g", { "data-slice": slice.id, role: "group", "aria-label": name });
    svg.append(svgNode("title", {}, name + " · " + slice.landmark),
      svgNode("text", { x: 320, y: 25, class: "axial-caption", "aria-hidden": "true" }, name));
    const anatomy = svgNode("g", { transform: "translate(0 46)" });
    svg.append(anatomy);
    drawLandmarks(anatomy, slice);
    drawLung(anatomy, "right", slice.right);
    drawLung(anatomy, "left", slice.left);
    for (const [anchor, label, x, y] of [
      ["anterior", "ПЕРЕД", 320, 20], ["posterior", "ЗАД", 320, 373],
      ["right", "П", 24, 195], ["left", "Л", 616, 195]
    ]) {
      anatomy.append(svgNode("text", { x, y, class: "axial-direction", "data-orientation": anchor, "aria-hidden": "true" }, label));
    }
    return svg;
  }

  function renderCatalog() {
    for (const [side, { name }] of Object.entries(sides)) {
      const fieldset = document.createElement("fieldset");
      const heading = document.createElement("legend");
      heading.textContent = name;
      fieldset.append(heading);
      for (const lobe of lobes.filter(lobe => lobe.side === side)) {
        for (const segment of lobe.segments) {
          const control = button(segment.code + " · " + segment.name, () => selectSegment(segment.id));
          control.dataset.segment = segment.id;
          controls.push({ node: control, id: segment.id });
          fieldset.append(control);
        }
      }
      catalog.append(fieldset);
    }
  }

  function updateSelection() {
    for (const { node, id } of controls) node.setAttribute("aria-pressed", String(isSelected(selection, "segments", id)));
    selectionList.replaceChildren();
    reset.disabled = !selection.segments.length;
    if (reset.disabled) {
      const empty = document.createElement("p");
      empty.textContent = "Сегменты не выбраны.";
      selectionList.append(empty);
      return;
    }
    for (const [side, { name }] of Object.entries(sides)) {
      const selected = selection.segments.map(id => segmentsById.get(id)).filter(segment => lobesById.get(segment.lobe).side === side);
      if (!selected.length) continue;
      const heading = document.createElement("h3");
      heading.textContent = name;
      const list = document.createElement("ul");
      for (const segment of selected) {
        const item = document.createElement("li");
        item.textContent = segment.code + " · " + segment.name;
        list.append(item);
      }
      selectionList.append(heading, list);
    }
  }

  function selectSegment(id) {
    selection = toggle(selection, "segments", id);
    updateSelection();
  }

  const narrow = window.matchMedia("(max-width: 700px)");
  function layoutSlices() {
    const columns = narrow.matches ? 1 : 2;
    const width = 640;
    const height = 432;
    const rows = Math.ceil(slices.length / columns);
    gallery.setAttribute("viewBox", `0 0 ${columns * width} ${rows * height}`);
    for (const [index, slice] of [...gallery.children].entries()) {
      const row = Math.floor(index / columns);
      const centerLast = columns === 2 && index === slices.length - 1 && slices.length % 2;
      const x = centerLast ? width / 2 : (index % columns) * width;
      slice.setAttribute("transform", `translate(${x} ${row * height})`);
    }
  }

  gallery.append(...slices.map(renderSlice));
  layoutSlices();
  narrow.addEventListener("change", layoutSlices);
  renderCatalog();
  updateSelection();

  reset.addEventListener("click", () => {
    selection = normalize();
    updateSelection();
  });
  const theme = document.getElementById("axial-theme");
  theme.addEventListener("change", () => {
    if (theme.value === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme.value;
  });
})();
