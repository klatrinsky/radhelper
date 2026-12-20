import { positionFigure, scanCoverage } from "../js/content.mjs";
import { contrastCore } from "../js/calculators/contrast.mjs";
import { venousAccess } from "./cta-access.mjs";
import { doseTable } from "./dose-table.mjs";

const step = (id, title, extra) => ({ id, title, content: id, ...extra });
const qualityChecks = [
  ["distension", "Петли тонкой кишки, включая терминальный отдел подвздошной кишки, достаточно расправлены для оценки стенки?",
    "Недостаточное растяжение. Уточните, какие отделы ограниченно оценимы, и сообщите врачу."],
  ["enhancement", "Усиление стенки кишки и мезентериальных сосудов достаточное?",
    "Недостаточное усиление. Сверьте фактическое введение контраста и время запуска серии, сообщите врачу."],
  ["coverage", "Вся запланированная область попала в серию?",
    "Неполный охват. Укажите, какой участок не вошёл в серию, и сообщите врачу."],
  ["artifacts", "Изображения позволяют оценить кишку без помех от движения или металла?",
    "Артефакты мешают оценке. Покажите врачу, какие отделы затронуты."],
  ["archive", "Аксиальная серия, корональные MPR и отчёт о дозе переданы в архив?",
    "Комплект неполный. Проверьте отправку недостающих материалов в архив."]
];

export default {
  title: "КТ-энтерография",
  subtitle: "Взрослые (18+) · питьевая вода · параметры для локального согласования",
  phases: [
    { id: "before", steps: [
      step("preparation", "Подготовка пациента"),
      step("oral-checklist", "Сверка подготовки"),
      step("contrast", "Внутривенное контрастирование", { widget: "contrast-local" }),
      step("access", "Венозный доступ"),
      step("position", "Укладка пациента")
    ] },
    { id: "during", steps: [
      step("scan", "Границы сканирования", { className: "coverage-block" }),
      step("scan-program", "Программа сканирования")
    ] },
    { id: "after", steps: [
      step("quality", "Контроль качества", { widget: "quality-review" }),
      step("errors", "Типичные технические ошибки"),
      { id: "dose", title: "Лучевая нагрузка", size: "wide", className: "dose", widget: "dose-regional" }
    ] }
  ],
  scanMarkers: { top: 0.319, bottom: 0.886, left: 0.09, right: 0.91, showArrow: false },
  dose: {
    regions: { abdpel: doseTable.regions.abdpel },
    studies: [["Анатомический охват", [[doseTable.regions.abdpel.name, "abdpel"]]]],
    defaultRegion: "abdpel",
    maxDLP: doseTable.maxDLP,
    guideline: "https://meganorm.ru/Data2/0/4294789/4294789836.pdf#page=7"
  },
  contrast: {
    coefficients: contrastCore.coefficients,
    concentrations: contrastCore.concentrations,
    validWeight: contrastCore.validWeight,
    maxVolume: contrastCore.maxVolume,
    flow: contrastCore.targetFlows.routine,
    intro: "Расчёт объёма по существующей ветке «Не ангиография» LabHelper. Препарат и параметры введения сверяют с его инструкцией и локальным протоколом."
  },
  content: {
    preparation: `
      <p id="oral-contrast">Подготовку водой проводит медсестра отделения.</p>
      <details>
        <summary>Как подготовить пациента</summary>
        <p><strong>Подготовка к КТ-энтерографии</strong></p>
        <p>Локальная схема с питьевой водой для взрослых, параметры подлежат согласованию в отделении.</p>
        <p><strong>За 4–6 часов:</strong> не есть твёрдую пищу и не пить ничего, кроме негазированной воды. Постоянные лекарства не отменять; слабительные и клизмы не требуются.</p>
        <p><strong>Объём воды:</strong> 1000–1350 мл (до 1,5 л) обычной негазированной воды комнатной температуры.</p>
        <p><strong>Режим приёма:</strong> пить равномерно, небольшими порциями (не залпом), в течение 30 минут непосредственно перед исследованием.</p>
        <p><strong>Время сканирования:</strong> начинать через 30 минут от начала приёма воды.</p>
        <p><strong>Перед укладкой:</strong> при необходимости выпить последние 150–200 мл прямо перед сканированием для расправления желудка и двенадцатиперстной кишки.</p>
        <p>Составлено на основании рекомендаций <a href="https://gravitas.acr.org/PPTS/DownloadPreviewDocument?DocId=75&amp;ReleaseId=2#page=3" target="_blank" rel="noopener noreferrer">ACR–SABI–SAR–SPR Practice Parameter for the Performance of CT Enterography (2025)</a> и <a href="https://doi.org/10.1007/s00330-016-4615-9" target="_blank" rel="noopener noreferrer">консенсуса ESGAR/ESPR (European Radiology, 2017)</a>.</p>
        <p>ACR предпочитает специализированные нейтральные препараты и указывает интервал 30 минут от начала питья при использовании только воды. Объём и температура воды, а также размер последней порции относятся к локальной схеме.</p>
      </details>
    `,
    "oral-checklist": `
      <p class="mini-note checklist-instruction" id="oral-checklist-instruction">Отметьте оба пункта, чтобы открыть следующие этапы карты.</p>
      <div class="checklist" role="group" aria-labelledby="oral-checklist-title" aria-describedby="oral-checklist-instruction">
        <label><input type="checkbox">Сверено время первого глотка</label>
        <label><input type="checkbox">Сверен фактически выпитый объём воды</label>
      </div>
    `,
    contrast: `
      <p>До введения уточните реакции на йодсодержащий контраст и проверьте функцию почек по правилам отделения. При прошлой реакции или остром повреждении почек согласуйте введение с врачом.</p>
      <p>Для оценки усиления стенки тонкой кишки используют внутривенный йодсодержащий препарат. Ориентир для скорости введения — 3–4 мл/с при подходящем венозном доступе. Скорость, промывку и допустимое давление уточняют перед вводом.</p>
    `,
    access: venousAccess() + `
      <p class="mini-note">Виджет оценивает доступ для штатного ориентира «Не ангиография» 3 мл/с. Для другой скорости проверьте выбранный доступ по параметрам фактического введения.</p>
    `,
    position: positionFigure({
      image: "./illustrations/cta-pulmonary/position.webp",
      width: 1200, height: 600,
      alt: "Пациент лежит на спине на столе томографа, руки вытянуты за голову.",
      caption: "На спине, руки над головой при возможности.",
      callout: "Отцентрируйте пациента и отработайте короткую задержку дыхания перед серией."
    }),
    scan: scanCoverage({
      image: "./illustrations/aorta/scan.webp",
      alt: "Учебная прямая топограмма. Линии на уровне куполов диафрагмы и лобкового симфиза.",
      fallback: "Брюшная полость и малый таз от куполов диафрагмы до лобкового симфиза.",
      start: "Купола диафрагмы", end: "Лобковый симфиз",
      startLabel: "Верхняя граница", endLabel: "Нижняя граница",
      note: "При известной или подозреваемой болезни Крона включите промежность для оценки перианальных осложнений."
    }),
    "scan-program": `
      <p>Используйте утверждённую программу КТ-энтерографии на вашем томографе.</p>
      <p>Если отдельной программы нет, для плановой КТ-энтерографии при болезни Крона используйте одну портально-венозную серию с задержкой <strong>около 70 секунд от начала внутривенного введения контраста</strong>.</p>
      <p>Нативную серию добавляют по отдельному клиническому показанию и назначению врача.</p>
      <p class="mini-note"><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12634764/" target="_blank" rel="noopener noreferrer">Рекомендации ESGAR по КТ-энтерографии</a></p>
    `,
    quality: `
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
    errors: `
      <ul>
        <li>Слишком раннее сканирование, длительное ожидание после питья или неполный приём воды ухудшают растяжение петель. Спавшаяся стенка может имитировать утолщение.</li>
        <li>Отсчёт задержки от конца болюса смещает фазу. Сверьте начало введения и фактическую скорость.</li>
        <li>Обрезанный малый таз, движение и толстые реконструкции затрудняют оценку мелких изменений и свищей.</li>
      </ul>
    `
  },
  references: [
    ["ACR–SABI–SAR–SPR · КТ-энтерография, подготовка водой и параметры съёмки", "", "https://gravitas.acr.org/PPTS/DownloadPreviewDocument?DocId=75&ReleaseId=2"],
    ["Baker et al. · CT enterography for Crohn’s disease: optimal technique and imaging issues", "", "https://pubmed.ncbi.nlm.nih.gov/25637126/"],
    ["Ilangovan et al. · CT enterography: review of technique and practical tips", "", "https://pmc.ncbi.nlm.nih.gov/articles/PMC3474054/"],
    ["Консенсус SAR · КТ- и МР-энтерография при болезни Крона", "", "https://doi.org/10.1148/radiol.2018171737"],
    ["ACR · Manual on Contrast Media", "", "https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Contrast-Manual"]
  ]
};
