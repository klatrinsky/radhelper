(function () {
  const groups = [
    { files: ["js/calculators.js", "js/template-guides.js", "js/template-engine.js"], pattern: /[\s\S]/ },
    { files: ["js/willis-classification.js", "js/willis.js", "css/willis.css"], pattern: /\{\{ВИЛЛИЗИЕВ КРУГ\}\}/ },
    { files: ["js/leg-arteries-report.js", "js/leg-arteries-export.js", "js/leg-arteries.js", "js/leg-arteries-template.js", "css/leg-arteries.css"], pattern: /\{\{СХЕМА АРТЕРИЙ\}\}/ },
    { files: ["js/lung-location-model.js", "js/lung-location-diagram.js", "js/lung-location-picker.js", "js/lung-location-findings.js", "css/lung-location.css"], pattern: /\{\{СХЕМА ЛЁГКИХ\}\}/ },
    { files: ["js/disc-location-model.js", "js/disc-location-picker.js", "js/disc-location-template.js", "css/disc-location.css"], pattern: /\{\{СХЕМА ДИСКОВ:/ },
    { files: ["js/neck-template.js"], pattern: /АВТОЗАКЛЮЧЕНИЕ ШЕИ/ },
    { files: ["js/aspects.js", "js/stroke-template.js", "css/stroke.css"], pattern: /\{\{ОНМК\}\}/ },
    { files: ["js/bleeding-template.js", "css/bleeding-template.css"], pattern: /^\{\{КТ КРОВОТЕЧЕНИЕ\}\}\s*$/ },
    { files: ["js/pulmonary-embolism.js", "css/pulmonary-embolism.css"], pattern: /\{\{ТЭЛА\}\}/ },
    { files: ["js/bowel-obstruction.js", "css/bowel-obstruction.css"], pattern: /\{\{КИШЕЧНАЯ НЕПРОХОДИМОСТЬ\}\}/ },
    { files: ["js/abdomen-guides.js"], pattern: /\{\{РАЗМЕРЫ (?:ПЕЧЕНИ|СЕЛЕЗЁНКИ)|Свободные пространства брюшной полости без особенностей\./ },
  ];

  const template = text => groups.filter(group => group.pattern.test(text)).flatMap(group => group.files);
  const optional = groups.flatMap(group => group.files);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { template, optional };
    return;
  }

  const assets = new URL("../", document.currentScript.src);
  const loads = new Map();
  function load(file) {
    if (loads.has(file)) return loads.get(file);
    const url = new URL(file, assets).href;
    const css = file.endsWith(".css");
    const present = [...document.querySelectorAll(css ? 'link[rel="stylesheet"]' : "script[src]")]
      .some(element => (css ? element.href : element.src) === url);
    if (present) return Promise.resolve();

    const pending = new Promise((resolve, reject) => {
      const element = document.createElement(css ? "link" : "script");
      if (css) {
        element.rel = "stylesheet";
        element.href = url;
      } else {
        element.src = url;
        element.async = false;
      }
      element.onload = resolve;
      element.onerror = () => {
        element.remove();
        loads.delete(file);
        reject(new Error("Не удалось загрузить " + file));
      };
      document.head.append(element);
    });
    loads.set(file, pending);
    return pending;
  }

  window.RH_COMPONENTS = { load, prepare: text => Promise.all(template(text).map(load)) };
})();
