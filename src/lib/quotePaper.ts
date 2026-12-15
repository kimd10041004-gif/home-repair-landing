/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-unused-vars */
// @ts-nocheck
/* 손님께 보내는 견적서 그림(이미지)을 계약서 앱 견적서 도구와 똑같이 그린다.
   makePaint 안의 코드는 견적서 도구가 실제로 실행하는 코드(/api/quote-sg2 결과)의 계산·그림 부분을 그대로 옮겼다(손대지 않음).
   필요한 카탈로그 값(유형 이름·면적 이름·증빙 문구)은 catalog.js와 같은 값을 적었다. */
const TYPES = {
  apt: {label:'아파트', areaLabel:'면적 (공급 평형)', groups:[]},
  oneroom: {label:'원룸', areaLabel:'면적 (전용 평)', groups:[]},
  officetel: {label:'오피스텔', areaLabel:'면적 (전용 평)', groups:[]},
  store: {label:'상가', areaLabel:'면적 (전용 평)', groups:[]},
};
const COMMON_GROUPS = [];
const PROOF = {tax:'전자세금계산서 발행', cash:'현금영수증 발행', card:'카드 결제 가능', none:'증빙 미발행'};
const PROOF_WHEN = {each:'대금 받을 때마다 발행', final:'잔금 입금 후 한 번에 발행', done:'작업 완료일 기준 발행'};

function makePaint(stampImg) {
function catalogFor(type){ return TYPES[type].groups.concat(COMMON_GROUPS); }
function findCat(type, key){
  for (const g of catalogFor(type)) for (const it of g.items) if (it[0] === key) return it;
  return null;
}
function toInt(s){ const n = parseInt(String(s == null ? '' : s).replace(/[^\d]/g,''), 10); return isFinite(n) ? n : 0; }
function toQty(s){ const n = parseFloat(String(s == null ? '' : s).replace(/[^\d.]/g,'')); return isFinite(n) ? n : 0; }
function fmt(n){ return Math.round(n).toLocaleString('ko-KR'); }
function hangul(n){
  n = Math.floor(Math.max(0, n));
  if (n === 0) return '영';
  const d = ['','일','이','삼','사','오','육','칠','팔','구'], small = ['','십','백','천'], big = ['','만','억','조'];
  let s = '', i = 0;
  while (n > 0){
    let chunk = n % 10000, c = '', k = 0;
    if (chunk){ while (chunk > 0){ const dig = chunk % 10; if (dig) c = d[dig] + small[k] + c; chunk = Math.floor(chunk/10); k++; } s = c + big[i] + s; }
    n = Math.floor(n/10000); i++;
  }
  return s;
}
function parseDate(s){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s||''); return m ? new Date(+m[1], +m[2]-1, +m[3]) : null; }
function fmtDate(s){ const dt = typeof s === 'string' ? parseDate(s) : s; if (!dt) return ''; return dt.getFullYear()+'. '+(dt.getMonth()+1)+'. '+dt.getDate()+'.'; }
function isoDate(dt){ return dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0'); }
function validity(q){
  const n = toInt(q.validDays), dt = parseDate(q.date);
  if (!n || !dt) return '';
  return fmtDate(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n)) + '까지 (' + n + '일)';
}
function lines(s){ return String(s||'').split('\n').map(t => t.replace(/^[\s\-·•*]+/,'').trim()).filter(Boolean); }
function compute(q){
  const rows = (q.items||[]).map(it => {
    const qty = toQty(it.qty), price = toInt(it.price);
    return {name:it.name||'', spec:it.spec||'', unit:it.unit||'', qty, price, amt:Math.round(qty*price),
      qtyStr: qty ? qty.toLocaleString('ko-KR',{maximumFractionDigits:2}) : ''};
  }).filter(r => r.name.trim() || r.amt);
  const sum = rows.reduce((a,r) => a + r.amt, 0);
  let disc = Math.min(toInt(q.discount), sum), net = sum - disc;
  if (q.roundDown){ const r = net % 10000; net -= r; disc += r; }
  const mode = q.vat || 'excl';
  let supply = net, vat = 0, total = net, ref = 0;
  if (mode === 'add'){ vat = Math.round(net * 0.1); total = net + vat; }
  else if (mode === 'incl'){ supply = Math.round(net / 1.1); vat = net - supply; total = net; }
  else if (mode === 'excl'){ ref = net + Math.round(net * 0.1); }
  const label = {excl:'부가세 별도', add:'부가세 포함', incl:'부가세 포함', none:'부가세 미적용'}[mode] || '';
  return {rows, sum, disc, net, supply, vat, total, ref, mode, label};
}
function stageAmounts(stages, total){
  const pcts = stages.map(s => toQty(s.pct));
  const sumPct = Math.round(pcts.reduce((a,b) => a + b, 0) * 100) / 100;
  if (sumPct === 100 && stages.length){
    const out = pcts.map(p => Math.floor(total * p / 100 / 1000) * 1000);
    out[out.length - 1] = total - out.slice(0, -1).reduce((a,b) => a + b, 0);
    return {amounts: out, sumPct};
  }
  return {amounts: pcts.map(p => Math.round(total * p / 100)), sumPct};
}
function wrapLines(ctx, text, maxW){
  const out = [];
  String(text == null ? '' : text).split('\n').forEach(par => {
    if (!par.trim()) return;
    let line = '';
    for (const tok of par.split(/(\s+)/)){
      if (!tok) continue;
      if (ctx.measureText(line + tok).width <= maxW){ line += tok; continue; }
      if (line.trim()){ out.push(line.trim()); line = ''; }
      if (/^\s+$/.test(tok)) continue;
      if (ctx.measureText(tok).width <= maxW){ line = tok; continue; }
      for (const ch of tok){
        if (line && ctx.measureText(line + ch).width > maxW){ out.push(line); line = ch; }
        else line += ch;
      }
    }
    if (line.trim()) out.push(line.trim());
  });
  return out;
}
/* ---------- 견적서 이미지 ---------- */
const C = {ink:'#1A1E23', muted:'#5A626C', faint:'#8D959E', rule:'#CDD3DA', tint:'#EEF1F5', accent:'#23384F',
  onAccent:'#FFFFFF', onAccentMuted:'rgba(255,255,255,0.74)', onAccentRule:'rgba(255,255,255,0.28)', brick:'#8E3B2C', red:'#B4412F'};
const SANS = '"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",sans-serif';
const F = (w,s) => w + ' ' + s + 'px ' + SANS;
const SERIF = (w,s) => w + ' ' + s + 'px "Noto Serif KR","Apple SD Gothic Neo","Noto Serif CJK KR",serif';
const W = 800;
const stampReady = b => !!(b.stamp && stampImg && stampImg.complete && stampImg.naturalWidth);

function paint(ctx, q, b, draw){
  const M = 44, CW = W - M*2, c = compute(q), T0 = TYPES[q.siteType] || TYPES.apt;
  ctx.textBaseline = 'middle';
  const T = (s, x, y, font, color, align, maxW) => {
    ctx.font = font; if (!draw) return;
    ctx.fillStyle = color || C.ink; ctx.textAlign = align || 'left';
    if (maxW) ctx.fillText(s, x, y, maxW); else ctx.fillText(s, x, y);
  };
  const R = (x,y,w,h,col) => { if (draw){ ctx.fillStyle = col; ctx.fillRect(x,y,w,h); } };
  const H = (x1,x2,y,col,lw) => R(x1, y - (lw||1)/2, x2 - x1, lw||1, col);
  const V = (x,y1,y2,col,lw) => R(x - (lw||1)/2, y1, lw||1, y2 - y1, col);
  const box = (x,y,w,h,col,lw) => { H(x,x+w,y,col,lw); H(x,x+w,y+h,col,lw); V(x,y,y+h,col,lw); V(x+w,y,y+h,col,lw); };
  const wrap = (s, font, maxW) => { ctx.font = font; return wrapLines(ctx, s, maxW); };
  const has = v => String(v == null ? '' : v).trim() !== '';

  let y = 34;
  T('견적번호  ' + (q.no || '-'), M, y, F(500,12), C.muted);
  T('견적일  ' + (fmtDate(q.date) || '-'), W - M, y, F(500,12), C.muted, 'right');
  if (q.sample) T('예시 견적 · 실제 견적이 아닙니다', W/2, y, F(700,12), C.red, 'center');
  y += 22;
  T('견 적 서', W/2, y + 26, SERIF(900,40), C.ink, 'center');
  y += 58;
  H(M, W-M, y, C.ink, 2.4); H(M, W-M, y + 5, C.ink, 0.8);
  y += 28;

  /* 수신 */
  const top = y, LW = 322, RX = M + LW + 22, RW = W - M - RX;
  let ly = top;
  const cname = (q.customer || '').trim() || '고객';
  T(cname + '  귀하', M, ly + 12, F(700,22), C.ink, 'left', LW);
  ly += 32; H(M, M + LW, ly, C.ink, 1.2); ly += 14;
  const biz = q.customerType === 'biz';
  const info = [['공사명', q.title], ['현장', q.site], biz ? ['사업자번호', q.custRegno] : null, biz ? ['대표자', q.custCeo] : null,
    ['연락처', q.phone], ['작업 일정', q.schedule], ['유효기간', validity(q)]].filter(r => r && has(r[1]));
  info.forEach(([k,v]) => {
    const ls = wrap(v, F(500,13.5), LW - 78);
    T(k, M, ly + 10, F(600,12.5), C.muted);
    ls.forEach((ln,i) => T(ln, M + 78, ly + 10 + i*20, F(500,13.5), C.ink));
    ly += ls.length*20 + 6;
  });
  ly += 6; T('아래와 같이 견적합니다.', M, ly + 10, F(500,13), C.muted); ly += 24;

  /* 공급자 */
  const rows = [['상호', b.name], ['대표자', b.ceo], ['사업자번호', b.regno], ['주소', b.addr], ['연락처', b.phone]]
    .filter(r => has(r[1]) || r[0] === '대표자');
  const SW = 28, LBW = 76, VX = RX + SW + LBW + 10, VW = RW - SW - LBW - 20;
  const hs = rows.map(([k,v]) => { const ln = wrap(v||'', F(500,13), k === '대표자' ? VW - 56 : VW); return {k, ln, h: Math.max(34, ln.length*19 + 15)}; });
  const boxH = hs.reduce((a,r) => a + r.h, 0);
  R(RX, top, SW, boxH, C.accent); R(RX + SW, top, LBW, boxH, C.tint);
  ['공','급','자'].forEach((ch,i) => T(ch, RX + SW/2, top + boxH/2 + (i-1)*20, F(700,13), C.onAccent, 'center'));
  let yy = top;
  hs.forEach((r,i) => {
    if (i > 0) H(RX + SW, RX + RW, yy, C.rule, 1);
    const cy = yy + r.h/2, off = (Math.max(r.ln.length,1) - 1) * 9.5;
    T(r.k, RX + SW + 12, cy, F(600,12.5), C.muted);
    r.ln.forEach((ln,j) => T(ln, VX, cy - off + j*19, F(500,13), C.ink));
    if (r.k === '대표자'){
      if (stampReady(b)){
        if (draw){
          const s = 60, ar = stampImg.naturalWidth / stampImg.naturalHeight;
          const w = ar >= 1 ? s : s*ar, h = ar >= 1 ? s/ar : s;
          ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.95;
          ctx.drawImage(stampImg, RX + RW - 38 - w/2, cy - h/2, w, h); ctx.restore();
        }
      } else T('(인)', RX + RW - 14, cy, F(500,13), C.faint, 'right');
    }
    yy += r.h;
  });
  V(RX + SW + LBW, top, top + boxH, C.rule, 1);
  box(RX, top, RW, boxH, C.ink, 1.2);
  y = Math.max(ly, top + boxH) + 22;

  /* 현장 정보 */
  const area = toQty(q.area);
  const cells = [
    ['현장 유형', T0.label + (q.siteType === 'store' && has(q.bizKind) ? ' · ' + q.bizKind.trim() : '')],
    ['면적', area ? area.toLocaleString('ko-KR',{maximumFractionDigits:1}) + '평 (' + T0.areaLabel.replace(/^면적 \(|\)$/g,'') + ')' : ''],
    ['층', q.floor], ['승강기', q.elevator], ['작업 시간', q.workTime], ['차량 주차', q.parking]
  ].filter(r => has(r[1]));
  if (cells.length){
    const per = 3, cw = CW / per, lbw = 66, ch = 34;
    T('현장 정보', M, y + 8, F(700,13), C.ink); y += 22;
    const nRows = Math.ceil(cells.length / per);
    H(M, W-M, y, C.ink, 1.2);
    for (let r = 0; r < nRows; r++){
      const ry = y + r*ch;
      for (let k = 0; k < per; k++){
        const cell = cells[r*per + k]; const cx = M + k*cw;
        if (!cell) continue;
        R(cx, ry + 0.6, lbw, ch - 1.2, C.tint);
        T(cell[0], cx + 10, ry + ch/2, F(600,12), C.muted);
        T(cell[1], cx + lbw + 10, ry + ch/2, F(500,13), C.ink, 'left', cw - lbw - 16);
        if (k > 0) V(cx, ry, ry + ch, C.rule, 1);
      }
      if (r < nRows - 1) H(M, W-M, ry + ch, C.rule, 1);
    }
    y += nRows*ch; H(M, W-M, y, C.ink, 1.2);
    y += 22;
  }

  /* 합계 띠 */
  const BH = 66;
  R(M, y, CW, BH, C.accent);
  T('합계금액', M + 20, y + 26, F(700,15), C.onAccent);
  T('(' + c.label + ')', M + 20, y + 45, F(500,11.5), C.onAccentMuted);
  const numStr = '₩' + fmt(c.total);
  ctx.font = F(700,25); const numW = ctx.measureText(numStr).width;
  T(numStr, W - M - 20, y + BH/2, F(700,25), C.onAccent, 'right');
  const hx = M + 128;
  V(hx - 14, y + 16, y + BH - 16, C.onAccentRule, 1);
  T('일금 ' + hangul(c.total) + '원정', hx, y + BH/2, F(600,16), C.onAccent, 'left', Math.max(80, W - M - 20 - numW - 24 - hx));
  y += BH + 22;

  /* 내역 표 */
  const cols = [
    {w:34, a:'center', h:'No'}, {w:150, a:'left', h:'품명'}, {w:236, a:'left', h:'규격 · 내용'},
    {w:52, a:'right', h:'수량'}, {w:44, a:'center', h:'단위'}, {w:92, a:'right', h:'단가'}, {w:104, a:'right', h:'금액'}];
  let cx = M; cols.forEach(cl => { cl.x = cx; cx += cl.w; });
  const at = cl => cl.a === 'left' ? cl.x + 8 : cl.a === 'right' ? cl.x + cl.w - 8 : cl.x + cl.w/2;
  R(M, y, CW, 34, C.tint); H(M, W-M, y, C.ink, 1.6);
  cols.forEach(cl => T(cl.h, cl.a === 'left' ? cl.x + 8 : cl.x + cl.w/2, y + 17, F(600,12.5), C.ink, cl.a === 'left' ? 'left' : 'center'));
  y += 34; H(M, W-M, y, C.ink, 0.8);
  if (!c.rows.length){ T('견적 항목이 없습니다.', W/2, y + 22, F(500,13), C.faint, 'center'); y += 44; }
  c.rows.forEach((it,i) => {
    const nl = wrap(it.name, F(600,13.5), cols[1].w - 16), sl = wrap(it.spec, F(400,12.5), cols[2].w - 16);
    const n = Math.max(nl.length, sl.length, 1), rh = n*19 + 20, ty = y + 19.5;
    T(String(i+1), at(cols[0]), ty, F(500,12.5), C.muted, 'center');
    nl.forEach((l,j) => T(l, at(cols[1]), ty + j*19, F(600,13.5), C.ink));
    sl.forEach((l,j) => T(l, at(cols[2]), ty + j*19, F(400,12.5), C.muted));
    T(it.qtyStr, at(cols[3]), ty, F(500,13), C.ink, 'right');
    T(it.unit, at(cols[4]), ty, F(500,13), C.ink, 'center');
    T(it.price ? fmt(it.price) : (it.amt ? '' : '별도 협의'), at(cols[5]), ty, F(500, it.price ? 13 : 12), it.price ? C.ink : C.faint, 'right');
    T(it.amt ? fmt(it.amt) : '-', at(cols[6]), ty, F(600,13.5), C.ink, 'right');
    y += rh;
    if (i < c.rows.length - 1) H(M, W-M, y, C.rule, 1);
  });
  H(M, W-M, y, C.ink, 1.6);
  y += 16;

  /* 금액 계산 */
  const TX = W - M - 300; let ty2 = y;
  const trows = [];
  if (c.mode === 'incl'){
    trows.push(['항목 합계 (부가세 포함)', fmt(c.sum)]);
    if (c.disc > 0) trows.push(['할인 · 단수정리', '− ' + fmt(c.disc)]);
    trows.push(['공급가액', fmt(c.supply)], ['부가세 (10%)', fmt(c.vat)]);
  } else {
    trows.push([c.mode === 'none' ? '항목 합계' : '공급가액 (항목 합계)', fmt(c.sum)]);
    if (c.disc > 0) trows.push(['할인 · 단수정리', '− ' + fmt(c.disc)]);
    if (c.mode === 'add'){ if (c.disc > 0) trows.push(['공급가액', fmt(c.supply)]); trows.push(['부가세 (10%)', fmt(c.vat)]); }
  }
  let ly2 = y;
  const notes = [];
  if (c.mode === 'excl'){ notes.push('※ 부가세(VAT) 별도'); notes.push('부가세 포함 시 ₩' + fmt(c.ref)); }
  if (c.mode === 'none') notes.push('※ 부가세 미적용');
  notes.forEach((n,i) => { T(n, M, ly2 + 13, F(i === 0 ? 600 : 500, i === 0 ? 12.5 : 12.5), i === 0 ? C.ink : C.muted); ly2 += 22; });
  trows.forEach(([k,v]) => { T(k, TX, ty2 + 13, F(500,13), C.muted); T(v, W - M, ty2 + 13, F(500,13.5), C.ink, 'right'); ty2 += 26; });
  ty2 += 4; H(TX, W - M, ty2, C.ink, 1.2); ty2 += 4;
  T('총 합계', TX, ty2 + 17, F(700,15), C.ink); T('₩' + fmt(c.total), W - M, ty2 + 17, F(700,17), C.ink, 'right');
  y = Math.max(ty2 + 34, ly2) + 24;

  /* 포함 / 별도 */
  const groups = [];
  const inc = lines(q.include), exc = lines(q.exclude);
  if (inc.length) groups.push({t:'포함 사항', col:C.accent, l:inc});
  if (exc.length) groups.push({t:'별도 · 제외 사항', col:C.brick, l:exc});
  if (groups.length){
    const gap = 16, gw = groups.length === 2 ? (CW - gap)/2 : CW;
    let maxH = 0;
    groups.forEach((g,gi) => {
      const gx = M + gi*(gw + gap); let gy = y;
      ctx.font = F(700,12.5); const tw = ctx.measureText(g.t).width + 24;
      R(gx, gy, tw, 26, g.col); T(g.t, gx + 12, gy + 13, F(700,12.5), '#FFFFFF');
      gy += 26; const start = gy; gy += 10;
      g.l.forEach(item => {
        const ls = wrap(item, F(500,13), gw - 38);
        R(gx + 14, gy + 8, 4, 4, g.col);
        ls.forEach((l,j) => T(l, gx + 26, gy + 10 + j*20, F(500,13), C.ink));
        gy += ls.length*20 + 4;
      });
      gy += 8;
      box(gx, start, gw, gy - start, C.rule, 1); H(gx, gx + gw, start, g.col, 1.6);
      maxH = Math.max(maxH, gy - y);
    });
    y += maxH + 22;
  }

  /* 결제 · 증빙 */
  const st = (q.stages || []).filter(s => has(s.name) || toQty(s.pct));
  const amts = stageAmounts(st, c.total).amounts;
  const LBL = 100, VXp = M + LBL + 14, VWp = CW - LBL - 22;
  const prow = [];
  if (st.length) prow.push({k:'결제 일정', stages:true});
  const proofLines = [];
  if (q.proof){
    let p = PROOF[q.proof] || '';
    if ((q.proof === 'tax' || q.proof === 'cash') && PROOF_WHEN[q.proofWhen]) p += ' · ' + PROOF_WHEN[q.proofWhen];
    proofLines.push(p);
    if (q.proof === 'tax' && biz){
      const r2 = [has(q.custRegno) ? '공급받는자 ' + q.custRegno.trim() : '', has(q.custEmail) ? '수신 ' + q.custEmail.trim() : ''].filter(Boolean).join('   ');
      if (r2) proofLines.push(r2);
    }
  }
  if (proofLines.length) prow.push({k:'증빙', v:proofLines.join('\n')});
  if (has(q.account)) prow.push({k:'입금 계좌', v:q.account});
  if (has(q.remarks)) prow.push({k:'특기 사항', v:q.remarks});
  if (prow.length){
    H(M, W-M, y, C.ink, 1.2);
    prow.forEach((r,i) => {
      let rh, draws;
      if (r.stages){
        const lh = 24; rh = Math.max(36, st.length*lh + 14);
        draws = () => st.forEach((s,j) => {
          const sy = y + 7 + j*lh + lh/2;
          T(s.name || '-', VXp, sy, F(600,13), C.ink, 'left', 90);
          T(toQty(s.pct) ? toQty(s.pct) + '%' : '', VXp + 120, sy, F(500,13), C.muted, 'right');
          T('₩' + fmt(amts[j] || 0), VXp + 260, sy, F(600,13.5), C.ink, 'right');
          T(s.when || '', VXp + 284, sy, F(500,13), C.muted, 'left', VWp - 284);
        });
      } else {
        const ls = wrap(r.v, F(500,13), VWp);
        rh = Math.max(36, ls.length*20 + 16);
        draws = () => ls.forEach((l,j) => T(l, VXp, y + rh/2 - (ls.length - 1)*10 + j*20, F(500,13), C.ink));
      }
      const last = i === prow.length - 1;
      R(M, y + 0.6, LBL, rh - 1.2, C.tint);
      T(r.k, M + 12, y + rh/2, F(600,12.5), C.muted);
      draws();
      y += rh; H(M, W-M, y, last ? C.ink : C.rule, last ? 1.2 : 1);
    });
    if (st.length && c.mode === 'excl'){ y += 16; T('※ 결제 금액은 부가세 별도 기준입니다.', M, y, F(500,12), C.muted); y += 4; }
    y += 30;
  }

  /* 맺음 */
  T('위와 같이 견적합니다.', W/2, y + 10, F(500,14), C.ink, 'center'); y += 28;
  if (q.date){ T(fmtDate(q.date), W/2, y + 10, F(500,13), C.muted, 'center'); y += 28; }
  const sign = [b.name, b.ceo ? '대표  ' + b.ceo : ''].filter(has).join('     ');
  if (sign){ ctx.font = F(700,17); const tw = ctx.measureText(sign).width; const bw = 130, bh = 52, gap = 18; const sx = W/2 - (tw + gap + bw)/2, by = y + 6, bx = sx + tw + gap; T(sign, sx, by + bh/2, F(700,17), C.ink, 'left'); box(bx, by, bw, bh, C.ink, 1); const sg = (q.approval && Array.isArray(q.approval.sig)) ? q.approval.sig.map(s => String(s).split(',').map(Number).filter(n => isFinite(n))).filter(a => a.length >= 2) : []; if (sg.length){ if (draw){ let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; sg.forEach(a => { for (let k = 0; k + 1 < a.length; k += 2){ x0 = Math.min(x0, a[k]); x1 = Math.max(x1, a[k]); y0 = Math.min(y0, a[k+1]); y1 = Math.max(y1, a[k+1]); } }); const sw = Math.max(1, x1 - x0), sh = Math.max(1, y1 - y0), sc = Math.min((bw - 16) / sw, (bh - 10) / sh); const ox = bx + (bw - sw*sc)/2, oy = by + (bh - sh*sc)/2; ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; sg.forEach(a => { ctx.beginPath(); for (let k = 0; k + 1 < a.length; k += 2){ const px = ox + (a[k] - x0)*sc, py = oy + (a[k+1] - y0)*sc; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); } if (a.length === 2) ctx.lineTo(ox + (a[0] - x0)*sc + 0.6, oy + (a[1] - y0)*sc); ctx.stroke(); }); ctx.restore(); } } else T('서명', bx + bw/2, by + bh/2, F(500,12), C.faint, 'center'); y += bh + 28; }
  const contact = [b.kakao ? '카카오톡 ' + b.kakao : '', b.phone ? '전화 ' + b.phone : ''].filter(Boolean).join('   ·   ');
  if (contact){ H(M, W-M, y, C.rule, 1); y += 22; T('문의  ' + contact, W/2, y, F(500,12.5), C.muted, 'center'); y += 14; }
  return Math.ceil(y + 32);
}

return { paint, W, compute };
}

export type QuoteBiz = { name?: string; ceo?: string; regno?: string; phone?: string; addr?: string; kakao?: string; stamp?: string };

/** 견적서를 캔버스에 그려 PNG Blob으로(견적서 도구 renderNow와 같은 크기·배율) */
export async function renderQuotePng(q: Record<string, unknown>, b: QuoteBiz): Promise<Blob> {
  // 글꼴: 견적서 도구와 같은 IBM Plex Sans KR·Noto Serif KR(화면에 이미 불러 둠). 3초 넘으면 있는 글꼴로
  if (document.fonts?.load) {
    const jobs = [400, 500, 600, 700].map((w) => document.fonts.load(`${w} 16px "IBM Plex Sans KR"`, JSON.stringify(q) + JSON.stringify(b)));
    jobs.push(document.fonts.load('900 40px "Noto Serif KR"', "견 적 서"));
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 3000))]);
  }
  let stamp = null;
  if (b.stamp) { const img = new Image(); img.src = b.stamp; try { await img.decode(); stamp = img; } catch { stamp = null; } }
  const { paint, W } = makePaint(stamp);
  const measure = document.createElement("canvas").getContext("2d");
  const H = paint(measure, q, b, false);
  const S = Math.min(2, Math.sqrt(16000000 / (W * H)));
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * S); cv.height = Math.round(H * S);
  const ctx = cv.getContext("2d");
  ctx.scale(S, S); ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, W, H);
  paint(ctx, q, b, true);
  return await new Promise((res, rej) => cv.toBlob((bl) => (bl ? res(bl) : rej(new Error("이미지를 만들지 못했어요."))), "image/png"));
}
/** 계약서 앱 설정(사장님 설정) → 견적서 도구 공급자 정보(bizFromSettings와 같음) */
export function bizFromSettings(st: Record<string, unknown> | null | undefined): QuoteBiz {
  const b: Record<string, string> = { name: "다다철거", ceo: "", regno: "", phone: "", addr: "", kakao: "", stamp: "" };
  const MAP: Record<string, string> = { name: "name", ceo: "rep", regno: "bizno", phone: "phone", addr: "addr", kakao: "kakao", stamp: "stamp" };
  if (!st) return b;
  for (const k in MAP) { const v = st[MAP[k]]; if (v != null && v !== "") b[k] = String(v); }
  return b;
}

const FONT_CSS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Noto+Serif+KR:wght@700;900&display=swap";
/** 견적서 도구와 같은 글꼴을 화면에 불러 둔다(그림 그리기 전에) */
export function ensureQuoteFonts() {
  if (typeof document === "undefined" || document.querySelector(`link[href="${FONT_CSS}"]`)) return;
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l);
}
const TYPE_LABEL: Record<string, string> = { apt: "아파트", oneroom: "원룸", officetel: "오피스텔", store: "상가" };
/** 그림 파일 이름(견적서 도구 fileName과 같음): 견적서_아파트_김민수_20261215.png */
export function quoteFileName(q: { siteType?: string; customer?: string; date?: string }): string {
  const who = String(q.customer ?? "").trim().replace(/[\\/:*?"<>|\s]+/g, "") || "고객";
  const t = new Date();
  const today = `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, "0")}${String(t.getDate()).padStart(2, "0")}`;
  const d = (q.date || "").replace(/-/g, "") || today;
  return `견적서_${TYPE_LABEL[q.siteType ?? ""] ?? "아파트"}_${who}_${d}.png`;
}
/** 그림 저장(내려받기) */
export function saveQuoteImage(blob: Blob, file: string) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/** 카톡으로 보내기(휴대폰 공유 창). 안 되면 저장하고 false */
export async function shareQuoteImage(blob: Blob, file: string, bizName?: string): Promise<"shared" | "cancel" | "saved"> {
  const f = new File([blob], file, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [f] })) {
    try { await nav.share({ files: [f], title: "견적서", text: `${(bizName || "").trim() || "다다철거"} 견적서입니다.` }); return "shared"; }
    catch (e) { if (e instanceof Error && e.name === "AbortError") return "cancel"; }
  }
  saveQuoteImage(blob, file);
  return "saved";
}
/** 그림 복사(PC 카톡 대화창에 붙여넣기) */
export async function copyQuoteImage(blob: Blob): Promise<boolean> {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") return false;
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch { return false; }
}
