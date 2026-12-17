import { positionFigure, trackingFigures } from "../js/content.mjs";
import { contrastCore } from "../js/calculators/contrast.mjs";
import { venousAccess } from "./cta-access.mjs";
import { doseTable } from "./dose-table.mjs";

const step = (id, title, extra) => ({ id, title, content: id, ...extra });
const { routine, arterial } = contrastCore.targetFlows;
const doseSource = "https://meganorm.ru/Data2/0/4294789/4294789836.pdf#page=7";
const qualityChecks = [
  ["phases", "Все нужные фазы получились?", "Сверьте введение и время запуска. Покажите серии врачу."],
  ["coverage", "Вся нужная область в кадре?", "Покажите врачу, где обрезано."],
  ["artifacts", "Движение и полосы не мешают?", "Покажите врачу, где плохо видно."]
];

export default {
  title: "Многофазная КТ органов брюшной полости",
  subtitle: "Взрослые (18+) · очаги печени, патология поджелудочной железы, острый живот",
  phases: [
    { id: "before", steps: [
      step("preparation", "Подготовка пациента", { widget: "egfr" }),
      step("contrast", "Внутривенное контрастирование", { widget: "contrast-local" }),
      step("access", "Венозный доступ"),
      step("position", "Укладка пациента")
    ] },
    { id: "during", steps: [
      step("scan", "Границы на топограмме"),
      step("tracking", "Болюс-трекинг"),
      step("scan-program", "Программа сканирования", { size: "wide" })
    ] },
    { id: "after", steps: [
      step("quality", "Контроль качества", { size: "wide", widget: "quality-review" }),
      step("dose", "Лучевая нагрузка", { size: "wide", className: "dose", widget: "dose-regional" })
    ] }
  ],
  egfr: { notifyAt: 45, goodAbove: 60, mediumAt: 30, includeNotifyAt: false, includeGoodAt: true },
  contrast: {
    coefficients: contrastCore.coefficients,
    concentrations: contrastCore.concentrations,
    validWeight: contrastCore.validWeight,
    maxVolume: contrastCore.maxVolume,
    localFlow: true,
    intro: "Сверьте расчётный объём с протоколом. Введите заданную скорость для проверки катетера."
  },
  dose: {
    regions: { abd: doseTable.regions.abd, abdpel: doseTable.regions.abdpel },
    studies: [["Анатомический охват", [["Брюшная полость", "abd"], ["Брюшная полость и малый таз", "abdpel"]]]],
    defaultRegion: "abd",
    maxDLP: doseTable.maxDLP,
    guideline: doseSource
  },
  content: {
    preparation: `
      <p>Сверьте назначение и креатинин. Спросите о реакции на контраст, болезнях почек, метформине, гипертиреозе и возможной беременности.</p>
      <p>Сообщите врачу до введения при прошлой реакции, подозрении на острое повреждение почек или предупреждении по СКФ.</p>
    `,
    contrast: `
      <p>Ориентиры RadHelper — <strong>${arterial} мл/с</strong> с артериальной фазой, <strong>${routine} мл/с</strong> при одной портальной фазе.</p>
      <p><strong>По протоколу отделения</strong> выберите препарат, концентрацию, объём, скорость, промывку и предел давления. Проверьте допуск катетера и магистрали.</p>
    `,
    access: venousAccess(),
    position: positionFigure({
      image: "./illustrations/cta-pulmonary/position.webp",
      width: 1200, height: 600,
      alt: "Пациент лежит на спине на столе томографа, руки вытянуты за голову.",
      caption: "На спину. Руки за голову, если можно.",
      callout: "Отцентрируйте пациента. Команда «Спокойно вдохните и задержите дыхание»."
    }),
    scan: `
      <figure>
        <svg class="diagram" viewBox="0 0 360 355" role="img" aria-label="Учебная топограмма. Линии на уровне куполов диафрагмы, гребней подвздошных костей и лонного сочленения.">
          <image y="-148" width="360" height="540" href="./illustrations/aorta/scan.webp"/>
          <line class="guide scan-boundary" x1="36" x2="324" y1="24" y2="24"/>
          <line class="guide scan-boundary" x1="36" x2="324" y1="197" y2="197"/>
          <line class="guide scan-boundary" x1="36" x2="324" y1="331" y2="331"/>
          <text class="marker" x="324" y="18" text-anchor="end">Купола диафрагмы</text>
          <text class="marker" x="324" y="191" text-anchor="end">Гребни подвздошных костей</text>
          <text class="marker" x="324" y="325" text-anchor="end">Лонное сочленение</text>
        </svg>
      </figure>
      <p>Сверьте охват каждой серии. Начало — у куполов диафрагмы.</p>
      <ul>
        <li><strong>ОБП</strong> — до гребней подвздошных костей.</li>
        <li><strong>ОБП с тазом</strong> — до лонного сочленения.</li>
      </ul>
    `,
    tracking: `
      <p>Для болюс-трекинга выберите уровень чревного ствола. Поставьте ROI в просвет аорты, вдали от стенки и кальцинатов.</p>
      ${trackingFigures([
        { image: "./illustrations/topo-celiac.jpg", alt: "Топограмма с линией на уровне чревного ствола", caption: "Уровень среза" },
        { image: "./illustrations/roi-celiac.svg", alt: "ROI в просвете брюшной аорты рядом с нижней полой веной", caption: "Куда ставить ROI" }
      ])}
      <p>Порог запуска (HU) — по протоколу отделения.</p>
    `,
    "scan-program": `
      <p><strong>Серии выбирайте по назначению врача и протоколу отделения.</strong></p>
      <ul>
        <li><strong>Печень.</strong> Уточните, какие фазы нужны для очагов.</li>
        <li><strong>Поджелудочная.</strong> Уточните, нужна ли панкреатическая фаза.</li>
        <li><strong>Острый живот.</strong> Одна портальная фаза, если так назначено. При подозрении на ишемию или кровотечение уточните программу у врача.</li>
      </ul>
      <p><strong>Задержки фаз берите из протокола.</strong> Сверьте начало отсчёта — срабатывание триггера, начало введения или указанный момент предыдущей серии.</p>
    `,
    quality: `
      <ul>
        <li><strong>Поздняя артериальная.</strong> Аорта и печёночные артерии яркие. В воротной вене уже есть контраст. В печёночные вены он ещё не поступил из печени. Селезёнка может быть «пёстрой».</li>
        <li><strong>Портальная.</strong> Печень, воротная и печёночные вены хорошо усилены.</li>
        <li><strong>Отсроченная.</strong> Сверьте задержку и охват, если фаза назначена.</li>
      </ul>
      <details>
        <summary>Плотность печени в HU</summary>
        <p>При обычной плотности печени до контраста ориентир — &gt;110 HU и прирост от 50 HU по сравнению с нативной серией. Измеряйте вне сосудов и очагов. При стеатозе или без нативной серии смотрите на признаки фазы выше.</p>
      </details>
      <p class="mini-note checks-status" id="quality-status" role="status"></p>
      ${qualityChecks.map(([id, question, issue]) => `
        <fieldset class="quality-options" data-quality-check>
          <legend>${question}</legend>
          <label><input type="radio" name="quality-${id}" value="yes">Да</label>
          <label><input type="radio" name="quality-${id}" value="no">Нет</label>
          <p class="inline-warning" data-quality-issue hidden>${issue}</p>
        </fieldset>
      `).join("")}
      <p class="mini-note">Решение о повторной серии принимает врач.</p>
    `,
    dose: `
      <p>Выберите охват каждой серии и введите DLP из отчёта.</p>
    `
  },
  references: [
    ["ACR · Manual on Contrast Media", "", "https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Contrast-Manual"],
    ["AAPM · ориентиры охвата брюшной полости и таза", "", "https://www.aapm.org/pubs/ctprotocols/documents/adultabdomenpelvisct.pdf#page=2"],
    ["ACR LI-RADS · признаки контрастных фаз печени", "", "https://edge.sitecorecloud.io/americancoldf5f-acrorgf92a-productioncb02-3650/media/ACR/Files/RADS/LI-RADS/LI-RADS-CT-MRI-2018-Core.pdf"],
    ["Pascual и соавт. · аорта, селезёнка и печень в позднюю артериальную и портальную фазы", "", "https://pmc.ncbi.nlm.nih.gov/articles/PMC6718786/pdf/#page=10"],
    ["Оценка усиления печени в портально-венозную фазу", "", "https://doi.org/10.1155/2023/9563310"],
    ["Влияние стеатоза на усиление печени", "", "https://doi.org/10.3390/jpm11121255"],
    ["PACT-UK · фазы КТ поджелудочной железы", "", "https://pmc.ncbi.nlm.nih.gov/articles/PMC11203077/"],
    ["ACR · КТ при острой нелокализованной боли в животе", "", "https://acsearch.acr.org/docs/69467/narrative/"],
    ["МУ 2.6.1.3584-19, таблица 6.1 · коэффициенты эффективной дозы", "", doseSource]
  ]
};
