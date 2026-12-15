import { positionFigure, trackingFigures, scanCoverage, preparationActions } from "../js/content.mjs";
import { venousAccess } from "./cta-access.mjs";
import { doseTable } from "./dose-table.mjs";

const scanRange = "От уровня аортального отверстия диафрагмы до кончиков пальцев обеих стоп.";

const runoff = {
  title: "КТ-ангиография артерий нижних конечностей",
  scan: {
    start: "Уровень аортального отверстия диафрагмы",
    end: "Кончики пальцев обеих стоп",
    equipment: "кВ, мАс/модуляция, pitch и скорость стола — по согласованному протоколу сканера."
  },
  contrast: {
    protocol: "legs",
    intro: "Учебный расчёт. Объём и скорость согласовать."
  },
  egfr: { notifyAt: 45, goodAbove: 60, mediumAt: 30 },
  quality: {
    acceptableHU: 200, goodHU: 250, maxInputHU: 1000,
    messages: {
      high: max => `Больше ${max} HU. Проверьте число и положение кружка.`,
      invalid: "Введите число, например 280.",
      incomplete: "Введите HU и укажите, видны ли артерии голеней.",
      aorta: (hu, weak, strong) => "Аорта " + hu + " HU" + (weak ? " — мало." : !strong ? " — на грани." : "."),
      weak: "Слабо",
      distal: "Проверить голени",
      strong: "Хорошее усиление",
      borderline: "Усиление на границе",
      distalHint: "Возможны ранний проход, медленный кровоток или окклюзия. Перед повтором — врачу."
    }
  },
  references: [
    ["RadHelper. Калькулятор контраста и локальные памятки",
      "assets/js/widgets.js (egfr, contrast-volume, quality-check, dose-dlp), content/guides/contrast-volume.md, contrast-questions.md, catheter-faq.md, injector.md, roi.md, quality.md и check-legs.md"],
    ["ACR Manual on Contrast Media. Подготовка, безопасность введения и реакции",
      "", "https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Contrast-Manual"],
    ["ESUR. Почечные риски при введении контрастных препаратов",
      "", "https://esur-cm.org/index.php/en/b-renal-adverse-reactions"],
    ["Pollak и соавт. Границы КТА аорты и артерий нижних конечностей",
      "", "https://pmc.ncbi.nlm.nih.gov/articles/PMC3504350/"],
    ["Horehledova и соавт., 2018. КТА ног и оценка качества контрастирования",
      "", "https://doi.org/10.1007/s00270-018-1979-z"]
  ]
};

runoff.phases = [
  {
    id: "before",
    steps: [
      {
        id: "preparation", title: "Подготовка", content: "preparation_content", widget: "egfr",
        tips: [
          "Уточнить сторону симптомов, операции, гипертиреоз и приём метформина. Проверить рСКФ по местному порядку. Порог в памятке — 30 мл/мин/1,73 м².",
          "Проверить готовность к неотложной помощи. Объяснить, как сообщить о боли, припухлости или ухудшении самочувствия."
        ]
      },
      {
        id: "contrast", title: "Контраст и инжектор", widget: "contrast-cta",
        tips: [
          "Объём и скорость пересчитываются по концентрации. Длительность введения РКП рассчитана по значениям из программы инжектора. Пробная промывка во время не входит."
        ]
      },
      {
        id: "position", title: "Укладка пациента", content: "position_content",
        tips: [
          "Средняя линия — по лазеру. Стопы нейтрально, если пациенту удобно.",
          "Снять металл. Проверить ход стола и магистрали. При травме или ограничении подвижности согласовать положение с врачом."
        ]
      },
      {
        id: "access", title: "Венозный доступ", content: "access_content",
        tips: [
          "В памятке RadHelper предпочтительна правая локтевая вена. Проверить допустимые скорость и предел давления по инструкции к системе введения. Катетер одного калибра может иметь разные пределы.",
          "Кисть, сомнительный доступ, лимфостаз или удаление лимфоузлов на стороне доступа — согласовать. Руку с диализной фистулой исключить.",
          "Порт или ЦВК — с разрешения врача и при подтверждённой совместимости с инжектором."
        ]
      }
    ]
  },
  {
    id: "during",
    steps: [
      {
        id: "scan", title: "Границы и фазы", content: "scan_content",
        tips: [runoff.scan.equipment, "Проверить охват стентов и шунтов, если они входят в задачу."]
      },
      { id: "tracking", title: "Bolus Tracking", content: "tracking_figure" }
    ]
  },
  {
    id: "after",
    steps: [
      {
        id: "quality", title: "Контроль качества", content: "quality_content", widget: "quality-legs",
        tips: ["HU измеряют в просвете аорты на артериальной серии, вдали от кальцинатов. Плотность в аорте не заменяет оценку голеней и стоп."]
      },
      { id: "dose", title: "Лучевая нагрузка", widget: "dose-legs" }
    ]
  }
];

runoff.layout = "legs";
runoff.sequence = true;
runoff.scanMarkers = { top: .391, bottom: .977, left: .14, right: .85 };

runoff.quality.weakChecks = [
  ["Где стоял кружок? Проверьте просвет аорты.", "#tracking"],
  ["Где стоял катетер? Проверьте вену и калибр.", "#access"],
  ["Совпал ли объём с расчётом?", "#contrast"],
  ["Инжектор останавливался по давлению?"],
  ["Был отёк в месте укола?"],
  ["Покажите исследование врачу."]
];
runoff.dose = doseTable;

runoff.content = {
  position_content: positionFigure({
    image: "./illustrations/cta-legs/position.webp",
    width: 1200, height: 600,
    alt: "Пациент лежит на спине. Руки прямые и вытянуты за голову слева, ноги параллельны, стопы направлены вправо в отверстие томографа.",
    caption: "На спине, ногами в гентри",
    callout: "Руки вытянуты за голову, ноги параллельно. Стол по изоцентру."
  }),
  tracking_figure: trackingFigures([
    {
      image: "./illustrations/cta-legs/tracking-scout.jpeg",
      alt: "Топограмма с линией среза мониторинга на уровне почек",
      caption: "Срез мониторинга на уровне почек"
    },
    {
      image: "./illustrations/cta-legs/tracking-axial.svg",
      alt: "Аксиальная схема. ROI в просвете брюшной аорты.",
      caption: "ROI в просвете аорты, вдали от стенки, кальцинатов и тромба."
    }
  ]),
  scan_content: scanCoverage({
    ...runoff.scan,
    image: "./illustrations/cta-legs/scan.webp",
    alt: "Границы сканирования. " + scanRange,
    fallback: scanRange,
    startLabel: "Старт", endLabel: "Конец",
    direction: "Сверху вниз"
  }),
  preparation_content: preparationActions([["Спросить", "Реакции на контраст, почки, метформин, беременность."]]),
  quality_content: `
    <p>Проверьте охват от уровня аортального отверстия диафрагмы до кончиков пальцев обеих стоп и различимость просвета артерий без смаза.</p>
    <div class="fields" id="quality-fields">
      <div>
        <label for="quality-hu">Брюшная аорта, HU</label>
        <input id="quality-hu" type="text" inputmode="decimal" autocomplete="off" placeholder="Например, 280" aria-describedby="quality-verdict">
      </div>
      <fieldset class="quality-options">
        <legend>Артерии голеней видны?</legend>
        <label><input type="radio" name="quality-shins" value="yes"> Да</label>
        <label><input type="radio" name="quality-shins" value="no"> Нет</label>
      </fieldset>
    </div>
    <div id="quality-verdict" role="status"></div>
  `,
  access_content: venousAccess(),
};

export default runoff;
