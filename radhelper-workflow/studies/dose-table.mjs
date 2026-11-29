import { dec } from "../js/calculators/dose.mjs";
import { chestDose, headDose, maxDLP } from "./dose-parameters.mjs";

// МУ 2.6.1.2944-11 (ред. 2019), табл. 6.1. Для КТА ног с захватом
// аорты и таза и для кисти использованы оценки из источников ниже.
const extremities = { k: 0.00020, digits: 5 };
const hand = { k: 0.00022, digits: 5 };
const headPhantom = `Head ${headDose.phantomCm}`;
const bodyPhantom = `Body ${chestDose.phantomCm}`;
const REGIONS = {                                    // таблица 6.1 МУ: область → коэффициент, мЗв/(мГр·см)
  head:       { name: "голова",                  ph: headPhantom, k: headDose.coefficient, digits: headDose.digits },
  neck:       { name: "шея",                     ph: headPhantom, k: 0.0060, digits: 4 },
  headneck:   { name: "голова + шея",            ph: headPhantom, k: 0.0025, digits: 4 },
  chest:      { name: "грудная клетка",          ph: bodyPhantom, k: chestDose.coefficient, digits: chestDose.digits },
  abd:        { name: "брюшная полость",         ph: bodyPhantom, k: 0.014, digits: 3 },
  pelvis:     { name: "таз",                     ph: bodyPhantom, k: 0.015, digits: 3 },
  chabd:      { name: "грудь + живот",           ph: bodyPhantom, k: 0.013, digits: 3 },
  abdpel:     { name: "живот + таз",             ph: bodyPhantom, k: 0.015, digits: 3 },
  chabdpel:   { name: "грудь + живот + таз",     ph: bodyPhantom, k: 0.014, digits: 3 },
  // Коэффициент МУ применим только при облучении собственно нижних конечностей.
  legs:       { name: "нижние конечности",       ph: bodyPhantom, ...extremities,
                note: `Коэффициент ${dec(extremities.k, extremities.digits)} относится ТОЛЬКО к нижним конечностям без захвата живота и таза.` },
  // В МУ 2.6.1.2944-11 (табл. 6.1) нет k для протяжённой КТА «аорта + таз + ноги».
  ctaLegs:    { short: "КТА ног", name: "аорта + таз + ноги",       ph: bodyPhantom, k: 0.0062, digits: 4,
                note: "Ориентировочная оценка для КТА нижних конечностей с захватом аорты и таза (Saltybaeva et al., 2014). Это НЕ коэффициент таблицы 6.1 МУ. При ином охвате сканирования число может быть неверным." },
  hand:       { name: "кисть / запястье",        ph: bodyPhantom, ...hand,
                note: `Для кисти/запястья k=${dec(hand.k, hand.digits)} взят из клинической литературы (2020), в таблице 6.1 МУ верхние конечности отсутствуют. Это ориентировочная оценка.` },
  whole:      { name: "всё тело",                ph: bodyPhantom, k: 0.017, digits: 3 },
};
const STUDIES = [                                    // [группа, [исследование, область]]
  ["Голова и шея", [
    ["Головной мозг", "head"], ["КТ-перфузия головного мозга", "head"], ["Пазухи носа", "head"],
    ["Височные кости", "head"], ["Шея", "neck"], ["КТА БЦА", "neck"], ["Голова + шея одним сканом", "headneck"]]],
  ["Позвоночник", [
    ["Шейный отдел", "neck"], ["Грудной отдел", "chest"], ["Поясничный отдел", "abd"],
    ["Грудной + поясничный", "chabd"]]],
  ["Грудь", [
    ["ОГК (лёгкие)", "chest"], ["КТА ТЭЛА", "chest"], ["КТА грудной аорты", "chest"]]],
  ["Живот и таз", [
    ["Брюшная полость", "abd"], ["Почки, в т. ч. нативно", "abd"], ["Почки + мочевой пузырь, писография", "abdpel"],
    ["КТА брюшной аорты", "abd"], ["Таз", "pelvis"], ["Живот + таз", "abdpel"]]],
  ["КТА нижних конечностей", [
    ["МСКТ АГ нижних конечностей (от аорты до стоп)", "ctaLegs"]]],
  ["КТ суставов конечностей", [
    ["КТ кисти / запястья", "hand"],
    ["КТ голеностопного сустава", "legs"],
    ["КТ стопы", "legs"]]],
  ["Несколько областей одним сканом", [
    ["Грудь + живот", "chabd"], ["Грудь + живот + таз", "chabdpel"], ["Вся аорта (грудная + брюшная)", "chabdpel"],
    ["Всё тело", "whole"]]],
];

export const doseTable = {
  regions: REGIONS,
  studies: STUDIES,
  defaultRegion: "ctaLegs",
  maxDLP,
  guideline: "https://sudact.ru/law/mu-2612944-11-261-ioniziruiushchee-izluchenie-radiatsionnaia-bezopasnost/metodicheskie-ukazaniia/6/tablitsa-6.1/",
  ctaLegsSource: "https://pubmed.ncbi.nlm.nih.gov/24937693/",
  handSource: "https://www.mdpi.com/2077-0383/9/11/3609"
};
