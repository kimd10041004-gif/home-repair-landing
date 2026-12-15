/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-unused-vars */
// @ts-nocheck
/* 계약서 본문(조항·별지)을 계약서 앱 core.js와 글자 하나 다르지 않게 만든다.
   아래 makeBody 안의 코드는 계약서 앱 core.js(site/v-dn1a, 운영 판)의 해당 줄을 그대로 옮겼다(손대지 않음).
   S는 계약서 앱과 같게 기본값(DEF_S) 위에 사장님 설정을 덮은 것. 원본 대조 시험: tools/bodycheck.mjs */
const DEF_S = {presets:null, name:'다다워크', brand:'다다철거', rep:'', bizno:'', lic:'', addr:'', phone:'', bank:'', acct:'', holder:'', ins:'no', insCo:'', insLimit:'', tFrom:'09:00', tTo:'17:00', dep:30, late:6, delay:0.5, sig:null, updated:0};

export type BodyBlock = { t: string; text?: string; small?: boolean; items?: unknown[]; cols?: number[]; head?: string[] | null; rows?: unknown[][]; right?: number[]; bold0?: boolean; wide?: boolean; [k: string]: unknown };

function makeBody(settings) {
const S = Object.assign({}, DEF_S, settings || {});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = Number(String(v ?? '').replace(/[^0-9.\-]/g,'')); return isFinite(n) ? n : 0; };
const NF_KO = new Intl.NumberFormat('ko-KR'), fmt = n => NF_KO.format(Math.round(n || 0));
const addDays = (s, n) => { const d = s ? new Date(s + 'T00:00:00') : new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const B_ = s => s && String(s).trim() ? String(s).trim() : '________';
const pad2 = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
const dateKo = s => { if(!s) return '____년 __월 __일'; const [y,m,d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일`; };
const nowKo = t => { const d = new Date(t); return `${ymd(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const clone = o => JSON.parse(JSON.stringify(o));
function kor(n){ n = Math.floor(n); if(!n) return '영'; const d='영일이삼사오육칠팔구'; const u=['천','백','십','']; const b=['','만','억','조']; let s='', i=0;
  while(n>0){ const g=n%10000; if(g){ const gs=String(g).padStart(4,'0'); let t=''; for(let k=0;k<4;k++){ const x=+gs[k]; if(x) t+=d[x]+u[k]; } s=t+b[i]+s; } n=Math.floor(n/10000); i++; } return s; }
const TV = 3, v2 = c => num(c && c.tv) >= 2, v3 = c => num(c && c.tv) >= 3;
/* 3판: 공사 종류(철거·설비)를 나누고, 철거 계약에 설비 공사와의 책임 구분(제19조)을 넣었다 */
const isPL = c => !!c && c.kind === 'plumb', WKN = c => isPL(c) ? '설비공사' : '철거공사';
/* 설비 계약 방식: 'broker' = 고객↔설비 업체 직접 계약(우리는 소개·작성·보관), 'sub' = 고객↔우리 계약 후 설비 업체에 하도급(고객 책임은 우리, 업체에 하도급계약서로 넘김) */
const isBR = c => isPL(c) && c.pmode !== 'sub', isSUB = c => isPL(c) && c.pmode === 'sub';
/* 가스 배관·가스보일러 공사는 가스시설시공업 등록 업체만 할 수 있다(건설산업기본법 시행령 별표1, 도시가스사업법) */
const GAS_RE = /가스|보일러/, hasGas = c => (c.items || []).some(it => GAS_RE.test(`${it.name || ''} ${it.desc || ''}`)) || GAS_RE.test(String((c.work || {}).name || ''));
const CKEYS = c => v2(c) ? ['all','c3','c11','c15','c18','priv'] : ['all','c15','c18','priv'];
const noCons = tv => Object.fromEntries(CKEYS({tv}).map(k => [k, false]));
const consOK = (c, cs) => CKEYS(c).every(k => !!(cs || {})[k]);
const balWhen = c => num(c.pay.balDays) ? `완료 확인 후 ${num(c.pay.balDays)}일 이내` : '완료 확인 당일';
const DONE_CK = c => isPL(c) ? [['scope','별지 1 범위의 설비 공사를 마쳤다'], ['press','급수·급탕 배관 수압 시험에서 압력이 떨어지지 않았다'], ['drain','배수 배관 통수 시험에서 새거나 막힌 곳이 없다'], ['work','수전·보일러 등 기기가 정상 작동한다'], ['keep','주변 마감·남기는 설비에 손상이 없다'], ['clean','폐배관·폐자재를 반출하고 청소했다']] : [['scope','별지 1 범위의 철거를 마쳤다'], ['out','철거물·폐기물을 현장 밖으로 반출했다'], ['clean','1차 청소(쓸기·진공 청소)를 마쳤다'], ['tol',`철거면의 돌출 잔재가 ${num(c.tol)}mm 이하다`], ['keep','남기는 물건·설비에 손상이 없다'], ['common','공용부 보양재를 걷고 청소했다']];
function doneCalc(c){ const k = calc(c), dn = c.done || {}, bal = num(c.pay.bal) ? k.pays.bal : 0;
  const held = Math.min(bal, (dn.fix || []).filter(x => (x.t || '').trim() && !x.doneAt).reduce((a, x) => a + num(x.amt), 0));
  const heldAll = Math.min(bal, (dn.fix || []).filter(x => (x.t || '').trim()).reduce((a, x) => a + num(x.amt), 0));
  return {bal, held:heldAll, open:held, now: bal - heldAll}; }
const vendSup = c => { const v = (c && c.vendor) || {}; return {name:v.bizname || '', brand:'', rep:v.rep || '', bizno:v.bizno || '', lic:v.lic || '', gas:v.gas || '', addr:v.addr || '', phone:v.phone || '', bank:v.bank || '', acct:v.acct || '', holder:v.holder || '', ins:v.ins === 'yes' ? 'yes' : 'no', insCo:v.insCo || '', insLimit:v.insLimit || ''}; };
const helperOf = c => (c && c.helper) || {name:`${S.name || DEF_S.name}(${S.brand || DEF_S.brand})`, bizno:S.bizno || '', phone:S.phone || DEF_S.phone};
const supOf = c => c.sup || (isBR(c) ? vendSup(c) : S);
/* 계약 당사자는 사업자등록 상호, 고객이 아는 이름(브랜드)은 괄호로 */
const supName = s => s.brand && s.name && s.brand !== s.name ? `${s.name}(${s.brand})` : (s.name || s.brand || '');
const idvLine = v => `도급인 본인인증: ${v.name}${v.birth ? ` · 생년월일 ${v.birth}` : ''}${v.phone ? ` · 휴대폰 ${v.phone}` : ''} · ${nowKo(Date.parse(v.at) || Date.now())} · KG이니시스 통합인증(포트원) · 인증번호 ${v.id}${v.test ? ' · [테스트 채널 인증]' : ''}`;
const brandOf = s => (s && (s.brand || s.name)) || '다다철거';
function calc(c){
  const base = c.items.reduce((a,it) => a + num(it.qty) * num(it.price), 0) - num(c.discount);
  let supply, vat, total;
  if(c.vat === 'excl'){ supply = base; vat = Math.round(base * 0.1); total = supply + vat; }
  else if(c.vat === 'incl'){ total = base; supply = Math.round(base / 1.1); vat = total - supply; }
  else { supply = base; vat = 0; total = base; }
  const keys = ['dep','mid','bal'].filter(k => num(c.pay[k]) > 0); const pays = {dep:0, mid:0, bal:0}; let acc = 0;
  keys.forEach((k,i) => { if(i === keys.length - 1) pays[k] = total - acc; else { pays[k] = Math.round(total * num(c.pay[k]) / 100); acc += pays[k]; } });
  const pct = num(c.pay.dep) + num(c.pay.mid) + num(c.pay.bal);
  let stamp = 0; if(total > 1e7) stamp = total <= 3e7 ? 20000 : total <= 5e7 ? 40000 : total <= 1e8 ? 70000 : total <= 1e9 ? 150000 : 350000;
  return {base, supply, vat, total, pays, pct, stamp};
}
/* 입금·미수: 받은 돈을 계약금 → 중도금 → 잔금 순서로 채운다. 기한이 지나도 남아 있으면 연체 */
const PAY_KIND = {dep:'계약금', mid:'중도금', bal:'잔금', etc:'기타'};
function payState(c){ const k = calc(c), P = (c.payments || []).filter(p => num(p.amount) > 0), got = P.reduce((a, p) => a + num(p.amount), 0), today = ymd(new Date());
  const due = {dep: c.date || '', mid: c.work.end || '', bal: c.work.end ? addDays(c.work.end, num(c.pay.balDays)) : ''};
  let left = got; const stages = ['dep','mid','bal'].filter(key => k.pays[key] > 0).map(key => { const amt = k.pays[key], paid = Math.min(amt, left); left -= paid; const rem = amt - paid;
    return {key, label:PAY_KIND[key], amt, paid, rem, due:due[key], over: rem > 0 && !!due[key] && due[key] < today}; });
  const out = Math.max(0, k.total - got); return {total:k.total, got, out, extra:Math.max(0, got - k.total), over:stages.filter(x => x.over).reduce((a, x) => a + x.rem, 0), stages, next:stages.find(x => x.rem > 0), list:P}; }
const FILLK = ['name','bizname','birth','bizno','addr','phone'];
const clientOf = c => { const f = c.fill || {}, o = Object.assign({}, c.client); for(const k of FILLK) if(f[k] && !String(o[k] || '').trim()) o[k] = String(f[k]); return o; };
const blankOf = (c, k) => !String((c.client || {})[k] || '').trim();
/* 고객이 문서에서 직접 채울 칸 (사장님이 비워 둔 칸만) */
const fillKeys = c => { const b = k => blankOf(c, k), biz = c.client.kind === 'biz';
  return [biz ? (b('bizname') ? 'bizname' : b('name') ? 'name' : null) : (b('name') ? 'name' : null), biz ? (b('bizno') ? 'bizno' : null) : (b('birth') ? 'birth' : null), null, b('addr') ? 'addr' : null, b('phone') ? 'phone' : null]; };
const FILL_LABEL = {name:'성함', bizname:'상호', birth:'생년월일', bizno:'사업자등록번호', addr:'주소', phone:'연락처'};
function blocks(c, opt){ opt = opt || {};
  const s = supOf(c), k = calc(c), B = [], cl = clientOf(c), st = c.site, w = c.work;
  const P = (t,o) => B.push(Object.assign({t:'p', text:t}, o||{})), H = t => B.push({t:'h', text:t});
  const L = (arr) => B.push({t:'ol', items:arr}), T = (cols, head, rows, o) => B.push(Object.assign({t:'table', cols, head, rows}, o||{}));
  const cname = cl.kind === 'biz' ? `${B_(cl.bizname)}(대표 ${B_(cl.name)})` : B_(cl.name);
  const money = v => k.total > 0 ? `금 ${fmt(v)}원` : '금 ________원';
  const doneSec = hd => { const dn = c.done || null, ok = v => dn ? (dn.ck && dn.ck[v] ? '☑ 예' : '☐ 아니오') : '☐ 예  ☐ 아니오';
    H(hd); P('완료일에 도급인과 수급인이 함께 확인하고 작성한다. 보수할 곳이 있으면 그 보수비만 남기고 나머지 잔금은 제4조에 따라 지급한다.', {small:true});
    T([.72,.28], ['확인 항목 (제15조 기준)','결과'], DONE_CK(c).map(([k2, t2]) => [t2, ok(k2)]));
    const fx = dn ? (dn.fix || []).filter(x => (x.t || '').trim()) : [];
    T([.46,.2,.17,.17], ['보수할 곳','보수비(원)','보수 예정일','보수 완료일'], fx.length ? fx.map(x => [x.t, fmt(num(x.amt)), x.due ? dateKo(x.due) : '-', x.doneAt ? dateKo(x.doneAt) : '-']) : dn ? [['없음','','','']] : [['','','',''],['','','',''],['','','','']], {right:[1]});
    const dc = dn ? doneCalc(c) : null;
    if(c._lim) P('잔금과 남기는 금액은 다다철거 사무실에서 따로 정산해 안내합니다.'); else T([.5,.5], null, [['잔금', dc ? `${fmt(dc.bal)}원` : '________원'], ['남기는 금액(보수비 합계)', dc ? `${fmt(dc.held)}원 (보수 마친 날 지급)` : '________원'], [num(c.pay.balDays) ? '지급할 잔금' : '오늘 지급할 잔금', dc ? `${fmt(dc.now)}원` : '________원']], {bold0:true});
    if(dn && (dn.memo || '').trim()) P(`메모: ${dn.memo.trim()}`);
    P(`완료 확인일: ${dn ? dateKo(dn.date) : '____년 __월 __일'}${dn && dn.at ? ` · 작성 ${nowKo(dn.at)}` : ''}`);
    B.push({t:'signs', nofield:true, fill:null, rows:[['확인자', dn ? B_(dn.who || cname) : cname, B_(supName(s))]], sigs:{client: dn ? dn.sig : null, supplier: dn ? dn.ssig : null}}); };
  if(opt.only === 'done'){ B.push({t:'title', text:'완료확인서'}); B.push({t:'meta', text:`계약번호 ${c.no}`});
    T([.3,.7], null, [['공사명', w.name.trim() || `${B_(st.addr)} ${WKN(c)}`], ['현장 주소', B_(st.addr)], ['계약일', dateKo(c.date)], ['도급인', cname], ['수급인', B_(supName(s))]].concat(c._lim ? [] : [['계약금액', k.total > 0 ? `금 ${fmt(k.total)}원` : '금 ________원']]), {bold0:true});
    doneSec('완료 확인 내용 (계약서 제4조·제15조)'); return B; }
  const PL = isPL(c), BR = isBR(c), WK = WKN(c), pw = c.plumb || {};
  const hp = helperOf(c);
  B.push({t:'title', text:`${WK} 도급계약서`}); B.push({t:'meta', text:`계약번호 ${c.no}`});
  if(BR) P(`이 계약은 도급인과 설비 업체(수급인) 사이의 계약입니다. ${hp.name}는 업체를 소개하고 계약서 작성을 돕고 보관할 뿐, 계약 당사자가 아닙니다(제22조).`, {small:true});
  P(`도급인 ${cname}(이하 '도급인')과 수급인 ${B_(supName(s))}(이하 '수급인')는 아래 ${WK}에 관하여 다음과 같이 계약을 체결한다.`);
  H('제1조 (목적)'); P(`이 계약은 수급인이 제2조의 ${WK}를 완성하고 도급인이 그 대금을 지급하는 데 필요한 권리와 의무를 정한다.`);
  H('제2조 (공사 개요)');
  const yr = num(st.year);
  T([.3,.7], null, [
    ['공사명', w.name.trim() || `${B_(st.addr)} ${WK}`], ['현장 주소', B_(st.addr)],
    ['건물 유형', st.type === '기타' ? `기타(${B_(st.typeEtc)})` : st.type], ['면적', `전용 ${st.m2 || '____'}㎡ (${st.py || '____'}평)`],
    ['사용승인(준공) 연도', yr ? `${yr}년${yr <= 2008 ? ' (제9조 석면 확인 대상)' : ''}` : '____년'],
    ['공사 범위', '별지 1 공사 내역서와 같다'], ['공사 기간', `${dateKo(w.start)} 착공 ~ ${dateKo(w.end)} 완료`],
    ['작업 시간', `${B_(w.tFrom)} ~ ${B_(w.tTo)} (관리사무소·건물 규약이 더 짧으면 그에 따름)`]], {bold0:true});
  H('제3조 (계약금액)'); P('① 계약금액은 다음과 같다.');
  const vatTxt = c.vat === 'excl' ? `${money(k.vat)} (별도)` : c.vat === 'incl' ? `${money(k.vat)} (합계에 포함)` : '미적용';
  T([.3,.7], null, [['공급가액', money(k.supply)], ['부가가치세', vatTxt], ['합계', k.total > 0 ? `금 ${fmt(k.total)}원 (금 ${kor(k.total)}원정)` : '금 ________원'],
    ['폐기물 처리비', c.waste === 'incl' ? '위 금액에 포함' : `별도 정산${c.wasteNote.trim() ? ` (${c.wasteNote.trim()})` : ''}`]], {bold0:true});
  P('② 계약금액은 별지 1의 물량과 착공 전 현장 확인(별지 2) 결과를 기준으로 한다. 이 기준을 벗어난 물량은 제10조·제11조에 따라 정산한다.');
  if(v2(c)) P(`③ 부가가치세는 제1항에 적은 대로(${c.vat === 'excl' ? '별도' : c.vat === 'incl' ? '합계에 포함' : '미적용'}) 하며, 제1항의 합계가 이 계약의 전체 대금이다. 계약 후 어느 쪽도 부가가치세를 이유로 금액을 빼거나 더하지 않는다. 제10조·제11조로 금액이 바뀌는 경우에도 같은 방식으로 계산한다.`);
  H('제4조 (대금 지급)'); P('① 도급인은 다음 일정에 따라 대금을 지급한다.');
  const pr = []; if(num(c.pay.dep)) pr.push(['계약금', `${num(c.pay.dep)}%`, money(k.pays.dep), '계약 체결 시']);
  if(num(c.pay.mid)) pr.push(['중도금', `${num(c.pay.mid)}%`, money(k.pays.mid), B_(c.pay.midWhen)]);
  if(num(c.pay.bal)) pr.push(['잔금', `${num(c.pay.bal)}%`, money(k.pays.bal), v2(c) ? `제15조 ${balWhen(c)}` : `제15조 완료 확인 후 ${num(c.pay.balDays)}일 이내`]);
  T([.18,.14,.3,.38], ['구분','비율','금액','지급 시점'], pr, {right:[2], nw:[0,1,2]});
  P(`② 입금 계좌: ${B_(s.bank)} ${B_(s.acct)} (예금주: ${B_(s.holder)}). 수급인은 입금마다 세금계산서 또는 현금영수증을 발급한다.`);
  P(`③ 도급인이 지급을 늦추면 늦은 금액에 대하여 연 ${num(c.late)}%의 지연이자를 지급한다.`);
  if(v2(c)){ P(`④ 완료확인서(별지 3)에 보수할 곳이 적히면, 도급인은 그 보수비로 함께 적은 금액만 남기고 나머지 잔금을 ${num(c.pay.balDays) ? '제1항의 잔금 지급 시점에' : '완료 확인 당일'} 지급한다. 남긴 금액은 수급인이 보수를 마친 날 지급한다. 보수할 곳이 없으면 잔금 전액을 ${num(c.pay.balDays) ? '그 시점에' : '그날'} 지급한다.`);
    P('⑤ 남기는 금액은 완료확인서에 적은 보수할 곳의 보수비를 넘지 못하며, 도급인은 보수할 곳을 이유로 잔금 전부의 지급을 미루지 않는다.'); }
  else P('④ 수급인의 사유로 완료 확인이 안 된 부분이 있으면, 도급인은 그 부분에 해당하는 금액만 보류하고 나머지는 지급한다.');
  H('제5조 (공사 범위에서 제외되는 일)'); P('다음은 별지 1에 따로 적지 않는 한 수급인의 공사 범위가 아니다.');
  if(PL) L(['기존 마감재·타일·바닥재 등의 철거와 그 폐기물 처리(철거공사 계약 또는 다른 업체의 몫)','타일·미장·방수·도배 등 마감 복구','전기·가스 공급자(한국전력·도시가스사)의 인입·계량기 공사와 그 승인','관리사무소 공사신고, 입주민 동의, 엘리베이터 사용료·관리비 예치금','공용 배관(입상관·공용 배수관)의 교체·보수(관리주체의 몫)','도급인이 따로 산 자재·기기의 제품 결함(수급인의 설치 잘못은 제외)']);
  else L(['사다리차·스카이차 수배와 비용','입주민 동의서 징구, 관리사무소 공사신고, 엘리베이터 사용료·관리비 예치금','건축물 해체신고·허가, 공동주택 행위허가·신고 등 행정 절차와 그에 드는 해체계획서·감리 비용','석면 조사와 석면 해체·제거','전기·가스·소방·급배수 설비의 이설·복구(철거를 위한 차단·마감 처리는 포함)','도급인 소유 가구·가전·집기·개인 물품의 반출과 보관','철거 후 미장·방수·도장 등 마감 복구(상가 원상복구는 별지 1에 적은 범위만)']);
  H('제6조 (도급인의 협조 의무)'); P('① 도급인은 착공 전까지 다음을 마친다.');
  L(['현장을 비우고 수급인에게 인도한다. 남길 물건·설비는 미리 표시하고 서면(문자·카카오톡 포함)으로 알린다.','관리사무소 공사신고, 입주민 동의, 엘리베이터·주차 사용 승인을 받는다.','비내력벽 철거·발코니 확장·구조 변경이 포함되면 공동주택관리법·건축법에 따른 허가·신고를 마친다.','건축물관리법에 따른 해체신고·허가 대상이면 그 절차를 마친다. 수급인은 대상 여부 확인과 서류 준비를 돕는다.','임차인이 도급인이면 임대인(건물주)의 철거 동의를 받고, 원상복구 범위를 임대인과 합의해 별지 1에 반영한다.','철거 부분의 전기·가스·수도 차단에 협조한다.']);
  P('② 제1항이 안 돼 착공이 늦거나 작업이 중단되면, 공사 기간은 그만큼 늘어나고 도급인은 그로 인해 실제 발생한 비용(인력·장비 대기비 등)을 부담한다.');
  H('제7조 (수급인의 의무)');
  P('① 수급인은 별지 1의 범위를 선량한 관리자의 주의로 시공하고 관계 법령을 지킨다.');
  P('② 수급인은 엘리베이터·복도·계단 등 공용부를 보양하고, 공사가 끝나면 보양재를 걷어 청소한다.');
  P('③ 수급인은 착공 전 현장의 기존 상태(균열·누수·파손·노후 배관 등)를 사진·영상으로 기록해 도급인에게 공유한다(별지 2).');
  P('④ 수급인은 작업자에게 안전보호구를 지급하고, 작업 구역에 외부인 출입을 제한하는 등 산업안전보건법상 안전조치를 한다.');
  if(PL){ const sx = supOf(c); P(`⑤ 수급인은 이 공사에 필요한 등록과 자격을 갖추고 시공한다. 가스 배관과 가스보일러의 설치·변경은 가스시설시공업 등록 업체가 하고, 가스보일러를 설치하면 「도시가스사업법」에 따른 시공자 보험에 가입하며 설치 후 가스 누출 점검과 일산화탄소 경보기 등 시설 기준을 지킨다.${hasGas(c) ? ` (수급인의 가스시설시공업 등록번호: ${B_(sx.gas)})` : ''}`); }
  P('⑤ 수급인은 소음·진동·비산먼지를 줄이기 위해 노력하고, 소음·진동관리법상 특정공사 사전신고 대상이면 착공 전 신고한다.');
  P('⑥ 수급인은 도급인의 서면 동의 없이 공사 전부를 다른 사람에게 다시 도급주지 않는다.');
  H('제8조 (폐기물 처리)');
  P('① 이 공사에서 나오는 폐기물은 수급인이 법령에 맞게 처리한다. 총발생량이 5톤 이상이면 건설폐기물로서 허가받은 수집·운반·처리업체에 위탁하고 관할 구청에 배출자 신고를 하며, 5톤 미만이면 지자체가 정한 방법(공사장 생활폐기물 배출신고 등)에 따른다.');
  P('② 수급인은 도급인이 요청하면 처리 증빙(위탁계약서, 올바로시스템 인계서, 계량표 등)을 제공한다.');
  P('③ 도급인이 공사 범위 밖의 물건(가구·가전·생활쓰레기 등) 처리를 요청하면, 당사자는 비용을 미리 합의한 뒤 처리한다.');
  H('제9조 (석면)');
  P('① 도급인은 알고 있는 석면 조사 결과나 석면 사용 사실을 계약 전에 수급인에게 알린다.');
  P('② 공사 중 석면 함유가 의심되는 자재(천장 텍스, 바닥 아스타일, 슬레이트, 배관 보온재 등)가 나오면 수급인은 그 부분 작업을 즉시 멈추고 도급인에게 알린다.');
  P('③ 석면 조사와 해체·제거는 도급인이 석면조사기관과 등록된 석면해체·제거업자에게 따로 맡기고 비용을 부담한다. 그 기간만큼 공사 기간은 늘어난다.');
  H('제10조 (숨은 물량)');
  P(PL ? '① 공사 중 계약 당시 보이지 않던 배관 상태(심한 부식·노후, 예상과 다른 경로, 불법 연결 등)가 나오면 수급인은 작업 전에 사진과 추가 금액을 도급인에게 알린다.' : '① 철거 중 계약 당시 보이지 않던 구조가 나오면(이중 타일·이중 바닥, 두꺼운 방통, 매립 구조물 등) 수급인은 작업 전에 사진과 추가 금액을 도급인에게 알린다.');
  P(`② 추가 금액은 ${B_(supName(s))} 단가표를 기준으로 하고, 도급인이 서면(문자·카카오톡 포함)으로 승인한 뒤 작업한다. 도급인이 승인하지 않으면 그 부분은 철거하지 않고 계약 범위만 마친다.`);
  H('제11조 (추가·변경 공사)');
  if(v2(c)){ P('① 공사 범위를 늘리거나 바꾸려면 당사자는 그 작업 전에 범위·금액·기간을 문자·카카오톡 또는 서면(추가공사 확인서 포함)으로 합의한 뒤 진행한다.');
    P('② 글로 동의한 추가·변경 공사만 대금에 더한다. 글로 남지 않은 추가 작업은 수급인이 대금을 청구하지 않으며, 도급인이 말로만 요청한 추가 작업은 수급인이 할 의무가 없다.'); }
  else { P('① 공사 범위를 늘리거나 바꾸려면 당사자는 추가공사 확인서 또는 같은 내용의 문자·카카오톡으로 범위·금액·기간을 합의한다.');
  P('② 서면 합의 없이 수급인이 스스로 한 추가 작업은 대금을 청구할 수 없다.'); }
  P('③ 공사 범위가 줄면 줄어든 부분의 금액을 감액한다. 다만 이미 투입한 비용은 감액하지 않는다.');
  H('제12조 (공사 기간의 연장)'); P('다음 사유로 공사가 늦어지면 수급인은 그 기간만큼 연장을 요청할 수 있고, 도급인은 정당한 이유 없이 거절하지 못한다.');
  L(['천재지변, 악천후 등 불가항력','도급인의 협조 의무 불이행 또는 추가·변경 공사','관리사무소·이웃 민원으로 인한 작업 중지(수급인이 작업 시간·보양 의무를 지킨 경우)','석면 발견, 행정기관의 작업 중지 명령']);
  H('제13조 (지체상금)'); P(`수급인의 사유로 완료가 늦으면 수급인은 늦은 날 하루마다 계약금액의 1,000분의 ${num(c.delay)}을 지체상금으로 지급한다. 지체상금 총액은 계약금액의 10%를 넘지 않는다.`);
  H('제14조 (손해배상과 보험)');
  P('① 수급인은 고의 또는 과실로 도급인·이웃·건물 공용부에 준 손해를 배상한다. 철거 범위 밖의 설비·마감을 손상한 경우도 같다.');
  P('② 제7조제3항으로 착공 전 기록한 기존 하자와, 그 하자가 철거 과정에서 드러난 것에 대하여는 수급인에게 책임이 없다. 다만 수급인의 과실로 하자가 커진 부분은 제외한다.');
  P(`③ 수급인의 배상책임보험 가입 여부: ${s.ins === 'yes' ? `가입 (보험사 ${B_(s.insCo)}, 보상 한도 ${B_(s.insLimit)})` : '미가입'}`);
  H('제15조 (완료 확인)');
  if(v2(c)){ P(`① 공사를 마치면 당사자는 완료일에 현장을 함께 확인하고 완료확인서(별지 3)를 작성한다. 완료확인서에는 보수할 곳과 그 보수비를 적는다. 도급인이 그날 참석하지 못하면 수급인은 완료 사진·영상을 보내고, 도급인은 받은 날부터 ${num(c.confirmDays)}일 안에 확인한다.`);
    if(PL){ P('② 완료 기준은 다음과 같다. 급수·급탕 배관은 수압 시험(사용 압력 이상으로 가압한 뒤 압력이 떨어지지 않음)으로, 배수 배관은 통수 시험으로 새거나 막힌 곳이 없음을 확인하고, 수전·기기는 정상 작동을 확인한다. 시험 결과는 사진·영상으로 완료확인서에 남긴다.');
      P('③ 다음은 하자나 보수할 곳이 아니다. 공사 범위 밖의 기존 배관·공용 배관의 노후로 생긴 문제, 도급인이 따로 산 기기의 제품 결함, 제7조제3항으로 기록한 기존 하자, 다른 업체(철거·타일·방수 등)의 작업으로 배관이 손상된 경우.');
      P('④ 제2항의 시험을 통과했더라도 수급인이 시공한 배관 이음·기기 설치 부분에서 생긴 누수·막힘은 하자로 본다.'); }
    else { P(`② 완료 기준은 다음과 같다. 별지 1 범위의 철거물과 폐기물을 현장 밖으로 반출하고 1차 청소(쓸기·진공 청소)를 마친다. 철거면에 남은 돌출 잔재(몰탈·타일·본드 등)는 ${num(c.tol)}mm 이하로 한다.`);
    P('③ 다음은 하자나 보수할 곳이 아니다. 철거 후 드러난 구조체(콘크리트·벽돌·블록)의 원래 요철과 거친 면, 철거면의 일반적인 긁힘, 제7조제3항으로 기록한 기존 하자, 공사 범위 밖의 마감 상태.');
    P('④ 제2항의 기준 안이더라도 다음 공정(설비·인테리어 등)이나 사용에 지장이 있는 잔존물이나 수급인 작업으로 인한 손상은 하자로 본다.'); }
    P('⑤ 도급인이 제1항의 기간 안에 보수할 곳을 알리지 않으면 완료를 확인한 것으로 본다. 수급인은 완료 알림을 보낼 때 이 효과를 따로 분명히 알려야 한다.');
    P('⑥ 수급인은 보수할 곳을 지체 없이 보수하고 다시 알린다.'); }
  else { P(`① 수급인은 공사를 마치면 완료 사진과 함께 도급인에게 알리고, 도급인은 알림을 받은 날부터 ${num(c.confirmDays)}일 안에 현장을 확인한다.`);
  P('② 도급인이 그 기간 안에 미비점을 알리지 않으면 완료를 확인한 것으로 본다. 수급인은 완료 알림을 보낼 때 이 효과를 따로 분명히 알려야 한다.');
  P('③ 도급인이 미비점을 알리면 수급인은 지체 없이 보완하고 다시 알린다.'); }
  H('제16조 (하자 보수)'); if(PL) P(`완료 확인 후 ${num(c.defectM)}개월 안에 수급인이 시공한 배관·기기 설치 부분에서 누수·막힘 등 시공상 하자가 생기면 수급인은 무상으로 보수하고, 그 하자로 생긴 아래층·이웃의 손해도 제14조에 따라 배상한다. 도급인이 따로 산 기기의 제품 결함은 제조사 보증에 따른다.`); else P(`완료 확인 후 ${num(c.defectM)}개월 안에 철거 범위의 잔존물이나 수급인 작업으로 인한 손상${v2(c) ? '(제15조 제2항부터 제4항까지의 기준에 따른다)' : ''}이 발견되면, 수급인은 무상으로 보수한다. 별지 1에 마감 복구(상가 원상복구 등)가 있으면 그 부분의 하자 담보는 완료 후 1년으로 한다.`);
  H('제17조 (계약의 해제·해지)');
  P('① 도급인은 공사가 끝나기 전에는 언제든 계약을 해제할 수 있다. 이 경우 도급인은 이미 마친 공사의 대금과, 수급인이 이 계약을 위해 실제 쓴 비용(인력·장비 예약 취소비, 폐기물 차량 배차비 등)을 물어준다.');
  P(`② 착공 전 해제의 경우 제1항의 실비는 증빙으로 정산하되, 증빙이 어려우면 착공일 ${num(c.cancel.days)}일 전까지는 계약금액의 ${num(c.cancel.before)}%, 그 뒤는 ${num(c.cancel.after)}%로 한다. 수급인은 이를 뺀 계약금을 ${num(c.cancel.refund)}일 안에 돌려준다.`);
  P(`③ 다음 경우 상대방은 서면으로 ${num(c.noticeDays)}일 이상 기간을 정해 이행을 요구하고, 그래도 이행하지 않으면 계약을 해제·해지할 수 있다.`);
  L(['도급인이 대금을 지급하지 않거나 현장을 인도하지 않는 경우','수급인이 정당한 이유 없이 착공을 미루거나 공사를 중단한 경우']);
  P('④ 해제·해지 때는 이미 마친 부분을 함께 확인해 정산하고, 잘못한 쪽은 상대방의 실제 손해를 배상한다.');
  H('제18조 (청약철회 고지)'); P(`이 계약이 「방문판매 등에 관한 법률」의 방문판매 또는 전화권유판매에 해당하면, 도급인은 계약서를 받은 날부터 14일 안에 서면으로 청약을 철회할 수 있다. 철회의 요건과 효과는 그 법에 따른다. 철회 연락처: ${B_(supName(s))}, ${B_(s.addr)}, ${B_(s.phone)}.`);
  if(PL){ H('제19조 (철거 공사와의 책임 구분)');
    P(`① 이 계약은 설비공사만을 대상으로 한다. 이 현장의 철거공사는 ${c.link && c.linkNo ? `계약번호 ${B_(c.linkNo)}의 철거공사 계약` : '별도의 철거공사 계약 또는 도급인이 맡긴 다른 업체'}에 따르며, 각 공사의 책임은 각 계약서에 따른다.`);
    P('② 수급인은 착공 전에 철거가 끝난 상태(철거 때의 배관 차단·임시 마감 포함)를 확인해 사진으로 기록한다. 이 기록에서 발견된 철거 과정의 배관 손상은 철거 공사 쪽의 책임이며, 도급인이 그 보수를 수급인에게 맡기면 제11조에 따라 추가 공사로 정산한다.');
    P('③ 수급인은 착공 후 수급인이 손댄 배관·기기와 그 이음 부분에 대하여 책임진다.');
    P('④ 누수 등의 원인이 분명하지 않으면 당사자와 관련 업체가 함께 현장을 확인하고, 필요하면 누수 탐지 등 전문 업체의 확인 결과에 따라 원인을 준 쪽이 보수비와 확인 비용을 부담한다.');
    P('⑤ 도급인이 같은 현장에 다른 업체를 동시에 투입하려면 미리 수급인과 일정을 협의한다. 다른 업체가 준 손해는 수급인의 책임이 아니다.'); }
  else if(v3(c)){ H('제19조 (설비 공사와의 책임 구분)');
    P(`① 이 계약은 철거공사만을 대상으로 하며, 급배수·난방·가스·전기 설비의 이설·신설·교체·복구 공사(이하 "설비 공사")는 포함하지 않는다. 이 현장의 설비 공사: ${pw.who === 'sub' ? '수급인이 도급인과 별도의 설비공사 계약을 맺어 맡으며(설비 전문 업체에 하도급할 수 있다), 그 공사의 책임은 그 계약서에 따른다' : pw.who === 'us' ? `수급인이 소개한 설비 업체${pw.co ? `(${B_(pw.co)})` : ''}와 도급인이 별도의 설비공사 계약을 맺으며, 그 공사의 시공·하자·대금 책임은 그 계약서에 따라 설비 업체가 진다. 수급인은 그 계약의 당사자가 아니며 계약서 작성과 보관만 돕는다` : pw.who === 'none' ? '계획 없음' : `도급인이 선정한 업체${pw.co ? `(${B_(pw.co)})` : ''}가 시공하며, 그 업체의 시공에 대하여 수급인은 책임을 지지 않는다`}.`);
    P('② 수급인의 설비 관련 책임은 다음으로 한다. 1. 철거를 위한 차단과 임시 마감(배관 막음, 전선 절연 등)을 하고, 그 위치를 사진으로 기록해 도급인(설비 업체가 정해져 있으면 그 업체 포함)에게 공유한다. 2. 철거 범위 밖의 설비를 수급인의 과실로 손상하면 제14조에 따라 배상한다.');
    P('③ 제7조제3항의 착공 전 기록(누수 흔적, 배관 노후·부식, 계량기 위치 등)과 제2항의 차단·임시 마감 기록은 책임을 가리는 기준이 된다.');
    P('④ 설비 공사가 시작된 뒤 설비 업체가 손댄 배관·기기와 그 이음 부분에서 생긴 누수·막힘·가스 누출 등은 그 업체의 책임이며, 수급인은 수급인의 작업이 원인인 경우에만 책임진다.');
    P('⑤ 원인이 분명하지 않으면 당사자와 설비 업체가 함께 현장을 확인하고, 필요하면 누수 탐지 등 전문 업체의 확인 결과에 따라 원인을 준 쪽이 보수비와 확인 비용을 부담한다.');
    P('⑥ 철거와 설비 공사의 기간이 겹치면 도급인은 작업 순서와 구역을 미리 정해 양쪽에 알린다. 다른 업체가 준 손해는 수급인의 책임이 아니다.'); }
  else { H('제19조 (다른 공사와의 병행)'); P('도급인이 같은 현장에 다른 업체(설비·인테리어 등)를 동시에 투입하려면 미리 수급인과 일정을 협의한다. 다른 업체가 준 손해는 수급인의 책임이 아니다.'); }
  H('제20조 (분쟁 해결)'); P('① 당사자는 분쟁을 먼저 협의로 해결한다. 협의가 안 되면 건설분쟁조정위원회, 한국소비자원 등에 조정을 신청할 수 있다.'); P('② 소송은 민사소송법에 따른 관할 법원에 제기한다.');
  H('제21조 (기타)');
  P('① 계약금액이 1천만원을 넘으면 당사자는 인지세를 각각 절반씩 부담한다.');
  if(BR) P(`② 이 계약을 위해 수급인이 수집하는 개인정보는 성명·연락처·주소·생년월일로 한정하고, 계약 이행과 세금 신고에만 쓴다. ${hp.name}는 계약서 작성 지원과 보관을 위해 이를 처리한다.`); else P('② 이 계약을 위해 수집하는 개인정보는 성명·연락처·주소·생년월일로 한정하고, 계약 이행과 세금 신고에만 쓴다.');
  P('③ 전자서명으로 체결한 계약도 이 계약서와 같은 효력이 있다.');
  P('④ 이 계약서에 없는 사항은 민법과 관계 법령, 국토교통부 민간건설공사 표준도급계약서 일반조건에 따른다.');
  if(isSUB(c)){ H('제22조 (하도급)');
    P(`① 수급인은 이 공사의 전부 또는 일부를 설비 전문 업체${(c.vendor || {}).bizname ? `(${B_(c.vendor.bizname)})` : ''}에 하도급할 수 있으며, 도급인은 이 계약에 서명함으로써 이에 동의한다. 이 경우 제7조제6항의 서면 동의가 있는 것으로 본다.`);
    P('② 하도급을 주더라도 이 계약에 따른 시공·하자 보수·손해배상 책임은 수급인이 도급인에게 직접 진다. 도급인은 하도급 업체가 아니라 수급인에게 청구하면 된다.'); }
  if(BR){ H('제22조 (계약서 작성 지원자의 지위)');
    P(`① ${hp.name}${hp.bizno ? `(사업자등록번호 ${hp.bizno})` : ''}는 도급인에게 수급인을 소개하고 이 계약서의 작성을 돕고 서명된 계약서와 착공 전·후 기록을 보관할 뿐, 이 계약의 당사자가 아니다.`);
    P(`② 설비공사의 시공, 하자 보수, 손해배상, 대금의 수령과 환불 등 이 계약에 따른 의무와 책임은 수급인에게 있으며, ${hp.name}는 이를 보증하거나 대신하지 않는다.`);
    P(`③ 공사 대금은 제4조의 수급인 계좌로 직접 지급한다. ${hp.name}는 이 계약의 대금을 받거나 맡지 않는다.`);
    P(`④ ${hp.name}는 당사자 한쪽이 요청하면 보관 중인 계약서 사본과 기록을 제공한다. ${hp.name} 자신의 고의 또는 과실로 생긴 손해(서류 분실 등)는 ${hp.name}가 배상한다.`);
    P(`⑤ 수급인의 사업자등록·건설업 등록·가스시설시공업 등록·보험 가입은 수급인이 적은 내용과 제출한 서류에 따르며, 수급인은 그 내용이 사실임을 보증한다. ${hp.name}는 소개 전에 사업자등록 상태를 확인하지만 그 밖의 등록·시공 능력을 보증하지 않는다.`);
    P(`⑥ ${hp.name}는 수급인에게서 소개에 대한 대가를 받을 수 있다.`); }
  H('특약사항'); const sp = c.special.map(x => x.trim()).filter(Boolean); L(sp.length ? sp : ['________________________________','________________________________']);
  if(c.signedAt || opt.form){ H('도급인 확인 사항'); const cs = c.consents || {};
    B.push({t:'checks', items:[['all', '계약서 전체 내용을 읽고 이해했습니다.'], ...(v2(c) ? [['c3', `제3조③: 부가가치세는 ${c.vat === 'excl' ? '별도' : c.vat === 'incl' ? '합계에 포함' : '미적용'}이고, 계약 후 부가세를 이유로 금액을 빼거나 더하지 않는다는 안내를 받았습니다.`], ['c11', '제11조: 추가·변경 공사는 문자·카카오톡·서면으로 동의한 것만 대금에 더한다는 안내를 받았습니다.'], ['c15', `제4조④·제15조: 완료일에 완료확인서로 함께 확인하고, 보수할 곳이 있으면 그 보수비만 남기고 나머지 잔금을 지급하며, 알림 후 ${num(c.confirmDays)}일 안에 보수할 곳을 알리지 않으면 완료를 확인한 것으로 본다는 안내를 받았습니다.`]] : [['c15', `제15조②: 완료 알림 후 ${num(c.confirmDays)}일 안에 미비점을 알리지 않으면 완료를 확인한 것으로 본다는 내용을 따로 안내받았습니다.`]]), ['c18', '제18조: 방문판매 등에 해당하면 계약서를 받은 날부터 14일 안에 청약을 철회할 수 있다는 안내를 받았습니다.'], ['priv', '개인정보(성명·연락처·주소·생년월일)를 계약 체결·이행, 세금계산서·현금영수증 발급, 분쟁 대응 목적으로 수집·이용하고 계약 종료 후 5년간 보관하는 데 동의합니다(거부할 권리가 있으나 거부하면 계약 체결이 어렵다는 안내를 받음).']].map(([key, text]) => ({key, text, on:!!cs[key]}))}); }
  P('이 계약을 증명하기 위하여 계약서를 만들어 서명하고 각각 보관한다.'); P(`계약일: ${dateKo(c.date)}`);
  B.push({t:'signs', fill: opt.form ? fillKeys(c) : null, rows:[
    ['상호·성명', cname, `${B_(supName(s))} (대표 ${B_(s.rep)})`],
    [cl.kind === 'biz' ? '사업자등록번호' : '생년월일 / 사업자번호', cl.kind === 'biz' ? B_(cl.bizno) : B_(cl.birth), B_(s.bizno)],
    ['건설업 등록번호', '—', s.lic ? s.lic : (k.total >= 15e6 ? '________' : '해당 없음(1,500만원 미만)')],
    ['주소', B_(cl.addr), B_(s.addr)], ['연락처', B_(cl.phone), B_(s.phone)]], sigs:c.sigs, signedAt:c.signedAt});
  if(c.idv && c.idv.name) P(idvLine(c.idv), {small:true});
  B.push({t:'break'});
  H('별지 1. 공사 내역서'); P(`단가는 부가가치세 ${c.vat === 'incl' ? '포함' : c.vat === 'excl' ? '별도' : '미적용'} 기준이다.`, {small:true});
  const ir = c.items.map(it => [B_(it.name), it.desc || '', it.unit || '', String(it.qty || ''), it.price ? fmt(it.price) : '', fmt(num(it.qty) * num(it.price)), it.waste || '']);
  if(num(c.discount)) ir.push(['할인','','','','', '-' + fmt(c.discount), '']);
  ir.push(['합계','','','','', fmt(k.base), '']);
  T([.17,.25,.08,.08,.14,.17,.11], ['공종','세부 내용','단위','수량','단가(원)','금액(원)','폐기물'], ir.length > 1 ? ir : [['________','','','','','','']].concat(ir), {right:[3,4,5], fs:18, wide:true});
  P(`남기는 물건·설비: ${B_(c.keep)}`);
  H('별지 2. 착공 전 현장 확인표');
  const ck = c.check, Y = v => v ? '☑ 확인' : '☐ 미확인';
  T([.72,.28], ['확인 항목','결과'], [
    ['관리사무소 공사신고·입주민 동의 완료(도급인)', Y(ck.mgmt)], ['엘리베이터 사용 시간·차량 주차 위치 확인', Y(ck.elev)],
    ['비내력벽·확장 철거 포함 시 행위허가·신고 완료', Y(ck.wall)], ['사용승인 연도 확인(2008년 이전이면 석면 의심 자재 점검)', Y(ck.year)],
    ['기존 균열·누수 자국·파손 부위 촬영(공용부 포함)', Y(ck.photo)], ['전기·가스·수도 차단 위치와 남길 회로 확인', Y(ck.util)],
    ['남길 물건·설비 표시 확인', Y(ck.keep)], ['예상 폐기물량', ck.waste ? `${ck.waste}톤${num(ck.waste) >= 5 ? ' (건설폐기물 신고)' : ''}` : '____톤'],
    ['브레이커·콘크리트 절단기 5일 이상 사용 여부(특정공사 신고 확인)', Y(ck.breaker)], ['계약금액 1,500만원 이상 시 건설업 등록 확인', Y(ck.license)]]);
  if(v2(c)) doneSec('별지 3. 완료확인서');
  if(c.signedAt) P(`서명 일시: ${nowKo(c.signedAt)} · 서명자: ${B_(c.signer)} · 확인코드: ${c.hash || ''}`, {small:true});
  if((c.payments || []).some(p => num(p.amount) > 0)){ const ps = payState(c);
    H('입금 내역 (수급인 확인)');
    T([.19,.14,.21,.18,.28], ['입금일','구분','금액(원)','방법','입금자'], ps.list.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(p => [dateKo(p.date) || '-', PAY_KIND[p.kind] || '기타', fmt(num(p.amount)), p.method || '', p.payer || '']), {right:[2]});
    P(`받은 금액 ${fmt(ps.got)}원 · 남은 금액 ${fmt(ps.out)}원${ps.extra ? ` · 초과 입금 ${fmt(ps.extra)}원` : ''} (기준일 ${dateKo(ymd(new Date()))})`, {small:true}); }
  return B;
}

const cname = c => { const cl = clientOf(c); return (cl.kind === 'biz' ? cl.bizname : cl.name) || ''; };
const DONG_C = new Map(), dongOf = a => { const k = String(a || ''); let v = DONG_C.get(k); if(v === undefined){ v = dongOf0(k); if(DONG_C.size > 3000) DONG_C.clear(); DONG_C.set(k, v); } return v; };
const dongOf0 = a => { const m = String(a || '').match(/([가-힣][가-힣0-9]*(?:동|읍|면|리|가))(?=\s|$|\d|,)/g); return m ? m.find(x => !/^\d/.test(x)) || m[0] : (String(a || '').trim().split(/\s+/).slice(1,3).join(' ')); };
const autoTitle = c => { const n = cname(c), d = dongOf(c.site.addr), w = (c.items[0] && c.items[0].name) || (c.site.type + (isPL(c) ? ' 설비' : ' 철거'));
  return [n || '고객 미정', [d, w].filter(Boolean).join(' ')].filter(Boolean).join(' · '); };
const titleOf = c => (c.title || '').trim() || autoTitle(c);
return { blocks, calc, payState, supOf, clientOf, supName, DONE_CK, doneCalc, titleOf };
}

/** 계약서 본문 블록(계약서 앱 blocks(c, opt)와 같은 결과) */
export function contractBlocks(c: Record<string, unknown>, settings?: Record<string, unknown>, opt?: { only?: "done"; form?: boolean }): BodyBlock[] {
  return makeBody(settings).blocks(c, opt);
}
export function contractBodyKit(settings?: Record<string, unknown>) { return makeBody(settings); }
