(function () {
  const script = document.currentScript;
  const { pages, protocols, origin } = window.RH_PUBLIC_REGISTRY;
  const root = new URL("../../", script.src);
  const entry = script.dataset.entry;
  const url = (key, base = root) => Object.hasOwn(pages, key) ? new URL(pages[key].path, base) : null;
  const protocolKey = id => Object.hasOwn(protocols, id) ? protocols[id] : null;
  function protocolUrl(id, base = root) {
    const key = protocolKey(id);
    const target = url(key, base);
    if (key?.startsWith("protocol:") && key !== "protocol:" + id) {
      target.searchParams.set("protocol", id);
    }
    return target;
  }
  function applyMetadata(key) {
    const page = pages[key];
    document.title = page.title;
    document.querySelector('meta[name="description"]').content = page.description;
    document.querySelector('link[rel="canonical"]').href = new URL(page.path, origin);
  }

  window.RH_SITE = {
    entry, root, url, protocolKey, protocolUrl, applyMetadata, page: key => pages[key],
    publicUrl: key => url(key, origin),
    publicProtocolUrl: id => protocolUrl(id, origin)
  };
  const base = document.querySelector("base");
  if (base) base.href = document.baseURI;

  const params = new URLSearchParams(location.search);
  const hash = location.hash;
  const guideKey = "guide:" + hash.slice(1);
  let next;
  if (entry === "rad") {
    if (params.size === 1 && params.has("lab")) {
      next = url(guideKey) || url("lab");
      if (pages[guideKey]?.audience === "оба") next.searchParams.set("lab", "");
    } else if (params.size === 1 && params.has("protocol")) {
      next = protocolUrl(params.get("protocol"));
    } else if (!params.size && pages[guideKey]?.audience !== "лаборант") {
      next = url(guideKey);
    }
  } else if (entry === "lab" && !params.size && pages[guideKey]?.audience !== "врач") {
    next = url(guideKey);
    if (next && pages[guideKey].audience === "оба") next.searchParams.set("lab", "");
  } else if (entry === "workflow") {
    const card = params.get("study") ?? params.get("protocol");
    if (card !== null) {
      next = url("card:" + card);
      if (next) {
        params.delete("study");
        params.delete("protocol");
        next.search = params.toString();
      }
    }
  }
  if (next) {
    next.hash = hash;
    location.replace(next);
  }
})();
