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
  }
];
