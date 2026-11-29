import { dec } from "../js/calculators/dose.mjs";
import { headDose, maxDLP } from "./dose-parameters.mjs";

const phantom = `${headDose.phantomCm} см`;

export default {
  title: "КТ головного мозга без контрастирования",
  subtitle: "Рутинное исследование взрослых",
  layout: "brain",
  sequence: true,
  dose: { coefficient: headDose.coefficient, maxDLP, phantom },
  phases: [
    { id: "before", steps: [
      { id: "preparation", title: "Подготовка", content: "preparation" },
      { id: "position", title: "Укладка пациента", content: "position" }
    ] },
    { id: "during", steps: [
      { id: "coverage", title: "Границы на топограмме", content: "coverage" },
      { id: "planning", title: "Проверка перед запуском", content: "planning" }
    ] },
    { id: "after", steps: [
      { id: "recon", title: "Реконструкции", content: "recon" },
      { id: "quality", title: "Контроль качества", content: "quality", widget: "quality-checklist" },
      { id: "dose", title: "Лучевая нагрузка", content: "dose", size: "wide", className: "dose", widget: "dose-confirmed" }
    ] }
  ],
  content: {
    preparation: `
      <div class="action-list">
        <div><strong>Сверить пациента и назначение</strong><p>Проверить область исследования и клиническую задачу.</p></div>
        <div><strong>Убрать съёмные предметы в зоне сканирования</strong><p>Очки, серьги, слуховой аппарат, заколки.</p></div>
        <div><strong>Дать команду</strong><p>«Лежите спокойно, голову не двигайте». Дыхание свободное.</p></div>
      </div>
      <details><summary>Подсказки</summary>
        <p>Если пациенту трудно сохранять неподвижность, согласуйте тактику с врачом до исследования.</p>
      </details>
    `,
    position: `
      <figure>
        <button class="figure-zoom" type="button" aria-haspopup="dialog" aria-label="Увеличить схему укладки">
          <svg class="diagram" viewBox="0 0 600 300" role="img" aria-label="Пациент лежит на спине, головой к вертикальному гентри. Руки вдоль туловища, голова в головодержателе.">
            <rect width="600" height="300" fill="#141c2a"/>
            <image width="600" height="300" href="./illustrations/ct-brain/position.webp"/>
            <path class="guide" d="M190 276h172m-9-6 9 6-9 6"/>
          </svg>
        </button>
        <figcaption class="diagram-caption">На спине. Голова по средней линии, без поворота. Центрировать по наружным слуховым проходам.</figcaption>
      </figure>
      <details><summary>Подсказки</summary>
        <p>Используйте головодержатель, если позволяет состояние пациента. Проверьте высоту стола и симметрию укладки.</p>
        <p>При подозрении на травму шеи сохраняйте назначенную иммобилизацию. Положение головы согласуйте с врачом.</p>
      </details>
    `,
    coverage: `
      <figure>
        <button class="figure-zoom" type="button" aria-haspopup="dialog" aria-label="Увеличить схему границ сканирования">
          <svg class="diagram" viewBox="0 0 520 445" role="img" aria-label="Учебная боковая топограмма. Две горизонтальные линии отмечают границы выше макушки и у основания черепа с большим затылочным отверстием.">
            <rect width="520" height="445" fill="#141c2a"/>
            <image width="520" height="520" href="./illustrations/ct-brain/scan.webp"/>
            <line class="guide scan-boundary" x1="69" x2="444" y1="55" y2="55"/>
            <line class="guide scan-boundary" x1="69" x2="444" y1="310" y2="310"/>
            <path class="guide" d="M69 55v255m-5-247 5-8 5 8m-10 239 5 8 5-8"/>
            <text class="marker" x="444" y="43" text-anchor="end">Макушка</text>
            <text class="marker" x="475" y="334" text-anchor="end">Основание черепа</text>
          </svg>
        </button>
        <figcaption class="diagram-caption">От основания черепа с большим затылочным отверстием до макушки включительно. Границы показаны при нулевом наклоне гентри.</figcaption>
      </figure>
    `,
    planning: `
      <div class="action-list">
        <div><strong>Охват</strong><p>Вся задняя черепная ямка, основание и свод черепа в поле сканирования.</p></div>
        <div><strong>Хрусталики</strong><p>По возможности вывести из прямого пучка, сохраняя полный охват и безопасную укладку.</p></div>
      </div>
      <details><summary>Подсказки</summary>
        <p>AAPM указывает верхний край дуги C1 как нижний ориентир. Его применимость к локальной укладке и протоколу нужно согласовать.</p>
      </details>
    `,
    recon: `
      <figure>
        <button class="figure-zoom" type="button" aria-haspopup="dialog" aria-label="Увеличить схему реконструкций">
          <svg class="diagram" viewBox="0 0 520 350" role="img" aria-label="Две учебные аксиальные иллюстрации. Слева мозговая реконструкция, справа костная.">
            <rect width="520" height="350" fill="#141c2a"/>
            <image width="520" height="323" href="./illustrations/ct-brain/reconstruction.webp"/>
            <path d="M260 14v295" stroke="#394854"/>
            <text class="marker" x="130" y="338" text-anchor="middle">Мозговая</text>
            <text class="marker" x="390" y="338" text-anchor="middle">Костная</text>
          </svg>
        </button>
        <figcaption class="diagram-caption">Учебная иллюстрация двух алгоритмов реконструкции из одного набора данных.</figcaption>
      </figure>
      <div class="quality-states recon-list">
        <div><strong>Мозг</strong><span>Аксиальные срезы ≤ 5 мм, без промежутков.</span></div>
        <div><strong>Кости</strong><span>Аксиальная серия с костным алгоритмом.</span></div>
        <div><strong>MPR</strong><span>Корональные и сагиттальные из тонких данных по локальному протоколу.</span></div>
      </div>
      <details><summary>Подсказки</summary>
        <p>Проверьте, что поле отображения охватывает мозг и весь костный череп. Отдельно уточните толщину срезов задней черепной ямки, костной серии и MPR.</p>
      </details>
    `,
    quality: `
      <figure>
        <button class="figure-zoom" type="button" aria-haspopup="dialog" aria-label="Увеличить схему артефактов">
          <svg class="diagram" viewBox="0 0 520 350" role="img" aria-label="Учебные изображения артефактов. Слева движение двоит контуры черепа, справа полосы между пирамидами височных костей.">
            <rect width="520" height="350" fill="#141c2a"/>
            <image width="520" height="323" href="./illustrations/ct-brain/quality.webp"/>
            <path d="M260 14v295" stroke="#394854"/>
            <text class="marker" x="130" y="338" text-anchor="middle">Двоение при движении</text>
            <text class="marker" x="390" y="338" text-anchor="middle">Полосы у основания</text>
          </svg>
        </button>
      </figure>
      <div class="checklist" id="quality-checks" role="group" aria-labelledby="quality-title">
        <label><input type="checkbox">Основание и макушка в кадре, свод без обрезки</label>
        <label><input type="checkbox">Серое и белое вещество различимы</label>
        <label><input type="checkbox">Движение и полосы не мешают оценке, включая заднюю черепную ямку</label>
        <label><input type="checkbox">Серии и отчёт о дозе переданы в архив</label>
      </div>
      <p class="mini-note checks-status" id="quality-status" role="status"></p>
      <p class="inline-warning">Если оценка ограничена, покажите изображения врачу до решения о повторе.</p>
      <details><summary>Подсказки</summary>
        <p>Прокрутите обе аксиальные серии. Проверьте нижние и верхние кадры, контуры черепа и полосы у основания. Перед завершением убедитесь, что серии и дозовый отчёт доступны в архиве.</p>
      </details>
    `,
    dose: `
      <p>Оценка эффективной дозы · голова взрослого · фантом ${phantom}</p>
      <p class="mini-note" id="dose-help">Введите суммарный DLP исследования или значения отдельных сканирований. Используйте один способ, чтобы избежать двойного учёта.</p>
      <label class="phantom-check"><input id="dose-phantom" type="checkbox">В отчёте указан фантом ${phantom}</label>
      <div class="w-rows" id="dose-rows"></div>
      <button type="button" id="dose-add">+ Ещё сканирование</button>
      <div class="w-out" id="dose-result" role="status"></div>
      <details><summary>Подсказки</summary>
        <p>Ориентировочная эффективная доза E = Σ DLP · ${dec(headDose.coefficient, headDose.digits)} мЗв/(мГр·см). МУ 2.6.1.2944-11 в редакции 2019 года, таблица 6.1, строка «Голова», взрослые, фантом ${phantom}. При другом охвате, возрасте или фантоме используйте согласованную методику.</p>
      </details>
    `,
  },
  review: { title: "Спорные параметры · что согласовать с врачом", html: `
    <ul>
      <li>Нижний ориентир на топограмме и укладку при иммобилизации шеи.</li>
      <li>Аксиальный или спиральный режим, параметры экспозиции, толщину срезов в задней черепной ямке, костной серии и MPR. Последовательность заполнить после сверки XML.</li>
      <li>Допустимые артефакты, критерии повтора и маршрутизацию при срочных исследованиях.</li>
      <li>С медицинским физиком — локальные референтные уровни CTDIvol и DLP и методику регистрации дозы. В ICRU 87 (табл. 4.3) для головы приведён другой коэффициент — 0,0021 мЗв/(мГр·см).</li>
    </ul>
  ` },
  sources: { title: "Источники", html: `
    <ul>
      <li>Укладка, центрирование, охват и хрусталики. <a href="https://www.aapm.org/pubs/CTProtocols/documents/AdultRoutineHeadCT.pdf" target="_blank" rel="noopener noreferrer">AAPM · Adult Routine Head CT Protocols, v2.0</a></li>
      <li>Охват, основная аксиальная серия и дозовый отчёт. <a href="https://accreditationsupport.acr.org/support/solutions/articles/11000049636-technique-parameters-and-anatomic-coverage-ct-adult-head-and-neck-module" target="_blank" rel="noopener noreferrer">ACR · Adult Head and Neck Module</a></li>
      <li>Алгоритмы реконструкции и MPR. <a href="https://www.acr.org/-/media/ACR/Files/Practice-Parameters/CT-Head.pdf" target="_blank" rel="noopener noreferrer">ACR–ASNR–SPR · CT of the Head</a></li>
      <li>Иммобилизация при травме шеи. <a href="https://www.nice.org.uk/guidance/ng41/chapter/Recommendations" target="_blank" rel="noopener noreferrer">NICE NG41 · Spinal injury</a></li>
      <li>Коэффициент расчёта, как в калькуляторе RadHelper. <a href="https://meganorm.ru/Data2/0/4294789/4294789836.pdf#page=8" target="_blank" rel="noopener noreferrer">МУ 2.6.1.3584-19, табл. 6.1</a></li>
      <li>Альтернативный коэффициент. <a href="https://www.aapm.org/pubs/protected_files/ICRU/ICRU_Report_87_Radiation_Dose_and_Image-Quality_Assessment_in_Computed_Tomography_AAPM.pdf" target="_blank" rel="noopener noreferrer">ICRU 87, табл. 4.3</a></li>
    </ul>
  ` }
};
