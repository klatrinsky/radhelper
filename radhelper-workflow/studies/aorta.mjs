import { adultCt } from "./adult-ct.mjs";

export const accAha = ["ACC/AHA · диагностика заболеваний аорты и острого аортального синдрома", "", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10784847/"];
export const bsci = ["BSCI / BSCCT · КТ при подозрении на острый аортальный синдром", "", "https://pmc.ncbi.nlm.nih.gov/articles/PMC4985448/"];
export const esvs = ["ESVS 2024 · аневризмы брюшной аорты и подвздошных артерий", "", "https://iris.unito.it/retrieve/6f776ee6-73cf-4149-bb9a-ea9fb6303188/ESVS%20Guidelines%20AAA%202024.pdf"];
export const descendingRoi = {
  folder: "cta-aorta-thoracic", level: "бифуркации трахеи",
  vessel: "нисходящая грудная аорта", avoid: "лёгочный ствол"
};

export function aorticCt(data) {
  return adultCt({
    ...data,
    position: [true, "На спине. Руки над головой, если позволяет состояние.", data.positionCallout],
    scan: { image: "aorta/scan.webp", projection: "прямая", ...data.scan },
    contrast: data.contrast?.protocol ? data.contrast : {
      baseVolume: [80, 100], minConcentration: 350,
      intro: "Локальная ветка RadHelper для отдельного отдела аорты. Проверьте объём, доступ и длительность болюса.",
      ...data.contrast
    },
    qualityTips: [
      "Границы 200 и 250 HU взяты из RadHelper. При оценке острого аортального синдрома BSCI / BSCCT указывают цель не ниже 250 HU в аорте.",
      ...data.qualityTips
    ],
    references: [
      ...data.references, accAha, bsci,
      ["RadHelper · контраст, ROI, качество и доза", "content/guides/roi.md, contrast-volume и dose-dlp. assets/js/widgets.js, quality-check / aorta."]
    ]
  });
}
