window.RH_RENDER_CATALOG = function renderCatalog(studies, references, protocolUrl, studyUpdateKeys) {
  const categories = new Map([
    ["ct", "Компьютерная томография и ангиография"],
    ["xr", "Рентгенография"],
    ["mmg", "Маммография"],
    ["dxa", "Денситометрия"],
    ["constructors", "Интерактивные конструкторы"],
    ["calculations", "Калькуляторы и классификации"],
    ["references", "Справочники и памятки"]
  ]);
  const groupFor = v => {
    if (v.kind === "page" || v.kind === "tool") return "constructors";
    const modality = v.modality.toLowerCase();
    if (modality.includes("кт")) return "ct";
    if (modality.includes("рентген")) return "xr";
    if (modality.includes("мамм") || modality === "ммг") return "mmg";
    if (modality.includes("денсит")) return "dxa";
    return "constructors";
  };
  const site = window.RH_SITE;
  const items = studies.flatMap(study => {
    const included = new Set();
    const catalogGroup = study.variants.find(v => v.catalogGroup)?.catalogGroup;
    return study.variants.flatMap(variant => {
      const url = protocolUrl(variant);
      const key = site?.protocolKey(variant.f.replace(/\.md$/i, ""));
      const address = key || study.title;
      if (included.has(address)) return [];
      included.add(address);
      return [{ title: key ? site.page(key).heading : study.title, href: url.href,
        category: groupFor(variant), catalogGroup, updateKeys: studyUpdateKeys(study) }];
    });
  }).concat(references);
  if (!items.length) return;

  const catalog = document.getElementById("catalog");
  const groups = catalog.querySelector(".search-groups");
  groups.replaceChildren();
  for (const [category, label] of categories) {
    const entries = items.filter(item => item.category === category);
    if (!entries.length) continue;
    const group = document.createElement("details");
    group.className = "search-group";
    const summary = document.createElement("summary");
    summary.textContent = label;
    group.append(summary);

    const subgroups = new Map();
    const fallback = entries.some(entry => entry.catalogGroup) ? "Прочее" : "";
    for (const entry of entries) {
      const name = entry.catalogGroup || fallback;
      if (!subgroups.has(name)) subgroups.set(name, []);
      subgroups.get(name).push(entry);
    }

    for (const [name, links] of subgroups) {
      const list = document.createElement("ul");
      let container = group;
      if (name) {
        const subgroup = document.createElement("details");
        subgroup.className = "catalog-subgroup";
        const label = document.createElement("summary");
        label.textContent = name;
        subgroup.append(label);
        group.append(subgroup);
        container = subgroup;
      }
      for (const { title, href, updateKeys } of links) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.textContent = title;
        link.href = href;
        link.dataset.updateItem = updateKeys;
        li.append(link);
        list.append(li);
      }
      container.append(list);
    }
    groups.append(group);
  }
  catalog.hidden = false;
};
