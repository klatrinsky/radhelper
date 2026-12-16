'use strict';

/* ============================================================
   00. КОНСТАНТЫ
   ============================================================ */
const UPPER_R=['1.8','1.7','1.6','1.5','1.4','1.3','1.2','1.1'];
const UPPER_L=['2.1','2.2','2.3','2.4','2.5','2.6','2.7','2.8'];
const LOWER_R=['4.8','4.7','4.6','4.5','4.4','4.3','4.2','4.1'];
const LOWER_L=['3.1','3.2','3.3','3.4','3.5','3.6','3.7','3.8'];

const ALL_TEETH=[
  '1.1','1.2','1.3','1.4','1.5','1.6','1.7','1.8',
  '2.1','2.2','2.3','2.4','2.5','2.6','2.7','2.8',
  '3.1','3.2','3.3','3.4','3.5','3.6','3.7','3.8',
  '4.1','4.2','4.3','4.4','4.5','4.6','4.7','4.8'
];

const MODE_LABELS = [
  {key:'missing',   label:'Отсутствует'},
  {key:'normal',    label:'Норма'},
  {key:'implant',   label:'Установлен имплант'},
  {key:'pathology', label:'Патология'}
];

const MODE_KEEP = {
  missing:   ['missing'],
  normal:    ['normal','roots','canals','crownState',
              'shift','shiftDegree','shiftDir','rotation',
              'tilt','tiltDegree','tiltDir','tiltMulti','tiltDir2'],
  implant:   ['implant','note'],
  pathology: ['pathology','caries','cariesData','crownDestr','crownDestrType','crownRestoration',
              'restoration','restorationSurface','restorationType',
              'neckDestr','neckDestrType','crown','crownType','crownBridgeTeeth',
              'dystopia','dystopiaHorizontal','dystopiaAng1Degree','dystopiaAng1Dir',
              'dystopiaAng2Degree','dystopiaAng2Dir','retention','retentionType',
              'periodontitis','perioState','perioType','perioMM','perioNote',
              'note','roots','canals','depulp','canalData']
};

const PATHOLOGY_FIELDS = MODE_KEEP.pathology.filter(k => k !== 'pathology');

/* ============================================================
   01. ФАБРИКИ ПУСТЫХ ОБЪЕКТОВ
   ============================================================ */
const emptyTmj = () => ({
  on:false, shape:'обычной формы и размеров', bevel:'нет', bevelDir:'латеральном',
  cortex:'тонкая', cortexState:'ровная', deformReason:'', surface:'не уплощена',
  condylePos:'в центре', fossa:'нормальной формы и размеров', fossaCortex:'тонкая',
  fossaCont:'непрерывная', space:'не сужено', spaceLocations:[], congruence:'конгруэнтны',
  note:''
});

const emptyImplant = () => ({
  jaw:'upper', pos:'', length:'', diameter:'',
  angulation:'нет', degree:'умеренный', multipleAngulation:false,
  shift:'', parallel:'нет', parallelTooth:'',
  neck:'', neckTooth:'', neckToothDir:'выше',
  fullySubmerged:false, apexPosition:'',
  apexStructure:'верхнечелюстной пазухи', apexAbove:'',
  lowerApex:'',
  laminaDefect:'', laminaSurface:'вестибулярной', laminaExtent:'1/3', laminaMM:'',
  resorption:false, resorptionLocation:'апекса', resorptionExtent:'1/3', resorptionMM:'',
  distMedialWhich:'', distMedial:'', distDistalWhich:'', distDistal:'',
  distWallType:'носовой полости', distWall:'',
  thickVestNeckLevel:'шейки', thickVestNeck:'',
  thickVestApexLevel:'апекса', thickVestApex:'',
  thickPalNeckLevel:'шейки', thickPalNeck:'', thickPalApex:'',
  abutment:'', bridge:'', height:'',
  missing:false
});

const emptyCanal = () => ({
  name:'', hasInlay:false,
  inlayType:'Культевая вкладка', inlayLength:'1/3',
  canalFilled:'', canalMM:'', canalVisible:'',
  beyondApex:false, beyondAmount:'', beyondLocation:'в костную ткань', beyondFragmentsMM:''
});

const emptyCariesItem = () => ({
  surface:'жевательной',
  lesion:'гиподенсивный очаг под эмалью',
  lesionMM:'',
  leakageLocation:'в центральных отделах'
});

const emptyCariesData = () => ({
  surface: emptyCariesItem().surface,
  lesion: emptyCariesItem().lesion,
  lesionMM: '',
  leakageLocation: emptyCariesItem().leakageLocation,
  multiple: false,
  multipleData: emptyCariesItem(),
  pulpChamber: 'без признаков повреждения стенки пульпарной камеры'
});

const emptyNchnSide = () => ({ mode:'', patType:'сужен', cause:'корня зуба', causeValue:'' });

const emptyNeck = () => ({
  on:false,
  axisDeviation:false, axisDir:'влево',
  rotation:false, rotationWhich:'-', rotationDir:'влево',
  joints:false, jointsSegments:'',
  edgeFront:false, edgeFrontText:'',
  edgeBack:false, edgeBackText:'',
  discSpace:false, discDegree:'умеренное', discEvenness:'равномерное', discSegments:'',
  endplates:false, endplatesText:'', endplatesState:'уплотнены', endplatesDeform:'не деформированы',
  lordosis:'норма', lordosisPeak:'С4',
  atlanto:false, atlantoRight:'', atlantoLeft:'',
  kimmerle:false, kimmerleSide:'справа'
});

const DEF = () => ({
  header:{area:'верхней и нижней челюсти', areaTeeth:'', bite:'', date:'',
          quality:'', limits:'', confirmNormal:false, conclusionNote:''},
  sinuses:{
    frontal:{on:false, dev:'хорошо развиты', contours:'ровные', mucosa:'не изменена', thick:'', note:''},
    sphenoid:{on:false, dev:'хорошо развита, сегментирована', mucosa:'не изменена', thick:'', note:''},
    ethmoid:{on:false, air:'воздушность не снижена', side:'левых', note:''},
    maxSym:'',
    maxRight:{on:false, contours:'четкими, ровными', mucosa:'не изменена', thick:'', changes:[], note:'',
              postOpDefect:false, postOpDefectWall:'медиальной', postOpDefectSize:'',
              oroanthralSize:'', oroanthralEdges:'ровные', oroanthralClarity:'четкие', fillingSize:''},
    maxLeft:{on:false, contours:'четкими, ровными', mucosa:'не изменена', thick:'', changes:[], note:'',
             postOpDefect:false, postOpDefectWall:'медиальной', postOpDefectSize:'',
             oroanthralSize:'', oroanthralEdges:'ровные', oroanthralClarity:'четкие', fillingSize:''}
  },
  nose:{on:false, septum:'не искривлена', direction:'влево', part:'средней', spur:'нет',
        spurSize:'', spurTurb:'нижнюю', passages:'симметричны, не сужены',
        concha:'не определяется', paradox:'не отмечается', note:''},
  tmjLeft: emptyTmj(), tmjRight: emptyTmj(),
  teeth:{},
  jawUpper:{on:false, shape:'П-образная', sym:'симметричная', narrowing:false, subserous:false,
            palate:'нормальное', incisive:'не деформирован',
            torus:false, torusSeverity:'выраженные',
            retainers:false, braces:false,
            boneLoss:'не определяется', boneScope:'в области отдельных зубов',
            molarTilt:false, molarTiltDegree:'умеренный', molarTiltDir:'язычный', molarTiltWhich:'-',
            boneVolumeLoss:false,
            crownReduction:false,
            crownReductionType:'Снижение высоты коронковых частей зубов и сглаживание окклюзионных поверхностей зубов и реставраций',
            note:''},
  jawLower:{on:false, shape:'П-образная', sym:'симметричная', flatFront:false, narrowing:false, spee:false,
            rotations:false, torus:false, torusSeverity:'выраженные',
            retainers:false, braces:false,
            boneLoss:'не определяется', boneScope:'в области отдельных зубов',
            molarTilt:false, molarTiltDegree:'умеренный', molarTiltDir:'язычный', molarTiltWhich:'-',
            boneVolumeLoss:false,
            crownReduction:false,
            crownReductionType:'Снижение высоты коронковых частей зубов и сглаживание окклюзионных поверхностей зубов и реставраций',
            note:'',
            nchn:'',
            nchnRight: emptyNchnSide(),
            nchnLeft: emptyNchnSide()},
  implants:[],
  biteRatio:'', engleSub:'',
  neck: emptyNeck()
});

/* ============================================================
   02. СОСТОЯНИЕ
   ============================================================ */
let state = DEF();
let selectedTooth = null;
let activeTab = 'desc';

/* ============================================================
   03. УТИЛИТЫ
   ============================================================ */
const getPath=(o,p)=>p.split('.').reduce((a,k)=>(a==null?a:a[k]),o);
function setPath(o,p,v){const ks=p.split('.');const last=ks.pop();const t=ks.reduce((a,k)=>a[k],o);t[last]=v;}

const cap=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
const lc =s=>s?s.charAt(0).toLowerCase()+s.slice(1):s;

const fmtDate=d=>{if(!d)return'';const[y,m,dd]=d.split('-');return`${dd}.${m}.${y}`};

const escapeHtml=s=>String(s==null?'':s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

const escapeAttr=s=>escapeHtml(s).replace(/"/g,'&quot;');

const htmlFromText=s=>escapeHtml(s).replace(/\n/g,'<br>');

const isUpper = t => t[0]==='1' || t[0]==='2';

function toothSide(num){
  if(!num) return '';
  const q = String(num).split('.')[0];
  if(q === '1' || q === '4') return 'справа';
  if(q === '2' || q === '3') return 'слева';
  return '';
}

function rootsLabel(n){
  const map={1:'Один корень',2:'Два корня',3:'Три корня',4:'Четыре корня'};
  return map[n] || 'Один корень';
}
function canalsLabel(n){
  const map={1:'один корневой канал',2:'два корневых канала',3:'три корневых канала',4:'четыре корневых канала'};
  return map[n] || 'один корневой канал';
}

function canalNamesForTooth(num){
  if(isUpper(num)){
    return ['щечный','небный','медиальный щечный','дистальный щечный',
            'щечный канал медиального щечного корня','небный канал медиального щечного корня'];
  } else {
    return ['щечный','язычный','медиальный щечный','дистальный щечный',
            'щечный канал медиального корня','язычный канал медиального корня',
            'язычный канал дистального корня'];
  }
}

function toothHasPathology(t){
  if(!t || !t.pathology) return false;
  return !!(t.caries || t.crownDestr || t.neckDestr || t.dystopia || t.retention || (t.periodontitis && t.perioState)
            || t.depulp || t.crown || t.restoration
            || (t.note && String(t.note).trim()));
}

function toothHasData(t){
  if(!t) return false;
  if(t.missing || t.normal || t.implant) return true;
  if(toothHasPathology(t)) return true;
  return false;
}

function studyScope(s){
  const area = s.header.area;
  if(area === 'верхней челюсти') return {teeth:ALL_TEETH.filter(isUpper), upper:true, lower:false, valid:true};
  if(area === 'нижней челюсти') return {teeth:ALL_TEETH.filter(n=>!isUpper(n)), upper:false, lower:true, valid:true};
  if(area === 'верхней и нижней челюсти') return {teeth:ALL_TEETH, upper:true, lower:true, valid:true};
  const source = s.header.areaTeeth.trim();
  const tokens = source ? source.split(/[\s,;]+/) : [];
  const valid = tokens.length>0 && tokens.every(n=>/^[1-4]\.?[1-8]$/.test(n));
  const teeth = tokens.map(n=>n.length===2 ? n[0]+'.'+n[1] : n);
  return {teeth:valid ? ALL_TEETH.filter(n=>teeth.includes(n)) : [], upper:false, lower:false, valid};
}

function teethList(s=state){
  return studyScope(s).teeth.filter(n=>toothHasData(s.teeth[n]));
}

function findImplantForTooth(num){
  return state.implants.find(im => im.pos === num && !im.missing) || state.implants.find(im => im.pos === num);
}

function ensureImplantForTooth(n){
  let idx = state.implants.findIndex(im => im.pos === n);
  if(idx >= 0) return idx;
  const im = emptyImplant();
  im.pos = n;
  im.jaw = isUpper(n) ? 'upper' : 'lower';
  const near = findNearestTeeth(n);
  if(near.medial) im.distMedialWhich = near.medial;
  if(near.distal) im.distDistalWhich = near.distal;
  state.implants.push(im);
  return state.implants.length - 1;
}
function removeImplantForTooth(n){
  const idx = state.implants.findIndex(im => im.pos === n);
  if(idx >= 0) state.implants.splice(idx,1);
}

function findNearestTeeth(pos){
  if(!pos || !/^\d+\.\d+$/.test(pos)) return {medial:null, distal:null};
  const [quad, numStr] = pos.split('.');
  const num = parseInt(numStr);
  if(isNaN(num)) return {medial:null, distal:null};
  const isPresent = (t) => {
    const tooth = state.teeth[t];
    if(!tooth) return true;
    if(tooth.implant) return true;
    if(!tooth.missing) return true;
    return false;
  };
  let medial = null, distal = null;
  for(let i = num - 1; i >= 1; i--){
    const t = quad + '.' + i;
    if(isPresent(t)){ medial = t; break; }
  }
  for(let i = num + 1; i <= 8; i++){
    const t = quad + '.' + i;
    if(isPresent(t)){ distal = t; break; }
  }
  return {medial, distal};
}

function syncCanalData(n){
  const t = state.teeth[n];
  if(!t || !t.pathology) return;
  const count = Math.min(4, Number(t.canals) || 0);
  if(!t.depulp){ delete t.canalData; return; }
  if(!Array.isArray(t.canalData)) t.canalData = [];
  while(t.canalData.length < count) t.canalData.push(emptyCanal());
  while(t.canalData.length > count) t.canalData.pop();
}

/* ============================================================
   04. ТЕКСТОВЫЕ ГЕНЕРАТОРЫ
   ============================================================ */
function mucosaPhrase(m,thick){
  if(m==='не изменена') return 'слизистая не изменена';
  if(m==='неравномерно утолщена') return 'слизистая неравномерно утолщена' + (thick ? ' до '+thick+' мм' : '');
  return 'пневматизация тотально снижена';
}

function buildHeader(s){
  const h = s.header;
  const scope = studyScope(s);
  const area = h.area === 'области зубов' && scope.valid
    ? 'области ' + (scope.teeth.length === 1 ? 'зуба ' : 'зубов ') + scope.teeth.join(', ')
    : h.area;
  const lines = ['КЛКТ ' + area + (h.bite ? ' ' + h.bite : '') + '.'];
  if(h.date) lines.push('Дата исследования: ' + fmtDate(h.date) + '.');
  if(h.quality) lines.push('Качество исследования: ' + h.quality + '.');
  if(h.limits.trim()) lines.push('Ограничения оценки: ' + h.limits.trim().replace(/[.]+$/,'') + '.');
  return lines.join('\n');
}

function buildSinusesDesc(s){
  const sn=s.sinuses;
  const lines=[]; const maxParts=[];
  if(sn.frontal.on){
    let t=`Лобные пазухи ${sn.frontal.dev}, контуры ${sn.frontal.contours}, ${mucosaPhrase(sn.frontal.mucosa,sn.frontal.thick)}.`;
    if(sn.frontal.note) t+=' '+sn.frontal.note;
    lines.push(t);
  }
  if(sn.sphenoid.on){
    let t=`Клиновидная пазуха ${sn.sphenoid.dev}, ${mucosaPhrase(sn.sphenoid.mucosa,sn.sphenoid.thick)}.`;
    if(sn.sphenoid.note) t+=' '+sn.sphenoid.note;
    lines.push(t);
  }
  if(sn.ethmoid.on){
    let t = sn.ethmoid.air==='воздушность не снижена'
      ? 'Ячейки решётчатой кости развиты, воздушность не снижена.'
      : `Ячейки решётчатой кости развиты, пневматизация снижена в ${sn.ethmoid.side} ячейках.`;
    if(sn.ethmoid.note) t+=' '+sn.ethmoid.note;
    lines.push(t);
  }
  if(sn.maxRight.on || sn.maxLeft.on){
    if(sn.maxRight.on && sn.maxLeft.on && sn.maxSym){
      maxParts.push(`Верхнечелюстные пазухи ${sn.maxSym}.`);
    }
    for(const side of ['maxRight','maxLeft']){
      const m=sn[side]; if(!m.on) continue;
      const name = side==='maxRight'?'Правая':'Левая';
      let x=`${name} пазуха с ${m.contours} контурами, ${mucosaPhrase(m.mucosa,m.thick)}.`;
      (m.changes||[]).forEach(c=>{
        if(c==='ороантральное соустье'){
          let t='Определяется ороантральное соустье';
          if(m.oroanthralSize) t+=`, размеры ${m.oroanthralSize} мм`;
          t+=`, края ${m.oroanthralEdges||'ровные'}, ${m.oroanthralClarity||'четкие'}`;
          x+=' '+t+'.';
        } else if(c==='добавочное соустье пазухи'){
          x+=' Отмечается добавочное соустье.';
        } else if(c==='состояние после синуслифтинга'){
          x+=' Состояние после синуслифтинга.';
        } else if(c==='фрагменты пломбировочного материала в полости или в толще слизистой'){
          let t='Определяется фрагмент пломбировочного материала';
          if(m.fillingSize) t+=` размерами ${m.fillingSize} мм`;
          x+=' '+t+'.';
        } else {
          x+=' '+cap(c)+'.';
        }
      });
      if(m.postOpDefect){
        let t='Определяется послеоперационный дефект '+m.postOpDefectWall+' стенки';
        if(m.postOpDefectSize) t+=`, размерами ${m.postOpDefectSize} мм`;
        x+=' '+t+'.';
      }
      if(m.note) x+=' '+m.note;
      maxParts.push(x);
    }
  }
  const out=[];
  if(lines.length) out.push(lines.join('\n'));
  if(maxParts.length) out.push(maxParts.join(' '));
  return out.join('\n');
}

function buildNoseDesc(s){
  const n=s.nose; if(!n.on) return '';
  const p=[];
  if(n.septum==='не искривлена') p.push('Носовая перегородка существенно не искривлена.');
  else if(n.septum==='S-образно деформирована') p.push('Носовая перегородка S-образно деформирована.');
  else{
    let t=`Носовая перегородка искривлена ${n.direction} в ${n.part} части`;
    if(n.spur==='есть') t += ', с костным шипом'+(n.spurSize ? ' до '+n.spurSize+' мм' : '');
    p.push(t+'.');
  }
  p.push('Носовые ходы '+n.passages+'.');
  if(n.concha!=='не определяется') p.push(`Определяется Concha bullosa ${n.concha}.`);
  if(n.paradox!=='не отмечается') p.push(`Отмечается парадоксальное искривление средних носовых раковин ${n.paradox}.`);
  if(n.note) p.push(n.note);
  return p.join(' ');
}

function buildTmjDesc(s,key,label){
  const t=s[key]; if(!t.on) return '';
  const p=[];
  let c=`Кондилярная головка ${t.shape}`;
  if(t.bevel!=='нет') c+=`, скошена в ${t.bevelDir} направлении`;
  c+=`, кортикальная пластинка ${t.cortex}, ${t.cortexState}`;
  if(t.deformReason) c+=`, деформирована за счёт ${t.deformReason}`;
  c+=`, суставная поверхность ${t.surface}.`;
  p.push(c);
  p.push(`Мыщелок нижней челюсти расположен ${t.condylePos}.`);
  p.push(`Нижнечелюстная ямка височной кости ${t.fossa}. Кортикальная пластинка ${t.fossaCortex}, ${t.fossaCont}.`);
  if(s.header.bite !== 'в условиях привычного прикуса'){
    p.push(`Суставные поверхности ${t.congruence}.`);
  } else if(t.space === 'сужено'){
    const locs = t.spaceLocations || [];
    let locText = '';
    if(locs.includes('неравномерно во всех отделах')){
      locText = ' неравномерно во всех отделах';
    } else if(locs.length){
      locText = ' в ' + locs.join(', ') + ' отделах';
    }
    p.push(`В закрытом положении суставное пространство сужено${locText}, суставные поверхности ${t.congruence}.`);
  } else {
    p.push(`В закрытом положении суставное пространство не сужено, суставные поверхности ${t.congruence}.`);
  }
  if(t.note) p.push(t.note);
  return `ВНЧС ${label}:\n`+p.join('\n');
}

function canalFilledText(c){
  if(c.canalFilled === 'не доходя до апекса'){
    return 'запломбирован, не доходя до апекса' + (c.canalMM ? ' на '+c.canalMM+' мм' : '') + (c.canalVisible ? ', '+c.canalVisible : '');
  }
  return 'запломбирован на всём протяжении';
}

const smallBeyondAmount = c => ['небольшого', 'небольшого количества'].includes(c.beyondAmount);

function beyondApexText(c){
  if(!c || !c.beyondApex) return '';
  const amount = smallBeyondAmount(c) ? 'небольшого количества ' : '';
  const loc    = c.beyondLocation || 'в костную ткань';
  const mm     = c.beyondFragmentsMM ? ', фрагменты до ' + c.beyondFragmentsMM + ' мм' : '';
  return `Отмечается выведение ${amount}пломбировочного материала за апекс ${loc}${mm}.`;
}

function cariesBody(cd){
  if(!cd) return '';
  if(cd.lesion === 'дефект'){
    return cd.lesionMM ? ('дефект до ' + cd.lesionMM + ' мм') : 'дефект';
  }
  if(cd.lesion === 'неплотное прилегание'){
    const loc = cd.leakageLocation || 'в центральных отделах';
    return 'неплотное прилегание ' + loc;
  }
  let txt = cd.lesion || 'гиподенсивный очаг под эмалью';
  if(cd.lesionMM) txt += ' до ' + cd.lesionMM + ' мм';
  return txt;
}

function cariesSentence(cd){
  if(!cd) return '';
  const surfaces = [cd.surface];
  const bodies   = [cariesBody(cd)];
  if(cd.multiple && cd.multipleData){
    surfaces.push(cd.multipleData.surface);
    bodies.push(cariesBody(cd.multipleData));
  }
  const surfacePhrase = surfaces.length === 1
    ? 'по ' + surfaces[0] + ' поверхности'
    : 'по ' + surfaces.slice(0, -1).join(', ') + ' и ' + surfaces[surfaces.length - 1] + ' поверхностям';
  let s = 'В коронковой части ' + surfacePhrase + ' ' + bodies.join(', ');
  if(cd.pulpChamber === 'с признаками повреждения стенки пульпарной камеры'){
    s += ', с признаками повреждения стенки пульпарной камеры';
  }
  return s;
}

function toothText(num){
  const t=state.teeth[num]||{};
  if(t.missing) return 'Отсутствует.';
  if(t.implant){
    const im = findImplantForTooth(num);
    const implDesc = im ? implantText(im) : 'Установлен имплант.';
    return implDesc;
  }
  if(t.normal){
    const anatomy = [t.roots && rootsLabel(t.roots), t.canals && canalsLabel(t.canals)].filter(Boolean).join(', ');
    const cs = t.crownState || 'без выраженных изменений';
    const preParts = [];
    if(t.rotation) preParts.push('Ротирован.');

    const dispParts = [];
    if(t.shift){
      const deg = t.shiftDegree || 'умеренное';
      const dir = t.shiftDir || 'медиальное';
      dispParts.push(`${deg} ${dir} смещение`);
    }
    if(t.tilt){
      const deg = t.tiltDegree || 'умеренный';
      const dirs = [t.tiltDir || 'медиальный'];
      if(t.tiltMulti && t.tiltDir2) dirs.push(t.tiltDir2);
      dispParts.push(`${deg} ${dirs.join(' и ')} наклон`);
    }
    if(dispParts.length){
      preParts.push(cap(dispParts.join(' и ')) + '.');
    }

    const body = (anatomy ? cap(anatomy) + '. ' : '') + `Периодонтальная щель не расширена. Коронковая часть ${cs}.`;
    return preParts.length ? (preParts.join(' ') + ' ' + body) : body;
  }
  if(t.pathology){
    const parts = [];

    if(t.dystopia){
      const dystParts = [];
      if(t.dystopiaHorizontal) dystParts.push('горизонтальное положение');
      const angs = [];
      if(t.dystopiaAng1Degree && t.dystopiaAng1Dir) angs.push(t.dystopiaAng1Degree+' '+t.dystopiaAng1Dir);
      if(t.dystopiaAng2Degree && t.dystopiaAng2Dir) angs.push(t.dystopiaAng2Degree+' '+t.dystopiaAng2Dir);
      if(angs.length) dystParts.push(angs.join(' и ')+' наклон');
      let dt = 'Дистопия';
      if(dystParts.length) dt += ' ('+dystParts.join(', ')+')';
      parts.push(dt + '.');
    }
    if(t.retention) parts.push(t.retentionType ? cap(t.retentionType)+' ретенция.' : 'Ретенция.');

    if(t.crownDestr){
      const type = t.crownDestrType || 'разрушена на 1/3';
      let ct = 'Коронковая часть ';
      if(type === 'уменьшена в размерах') ct += 'уменьшена в размерах';
      else if(type === 'полностью') ct += 'разрушена полностью';
      else ct += type;
      if(t.crownRestoration) ct += ', частично искусственно реставрирована';
      parts.push(ct + '.');
    }

    if(t.neckDestr) parts.push('Шейка разрушена.');

    const anatomy = [t.roots && rootsLabel(t.roots), t.canals && canalsLabel(t.canals)].filter(Boolean).join(', ');
    if(anatomy) parts.push(cap(anatomy) + '.');

    if(t.depulp){
      parts.push('Признаки ранее проведённого эндодонтического лечения.');
      const cd = t.canalData || [];
      const simple = t.canals === '1';
      cd.forEach((c,i)=>{
        if(!c || !(c.canalFilled || c.hasInlay || c.beyondApex)) return;
        const name = c.name || 'канал № '+(i+1);
        if(c.hasInlay){
          const type = c.inlayType || 'Культевая вкладка';
          const len = c.inlayLength || '1/3';
          const lenText = len === 'всю длину канала' ? 'всю длину канала' : len + ' длины';
          if(simple){
            let txt = 'В корневом канале ' + lc(type) + ' на ' + lenText;
            if(c.canalFilled === 'не доходя до апекса') txt += ', канал ' + canalFilledText(c);
            parts.push(txt + '.');
          } else {
            parts.push(cap(name) + ': ' + lc(type) + ' на ' + lenText + (c.canalFilled ? ', канал ' + canalFilledText(c) : '') + '.');
          }
        } else if(c.canalFilled){
          if(simple){
            parts.push('Корневой канал ' + canalFilledText(c) + '.');
          } else {
            const nm = /канал/i.test(name) ? cap(name) : cap(name) + ' канал';
            parts.push(nm + ' ' + canalFilledText(c) + '.');
          }
        }
        const beyond = beyondApexText(c);
        if(beyond) parts.push(beyond);
      });
    }

    if(t.periodontitis && t.perioState){
      if(t.perioState === 'не расширена'){
        parts.push('Апикальная периодонтальная щель не расширена.');
      } else if(t.perioState === 'расширена' && t.perioType === 'Очаг деструкции костной ткани в области апекса'){
        let pt = 'Периапикальный очаг разрежения костной ткани' + (t.perioMM ? ' до '+t.perioMM+' мм' : '');
        if(t.perioNote) pt += ' ' + t.perioNote;
        parts.push(pt + '.');
      } else {
        parts.push('Апикальная периодонтальная щель расширена.');
      }
    }

    if(t.crown && t.crownType){
      let cr;
      if(t.crownType === 'винир') cr = 'Коронковая часть искусственно восстановлена — винир';
      else if(t.crownType === 'коронка/винир') cr = 'Коронковая часть искусственно восстановлена';
      else if(t.crownType === 'мостовидная коронка') cr = 'Коронковая часть искусственно восстановлена мостовидной коронкой';
      else if(t.crownType === 'Консольная коронка') cr = 'Коронковая часть искусственно восстановлена консольной коронкой';
      else cr = 'Коронковая часть искусственно восстановлена';
      parts.push(cr + '.');
    }

    if(t.caries){
      const cd = t.cariesData || emptyCariesData();
      const sent = cariesSentence(cd);
      if(sent) parts.push(sent + '.');
    }

    if(t.restoration){
      const surf = t.restorationSurface
                 || (t.cariesData && t.cariesData.surface)
                 || 'жевательной';
      const type = t.restorationType || 'пломба';
      const isEdge = /^по /.test(surf);
      const surfPhrase = isEdge ? surf : 'по ' + surf + ' поверхности';
      parts.push('В коронковой части ' + surfPhrase + ' ' + type + '.');
    }

    if(t.note) parts.push(t.note);
    return parts.join(' ');
  }
  return '';
}

function toothTextHtml(num){
  const t = state.teeth[num] || {};
  const plain = toothText(num);
  let html = escapeHtml(plain);

  if(t.pathology){
    if(t.depulp){
      html = html.split('Признаки ранее проведённого эндодонтического лечения.').join('<span class="red-mark">Депульпирован.</span>');
    }
    if(t.caries){
      const cd = t.cariesData || {};
      const sent = cariesSentence(cd);
      if(sent){
        const safe = escapeHtml(sent);
        html = html.split(safe).join('<span class="red-mark">' + safe + '</span>');
      }
    }
  }
  return html.replace(/\n/g,'<br>');
}

function implantText(im){
  if(im.missing) return 'Имплант отсутствует.';
  const blocks = [];

  let s1 = `В области зуба ${im.pos} установлен имплант`;
  if(im.length) s1 += ` длиной ${im.length} мм`;
  if(im.diameter) s1 += `, диаметром ${im.diameter} мм`;
  if(im.angulation && im.angulation!=='нет'){
    const multiple = im.multipleAngulation ? 'несколько ' : '';
    s1 += `, ${im.degree||'умеренный'} ${multiple}${im.angulation} наклон`;
  }
  const shiftMap = {
    'центральное':'положение центральное',
    'вестибулярное':'вестибулярное смещение',
    'небное':'небное смещение',
    'язычное':'язычное смещение'
  };
  if(shiftMap[im.shift]) s1 += `, ${shiftMap[im.shift]}`;
  if(im.parallel==='да' && im.parallelTooth){
    s1 += `, параллельно зубу ${im.parallelTooth}`;
  }
  s1 += '.';
  if(im.neck){
    s1 += ` Шейка ${im.neck}`;
    if(im.neckTooth) s1 += ` и ${im.neckToothDir||'выше'} уровня шейки зуба ${im.neckTooth}`;
    s1 += '.';
  }
  if(im.jaw==='upper'){
    if(im.fullySubmerged){
      s1 += ' Имплант полностью погружен в костную ткань.';
    } else if(im.apexPosition){
      let apex = ` Апекс расположен ${im.apexPosition}`;
      if(im.apexPosition==='выше замыкательной пластинки' && im.apexStructure){
        apex += ` ${im.apexStructure}`;
        if(im.apexAbove) apex += ` на ${im.apexAbove} мм`;
      }
      s1 += apex + '.';
    }
  } else {
    if(im.lowerApex) s1 += ` Апекс расположен ${im.lowerApex}.`;
  }
  if(im.laminaDefect==='да'){
    let lam = ` Замыкательная пластинка не прослеживается по ${im.laminaSurface||'вестибулярной'} поверхности`;
    if(im.laminaExtent && (im.laminaExtent!=='_мм' || im.laminaMM)){
      lam += ` ${im.laminaExtent==='по всей длине' ? im.laminaExtent : 'на '+(im.laminaExtent==='_мм' ? im.laminaMM+' мм' : im.laminaExtent+' длины')}`;
    }
    lam += '.';
    s1 += lam;
  }
  if(im.resorption){
    let res = ` Определяется резорбция костной ткани в области ${im.resorptionLocation||'апекса'}`;
    if(im.resorptionExtent && (im.resorptionExtent!=='_мм' || im.resorptionMM)){
      res += ` ${im.resorptionExtent==='по всей длине' ? im.resorptionExtent : 'на '+(im.resorptionExtent==='_мм' ? im.resorptionMM+' мм' : im.resorptionExtent+' длины')}`;
    }
    s1 += res + '.';
  }
  blocks.push(s1);

  const dist=[];
  if(im.distMedialWhich && im.distMedial){
    dist.push(`до корня зуба/импланта ${im.distMedialWhich} ${im.distMedial} мм`);
  }
  if(im.distDistalWhich && im.distDistal){
    dist.push(`до импланта ${im.distDistalWhich} ${im.distDistal} мм`);
  }
  if(im.distWall){
    dist.push(`до стенки ${im.distWallType||'носовой полости'} ${im.distWall} мм`);
  }
  if(dist.length) blocks.push('Расстояние '+dist.join(', ')+'.');

  const thLines = [];
  if(im.thickVestNeck || im.thickVestApex){
    const parts2=[];
    if(im.thickVestNeck) parts2.push(`на уровне ${im.thickVestNeckLevel||'шейки'} ${im.thickVestNeck} мм`);
    if(im.thickVestApex) parts2.push(`на уровне ${im.thickVestApexLevel||'апекса'} ${im.thickVestApex} мм`);
    thLines.push(`по вестибулярной поверхности ${parts2.join(', ')}.`);
  }
  const palLabel = im.jaw==='upper' ? 'небной' : 'язычной';
  if(im.thickPalNeck || im.thickPalApex){
    const parts2=[];
    if(im.thickPalNeck) parts2.push(`на уровне ${im.thickPalNeckLevel||'шейки'} ${im.thickPalNeck} мм`);
    if(im.thickPalApex) parts2.push(`на уровне апекса ${im.thickPalApex} мм`);
    thLines.push(`Толщина костной ткани по ${palLabel} поверхности ${parts2.join(', ')}.`);
  }
  if(thLines.length) blocks.push('Толщина костной ткани: \n' + thLines.join('\n'));

  if(im.abutment){
    let ab = `Установлено: ${im.abutment}`;
    if(im.abutment==='мостовидная коронка' && im.bridge) ab += ` ${im.bridge}`;
    if(im.abutment==='абатмент и коронка' && im.height) ab += `. Высота абатмента и коронки ${im.height} мм`;
    blocks.push(ab + '.');
  }
  return blocks.join('\n');
}

function buildJawUpperDesc(s){
  const ju=s.jawUpper;
  let u=`Форма верхней челюсти и зубной дуги ${ju.shape}, ${ju.sym}`;
  if(ju.narrowing) u+=', с сужением в области премоляров и первых моляров';
  u+='.';
  u+=` Форма твёрдого нёба: ${ju.palate}. Резцовый канал ${ju.incisive}.`;
  if(ju.subserous) u+=' Субсерозное расположение корней (см. примечание).';
  if(ju.torus) u+=` Определяются ${ju.torusSeverity||'выраженные'} небные торусы.`;
  if(ju.retainers) u+=' Установлены ретейнеры.';
  if(ju.braces) u+=' Установлена брекет-система.';
  if(ju.boneLoss!=='не определяется') u+=` Убыль альвеолярной кости: ${ju.boneLoss} ${ju.boneScope}.`;
  return u;
}

function buildJawLowerDesc(s){
  const jl=s.jawLower;
  let l=`Форма нижней челюсти и зубной дуги ${jl.shape}, ${jl.sym}`;
  const extra=[];
  if(jl.flatFront) extra.push('с уплощением фронтального отдела');
  if(jl.narrowing) extra.push('сужением в области премоляров и первых моляров');
  if(extra.length) l+=', '+extra.join(' и ');
  l+='.';
  if(jl.spee) l+=' Деформация плоскости Spee.';
  if(jl.rotations) l+=' Развороты корней однокорневых зубов вокруг оси.';
  if(jl.torus) l+=` Определяются ${jl.torusSeverity||'выраженные'} лингвальные торусы.`;
  if(jl.retainers) l+=' Установлены ретейнеры.';
  if(jl.braces) l+=' Установлена брекет-система.';
  if(jl.boneLoss!=='не определяется') l+=` Убыль альвеолярной кости: ${jl.boneLoss} ${jl.boneScope}.`;
  return l;
}

function buildNchnDesc(jaw,s){
  if(!jaw.nchn) return '';
  const intrusions = s.implants.filter(im=>!im.missing && s.teeth[im.pos]?.implant &&
    im.lowerApex==='в просвете канала нижнечелюстного нерва, деформирует его');
  const parts = [];
  for(const [key, side, label] of [['nchnRight','справа','Правый'],['nchnLeft','слева','Левый']]){
    if(intrusions.some(im=>toothSide(im.pos)===side)) continue;
    const info = jaw[key];
    if(jaw.nchn==='норма' || info.mode==='норма'){
      parts.push(label+' нижнечелюстной канал с ровными контурами, не деформирован.');
    } else if(info.mode==='патология'){
      const change = info.patType==='стенка четко не прослеживается' ? 'стенка чётко не прослеживается' : info.patType;
      const cause = info.causeValue.trim() ? ', на уровне '+info.cause+' '+info.causeValue.trim() : '';
      parts.push(label+' нижнечелюстной канал: '+change+cause+'.');
    }
  }
  return parts.join(' ');
}

function buildJawExtraDesc(jaw){
  const parts = [];
  if(jaw.molarTilt){
    const deg = jaw.molarTiltDegree || 'умеренный';
    const dir = jaw.molarTiltDir || 'язычный';
    const which = jaw.molarTiltWhich || '-';
    let molarsText = 'моляров';
    if(which === 'вторых') molarsText = 'вторых моляров';
    else if(which === 'вторых и третьих') molarsText = 'вторых и третьих моляров';
    parts.push(cap(deg) + ' ' + dir + ' наклон ' + molarsText + '.');
  }
  if(jaw.boneVolumeLoss){
    parts.push('Снижение высоты и объёма костной ткани альвеолярного отростка в области удалённых/отсутствующих зубов.');
  }
  if(jaw.crownReduction){
    parts.push((jaw.crownReductionType || 'Сглаживание окклюзионных поверхностей зубов и реставраций') + '.');
  }
  if(jaw.note) parts.push(jaw.note);
  return parts.join(' ');
}

function buildBiteRatioDesc(s){
  const r = s.biteRatio;
  if(!r) return '';
  if(r === '1') return 'Соотношение зубных рядов по Энглю: I класс.';
  if(r === '2') return `Соотношение зубных рядов по Энглю: II класс${s.engleSub ? ', '+s.engleSub+'-й подкласс' : ''}.`;
  return 'Соотношение зубных рядов по Энглю: III класс.';
}

function buildNeckDesc(n){
  if(!n || !n.on) return '';
  const p = [];

  if(n.axisDeviation){
    p.push(`Определяется отклонение вертикальной оси позвоночника ${n.axisDir||'влево'}.`);
  } else {
    p.push('Отклонение вертикальной оси позвоночника не определяется.');
  }

  if(n.rotation){
    let rotText = 'Определяется ротация ';
    if(n.rotationWhich === 'верхних') rotText += 'верхних шейных позвонков';
    else if(n.rotationWhich === 'нижних') rotText += 'нижних шейных позвонков';
    else rotText += 'шейных позвонков';
    rotText += ` ${n.rotationDir||'влево'}.`;
    p.push(rotText);
  } else {
    p.push('Ротация не определяется.');
  }

  if(n.joints){
    p.push(`Сужение суставных щелей межпозвонковых суставов${n.jointsSegments ? ' '+n.jointsSegments : ''}.`);
  }
  if(n.edgeFront){
    p.push(`Краевые костные разрастания по передним углам тел позвонков${n.edgeFrontText ? ' '+n.edgeFrontText : ''}.`);
  }
  if(n.edgeBack){
    p.push(`Краевые костные разрастания по задним углам тел позвонков${n.edgeBackText ? ' '+n.edgeBackText : ''}.`);
  }
  if(n.discSpace){
    p.push(`Определяется ${n.discDegree||'умеренное'} ${n.discEvenness||'равномерное'} снижение высоты межпозвонковых промежутков ${n.discSegments ? 'в сегментах '+n.discSegments : ''}.`);
  }
  if(n.endplates){
    p.push(`Замыкательные пластинки тел позвонков${n.endplatesText ? ' '+n.endplatesText : ''} ${n.endplatesState||'уплотнены'}, ${n.endplatesDeform||'не деформированы'}.`);
  }

  if(n.lordosis === 'норма'){
    p.push('Физиологический шейный лордоз сохранен, обычно выражен.');
  } else if(n.lordosis === 'сглажен'){
    p.push('Физиологический шейный лордоз сглажен.');
  } else {
    p.push(`Физиологический шейный лордоз сглажен с тенденцией к формированию кифоза с вершиной на уровне ${n.lordosisPeak||'С4'}.`);
  }

  if(n.atlanto){
    p.push(`Асимметрия суставных щелей срединного атлантоосевого сустава${n.atlantoRight ? ', справа '+n.atlantoRight+' мм' : ''}${n.atlantoLeft ? ', слева '+n.atlantoLeft+' мм' : ''}.`);
  } else {
    p.push('Асимметрия суставных щелей срединного атлантоосевого сустава не определяется.');
  }

  if(n.kimmerle){
    p.push(`Определяется аномалия Киммерле ${n.kimmerleSide||'справа'}.`);
  }
  return p.join(' ');
}

function buildTeethTableHtml(ns){
  if(!ns.length) return '';
  const rows = ns.map(n=>{
    const desc = toothTextHtml(n);
    return `<tr><td class="col-tooth">${escapeHtml(n)}</td><td class="col-desc">${desc}</td></tr>`;
  }).join('');
  return `<table class="teeth-table"><thead><tr><th class="col-tooth">Зуб</th><th class="col-desc">Описание</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function buildConclusion(s){
  const parts=[];

  const scope = studyScope(s);
  const included = scope.teeth;
  const missing = included.filter(n=>s.teeth[n]?.missing);
  if(missing.length) parts.push((missing.length===1 ? 'Отсутствует зуб ' : 'Отсутствуют зубы ')+missing.join(', '));

  function toothIsDystopic(n){
    const t = s.teeth[n];
    if(!t || t.missing || t.implant) return false;
    if(t.pathology && t.dystopia) return true;
    if(t.normal){
      if(t.shift && t.shiftDegree === 'выраженное') return true;
      if(t.tilt  && t.tiltDegree  === 'выраженный') return true;
    }
    return false;
  }
  const dystTeeth = included.filter(toothIsDystopic);
  if(dystTeeth.length) parts.push('Дистопия зубов '+dystTeeth.join(', '));
  for(const [type, label] of [['полная','Полная ретенция'],['неполная','Неполная ретенция'],['','Ретенция']]){
    const teeth = included.filter(n=>s.teeth[n]?.pathology && s.teeth[n].retention &&
      (s.teeth[n].retentionType || '')===type);
    if(teeth.length) parts.push(label+' '+teeth.join(', '));
  }

  const depulpTeeth = included.filter(n => s.teeth[n] && s.teeth[n].pathology && s.teeth[n].depulp);
  if(depulpTeeth.length === 1){
    parts.push('Состояние после эндодонтического лечения зуба ' + depulpTeeth[0]);
  } else if(depulpTeeth.length > 1){
    parts.push('Состояние после эндодонтического лечения зубов ' + depulpTeeth.join(', '));
  }

  const caries = included.filter(n=>s.teeth[n]?.pathology && s.teeth[n].caries);
  const altered = [];
  const margins = [];
  for(const n of caries){
    const cd = s.teeth[n].cariesData;
    if(!cd) continue;
    const lesions = [cd.lesion];
    if(cd.multiple && cd.multipleData) lesions.push(cd.multipleData.lesion);
    if(lesions.some(value=>value!=='неплотное прилегание')) altered.push(n);
    if(lesions.includes('неплотное прилегание')) margins.push(n);
  }
  if(altered.length) parts.push('Подозрение на кариозные изменения: '+altered.join(', '));
  if(margins.length) parts.push('Признаки неплотного прилегания реставраций: '+margins.join(', '));

  const crownD=included.filter(n=>s.teeth[n]&&!s.teeth[n].normal&&!s.teeth[n].missing&&!s.teeth[n].implant&&s.teeth[n].crownDestr);
  if(crownD.length) parts.push('КТ признаки разрушения коронки '+crownD.join(', '));

  const neckD =included.filter(n=>s.teeth[n]&&!s.teeth[n].normal&&!s.teeth[n].missing&&!s.teeth[n].implant&&s.teeth[n].neckDestr);
  if(neckD.length === 1) parts.push('КТ картина разрушения шейки зуба '+neckD[0]);
  else if(neckD.length > 1) parts.push('КТ картина разрушения шейки зубов '+neckD.join(', '));

  const periapical = included.filter(n=>{
    const t = s.teeth[n];
    return t?.pathology && t.periodontitis && t.perioState==='расширена' &&
      t.perioType==='Очаг деструкции костной ткани в области апекса';
  });
  for(const n of periapical){
    const mm = s.teeth[n].perioMM;
    parts.push('Периапикальный очаг разрежения костной ткани у зуба '+n+(mm ? ' до '+mm+' мм' : ''));
  }

  const crownsList = included.filter(n=>s.teeth[n]&&s.teeth[n].pathology&&s.teeth[n].crown&&s.teeth[n].crownType==='Искусственная коронка');
  const veneersList = included.filter(n=>s.teeth[n]&&s.teeth[n].pathology&&s.teeth[n].crown&&s.teeth[n].crownType==='винир');
  const crownVeneersList = included.filter(n=>s.teeth[n]&&s.teeth[n].pathology&&s.teeth[n].crown&&s.teeth[n].crownType==='коронка/винир');
  const bridgeList = included.filter(n=>s.teeth[n]&&s.teeth[n].pathology&&s.teeth[n].crown&&s.teeth[n].crownType==='мостовидная коронка');
  const consoleList = included.filter(n=>s.teeth[n]&&s.teeth[n].pathology&&s.teeth[n].crown&&s.teeth[n].crownType==='Консольная коронка');
  const crownParts = [];
  if(crownsList.length) crownParts.push('коронок ('+crownsList.join(', ')+')');
  if(veneersList.length) crownParts.push('виниров ('+veneersList.join(', ')+')');
  if(crownVeneersList.length) crownParts.push('коронки/винира ('+crownVeneersList.join(', ')+')');
  if(bridgeList.length){
    const bt = bridgeList.map(n => (s.teeth[n].crownBridgeTeeth || n)).join(', ');
    crownParts.push('мостовидной коронки ('+bt+')');
  }
  if(consoleList.length){
    const ct = consoleList.map(n => (s.teeth[n].crownBridgeTeeth || n)).join(', ');
    crownParts.push('консольной коронки ('+ct+')');
  }
  if(crownParts.length) parts.push('Состояние после установки '+crownParts.join(', '));

  for(const [active,jaw,label,torus] of [
    [scope.upper,s.jawUpper,'верхней челюсти','Небные торусы'],
    [scope.lower,s.jawLower,'нижней челюсти','Лингвальные торусы']
  ]){
    if(!active || !jaw.on) continue;
    if(jaw.boneLoss!=='не определяется'){
      parts.push('Убыль альвеолярной кости '+label+': '+jaw.boneLoss+' '+jaw.boneScope);
    }
    if(jaw.torus) parts.push(torus);
    if(jaw.retainers) parts.push('Ретейнеры на '+label);
    if(jaw.braces) parts.push('Брекет-система на '+label);
  }
  if(scope.upper && scope.lower && ['2','3'].includes(s.biteRatio)){
    parts.push(buildBiteRatioDesc(s).replace(/\.$/,''));
  }

  if(s.nose.on && s.nose.septum==='искривлена') parts.push('Искривление носовой перегородки '+s.nose.direction);
  else if(s.nose.on && s.nose.septum==='S-образно деформирована') parts.push('S-образная деформация носовой перегородки');
  if(s.neck && s.neck.on){
    if(s.neck.atlanto) parts.push('Асимметрия суставных щелей срединного атлантоосевого сустава');
    if(s.neck.kimmerle) parts.push('Аномалия Киммерле ' + (s.neck.kimmerleSide || 'справа'));
  }

  for(const [tmj,side] of [[s.tmjRight,'справа'],[s.tmjLeft,'слева']]){
    if(!tmj.on) continue;
    const findings = [];
    if(tmj.shape!=='обычной формы и размеров') findings.push('головка '+tmj.shape);
    if(tmj.cortex!=='тонкая') findings.push('кортикальная пластинка головки '+tmj.cortex);
    if(tmj.cortexState!=='ровная') findings.push('кортикальная пластинка головки '+tmj.cortexState);
    if(tmj.surface!=='не уплощена') findings.push('суставная поверхность уплощена');
    if(tmj.fossa!=='нормальной формы и размеров') findings.push('нижнечелюстная ямка '+tmj.fossa);
    if(tmj.fossaCont!=='непрерывная') findings.push('кортикальная пластинка ямки '+tmj.fossaCont);
    if(findings.length) parts.push('Костные изменения ВНЧС '+side+': '+findings.join(', '));
  }

  const sn = s.sinuses;
  for(const [sinus, label] of [
    [sn.frontal,'лобных пазух'],[sn.sphenoid,'клиновидной пазухи'],
    [sn.maxRight,'правой верхнечелюстной пазухи'],[sn.maxLeft,'левой верхнечелюстной пазухи']
  ]){
    if(!sinus.on) continue;
    if(sinus.mucosa==='неравномерно утолщена'){
      parts.push('Утолщение слизистой оболочки '+label+(sinus.thick ? ' до '+sinus.thick+' мм' : ''));
    }
    if(sinus.mucosa==='пневматизация тотально снижена'){
      parts.push('Тотальное снижение пневматизации '+label);
    }
  }
  if(sn.ethmoid.on && sn.ethmoid.air==='пневматизация снижена'){
    parts.push('Снижение пневматизации '+sn.ethmoid.side+' ячеек решётчатой кости');
  }

  const rightOA = sn.maxRight.on && (sn.maxRight.changes||[]).includes('ороантральное соустье');
  const leftOA = sn.maxLeft.on && (sn.maxLeft.changes||[]).includes('ороантральное соустье');
  if(rightOA && leftOA) parts.push('КТ признаки ороантрального соустья с обеих сторон');
  else if(rightOA)      parts.push('КТ признаки ороантрального соустья справа');
  else if(leftOA)       parts.push('КТ признаки ороантрального соустья слева');

  for(const im of s.implants){
    if(im.missing || !included.includes(im.pos) || !s.teeth[im.pos]?.implant) continue;
    if(im.jaw==='lower' && im.lowerApex==='в просвете канала нижнечелюстного нерва, деформирует его'){
      parts.push('Апекс импланта '+im.pos+' расположен в просвете нижнечелюстного канала '+toothSide(im.pos));
    } else if(im.jaw==='upper' && !im.fullySubmerged &&
        im.apexPosition==='выше замыкательной пластинки' && im.apexStructure){
      parts.push('Апекс импланта '+im.pos+' выступает за костную границу '+im.apexStructure+
        (im.apexAbove ? ' на '+im.apexAbove+' мм' : ''));
    } else {
      parts.push('Имплант в области зуба '+im.pos);
    }
  }

  const note = s.header.conclusionNote.trim();
  if(parts.length) return parts.join('.\n')+'.'+(note ? '\n'+note : '');
  if(note) return note;
  if(s.header.confirmNormal && scope.valid) return 'В оценённом объёме значимых изменений не выявлено.';
  return '';
}

function reportSections(s){
  const blocks = [{text:buildHeader(s)}];
  const add = text=>{if(text) blocks.push({text});};
  const sinuses = buildSinusesDesc(s);
  const nose = buildNoseDesc(s);
  if(sinuses) add('Околоносовые пазухи:\n'+sinuses);
  if(nose) add('Нос: '+nose);
  add(buildTmjDesc(s,'tmjLeft','слева'));
  add(buildTmjDesc(s,'tmjRight','справа'));
  const scope = studyScope(s);
  for(const [active, key, upper, title] of [
    [scope.upper,'jawUpper',true,'Верхняя челюсть:'],
    [scope.lower,'jawLower',false,'Нижняя челюсть:']
  ]){
    const jaw = s[key];
    const numbers = teethList(s).filter(n=>isUpper(n)===upper);
    const showJaw = active && jaw.on;
    const canalText = !upper && active ? buildNchnDesc(jaw, s) : '';
    if(!showJaw && !numbers.length && !canalText) continue;
    blocks.push({text:title,heading:true});
    if(showJaw) add(upper ? buildJawUpperDesc(s) : buildJawLowerDesc(s));
    if(numbers.length) blocks.push({numbers});
    if(showJaw) add(buildJawExtraDesc(jaw));
    add(canalText);
  }
  if(scope.upper && scope.lower) add(buildBiteRatioDesc(s));
  const neck = buildNeckDesc(s.neck);
  if(neck) add('Костные структуры шейного отдела в пределах поля исследования:\n'+neck);
  return blocks;
}

function buildDescriptionHtml(){
  return reportSections(state).map(block=>{
    if(block.numbers) return buildTeethTableHtml(block.numbers);
    const text = htmlFromText(block.text);
    return block.heading ? `<p><b>${text}</b></p>` : `<p>${text}</p>`;
  }).join('');
}

function descriptionText(){
  return reportSections(state).map(block=>block.numbers
    ? block.numbers.map(n=>n+' — '+toothText(n)).join('\n') : block.text
  ).join('\n\n');
}

/* ============================================================
   06. ШАБЛОНЫ ФОРМЫ
   ============================================================ */
function tmjMarkup(side,label){
  const k='tmj'+side;
  return `
  <div class="toggle-row"><span>ВНЧС ${label} — описывать</span>
    <label class="switch"><input type="checkbox" data-b="${k}.on"><i></i></label></div>
  <div class="grid">
    <label class="f">Кондилярная головка
      <select data-b="${k}.shape"><option>обычной формы и размеров</option><option>уменьшена</option><option>увеличена</option><option>деформирована</option></select></label>
    <label class="f">Скос<select data-b="${k}.bevel"><option>нет</option><option>скошена</option></select></label>
    <label class="f">Направление скоса<select data-b="${k}.bevelDir"><option>латеральном</option><option>медиальном</option></select></label>
    <label class="f">Кортикальная пластинка<select data-b="${k}.cortex"><option>тонкая</option><option>уплотнена</option><option>склерозирована</option></select></label>
    <label class="f">Контур<select data-b="${k}.cortexState"><option>ровная</option><option>неровная</option><option>деформирована</option></select></label>
    <label class="f">Деформирована за счёт<input data-b="${k}.deformReason" placeholder="указать причину"></label>
    <label class="f">Суставная поверхность<select data-b="${k}.surface"><option>не уплощена</option><option>несколько уплощена</option></select></label>
    <label class="f">Положение мыщелка<select data-b="${k}.condylePos"><option>в центре</option><option>смещён кзади</option><option>смещён кпереди</option></select></label>
    <label class="f">Нижнечелюстная ямка<select data-b="${k}.fossa"><option>нормальной формы и размеров</option><option>уплощена</option><option>деформирована</option></select></label>
    <label class="f">Кортикальная пластинка ямки<select data-b="${k}.fossaCortex"><option>тонкая</option><option>уплотнена</option></select></label>
    <label class="f">Непрерывность<select data-b="${k}.fossaCont"><option>непрерывная</option><option>не прослеживается в центральных отделах</option></select></label>
    <label class="f">Суставное пространство<select data-b="${k}.space"><option>не сужено</option><option>сужено</option></select></label>
    <label class="f">Конгруэнтность<select data-b="${k}.congruence"><option>конгруэнтны</option><option>не конгруэнтны</option></select></label>
  </div>
  <div class="grid" style="margin-top:8px">
    <label class="chk"><input type="checkbox" data-arr="${k}.spaceLocations" value="передних">передние отделы</label>
    <label class="chk"><input type="checkbox" data-arr="${k}.spaceLocations" value="задних">задние отделы</label>
    <label class="chk"><input type="checkbox" data-arr="${k}.spaceLocations" value="латеральных">латеральные отделы</label>
    <label class="chk"><input type="checkbox" data-arr="${k}.spaceLocations" value="медиальных">медиальные отделы</label>
    <label class="chk"><input type="checkbox" data-arr="${k}.spaceLocations" value="неравномерно во всех отделах">неравномерно во всех отделах</label>
  </div>
  <div class="hint" style="padding:2px 0 0">Отделы учитываются только при выборе «сужено».</div>
  <label class="f" style="margin-top:8px">Примечание<input data-b="${k}.note" maxlength="100"></label>
  <div class="sub" style="margin-top:16px"></div>`;
}

function toothMarkup(n,scope){
  const t = state.teeth[n] || {};
  const mode = MODE_LABELS.find(m=>t[m.key]);
  const markers = {missing:'−',normal:'✓',implant:'И',pathology:'!'};
  const classes = {missing:'missing',normal:'normal',implant:'impl',pathology:'path'};
  const active = selectedTooth===n;
  const available = scope.teeth.includes(n);
  const label = available ? mode?.label || 'Не оценён' : 'Вне выбранной области';
  return `<button type="button" class="tooth ${mode ? classes[mode.key] : ''} ${active ? 'sel' : ''}"
    data-tooth="${n}" aria-pressed="${active}" aria-label="Зуб ${n}. ${label}" ${available ? '' : 'disabled'}>
    ${n}<span class="tooth-status" aria-hidden="true">${mode && available ? markers[mode.key] : '&nbsp;'}</span>
  </button>`;
}

function implantMarkup(im, i, toothNum){
  const f=(key,label,type='text',opts=null)=>{
    if(type==='select'){
      const choices = im[key]==='' && !opts.some(option=>option?.value==='')
        ? [{value:'',label:'Не оценено'},...opts] : opts;
      const list = choices.map(o=>{
        const val = typeof o==='object' ? o.value : o;
        const lab = typeof o==='object' ? o.label : o;
        const sel = (im[key]===val || (!im[key] && val==='')) ? 'selected' : '';
        return `<option value="${val}" ${sel}>${lab}</option>`;
      }).join('');
      return `<label class="f">${label}<select data-i="${i}" data-k="${key}">${list}</select></label>`;
    }
    if(type==='checkbox')
      return `<label class="chk"><input type="checkbox" data-i="${i}" data-k="${key}" ${im[key]?'checked':''}>${label}</label>`;
    return `<label class="f">${label}<input data-i="${i}" data-k="${key}" value="${escapeAttr(im[key])}"></label>`;
  };

  const isUpperJ = im.jaw === 'upper';

  let apexBlock = '';
  if(isUpperJ){
    apexBlock = `
      ${f('fullySubmerged','Полностью погружен в костную ткань','checkbox')}
      ${!im.fullySubmerged ? `
        <div class="grid" style="margin-top:6px">
          ${f('apexPosition','Апекс расположен','select',[{value:'',label:'Не оценено'},'на уровне замыкательной пластинки','выше замыкательной пластинки'])}
          ${im.apexPosition==='выше замыкательной пластинки' ? `
            ${f('apexStructure','Структура','select',['верхнечелюстной пазухи','носовой полости'])}
            ${f('apexAbove','Выше на, мм')}
          ` : ''}
        </div>
      ` : ''}`;
  } else {
    apexBlock = `
      <div class="grid" style="margin-top:6px">
        ${f('lowerApex','Апекс','select',[{value:'',label:'Не оценено'},'вне канала нижнечелюстного нерва','на уровне стенки канала нижнечелюстного нерва','в просвете канала нижнечелюстного нерва, деформирует его'])}
      </div>`;
  }

  return `
  <div class="imp-card" style="margin-top:12px;border-color:var(--accent);background:var(--head)">
    <h4 style="color:var(--accent)">Данные импланта в области зуба ${toothNum}</h4>
    <div class="grid">
      ${f('length','Длина, мм')}
      ${f('diameter','Диаметр, мм')}
      ${f('angulation','Наклон','select',['нет','вестибулярный','медиальный','небный','язычный','дистальный'])}
      ${f('degree','Степень наклона','select',['умеренный','выраженный'])}
      ${f('multipleAngulation','Несколько наклонов','checkbox')}
      ${f('shift','Положение','select',['центральное','вестибулярное','небное','язычное'])}
      ${f('parallel','Параллельно','select',['нет','да'])}
      ${im.parallel==='да' ? f('parallelTooth','Параллельно зубу') : ''}
      ${f('neck','Шейка','select',['на уровне альвеолярного гребня','ниже уровня альвеолярного гребня','выше уровня альвеолярного гребня'])}
      ${f('neckTooth','Уровень шейки зуба')}
      ${f('neckToothDir','Направление','select',['выше','ниже'])}
    </div>
    <div class="sub" style="margin-top:10px">Апекс</div>
    ${apexBlock}
    <div class="sub" style="margin-top:10px">Замыкательная пластинка</div>
    <div class="grid">
      ${f('laminaDefect','Замыкательная пластинка не прослеживается','select',[{value:'',label:'—'},{value:'да',label:'да'},{value:'нет',label:'нет'}])}
      ${im.laminaDefect==='да' ? `
        ${f('laminaSurface','Поверхность','select',['вестибулярной','небной','медиальной','дистальной'])}
        ${f('laminaExtent','Протяжённость','select',['1/3','1/2','2/3','по всей длине',{value:'_мм',label:'В миллиметрах'}])}
        ${im.laminaExtent==='_мм' ? f('laminaMM','Протяжённость, мм') : ''}
      ` : ''}
      ${f('resorption','Резорбция костной ткани','checkbox')}
      ${im.resorption ? `
        ${f('resorptionLocation','Область резорбции','select',['апекса','шейки'])}
        ${f('resorptionExtent','Протяжённость','select',['1/3','1/2','2/3','по всей длине',{value:'_мм',label:'В миллиметрах'}])}
        ${im.resorptionExtent==='_мм' ? f('resorptionMM','Протяжённость, мм') : ''}
      ` : ''}
    </div>
    <div class="sub" style="margin-top:10px">Расстояния</div>
    <div class="grid">
      ${f('distMedialWhich','Медиальный зуб/имплант')}
      ${f('distMedial','До него, мм')}
      ${f('distDistalWhich','Дистальный зуб/имплант')}
      ${f('distDistal','До него, мм')}
      ${f('distWallType','Стенка','select',['носовой полости','верхнечелюстной пазухи'])}
      ${f('distWall','До стенки, мм')}
    </div>
    <div class="sub" style="margin-top:10px">Толщина костной ткани</div>
    <div class="grid">
      ${f('thickVestNeckLevel','Вестибулярно — уровень','select',['шейки','средней части','альвеолярного гребня'])}
      ${f('thickVestNeck','Вестибулярно — мм')}
      ${f('thickVestApexLevel','Апекс — уровень','select',['апекса','замыкательной пластинки верхнечелюстной пазухи','замыкательной пластинки носовой полости'])}
      ${f('thickVestApex','Апекс — мм')}
      ${f('thickPalNeckLevel','Небно/язычно — уровень','select',['шейки','средней части','альвеолярного гребня'])}
      ${f('thickPalNeck','Небно/язычно — мм')}
      ${f('thickPalApex','Апекс (небно/язычно) — мм')}
    </div>
    <div class="sub" style="margin-top:10px">Установлено</div>
    <div class="grid">
      ${f('abutment','Тип','select',['заглушка','абатмент','формирователь десны','абатмент и коронка','мостовидная коронка'])}
      ${im.abutment==='мостовидная коронка' ? f('bridge','Мостовидная коронка (X.X-X.X)') : ''}
      ${im.abutment==='абатмент и коронка' ? f('height','Высота абатмента и коронки, мм') : ''}
    </div>
    <label class="chk" style="margin-top:8px"><input type="checkbox" data-i="${i}" data-k="missing" ${im.missing?'checked':''}>имплант отсутствует (удалён)</label>
  </div>`;
}

function renderCanalsBranches(n){
  const t = state.teeth[n];
  if(!t || !t.depulp || !Array.isArray(t.canalData) || !t.canalData.length) return '';
  const names = canalNamesForTooth(n);
  let out = '';
  t.canalData.forEach((c, i)=>{
    const hasInlay = !!c.hasInlay;
    out += `
      <div class="imp-card" style="margin-top:8px;border-color:var(--line);background:var(--warn-bg)">
        <h4 style="color:var(--warn)">Канал ${i+1}</h4>
        <div class="grid">
          <label class="f">Название канала
            <select data-ct="name" data-ci="${i}">
              <option value="">—</option>
              ${names.map(nm=>`<option ${c.name===nm?'selected':''}>${nm}</option>`).join('')}
            </select></label>
          <label class="chk" style="margin-top:22px"><input type="checkbox" data-ct="hasInlay" data-ci="${i}" ${hasInlay?'checked':''}>Вкладка</label>
          ${hasInlay ? `
            <label class="f">Тип вкладки
              <select data-ct="inlayType" data-ci="${i}">
                <option ${c.inlayType==='Культевая вкладка'?'selected':''}>Культевая вкладка</option>
                <option ${c.inlayType==='Штифт'?'selected':''}>Штифт</option>
                <option ${c.inlayType==='рентгеннегативный штифт'?'selected':''}>рентгеннегативный штифт</option>
              </select></label>
            <label class="f">Длина вкладки
              <select data-ct="inlayLength" data-ci="${i}">
                <option ${c.inlayLength==='1/4'?'selected':''}>1/4</option>
                <option ${c.inlayLength==='1/3'?'selected':''}>1/3</option>
                <option ${c.inlayLength==='1/2'?'selected':''}>1/2</option>
                <option ${c.inlayLength==='2/3'?'selected':''}>2/3</option>
                <option ${c.inlayLength==='всю длину канала'?'selected':''}>всю длину канала</option>
              </select></label>
          ` : ''}
          <label class="f">Состояние канала
            <select data-ct="canalFilled" data-ci="${i}">
              <option value="">Не оценено</option>
              <option value="на всем протяжении" ${c.canalFilled==='на всем протяжении'?'selected':''}>запломбирован на всём протяжении</option>
              <option value="не доходя до апекса" ${c.canalFilled==='не доходя до апекса'?'selected':''}>не доходя до апекса</option>
            </select></label>
          ${c.canalFilled==='не доходя до апекса' ? `
            <label class="f">Не доходя, мм
              <input data-ct="canalMM" data-ci="${i}" value="${escapeAttr(c.canalMM||'')}"></label>
            <label class="f">Прослеживается
              <select data-ct="canalVisible" data-ci="${i}">
                <option value="">Не оценено</option>
                <option ${c.canalVisible==='прослеживается'?'selected':''}>прослеживается</option>
                <option ${c.canalVisible==='не прослеживается'?'selected':''}>не прослеживается</option>
              </select></label>
          ` : ''}
          <label class="chk" style="margin-top:6px"><input type="checkbox" data-ct="beyondApex" data-ci="${i}" ${c.beyondApex?'checked':''}>За апекс</label>
          ${c.beyondApex ? `
            <div class="grid" style="margin-top:6px">
              <label class="f">Количество материала
                <select data-ct="beyondAmount" data-ci="${i}">
                  <option value="">Не указано</option>
                  <option value="небольшого" ${smallBeyondAmount(c)?'selected':''}>небольшое количество</option>
                </select></label>
              <label class="f">Локализация
                <select data-ct="beyondLocation" data-ci="${i}">
                  <option ${c.beyondLocation==='в костную ткань'?'selected':''}>в костную ткань</option>
                  <option ${c.beyondLocation==='в мягкие ткани'?'selected':''}>в мягкие ткани</option>
                  <option ${c.beyondLocation==='в полость деструкции'?'selected':''}>в полость деструкции</option>
                  <option ${c.beyondLocation==='в периодонтальную щель'?'selected':''}>в периодонтальную щель</option>
                </select></label>
              <label class="f">Фрагменты до, мм
                <input data-ct="beyondFragmentsMM" data-ci="${i}" value="${escapeAttr(c.beyondFragmentsMM||'')}"></label>
            </div>
          ` : ''}
        </div>
      </div>`;
  });
  return out;
}

function renderToothEditor(){
  const box=document.getElementById('toothEditor');
  if(!selectedTooth){ box.innerHTML='<div class="hint" style="padding:8px 0">Нажмите на зуб, чтобы описать его.</div>'; return; }
  const n=selectedTooth, t=state.teeth[n]||{};

  const activeMode = MODE_LABELS.find(m => t[m.key]);
  let modeCheckboxes = '';
  if(activeMode){
    modeCheckboxes = `<label class="chk"><input type="checkbox" data-t="${activeMode.key}" ${t[activeMode.key]?'checked':''}>${activeMode.label}</label>`;
  } else {
    modeCheckboxes = MODE_LABELS.map(m =>
      `<label class="chk"><input type="checkbox" data-t="${m.key}">${m.label}</label>`
    ).join('');
  }

  let inner='';
  if(t.missing){
    inner='<div class="hint" style="padding:8px 0">Зуб отмечен как отсутствующий.</div>';
  } else if(t.implant){
    const idx = ensureImplantForTooth(n);
    inner = implantMarkup(state.implants[idx], idx, n);
  } else if(t.normal){
    const r=t.roots||'', c=t.canals||'', cs=t.crownState||'без выраженных изменений';
    const sd   = t.shiftDegree || 'умеренное';
    const sdir = t.shiftDir    || 'медиальное';
    const td   = t.tiltDegree  || 'умеренный';
    const tdir = t.tiltDir     || 'медиальный';
    const tdir2= t.tiltDir2    || 'медиальный';
    const shiftDirs = ['медиальное','вестибулярное','дистальное','небное','язычное'];
    const tiltDirs  = ['медиальный','вестибулярный','дистальный','небный','язычный'];

    inner=`
      <div class="grid" style="margin-top:8px">
        <label class="f">Корневая система
          <select data-t="roots">
            <option value="">Не оценено</option>
            <option value="1" ${r==='1'?'selected':''}>1 корень</option>
            <option value="2" ${r==='2'?'selected':''}>2 корня</option>
            <option value="3" ${r==='3'?'selected':''}>3 корня</option>
            <option value="4" ${r==='4'?'selected':''}>4 корня</option>
          </select></label>
        <label class="f">Корневые каналы
          <select data-t="canals">
            <option value="">Не оценено</option>
            <option value="1" ${c==='1'?'selected':''}>1</option>
            <option value="2" ${c==='2'?'selected':''}>2</option>
            <option value="3" ${c==='3'?'selected':''}>3</option>
            <option value="4" ${c==='4'?'selected':''}>4</option>
          </select></label>
        <label class="f">Коронковая часть
          <select data-t="crownState">
            <option ${cs==='без выраженных изменений'?'selected':''}>без выраженных изменений</option>
            <option ${cs==='без видимых изменений'?'selected':''}>без видимых изменений</option>
          </select></label>
      </div>

      <label class="chk" style="margin-top:10px"><input type="checkbox" data-t="shift" ${t.shift?'checked':''}>Смещение</label>
      ${t.shift ? `
        <div class="grid" style="margin-top:6px">
          <label class="f">Степень
            <select data-t="shiftDegree">
              <option ${sd==='умеренное'?'selected':''}>умеренное</option>
              <option ${sd==='выраженное'?'selected':''}>выраженное</option>
            </select></label>
          <label class="f">Направление
            <select data-t="shiftDir">
              ${shiftDirs.map(d=>`<option ${sdir===d?'selected':''}>${d}</option>`).join('')}
            </select></label>
        </div>
        <label class="chk"><input type="checkbox" data-t="rotation" ${t.rotation?'checked':''}>Ротация</label>
      ` : ''}

      <label class="chk" style="margin-top:10px"><input type="checkbox" data-t="tilt" ${t.tilt?'checked':''}>Наклон</label>
      ${t.tilt ? `
        <div class="grid" style="margin-top:6px">
          <label class="f">Степень
            <select data-t="tiltDegree">
              <option ${td==='умеренный'?'selected':''}>умеренный</option>
              <option ${td==='выраженный'?'selected':''}>выраженный</option>
            </select></label>
          <label class="f">Направление
            <select data-t="tiltDir">
              ${tiltDirs.map(d=>`<option ${tdir===d?'selected':''}>${d}</option>`).join('')}
            </select></label>
        </div>
        <label class="chk"><input type="checkbox" data-t="tiltMulti" ${t.tiltMulti?'checked':''}>Многоосевое</label>
        ${t.tiltMulti ? `
          <div class="grid" style="margin-top:6px">
            <label class="f">Направление 2
              <select data-t="tiltDir2">
                ${tiltDirs.map(d=>`<option ${tdir2===d?'selected':''}>${d}</option>`).join('')}
              </select></label>
          </div>
        ` : ''}
      ` : ''}
    `;
  } else if(t.pathology){
    syncCanalData(n);
    if(t.caries && !t.cariesData) t.cariesData = emptyCariesData();
    const r = t.roots || '';
    const c = t.canals || '';
    const cd = t.cariesData || emptyCariesData();
    const surfaces = ['жевательной','дистальной','медиальной','язычной','небной'];
    const restorationSurfaces = surfaces.concat(['по дистальному краю','по медиальному краю']);
    const restorationSurfaceDefault = t.restorationSurface || (cd && cd.surface) || 'жевательной';

    inner=`
      <div class="grid" style="margin-top:8px">
        <label class="f">Корневая система
          <select data-t="roots">
            <option value="">Не оценено</option>
            <option value="1" ${r==='1'?'selected':''}>1 корень</option>
            <option value="2" ${r==='2'?'selected':''}>2 корня</option>
            <option value="3" ${r==='3'?'selected':''}>3 корня</option>
            <option value="4" ${r==='4'?'selected':''}>4 корня</option>
          </select></label>
        <label class="f">Корневые каналы
          <select data-t="canals">
            <option value="">Не оценено</option>
            <option value="1" ${c==='1'?'selected':''}>1</option>
            <option value="2" ${c==='2'?'selected':''}>2</option>
            <option value="3" ${c==='3'?'selected':''}>3</option>
            <option value="4" ${c==='4'?'selected':''}>4</option>
          </select></label>
      </div>

      <label class="chk" style="margin-top:8px"><input type="checkbox" data-t="depulp" ${t.depulp?'checked':''}>Признаки эндодонтического лечения</label>
      ${t.depulp ? renderCanalsBranches(n) : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="caries" ${t.caries?'checked':''}>Кариес</label>
      ${t.caries ? `
        <div class="grid" style="margin-top:6px">
          <label class="f">Поверхность
            <select data-t="cariesData.surface">
              ${surfaces.map(s=>`<option ${cd.surface===s?'selected':''}>${s}</option>`).join('')}
            </select></label>
          <label class="f">Тип поражения
            <select data-t="cariesData.lesion">
              <option ${cd.lesion==='гиподенсивный очаг под эмалью'?'selected':''}>гиподенсивный очаг под эмалью</option>
              <option ${cd.lesion==='дефект'?'selected':''}>дефект</option>
              <option ${cd.lesion==='гиподенсивный очаг под пломбой'?'selected':''}>гиподенсивный очаг под пломбой</option>
              <option ${cd.lesion==='гиподенсивный очаг под реставрацией'?'selected':''}>гиподенсивный очаг под реставрацией</option>
              <option ${cd.lesion==='неплотное прилегание'?'selected':''}>неплотное прилегание</option>
            </select></label>
          <label class="f">Размер до, мм
            <input data-t="cariesData.lesionMM" value="${escapeAttr(cd.lesionMM||'')}"></label>
        </div>
        ${cd.lesion==='неплотное прилегание' ? `
          <label class="f" style="margin-top:6px">Локализация
            <select data-t="cariesData.leakageLocation">
              <option ${(cd.leakageLocation||'в центральных отделах')==='в центральных отделах'?'selected':''}>в центральных отделах</option>
              <option ${cd.leakageLocation==='по дистальному краю'?'selected':''}>по дистальному краю</option>
              <option ${cd.leakageLocation==='по медиальному краю'?'selected':''}>по медиальному краю</option>
              <option ${cd.leakageLocation==='по нижнему краю'?'selected':''}>по нижнему краю</option>
              <option ${cd.leakageLocation==='по верхнему краю'?'selected':''}>по верхнему краю</option>
            </select></label>
        ` : ''}
        <label class="chk"><input type="checkbox" data-t="cariesData.multiple" ${cd.multiple?'checked':''}>Множественное поражение</label>
        ${cd.multiple ? `
          <div class="grid" style="margin-top:6px">
            <label class="f">Поверхность (2)
              <select data-t="cariesData.multipleData.surface">
                ${surfaces.map(s=>`<option ${cd.multipleData && cd.multipleData.surface===s?'selected':''}>${s}</option>`).join('')}
              </select></label>
            <label class="f">Тип поражения (2)
              <select data-t="cariesData.multipleData.lesion">
                <option ${cd.multipleData && cd.multipleData.lesion==='гиподенсивный очаг под эмалью'?'selected':''}>гиподенсивный очаг под эмалью</option>
                <option ${cd.multipleData && cd.multipleData.lesion==='дефект'?'selected':''}>дефект</option>
                <option ${cd.multipleData && cd.multipleData.lesion==='гиподенсивный очаг под пломбой'?'selected':''}>гиподенсивный очаг под пломбой</option>
                <option ${cd.multipleData && cd.multipleData.lesion==='гиподенсивный очаг под реставрацией'?'selected':''}>гиподенсивный очаг под реставрацией</option>
                <option ${cd.multipleData && cd.multipleData.lesion==='неплотное прилегание'?'selected':''}>неплотное прилегание</option>
              </select></label>
            <label class="f">Размер до, мм (2)
              <input data-t="cariesData.multipleData.lesionMM" value="${((cd.multipleData && cd.multipleData.lesionMM)||'').toString().replace(/"/g,'&quot;')}"></label>
          </div>
          ${cd.multipleData && cd.multipleData.lesion==='неплотное прилегание' ? `
            <label class="f" style="margin-top:6px">Локализация (2)
              <select data-t="cariesData.multipleData.leakageLocation">
                <option ${((cd.multipleData && cd.multipleData.leakageLocation)||'в центральных отделах')==='в центральных отделах'?'selected':''}>в центральных отделах</option>
                <option ${cd.multipleData && cd.multipleData.leakageLocation==='по дистальному краю'?'selected':''}>по дистальному краю</option>
                <option ${cd.multipleData && cd.multipleData.leakageLocation==='по медиальному краю'?'selected':''}>по медиальному краю</option>
                <option ${cd.multipleData && cd.multipleData.leakageLocation==='по нижнему краю'?'selected':''}>по нижнему краю</option>
                <option ${cd.multipleData && cd.multipleData.leakageLocation==='по верхнему краю'?'selected':''}>по верхнему краю</option>
              </select></label>
          ` : ''}
        ` : ''}
        <label class="f" style="margin-top:6px">Камера
          <select data-t="cariesData.pulpChamber">
            <option ${cd.pulpChamber==='без признаков повреждения стенки пульпарной камеры'?'selected':''}>без признаков повреждения стенки пульпарной камеры</option>
            <option ${cd.pulpChamber==='с признаками повреждения стенки пульпарной камеры'?'selected':''}>с признаками повреждения стенки пульпарной камеры</option>
          </select></label>
      ` : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="restoration" ${t.restoration?'checked':''}>Реставрация</label>
      ${t.restoration ? `
        <div class="grid" style="margin-top:6px">
          <label class="f">Поверхность
            <select data-t="restorationSurface">
              ${restorationSurfaces.map(s=>`<option ${restorationSurfaceDefault===s?'selected':''}>${s}</option>`).join('')}
            </select></label>
          <label class="f">Тип
            <select data-t="restorationType">
              <option ${(t.restorationType||'пломба')==='пломба'?'selected':''}>пломба</option>
              <option ${t.restorationType==='пломбы'?'selected':''}>пломбы</option>
              <option ${t.restorationType==='большая пломба/реставрация'?'selected':''}>большая пломба/реставрация</option>
            </select></label>
        </div>
      ` : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="crownDestr" ${t.crownDestr?'checked':''}>Разрушение коронки</label>
      ${t.crownDestr ? `
        <div class="grid" style="margin-top:6px">
          <label class="f">Тип разрушения
            <select data-t="crownDestrType">
              <option ${t.crownDestrType==='уменьшена в размерах'?'selected':''}>уменьшена в размерах</option>
              <option ${t.crownDestrType==='разрушена на 1/3'?'selected':''}>разрушена на 1/3</option>
              <option ${t.crownDestrType==='разрушена на 1/2'?'selected':''}>разрушена на 1/2</option>
              <option ${t.crownDestrType==='разрушена на 2/3'?'selected':''}>разрушена на 2/3</option>
              <option ${t.crownDestrType==='полностью'?'selected':''}>полностью</option>
            </select></label>
        </div>
        <label class="chk"><input type="checkbox" data-t="crownRestoration" ${t.crownRestoration?'checked':''}>Реставрация</label>
      ` : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="neckDestr" ${t.neckDestr?'checked':''}>Разрушение шейки</label>
      ${t.neckDestr ? `
        <label class="f" style="margin-top:6px">Тип
          <select data-t="neckDestrType">
            <option ${t.neckDestrType==='полностью'?'selected':''}>полностью</option>
            <option ${t.neckDestrType==='частично'?'selected':''}>частично</option>
          </select></label>
      ` : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="crown" ${t.crown?'checked':''}>КОРОНКА</label>
      ${t.crown ? `
        <div class="grid" style="margin-top:6px">
          <label class="f">Тип
            <select data-t="crownType">
              <option ${t.crownType==='Искусственная коронка'?'selected':''}>Искусственная коронка</option>
              <option ${t.crownType==='винир'?'selected':''}>винир</option>
              <option ${t.crownType==='коронка/винир'?'selected':''}>коронка/винир</option>
              <option ${t.crownType==='мостовидная коронка'?'selected':''}>мостовидная коронка</option>
              <option ${t.crownType==='Консольная коронка'?'selected':''}>Консольная коронка</option>
            </select></label>
          ${(t.crownType==='мостовидная коронка' || t.crownType==='Консольная коронка') ? `
            <label class="f">Примечание зубы
              <input data-t="crownBridgeTeeth" value="${escapeAttr(t.crownBridgeTeeth||'')}"></label>
          ` : ''}
        </div>
      ` : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="dystopia" ${t.dystopia?'checked':''}>Дистопия</label>
      ${t.dystopia ? `
        <label class="chk"><input type="checkbox" data-t="dystopiaHorizontal" ${t.dystopiaHorizontal?'checked':''}>Горизонтальное положение</label>
        <div class="grid" style="margin-top:6px">
          <label class="f">Наклон 1 — степень
            <select data-t="dystopiaAng1Degree">
              <option value="">—</option>
              <option ${t.dystopiaAng1Degree==='умеренный'?'selected':''}>умеренный</option>
              <option ${t.dystopiaAng1Degree==='выраженный'?'selected':''}>выраженный</option>
            </select></label>
          <label class="f">Наклон 1 — направление
            <select data-t="dystopiaAng1Dir">
              <option value="">—</option>
              <option ${t.dystopiaAng1Dir==='медиальный'?'selected':''}>медиальный</option>
              <option ${t.dystopiaAng1Dir==='дистальный'?'selected':''}>дистальный</option>
              <option ${t.dystopiaAng1Dir==='вестибулярный'?'selected':''}>вестибулярный</option>
              <option ${t.dystopiaAng1Dir==='язычный'?'selected':''}>язычный</option>
              <option ${t.dystopiaAng1Dir==='небный'?'selected':''}>небный</option>
            </select></label>
          <label class="f">Наклон 2 — степень
            <select data-t="dystopiaAng2Degree">
              <option value="">—</option>
              <option ${t.dystopiaAng2Degree==='умеренный'?'selected':''}>умеренный</option>
              <option ${t.dystopiaAng2Degree==='выраженный'?'selected':''}>выраженный</option>
            </select></label>
          <label class="f">Наклон 2 — направление
            <select data-t="dystopiaAng2Dir">
              <option value="">—</option>
              <option ${t.dystopiaAng2Dir==='медиальный'?'selected':''}>медиальный</option>
              <option ${t.dystopiaAng2Dir==='дистальный'?'selected':''}>дистальный</option>
              <option ${t.dystopiaAng2Dir==='вестибулярный'?'selected':''}>вестибулярный</option>
              <option ${t.dystopiaAng2Dir==='язычный'?'selected':''}>язычный</option>
              <option ${t.dystopiaAng2Dir==='небный'?'selected':''}>небный</option>
            </select></label>
        </div>
      `: ''}
        <label class="chk"><input type="checkbox" data-t="retention" ${t.retention?'checked':''}>Ретенция</label>
        ${t.retention ? `
          <label class="f">Тип ретенции
            <select data-t="retentionType">
              <option value="">Не уточнено</option>
              <option ${t.retentionType==='полная'?'selected':''}>полная</option>
              <option ${t.retentionType==='неполная'?'selected':''}>неполная</option>
            </select></label>
        ` : ''}

      <label class="chk" style="margin-top:12px"><input type="checkbox" data-t="periodontitis" ${t.periodontitis?'checked':''}>Периодонтальная щель</label>
      ${t.periodontitis ? `
        <label class="f" style="margin-top:6px">Состояние
          <select data-t="perioState">
            <option value="">Не оценено</option>
            <option ${t.perioState==='не расширена'?'selected':''}>не расширена</option>
            <option ${t.perioState==='расширена'?'selected':''}>расширена</option>
          </select></label>
        ${t.perioState==='расширена' ? `
          <label class="f">Тип
            <select data-t="perioType">
              <option value="">Расширение щели без уточнения</option>
              <option ${t.perioType==='Апикальная периодонтальная щель расширена'?'selected':''}>Апикальная периодонтальная щель расширена</option>
              <option ${t.perioType==='Очаг деструкции костной ткани в области апекса'?'selected':''}>Очаг деструкции костной ткани в области апекса</option>
            </select></label>
          ${t.perioType==='Очаг деструкции костной ткани в области апекса' ? `
            <label class="f">Очаг до, мм
              <input data-t="perioMM" value="${escapeAttr(t.perioMM||'')}"></label>
            <label class="f">Примечание
              <input data-t="perioNote" maxlength="100" value="${escapeAttr(t.perioNote||'')}"></label>
          ` : ''}
        ` : ''}
      ` : ''}

      <label class="f" style="margin-top:12px">Примечание
        <input data-t="note" maxlength="100" value="${escapeAttr(t.note||'')}"></label>
    `;
  } else {
    inner='<div class="hint" style="padding:8px 0">Выберите режим выше.</div>';
  }

  box.innerHTML=`
  <div class="imp-card" style="margin-top:12px">
    <h4>Зуб ${n}<button class="btn small alt" data-clear="${n}" style="background:#fdeaea;color:#c0392b">Сбросить</button></h4>
    ${modeCheckboxes}
    ${inner}
  </div>`;
}

function renderNchnBlock(){
  const box = document.getElementById('nchnBlock');
  if(!box) return;
  const nl = state.jawLower;
  let h = `<div class="grid">
    <label class="f">Каналы НЧН
      <select data-b="jawLower.nchn">
        <option value="">Не оценено</option>
        <option value="норма" ${nl.nchn==='норма'?'selected':''}>норма</option>
        <option value="патология" ${nl.nchn==='патология'?'selected':''}>патология</option>
      </select></label>
  </div>`;
  if(nl.nchn === 'патология'){
    const sideBlock = (key, label) => {
      const s = nl[key];
      let b = `<div class="sub" style="margin-top:8px">${label}</div>
        <div class="grid">
          <label class="f">Состояние
            <select data-b="jawLower.${key}.mode">
              <option value="">Не оценено</option>
              <option value="норма" ${s.mode==='норма'?'selected':''}>норма</option>
              <option value="патология" ${s.mode==='патология'?'selected':''}>патология</option>
            </select></label>
        </div>`;
      if(s.mode === 'патология'){
        b += `<div class="grid" style="margin-top:6px">
          <label class="f">Тип патологии
            <select data-b="jawLower.${key}.patType">
              <option value="сужен" ${s.patType==='сужен'?'selected':''}>сужен</option>
              <option value="деформирован" ${s.patType==='деформирован'?'selected':''}>деформирован</option>
              <option value="стенка четко не прослеживается" ${s.patType==='стенка четко не прослеживается'?'selected':''}>стенка четко не прослеживается</option>
            </select></label>
        </div>
        <div class="grid" style="margin-top:6px">
          <label class="f">За счёт
            <select data-b="jawLower.${key}.cause">
              <option value="корня зуба" ${s.cause==='корня зуба'?'selected':''}>корня зуба</option>
              <option value="импланта" ${s.cause==='импланта'?'selected':''}>импланта</option>
              <option value="очага деструкции костной ткани" ${s.cause==='очага деструкции костной ткани'?'selected':''}>очага деструкции костной ткани</option>
            </select></label>
          <label class="f">Значение (до 20 симв.)
            <input data-b="jawLower.${key}.causeValue" maxlength="20" value="${escapeAttr(s.causeValue||'')}"></label>
        </div>`;
      }
      return b;
    };
    h += sideBlock('nchnRight', 'Правый канал');
    h += sideBlock('nchnLeft', 'Левый канал');
  }
  box.innerHTML = h;
}

function renderBiteRatioBlock(){
  const box = document.getElementById('biteRatioBlock');
  if(!box) return;
  const b = state;
  let h = `<div class="grid">
    <label class="f">Класс по Энглю
      <select data-b="biteRatio">
        <option value="">Не оценено</option>
        <option value="1" ${b.biteRatio==='1'?'selected':''}>1 класс</option>
        <option value="2" ${b.biteRatio==='2'?'selected':''}>2 класс</option>
        <option value="3" ${b.biteRatio==='3'?'selected':''}>3 класс</option>
      </select></label>
    ${b.biteRatio==='2' ? `
      <label class="f">Подкласс по Энглю
        <select data-b="engleSub">
          <option value="">Не указан</option>
          <option value="1" ${b.engleSub==='1'?'selected':''}>1 подкласс</option>
          <option value="2" ${b.engleSub==='2'?'selected':''}>2 подкласс</option>
        </select></label>
    ` : ''}
  </div>`;
  box.innerHTML = h;
}

function renderNeckBlock(){
  const box = document.getElementById('neckBlock');
  if(!box) return;
  const n = state.neck;
  let h = `<div class="toggle-row"><span>Шейный отдел позвоночника — описывать</span>
    <label class="switch"><input type="checkbox" data-b="neck.on" ${n.on?'checked':''}><i></i></label></div>`;
  if(!n.on){ box.innerHTML = h; return; }

  h += `<div class="sub">Отклонение вертикальной оси</div>
    <label class="chk"><input type="checkbox" data-b="neck.axisDeviation" ${n.axisDeviation?'checked':''}>Определяется отклонение вертикальной оси позвоночника</label>`;
  if(n.axisDeviation){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Направление
        <select data-b="neck.axisDir">
          <option ${n.axisDir==='влево'?'selected':''}>влево</option>
          <option ${n.axisDir==='вправо'?'selected':''}>вправо</option>
        </select></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Ротация</div>
    <label class="chk"><input type="checkbox" data-b="neck.rotation" ${n.rotation?'checked':''}>Определяется ротация</label>`;
  if(n.rotation){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Уровень
        <select data-b="neck.rotationWhich">
          <option value="-" ${n.rotationWhich==='-'?'selected':''}>—</option>
          <option ${n.rotationWhich==='верхних'?'selected':''}>верхних</option>
          <option ${n.rotationWhich==='нижних'?'selected':''}>нижних</option>
        </select></label>
      <label class="f">Направление
        <select data-b="neck.rotationDir">
          <option ${n.rotationDir==='влево'?'selected':''}>влево</option>
          <option ${n.rotationDir==='вправо'?'selected':''}>вправо</option>
        </select></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Суставы</div>
    <label class="chk"><input type="checkbox" data-b="neck.joints" ${n.joints?'checked':''}>Сужение суставных щелей межпозвонковых суставов</label>`;
  if(n.joints){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Сегменты (до 20 симв.)
        <input data-b="neck.jointsSegments" maxlength="20" value="${escapeAttr(n.jointsSegments||'')}"></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Краевые костные разрастания</div>
    <label class="chk"><input type="checkbox" data-b="neck.edgeFront" ${n.edgeFront?'checked':''}>По передним углам тел</label>`;
  if(n.edgeFront){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Дополнить (до 20 симв.)
        <input data-b="neck.edgeFrontText" maxlength="20" value="${escapeAttr(n.edgeFrontText||'')}"></label>
    </div>`;
  }
  h += `<label class="chk"><input type="checkbox" data-b="neck.edgeBack" ${n.edgeBack?'checked':''}>По задним углам тел</label>`;
  if(n.edgeBack){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Дополнить (до 20 симв.)
        <input data-b="neck.edgeBackText" maxlength="20" value="${escapeAttr(n.edgeBackText||'')}"></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Межпозвонковые промежутки</div>
    <label class="chk"><input type="checkbox" data-b="neck.discSpace" ${n.discSpace?'checked':''}>Определяется снижение высоты межпозвонковых промежутков</label>`;
  if(n.discSpace){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Степень
        <select data-b="neck.discDegree">
          <option ${n.discDegree==='умеренное'?'selected':''}>умеренное</option>
          <option ${n.discDegree==='выраженное'?'selected':''}>выраженное</option>
        </select></label>
      <label class="f">Характер
        <select data-b="neck.discEvenness">
          <option ${n.discEvenness==='равномерное'?'selected':''}>равномерное</option>
          <option ${n.discEvenness==='неравномерное'?'selected':''}>неравномерное</option>
        </select></label>
      <label class="f">Сегменты (до 20 симв.)
        <input data-b="neck.discSegments" maxlength="20" value="${escapeAttr(n.discSegments||'')}"></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Замыкательные пластинки тел позвонков</div>
    <label class="chk"><input type="checkbox" data-b="neck.endplates" ${n.endplates?'checked':''}>Описывать</label>`;
  if(n.endplates){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Дополнить (до 20 симв.)
        <input data-b="neck.endplatesText" maxlength="20" value="${escapeAttr(n.endplatesText||'')}"></label>
      <label class="f">Состояние
        <select data-b="neck.endplatesState">
          <option ${n.endplatesState==='уплотнены'?'selected':''}>уплотнены</option>
          <option ${n.endplatesState==='склерозированы'?'selected':''}>склерозированы</option>
        </select></label>
      <label class="f">Деформация
        <select data-b="neck.endplatesDeform">
          <option ${n.endplatesDeform==='деформированы'?'selected':''}>деформированы</option>
          <option ${n.endplatesDeform==='не деформированы'?'selected':''}>не деформированы</option>
        </select></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Лордоз</div>
    <div class="grid">
      <label class="f">Состояние
        <select data-b="neck.lordosis">
          <option ${n.lordosis==='норма'?'selected':''}>норма</option>
          <option ${n.lordosis==='сглажен'?'selected':''}>сглажен</option>
          <option ${n.lordosis==='кифоз'?'selected':''}>кифоз</option>
        </select></label>
      ${n.lordosis==='кифоз' ? `
        <label class="f">Вершина
          <select data-b="neck.lordosisPeak">
            <option ${n.lordosisPeak==='С3'?'selected':''}>С3</option>
            <option ${n.lordosisPeak==='С4'?'selected':''}>С4</option>
            <option ${n.lordosisPeak==='С5'?'selected':''}>С5</option>
            <option ${n.lordosisPeak==='С6'?'selected':''}>С6</option>
            <option ${n.lordosisPeak==='С7'?'selected':''}>С7</option>
          </select></label>
      ` : ''}
    </div>`;

  h += `<div class="sub" style="margin-top:10px">Атлантоосевой сустав</div>
    <label class="chk"><input type="checkbox" data-b="neck.atlanto" ${n.atlanto?'checked':''}>Асимметрия суставных щелей</label>`;
  if(n.atlanto){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Справа, мм
        <input data-b="neck.atlantoRight" value="${escapeAttr(n.atlantoRight||'')}"></label>
      <label class="f">Слева, мм
        <input data-b="neck.atlantoLeft" value="${escapeAttr(n.atlantoLeft||'')}"></label>
    </div>`;
  }

  h += `<div class="sub" style="margin-top:10px">Аномалия Киммерле</div>
    <label class="chk"><input type="checkbox" data-b="neck.kimmerle" ${n.kimmerle?'checked':''}>Определяется аномалия Киммерле</label>`;
  if(n.kimmerle){
    h += `<div class="grid" style="margin-top:6px">
      <label class="f">Сторона
        <select data-b="neck.kimmerleSide">
          <option ${n.kimmerleSide==='справа'?'selected':''}>справа</option>
          <option ${n.kimmerleSide==='слева'?'selected':''}>слева</option>
          <option ${n.kimmerleSide==='с обеих сторон'?'selected':''}>с обеих сторон</option>
        </select></label>
    </div>`;
  }

  box.innerHTML = h;
}

/* ============================================================
   07. РЕНДЕР
   ============================================================ */
function render(){
  const scope = studyScope(state);
  const conclusion = buildConclusion(state);
  const ready = scope.valid && !document.querySelector('[aria-invalid="true"]');
  const hint = scope.valid ? '' : 'Укажите номера постоянных зубов по FDI, например 1.6, 2.6. Допустима запись 16, 26.';
  const areaInput = document.querySelector('[data-b="header.areaTeeth"]');
  areaInput.disabled = state.header.area !== 'области зубов';
  document.getElementById('scopeHint').textContent = hint;
  document.getElementById('copyDesc').disabled = !ready || (reportSections(state).length===1 && !conclusion);
  document.getElementById('copyConclusion').disabled = !ready || !conclusion;
  document.getElementById('docBtn').disabled = exportingDocx || !ready || !conclusion;
  const el = document.getElementById('out');
  if(activeTab==='desc'){
    el.innerHTML = buildDescriptionHtml();
  } else {
    el.innerHTML = conclusion
      ? `<div class="concl-text"><b>Заключение</b>\n${escapeHtml(conclusion)}</div>`
      : '<p>Отметьте находки или подтвердите отсутствие значимых изменений в оценённом объёме.</p>';
  }
}

function renderOdonto(){
  const scope = studyScope(state);
  if(!scope.teeth.includes(selectedTooth)) selectedTooth = null;
  const quadrant = (numbers,label)=>`<div class="quadrant"><div class="quadrant-label">${label}</div>${
    numbers.map(n=>toothMarkup(n,scope)).join('')
  }</div>`;
  document.getElementById('rowUpper').innerHTML = quadrant(UPPER_R,'Справа')+quadrant(UPPER_L,'Слева');
  document.getElementById('rowLower').innerHTML = quadrant(LOWER_R,'Справа')+quadrant(LOWER_L,'Слева');
  renderToothEditor();
}

function updateImplant(el){
  const i=+el.dataset.i, k=el.dataset.k;
  if(!state.implants[i] || !validateMeasurement(el)) return;
  state.implants[i][k] = controlValue(el);
  if(el.tagName === 'SELECT' || el.type === 'checkbox'){
    renderToothEditor();
  }
  render();
}

function toast(msg){
  const t=document.createElement('div');
  t.textContent=msg;
  t.setAttribute('role','status');
  t.className='toast';
  document.body.appendChild(t);
  setTimeout(()=>t.remove(),1600);
}

const RELOAD_KEYS = [
  'jawLower.nchn',
  'jawLower.nchnRight.mode','jawLower.nchnRight.patType','jawLower.nchnRight.cause',
  'jawLower.nchnLeft.mode','jawLower.nchnLeft.patType','jawLower.nchnLeft.cause',
  'biteRatio','engleSub',
  'neck.on','neck.axisDeviation','neck.rotation','neck.joints','neck.edgeFront','neck.edgeBack',
  'neck.discSpace','neck.endplates','neck.lordosis','neck.atlanto','neck.kimmerle'
];

document.getElementById('form').addEventListener('input', e=>{
  const el=e.target;
  if(el.dataset.b){
    if(!validateMeasurement(el)) return;
    const v = controlValue(el);
    setPath(state, el.dataset.b, v);
    if(['header.area','header.areaTeeth'].includes(el.dataset.b)) renderOdonto();
    if(RELOAD_KEYS.includes(el.dataset.b)){
      renderNchnBlock();
      renderBiteRatioBlock();
      renderNeckBlock();
    }
    render();
  }
  if(el.dataset.arr){
    const path=el.dataset.arr;
    let arr=getPath(state,path)||[];
    if(el.checked){ if(!arr.includes(el.value)) arr.push(el.value); }
    else arr=arr.filter(x=>x!==el.value);
    setPath(state,path,arr);
    render();
  }
  if(el.dataset.i!==undefined) updateImplant(el);
});

document.getElementById('form').addEventListener('click', e=>{
  const tb=e.target.closest('[data-tooth]');
  if(tb){ selectedTooth = selectedTooth===tb.dataset.tooth ? null : tb.dataset.tooth; renderOdonto(); return; }
  const cl=e.target.closest('[data-clear]');
  if(cl){
    const n = cl.dataset.clear;
    delete state.teeth[n];
    removeImplantForTooth(n);
    renderOdonto(); render();
    return;
  }
});

document.getElementById('toothEditor').addEventListener('input', e=>{
  const el=e.target;
  if(!selectedTooth || (!el.dataset.t && el.dataset.ct===undefined) || !validateMeasurement(el)) return;
  const n=selectedTooth;
  state.teeth[n]=state.teeth[n]||{};

  if(el.dataset.ct !== undefined && el.dataset.ci !== undefined){
    const i = parseInt(el.dataset.ci);
    const key = el.dataset.ct;
    if(!Array.isArray(state.teeth[n].canalData)) state.teeth[n].canalData = [];
    if(!state.teeth[n].canalData[i]) state.teeth[n].canalData[i] = emptyCanal();
    state.teeth[n].canalData[i][key] = controlValue(el);
    if(el.type==='checkbox' || el.tagName==='SELECT') renderToothEditor();
    render(); return;
  }

  if(!el.dataset.t) return;
  const key = el.dataset.t;

  if(['missing','normal','implant','pathology'].includes(key) && el.type==='checkbox'){
    if(el.checked){
      const keep = MODE_KEEP[key] || [key];
      const newT = {};
      Object.keys(state.teeth[n]).forEach(k => { if(keep.includes(k)) newT[k]=state.teeth[n][k]; });
      newT[key] = true;
      if(key==='normal'){
        if(!newT.crownState) newT.crownState='без выраженных изменений';
      }
      state.teeth[n] = newT;
      if(key==='implant') ensureImplantForTooth(n);
      else removeImplantForTooth(n);
    } else {
      state.teeth[n][key] = false;
      if(key==='normal'){
        delete state.teeth[n].roots;
        delete state.teeth[n].canals;
        delete state.teeth[n].crownState;
      }
      if(key==='implant') removeImplantForTooth(n);
      if(key==='pathology'){
        PATHOLOGY_FIELDS.forEach(f => delete state.teeth[n][f]);
      }
    }
    renderOdonto(); render(); return;
  }

  if(state.teeth[n].pathology){
    if(key==='roots' || key==='canals'){
      state.teeth[n][key] = el.value;
      syncCanalData(n);
      renderOdonto(); render(); return;
    }
    if(key==='depulp'){
      state.teeth[n].depulp = el.checked;
      syncCanalData(n);
      renderOdonto(); render(); return;
    }
    if(key==='caries'){
      state.teeth[n].caries = el.checked;
      if(el.checked && !state.teeth[n].cariesData) state.teeth[n].cariesData = emptyCariesData();
      renderOdonto(); render(); return;
    }
    if(['crownDestr','neckDestr','crown','dystopia','periodontitis','retention','restoration'].includes(key)){
      state.teeth[n][key] = el.checked;
      if(key==='restoration' && el.checked){
        if(!state.teeth[n].restorationSurface){
          state.teeth[n].restorationSurface =
            (state.teeth[n].cariesData && state.teeth[n].cariesData.surface) || 'жевательной';
        }
        if(!state.teeth[n].restorationType){
          state.teeth[n].restorationType = 'пломба';
        }
      }
      renderOdonto(); render(); return;
    }
    if(key.includes('.')){
      const value = controlValue(el);
      setPath(state.teeth[n], key, value);
      if(key === 'cariesData.multiple' && value === true && !state.teeth[n].cariesData.multipleData){
        state.teeth[n].cariesData.multipleData = emptyCariesItem();
      }
      if(el.type==='checkbox' || el.tagName==='SELECT') renderOdonto();
      render(); return;
    }
  }

  state.teeth[n][key] = controlValue(el);
  if(el.type==='checkbox' || el.tagName==='SELECT') renderOdonto();
  render();
});

document.querySelectorAll('.tabs button').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.tabs button').forEach(x=>x.classList.remove('active'));
    b.classList.add('active');
    activeTab=b.dataset.tab;
    render();
  });
});

const measuredField = /(?:MM|Size|Thick|thick\w*|apexAbove|atlantoRight|atlantoLeft|length|diameter|distMedial|distDistal|distWall|height)$/;
function isMeasurement(el){
  const field = el.dataset.t || el.dataset.ct || el.dataset.k || el.dataset.b || '';
  return el.tagName==='INPUT' && el.type==='text' && measuredField.test(field);
}

function controlValue(el){
  if(el.type==='checkbox') return el.checked;
  return isMeasurement(el) ? el.value.trim().replace(/\./g, ',').replace(/\s*[xх×]\s*/gi, ' x ') : el.value;
}

function validateMeasurement(el){
  if(!isMeasurement(el)) return true;
  const value = el.value.trim();
  const valid = !value || /^\d+(?:[.,]\d+)?(?:\s*[xх×]\s*\d+(?:[.,]\d+)?){0,2}$/i.test(value);
  el.setCustomValidity(valid ? '' : 'Введите число в миллиметрах, например 2,5 или 2,5 × 3.');
  if(valid) el.removeAttribute('aria-invalid');
  else {
    el.setAttribute('aria-invalid','true');
    el.reportValidity();
    render();
  }
  return valid;
}

async function copyText(value){
  try{
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    field.value = value;
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    if(!copied){
      toast('Копирование недоступно. Выделите текст в предпросмотре.');
      return;
    }
  }
  toast('Скопировано');
}

document.getElementById('copyDesc').addEventListener('click',()=>copyText(descriptionText()));
document.getElementById('copyConclusion').addEventListener('click',()=>copyText(buildConclusion(state)));

function toothTextRunsForDocx(num){
  const t = state.teeth[num] || {};
  const plain = toothText(num);
  if(!plain) return [{text:'', red:false}];
  if(!t.pathology) return [{text: plain, red:false}];

  const redPhrases = [];
  if(t.depulp) redPhrases.push('Признаки ранее проведённого эндодонтического лечения.');
  if(t.caries){
    const sent = cariesSentence(t.cariesData || {});
    if(sent) redPhrases.push(sent);
  }
  if(!redPhrases.length) return [{text: plain, red:false}];

  const runs = [];
  let cursor = 0;
  while(cursor < plain.length){
    let nearestIdx = -1, nearestPh = '';
    for(const ph of redPhrases){
      const idx = plain.indexOf(ph, cursor);
      if(idx >= 0 && (nearestIdx < 0 || idx < nearestIdx)){
        nearestIdx = idx; nearestPh = ph;
      }
    }
    if(nearestIdx < 0){ runs.push({text: plain.slice(cursor), red:false}); break; }
    if(nearestIdx > cursor) runs.push({text: plain.slice(cursor, nearestIdx), red:false});
    runs.push({text: nearestPh, red:true});
    cursor = nearestIdx + nearestPh.length;
  }
  return runs;
}

let docxLoading;
let exportingDocx = false;
function loadDocx() {
  if (window.docx) return Promise.resolve(window.docx);
  if (!docxLoading) {
    docxLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '../assets/vendor/docx/docx.js';
      script.onload = () => window.docx ? resolve(window.docx) : reject(new Error('Библиотека DOCX недоступна'));
      script.onerror = () => reject(new Error('Не удалось загрузить библиотеку DOCX'));
      document.head.append(script);
    }).catch(error => {
      docxLoading = undefined;
      throw error;
    });
  }
  return docxLoading;
}

async function downloadDocx(){
  const button = document.getElementById('docBtn');
  exportingDocx = true;
  button.disabled = true;
  try {
    const {Document, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, Packer} = await loadDocx();

    const FONT = 'Times New Roman';
    const SIZE = 24;
    const FIRST_INDENT = 567;
    const LINE_SINGLE = 240;
    const JUST = (AlignmentType && AlignmentType.JUSTIFIED) || 'both';
    const DXA = (WidthType && WidthType.DXA) || 'dxa';
    const TABLE_COL_TOOTH = 1134;
    const TABLE_COL_DESC  = 8504;
    const RED = 'C0392B';

    const makeRun = (text, opts={}) => new TextRun({
      text: text == null ? '' : String(text),
      break: opts.lineBreak ? 1 : undefined,
      font: FONT,
      size: SIZE,
      bold: !!opts.bold,
      color: opts.red ? RED : '000000'
    });

    const makePara = (runs, opts={}) => new Paragraph({
      children: runs,
      alignment: JUST,
      indent: { left: 0, right: 0, firstLine: opts.noIndent ? 0 : FIRST_INDENT },
      spacing: { before: 0, after: 0, line: LINE_SINGLE, lineRule: 'auto' }
    });

    const children = [];
    const pushText = (text, opts={}) => {
      if(!text) return;
      const lines = String(text).split('\n');
      for(const line of lines){
        if(line.trim() === '') continue;
        children.push(makePara([makeRun(line, {bold: opts.bold})], opts));
      }
    };

    const makeTeethTable = (list) => {
      const rows = [];
      rows.push(new TableRow({
        tableHeader: true,
        children: [
          new TableCell({ width: { size: TABLE_COL_TOOTH, type: DXA },
            children: [makePara([makeRun('Зуб', {bold:true})], {noIndent:true})] }),
          new TableCell({ width: { size: TABLE_COL_DESC, type: DXA },
            children: [makePara([makeRun('Описание', {bold:true})], {noIndent:true})] })
        ]
      }));
      for(const num of list){
        const runs = toothTextRunsForDocx(num).flatMap(run=>
          run.text.split('\n').map((line,i)=>makeRun(line,{red:run.red,lineBreak:i>0}))
        );
        rows.push(new TableRow({
          children: [
            new TableCell({ width: { size: TABLE_COL_TOOTH, type: DXA },
              children: [makePara([makeRun(num, {bold:true})], {noIndent:true})] }),
            new TableCell({ width: { size: TABLE_COL_DESC, type: DXA },
              children: [makePara(runs, {noIndent:true})] })
          ]
        }));
      }
      return new Table({ rows });
    };

    for(const block of reportSections(state)){
      if(block.numbers) children.push(makeTeethTable(block.numbers));
      else pushText(block.text,{bold:block.heading});
    }
    pushText('Заключение',{bold:true});
    pushText(buildConclusion(state));

    const doc = new Document({
      styles: { default: { document: {
        run: { font: FONT, size: SIZE },
        paragraph: { spacing: { line: LINE_SINGLE, lineRule: 'auto' } }
      }}},
      sections: [{ properties: {}, children: children }]
    });

    const blob = await Packer.toBlob(doc);

    const sanitize = s => String(s||'').replace(/[\\/:*?"<>|]/g, '-').trim();
    const date = sanitize(fmtDate(state.header.date));
    const name = 'КЛКТ зубов и челюстей' + (date ? ' '+date : '') + '.docx';

    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);

    toast('Документ сохранён: ' + name);
  } catch(err){
    console.error(err);
    alert('Ошибка при создании .docx: ' + (err && err.message ? err.message : err));
  } finally {
    exportingDocx = false;
    render();
  }
}

document.getElementById('docBtn').addEventListener('click', () => { downloadDocx(); });

document.getElementById('newBtn').addEventListener('click',()=>{
  if(!confirm('Очистить текущий протокол?')) return;
  state=DEF();
  selectedTooth=null;
  document.querySelectorAll('[aria-invalid="true"]').forEach(el=>{
    el.removeAttribute('aria-invalid');
    el.setCustomValidity('');
  });
  syncForm();
  toast('Новый протокол');
});

document.querySelector('[data-conclusion-note]').addEventListener('input',event=>{
  state.header.conclusionNote = event.target.value;
  render();
});

function syncForm(){
  document.querySelector('[data-conclusion-note]').value=state.header.conclusionNote;
  renderNchnBlock();
  renderBiteRatioBlock();
  renderNeckBlock();
  document.querySelectorAll('[data-b]').forEach(el=>{
    const v=getPath(state,el.dataset.b);
    if(el.type==='checkbox') el.checked=!!v;
    else el.value = v==null?'':v;
  });
  document.querySelectorAll('[data-arr]').forEach(el=>{
    const arr=getPath(state,el.dataset.arr)||[];
    el.checked=arr.includes(el.value);
  });
  renderOdonto(); render();
}

document.getElementById('tmjBody').innerHTML =
  tmjMarkup('Left','слева') + tmjMarkup('Right','справа');
syncForm();
