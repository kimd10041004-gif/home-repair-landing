/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-unused-vars, prefer-const */
// @ts-nocheck
/* 고객 내용 붙여넣기 → 자동 분류(견적서 도구 0번 카드 「고객 내용 붙여넣기」).
   dadaAutofill·dadaAutofillBuild는 견적서 도구가 실제로 실행하는 코드(/api/quote-sg2 결과)를 그대로 옮겼다(손대지 않음).
   규칙 기반이고 바깥으로 보내는 것이 없다. 글은 화면에서만 읽고 저장하지 않는다.
   단가표는 priceBook.ts(catalog.js와 같은 값), 유형별 기본 조건은 docsShared.ts QUOTE_TYPE_DEFAULTS(catalog.js TYPES와 같은 값)에서 가져온다. */
import { CAT_COMMON, CAT_TYPES } from "./priceBook";
import { QUOTE_TYPE_DEFAULTS, SITE_TYPE } from "./docsShared";

function dadaAutofill(CAT, today){
  const {TYPES, EXCL_COMMON, COMMON_GROUPS} = CAT;
  const findIn = (type, key) => { for (const g of TYPES[type].groups.concat(COMMON_GROUPS)) for (const it of g.items) if (it[0] === key) return it; return null; };
  const KNUM = {'한':1,'하나':1,'두':2,'둘':2,'세':3,'셋':3,'네':4,'넷':4,'다섯':5,'여섯':6,'일곱':7,'여덟':8};
  const num = s => { if (s == null) return 0; if (KNUM[s] != null) return KNUM[s]; const n = parseFloat(String(s)); return isFinite(n) ? n : 0; };
  const NUMW = '(\\d+(?:\\.\\d+)?|한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟)';
  const countIn = (s, units) => { const m = new RegExp(NUMW + '\\s*(?:' + units + ')').exec(s); return m ? num(m[1]) : 0; };
  const r1 = n => Math.round(n * 10) / 10;
  const WD = ['일','월','화','수','목','금','토'];
  const LABELS = {
    site: ['위치','주소','현장 주소','현장주소','현장','공사 주소','공사주소','시공 주소','시공주소'],
    type: ['주거형태','주거 형태','건물형태','건물 형태','건물유형','건물 유형','현장 유형','현장유형','매장 형태','업종'],
    area: ['평수','평형','면적','전용면적','공급면적'],
    floor: ['층수','층','해당층','해당 층'],
    elev: ['엘베유무','엘베 유무','엘리베이터','엘리베이터 유무','엘베','승강기'],
    furn: ['가구유무','가구 유무','짐 유무'],
    date: ['희망일','시공희망일','시공 희망일','공사 희망일','희망 날짜','작업 희망일','철거 희망일','날짜','일정'],
    req: ['요청사항','요청 사항','문의내용','문의 내용','요청내용','요청 내용','내용','철거 범위','작업 내용'],
    name: ['고객명','고객 이름','성함','이름','신청자','의뢰인'],
    phone: ['연락처','전화번호','휴대폰','핸드폰','전화'],
    proc: ['공정']
  };
  const ALL_LABELS = [].concat(...Object.values(LABELS)).sort((a,b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const LABEL_RE = new RegExp('^\\s*(' + ALL_LABELS.map(esc).join('|') + ')\\s*(?:[:：]\\s*(.*)|\\s+(.+)|)$');

  /* 셀인해처럼 "라벨 줄 / 값 줄"로 복사된 글과 "라벨: 값" 글을 모두 읽는다 */
  function fields(lines){
    const out = {}; let cur = null;
    for (let i = 0; i < lines.length; i++){
      const ln = lines[i]; const m = LABEL_RE.exec(ln);
      if (m){
        const key = Object.keys(LABELS).find(k => LABELS[k].includes(m[1]));
        let val = (m[2] != null ? m[2] : m[3] != null ? m[3] : '').trim();
        if (key === 'req'){ cur = key; out.req = out.req || []; if (val) out.req.push(val); continue; }
        if (!val){ /* 값이 다음 줄에 있음 */ const nx = lines[i+1]; if (nx != null && !LABEL_RE.test(nx)){ val = nx.trim(); i++; } }
        if (!(key in out)) out[key] = val; cur = null; continue;
      }
      if (cur === 'req') out.req.push(ln);
    }
    return out;
  }

  function parseDate(s){
    if (!s) return null;
    let m = /(20\d\d)\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/.exec(s);
    let y, mo, d;
    if (m){ y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(s)) || (m = /(?:^|\s)(\d{1,2})\s*\/\s*(\d{1,2})(?:\s|$|\()/.exec(s))){
      mo = +m[1]; d = +m[2]; y = today.getFullYear();
      if (new Date(y, mo-1, d) < new Date(today.getFullYear(), today.getMonth(), today.getDate())) y++;
    } else return null;
    const dt = new Date(y, mo-1, d);
    if (dt.getMonth() !== mo-1) return null;
    return dt;
  }

  function detectType(s){
    if (/오피스텔/.test(s)) return {type:'officetel'};
    if (/원룸|투룸|고시원|다가구/.test(s)) return {type:'oneroom'};
    const biz = /(음식점|식당|(?:삼겹살|갈비|고기|횟|치킨|피자|족발|보쌈|국밥|분식|중국|짜장|라멘|국수|칼국수|냉면|순대|곱창|막창|닭갈비|백반|김밥|떡볶이|술)\s*집|치킨|피자|분식|횟집|고깃집|국밥|족발|중식당|한식당|일식당|레스토랑|베이커리|빵집|카페|주점|술집|호프|사무실|학원|병원|의원|미용실|헤어|네일|헬스|필라테스|pc방|PC방|매장|상가|점포|가게|편의점)/.exec(s);
    if (biz){
      const k = biz[1];
      const kind = /술\s*집/.test(k) ? '주점' : /음식점|식당|집$|치킨|피자|분식|국밥|족발|레스토랑/.test(k) ? '음식점' : /베이커리|빵집/.test(k) ? '카페' : /카페/.test(k) ? '카페' : /주점|술집|호프/.test(k) ? '주점' : /사무실/.test(k) ? '사무실' : /학원/.test(k) ? '학원'
        : /병원|의원/.test(k) ? '병원·의원' : /미용|헤어|네일/.test(k) ? '미용실' : /헬스|필라테스/.test(k) ? '헬스·필라테스' : /pc방/i.test(k) ? 'PC방' : /편의점|매장/.test(k) ? '매장(판매점)' : '';
      return {type:'store', bizKind:kind};
    }
    if (/아파트|빌라|주택|단독|연립|다세대|타운하우스|\bapt\b/i.test(s)) return {type:'apt'};
    if (/간판|덕트|칸막이|파티션|텍스/.test(s)) return {type:'store', bizKind:''};
    return null;
  }

  const ZONE = {molding:'공용', baseboard:'공용', door:'공용', doorLeaf:'공용', midDoor:'현관', light:'공용', lightBox:'공용', ceilAll:'공용', wellCeil:'공용',
    paper:'공용', vinyl:'공용', maru:'공용', sink:'주방', upper:'주방', kTile:'주방', fridgeCab:'주방', island:'주방', subKitchen:'주방',
    entTile:'현관', shoe:'현관', tvCab:'거실', artWood:'거실', artTile:'거실', artMarble:'거실', closet:'방', bath:'욕실', bathBasic:'욕실', ubrAll:'욕실', tub:'욕실', bathWall:'욕실',
    mortar:'욕실', wp1:'욕실', wp2:'욕실', hotCold:'설비', faucetUpDown:'설비', ptrap:'설비', jendaiS:'설비', wallLight:'공용', wallBrick:'공용', bigWin:'창호', expLiving:'확장', balTile:'발코니'};

  return function parse(text, opt){
    opt = opt || {};
    const KD = {'일':1,'이':2,'삼':3,'사':4,'오':5,'육':6,'칠':7,'팔':8,'구':9};
    const kn = w => { let t = 0, cur = 0; for (const ch of w){ if (KD[ch]) cur = KD[ch]; else if (ch === '십'){ t += (cur || 1) * 10; cur = 0; } else if (ch === '백'){ t += (cur || 1) * 100; cur = 0; } } return t + cur; };
    const raw = String(text || '').replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ')
      .replace(/(^|[^가-힣])([일이삼사오육칠팔구]?백?[일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구]?백[일이삼사오육칠팔구]?)\s*(평|층)/g, (m0, p, w, u) => p + kn(w) + u);
    const lines = raw.split('\n').map(s => s.trim()).filter(Boolean);
    const F = fields(lines);
    const all = lines.join('\n');
    const checks = [];   // 사장님이 확인할 것 (필드)
    const questions = []; // 고객이 물어본 것
    const unmatched = []; // 못 알아본 요청 줄
    const R = {checks, questions, unmatched};

    /* 현장 유형 */
    let ty = detectType(F.type || '') || detectType(all);
    if (ty && ty.type === 'store' && !ty.bizKind){ const t2 = detectType(all.replace(/상가|매장|점포|가게/g, '')); if (t2 && t2.type === 'store' && t2.bizKind) ty.bizKind = t2.bizKind; }
    if (!ty){ ty = {type:'apt'}; checks.push('현장 유형이 글에 없어 아파트로 넣었어요.'); }
    R.type = ty.type; R.bizKind = ty.bizKind || '';
    if (ty.type === 'apt' && !/아파트/.test(F.type || all)){ const lb = /빌라|연립|다세대/.test(F.type || all) ? '빌라' : /주택|단독/.test(F.type || all) ? '주택' : ''; if (lb) R.label = lb; }

    /* 평수 (공급) · 실면적 */
    let area = 0, m;
    const areaSrc = F.area || '';
    if ((m = /(\d+(?:\.\d+)?)\s*(?:평|py)/i.exec(areaSrc)) || (m = /^(\d+(?:\.\d+)?)$/.exec(areaSrc))) area = +m[1];
    else if ((m = /(\d+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터|헤베)/.exec(areaSrc || all))) area = r1(+m[1] / 3.3058);
    else {
      const cands = [...all.matchAll(/(?:^|[^실\d.])(\d+(?:\.\d+)?)\s*(?:평(?!\s*당)|py\b)/gi)].map(x => +x[1]).filter(n => n >= 5 && n <= 300);
      if (cands.length) area = Math.max(...cands);
    }
    if (!area) checks.push('평수가 글에 없어요. 1번 면적 칸을 채워 주세요.');
    R.area = area;
    let real = 0;
    if ((m = /실\s*(?:평수|면적|평)\s*[:：]?\s*(\d+(?:\.\d+)?)/.exec(all))) real = +m[1];
    R.realGiven = !!real;
    R.real = real || (area ? Math.round(area * 0.7 + 1e-9) : 0);

    /* 층 · 엘리베이터 */
    let floor = 0;
    if ((m = /(\d+)\s*층/.exec(F.floor || '')) || (m = /^(\d+)$/.exec(F.floor || '')) || (m = /(?:^|[^\d])(\d{1,2})\s*층/.exec(all))) floor = +m[1];
    if (/지하/.test(F.floor || '')) floor = -1;
    R.floor = floor;
    let elev = null;
    const ev = (F.elev || '').replace(/\s/g, '');
    if (ev){ elev = /없|무|x|X|×|아니/.test(ev) ? false : /있|유|o|O|ㅇ/.test(ev) ? true : null; }
    if (elev == null){
      const EV = '(?:엘[리레]?베(?:이터|이트)?|승강기)\\s*(?:가|는|도)?\\s*';
      if (new RegExp(EV + '(?:없|x(?![a-z])|X|×|무(?!료)|안\\s*됨|안\\s*돼)').test(all)) elev = false;
      else if (new RegExp(EV + '(?:있|잇|o(?![a-z])|O|유|사용\\s*가능|됨|돼)').test(all)) elev = true;
      else if (/계단\s*(으로|만|반출|빌라|건물|이에요|이고|밖에)|\d\s*층\s*계단|계단\s*\d\s*층/.test(all)) elev = false;
      if (elev === true && /계단/.test(all)) checks.push('엘리베이터가 있다고 했지만 계단 이야기도 있어요. 반출 방법을 확인해 주세요.');
    }
    R.elev = elev;
    if (elev == null && R.type !== 'store') checks.push('엘리베이터 여부가 글에 없어요. 1번 승강기 칸을 확인해 주세요.');
    if (elev === false && !floor) checks.push('엘리베이터가 없는데 층수가 글에 없어요. 층수에 따라 사다리차가 필요할 수 있어요.');

    /* 주소 · 고객 · 연락처 · 희망일 */
    R.site = F.site || '';
    if (!R.site){
      const sl = lines.find(l => l.length < 90 && (/[가-힣]{2,}(시|구|군)\s.*[가-힣\d](동|로|길|읍|면|리)(\s|\d|$)/.test(l) || /[가-힣A-Za-z0-9]{2,}(아파트|빌라|오피스텔|마을|단지|맨션|빌딩|타운|하우스|캐슬|자이|푸르지오|래미안|힐스테이트|아이파크|더샵|센트레빌)/.test(l) || /(?<!저희|우리|저희집|우리집|오래된|구축|신축)(?:^|\s)[가-힣]{2,}\s(아파트|마을|단지)/.test(l)));
      if (sl){
        let v = sl.replace(/^[-·•*\s]+/, '').replace(/^.*?(안녕하세요|안녕하십니까|수고하십니다)[~!.,\s]*/, '').replace(/^(여기는|저희\s*집은?|집은|현장은|주소는)\s*/, '');
        v = v.split(/\s(?=\d+(?:\.\d+)?\s*평)|\s*(?:음식점|식당|카페|사무실|학원|원상|전체|철거|문의|견적|이에요|예요|입니다|이고|인데)/)[0].trim().replace(/[,.~]+$/, '');
        if (v.length >= 4){ R.site = v; checks.push('현장 주소는 글에서 찾아 넣었어요. 동·호수까지 맞는지 확인해 주세요.'); }
      }
    }
    R.customer = (F.name || '').replace(/\s*(고객)?님$/, '').slice(0, 20);
    const ph = /(01[016789])[-\s.]?(\d{3,4})[-\s.]?(\d{4})/.exec(F.phone || all);
    R.phone = ph ? ph[1] + '-' + ph[2] + '-' + ph[3] : '';
    if (!R.customer && ph){
      const NOTNAME = /연락처|전화|번호|문의|휴대폰|핸드폰|입니다|이에요|감사|부탁|철거|견적|아파트|빌라/;
      const nm = new RegExp('([가-힣]{2,4})\\s*(?:님|고객님)?\\s*[:,/]?\\s*' + ph[1]).exec(all) || new RegExp(ph[3] + '\\s*[,/]?\\s*([가-힣]{2,4})(?:\\s|$)').exec(all);
      if (nm && !NOTNAME.test(nm[1])){ R.customer = nm[1]; checks.push('고객 이름은 전화번호 옆 글자로 넣었어요. 맞는지 확인해 주세요.'); }
    }
    const dt = parseDate(F.date || '') || parseDate(all);
    R.date = dt ? dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0') + '-' + String(dt.getDate()).padStart(2,'0') : '';
    R.schedule = dt ? dt.getFullYear() + '. ' + (dt.getMonth()+1) + '. ' + dt.getDate() + '. (' + WD[dt.getDay()] + ') 희망' : '';
    R.furniture = F.furn ? !/없|무|x|X/.test(F.furn) : null;

    /* 요청 사항 → 항목 */
    const reqLines = (F.req && F.req.length ? F.req : lines.filter(l => !LABEL_RE.test(l) || l.length > 20)).map(s => s.trim()).filter(Boolean);
    const found = {}; // key → {qty, spec, check, src}
    const SUM = ['door','light','doorLeaf','sign','radiator','lightBox'];
    let curQ = false;
    const add = (key, qty, spec, check, src, ex) => {
      if (qty === 0){ qty = ''; check = '평수가 글에 없어 수량을 비워 두었어요'; }
      if (curQ && !check) check = '고객이 해 주는지 물어본 항목이에요';
      const prev = found[key];
      if (prev){
        if (SUM.includes(key) && ex && prev.ex && prev.src !== src){ prev.qty = +prev.qty + +qty; prev.spec = key === 'door' ? '문틀·문짝·문선·인방 ' + prev.qty + '세트' : key === 'light' ? '전등 ' + prev.qty + '개' : prev.spec; prev.src = src; return; }
        if (qty && (!prev.qty || (prev.check && !check))){ prev.qty = qty; prev.spec = spec || prev.spec; prev.check = check; prev.src = src; } return; }
      found[key] = {qty, spec, check, src, ex};
    };
    let full = false, rooms = 0, baths = 0;
    const demoCtx = /철거|뜯|털|들어내|걷어|제거|떼/.test(all);
    if ((m = /(?:방|침실)\s*(\d|한|두|세|네|다섯)\s*(?:개|칸)?/.exec(all))) rooms = num(m[1]);
    else if (/쓰리룸|3룸|방3/.test(all)) rooms = 3; else if (/투룸|2룸/.test(all)) rooms = 2;
    if ((m = new RegExp('(?:욕실|화장실)\\s*\\(?\\s*' + NUMW + '\\s*(?:개소|개|곳|칸)?').exec(all))) baths = num(m[1]);
    if (!baths && (m = new RegExp(NUMW + '\\s*(?:개소|개|곳|칸)\\s*(?:의\\s*)?(?:욕실|화장실)').exec(all))) baths = num(m[1]);
    const lenM = s => { let k; if ((k = /(\d+(?:\.\d+)?)\s*(?:m|미터|M)(?![a-zA-Z²2])/.exec(s))) return +k[1]; if ((k = /(\d{2,4})\s*(?:cm|센치|센티)/.exec(s))) return r1(+k[1] / 100); if ((k = /(\d+(?:\.\d+)?)\s*자(?!리)/.exec(s))) return r1(+k[1] * 0.3); return 0; };
    const jaOf = s => { let k; if ((k = /(\d+(?:\.\d+)?)\s*자(?!리)/.exec(s))) return +k[1]; const mm = lenM(s); return mm ? Math.round(mm / 0.3) : 0; };
    const realSpec = () => (R.realGiven ? '실면적 ' : '실면적 약 ') + R.real + '평 기준';
    const realCheck = R.realGiven ? '' : '실면적을 공급 평형의 70%로 잡았어요';

    const RULES = [
      ['waste', /폐기물|쓰레기|폐자재/, (s, nb) => { R.wasteAsked = true; }],
      ['guard', /보양/, (s, nb) => {}],
      ['expandDone', /확장\s*(이\s*)?(되어|돼|된|됨|완료)/, (s, nb) => {}],
      ['sill', /문턱\s*(제거|철거|없|낮)|문턱/, (s, nb) => { if (/미장/.test(s)) add('sillPlaster', countIn(nb, '개|곳') || 1, '', '', s); else add('sill', countIn(nb, '개|곳') || 1, '', countIn(nb, '개|곳') ? '' : '개수를 확인해 주세요', s); }],
      ['mortar', /몰탈|모르타르|미장|수평/, (s, nb) => add('mortar', 1, '', '단가표에 없는 항목이에요. 지난 견적처럼 14만 원으로 넣었어요', s)],
      ['wp', /(1\s*차|2\s*차|액체|고뫄스)?\s*방수/, (s, nb) => { if (/2\s*차|고뫄스/.test(s)) add('wp2', 1, '', '', s); if (/1\s*차|액체/.test(s) || !/2\s*차|고뫄스/.test(s)) add('wp1', 1, '', /1\s*차|액체/.test(s) ? '' : '1차 액체방수로 넣었어요. 방수 종류를 확인해 주세요', s); }],
      ['pipe1', /벽\s*배관(\s*공사)?|냉\s*[·.,]?\s*온수(\s*배관)?|급수관/, (s, nb) => add('hotCold', 1, '', '', s)],
      ['pipe2', /(욕조\s*자리\S*\s*(있는\s*)?)?낮은\s*배관|배관.{0,6}올|입수|수전.{0,4}(올|내|높|낮)/, (s, nb) => add('faucetUpDown', 1, '', '', s)],
      ['ptrap', /p\s*트랩|피\s*트랩/i, (s, nb) => add('ptrap', 1, '', '', s)],
      ['jendai', /젠다이/, (s, nb) => add('jendaiS', 1, '', '숏 젠다이로 넣었어요. 크기를 확인해 주세요', s)],
      ['ubr', /((욕실|화장실)\s*)?(ubr|유비알)(\s*(욕실|화장실))?/i, (s, nb) => add('ubrAll', Math.max(1, countIn(nb, '개소|개|곳|칸')), '', '', s)],
      ['bathWall', /(욕실|화장실).{0,6}벽\s*타일|벽\s*타일.{0,4}\d\s*면/, (s, nb) => { const n = countIn(nb, '면|개'); add('bathWall', n || 1, '', n ? '' : '면 수를 확인해 주세요', s); }],
      ['tub', /욕조/, (s, nb) => { add('tub', 1, '', '', s); if (/욕조\s*만/.test(s)) R.tubOnly = true; }],
      ['radiator', /라디에이터|방열기/, (s, nb) => add('radiator', countIn(nb, '개|대') || 1, '', countIn(nb, '개|대') ? '' : '개수를 확인해 주세요', s)],
      ['molding', /(천장|천정)?\s*몰딩/, (s, nb) => add('molding', R.real, realSpec(), realCheck, s)],
      ['baseboard', /걸[레래]\s*받이/, (s, nb) => add('baseboard', R.real, realSpec(), realCheck, s)],
      ['lightBox', /(천장|천정)?\s*등\s*박스/, (s, nb) => { const n = countIn(nb, '개|set|세트'); add('lightBox', n || 1, '', n ? '' : '수량을 확인해 주세요', s); }],
      ['light', /(전체\s*)?(전등|조명|등기구|형광등|매입등|다운라이트)|(거실|안방|작은방|방|주방|현관|복도)\s*등(?!\s*박스)(?=\s*\d|\s*(철거|떼|$))/, (s, nb) => { const n = countIn(nb, '개|ea|EA'); add('light', n || 8, n ? '전등 ' + n + '개' : '전체 전등 (약 8개 기준)', '단가표의 옵션 기기류(개당 9천 원)로 넣었어요' + (n ? '' : '. 개수도 확인해 주세요'), s, !!n); }],
      ['midDoor', /중문/, (s, nb) => add('midDoor', 1, '', '', s)],
      ['doorLeaf', /문짝\s*만/, (s, nb) => { const c = countIn(nb, '개|짝|ea|EA') || rooms; add('doorLeaf', c || 1, '', countIn(nb, '개|짝|ea|EA') ? '' : '수량을 확인해 주세요', s); }],
      ['door', /(방문|문틀|문짝|문선|도어|(욕실|화장실|안방|작은방|드레스룸)\s*문|(^|[\s:,/(])문(?![의자제구서턱]))([\/·,\s]*(문틀|문짝|문선|도어))*/, (s, nb) => { if (/현관문/.test(nb) && !/방문/.test(s)) return false; const dn = /(?:문|도어)\s*\(?\s*(\d+)(?!\s*[평층.])/.exec(nb); const n = countIn(nb, '세트|set|SET|개|짝|조') || (dn ? +dn[1] : 0); const d = rooms ? (/방문/.test(s) ? rooms : rooms + (baths || 1)) : 4; add('door', n || d, '문틀·문짝·문선·인방 ' + (n || d) + '세트' + (rooms && !n ? ' (방 ' + rooms + ' + 욕실 ' + (baths || 1) + ')' : ''), n ? '' : '문 개수가 글에 없어 ' + d + '세트로 넣었어요', s, !!n); }],
      ['island', /아일랜드(\s*(싱크대?|식탁))?/, (s, nb) => add('island', 1, '', '', s)],
      ['subKitchen', /보조\s*주방/, (s, nb) => add('subKitchen', 1, '', '', s)],
      ['fridgeDisp', /냉장고.{0,6}(폐기|버려|버리|처리|수거)/, (s, nb) => add('fridgeDisp', countIn(nb, '대|개') || 1, '', '', s)],
      ['fridgeCab', /냉장고\s*장/, (s, nb) => add('fridgeCab', 1, '', '', s)],
      ['quartz', /칸스톤|인조\s*대리석|엔지니어드\s*스톤|상판/, (s, nb) => { const L = lenM(nb) || R.sinkLen || 3; add('quartz', L, '', lenM(nb) ? '' : '싱크대 길이만큼 잡았어요', s); }],
      ['sink', /싱크대?|씽크대?|주방\s*가구|하부장|주방(?!\s*(벽|타일|덕트|후드|가구))(?=.*(철거|들어내|싹|털|뜯|전부))|^\s*(철거\s*범위\s*)?주방\s*$/, (s, nb, orig) => { if (!/싱크|씽크|주방\s*가구|하부장/.test(s) && !/^\s*주방\s*$/.test(orig) && !/주방.*(철거|들어내|싹|털|뜯|전부)/.test(orig)) return false; const shape = /ㄷ자|ㄷ\s|디귿/.test(s) ? 'ㄷ자' : /ㄱ자|ㄱ\s|기역/.test(s) ? 'ㄱ자' : /ㅡ자|일자|1자/.test(s) ? 'ㅡ자' : ''; let L = lenM(nb), c = ''; if (!L){ const all1 = s.match(/\d+(?:\.\d+)?\s*(?:m|미터|M)(?![a-zA-Z²2])/g); if (all1 && all1.length === 1) L = lenM(all1[0]); } if (!L){ L = shape === 'ㄷ자' ? 5 : shape === 'ㄱ자' ? 4 : 3; c = '길이가 글에 없어 ' + (shape || 'ㅡ자') + ' 약 ' + L + 'm로 넣었어요'; } add('sink', L, (shape || (L >= 5 ? 'ㄷ자' : L >= 4 ? 'ㄱ자' : 'ㅡ자')) + ' 약 ' + L + 'm', c, s); if (!R.sinkLen) R.sinkLen = L; }],
      ['upper', /상부장/, (s, nb) => { const n = countIn(nb, '개|짝') || 1; const J = jaOf(nb) || n * 3; add('upper', J, '상부장 ' + n + '개 (약 ' + J + '자)', jaOf(nb) ? '' : '상부장 한 개를 3자(90cm)로 잡았어요', s); }],
      ['kTile', /주방.{0,8}타일|미드웨이(\s*타일)?|주방\s*벽/, (s, nb) => { const L = lenM(nb) || R.sinkLen || 3; add('kTile', L, /석고/.test(s) ? '미드웨이 타일 석고면 따기, 약 ' + L + 'm' : '미드웨이 타일, 약 ' + L + 'm', lenM(nb) ? '' : '싱크대 길이만큼 잡았어요', s); }],
      ['entBase', /현관\s*원\s*바닥|원바닥/, (s, nb) => add('entBase', 1, '', '', s)],
      ['entTile', /현관.{0,6}(타일|바닥)|(타일|바닥).{0,4}현관/, (s, nb) => { let k = /^[^\d]{0,8}?(\d+(?:\.\d+)?)\s*평/.exec(nb); if (k && +k[1] > 3) k = null; const v = k ? +k[1] : 0.5; add('entTile', v, '현관 바닥 약 ' + v + '평', k ? '' : '현관 넓이를 0.5평으로 잡았어요', s); }],
      ['shoe', /신발장|현관장/, (s, nb) => { const J = jaOf(nb) || 4; add('shoe', J, '약 ' + Math.round(J * 30) + 'cm (' + J + '자)', jaOf(nb) ? '' : '신발장 길이를 4자로 잡았어요', s); }],
      ['tvCab', /거실장|tv\s*장|티비\s*장/i, (s, nb) => { const J = jaOf(nb) || 6; add('tvCab', J, '약 ' + Math.round(J * 30) + 'cm (' + J + '자)', jaOf(nb) ? '' : '거실장 길이를 6자로 잡았어요', s); }],
      ['closet', /붙박이(장)?|장롱|옷장|드레스룸/, (s, nb) => { const J = jaOf(nb) || 8; add('closet', J, '약 ' + J + '자', jaOf(nb) ? '' : '길이를 8자로 잡았어요', s); }],
      ['art', /아트\s*월/, (s, nb) => { const k = /대리석/.test(s) ? 'artMarble' : /타일/.test(s) ? 'artTile' : 'artWood'; const L = lenM(nb) || 3; add(k, L, '', lenM(nb) ? '' : '길이를 3m로 잡았어요', s); }],
      ['paper', /도배|벽지/, (s, nb) => add('paper', R.area, '', '공급 평형 기준이에요', s)],
      ['vinyl', /장판/, (s, nb) => add('vinyl', R.real, '장판만, ' + realSpec(), '단가표에 장판만 단가가 없어 지난 견적처럼 평당 1만 5천 원으로 넣었어요' + (realCheck ? '. ' + realCheck : ''), s)],
      ['balTile', /(발코니|베란다).{0,6}타일/, (s, nb) => { const k = /(\d+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터|헤베)/.exec(s); add('balTile', k ? +k[1] : 5, '', k ? '' : '발코니 타일 면적을 5㎡로 잡았어요', s); }],
      ['maru', /마루|바닥재|원목|데코\s*타일|폴리싱/, (s, nb) => { if (R.type === 'store') add('deco', R.area, '', '', s); else add('maru', R.real, realSpec(), realCheck, s); }],
      ['ceiling', /(우물\s*)?(천장|천정)(\s*텍스)?/, (s, nb, orig) => { if (/(욕실|화장실)\s*(천장|천정)/.test(orig || '')) return false; if (/우물/.test(s)) add('wellCeil', 1, '', '', s); else if (R.type === 'store') add('tex', R.area, '', '', s); else add('ceilAll', R.real, realSpec(), realCheck, s); }],
      ['wall', /가벽|칸막이|파티션|조적|벽돌|벽\s*철거/, (s, nb) => { if (R.type === 'store' && /칸막이|파티션/.test(s)) add('partition', R.area, '', '칸막이 면적을 확인해 주세요', s); else { const L = lenM(nb) || 3; add(/조적|벽돌/.test(s) ? 'wallBrick' : 'wallLight', L, '', lenM(nb) ? '' : '길이를 확인해 주세요', s); } }],
      ['window', /샷시|샤시|섀시|분합|창호|창틀/, (s, nb) => add('bigWin', countIn(nb, '개|틀|짝|조') || 1, '', '창 종류와 개수를 확인해 주세요', s)],
      ['expand', /확장/, (s, nb) => add('expLiving', 1, '', '확장 범위를 확인해 주세요', s)],
      ['sign', /간판/, (s, nb) => add('sign', countIn(nb, '개') || 1, '', '', s)],
      ['duct', /덕트|후드/, (s, nb) => add('duct', 1, '', '', s)],
      ['bath', /욕실|화장실/, (s, nb, orig, sent) => {
        if (/(욕실|화장실)\s*(\d\s*개\s*)?(문|도어|천장|천정|벽|방수|배관|수전|젠다이|욕조|타일\s*만)/.test(orig) && !/전체|올\s*철거|올철거/.test(orig)) return false;
        const verb = /철거|뜯|털|제거|올철|전체|리모델링|들어내/;
        if (!(verb.test(s) || verb.test(sent) || /(욕실|화장실)\s*만/.test(orig) || /(욕실|화장실)\s*\(?\s*(\d|하나|한\s*개|두\s*개|둘)/.test(orig) || (demoCtx && orig.replace(/\s/g, '').length <= 12))) return false;
        const pm = /(?:욕실|화장실)\s*\(?\s*(\d+)\s*\)?/.exec(orig);
        let n = countIn(nb, '개소|개|곳|칸') || (pm ? +pm[1] : 0) || baths || 1; if (/개\s*중/.test(orig)) n = 1;
        if (/바닥\s*(타일\s*)?만/.test(orig) && !/전체|올/.test(orig)){ add('bathFloor', n, '', '욕실 바닥만 철거로 넣었어요', s); R.tubOnly = true; return; }
        if (/기본/.test(s)) add('bathBasic', n, '', '', s); else add('bath', n, '', countIn(nb, '개소|개|곳|칸') || pm || baths ? '' : '욕실 수가 글에 없어 1개로 넣었어요', s); }]
    ];
    const HEADER = /^(철거|공용|바닥|타일|가구|욕실|화장실|주방|설비|기타|요청|요청사항|현관|거실|방)\s*[:：]?$/;
    const FULL = /(내부|인테리어|집)?\s*(전체|올|전부|싹|모두|통)\s*철거|올철거|전체철거|내부\s*철거|원상\s*복구|다\s*뜯|다\s*털|철거\s*전체/g;
    const SUB = /욕실|화장실|주방|싱크|씽크|천장|천정|바닥|장판|마루|타일|문틀|문짝|방문|도어|몰딩|걸[레래]|가구|조명|전등|칸막이|덕트|간판|벽/;
    const sents = [];
    reqLines.forEach(line => { const ln = line.replace(/^(?:[-·•*▶▷]|\d+[.)])\s*/, '').trim(); if (/^\(.*\)$/.test(ln)) sents.push(ln); else ln.split(/(?<=[.!?。])\s+/).forEach(x => sents.push(x.trim())); });
    sents.forEach(ln => {
      if (!ln || HEADER.test(ln)) return;
      const isQ = /\?|가능|되나요|될까요|인가요|나요\s*$|까요\s*$|얼마|궁금|해주시나요|하시나요|해주실/.test(ln);
      if (isQ) questions.push(ln.replace(/^\(|\)$/g, ''));
      if (/^\(.*\)$/.test(ln) || (isQ && /직접|하면|라면|경우|대신/.test(ln))) return;
      curQ = isQ;
      let ctx = '', body = ln;
      const cm = /^([^:：]{1,8})[:：]\s*(.*)$/.exec(ln); if (cm){ ctx = cm[1].trim(); body = cm[2]; }
      /* 집 전체 철거인지: 앞에 욕실·주방 같은 말이 붙지 않은 '전체 철거·올철거·원상복구' */
      const whole = ctx + ' ' + body;
      for (const fm of whole.matchAll(FULL)){ if (/^\s*\)?\s*(아님|아니|아닙|x\b|X\b|말고|제외|빼고)/.test(whole.slice(fm.index + fm[0].length))) continue; const before = whole.slice(Math.max(0, fm.index - 10), fm.index); if (/원상\s*복구/.test(fm[0]) || (!SUB.test(before) && !SUB.test(ctx))) full = true; }
      const segs = body.split(/\s*(?:,|，|\+|및|그리고|(?<=[가-힣])랑\s|이랑\s|하고\s|&|\/(?=\s)|ㆍ)\s*/).filter(x => x && x.trim());
      if (!segs.length) return;
      const miss = [];
      segs.forEach(seg => {
        let s = (ctx + ' ' + seg).trim(), hit = false;
        for (const [id, re, fn] of RULES){
          const m = re.exec(s); if (!m || !m[0].trim()) continue;
          const end = m.index + m[0].length, near = s.slice(m.index, end + 16);
          if (fn(s, near, seg, ln) === false) continue;
          hit = true;
          const q = /^\s*(철거\s*)?\d+(?:\.\d+)?\s*(?:m|미터|cm|센치|자|개소|개|세트|set|짝|틀|곳|칸|면|대|ea)?/i.exec(s.slice(end));
          const cut = end + (q ? q[0].length : 0);
          s = s.slice(0, m.index) + ' '.repeat(cut - m.index) + s.slice(cut);
        }
        const rest = seg.replace(FULL, '');
        if (!hit && !/^(철거|공사|작업|처리|제거)$/.test(seg.trim()) && /철거|제거|뜯|털|떼|들어내|걷어|공사|처리|타일|장|벽|바닥|천장|창|배관|전기|가스|설비/.test(rest) && !(FULL.test(seg) && (FULL.lastIndex = 0, true))) miss.push(seg.trim());
        FULL.lastIndex = 0;
      });
      if (miss.length) unmatched.push((ctx ? ctx + ': ' : '') + miss.join(', '));
    });
    if (found.paper) delete found.vinyl;
    if (found.doorLeaf && found.door && !/문틀|문선|세트|set|방문/.test(found.door.src || '')) delete found.door;
    if ((found.bath || found.ubrAll) && !R.tubOnly) delete found.tub;
    R.full = full;
    R.rooms = rooms; R.baths = baths;
    R.found = found;
    return R;
  };
}

/* 분류 결과 → 견적 내용 (단가는 언제나 지금 단가표에서 가져온다) */
function dadaAutofillBuild(CAT, R, opt){
  opt = opt || {};
  const {TYPES, COMMON_GROUPS} = CAT;
  const T = TYPES[R.type] || TYPES.apt;
  const findIn = key => { for (const g of T.groups.concat(COMMON_GROUPS)) for (const it of g.items) if (it[0] === key) return it; return null; };
  const ZONE = {molding:'공용', baseboard:'공용', door:'공용', doorLeaf:'공용', light:'공용', lightBox:'공용', ceilAll:'공용', wellCeil:'공용', paper:'공용', vinyl:'공용', maru:'공용',
    wallLight:'공용', wallBrick:'공용', sink:'주방', upper:'주방', kTile:'주방', fridgeCab:'주방', island:'주방', subKitchen:'주방', entTile:'현관', shoe:'현관', midDoor:'현관',
    tvCab:'거실', artWood:'거실', artTile:'거실', artMarble:'거실', closet:'방', bath:'욕실', bathBasic:'욕실', bathFloor:'욕실', radiator:'욕실', ubrAll:'욕실', tub:'욕실', bathWall:'욕실', mortar:'욕실', wp1:'욕실', wp2:'욕실',
    hotCold:'설비', faucetUpDown:'설비', ptrap:'설비', jendaiS:'설비', bigWin:'창호', expLiving:'확장', balTile:'발코니', sillPlaster:'공용'};
  const CUSTOM = {
    light:{key:'appliance', name:'조명 기구 철거'},
    upper:{key:'singleCab', name:'상부장 철거'},
    vinyl:{name:'장판 철거', unit:'평', price:15000},
    mortar:{name:'욕실 바닥 몰탈', spec:'올철거 후 바닥 몰탈 미장 (약 1평)', unit:'식', price:140000},
    hotCold:{key:'hotCold', name:'냉·온수 벽배관', spec:'욕실 벽배관 공사 (직영 설비 업체)'},
    faucetUpDown:{key:'faucetUpDown', name:'입수 배관 올림·내림', spec:'낮은 입수 배관 올림 (직영 설비 업체)'}
  };
  const ORDER = ['공용','현관','거실','방','주방','창호','확장','발코니','욕실','설비'];
  const items = [], checks = R.checks.slice(), dropped = [];
  const zoned = opt.zone !== false;
  const mk = (k, f) => {
    const c = CUSTOM[k] || {}, key = c.key || (c.price != null ? null : k), cat = key ? findIn(key) : null;
    if (key && !cat){ checks.push('단가표에서 ‘' + k + '’ 항목을 찾지 못해 뺐어요.'); return null; }
    const zone = ZONE[k];
    const name = (zoned && zone ? '[' + zone + '] ' : '') + (c.name || cat[1]);
    const spec = f.spec || c.spec || (cat ? cat[2] : '');
    if (k === 'bath') f.spec = (f.qty || 1) + '개소, 욕조 포함, 욕실 폐기물 포함';
    return {key: key || undefined, name, spec: k === 'bath' ? f.spec : spec, unit: c.unit || cat[3], price: String(c.price != null ? c.price : (cat[4] == null ? '' : cat[4])),
      qty: f.qty === '' || f.qty == null ? '' : String(f.qty), check: f.check || '', zone: zone || ''};
  };
  const F = Object.assign({}, R.found);
  const fullKey = R.full ? (R.type === 'apt' ? 'aptFull' : R.type === 'oneroom' ? 'orFull' : R.type === 'officetel' ? 'otFull'
    : (/음식점|주점/.test(R.bizKind) ? 'food' : /사무실|학원/.test(R.bizKind) ? 'office' : 'storeFull')) : null;
  if (fullKey){
    /* 같은 공종 세부 항목(몰딩·걸레받이·문·조명·천장)은 전체 철거에 들어간다고 보고 뺀다. 욕실·싱크대·바닥재처럼 따로 적힌 건 지난 견적(11/26)처럼 따로 넣는다 */
    const INSIDE = ['molding','baseboard','door','doorLeaf','light','lightBox','ceilAll','wellCeil','paper','wallLight','shoe','tvCab','closet','upper','fridgeCab','midDoor','entTile','kTile','artWood','artTile','artMarble','vinyl','deco','partition','tex'];
    Object.keys(F).forEach(k => { if (INSIDE.includes(k)){ dropped.push(k); delete F[k]; } });
    const cat = findIn(fullKey);
    const perArea = cat && cat[3] === '평';
    const it = cat ? {key:fullKey, name:cat[1], spec:cat[2], unit:cat[3], price:String(cat[4] == null ? '' : cat[4]), qty: perArea ? String(R.area || '') : '1', check:'', areaLink: perArea, zone:''} : null;
    if (it){ if (R.type === 'oneroom' && R.area > 8) it.check = '단가표 1식은 8평 이하 기준이에요'; if (R.type === 'officetel' && R.area > 12) it.check = '단가표 1식은 10평 내외 기준이에요'; items.push(it); }
    if (dropped.length) checks.push('전체 철거라서 문·몰딩·조명 같은 세부 철거는 따로 넣지 않았어요.');
    const extra = Object.keys(F).filter(k => !['hotCold','faucetUpDown','ptrap','jendaiS','wp1','wp2','mortar'].includes(k)).map(k => { const c = CUSTOM[k] || {}, ct = findIn(c.key || k); return (c.name || (ct ? ct[1] : k)).replace(/ 철거$/, ''); });
    if (extra.length) checks.push('전체 철거와 따로 적힌 항목(' + extra.join(', ') + ')도 지난 견적처럼 따로 넣었어요. 전체 철거에 들어가면 빼 주세요.');
  }
  const ks = Object.keys(F).sort((a,b) => ORDER.indexOf(ZONE[a] || '') - ORDER.indexOf(ZONE[b] || ''));
  ks.forEach(k => { const x = mk(k, F[k]); if (x) items.push(x); });

  /* 폐기물 */
  const DEMO = ks.filter(k => !['bath','bathBasic','bathFloor','ubrAll','tub','wp1','wp2','mortar','hotCold','faucetUpDown','ptrap','jendaiS','sillPlaster'].includes(k));
  const wasteIncl = fullKey && /폐기물 포함/.test((findIn(fullKey) || [])[2] || '');
  let wasteN = 0;
  if (fullKey && !wasteIncl) wasteN = Math.max(1, Math.ceil((R.area || 17) / 17));
  else if (!fullKey && DEMO.length) wasteN = 1;
  /* 작은 일: 철거 항목 금액 합이 10만 원 아래이고 면적 단위 철거가 없으면 폐기물 양을 비워 둔다 */
  const demoSum = ks.reduce((a, k) => { const x = mk(k, Object.assign({}, F[k])); return a + (x ? Math.round((parseFloat(x.qty) || 0) * (parseInt(x.price, 10) || 0)) : 0); }, 0);
  const small = !fullKey && wasteN && demoSum < 100000 && !ks.some(k => ['maru','paper','vinyl','ceilAll','deco','tex','partition','expLiving'].includes(k));
  if (wasteN){
    const w = findIn('waste1');
    if (w) items.push({key:'waste1', name:(zoned ? '[폐기물] ' : '') + '반출·처리', spec:w[2] + (ks.some(k => /bath|ubr/.test(k)) ? ' (욕실 외 철거분)' : ''), unit:w[3], price:String(w[4]), qty: small ? '' : String(wasteN),
      check: small ? '작은 일이라 폐기물 양을 비워 두었어요. 1톤 1대로 받으려면 수량에 1을 넣어 주세요' : fullKey ? '17평당 1톤 1대로 잡았어요' : '물량을 보고 1톤 1대로 잡았어요', zone:''});
  }
  /* 보양 */
  if (R.elev === false && R.type !== 'store' && R.floor !== 1){
    const g = findIn('guardFloor'); if (g) items.push({key:'guardFloor', name:(zoned ? '[공용] ' : '') + g[1], spec:'공용 계단·현관 바닥 보양', unit:g[3], price:String(g[4]), qty:'10', check:'계단 보양 수량을 10으로 잡았어요', zone:'공용'});
  } else { const g = findIn('guardIn'); if (g) items.push({key:'guardIn', name:(zoned ? '[공용] ' : '') + g[1], spec:R.elev ? '엘리베이터·복도 보양' : g[2], unit:g[3], price:String(g[4]), qty:'1', check:'', zone:'공용'}); }
  /* 사다리차: 엘베 없는 3층 이상은 다다가 수배 */
  const ladder = R.elev === false && (R.floor >= 3 || (!R.floor && R.type !== 'store'));
  if (ladder) items.push({name:(zoned ? '[공용] ' : '') + '사다리차', spec:R.floor ? R.floor + '층 · 다다가 수배' : '층수 확인 후 다다가 수배', unit:'식', price:'', qty:'1',
    check:'사다리차 단가가 아직 없어 ‘별도 협의’로 넣었어요. 금액을 넣어 주세요', zone:'공용'});

  /* 진입비: 60만 원 이상이면 면제 */
  const sum = items.reduce((a, it) => a + Math.round((parseFloat(it.qty) || 0) * (parseInt(it.price, 10) || 0)), 0);
  const remarks = [];
  const entry = findIn('entry');
  if (entry){
    if (sum < 600000) items.push({key:'entry', name:entry[1], spec:entry[2], unit:entry[3], price:String(entry[4]), qty:'1', check:'', zone:''});
    else remarks.push('견적 금액 60만 원 이상으로 기본 진입비(' + Number(entry[4]).toLocaleString('ko-KR') + '원)는 면제했습니다.');
  }
  const total = items.reduce((a, it) => a + Math.round((parseFloat(it.qty) || 0) * (parseInt(it.price, 10) || 0)), 0);
  let discount = '';
  if (opt.first10){ discount = String(Math.floor(total * 0.1)); remarks.push('첫 거래 특가로 10% 할인했습니다.'); }

  /* 공사명 */
  let title;
  const tplFull = T.tpls.find(t => t.id === (R.type === 'store' ? ({food:'food', office:'office'}[fullKey] || 'restore') : 'full'));
  if (fullKey) title = (R.type === 'store' && R.bizKind && !/음식점|사무실|학원/.test(R.bizKind) ? R.bizKind + ' ' : '') + (tplFull ? tplFull.title : T.label + ' 전체 철거');
  else {
    const hasBath = ks.some(k => /bath|ubr/.test(k)), other = DEMO.length;
    title = T.label + ' ' + (other ? '부분 철거' + (hasBath ? ' · 욕실 철거' : '') : hasBath ? '욕실 철거' : '철거');
  }
  if (R.label) title = title.replace(/^아파트/, R.label);
  if (R.area) title += ' (' + R.area + '평)';

  /* 제외 사항: 사다리차 문구를 사장님 규칙대로 */
  let exclude = T.exclude.split('\n').map(l => /사다리차/.test(l) ? (ladder ? null : '사다리차·양중 (필요 시 다다가 수배, 층수 확인 후 별도 안내)') : l).filter(Boolean);
  if (R.furniture) { exclude.unshift('남은 가구·짐 처리 (현장 확인 후 별도 협의)'); checks.push('가구가 있다고 해서 가구 처리는 제외 사항에 넣었어요.'); }

  let elevator = R.elev === true ? '있음' : R.elev === false ? (ladder && R.floor >= 3 ? '사다리차 필요' : '없음 (계단 반출)') : T.elevator;
  return {siteType:R.type, bizKind:R.bizKind, area:R.area ? String(R.area) : '', floor:R.floor > 0 ? R.floor + '층' : R.floor < 0 ? '지하' : '', elevator,
    customer:R.customer, phone:R.phone, site:R.site, schedule:R.schedule, title, items, discount, roundDown: !!opt.first10,
    exclude: exclude.join('\n'), remarksAdd: remarks, checks, questions:R.questions, unmatched:R.unmatched, total, dropped};
}

const CAT = (() => {
  const TYPES = {};
  for (const k of Object.keys(SITE_TYPE)) {
    const d = QUOTE_TYPE_DEFAULTS[k], c = CAT_TYPES[k];
    TYPES[k] = { label: SITE_TYPE[k], area: Number(d.area), elevator: d.elevator, parking: d.parking, workTime: d.workTime, include: d.include, exclude: d.exclude, groups: c.groups, tpls: c.tpls };
  }
  return { TYPES, COMMON_GROUPS: CAT_COMMON };
})();

export type AutofillItem = { key?: string; name: string; spec: string; unit: string; price: string; qty: string; check: string; zone: string; areaLink?: boolean };
export type AutofillResult = {
  siteType: string; bizKind: string; area: string; floor: string; elevator: string; customer: string; phone: string; site: string; schedule: string;
  title: string; items: AutofillItem[]; discount: string; roundDown: boolean; exclude: string; remarksAdd: string[];
  checks: string[]; questions: string[]; unmatched: string[]; total: number; dropped: string[];
};

/** 손님 문의 글 → 견적 내용(견적서 도구 afApply의 AF_PARSE + dadaAutofillBuild). today는 희망일 해(年)를 정할 때만 쓴다 */
export function autofillQuote(text: string, opt: { first10?: boolean } = {}, today: Date = new Date()): AutofillResult {
  const R = dadaAutofill(CAT, today)(text);
  return dadaAutofillBuild(CAT, R, { first10: Boolean(opt.first10) });
}
