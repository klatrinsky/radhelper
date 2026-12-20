import { chestDose, maxDLP } from "./dose-parameters.mjs";
import { positionFigure, trackingFigures, scanCoverage, preparationActions } from "../js/content.mjs";
import { scanSequence } from "../js/scan-sequence.mjs";
import { venousAccess } from "./cta-access.mjs";

const topogramTip = "На топограмме проверьте полный охват лёгких.";
const breathingTip = "Заранее отрепетировать дыхательную команду по протоколу отделения. Избегать резкого глубокого вдоха и натуживания. Если задержать дыхание трудно, согласовать щадящую команду.";
const roiTip = "ROI — в просвете лёгочного ствола, вдали от стенки; избегать попадания в аорту, верхнюю полую вену или дефект наполнения.";
const thresholdTip = "Порог, задержку и альтернативный способ синхронизации определяет местный протокол.";
const trackingTip = "Если болюс не отслеживается штатно, сообщить врачу.";
const roiFigure = {
  image: "./illustrations/cta-pulmonary/tracking-axial.svg",
  alt: "Аксиальная схема. ROI в просвете лёгочного ствола. Аорта и верхняя полая вена отмечены крестиками.",
  caption: "ROI в просвете лёгочного ствола."
};

const pulmonary = {
  title: "КТ-ангиография лёгочных артерий при подозрении на ТЭЛА",
  scan: {
    start: "Выше верхушек лёгких",
    end: "Ниже задних рёберно-диафрагмальных синусов"
  },
  contrast: {
    protocol: "pe",
    intro: "Учебная схема RadHelper для ТЭЛА. Объём, скорость и промывку согласовать с врачом."
  },
  egfr: { notifyAt: 45, goodAbove: 60, mediumAt: 30 },
  quality: {
    acceptableHU: 210, goodHU: 250, maxInputHU: 1000,
    messages: {
      invalid: max => `Проверьте HU. Значение выше ${max} HU может указывать на ошибку ввода или ROI.`,
      incomplete: "Введите HU в лёгочном стволе.",
      weak: "Слабое усиление",
      strong: "Хорошее усиление ствола",
      borderline: "Пограничное усиление",
      aortaBrighter: "Аорта ярче ствола. Проверьте синхронизацию и дыхательную команду.",
      weakHint: "Проверьте венозный доступ, введение и момент запуска.",
      review: "Проверьте ветви и артефакты. Если оценка ограничена, покажите врачу до повторной серии."
    }
  },
  dose: {
    phantom: `Body ${chestDose.phantomCm}`, coefficient: chestDose.coefficient, digits: chestDose.digits, maxDLP,
    label: "Грудная клетка",
    region: "грудной клетки"
  },
  references: [
    ["ESC / Fleischner Society и соавт. Консенсус по КТА при острой ТЭЛА, 2025",
      "", "https://academic.oup.com/ehjcimaging/article/26/7/1085/8123211"],
    ["CSTR / CAR. Выполнение КТА при подозрении на острую ТЭЛА",
      "", "https://doi.org/10.1177/08465371211000737"],
    ["ACR. КТ грудной клетки, охват и дыхательная команда",
      "", "https://www.acr.org/-/media/ACR/Files/Practice-Parameters/CT-Thoracic.pdf"],
    ["ACR. Безопасность введения контрастных препаратов",
      "", "https://www.acr.org/clinical-resources/clinical-tools-and-reference/contrast-manual"],
    ["ACR / NKF. Внутривенный йодсодержащий контраст при нарушении функции почек",
      "", "https://doi.org/10.1148/radiol.2019192094"],
    ["RCR. Аудит усиления лёгочного ствола при КТА",
      "", "https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/adequate-contrast-enhancement-of-ct-pulmonary-angiograms/"],
    ["МУ 2.6.1.2944-11, ред. 2019. Оценка дозы по DLP, табл. 6.1",
      "", "https://internet-law.ru/documents/dop_documents/23/gost_28643/0/mu_2.html"],
    ["RadHelper. Локальные инструменты и схемы",
      "assets/js/widgets.js (egfr, contrast-volume / pe, quality-check / pe, dose-dlp / chest); content/guides/roi.md, quality.md, catheter-faq.md."]
  ]
};

pulmonary.phases = [
  {
    id: "before",
    steps: [
      {
        id: "preparation", title: "Подготовка", content: "preparation_content", widget: "egfr",
        tips: [
          "Уточнить предыдущие реакции именно на йодсодержащий контраст, заболевания почек, приём метформина и возможную беременность. Проверить готовность к неотложной помощи.",
          "При ОПП, тяжёлой реакции в анамнезе или нестабильном состоянии тактику определяет врач. СКФ по креатинину оценивают при стабильной функции почек. Подсказка при СКФ ≤ 45 — локальное правило информирования врача."
        ]
      },
      {
        id: "contrast", title: "Контраст и инжектор", widget: "contrast-cta",
        tips: [
          "При наличии массы и роста калькулятор показывает ИМТ. Предупреждение по ИМТ требует согласования параметров с врачом.",
          "Длительность введения РКП рассчитана по объёму и скорости из программы инжектора. Пробная промывка во время не входит.",
          "Объём и скорость зависят от доступа, пациента и протокола отделения. Значения учебной программы согласовать до введения."
        ]
      },
      {
        id: "position", title: "Укладка пациента", content: "position_content",
        tips: [
          "На схеме — вариант головой вперёд. Ориентацию и центрирование грудной клетки уточните по локальному протоколу.",
          "Если пациент не может поднять руки или лежать на спине, согласуйте укладку. Проверьте свободный ход магистрали."
        ]
      },
      {
        id: "access", title: "Венозный доступ", content: "access_content",
        tips: [
          "Выберите надёжный периферический доступ. Проверьте вену и магистраль пробной промывкой. Скорость и давление — в пределах инструкции к системе введения.",
          "Кисть, сомнительный доступ или ограничения на стороне доступа согласовать заранее. Порт или ЦВК — с разрешения врача, при подтверждённой совместимости с инжектором."
        ]
      }
    ]
  },
  {
    id: "during",
    steps: [
      {
        id: "scan", title: "Границы и фаза", content: "scan_content",
        tips: [
          "Возможны оба направления сканирования. При выраженной одышке врач может предпочесть проход от оснований к верхушкам.",
          breathingTip
        ]
      },
      {
        id: "tracking", title: "Bolus Tracking", content: "tracking_figure",
        tips: [
          roiTip,
          thresholdTip + " " + trackingTip
        ]
      }
    ]
  },
  {
    id: "after",
    steps: [
      {
        id: "quality", title: "Контроль качества", content: "quality_content", widget: "quality-pulmonary",
        tips: [
          "Измерять HU в просвете на диагностической серии, вдали от стенки, дефекта наполнения и артефактов.",
          "Пороги 210 и 250 HU перенесены из RadHelper как ориентиры усиления. Оценить видимость периферических ветвей, дыхательные артефакты и полосы от верхней полой вены. Решение о повторе принимает врач."
        ]
      },
      { id: "dose", title: "Лучевая нагрузка", widget: "dose-pulmonary" }
    ]
  }
];

pulmonary.layout = "pulmonary";
pulmonary.sequence = {
  html: scanSequence([
    { id: "topogram", title: "Топограмма", tip: `<p>${topogramTip}</p>` },
    { id: "native", title: "Нативная серия грудной клетки",
      tip: "<p>Если нативная серия предусмотрена локальным протоколом, согласуйте охват с врачом.</p>" },
    { id: "roi", title: "Контрольный срез и ROI",
      tip: `<p>${roiTip}</p><p>${thresholdTip}</p>${trackingFigures([roiFigure])}` },
    { id: "tracking", title: "Болюс-трекинг", tip: `<p>${thresholdTip} ${trackingTip}</p>` },
    { id: "arterial", title: "Артериальная фаза", trigger: "Срабатывание триггера", tip: `<p>${breathingTip}</p>` }
  ])
};
pulmonary.scanMarkers = { top: .415, bottom: .813, left: .09, right: .9, arrowAtTop: true };

pulmonary.review = { title: "Что согласовать с врачом", html: `
  <ul>
    <li>Применимость локальной схемы RadHelper, объём контраста и промывки, концентрацию, скорость и допустимый доступ.</li>
    <li>Порог и задержку Bolus Tracking, направление прохода и дыхательную команду, особенно при выраженной одышке.</li>
    <li>Критерии диагностического усиления, допустимые артефакты и показания к повторной серии.</li>
    <li>Тактику при ОПП, реакции на контраст или беременности. Правило оповещения при СКФ ≤ 45 здесь локальное.</li>
    <li>Охват при дополнительных сериях и применимость коэффициента DLP для указанного на аппарате фантома.</li>
  </ul>
` };

pulmonary.content = {
  position_content: positionFigure({
    image: "./illustrations/cta-pulmonary/position.webp",
    alt: "Пациент лежит на спине, головой к гентри. Обе руки вытянуты за голову.",
    caption: "На спине. Головой вперёд на схеме.",
    callout: "Руки за голову, если пациент может. Грудная клетка по изоцентру."
  }),
  tracking_figure: trackingFigures([
    {
      image: "./illustrations/cta-pulmonary/tracking-scout.jpeg",
      alt: "Топограмма с линией на уровне лёгочного ствола",
      caption: "Срез на уровне лёгочного ствола"
    },
    roiFigure
  ]),
  scan_content: scanCoverage({
    ...pulmonary.scan,
    image: "./illustrations/cta-pulmonary/scan.webp",
    alt: "Выше верхушек и ниже задних рёберно-диафрагмальных синусов.",
    fallback: "Выше верхушек и ниже задних рёберно-диафрагмальных синусов.",
    startLabel: "Верхняя граница", endLabel: "Нижняя граница",
    modes: ["Фаза лёгочных артерий. Направление по протоколу.", "Дыхательная команда · без резкого глубокого вдоха."],
    note: topogramTip
  }),
  preparation_content: preparationActions([["Спросить", "Реакции на контраст, болезни почек, метформин, беременность. Уточнить, переносит ли пациент укладку и задержку дыхания."]]) +
    `<p class="inline-warning">Предыдущая реакция на контраст, ОПП или нестабильное состояние → сообщить врачу.</p>`,
  quality_content: `
    <p>Проверьте, что лёгкие охвачены целиком и просвет ветвей различим без значимых артефактов.</p>
    <div class="fields" id="quality-fields">
      <div>
        <label for="quality-hu">Лёгочный ствол, HU</label>
        <input id="quality-hu" type="text" inputmode="decimal" autocomplete="off" aria-describedby="quality-verdict">
      </div>
      <div>
        <label for="quality-aorta">Восходящая аорта, HU · необязательно</label>
        <input id="quality-aorta" type="text" inputmode="decimal" autocomplete="off" aria-describedby="quality-verdict">
      </div>
    </div>
    <div id="quality-verdict" role="status"></div>
  `,
  access_content: venousAccess(),
};

export default pulmonary;
