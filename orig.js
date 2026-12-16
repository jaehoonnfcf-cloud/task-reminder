// 현황판 > 💰 신규대출 취급 현황 (월 단위 · 본점/지점 신규 건수·금액, 상환 건수, 월말잔액) + 📄 연간 보고서
// 저장 단위: 금액 백만원, 건수 건 (perf_orig_m: month = 그 달 1일 / perf_year.orig_hq_t·orig_br_t = 연 취급 목표). 입력은 현황판 입력 권한자, 조회는 팀원 전체.
// 상환 금액은 월별로 보여주지 않고 연 누계로만 계산한다: 상환 누계 = 신규 누계 − (월말잔액 − 전년말 잔액).
//  한도대출 인출·상환이 잔액에 섞여 월별로는 들쭉날쭉하지만, 누계로 보면 대부분 상쇄된다.
//  - 월말잔액(hq_bal·br_bal)을 입력하지 않은 달은 그 달 마지막 일별 실적(perf_daily)의 여신잔액을 대신 쓴다.
//  - 전년말 잔액은 전년 12월 줄에 잔액만 입력한다.
//  - hq_ramt·br_ramt(엑셀의 상환된 대출 취급금액)는 쓰지 않는다(예전 입력값은 DB 에 그대로 둠).
// 의존: perf.js (perfYears, perfRows, pfNice, renderPerf, loadPerf), appraisal.js (apPreview — 보고서 인쇄), index.html ($, esc, sb, me, canPerf, toast, kstToday)
let perfOrig = [], pfoYear = null, pfoTable = false;
const PFO_HQ = '#0f8f63', PFO_BR = '#7bd3b0', PFO_REP = '#b4541a', PFO_CUM = '#16181d';   // 신규: 청록 계열(진한 색 = 본점) · 상환 누계: 주황
const PFO_F = ['hq_n', 'hq_amt', 'hq_rn', 'hq_bal', 'br_n', 'br_amt', 'br_rn', 'br_bal'];   // 입력 칸 순서
const PFO_AMT = new Set(['hq_amt', 'br_amt']);   // 비우면 0, 나머지(건수·잔액)는 비우면 미입력(null)
const PFO_CNT = new Set(['hq_n', 'hq_rn', 'br_n', 'br_rn']);
// 엑셀 붙여넣기: 엑셀 표 순서(본점 신규 건수·금액, 본점 상환 건수·금액, 지점 …) + 본점·지점 월말잔액. 상환 금액 칸은 건너뛴다
const PFO_PASTE = ['hq_n', 'hq_amt', 'hq_rn', null, 'br_n', 'br_amt', 'br_rn', null, 'hq_bal', 'br_bal'];
const pfoMonth = (y, m) => `${y}-${String(m).padStart(2, '0')}-01`;
const pfoE = (n, dec = 1) => `${(Number(n) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: dec })}억원`;
const pfoM = (n) => Number(n || 0).toLocaleString('ko-KR');
const pfoNum = (s) => { const d = String(s ?? '').replace(/[^0-9]/g, ''); return d ? Number(d) : null; };
const pfoComma = (s) => { const d = String(s ?? '').replace(/[^0-9]/g, ''); return d ? Number(d).toLocaleString('ko-KR') : ''; };
const pfoNN = (x) => x === null || x === undefined ? null : Number(x);
const pfoCSum = (arr) => { const v = arr.filter(x => x !== null && x !== undefined); return v.length ? v.reduce((s, x) => s + Number(x), 0) : null; };   // 입력된 값만 더하고, 없으면 null
const pfoSub = (a, b) => a === null || a === undefined || b === null || b === undefined ? null : a - b;
const pfoHasFlow = (r) => !!r && (['hq_n', 'hq_rn', 'br_n', 'br_rn'].some(k => r[k] !== null && r[k] !== undefined) || Number(r.hq_amt || 0) > 0 || Number(r.br_amt || 0) > 0);
const pfoSg = (x) => x === null ? '-' : `<span class="${x >= 0 ? 'gd' : 'bd'}">${x >= 0 ? '+' : '▲'}${pfoE(Math.abs(x))}</span>`;

async function loadOrig(){
  const r = await sb.from('perf_orig_m').select('*').order('month', { ascending: true });
  if (r.error){ console.warn('신규취급 불러오기 실패', r.error.message); return; }
  perfOrig = r.data || [];
}
// 그 달 월말잔액: 입력값 우선, 없으면 그 달 마지막 일별 실적의 여신잔액
function pfoBal(month){
  const r = perfOrig.find(x => x.month === month);
  if (r && (pfoNN(r.hq_bal) !== null || pfoNN(r.br_bal) !== null)) return { hq: pfoNN(r.hq_bal), br: pfoNN(r.br_bal), src: 'in' };
  const ym = month.slice(0, 7), d = (typeof perfRows !== 'undefined' ? perfRows : []).filter(x => x.base_date.slice(0, 7) === ym).pop();
  return d ? { hq: Number(d.loan_hq), br: Number(d.loan_br), src: 'daily', date: d.base_date } : { hq: null, br: null, src: null };
}
// 한 해의 월별 값·누계·합계
function pfoYearData(year){
  const map = new Map(perfOrig.map(r => [r.month, r])), pe = pfoBal(pfoMonth(year - 1, 12));
  pe.tot = pe.hq !== null && pe.br !== null ? pe.hq + pe.br : null;
  let chq = 0, cbr = 0, last = -1, pb = pe;
  const rows = Array.from({ length: 12 }, (_, i) => {
    const r = map.get(pfoMonth(year, i + 1)), c = (k) => r ? pfoNN(r[k]) : null, b = pfoBal(pfoMonth(year, i + 1));
    const o = { i, m: i + 1, has: pfoHasFlow(r), memo: r && r.memo, hq: r ? Number(r.hq_amt || 0) : 0, br: r ? Number(r.br_amt || 0) : 0, hqN: c('hq_n'), brN: c('br_n'), rhqN: c('hq_rn'), rbrN: c('br_rn'), bhq: b.hq, bbr: b.br, bsrc: b.src, bdate: b.date };
    o.tot = o.hq + o.br; o.n = pfoCSum([o.hqN, o.brN]); o.rn = pfoCSum([o.rhqN, o.rbrN]);
    o.btot = o.bhq !== null && o.bbr !== null ? o.bhq + o.bbr : null;
    o.dtot = pfoSub(o.btot, pb.hq !== null && pb.br !== null ? pb.hq + pb.br : null);   // 전월 대비 잔액 증감
    chq += o.hq; cbr += o.br; o.cumHq = chq; o.cumBr = cbr; o.cum = chq + cbr;
    // 상환 누계(잔액기준) = 신규 누계 − (월말잔액 − 전년말 잔액)
    o.rcumHq = o.has ? pfoSub(o.cumHq, pfoSub(o.bhq, pe.hq)) : null; o.rcumBr = o.has ? pfoSub(o.cumBr, pfoSub(o.bbr, pe.br)) : null;
    o.rcum = o.rcumHq !== null && o.rcumBr !== null ? o.rcumHq + o.rcumBr : null;
    if (o.has) last = i; pb = b; return o;
  });
  const upto = rows.slice(0, last + 1), csum = (k) => pfoCSum(upto.map(r => r[k])), L = last >= 0 ? rows[last] : null;
  const Y = perfYears[year] || {}, tHq = pfoNN(Y.orig_hq_t), tBr = pfoNN(Y.orig_br_t);
  return { year, rows, last, L, pe, count: rows.filter(r => r.has).length,
    hq: L ? L.cumHq : 0, br: L ? L.cumBr : 0, hqN: csum('hqN'), brN: csum('brN'), rhqN: csum('rhqN'), rbrN: csum('rbrN'),
    rhq: L ? L.rcumHq : null, rbr: L ? L.rcumBr : null,   // 상환 누계(잔액기준): 마지막 입력 달까지
    noCnt: upto.some(r => r.has && (r.hqN === null || r.brN === null || r.rhqN === null || r.rbrN === null)),
    tHq, tBr, tgt: tHq !== null && tBr !== null ? tHq + tBr : (tHq ?? tBr) };
}
const pfoBalNote = (r) => r && r.bsrc === 'daily' && r.btot !== null ? ` (${+r.bdate.slice(5, 7)}/${+r.bdate.slice(8, 10)} 일별 실적)` : '';

function pfOrigHtml(){
  if (!pfoYear) pfoYear = +kstToday().slice(0, 4);
  const adm = canPerf(), D = pfoYearData(pfoYear), P = pfoYearData(pfoYear - 1), tot = D.hq + D.br, L = D.L;
  const chip = (l, v) => `<div class="pfchip"><span>${l}</span><b>${v}</b></div>`, nb = (n) => n === null ? '' : ` <em class="pfem">${pfoM(n)}건</em>`;
  let chips = '', warn = '';
  if (!D.count){
    chips = `<div class="pfsub" style="font-size:13px;line-height:1.6">${adm ? `${pfoYear}년 월별 실적이 아직 없어요. “＋ 월간 입력”으로 한 달씩 넣거나, “📋 전체 입력”에서 한 해를 표로 입력할 수 있어요.` : '아직 입력된 실적이 없어요. 담당자가 입력하면 여기에 표시돼요.'}</div>`;
  } else {
    const prevR = D.last > 0 ? D.rows[D.last - 1] : null;
    chips += chip(`${pfoYear}년 신규 누계 <em class="pfem">${L.m}월까지</em>`, pfoE(tot) + nb(pfoCSum([D.hqN, D.brN])))
      + chip('본점', `<span style="color:${PFO_HQ}">${pfoE(D.hq)}</span>${nb(D.hqN)}`) + chip('지점', pfoE(D.br) + nb(D.brN));
    if (D.tgt) chips += chip(`연 목표 ${pfoE(D.tgt, 0)}`, `<span class="${tot >= D.tgt ? 'gd' : 'tg'}">${(tot / D.tgt * 100).toFixed(1)}%</span>`);
    chips += chip(`상환 누계 <em class="pfem">잔액기준</em>`, L.rcum === null ? '<span class="fl">잔액 필요</span>' : `<span style="color:${PFO_REP}">${pfoE(L.rcum)}</span>${nb(pfoCSum([D.rhqN, D.rbrN]))}`);
    if (L.btot !== null) chips += chip(`여신잔액 <em class="pfem">${L.m}월말${pfoBalNote(L)}</em>`, `${pfoE(L.btot)} ${D.pe.tot !== null ? pfoSg(L.btot - D.pe.tot) : ''}`);
    chips += chip(`최근 월 <em class="pfem">${L.m}월 신규</em>`, `${pfoE(L.tot)}${prevR && prevR.has ? ` <span class="${L.tot - prevR.tot >= 0 ? 'gd' : 'bd'}">(${L.tot - prevR.tot >= 0 ? '+' : '▲'}${pfoE(Math.abs(L.tot - prevR.tot))})</span>` : ''}`);
    if (P.count){ const pc = P.rows[D.last].cum, df = D.rows[D.last].cum - pc; chips += chip(`${pfoYear - 1}년 ${D.last + 1}월까지`, `${pfoSg(df)} <em class="pfem">(${pfoE(pc)})</em>`); }
    if (L.rcum === null) warn = `<div class="pfnote" style="margin-top:8px">⚠ 상환 누계를 계산하려면 ${D.pe.tot === null ? `${pfoYear - 1}년 12월말 잔액과 ` : ''}${L.m}월말 잔액이 필요해요.${adm ? ' “📋 전체 입력”의 월말잔액 칸에 넣어주세요.' : ''}</div>`;
  }
  const cell = (amt, n) => `${pfoE(amt)}${n !== null ? `<br><small class="muted">${pfoM(n)}건</small>` : ''}`;
  const mrows = D.rows.map(r => r.has || r.btot !== null ? `<tr><td class="l">${r.m}월</td><td>${r.has ? cell(r.hq, r.hqN) : '-'}</td><td>${r.has ? cell(r.br, r.brN) : '-'}</td><td><b>${r.has ? cell(r.tot, r.n) : '-'}</b></td><td>${r.rn !== null ? pfoM(r.rn) + '건' : '-'}</td><td>${r.btot !== null ? pfoE(r.btot) + (r.bsrc === 'daily' ? '<small class="muted">*</small>' : '') : '-'}</td><td>${pfoSg(r.dtot)}</td><td>${r.has ? pfoE(r.cum) : '-'}</td><td>${r.rcum !== null ? pfoE(r.rcum) : '-'}</td></tr>` : `<tr><td class="l">${r.m}월</td><td colspan="8" style="text-align:center;color:var(--muted)">-</td></tr>`).join('');
  const tbl = pfoTable ? `<div class="pfm"><table class="pft" style="min-width:720px"><thead><tr><th>월</th><th>신규 본점</th><th>신규 지점</th><th>신규 합계</th><th>상환 건수</th><th>월말 여신잔액</th><th>잔액 증감</th><th>신규 누계</th><th>상환 누계</th></tr></thead><tbody>${mrows}</tbody></table></div>
    <div class="pfnote">※ 상환 누계 = 신규 누계 − (월말잔액 − ${pfoYear - 1}년말 잔액). 한도대출 인출·상환이 잔액에 섞여 있어 월별 상환 금액은 따로 보여주지 않아요. * 표시는 그 달 마지막 일별 실적의 여신잔액을 쓴 달이에요.${D.noCnt ? ' 건수가 비어 있는 달은 건수 합계에서 빠져요.' : ''}</div>` : '';
  return `<div class="pfcard" id="pfoCard" style="margin-top:14px">
    <div class="pfh"><b>💰 신규대출 취급 현황</b><span class="pftag">${pfoYear}년</span><span class="m" style="color:var(--muted);font-size:13px">단위: 억원 · 월 단위</span><span class="sp"></span>
      <span class="pfnav"><button data-po="prev" title="이전 연도">◀</button><button data-po="next" title="다음 연도">▶</button></span>${adm ? '<button class="btn small primary" data-po="month">＋ 월간 입력</button><button class="btn small" data-po="all">📋 전체 입력</button>' : ''}${D.count ? '<button class="btn small" data-po="report">📄 연간 보고서</button>' : ''}</div>
    <div class="pfchips">${chips}</div>${warn}
    ${D.count ? `<div class="pfolegend"><span><i style="background:${PFO_HQ}"></i>신규 본점</span><span><i style="background:${PFO_BR}"></i>신규 지점</span><span><i class="ln" style="background:${PFO_CUM}"></i>신규 누계</span><span><i class="ln" style="background:${PFO_REP}"></i>상환 누계 (잔액기준)</span>${D.tgt ? '<span><i class="ln dash"></i>연 목표</span>' : ''}${P.count ? '<span><i class="ln" style="background:#b9bfcc"></i>전년 신규 누계</span>' : ''}</div>` : ''}
    <div id="pfoChart" class="pfd-chart" style="min-height:${D.count ? 320 : 0}px"></div>
    ${D.count ? `<div style="margin-top:6px"><button class="btn small" data-po="table" style="min-height:30px;padding:3px 12px;font-size:12.5px">${pfoTable ? '표 닫기' : '표로 보기'}</button></div>${tbl}` : ''}</div>`;
}

// 월별 신규 막대(본점+지점 쌓기) + 아래에 연 누계 선(신규·상환, 연 목표선, 전년 신규 누계 옅은 선). 두 차트가 같은 가로축(월)을 쓴다
function pfOrigDraw(){
  const box = $('pfoChart'); if (!box) return;
  const D = pfoYearData(pfoYear); if (!D.count){ box.innerHTML = ''; return; }
  const P = pfoYearData(pfoYear - 1), W = Math.max(300, box.clientWidth || 700), n = 12, l = 54, r = 16, t = 14, b = 24, H1 = W < 520 ? 150 : 170, gap = 34, H2 = W < 520 ? 130 : 150, H = t + H1 + gap + H2 + b;
  const slot = (W - l - r) / n, x0 = (i) => l + slot * (i + .5), bw = Math.max(4, Math.min(40, slot * .56));
  const mx1 = Math.max(...D.rows.map(q => q.tot), 1), n1 = pfNice(0, mx1 * 1.08, 3), y1 = (v) => t + H1 * (1 - v / n1.b);
  const upto = D.rows.slice(0, D.last + 1), rup = upto.filter(q => q.rcum !== null);
  const cumMax = Math.max(D.L.cum, ...rup.map(q => q.rcum), D.tgt || 0, P.count ? P.rows[11].cum : 0, 1), cumMin = Math.min(0, ...rup.map(q => q.rcum)), n2 = pfNice(cumMin, cumMax * 1.06, 3), top2 = t + H1 + gap, y2 = (v) => top2 + H2 * (1 - (v - n2.t[0]) / (n2.b - n2.t[0]));
  const fmtT = (v) => (v / 100).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  let g = '';
  n1.t.forEach(v => { g += `<line x1="${l}" x2="${W - r}" y1="${y1(v).toFixed(1)}" y2="${y1(v).toFixed(1)}" stroke="#edeff4"/><text x="${l - 8}" y="${(y1(v) + 4).toFixed(1)}" font-size="11" fill="#626879" text-anchor="end">${fmtT(v)}</text>`; });
  n2.t.forEach(v => { g += `<line x1="${l}" x2="${W - r}" y1="${y2(v).toFixed(1)}" y2="${y2(v).toFixed(1)}" stroke="#edeff4"/><text x="${l - 8}" y="${(y2(v) + 4).toFixed(1)}" font-size="11" fill="#626879" text-anchor="end">${fmtT(v)}</text>`; });
  g += `<text x="${l}" y="${t - 3}" font-size="11" font-weight="700" fill="#44546f">월별 신규 취급 (억원)</text><text x="${l}" y="${top2 - 6}" font-size="11" font-weight="700" fill="#44546f">연 누계 (억원)</text>`;
  D.rows.forEach(q => { if (!q.has) return; const hh = y1(0) - y1(q.hq), hb = y1(0) - y1(q.br), x = x0(q.i) - bw / 2; g += `<rect x="${x.toFixed(1)}" y="${(y1(0) - hh).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, hh).toFixed(1)}" fill="${PFO_HQ}"/><rect x="${x.toFixed(1)}" y="${(y1(0) - hh - hb).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, hb).toFixed(1)}" fill="${PFO_BR}"/>`; });
  D.rows.forEach(q => { g += `<text x="${x0(q.i).toFixed(1)}" y="${H - 6}" font-size="11" fill="#626879" text-anchor="middle">${q.m}월</text>`; });
  if (P.count){ const pp = P.rows.slice(0, (P.last >= 0 ? P.last : 11) + 1).map(q => `${x0(q.i).toFixed(1)},${y2(q.cum).toFixed(1)}`).join(' '); g += `<polyline points="${pp}" fill="none" stroke="#b9bfcc" stroke-width="1.5"/>`; }
  if (D.tgt) g += `<line x1="${l}" x2="${W - r}" y1="${y2(D.tgt).toFixed(1)}" y2="${y2(D.tgt).toFixed(1)}" stroke="#16181d" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W - r}" y="${(y2(D.tgt) - 5).toFixed(1)}" font-size="11" font-weight="700" fill="#44546f" text-anchor="end">연 목표 ${fmtT(D.tgt)}억</text>`;
  const line = (k, c, w, arr) => arr.length > 1 ? `<polyline points="${arr.map(q => `${x0(q.i).toFixed(1)},${y2(q[k]).toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>` : '';
  g += line('rcum', PFO_REP, 1.8, rup) + line('cum', PFO_CUM, 2.2, upto);
  const e = D.L, ex = x0(e.i), er = rup[rup.length - 1];
  if (er) g += `<circle cx="${x0(er.i).toFixed(1)}" cy="${y2(er.rcum).toFixed(1)}" r="3.5" fill="${PFO_REP}"/><text x="${Math.min(W - r, x0(er.i) + 2).toFixed(1)}" y="${(y2(er.rcum) + 16).toFixed(1)}" font-size="11.5" font-weight="800" fill="${PFO_REP}" text-anchor="${x0(er.i) > W - 90 ? 'end' : 'middle'}">${fmtT(er.rcum)}억</text>`;
  g += `<circle cx="${ex.toFixed(1)}" cy="${y2(e.cum).toFixed(1)}" r="6" fill="#fff"/><circle cx="${ex.toFixed(1)}" cy="${y2(e.cum).toFixed(1)}" r="4" fill="${PFO_CUM}"/><text x="${Math.min(W - r, ex + 2).toFixed(1)}" y="${(y2(e.cum) - 11).toFixed(1)}" font-size="12.5" font-weight="800" fill="#16181d" text-anchor="${ex > W - 90 ? 'end' : 'middle'}">${fmtT(e.cum)}억</text>`;
  g += `<g id="pfoXh" style="display:none"><rect id="pfoXhL" y="${t}" height="${H - b - t}" fill="#16181d" fill-opacity=".05"/></g><rect id="pfoHit" x="${l}" y="0" width="${W - l - r}" height="${H - b + 4}" fill="transparent" tabindex="0" role="img" aria-label="월별 신규대출 취급액과 연 누계 — 좌우 방향키로 값을 확인해요" style="outline:none;cursor:crosshair"/>`;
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
      if (q.rn !== null) add('pftd2', `상환 ${pfoM(q.rn)}건 (본점 ${q.rhqN ?? '-'} · 지점 ${q.rbrN ?? '-'})`);
      if (q.btot !== null) add('pftd2', `월말잔액 ${pfoE(q.btot)}${pfoBalNote(q)}${q.dtot !== null ? ` · 증감 ${q.dtot >= 0 ? '+' : '▲'}${pfoE(Math.abs(q.dtot))}` : ''}`);
      add('pftd2', `누계 신규 ${pfoE(q.cum)}${q.rcum !== null ? ` · 상환 ${pfoE(q.rcum)}` : ''}${q.memo ? ' · ' + q.memo : ''}`);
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
  .pfoRp{ overflow-x:auto; margin-top:8px; } .pfoRp table{ width:100%; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; } .pfoRp th, .pfoRp td{ border:1px solid #dfe3ec; padding:6px 8px; white-space:nowrap; } .pfoRp th{ background:#f3f5fa; font-size:12px; color:#44546f; } .pfoRp td{ text-align:right; } .pfoRp td.l, .pfoRp th.l{ text-align:center; font-weight:800; background:#fafbfd; } .pfoRp tr.sum td{ background:#fff6d6; font-weight:800; } .pfoRp .bd{ color:#c23030; } .pfoRp tr.pe td{ background:#f7f9fd; color:#44546f; } .pfoRp h3{ font-size:14px; margin:16px 0 4px; }`;
  document.head.appendChild(st);
  const d = document.createElement('div');
  d.innerHTML = `<div class="ov" id="pfOvOw"><div class="panel" style="max-width:560px" id="pfOwPanel"></div></div><div class="ov" id="pfOvOa"><div class="panel" style="max-width:900px" id="pfOaPanel"></div></div><div class="ov" id="pfOvOr"><div class="panel" style="max-width:1100px" id="pfOrPanel"></div></div>`;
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
const pfoFmt = (v) => v === null || v === undefined ? '' : Number(v).toLocaleString('ko-KR');

// ---------- 월간 입력: 한 달씩 ----------
function pfoOpenMonth(month){
  if (!canPerf()) return;
  const y = pfoYear || +kstToday().slice(0, 4), map = new Map(perfOrig.map(r => [r.month, r])), cur = pfoCurMonth(), months = Array.from({ length: 12 }, (_, i) => pfoMonth(y, i + 1)), pe = pfoMonth(y - 1, 12);
  // 기본 선택: 아직 입력 안 된 가장 이른 지난 달(없으면 이번 달), 다른 해라면 1월
  const def = month || months.find(m => m < cur && !pfoHasFlow(map.get(m))) || months.filter(m => m <= cur).pop() || months[0];
  const inp = (k) => `<td><input data-k="${k}" inputmode="numeric" placeholder="${PFO_CNT.has(k) ? '건' : PFO_AMT.has(k) ? '0' : ''}" /></td>`;
  $('pfOwPanel').innerHTML = `<div class="ph"><h2>＋ 월간 실적 입력</h2><button class="x" data-o="close">✕</button></div>
    <div class="pfsub">금액 단위: 백만원 · 그 달(1일~말일)의 신규 취급 건수·금액, 상환 건수, 월말 여신잔액이에요. 상환 금액은 잔액으로 연 누계를 자동 계산해요. 건수를 모르면 비워 둬도 돼요.</div>
    <label>월 (${y}년)</label><select id="powMonth"><option value="${pe}" ${pe === def ? 'selected' : ''}>${y - 1}년 12월 — 전년말 잔액${map.has(pe) ? ' ✓입력됨' : ''}</option>${months.map((m, i) => `<option value="${m}" ${m === def ? 'selected' : ''}>${i + 1}월${map.has(m) ? ' ✓입력됨' : ''}${m === cur ? ' (이번 달)' : ''}</option>`).join('')}</select>
    <div style="overflow-x:auto"><table class="pfoMf"><thead><tr><th></th><th class="h" colspan="2">신규 취급</th><th class="r">상환</th><th class="b">월말</th></tr><tr><th></th><th class="h">건수</th><th class="h">금액</th><th class="r">건수</th><th class="b">여신잔액</th></tr></thead>
      <tbody><tr><td class="k">본점</td>${['hq_n', 'hq_amt', 'hq_rn', 'hq_bal'].map(inp).join('')}</tr><tr><td class="k">지점</td>${['br_n', 'br_amt', 'br_rn', 'br_bal'].map(inp).join('')}</tr></tbody></table></div>
    <label>메모 <span class="muted" style="font-weight:400">(선택)</span></label><input id="powMemo" maxlength="200" placeholder="예: 대환 2건 포함" style="text-align:left" />
    <div class="muted" id="powNote" style="font-size:12.5px;margin-top:8px"></div>
    <div class="acts" style="margin-top:18px"><button class="btn primary" data-o="save" style="min-height:44px;padding:8px 26px">저장</button><button class="btn" data-o="close" style="min-height:44px">취소</button><span style="flex:1"></span><button class="btn danger small" data-o="del" id="powDel" style="display:none">이 달 삭제</button></div>`;
  const fill = () => {
    const m = $('powMonth').value, r = map.get(m);
    document.querySelectorAll('#pfOwPanel [data-k]').forEach(el => { el.value = r ? pfoFmt(r[el.dataset.k]) : ''; });
    $('powMemo').value = r && r.memo ? r.memo : ''; $('powDel').style.display = r ? '' : 'none';
    const b = r && (pfoNN(r.hq_bal) !== null || pfoNN(r.br_bal) !== null) ? null : pfoBal(m);
    $('powNote').textContent = (r ? `이미 입력된 달이에요 (${String(r.updated_at).slice(0, 10)} · 수정하면 덮어써요)` : '') + (b && b.src === 'daily' ? ` · 월말잔액을 비워 두면 일별 실적 ${b.date} 여신잔액(본점 ${pfoM(b.hq)} · 지점 ${pfoM(b.br)})을 써요` : '');
  };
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
  const y = pfoYear || +kstToday().slice(0, 4), map = new Map(perfOrig.map(r => [r.month, r])), cur = pfoCurMonth(), pe = pfoMonth(y - 1, 12);
  const td = (r, k) => `<td><input data-c="${k}" inputmode="numeric" value="${r ? pfoFmt(r[k]) : ''}" /></td>`;
  $('pfOaPanel').innerHTML = `<div class="ph"><h2>📋 ${y}년 월별 실적 전체 입력</h2><button class="x" data-o="close">✕</button></div>
    <div class="pfsub">금액 단위: 백만원 · 한 줄이 한 달이에요. 상환 금액은 <b>월말잔액</b>으로 연 누계를 계산하니 맨 위 ${y - 1}년 12월말 잔액도 넣어주세요. 월말잔액을 비우면 그 달 마지막 일별 실적의 여신잔액을 써요.</div>
    <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700;font-size:13.5px">📎 엑셀에서 복사해 붙여넣기</summary>
      <div class="pfsub" style="margin:6px 0">한 줄에 한 달, 엑셀 표 순서 그대로: <b>본점 신규건수 · 본점 신규금액 · 본점 상환건수 · 본점 상환금액 · 지점 신규건수 · 지점 신규금액 · 지점 상환건수 · 지점 상환금액</b> (+ 있으면 <b>본점 월말잔액 · 지점 월말잔액</b>). 상환금액 칸은 읽지 않고 건너뛰어요. 맨 앞에 <b>1월</b>, <b>2026-01</b> 처럼 월을 붙이면 그 달에, 없으면 1월부터 순서대로 채워요.</div>
      <textarea id="poaPaste" rows="5" placeholder="1월\t13\t488\t13\t1,380\t7\t370\t8\t765"></textarea><div class="dbline" style="margin-top:6px"><button class="btn small" data-o="apply">표에 채우기</button><span class="muted" id="poaMsg" style="font-size:12.5px"></span></div></details>
    <div class="pfoGrid" style="margin-top:10px"><table><thead><tr><th rowspan="2">월</th><th class="h" colspan="2">본점 신규</th><th class="r">본점 상환</th><th class="b">본점</th><th class="h" colspan="2">지점 신규</th><th class="r">지점 상환</th><th class="b">지점</th></tr>
      <tr>${'<th class="h">건수</th><th class="h">금액</th><th class="r">건수</th><th class="b">월말잔액</th>'.repeat(2)}</tr></thead>
      <tbody><tr data-m="${pe}" class="pe"><td class="k">${y - 1}.12</td><td colspan="3" class="muted" style="font-size:12px;text-align:center">전년말 잔액 →</td>${td(map.get(pe), 'hq_bal')}<td colspan="3"></td>${td(map.get(pe), 'br_bal')}</tr>${Array.from({ length: 12 }, (_, i) => { const m = pfoMonth(y, i + 1), r = map.get(m); return `<tr data-m="${m}" class="${m === cur ? 'cur' : ''} ${m > cur ? 'future' : ''}"><td class="k">${i + 1}월</td>${PFO_F.map(k => td(r, k)).join('')}</tr>`; }).join('')}</tbody></table></div>
    <div class="acts" style="margin-top:14px"><button class="btn primary" data-o="saveall" style="min-height:44px;padding:8px 26px">저장</button><button class="btn" data-o="close" style="min-height:44px">취소</button><span class="muted" id="poaCnt" style="font-size:12.5px"></span></div>`;
  $('pfOaPanel').dataset.year = y;
  $('pfOvOa').style.display = 'block'; document.body.style.overflow = 'hidden'; pfoAllCount();
}
const pfoGridRows = () => [...document.querySelectorAll('#pfOaPanel tr[data-m]')];
const pfoGridVals = (tr) => { const o = {}; PFO_F.forEach(k => { const el = tr.querySelector(`[data-c=${k}]`); o[k] = el ? pfoNum(el.value) : null; }); return o; };
function pfoAllCount(){ $('poaCnt').textContent = `입력된 달 ${pfoGridRows().filter(tr => !tr.classList.contains('pe') && pfoHasAny(pfoGridVals(tr))).length}개`; }
function pfoParsePaste(text, year){   // → [{ m: 'YYYY-MM-01' | null, v: { 칸: 값 } }]
  const out = [];
  String(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(line => {
    let tokens = (line.includes('\t') ? line.split('\t') : /\s/.test(line) ? line.split(/\s*,\s+|\s+/) : line.split(',')).map(x => x.trim());
    let m = null; const mm = tokens[0] && tokens[0].match(/^(?:(\d{4})[-./년]\s*)?(\d{1,2})\s*월?[-./]?$/);
    if (mm && tokens.length >= 9 && +mm[2] >= 1 && +mm[2] <= 12){ m = pfoMonth(mm[1] ? +mm[1] : year, +mm[2]); tokens = tokens.slice(1); }
    const v = {}; let any = false;
    PFO_PASTE.forEach((k, j) => { if (!k) return; const x = pfoNum(tokens[j]); if (x !== null) any = true; v[k] = x; });
    if (any) out.push({ m, v });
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
    list.forEach(it => { const tr = it.m ? trs.find(x => x.dataset.m === it.m) : trs[seq++]; if (!tr){ skip++; return; } PFO_F.forEach(k => { const el = tr.querySelector(`[data-c=${k}]`); if (el && (!k.endsWith('_bal') || it.v[k] !== null)) el.value = pfoFmt(it.v[k]); }); n++; });
    $('poaMsg').textContent = list.length ? `${n}개월을 채웠어요${skip ? ` (${year}년에 없는 달 ${skip}줄 제외)` : ''}. 확인 후 저장을 눌러주세요.` : '읽을 수 있는 줄이 없어요. 형식을 확인해주세요.'; pfoAllCount(); return;
  }
  if (b.dataset.o === 'saveall'){
    const map = new Map(perfOrig.map(r => [r.month, r]));
    // 전년 12월 줄은 잔액만 바꾸고, 그 달에 이미 있는 다른 값은 그대로 둔다
    const rows = pfoGridRows().map(tr => { const pe = tr.classList.contains('pe'), v = pfoGridVals(tr), old = map.get(tr.dataset.m); if (pe && old) PFO_F.forEach(k => { if (!k.endsWith('_bal')) v[k] = pfoNN(old[k]); }); return { m: tr.dataset.m, pe, v }; }).filter(x => pfoHasAny(x.v));
    if (!rows.length) return alert('입력된 값이 없어요.');
    b.disabled = true;
    const { error } = await sb.from('perf_orig_m').upsert(rows.map(x => ({ month: x.m, ...pfoRow(x.v), memo: (map.get(x.m) || {}).memo || null, updated_by: me, updated_at: new Date().toISOString() })), { onConflict: 'month' });
    b.disabled = false; if (error) return alert(error.message);
    const nm = rows.filter(x => !x.pe).length;
    pfoClose('pfOvOa'); toast(`💰 ${year}년 ${nm}개월 실적을 저장했어요${rows.some(x => x.pe) ? ` (+ ${year - 1}년말 잔액)` : ''}`); await loadPerf();
  }
});

// ---------- 📄 연간 보고서: 본점·지점별 신규 취급 건수·금액, 상환 건수·금액(잔액기준 누계), 잔액 (단위: 백만원) ----------
function pfoReportBody(D){
  const c = (n) => n === null || n === undefined ? '-' : pfoM(n), a = (n) => n === null || n === undefined ? '-' : n < 0 ? `<span class="bd">-${pfoM(-n)}</span>` : pfoM(n);
  const net = (x) => x === null || x === undefined ? '-' : x < 0 ? `<span class="bd">▲${pfoM(-x)}</span>` : `+${pfoM(x)}`;
  const L = D.L || {}, pe = D.pe, star = (r) => r.bsrc === 'daily' && r.btot !== null ? '<sup>*</sup>' : '';
  const lines = [
    ['본점', { n: D.hqN, amt: D.hq, rn: D.rhqN, ramt: D.rhq, pe: pe.hq, b: L.bhq ?? null }, D.tHq],
    ['지점', { n: D.brN, amt: D.br, rn: D.rbrN, ramt: D.rbr, pe: pe.br, b: L.bbr ?? null }, D.tBr],
    ['합계', { n: pfoCSum([D.hqN, D.brN]), amt: D.hq + D.br, rn: pfoCSum([D.rhqN, D.rbrN]), ramt: L.rcum ?? null, pe: pe.tot, b: L.btot ?? null }, D.tgt]];
  const hasT = lines.some(x => x[2]), bm = D.L ? `${D.L.m}월말` : '월말';
  const sumTbl = `<table class="t"><thead><tr><th class="l" rowspan="2">구분</th><th colspan="2">신규 취급</th><th colspan="2">상환</th><th colspan="3">여신잔액</th>${hasT ? '<th rowspan="2">연 목표<br>(신규)</th><th rowspan="2">달성률</th>' : ''}</tr>
    <tr><th>건수</th><th>금액</th><th>건수</th><th>금액<sup>※</sup></th><th>${D.year - 1}년말</th><th>${bm}</th><th>증감</th></tr></thead><tbody>
    ${lines.map(([k, v, tg]) => `<tr class="${k === '합계' ? 'sum' : ''}"><td class="l">${k}</td><td>${c(v.n)}</td><td>${a(v.amt)}</td><td>${c(v.rn)}</td><td>${a(v.ramt)}</td><td>${a(v.pe)}</td><td>${a(v.b)}</td><td>${net(pfoSub(v.b, v.pe))}</td>${hasT ? `<td>${tg ? a(tg) : '-'}</td><td>${tg ? (v.amt / tg * 100).toFixed(1) + '%' : '-'}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  const grp = (r, p, rp, bp) => `<td>${r.has ? c(r[p + 'N']) : '-'}</td><td>${r.has ? a(r[p]) : '-'}</td><td>${r.has ? c(r[rp]) : '-'}</td><td>${a(r[bp])}${star(r)}</td>`;
  const peRow = `<tr class="pe"><td class="l">${D.year - 1}년말</td><td colspan="3"></td><td>${a(pe.hq)}</td><td colspan="3"></td><td>${a(pe.br)}</td><td colspan="3"></td><td>${a(pe.tot)}</td><td></td></tr>`;
  const mrows = D.rows.map(r => `<tr><td class="l">${r.m}월</td>${grp(r, 'hq', 'rhqN', 'bhq')}${grp(r, 'br', 'rbrN', 'bbr')}<td>${r.has ? c(r.n) : '-'}</td><td>${r.has ? a(r.tot) : '-'}</td><td>${r.has ? c(r.rn) : '-'}</td><td>${a(r.btot)}${star(r)}</td><td>${net(r.dtot)}</td></tr>`).join('');
  const T = lines[2][1];
  const sr = `<tr class="sum"><td class="l">합계</td><td>${c(D.hqN)}</td><td>${a(D.hq)}</td><td>${c(D.rhqN)}</td><td>${a(L.bhq)}</td><td>${c(D.brN)}</td><td>${a(D.br)}</td><td>${c(D.rbrN)}</td><td>${a(L.bbr)}</td><td>${c(T.n)}</td><td>${a(T.amt)}</td><td>${c(T.rn)}</td><td>${a(T.b)}</td><td>${net(pfoSub(T.b, pe.tot))}</td></tr>`;
  const g4 = '<th colspan="2">신규 취급</th><th rowspan="2">상환<br>건수</th><th rowspan="2">월말잔액</th>', nm = '<th>건수</th><th>금액</th>';
  const monTbl = `<table class="t"><thead><tr><th class="l" rowspan="3">월</th><th colspan="4">본점</th><th colspan="4">지점</th><th colspan="5">합계</th></tr><tr>${g4}${g4}${g4}<th rowspan="2">잔액증감</th></tr><tr>${nm.repeat(3)}</tr></thead><tbody>${peRow}${mrows}${sr}</tbody></table>`;
  const daily = D.rows.some(r => r.bsrc === 'daily' && r.btot !== null);
  const note = `단위: 백만원, 건 · ${D.year}년 1월 ~ ${D.L ? D.L.m : 0}월 기준`
    + ` · ※ 상환 금액 = 신규 취급액 − 잔액 증감 (${D.year - 1}년말 → ${bm}, 한도대출 증감 포함)`
    + (daily ? ' · * 월말잔액 대신 그 달 마지막 일별 실적의 여신잔액 사용' : '')
    + (D.noCnt ? ' · 건수 “-” 는 건수 미입력' : '');
  return { sumTbl, monTbl, note };
}
function pfoReportTsv(D){
  const c = (n) => n === null || n === undefined ? '' : n, L = D.L || {}, pe = D.pe;
  const out = ['[본점·지점별 집계]', `구분\t신규 건수\t신규 금액\t상환 건수\t상환 금액(잔액기준)\t${D.year - 1}년말 잔액\t${L.m || ''}월말 잔액\t잔액 증감`];
  [['본점', D.hqN, D.hq, D.rhqN, D.rhq, pe.hq, L.bhq], ['지점', D.brN, D.br, D.rbrN, D.rbr, pe.br, L.bbr], ['합계', pfoCSum([D.hqN, D.brN]), D.hq + D.br, pfoCSum([D.rhqN, D.rbrN]), L.rcum, pe.tot, L.btot]]
    .forEach(([k, n, amt, rn, ramt, p, b]) => out.push([k, c(n), amt, c(rn), c(ramt), c(p), c(b), c(pfoSub(b, p))].join('\t')));
  out.push('', '[월별 내역]', '월\t본점 신규건수\t본점 신규금액\t본점 상환건수\t본점 월말잔액\t지점 신규건수\t지점 신규금액\t지점 상환건수\t지점 월말잔액\t합계 신규건수\t합계 신규금액\t합계 상환건수\t합계 월말잔액\t잔액증감');
  out.push([`${D.year - 1}년말`, '', '', '', c(pe.hq), '', '', '', c(pe.br), '', '', '', c(pe.tot), ''].join('\t'));
  D.rows.filter(r => r.has).forEach(r => out.push([`${r.m}월`, c(r.hqN), r.hq, c(r.rhqN), c(r.bhq), c(r.brN), r.br, c(r.rbrN), c(r.bbr), c(r.n), r.tot, c(r.rn), c(r.btot), c(r.dtot)].join('\t')));
  return out.join('\n');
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
    tr.sum td{font-weight:800;background:#f3f3f3}.bd{color:#c00}tr.pe td{background:#fafafa}sup{font-size:8px}tr{page-break-inside:avoid}.foot{margin-top:8px;font-size:10.5px;color:#666}.sg{text-align:right;margin-top:18px;font-size:12.5px}`;
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${D.year}년 신규대출 취급·상환 현황</title>${link}<style>${css}</style></head><body>
    ${org ? `<div class="org">${esc(org)}</div>` : ''}<div class="title"><h1>${D.year}년 신규대출 취급·상환 현황</h1><div class="sub">${esc(R.note)}</div></div>
    <h2>본점·지점별 집계</h2>${R.sumTbl}<h2>월별 내역</h2>${R.monTbl}
    <div class="foot">작성일 ${kstToday()}</div><div class="sg">확인자 : ${esc(typeof nameOf === 'function' ? nameOf(me) : '')} (인)</div></body></html>`;
    apPreview(html, `${D.year}년 신규대출 취급·상환 현황`, `신규대출취급상환_${D.year}`, true);
  }
});
