export const drafts = [
  {
    id: "ct-perfusion",
    title: "КТ-перфузия головного мозга",
    keywords: "ктп перфузия мозга онмк инсульт ctp brain perfusion",
    zone: "head",
    load: () => import("./ct-perfusion/study.mjs")
  }
];
