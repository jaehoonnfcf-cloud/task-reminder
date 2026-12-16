// 현황판 > 💰 신규대출 취급 현황 (월 단위 · 본점/지점 × 신규취급·상환 건수·금액, 월말잔액, 연 누계) + 📄 연간 보고서
// 저장 단위: 금액 백만원, 건수 건 (perf_orig_m: month = 그 달 1일 / perf_year.orig_hq_t·orig_br_t = 연 취급 목표). 입력은 현황판 입력 권한자, 조회는 팀원 전체.
// 상환액은 잔액 기준으로 계산한다: 상환 = 신규 취급액 + 전월말 잔액 − 이번 달말 잔액 (일부·분할상환 포함, 실제로 줄어든 대출금).
//  - 월말잔액(hq_bal·br_bal)을 입력하지 않은 달은 그 달 마지막 일별 실적(perf_daily)의 여신잔액을 대신 쓴다.
//  - 1월 계산에는 전년 12월말 잔액이 필요하다(전년 12월 줄에 잔액만 입력).
//  - hq_ramt·br_ramt 는 엑셀 상환 집계의 '상환된 대출의 취급금액' — 실제 상환액이 아니라 참고로만 보여준다.
// 의존: perf.js (perfYears, perfRows, pfNice, renderPerf, loadPerf), appraisal.js (apPreview — 보고서 인쇄), index.html ($, esc, sb, me, canPerf, toast, kstToday)
let perfOrig = [], pfoYear = null, pfoTable = false;
const PFO_HQ = '#0f8f63', PFO_BR = '#7bd3b0', PFO_RHQ = '#b4541a', PFO_RBR = '#f0b48c', PFO_CUM = '#16181d';   // 신규: 청록 계열 · 상환: 주황 계열 (진한 색 = 본점)
const PFO_F = ['hq_n', 'hq_amt', 'hq_rn', 'hq_ramt', 'br_n', 'br_amt', 'br_rn', 'br_ramt', 'hq_bal', 'br_bal'];   // 입력 칸 순서 (엑셀 붙여넣기도 이 순서)
const PFO_AMT = new Set(['hq_amt', 'hq_ramt', 'br_amt', 'br_ramt']);   // 비우면 0, 나머지(건수·잔액)는 비우면 미입력(null)
const PFO_FLOW = PFO_F.slice(0, 8);
const PFO_CNT = new Set(['hq_n', 'hq_rn', 'br_n', 'br_rn']);
const pfoMonth = (y, m) => `${y}-${String(m).padStart(2, '0')}-01`;
const pfoE = (n, dec = 1) => `${(Number(n) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: dec })}억원`;
const pfoM = (n) => Number(n || 0).toLocaleString('ko-KR');
const pfoNum = (s) => { const d = String(s ?? '').replace(/[^0-9]/g, ''); return d ? Number(d) : null; };
const pfoComma = (s) => { const d = String(s ?? '').replace(/[^0-9]/g, ''); return d ? Number(d).toLocaleString('ko-KR') : ''; };
const pfoCnt = (n) => n === null || n === undefined ? '-' : `${pfoM(n)}건`;

async function loadOrig(){
  const r = await sb.from('perf_orig_m').select('*').order('month', { ascending: true });
  if (r.error){ console.warn('신규취급 불러오기 실패', r.error.message); return; }
  perfOrig = r.data || [];
}
// 건수 합: 입력된 달만 더하고, 하나도 없으면 null
const pfoCSum = (arr) => { const v = arr.filter(x => x !== null && x !== undefined); return v.length ? v.reduce((s, x) => s + Number(x), 0) : null; };
const pfoNN = (x) => x === null || x === undefined ? null : Number(x);
const pfoHasFlow = (r) => !!r && PFO_FLOW.some(k => PFO_AMT.has(k) ? Number(r[k] || 0) > 0 : r[k] !== null && r[k] !== undefined);
// 그 달 월말잔액: 입력값 우선, 없으면 그 달 마지막 일별 실적의 여신잔액
function pfoBal(month){
  const r = perfOrig.find(x => x.month === month);
  if (r && (pfoNN(r.hq_bal) !== null || pfoNN(r.br_bal) !== null)) return { hq: pfoNN(r.hq_bal), br: pfoNN(r.br_bal), src: 'in' };
  const ym = month.slice(0, 7), d = (typeof perfRows !== 'undefined' ? perfRows : []).filter(x => x.base_date.slice(0, 7) === ym).pop();
  return d ? { hq: Number(d.loan_hq), br: Number(d.loan_br), src: 'daily', date: d.base_date } : { hq: null, br: null, src: null };
}
// 한 해의 월별 값·누계·합계
function pfoYearData(year){
  const map = new Map(perfOrig.map(r => [r.month, r]));
  const pe = pfoBal(pfoMonth(year - 1, 12));   // 전년말 잔액
  let cum = 0, rcum = 0, last = -1, pb = pe;
  const rows = Array.from({ length: 12 }, (_, i) => {
    const r = map.get(pfoMonth(year, i + 1)), v = (k) => r ? Number(r[k] || 0) : 0, c = (k) => r ? pfoNN(r[k]) : null, has = pfoHasFlow(r), b = pfoBal(pfoMonth(year, i + 1));
    const o = { i, m: i + 1, has, memo: r && r.memo, hq: v('hq_amt'), br: v('br_amt'), xhq: v('hq_ramt'), xbr: v('br_ramt'), hqN: c('hq_n'), brN: c('br_n'), rhqN: c('hq_rn'), rbrN: c('br_rn'), bhq: b.hq, bbr: b.br, bsrc: b.src, bdate: b.date, pbhq: pb.hq, pbbr: pb.br };
    o.tot = o.hq + o.br; o.xtot = o.xhq + o.xbr; o.n = pfoCSum([o.hqN, o.brN]); o.rn = pfoCSum([o.rhqN, o.rbrN]);
    o.btot = o.bhq !== null && o.bbr !== null ? o.bhq + o.bbr : null; o.pbtot = o.pbhq !== null && o.pbbr !== null ? o.pbhq + o.pbbr : null;
    // 잔액 기준 상환 = 신규 + 전월말 잔액 − 월말잔액 (그 달 신규가 입력돼 있고 두 잔액이 다 있을 때만)
    o.rhq = has && o.bhq !== null && o.pbhq !== null ? o.hq + o.pbhq - o.bhq : null;
    o.rbr = has && o.bbr !== null && o.pbbr !== null ? o.br + o.pbbr - o.bbr : null;
    o.rtot = o.rhq !== null && o.rbr !== null ? o.rhq + o.rbr : null;
    o.dtot = o.btot !== null && o.pbtot !== null ? o.btot - o.pbtot : null;
    cum += o.tot; if (o.rtot !== null) rcum += o.rtot; o.cum = cum; o.rcum = rcum; if (has) last = i;
    pb = b; return o;
  });
  const upto = rows.slice(0, last + 1), sum = (k) => upto.reduce((s, r) => s + r[k], 0), csum = (k) => pfoCSum(upto.map(r => r[k])), nsum = (k) => pfoCSum(upto.map(r => r[k]));
  const lb = [...upto].reverse().find(r => r.btot !== null);   // 가장 최근 월말잔액
  const Y = perfYears[year] || {}, tHq = pfoNN(Y.orig_hq_t), tBr = pfoNN(Y.orig_br_t);
  return { year, rows, last, count: rows.filter(r => r.has).length,
    hq: sum('hq'), br: sum('br'), xhq: sum('xhq'), xbr: sum('xbr'), hqN: csum('hqN'), brN: csum('brN'), rhqN: csum('rhqN'), rbrN: csum('rbrN'),
    rhq: nsum('rhq'), rbr: nsum('rbr'), repMiss: upto.filter(r => r.has && r.rtot === null).map(r => r.m),
    peHq: pe.hq, peBr: pe.br, pe: pe.hq !== null && pe.br !== null ? pe.hq + pe.br : null, lb,
    noCnt: upto.some(r => r.has && (r.hqN === null || r.brN === null || r.rhqN === null || r.rbrN === null)),
    tHq, tBr, tgt: tHq !== null && tBr !== null ? tHq + tBr : (tHq ?? tBr) };
}
const pfoSg = (x, unit = pfoE) => x === null ? '-' : `<span class="${x >= 0 ? 'gd' : 'bd'}">${x >= 0 ? '+' : '▲'}${unit(Math.abs(x))}</span>`;

function pfOrigHtml(){
  if (!pfoYear) pfoYear = +kstToday().slice(0, 4);
  const adm = canPerf(), D = pfoYearData(pfoYear), P = pfoYearData(pfoYear - 1), tot = D.hq + D.br, rtot = pfoCSum([D.rhq, D.rbr]);
  const chip = (l, v) => `<div class="pfchip"><span>${l}</span><b>${v}</b></div>`, nb = (n) => n === null ? '' : ` <em class="pfem">${pfoM(n)}건</em>`;
  let chips = '';
  if (!D.count){
    chips = `<div class="pfsub" style="font-size:13px;line-height:1.6">${adm ? `${pfoYear}년 월별 취급·상환 실적이 아직 없어요. “＋ 월간 입력”으로 한 달씩 넣거나, “📋 전체 입력”에서 한 해를 표로 입력할 수 있어요.` : '아직 입력된 실적이 없어요. 담당자가 입력하면 여기에 표시돼요.'}</div>`;
  } else {
    const lastR = D.rows[D.last], prevR = D.last > 0 ? D.rows[D.last - 1] : null;
    chips += chip(`${pfoYear}년 신규 누계 <em class="pfem">${D.count}개월</em>`, pfoE(tot) + nb(pfoCSum([D.hqN, D.brN])))
      + chip('본점', `<span style="color:${PFO_HQ}">${pfoE(D.hq)}</span>${nb(D.hqN)}`) + chip('지점', pfoE(D.br) + nb(D.brN));
    if (D.tgt) chips += chip(`연 목표 ${pfoE(D.tgt, 0)}`, `<span class="${tot >= D.tgt ? 'gd' : 'tg'}">${(tot / D.tgt * 100).toFixed(1)}%</span>`);
    chips += chip(`상환 누계 <em class="pfem">잔액기준</em>`, rtot === null ? '<span class="fl">월말잔액 필요</span>' : `<span style="color:${PFO_RHQ}">${pfoE(rtot)}</span>${nb(pfoCSum([D.rhqN, D.rbrN]))}`);
    if (D.lb) chips += chip(`여신잔액 <em class="pfem">${D.lb.m}월말${D.lb.bsrc === 'daily' ? ` (${+D.lb.bdate.slice(5, 7)}/${+D.lb.bdate.slice(8, 10)})` : ''}</em>`, `${pfoE(D.lb.btot)}${D.pe !== null ? ` ${pfoSg(D.lb.btot - D.pe)}` : ''}`);
    chips += chip(`최근 월 <em class="pfem">${lastR.m}월 신규</em>`, `${pfoE(lastR.tot)}${prevR && prevR.has ? ` <span class="${lastR.tot - prevR.tot >= 0 ? 'gd' : 'bd'}">(${lastR.tot - prevR.tot >= 0 ? '+' : '▲'}${pfoE(Math.abs(lastR.tot - prevR.tot))})</span>` : ''}`);
    if (P.count){ const pc = P.rows[D.last].cum, df = D.rows[D.last].cum - pc; chips += chip(`${pfoYear - 1}년 ${D.last + 1}월까지`, `${pfoSg(df)} <em class="pfem">(${pfoE(pc)})</em>`); }
  }
  const cell = (amt, n, has) => has && amt !== null ? `${pfoE(amt)}${n !== null ? `<br><small class="muted">${pfoM(n)}건</small>` : ''}` : '-';
  const mrows = D.rows.map(r => `<tr><td class="l">${r.m}월</td><td>${cell(r.hq, r.hqN, r.has)}</td><td>${cell(r.br, r.brN, r.has)}</td><td><b>${cell(r.tot, r.n, r.has)}</b></td><td>${cell(r.rtot, r.rn, r.has)}</td><td>${r.btot !== null ? pfoE(r.btot) + (r.bsrc === 'daily' ? '<small class="muted">*</small>' : '') : '-'}</td><td>${pfoSg(r.dtot)}</td><td>${r.has || r.i < D.last ? pfoE(r.cum) : '-'}</td></tr>`).join('');
  const tbl = pfoTable ? `<div class="pfm"><table class="pft" style="min-width:640px"><thead><tr><th>월</th><th>신규 본점</th><th>신규 지점</th><th>신규 합계</th><th>상환 (잔액기준)</th><th>월말 여신잔액</th><th>잔액 증감</th><th>신규 누계</th></tr></thead><tbody>${mrows}</tbody></table></div>
    <div class="pfnote">※ 상환 = 신규 취급액 + 전월말 잔액 − 월말잔액 (일부·분할상환 포함). * 표시는 월말잔액을 입력하지 않아 그 달 마지막 일별 실적의 여신잔액을 쓴 달이에요. 본점·지점별로 나눠 보려면 “📄 연간 보고서”를 눌러주세요.${D.noCnt ? ' 건수가 비어 있는 달은 건수 합계에서 빠져요.' : ''}</div>` : '';
  const warn = D.count && D.repMiss.length ? `<div class="pfnote" style="margin-top:8px">⚠ ${D.repMiss.map(m => m + '월').join('·')}은 월말잔액(또는 ${D.repMiss[0] === 1 ? `${pfoYear - 1}년 12월말 잔액` : '전월말 잔액'})이 없어 상환액을 계산하지 못했어요.${adm ? ' “📋 전체 입력”의 월말잔액 칸에 넣어주세요.' : ''}</div>` : '';
  return `<div class="pfcard" id="pfoCard" style="margin-top:14px">
    <div class="pfh"><b>💰 신규대출 취급 현황</b><span class="pftag">${pfoYear}년</span><span class="m" style="color:var(--muted);font-size:13px">단위: 억원 · 월 단위</span><span class="sp"></span>
      <span class="pfnav"><button data-po="prev" title="이전 연도">◀</button><button data-po="next" title="다음 연도">▶</button></span>${adm ? '<button class="btn small primary" data-po="month">＋ 월간 입력</button><button class="btn small" data-po="all">📋 전체 입력</button>' : ''}${D.count ? '<button class="btn small" data-po="report">📄 연간 보고서</button>' : ''}</div>
    <div class="pfchips">${chips}</div>${warn}
    ${D.count ? `<div class="pfolegend"><span><i style="background:${PFO_HQ}"></i>신규 본점</span><span><i style="background:${PFO_BR}"></i>신규 지점</span><span><i style="background:${PFO_RHQ}"></i>상환 본점</span><span><i style="background:${PFO_RBR}"></i>상환 지점</span><span><i class="ln" style="background:${PFO_CUM}"></i>신규 누계</span><span><i class="ln" style="background:${PFO_RHQ}"></i>상환 누계</span>${D.tgt ? '<span><i class="ln dash"></i>연 목표</span>' : ''}${P.count ? '<span><i class="ln" style="background:#b9bfcc"></i>전년 신규 누계</span>' : ''}</div>` : ''}
    <div id="pfoChart" class="pfd-chart" style="min-height:${D.count ? 320 : 0}px"></div>
    ${D.count ? `<div style="margin-top:6px"><button class="btn small" data-po="table" style="min-height:30px;padding:3px 12px;font-size:12.5px">${pfoTable ? '표 닫기' : '표로 보기'}</button></div>${tbl}` : ''}</div>`;
}

// 월별 막대(신규·상환 각각 본점+지점 쌓기, 나란히) + 아래에 연 누계 선(신규·상환, 연 목표선, 전년 신규 누계 옅은 선). 두 차트가 같은 가로축(월)을 쓴다
function pfOrigDraw(){
  const box = $('pfoChart'); if (!box) return;
  const D = pfoYearData(pfoYear); if (!D.count){ box.innerHTML = ''; return; }
  const P = pfoYearData(pfoYear - 1), W = Math.max(300, box.clientWidth || 700), n = 12, l = 54, r = 16, t = 14, b = 24, H1 = W < 520 ? 150 : 170, gap = 34, H2 = W < 520 ? 130 : 150, H = t + H1 + gap + H2 + b;
  const slot = (W - l - r) / n, x0 = (i) => l + slot * (i + .5), bw = Math.max(3, Math.min(26, slot * .34)), gp = Math.max(1, slot * .03);
  const mx1 = Math.max(...D.rows.map(q => Math.max(q.tot, q.rhq !== null ? Math.max(0, q.rhq) + Math.max(0, q.rbr || 0) : 0)), 1), n1 = pfNice(0, mx1 * 1.08, 3), y1 = (v) => t + H1 * (1 - v / n1.b);
  const cumMax = Math.max(D.rows[11].cum, D.rows[11].rcum, D.tgt || 0, P.count ? P.rows[11].cum : 0, 1), n2 = pfNice(0, cumMax * 1.06, 3), top2 = t + H1 + gap, y2 = (v) => top2 + H2 * (1 - v / n2.b);
  const fmtT = (v) => (v / 100).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  let g = '';
  n1.t.forEach(v => { g += `<line x1="${l}" x2="${W - r}" y1="${y1(v).toFixed(1)}" y2="${y1(v).toFixed(1)}" stroke="#edeff4"/><text x="${l - 8}" y="${(y1(v) + 4).toFixed(1)}" font-size="11" fill="#626879" text-anchor="end">${fmtT(v)}</text>`; });
  n2.t.forEach(v => { g += `<line x1="${l}" x2="${W - r}" y1="${y2(v).toFixed(1)}" y2="${y2(v).toFixed(1)}" stroke="#edeff4"/><text x="${l - 8}" y="${(y2(v) + 4).toFixed(1)}" font-size="11" fill="#626879" text-anchor="end">${fmtT(v)}</text>`; });
  g += `<text x="${l}" y="${t - 3}" font-size="11" font-weight="700" fill="#44546f">월별 신규 · 상환 (억원)</text><text x="${l}" y="${top2 - 6}" font-size="11" font-weight="700" fill="#44546f">연 누계 (억원)</text>`;
  const stack = (x, a, c, ca, cc) => { const ha = y1(0) - y1(a), hc = y1(0) - y1(c); return `<rect x="${x.toFixed(1)}" y="${(y1(0) - ha).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, ha).toFixed(1)}" fill="${ca}"/><rect x="${x.toFixed(1)}" y="${(y1(0) - ha - hc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, hc).toFixed(1)}" fill="${cc}"/>`; };
  D.rows.forEach(q => { if (!q.has) return; g += stack(x0(q.i) - bw - gp, q.hq, q.br, PFO_HQ, PFO_BR) + (q.rtot !== null ? stack(x0(q.i) + gp, Math.max(0, q.rhq), Math.max(0, q.rbr), PFO_RHQ, PFO_RBR) : ''); });
  D.rows.forEach(q => { g += `<text x="${x0(q.i).toFixed(1)}" y="${H - 6}" font-size="11" fill="#626879" text-anchor="middle">${q.m}월</text>`; });
  if (P.count){ const pp = P.rows.slice(0, (P.last >= 0 ? P.last : 11) + 1).map(q => `${x0(q.i).toFixed(1)},${y2(q.cum).toFixed(1)}`).join(' '); g += `<polyline points="${pp}" fill="none" stroke="#b9bfcc" stroke-width="1.5"/>`; }
  if (D.tgt) g += `<line x1="${l}" x2="${W - r}" y1="${y2(D.tgt).toFixed(1)}" y2="${y2(D.tgt).toFixed(1)}" stroke="#16181d" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W - r}" y="${(y2(D.tgt) - 5).toFixed(1)}" font-size="11" font-weight="700" fill="#44546f" text-anchor="end">연 목표 ${fmtT(D.tgt)}억</text>`;
  const upto = D.rows.slice(0, D.last + 1), rup = upto.filter(q => q.rtot !== null), line = (k, c, w, arr = upto) => arr.length > 1 ? `<polyline points="${arr.map(q => `${x0(q.i).toFixed(1)},${y2(q[k]).toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>` : '';
  g += line('rcum', PFO_RHQ, 1.8, rup) + line('cum', PFO_CUM, 2.2);
  const e = D.rows[D.last], ex = x0(e.i);
  const er = rup[rup.length - 1];
  g += `${er ? `<circle cx="${x0(er.i).toFixed(1)}" cy="${y2(er.rcum).toFixed(1)}" r="3.5" fill="${PFO_RHQ}"/>` : ''}<circle cx="${ex.toFixed(1)}" cy="${y2(e.cum).toFixed(1)}" r="6" fill="#fff"/><circle cx="${ex.toFixed(1)}" cy="${y2(e.cum).toFixed(1)}" r="4" fill="${PFO_CUM}"/><text x="${Math.min(W - r, ex + 2).toFixed(1)}" y="${(y2(e.cum) - 11).toFixed(1)}" font-size="12.5" font-weight="800" fill="#16181d" text-anchor="${ex > W - 90 ? 'end' : 'middle'}">${fmtT(e.cum)}억</text>`;
  g += `<g id="pfoXh" style="display:none"><rect id="pfoXhL" y="${t}" height="${H - b - t}" fill="#16181d" fill-opacity=".05"/></g><rect id="pfoHit" x="${l}" y="0" width="${W - l - r}" height="${H - b + 4}" fill="transparent" tabindex="0" role="img" aria-label="월별 신규대출 취급액·상환액 — 좌우 방향키로 값을 확인해요" style="outline:none;cursor:crosshair"/>`;
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block">${g}</svg><div id="pfoTip" class="pftip" style="display:none"></div>`;
  const hit = $('pfoHit'), tip = $('pfoTip');
  const show = (i) => {
    i = Math.max(0, Math.min(n - 1, i)); const q = D.rows[i], px = x0(i);
    $('pfoXh').style.display = ''; $('pfoXhL').setAttribute('x', px - slot / 2); $('pfoXhL').setAttribute('width', slot);
    tip.innerHTML = ''; const add = (cls, txt) => { const d = document.createElement('div'); d.className = cls; d.textContent = txt; tip.appendChild(d); };
    const nn = (x) => x === null ? '' : ` (${pfoM(x)}건)`;
    add('pftd', `${pfoYear}년 ${q.m}월`);
    if (q.has){
      add('pftv', `신규 ${pfoE(q.tot)}${nn(q.n)}`); add('pftd2', `본점 ${pfoE(q.hq)}${nn(q.hqN)} · 지점 ${pfoE(q.br)}${nn(q.brN)}`);
      if (q.rtot !== null){ add('pftv', `상환 ${pfoE(q.rtot)}${nn(q.rn)}`); add('pftd2', `본점 ${pfoE(q.rhq)}${nn(q.rhqN)} · 지점 ${pfoE(q.rbr)}${nn(q.rbrN)}`); }
      else add('pftd2', `상환 계산 불가 (월말잔액 필요)${q.rn !== null ? ' · ' + pfoM(q.rn) + '건' : ''}`);
      if (q.btot !== null) add('pftd2', `월말잔액 ${pfoE(q.btot)}${q.bsrc === 'daily' ? ` (${+q.bdate.slice(5, 7)}/${+q.bdate.slice(8, 10)} 일별 실적)` : ''}${q.dtot !== null ? ` · 증감 ${q.dtot >= 0 ? '+' : '▲'}${pfoE(Math.abs(q.dtot))}` : ''}`);
      add('pftd2', `신규 누계 ${pfoE(q.cum)}${q.memo ? ' · ' + q.memo : ''}`);
    } else add('pftd2', '입력 없음');
    tip.style.display = 'block'; const tw = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(W - tw - 4, px - tw / 2)) + 'px'; tip.style.top = '4px'; hit._i = i;
  };
  const hide = () => { $('pfoXh').style.display = 'none'; tip.style.display = 'none'; };
  hit.addEventListener('pointermove', (ev) => { const bx = box.getBoundingClientRect(); show(Math.floor((ev.clientX - bx.left - l) / slot)); });
  hit.addEventListener('pointerleave', hide); hit.addEventListener('blur', hide); hit.addEventListener('focus', () => show(D.last));
  hit.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'){ ev.preventDefault(); show((hit._i ?? D.last) + (ev.key === 'ArrowRight' ? 1 : -1)); } });
}

(function(){
  const st = document.createElement('style'); st.textContent = `
  .pfolegend{ display:flex; gap:14px; flex-wrap:wrap; margin-top:12px; font-size:12.5px; color:#5a6172; font-weight:600; } .pfolegend i{ display:inline-block; width:11px; height:11px; border-radius:3px; margin-right:5px; vertical-align:-1px; } .pfolegend i.ln{ height:3px; border-radius:2px; width:16px; vertical-align:3px; } .pfolegend i.dash{ background:repeating-linear-gradient(90deg,#16181d 0 5px,transparent 5px 9px); }
  .pfoGrid{ max-height:52vh; overflow:auto; border:1px solid var(--line); border-radius:14px; } .pfoGrid table{ width:100%; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; } .pfoGrid th{ position:sticky; top:0; background:#f3f5fa; z-index:1; font-size:11.5px; color:#5a6172; padding:6px 6px; white-space:nowrap; } .pfoGrid thead tr:nth-child(2) th{ top:27px; }
  .pfoGrid th.h{ background:#e3f4ec; color:#0b6b4a; } .pfoGrid th.r{ background:#fbeadf; color:#8f3f10; } .pfoGrid th.b{ background:#e9efff; color:#2f55c8; } .pfoGrid tr.pe td{ background:#f7f9fd; border-bottom:2px solid #e3e7f0; }
  .pfoGrid td{ padding:3px 4px; border-top:1px solid #eef0f5; } .pfoGrid td.k{ white-space:nowrap; color:#44546f; font-weight:700; text-align:center; } .pfoGrid input{ width:100%; min-width:58px; text-align:right; padding:6px 6px; font-size:13px; } .pfoGrid input[data-c$="_n"], .pfoGrid input[data-c$="_rn"]{ min-width:44px; } .pfoGrid tr.cur td.k{ color:var(--accent); } .pfoGrid tr.future td{ opacity:.55; }
  .pfoMf{ width:100%; border-collapse:collapse; margin-top:8px; font-variant-numeric:tabular-nums; } .pfoMf th{ font-size:12px; color:#5a6172; padding:4px 4px; text-align:center; } .pfoMf th.h{ color:#0b6b4a; } .pfoMf th.r{ color:#8f3f10; } .pfoMf th.b{ color:#2f55c8; } .pfoMf td{ padding:3px 4px; } .pfoMf td.k{ font-weight:800; color:#44546f; white-space:nowrap; } .pfoMf input{ width:100%; min-width:64px; text-align:right; font-weight:700; padding:8px 8px; }
  .pfoRp{ overflow-x:auto; margin-top:8px; } .pfoRp table{ width:100%; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; } .pfoRp th, .pfoRp td{ border:1px solid #dfe3ec; padding:6px 8px; white-space:nowrap; } .pfoRp th{ background:#f3f5fa; font-size:12px; color:#44546f; } .pfoRp td{ text-align:right; } .pfoRp td.l, .pfoRp th.l{ text-align:center; font-weight:800; background:#fafbfd; } .pfoRp tr.sum td{ background:#fff6d6; font-weight:800; } .pfoRp .bd{ color:#c23030; } .pfoRp .ref{ color:#8a8f9c; font-size:12px; } .pfoRp tr.pe td{ background:#f7f9fd; color:#44546f; } .pfoRp h3{ font-size:14px; margin:16px 0 4px; }`;
  document.head.appendChild(st);
  const d = document.createElement('div');
  d.innerHTML = `<div class="ov" id="pfOvOw"><div class="panel" style="max-width:640px" id="pfOwPanel"></div></div><div class="ov" id="pfOvOa"><div class="panel" style="max-width:1040px" id="pfOaPanel"></div></div><div class="ov" id="pfOvOr"><div class="panel" style="max-width:1100px" id="pfOrPanel"></div></div>`;
  document.body.appendChild(d);
  ['pfOvOw', 'pfOvOa', 'pfOvOr'].forEach(id => $(id).addEventListener('click', (e) => { if (e.target === $(id)) pfoClose(id); }));
  $('perf').addEventListener('click', (e) => {
    const b = e.target.closest('[data-po]'); if (!b) return; const a = b.dataset.po;
    if (a === 'prev'){ pfoYear--; renderPerf(); } else if (a === 'next'){ pfoYear++; renderPerf(); }
    else if (a === 'table'){ pfoTable = !pfoTable; renderPerf(); }
    else if (a === 'month') pfoOpenMonth(); else if (a === 'all') pfoOpenAll(); else if (a === 'report') pfoOpenReport();
  });
})();
const pfoClose = (id) => { $(id).style.display = 'none'; document.body.style.overflow = ''; };
const pfoRow = (vals) => { const o = {}; PFO_F.forEach(k => { const v = vals[k]; o[k] = PFO_AMT.has(k) ? (v || 0) : (v === null || v === undefined ? null : v); }); return o; };   // 금액 빈칸 = 0, 건수·잔액 빈칸 = 미입력(null)
const pfoHasAny = (vals) => PFO_F.some(k => vals[k] !== null && vals[k] !== undefined);
const pfoCurMonth = () => kstToday().slice(0, 7) + '-01';

// ---------- 월간 입력: 한 달씩 ----------
function pfoOpenMonth(month){
  if (!canPerf()) return;
  const y = pfoYear || +kstToday().slice(0, 4), map = new Map(perfOrig.map(r => [r.month, r])), cur = pfoCurMonth(), months = Array.from({ length: 12 }, (_, i) => pfoMonth(y, i + 1)), pe = pfoMonth(y - 1, 12);
  // 기본 선택: 아직 입력 안 된 가장 이른 지난 달(없으면 이번 달), 다른 해라면 1월
  const def = month || months.find(m => m < cur && !map.has(m)) || months.filter(m => m <= cur).pop() || months[0];
  const inp = (k) => `<td><input data-k="${k}" inputmode="numeric" placeholder="${PFO_CNT.has(k) ? '건' : PFO_AMT.has(k) ? '0' : ''}" /></td>`;
  $('pfOwPanel').innerHTML = `<div class="ph"><h2>＋ 월간 실적 입력</h2><button class="x" data-o="close">✕</button></div>
    <div class="pfsub">금액 단위: 백만원 · 그 달(1일~말일)의 신규대출 취급, 상환 건수, 월말 여신잔액이에요. 실제 상환액은 <b>신규 + 전월말 잔액 − 월말잔액</b>으로 자동 계산돼요. 건수를 모르면 비워 둬도 돼요.</div>
    <label>월 (${y}년)</label><select id="powMonth"><option value="${pe}" ${pe === def ? 'selected' : ''}>${y - 1}년 12월 — 전년말 잔액${map.has(pe) ? ' ✓입력됨' : ''}</option>${months.map((m, i) => `<option value="${m}" ${m === def ? 'selected' : ''}>${i + 1}월${map.has(m) ? ' ✓입력됨' : ''}${m === cur ? ' (이번 달)' : ''}</option>`).join('')}</select>
    <div style="overflow-x:auto"><table class="pfoMf"><thead><tr><th></th><th class="h" colspan="2">신규 취급</th><th class="r" colspan="2">상환</th><th class="b">월말</th></tr><tr><th></th><th class="h">건수</th><th class="h">금액</th><th class="r">건수</th><th class="r" title="엑셀 상환 집계의 '상환된 대출의 취급금액' — 실제 상환액 계산에는 쓰지 않아요">취급액(참고)</th><th class="b">여신잔액</th></tr></thead>
      <tbody><tr><td class="k">본점</td>${['hq_n', 'hq_amt', 'hq_rn', 'hq_ramt', 'hq_bal'].map(inp).join('')}</tr><tr><td class="k">지점</td>${['br_n', 'br_amt', 'br_rn', 'br_ramt', 'br_bal'].map(inp).join('')}</tr></tbody></table></div>
    <label>메모 <span class="muted" style="font-weight:400">(선택)</span></label><input id="powMemo" maxlength="200" placeholder="예: 대환 2건 포함" style="text-align:left" />
    <div class="muted" id="powNote" style="font-size:12.5px;margin-top:8px"></div>
    <div class="acts" style="margin-top:18px"><button class="btn primary" data-o="save" style="min-height:44px;padding:8px 26px">저장</button><button class="btn" data-o="close" style="min-height:44px">취소</button><span style="flex:1"></span><button class="btn danger small" data-o="del" id="powDel" style="display:none">이 달 삭제</button></div>`;
  const fill = () => { const r = map.get($('powMonth').value); document.querySelectorAll('#pfOwPanel [data-k]').forEach(el => { const v = r ? r[el.dataset.k] : null; el.value = v === null || v === undefined ? '' : Number(v).toLocaleString('ko-KR'); }); $('powMemo').value = r && r.memo ? r.memo : ''; $('powDel').style.display = r ? '' : 'none'; const b = r && (pfoNN(r.hq_bal) !== null || pfoNN(r.br_bal) !== null) ? null : pfoBal($('powMonth').value); $('powNote').textContent = (r ? `이미 입력된 달이에요 (${String(r.updated_at).slice(0, 10)} · 수정하면 덮어써요)` : '') + (b && b.src === 'daily' ? ` · 월말잔액을 비워 두면 일별 실적 ${b.date} 여신잔액(본점 ${pfoM(b.hq)} · 지점 ${pfoM(b.br)})을 써요` : ''); };
  fill(); $('powMonth').onchange = fill;
  $('pfOvOw').style.display = 'block'; document.body.style.overflow = 'hidden';
}
$('pfOwPanel').addEventListener('input', (e) => { const t = e.target; if (t.dataset && t.dataset.k) t.value = pfoComma(t.value); });
$('pfOwPanel').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-o]'); if (!b) return;
  if (b.dataset.o === 'close') return pfoClose('pfOvOw');
  const m = $('powMonth').value, ml = `${m.slice(0, 4)}년 ${+m.slice(5, 7)}월`;
  if (b.dataset.o === 'del'){
    if (!confirm(`${ml} 실적을 삭제할까요?`)) return;
    const { error } = await sb.from('perf_orig_m').delete().eq('month', m); if (error) return alert(error.message);
    pfoClose('pfOvOw'); toast('삭제했어요'); return loadPerf();
  }
  const vals = {}; document.querySelectorAll('#pfOwPanel [data-k]').forEach(el => { vals[el.dataset.k] = pfoNum(el.value); });
  if (!pfoHasAny(vals)) return alert('한 칸 이상 입력해주세요. (실적이 없으면 0)');
  b.disabled = true;
  const { error } = await sb.from('perf_orig_m').upsert({ month: m, ...pfoRow(vals), memo: $('powMemo').value.trim() || null, updated_by: me, updated_at: new Date().toISOString() }, { onConflict: 'month' });
  b.disabled = false; if (error) return alert(error.message);
  pfoClose('pfOvOw'); toast(`💰 ${ml} 실적을 저장했어요`); await loadPerf();
});

// ---------- 전체 입력: 한 해 12개월을 표로 (엑셀 붙여넣기 지원) ----------
function pfoOpenAll(){
  if (!canPerf()) return;
  const y = pfoYear || +kstToday().slice(0, 4), map = new Map(perfOrig.map(r => [r.month, r])), cur = pfoCurMonth();
  const td = (r, k) => `<td><input data-c="${k}" inputmode="numeric" value="${r && r[k] !== null && r[k] !== undefined ? Number(r[k]).toLocaleString('ko-KR') : ''}" /></td>`;
  $('pfOaPanel').innerHTML = `<div class="ph"><h2>📋 ${y}년 월별 실적 전체 입력</h2><button class="x" data-o="close">✕</button></div>
    <div class="pfsub">금액 단위: 백만원 · 한 줄이 한 달이에요. 상환 '취급액'은 엑셀의 상환된 대출 취급금액(참고용)이고, 실제 상환액은 <b>월말잔액</b>으로 계산해요 (맨 위 ${y - 1}년 12월말 잔액도 필요). 월말잔액을 비우면 그 달 마지막 일별 실적의 여신잔액을 써요.</div>
    <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700;font-size:13.5px">📎 엑셀에서 복사해 붙여넣기</summary>
      <div class="pfsub" style="margin:6px 0">한 줄에 한 달, 숫자를 이 순서로: <b>본점 신규건수 · 본점 신규금액 · 본점 상환건수 · 본점 상환취급액 · 지점 신규건수 · 지점 신규금액 · 지점 상환건수 · 지점 상환취급액</b> (+ 있으면 <b>본점 월말잔액 · 지점 월말잔액</b>) (탭·쉼표·공백 구분). 맨 앞에 <b>1월</b>, <b>2026-01</b> 처럼 월을 붙이면 그 달에, 없으면 1월부터 순서대로 채워요.</div>
      <textarea id="poaPaste" rows="5" placeholder="1월\t3\t1,200\t2\t500\t4\t800\t1\t300"></textarea><div class="dbline" style="margin-top:6px"><button class="btn small" data-o="apply">표에 채우기</button><span class="muted" id="poaMsg" style="font-size:12.5px"></span></div></details>
    <div class="pfoGrid" style="margin-top:10px"><table><thead><tr><th rowspan="2">월</th><th class="h" colspan="2">본점 신규</th><th class="r" colspan="2">본점 상환</th><th class="h" colspan="2">지점 신규</th><th class="r" colspan="2">지점 상환</th><th class="b" colspan="2">월말잔액</th></tr>
      <tr>${'<th class="h">건수</th><th class="h">금액</th><th class="r">건수</th><th class="r">취급액</th>'.repeat(2)}<th class="b">본점</th><th class="b">지점</th></tr></thead>
      <tbody><tr data-m="${pfoMonth(y - 1, 12)}" class="pe"><td class="k">${y - 1}.12</td><td colspan="8" class="muted" style="font-size:12px;text-align:center">전년말 잔액 (1월 상환 계산용)</td>${td(map.get(pfoMonth(y - 1, 12)), 'hq_bal')}${td(map.get(pfoMonth(y - 1, 12)), 'br_bal')}</tr>${Array.from({ length: 12 }, (_, i) => { const m = pfoMonth(y, i + 1), r = map.get(m); return `<tr data-m="${m}" class="${m === cur ? 'cur' : ''} ${m > cur ? 'future' : ''}"><td class="k">${i + 1}월</td>${PFO_F.map(k => td(r, k)).join('')}</tr>`; }).join('')}</tbody></table></div>
    <div class="acts" style="margin-top:14px"><button class="btn primary" data-o="saveall" style="min-height:44px;padding:8px 26px">저장</button><button class="btn" data-o="close" style="min-height:44px">취소</button><span class="muted" id="poaCnt" style="font-size:12.5px"></span></div>`;
  $('pfOaPanel').dataset.year = y;
  $('pfOvOa').style.display = 'block'; document.body.style.overflow = 'hidden'; pfoAllCount();
}
const pfoGridRows = () => [...document.querySelectorAll('#pfOaPanel tr[data-m]')];
const pfoGridVals = (tr) => { const o = {}; PFO_F.forEach(k => { const el = tr.querySelector(`[data-c=${k}]`); o[k] = el ? pfoNum(el.value) : null; }); return o; };
function pfoAllCount(){ $('poaCnt').textContent = `입력된 달 ${pfoGridRows().filter(tr => !tr.classList.contains('pe') && pfoHasAny(pfoGridVals(tr))).length}개`; }
function pfoParsePaste(text, year){   // → [{ m: 'YYYY-MM-01' | null, v: [10개] }]
  const out = [];
  String(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(line => {
    let tokens = (line.includes('\t') ? line.split('\t') : /\s/.test(line) ? line.split(/\s*,\s+|\s+/) : line.split(',')).map(x => x.trim());
    let m = null; const mm = tokens[0] && tokens[0].match(/^(?:(\d{4})[-./년]\s*)?(\d{1,2})\s*월?[-./]?$/);
    if (mm && tokens.length >= 9 && +mm[2] >= 1 && +mm[2] <= 12){ m = pfoMonth(mm[1] ? +mm[1] : year, +mm[2]); tokens = tokens.slice(1); }
    const v = tokens.slice(0, 10).map(s => pfoNum(s)); if (v.filter(x => x !== null).length === 0) return;
    while (v.length < 10) v.push(null);
    out.push({ m, v });
  });
  return out;
}
$('pfOaPanel').addEventListener('input', (e) => { const t = e.target; if (t.dataset && t.dataset.c){ t.value = pfoComma(t.value); pfoAllCount(); } });
$('pfOaPanel').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-o]'); if (!b) return;
  const year = +$('pfOaPanel').dataset.year;
  if (b.dataset.o === 'close') return pfoClose('pfOvOa');
  if (b.dataset.o === 'apply'){
    const list = pfoParsePaste($('poaPaste').value, year), trs = pfoGridRows().filter(tr => !tr.classList.contains('pe')); let n = 0, skip = 0, seq = 0;
    list.forEach(it => { const tr = it.m ? trs.find(x => x.dataset.m === it.m) : trs[seq++]; if (!tr){ skip++; return; } PFO_F.forEach((k, j) => { const el = tr.querySelector(`[data-c=${k}]`); if (el && (j < 8 || it.v[j] !== null)) el.value = it.v[j] === null ? '' : Number(it.v[j]).toLocaleString('ko-KR'); }); n++; });
    $('poaMsg').textContent = list.length ? `${n}개월을 채웠어요${skip ? ` (${year}년에 없는 달 ${skip}줄 제외)` : ''}. 확인 후 저장을 눌러주세요.` : '읽을 수 있는 줄이 없어요. 형식을 확인해주세요.'; pfoAllCount(); return;
  }
  if (b.dataset.o === 'saveall'){
    const map = new Map(perfOrig.map(r => [r.month, r]));
    // 전년 12월 줄은 잔액만 바꾸고, 그 달에 이미 있는 다른 값은 그대로 둔다
    const rows = pfoGridRows().map(tr => { const v = pfoGridVals(tr), old = map.get(tr.dataset.m); if (tr.classList.contains('pe') && old) PFO_FLOW.forEach(k => { v[k] = pfoNN(old[k]); }); return { m: tr.dataset.m, pe: tr.classList.contains('pe'), v }; }).filter(x => pfoHasAny(x.v));
    if (!rows.length) return alert('입력된 값이 없어요.');
    b.disabled = true;
    const { error } = await sb.from('perf_orig_m').upsert(rows.map(x => ({ month: x.m, ...pfoRow(x.v), memo: (map.get(x.m) || {}).memo || null, updated_by: me, updated_at: new Date().toISOString() })), { onConflict: 'month' });
    const nm = rows.filter(x => !x.pe).length;
    b.disabled = false; if (error) return alert(error.message);
    pfoClose('pfOvOa'); toast(`💰 ${year}년 ${nm}개월 실적을 저장했어요${rows.some(x => x.pe) ? ` (+ ${year - 1}년말 잔액)` : ''}`); await loadPerf();
  }
});

// ---------- 📄 연간 보고서: 본점·지점별 신규 취급 / 상환(잔액기준) 건수·금액, 월말잔액 집계 (단위: 백만원) ----------
function pfoReportBody(D){
  const c = (n) => n === null || n === undefined ? '-' : pfoM(n), a = (n, has = true) => has && n !== null && n !== undefined ? (n < 0 ? `<span class="bd">-${pfoM(-n)}</span>` : pfoM(n)) : '-';
  const net = (x) => x === null || x === undefined ? '-' : x < 0 ? `<span class="bd">▲${pfoM(-x)}</span>` : `+${pfoM(x)}`;
  const lb = D.lb, sub = (x, y) => x === null || x === undefined || y === null || y === undefined ? null : x - y;
  const cur = { hq: lb ? lb.bhq : null, br: lb ? lb.bbr : null };
  const lines = [
    ['본점', { n: D.hqN, amt: D.hq, rn: D.rhqN, ramt: D.rhq, pe: D.peHq, b: cur.hq, x: D.xhq }, D.tHq],
    ['지점', { n: D.brN, amt: D.br, rn: D.rbrN, ramt: D.rbr, pe: D.peBr, b: cur.br, x: D.xbr }, D.tBr],
    ['합계', { n: pfoCSum([D.hqN, D.brN]), amt: D.hq + D.br, rn: pfoCSum([D.rhqN, D.rbrN]), ramt: pfoCSum([D.rhq, D.rbr]), pe: D.pe, b: lb ? lb.btot : null, x: D.xhq + D.xbr }, D.tgt]];
  const hasT = lines.some(x => x[2]), bm = lb ? `${lb.m}월말` : '월말';
  const sumTbl = `<table class="t"><thead><tr><th class="l" rowspan="2">구분</th><th colspan="2">신규 취급</th><th colspan="2">상환 (잔액기준)</th><th colspan="3">여신잔액</th>${hasT ? '<th rowspan="2">연 목표<br>(신규)</th><th rowspan="2">달성률</th>' : ''}<th rowspan="2" class="ref">(참고)<br>상환건 취급액</th></tr>
    <tr><th>건수</th><th>금액</th><th>건수</th><th>금액</th><th>${D.year - 1}년말</th><th>${bm}</th><th>증감</th></tr></thead><tbody>
    ${lines.map(([k, v, tg]) => `<tr class="${k === '합계' ? 'sum' : ''}"><td class="l">${k}</td><td>${c(v.n)}</td><td>${a(v.amt)}</td><td>${c(v.rn)}</td><td>${a(v.ramt)}</td><td>${a(v.pe)}</td><td>${a(v.b)}</td><td>${net(sub(v.b, v.pe))}</td>${hasT ? `<td>${tg ? a(tg) : '-'}</td><td>${tg ? (v.amt / tg * 100).toFixed(1) + '%' : '-'}</td>` : ''}<td class="ref">${a(v.x)}</td></tr>`).join('')}</tbody></table>`;
  const grp = (r, p, rp, bp) => `<td>${r.has ? c(r[p + 'N']) : '-'}</td><td>${a(r[p], r.has)}</td><td>${r.has ? c(r[rp + 'N']) : '-'}</td><td>${a(r[rp], r.has)}</td><td>${a(r[bp])}${r.bsrc === 'daily' && r[bp] !== null ? '<sup>*</sup>' : ''}</td>`;
  const peRow = `<tr class="pe"><td class="l">${D.year - 1}년말</td><td colspan="4"></td><td>${a(D.peHq)}</td><td colspan="4"></td><td>${a(D.peBr)}</td><td colspan="4"></td><td>${a(D.pe)}</td><td></td></tr>`;
  const mrows = D.rows.map(r => `<tr><td class="l">${r.m}월</td>${grp(r, 'hq', 'rhq', 'bhq')}${grp(r, 'br', 'rbr', 'bbr')}<td>${r.has ? c(r.n) : '-'}</td><td>${a(r.tot, r.has)}</td><td>${r.has ? c(r.rn) : '-'}</td><td>${a(r.rtot, r.has)}</td><td>${a(r.btot)}${r.bsrc === 'daily' && r.btot !== null ? '<sup>*</sup>' : ''}</td><td>${net(r.dtot)}</td></tr>`).join('');
  const sr = `<tr class="sum"><td class="l">합계</td><td>${c(D.hqN)}</td><td>${a(D.hq)}</td><td>${c(D.rhqN)}</td><td>${a(D.rhq)}</td><td>${a(cur.hq)}</td><td>${c(D.brN)}</td><td>${a(D.br)}</td><td>${c(D.rbrN)}</td><td>${a(D.rbr)}</td><td>${a(cur.br)}</td><td>${c(lines[2][1].n)}</td><td>${a(lines[2][1].amt)}</td><td>${c(lines[2][1].rn)}</td><td>${a(lines[2][1].ramt)}</td><td>${a(lines[2][1].b)}</td><td>${net(sub(lines[2][1].b, D.pe))}</td></tr>`;
  const g5 = '<th colspan="2">신규 취급</th><th colspan="2">상환</th><th rowspan="2">월말잔액</th>', nm = '<th>건수</th><th>금액</th>';
  const monTbl = `<table class="t"><thead><tr><th class="l" rowspan="3">월</th><th colspan="5">본점</th><th colspan="5">지점</th><th colspan="6">합계</th></tr><tr>${g5}${g5}${g5}<th rowspan="2">잔액증감</th></tr><tr>${nm.repeat(6)}</tr></thead><tbody>${peRow}${mrows}${sr}</tbody></table>`;
  const lastM = D.last >= 0 ? D.last + 1 : 0, daily = D.rows.some(r => r.bsrc === 'daily' && r.btot !== null);
  const note = `단위: 백만원, 건 · ${D.year}년 1월 ~ ${lastM}월 입력 기준 · 상환 = 신규 취급액 + 전월말 잔액 − 월말잔액 (일부·분할상환 포함)`
    + (daily ? ' · * 월말잔액 미입력으로 그 달 마지막 일별 실적의 여신잔액 사용' : '')
    + (D.repMiss.length ? ` · ${D.repMiss.join('·')}월은 잔액이 없어 상환액 미계산(합계에서 빠짐)` : '')
    + (D.noCnt ? ' · 건수 “-” 는 건수 미입력' : '')
    + ' · (참고) 상환건 취급액 = 엑셀 상환 집계의 상환된 대출 취급금액';
  return { sumTbl, monTbl, note };
}
function pfoReportTsv(D){
  const c = (n) => n === null || n === undefined ? '' : n;
  const row = (k, x) => [k, c(x.hqN), x.hq, c(x.rhqN), c(x.rhq), c(x.bhq), c(x.brN), x.br, c(x.rbrN), c(x.rbr), c(x.bbr), c(pfoCSum([x.hqN, x.brN])), x.hq + x.br, c(pfoCSum([x.rhqN, x.rbrN])), c(pfoCSum([x.rhq, x.rbr])), c(x.btot), c(x.dtot), x.xhq, x.xbr].join('\t');
  const lb = D.lb || {};
  return ['월\t본점 신규건수\t본점 신규금액\t본점 상환건수\t본점 상환금액(잔액기준)\t본점 월말잔액\t지점 신규건수\t지점 신규금액\t지점 상환건수\t지점 상환금액(잔액기준)\t지점 월말잔액\t합계 신규건수\t합계 신규금액\t합계 상환건수\t합계 상환금액(잔액기준)\t합계 월말잔액\t잔액증감\t(참고)본점 상환건 취급액\t(참고)지점 상환건 취급액',
    [`${D.year - 1}년말`, '', '', '', '', c(D.peHq), '', '', '', '', c(D.peBr), '', '', '', '', c(D.pe), '', '', ''].join('\t'),
    ...D.rows.filter(r => r.has).map(r => row(`${r.m}월`, r)),
    row('합계', { ...D, bhq: lb.bhq, bbr: lb.bbr, btot: lb.btot, dtot: lb.btot !== undefined && D.pe !== null ? lb.btot - D.pe : null })].join('\n');
}
function pfoOpenReport(){
  const D = pfoYearData(pfoYear), R = pfoReportBody(D);
  $('pfOrPanel').innerHTML = `<div class="ph"><h2>📄 ${D.year}년 신규대출 취급·상환 현황</h2><button class="x" data-o="close">✕</button></div>
    <div class="pfsub">${R.note}</div>
    <div class="pfoRp"><h3>본점·지점별 집계</h3>${R.sumTbl}<h3>월별 내역</h3>${R.monTbl}</div>
    <div class="acts" style="margin-top:16px">${typeof apPreview === 'function' ? '<button class="btn primary" data-o="print" style="min-height:44px;padding:8px 22px">🖨 인쇄 · PDF</button>' : ''}<button class="btn" data-o="copy" style="min-height:44px">📋 엑셀용 복사</button><button class="btn" data-o="close" style="min-height:44px">닫기</button></div>`;
  $('pfOvOr').style.display = 'block'; document.body.style.overflow = 'hidden';
}
$('pfOrPanel').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-o]'); if (!b) return;
  const D = pfoYearData(pfoYear);
  if (b.dataset.o === 'close') return pfoClose('pfOvOr');
  if (b.dataset.o === 'copy'){
    try { await navigator.clipboard.writeText(pfoReportTsv(D)); toast('복사했어요 — 엑셀에 붙여넣기 하세요'); } catch (e) { alert('복사하지 못했어요. 브라우저의 클립보드 권한을 확인해주세요.'); }
    return;
  }
  if (b.dataset.o === 'print'){
    const R = pfoReportBody(D), font = typeof AP_FONT !== 'undefined' ? AP_FONT : "'Apple SD Gothic Neo','Malgun Gothic',sans-serif", link = typeof AP_FONT_LINK !== 'undefined' ? AP_FONT_LINK : '';
    const org = (typeof apSettings !== 'undefined' && apSettings['본점'] && apSettings['본점'].org_name) || '';
    const css = `@page{size:A4 landscape;margin:12mm 12mm}*{box-sizing:border-box}body{font-family:${font};color:#111;margin:0;padding:0 1px;font-size:11.5px;line-height:1.4}
    .org{font-size:13px;font-weight:700;letter-spacing:5px;color:#444}.title{margin-top:10px;border-top:5px solid #111;border-bottom:1px solid #111;padding:10px 0 8px;text-align:center}.title h1{font-size:21px;margin:0;letter-spacing:2px}.title .sub{margin-top:5px;color:#555;font-size:11.5px}
    h2{font-size:13px;margin:14px 0 5px;padding-left:9px;border-left:5px solid #111}table.t{width:calc(100% - 1px);border-collapse:collapse;font-variant-numeric:tabular-nums}table.t th,table.t td{border:1px solid #444;padding:3px 5px;vertical-align:middle;white-space:nowrap}table.t th{background:#eee;font-size:11px;text-align:center}table.t td{text-align:right}table.t td.l{text-align:center;font-weight:700}
    tr.sum td{font-weight:800;background:#f3f3f3}.bd{color:#c00}.ref{color:#777;font-size:10px}tr.pe td{background:#fafafa}sup{font-size:8px}tr{page-break-inside:avoid}.foot{margin-top:8px;font-size:10.5px;color:#666}.sg{text-align:right;margin-top:18px;font-size:12.5px}`;
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${D.year}년 신규대출 취급·상환 현황</title>${link}<style>${css}</style></head><body>
    ${org ? `<div class="org">${esc(org)}</div>` : ''}<div class="title"><h1>${D.year}년 신규대출 취급·상환 현황</h1><div class="sub">${esc(R.note)}</div></div>
    <h2>본점·지점별 집계</h2>${R.sumTbl}<h2>월별 내역</h2>${R.monTbl}
    <div class="foot">작성일 ${kstToday()}</div><div class="sg">확인자 : ${esc(typeof nameOf === 'function' ? nameOf(me) : '')} (인)</div></body></html>`;
    apPreview(html, `${D.year}년 신규대출 취급·상환 현황`, `신규대출취급상환_${D.year}`, true);
  }
});
