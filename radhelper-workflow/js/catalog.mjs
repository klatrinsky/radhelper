// Добавьте сюда карточку и загрузчик модуля исследования.
export const catalog = [
  {
    id: "cta-legs",
    title: "КТ-ангиография артерий нижних конечностей",
    load: () => import("../studies/cta-legs.mjs")
  },
  {
    id: "cta-pulmonary",
    title: "КТ-ангиография лёгочных артерий при подозрении на ТЭЛА",
    load: () => import("../studies/cta-pulmonary.mjs")
  },
  {
    id: "ct-brain",
    title: "КТ головного мозга без контрастирования",
    load: () => import("../studies/ct-brain.mjs")
  },
  {
    id: "ct-sinus",
    title: "КТ придаточных пазух носа",
    load: () => import("../studies/ct-sinus.mjs")
  },
  {
    id: "ct-neck",
    title: "КТ органов шеи",
    load: () => import("../studies/ct-neck.mjs")
  },
  {
    id: "ct-abdomen",
    title: "Многофазная КТ органов брюшной полости",
    keywords: "обп очаги печени поджелудочная железа острый живот малый таз",
    load: () => import("../studies/ct-abdomen.mjs")
  },
  {
    id: "ct-enterography",
    title: "КТ-энтерография",
    load: () => import("../studies/ct-enterography.mjs")
  },
  {
    id: "cta-bca",
    title: "МСКТ-ангиография брахиоцефальных артерий",
    load: () => import("../studies/cta-bca.mjs")
  },
  {
    id: "cta-aorta-thoracic",
    title: "КТ-ангиография грудной аорты",
    load: () => import("../studies/cta-aorta-thoracic.mjs")
  },
  {
    id: "cta-aorta-abdominal",
    title: "КТ-ангиография брюшной аорты",
    load: () => import("../studies/cta-aorta-abdominal.mjs")
  },
  {
    id: "cta-aorta-full",
    title: "КТ-ангиография грудной и брюшной аорты",
    load: () => import("../studies/cta-aorta-full.mjs")
  }
];

export async function loadCatalog({ includeDrafts } = {}) {
  if (!includeDrafts) return catalog;
  const { drafts } = await import("../drafts/catalog.mjs");
  return [...catalog, ...drafts];
}
