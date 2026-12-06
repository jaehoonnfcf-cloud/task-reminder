// =====================================================================
// 예산편성 · 손익구조 (추정)
//  과목별 평잔 × 금리 → 운용 = 이자수익, 조달 = 이자비용
//  순이자이익 − 출연금 + 기타수익 − 기타비용 = 사업총이익(추정)
//  금리는 budget_vals 의 col 'rate'(새해) · 'prate'(전년, 새 편성연도 만들 때 복사)에 저장
//  자금수수·본지점자금 금리도 여기서 입력(hq.xf.dd / hq.xf.sv / hq.ib) — 비어 있으면 ⚙ 설정 요율. 본지점자금은 한 칸이라 본점·지점이 항상 같은 금리
//  기준금리(남는 자금을 굴릴 때 받는 금리): 본점·합산 = 중앙회 예치 평균 금리, 지점 = 본지점자금 금리 — 과목별 '10억당 기여'의 기준
// =====================================================================
let bgPnlSc = (() => { try { return localStorage.getItem('bgPnlSc') || 'all'; } catch (e) { return 'all'; } })();
const BG_PNL_SC = { all: '합산', hq: '본점', br: '지점' };

// 과목 금리(%): col rate | prate — 전년 금리가 없으면 새해 금리로 본다
function bgRate(it, col = 'rate'){
  if (it.g === 'xf'){ const r = bgRatesEff(col === 'prate' ? 'prev' : 'plan'); return bgN(it.key === 'hq.xf.dd' ? r.xfdd : r.xfsv); }
  const v = bgV(it.key, col); if (v !== null) return v;
  return col === 'prate' ? bgV(it.key, 'rate') : null;
}
const bgOtherPn = (sc, col) => (sc === 'all' ? ['hq', 'br'] : [sc]).reduce((a, k) => ({ oi: a.oi + (bgV(`${k}.pn.oi`, col) || 0), oc: a.oc + (bgV(`${k}.pn.oc`, col) || 0) }), { oi: 0, oc: 0 });

// 손익 계산 — sc: all|hq|br, col: plan(새해 예산) | prev(전년 예산)
function bgPnl(sc, col = 'plan'){
  const s = bgSet(), mid = s.pnlBasis === 'mid' && col === 'plan', c = bgCalc(col), cn = mid ? bgCalc('nov') : null, rc = col === 'plan' ? 'rate' : 'prate';
  const bal = (it) => { const q = bgCell(it, col, c); if (!mid) return q; const v = bgCell(it, 'nov', cn); return q !== null && v !== null ? (q + v) / 2 : q; };
  const scs = sc === 'all' ? ['hq', 'br'] : [sc], rows = [];
  bgItems().forEach(it => {
    const b = bal(it), r = bgRate(it, rc);
    const row = { key: it.key, it, sc: it.sc, g: it.g, side: it.side, lab: `${it.g === 'xf' ? '자금수수 · ' : it.sub ? it.sub + ' · ' : ''}${it.lab}`, bal: b || 0, has: !!b, rate: r, fixed: false, amt: b ? (r === null ? null : (b * r) / 100) : 0 };
    if (scs.includes(it.sc)) rows.push(row);
  });
  const ibR = bgN(bgRatesEff(col).ib), ibBal = mid ? (c.ib + cn.ib) / 2 : c.ib;
  if (sc !== 'all' && ibBal) rows.push({ key: 'ib', g: 'ib', side: sc === 'hq' ? 'src' : 'use', lab: sc === 'hq' ? '본지점자금 (지점에서 받음)' : '본지점자금 (본점에 맡김)', bal: ibBal, has: true, rate: ibR, fixed: true, drv: true, amt: ibR === null ? null : (ibBal * ibR) / 100 });
  // 기준금리
  const inRows = bgItems().filter(it => it.g === 'in').map(it => ({ b: bal(it) || 0, r: bgRate(it, rc) })).filter(x => x.b && x.r !== null);
  const inB = inRows.reduce((a, x) => a + x.b, 0), inAvg = inB ? inRows.reduce((a, x) => a + x.b * x.r, 0) / inB : null;
  const ftp = bgN(s.ftp);
  let base, baseSrc;
  if (ftp !== null){ base = ftp; baseSrc = '설정값'; }
  else if (sc === 'br' && ibR !== null){ base = ibR; baseSrc = '본지점자금 금리'; }
  else if (inAvg !== null){ base = inAvg; baseSrc = '중앙회 예치 평균 금리'; }
  else { base = ibR; baseSrc = ibR === null ? '' : '본지점자금 금리'; }
  rows.forEach(x => { if (x.rate === null || base === null || base === undefined){ x.spread = null; x.per10 = null; x.contr = null; return; }
    x.spread = x.side === 'use' ? x.rate - base : base - x.rate; x.per10 = x.spread * 10; x.contr = (x.bal * x.spread) / 100; });
  const sum = (side, f) => rows.filter(x => x.side === side).reduce((a, x) => a + (f(x) || 0), 0);
  const inc = sum('use', x => x.amt), exp = sum('src', x => x.amt), useBal = sum('use', x => x.bal), srcBal = sum('src', x => x.bal);
  const groups = [...BG_GROUPS.filter(G => scs.some(k => G.sc.includes(k))).map(G => ({ g: G.g, side: G.side, lab: G.short })), ...(sc === 'hq' ? [{ g: 'ib', side: 'src', lab: '본지점자금' }] : sc === 'br' ? [{ g: 'ib', side: 'use', lab: '본지점자금' }] : [])]
    .map(G => { const rs = rows.filter(x => x.g === G.g), b = rs.reduce((a, x) => a + x.bal, 0), rb = rs.filter(x => x.rate !== null).reduce((a, x) => a + x.bal, 0), amt = rs.reduce((a, x) => a + (x.amt || 0), 0);
      const rate = rb ? (rs.filter(x => x.rate !== null).reduce((a, x) => a + x.bal * x.rate, 0) / rb) : null;
      return Object.assign(G, { bal: b, amt, rate, spread: rate === null || base === null ? null : G.side === 'use' ? rate - base : base - rate, share: (G.side === 'use' ? inc : exp) ? amt / (G.side === 'use' ? inc : exp) : 0 }); });
  const wavg = (gs) => { const rs = rows.filter(x => gs.includes(x.g) && x.rate !== null && x.bal), b = rs.reduce((a, x) => a + x.bal, 0); return b ? rs.reduce((a, x) => a + x.bal * x.rate, 0) / b : null; };
  const contrib = sc === 'all' ? c.contrib.total : sc === 'hq' ? c.contrib.hqTotal : c.contrib.brTotal, o = bgOtherPn(sc, col);
  const prov = bgProv(sc, col).total, nii = inc - exp, gross = nii - contrib - prov + o.oi - o.oc;   // 대손충당금(자동 + 추가) 차감
  return { sc, col, mid, rows, groups, inc, exp, nii, contrib, prov, oi: o.oi, oc: o.oc, gross, useBal, srcBal, yieldR: useBal ? (inc / useBal) * 100 : null, costR: srcBal ? (exp / srcBal) * 100 : null,
    nim: useBal ? (nii / useBal) * 100 : null, loanR: wavg(['ln', 'pl']), depR: wavg(['dd', 'sv']), base, baseSrc, ibR, ibBal, missing: rows.filter(x => x.has && x.rate === null && !x.drv), missIb: ibBal && ibR === null && sc !== 'all' };
}
const bgPct = (v, dp = 2) => (v === null || v === undefined || !isFinite(v) ? '-' : `${v.toFixed(dp)}%`);
const bgPp = (v) => { if (v === null || v === undefined || !isFinite(v)) return ''; const r = Math.round(v * 100) / 100; return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r).toFixed(2)}%p`; };

// ---------- 차트 ----------
function bgWaterfall(p, W = 560, H = 230){
  const steps = [['이자수익', p.inc, 1], ['이자비용', -p.exp, 1], ['출연금', -p.contrib, 1], ...(p.prov ? [['대손충당금', -p.prov, 1]] : []), ...(p.oi ? [['기타수익', p.oi, 1]] : []), ...(p.oc ? [['기타비용', -p.oc, 1]] : []), ['사업총이익', p.gross, 0]];
  if (!p.inc && !p.exp) return '<div class="muted" style="font-size:13px;padding:40px 0;text-align:center">금리를 넣으면 수익 → 비용 → 사업총이익 흐름이 여기에 나와요.</div>';
  const padL = 10, padR = 10, padT = 22, padB = 30, ih = H - padT - padB, n = steps.length, gw = (W - padL - padR) / n, bw = Math.min(64, gw * 0.62);
  let run = 0, lo = 0, hi = 0; steps.forEach(([, v, f]) => { if (f){ run += v; } else run = v; lo = Math.min(lo, run); hi = Math.max(hi, run, f ? run - v : 0); });
  hi = Math.max(hi, p.inc); const span = (hi - lo) || 1, y = (v) => padT + ((hi - v) / span) * ih;
  let g = `<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" stroke="#9aa3b2"/>`; run = 0;
  steps.forEach(([lab, v, f], i) => {
    const from = f ? run : 0, to = f ? run + v : v; run = f ? to : run;
    const x = padL + gw * i + (gw - bw) / 2, top = y(Math.max(from, to)), h = Math.max(1, Math.abs(y(from) - y(to))), col = !f ? (v >= 0 ? '#16181d' : '#b42318') : v >= 0 ? '#257de0' : '#f47230';
    g += `<rect x="${x}" y="${top}" width="${bw}" height="${h}" rx="4" fill="${col}" ${bgTipAttr(`${lab}\n${bgS(v, 1)} 백만원`)}/>`;
    if (i < n - 1) g += `<line x1="${x + bw}" x2="${x + gw}" y1="${y(to)}" y2="${y(to)}" stroke="#9aa3b2" stroke-dasharray="3 3"/>`;
    g += `<text x="${x + bw / 2}" y="${top - 6}" text-anchor="middle" font-size="12" font-weight="800" fill="#16181d">${f ? bgS(v, 0) : bgF(v, 0)}</text>`;
    g += `<text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="#44546f">${lab}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="수익 비용 흐름">${g}</svg>`;
}
// 금리 사다리: 과목군 평균 금리 막대 + 기준금리 점선 — 조달(주황)은 기준보다 짧을수록, 운용(파랑)은 길수록 좋음
function bgRateLadder(p, W = 560){
  const gs = p.groups.filter(G => G.bal && G.rate !== null);
  if (!gs.length) return '<div class="muted" style="font-size:13px;padding:40px 0;text-align:center">금리를 넣으면 과목군별 금리 구조가 여기에 나와요.</div>';
  const rowH = 26, padL = 92, padR = 150, H = gs.length * rowH + 30, max = Math.max(1, ...gs.map(G => G.rate), p.base || 0) * 1.1, k = (W - padL - padR) / max;
  let g = '';
  gs.forEach((G, i) => { const yy = 8 + i * rowH, w = G.rate * k, c = G.side === 'use' ? '#257de0' : '#f47230';
    g += `<text x="${padL - 8}" y="${yy + 14}" text-anchor="end" font-size="12" font-weight="700" fill="#44546f">${G.side === 'use' ? '운용' : '조달'} · ${esc(G.lab)}</text>`;
    g += `<rect x="${padL}" y="${yy + 2}" width="${Math.max(1, w)}" height="${rowH - 9}" rx="4" fill="${c}" ${bgTipAttr(`${G.lab} · 평균 ${bgPct(G.rate)}\n평잔 ${bgF(G.bal)} · ${G.side === 'use' ? '수익' : '비용'} ${bgF(G.amt, 1)}`)}/>`;
    g += `<text x="${padL + w + 5}" y="${yy + 14}" font-size="11.5" font-weight="800" fill="#16181d">${G.rate.toFixed(2)}%</text>`;
    if (G.spread !== null) g += `<text x="${W - 4}" y="${yy + 14}" text-anchor="end" font-size="11.5" font-weight="800" fill="${G.spread >= 0 ? '#0a7a2a' : '#b42318'}">${G.spread >= 0 ? '이익' : '손해'} ${bgPp(G.spread)}</text>`; });
  if (p.base !== null && p.base !== undefined){ const x = padL + p.base * k; g += `<line x1="${x}" x2="${x}" y1="2" y2="${H - 18}" stroke="#16181d" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${x}" y="${H - 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#16181d">기준 ${p.base.toFixed(2)}%</text>`; }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="금리 구조">${g}</svg>`;
}

// ---------- 구조 진단 (늘릴 것 · 줄일 것) ----------
function bgPnlDiag(p, max = 4){
  const rs = p.rows.filter(x => !x.drv && x.per10 !== null && (x.has || x.side === 'use'));
  const up = rs.filter(x => x.per10 > 0.005).sort((a, b) => b.per10 - a.per10).slice(0, max);
  const dn = rs.filter(x => x.per10 < -0.005 && x.has).sort((a, b) => a.contr - b.contr).slice(0, max);
  const nm = (x) => `${p.sc === 'all' ? BG_SC[x.sc] + ' ' : ''}${esc(x.lab)}`;
  const line = (x) => `<li><b>${nm(x)}</b> ${x.rate.toFixed(2)}% <span class="mut">(기준 대비 ${bgPp(x.side === 'use' ? x.spread : -x.spread)})</span> → 10억 ${x.side === 'use' ? '더 운용' : '더 조달'} 시 연 <b class="${x.per10 >= 0 ? 'pos' : 'neg'}">${bgS(x.per10, 1)}</b>${x.has ? ` · 현재 기여 ${bgS(x.contr, 0)}` : ''}</li>`;
  const notes = [];
  if (p.loanR !== null && p.depR !== null) notes.push(`예대금리차 <b>${(p.loanR - p.depR).toFixed(2)}%p</b> (대출 평균 ${bgPct(p.loanR)} − 예수금 평균 ${bgPct(p.depR)})`);
  const gb = (g) => (p.groups.find(G => G.g === g) || { bal: 0 }).bal;
  if (p.useBal) notes.push(`운용 중 대출 비중 <b>${(((gb('ln') + gb('pl')) / p.useBal) * 100).toFixed(1)}%</b> — 대출이 예치보다 금리가 높으면 대출 비중이 클수록 수익이 커짐`);
  if (p.srcBal) notes.push(`조달 중 요구불(저원가) 비중 <b>${((gb('dd') / p.srcBal) * 100).toFixed(1)}%</b> — 요구불이 늘면 조달원가가 내려감`);
  if (p.missing.length) notes.push(`<span class="neg">금리 미입력 ${p.missing.length}개 과목</span> — 잔액은 있는데 금리가 없어 수익·비용에서 빠져 있음`);
  if (p.missIb) notes.push('<span class="neg">본지점자금 금리 미설정</span> — 본점 손익구조 화면의 본지점자금 금리를 넣어야 본점·지점 손익이 나뉨');
  return { up, dn, notes, html: `<div class="bgdiag"><div><h4>📈 늘리면 이익이 커지는 것</h4>${up.length ? `<ul>${up.map(line).join('')}</ul>` : '<div class="mut">금리를 넣으면 나와요.</div>'}</div>
    <div><h4>📉 줄이거나 금리를 다시 볼 것</h4>${dn.length ? `<ul>${dn.map(line).join('')}</ul>` : '<div class="mut">기준금리보다 손해 보는 과목이 없어요.</div>'}</div>
    <div style="grid-column:1/-1"><h4>⚖ 구조</h4><ul>${notes.map(t => `<li>${t}</li>`).join('') || '<li class="mut">-</li>'}</ul></div></div>` };
}

// ---------- 화면 ----------
function bgPnlHtml(){
  const L = bgLabels(), s = bgSet(), sc = bgPnlSc in BG_PNL_SC ? bgPnlSc : 'all';
  const tabs = `<span class="bgtabs">${Object.entries(BG_PNL_SC).map(([k, n]) => `<button data-a="pnlsc" data-sc="${k}" class="${sc === k ? 'on' : ''}">${n}</button>`).join('')}</span>`;
  const basis = s.pnlBasis === 'mid' ? `평잔 = (${L.novShort} 잔액 + ${L.y} 예산) ÷ 2` : `평잔 = ${L.y} 예산 잔액`;
  return `<div class="bgsec"><h3>💹 손익구조 <small>(추정 · 백만원 · ${basis})</small><span style="flex:1"></span>${tabs}</h3>
      <div class="bghint" style="margin-top:0">조달 과목은 <b>평잔 × 금리 = 이자비용</b>, 운용 과목은 <b>평잔 × 금리 = 이자수익</b>. 순이자이익에서 출연금·대손충당금을 빼고 기타 수익·비용을 더하면 <b>사업총이익(추정)</b>이에요.
      <b>10억당 기여</b>는 그 과목을 10억 늘렸을 때(남는 자금은 기준금리로 굴린다고 보고) 1년 이익이 얼마나 바뀌는지예요 — 플러스가 클수록 늘릴 과목, 마이너스면 줄이거나 금리를 다시 볼 과목.</div></div>
    <div id="bgPnlOut"></div>
    ${sc === 'all' ? '<div id="bgPnlAll"></div>' : bgPnlTables(sc)}`;
}
function bgPnlKpis(p, pa){
  const L = bgLabels(), kpi = (k, v, d, cls = '') => `<div class="${cls}"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  return `<div class="bgkpi">${kpi('이자수익 (운용)', bgF(p.inc, 0), `운용수익률 ${bgPct(p.yieldR)}`)}${kpi('이자비용 (조달)', bgF(p.exp, 0), `조달원가율 ${bgPct(p.costR)}`)}
    ${kpi('순이자이익', bgF(p.nii, 0), `이자마진(NIM) ${bgPct(p.nim)}`)}${kpi('출연금 · 충당금 · 기타', bgS(-p.contrib - p.prov + p.oi - p.oc, 0), `출연금 ${bgF(p.contrib, 0)} · 충당금 ${bgF(p.prov, 0)}${p.oi || p.oc ? ` · 기타 ${bgS(p.oi - p.oc, 0)}` : ''}`)}
    ${kpi('사업총이익 (추정)', bgF(p.gross, 0), `${L.prev} 기준 ${bgF(pa.gross, 0)} · ${bgS(p.gross - pa.gross, 0)}`, p.gross < 0 ? 'bad' : 'okk')}
    ${kpi('예대금리차', p.loanR !== null && p.depR !== null ? `${(p.loanR - p.depR).toFixed(2)}%p` : '-', `대출 ${bgPct(p.loanR)} · 예금 ${bgPct(p.depR)}`)}</div>`;
}
function bgPnlOutHtml(sc){
  const L = bgLabels(), p = bgPnl(sc), pa = bgPnl(sc, 'prev'), d = bgPnlDiag(p);
  return `${bgPnlKpis(p, pa)}
    <div class="bgtwo"><div class="bgsec"><h3>수익 → 비용 → 사업총이익 <small>(${BG_PNL_SC[sc]} · ${L.y})</small></h3><div class="bgchart">${bgWaterfall(p)}</div></div>
      <div class="bgsec"><h3>금리 구조 <small>(과목군 평균 · 점선 = 기준금리 ${p.base === null || p.base === undefined ? '미정' : p.base.toFixed(2) + '%'}${p.baseSrc ? ` · ${p.baseSrc}` : ''})</small></h3><div class="bgleg"><span><i style="background:#f47230"></i>조달(비용) — 기준보다 낮을수록 좋음</span><span><i style="background:#257de0"></i>운용(수익) — 기준보다 높을수록 좋음</span></div><div class="bgchart">${bgRateLadder(p)}</div></div></div>
    <div class="bgsec"><h3>🔍 구조 진단 <small>(${BG_PNL_SC[sc]})</small></h3>${d.html}</div>`;
}
// 본점 / 지점: 조달(비용) | 운용(수익) 두 표, 과목마다 금리 입력
function bgPnlTables(sc){
  const L = bgLabels(), can = bgCanEdit(sc), items = bgItems().filter(it => it.sc === sc);
  // 내부금리(자금수수·본지점자금)는 비어 있으면 ⚙ 설정 요율을 흐리게 보여 줌. 본지점자금은 hq.ib 한 칸 — 본점·지점 화면이 같은 값을 씀
  const rin = (it, col, o = {}) => { const k = o.key || it.key, ssc = o.sc || sc, ok = o.can ?? can, v = bgV(k, col), ph = o.ph === null || o.ph === undefined || o.ph === '' ? '%' : String(o.ph), tip = ph === '%' ? '' : ` title="비어 있으면 ⚙ 설정값 ${ph}% 사용"`;
    return ok ? `<input class="bgi bgr" data-k="${esc(k)}" data-c="${col}" data-sc="${ssc}" inputmode="decimal" placeholder="${ph}"${tip} value="${v === null ? '' : v}" />` : `<span data-o="ro.${esc(k)}.${col}">${v === null ? (o.ph ? bgPct(Number(o.ph)) : '') : bgPct(v)}</span>`; };
  const st = bgSet().rates, ibIn = (col) => rin(null, col, { key: BG_INT.ib, sc: 'hq', can: bgCanEdit('hq'), ph: st.ib });
  const side = (sd) => {
    let h = `<table class="bgt bgpt"><tr><th>과목</th><th>평잔</th><th>${L.y} 금리%</th><th>${sd === 'src' ? '이자비용' : '이자수익'}</th><th>비중</th><th title="10억 늘리면 1년 이익 변화 (백만원)">10억당</th><th title="${L.prevY} 손익 비교용">${L.prevY} 금리%</th></tr>`;
    BG_GROUPS.filter(G => G.side === sd && G.sc.includes(sc)).forEach(G => {
      h += `<tr class="gh"><td colspan="7">${esc(G.lab)}</td></tr>`;
      items.filter(it => it.g === G.g).forEach(it => {
        const o = it.g === 'xf' ? { ph: it.key === BG_INT.xfdd ? st.xfdd : st.xfsv } : {};
        h += `<tr><td>${it.sub ? `<span class="sb">${esc(it.sub)}</span>` : ''}${esc(it.lab)}</td><td data-o="pn.${it.key}.b"></td>
          <td>${rin(it, 'rate', o)}</td><td data-o="pn.${it.key}.a"></td><td data-o="pn.${it.key}.s" class="mut"></td><td data-o="pn.${it.key}.p"></td>
          <td>${rin(it, 'prate', o)}</td></tr>`;
      });
      h += `<tr class="sub"><td>${esc(G.short)} 소계 <span class="sb">평균 금리</span></td><td data-o="pg.${G.g}.b"></td><td data-o="pg.${G.g}.r"></td><td data-o="pg.${G.g}.a"></td><td data-o="pg.${G.g}.s" class="mut"></td><td data-o="pg.${G.g}.p"></td><td></td></tr>`;
    });
    if ((sc === 'hq' && sd === 'src') || (sc === 'br' && sd === 'use')) h += `<tr class="drv"><td>본지점자금 <span class="bgauto" title="본지점자금 금리는 한 칸만 있어요 — 본점 비용 = 지점 수익이 항상 같은 금리">본점·지점 공통 금리</span><div class="sb" style="color:inherit">${sc === 'hq' ? '지점에서 받음 · 본점 비용' : '본점에 맡김 · 지점 수익'}</div></td><td data-o="pg.ib.b"></td><td>${ibIn('rate')}</td><td data-o="pg.ib.a"></td><td data-o="pg.ib.s" class="mut"></td><td data-o="pg.ib.p"></td><td>${ibIn('prate')}</td></tr>`;
    h += `<tr class="tot"><td>${sd === 'src' ? '조달 합계 → 이자비용' : '운용 합계 → 이자수익'}</td><td data-o="pt.${sd}.b"></td><td data-o="pt.${sd}.r"></td><td data-o="pt.${sd}.a"></td><td>100%</td><td></td><td></td></tr>`;
    return h + '</table>';
  };
  const oth = (k, lab, hint) => { const key = `${sc}.pn.${k}`, v = bgV(key, 'plan'), pv = bgV(key, 'prev');
    return `<tr><td>${lab} <span class="sb">${hint}</span></td><td>${can ? `<input class="bgi" data-k="${key}" data-c="plan" data-sc="${sc}" inputmode="decimal" placeholder="백만원" value="${v === null ? '' : bgF(v, v % 1 ? 2 : 0)}" />` : bgF(v)}</td><td>${can ? `<input class="bgi" data-k="${key}" data-c="prev" data-sc="${sc}" inputmode="decimal" placeholder="백만원" value="${pv === null ? '' : bgF(pv, pv % 1 ? 2 : 0)}" />` : bgF(pv)}</td></tr>`; };
  return `<div class="bgsec"><h3>${BG_SC[sc]} 과목별 금리 <small>(금리를 넣으면 위 손익·진단이 바로 바뀌어요 · 엑셀에서 여러 줄 붙여넣기 가능)</small></h3>
      <div class="bgpw"><div class="bgsc"><h4 class="bgph">조 달 <small>→ 비용</small></h4>${side('src')}</div><div class="bgsc"><h4 class="bgph">운 용 <small>→ 수익</small></h4>${side('use')}</div></div></div>
    <div class="bgsec"><h3>기타 영업수익 · 비용 <small>(선택 · 단위 : 백만원 · 이자 외 수수료수익, 기타 영업비용 등 — 연간 금액)</small></h3><div class="bgsc"><table class="bgt" style="min-width:0;max-width:640px"><tr><th>항목</th><th>${L.y}</th><th>${L.prevY}</th></tr>
      ${oth('oi', '기타 영업수익', '수수료수익 등')}${oth('oc', '기타 영업비용', '이자 외 사업비용')}</table></div></div>`;
}
// 합산: 과목군별 표 + 본점·지점 비교
function bgPnlAllHtml(){
  const L = bgLabels(), P = { hq: bgPnl('hq'), br: bgPnl('br'), all: bgPnl('all') }, A = bgPnl('all', 'prev');
  const gt = (sd) => `<table class="bgt bgpt"><tr><th>과목군</th><th>평잔</th><th>평균 금리</th><th>${sd === 'src' ? '이자비용' : '이자수익'}</th><th>비중</th><th>기준 대비</th></tr>
    ${P.all.groups.filter(G => G.side === sd).map(G => `<tr><td>${esc(G.lab)}</td><td>${bgF(G.bal)}</td><td>${bgPct(G.rate)}</td><td><b>${bgF(G.amt, 1)}</b></td><td class="mut">${(G.share * 100).toFixed(1)}%</td><td class="${G.spread === null ? '' : G.spread >= 0 ? 'pos' : 'neg'}">${bgPp(G.spread)}</td></tr>`).join('')}
    <tr class="tot"><td>합계</td><td>${bgF(sd === 'src' ? P.all.srcBal : P.all.useBal)}</td><td>${bgPct(sd === 'src' ? P.all.costR : P.all.yieldR)}</td><td>${bgF(sd === 'src' ? P.all.exp : P.all.inc, 1)}</td><td>100%</td><td></td></tr></table>`;
  return `<div class="bgsec"><h3>과목군별 수익 · 비용 <small>(본점 + 지점 · 본지점자금은 내부 거래라 합산에서 상계)</small></h3>
      <div class="bgpw"><div class="bgsc"><h4 class="bgph">조 달 <small>→ 비용</small></h4>${gt('src')}</div><div class="bgsc"><h4 class="bgph">운 용 <small>→ 수익</small></h4>${gt('use')}</div></div></div>
    <div class="bgsec"><h3>본점 · 지점 손익 비교 <small>(백만원)</small></h3>${bgPnlCompare(P, A)}
      <div class="bghint">본지점 이자는 지점 수익 = 본점 비용이라 합산에서는 0이 돼요 — 본점 + 지점 사업총이익 = 합산 사업총이익. 과목별 금리는 본점·지점 탭에서 넣어요.</div></div>`;
}
function bgPnlCompare(P, A, print){
  const L = bgLabels(), ib = (p) => (p.sc === 'all' ? 0 : (p.groups.find(G => G.g === 'ib') || { amt: 0 }).amt * (p.sc === 'hq' ? -1 : 1));
  const rows = [['이자수익', (p) => p.inc], ['이자비용', (p) => -p.exp], ['순이자이익', (p) => p.nii, 'sub'], ['└ 본지점 이자 (내부)', ib, 'mut'], ['출연금', (p) => -p.contrib], ['대손충당금', (p) => -p.prov], ['기타 수익 − 비용', (p) => p.oi - p.oc], ['사업총이익 (추정)', (p) => p.gross, 'tot']];
  const rr = [['운용수익률', (p) => p.yieldR], ['조달원가율', (p) => p.costR], ['이자마진(NIM)', (p) => p.nim], ['예대금리차', (p) => (p.loanR !== null && p.depR !== null ? p.loanR - p.depR : null)]];
  const c = print ? '' : 'bgt';
  return `<div class="bgsc"><table class="${c}" style="${print ? '' : 'min-width:640px'}">${print ? '<colgroup><col style="width:25%"><col><col><col><col><col></colgroup>' : ''}<tr><th>구분</th><th>본점</th><th>지점</th><th>합산 ${L.y}</th><th>합산 ${L.prevY} 기준</th><th>증감</th></tr>
    ${rows.map(([k, f, cls]) => `<tr class="${cls === 'mut' ? '' : cls || ''}"><td class="${print ? 'l' : ''}">${k}</td><td>${bgS(f(P.hq), 1)}</td><td>${bgS(f(P.br), 1)}</td><td><b>${bgS(f(P.all), 1)}</b></td><td>${bgS(f(A), 1)}</td><td>${bgS(f(P.all) - f(A), 1)}</td></tr>`).join('')}
    ${rr.map(([k, f]) => `<tr><td class="${print ? 'l' : ''}">${k}</td><td>${bgPct(f(P.hq))}</td><td>${bgPct(f(P.br))}</td><td><b>${bgPct(f(P.all))}</b></td><td>${bgPct(f(A))}</td><td>${f(P.all) === null || f(A) === null ? '' : bgPp(f(P.all) - f(A))}</td></tr>`).join('')}</table></div>`;
}
// 총괄 화면용 요약
function bgPnlSumHtml(){
  const P = { hq: bgPnl('hq'), br: bgPnl('br'), all: bgPnl('all') }, A = bgPnl('all', 'prev');
  if (!P.all.inc && !P.all.exp) return `<div class="bgsec"><h3>💹 손익구조 (추정)</h3><div class="bghint" style="margin-top:0">과목별 금리를 넣으면 이자수익·이자비용·사업총이익이 여기에 나와요. <button class="btn small" data-tab="pnl">💹 손익구조로 →</button></div></div>`;
  const d = bgPnlDiag(P.all, 3);
  return `<div class="bgsec"><h3>💹 손익구조 (추정) <small>(평잔 × 금리)</small><span style="flex:1"></span><button class="btn small" data-tab="pnl">자세히 →</button></h3>${bgPnlKpis(P.all, A)}<div style="height:10px"></div>${bgPnlCompare(P, A)}<div style="height:6px"></div>${d.html}</div>`;
}
// 계산값 갱신 (입력칸 유지)
function bgPnlRefresh(){
  const el = $('budget'); if (!el || bgTab !== 'pnl') return;
  const sc = bgPnlSc in BG_PNL_SC ? bgPnlSc : 'all', out = $('bgPnlOut'); if (out) out.innerHTML = bgPnlOutHtml(sc);
  if (sc === 'all'){ const x = $('bgPnlAll'); if (x) x.innerHTML = bgPnlAllHtml(); return; }
  const p = bgPnl(sc), set = (k, v, cls) => el.querySelectorAll(`[data-o="${k}"]`).forEach(x => { x.innerHTML = v; if (cls !== undefined) x.className = cls; });
  const tone = (v) => (v === null ? '' : v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : '');
  p.rows.forEach(x => { if (x.drv) return;
    set(`pn.${x.key}.b`, x.has ? bgF(x.bal) : '<span class="mut">-</span>'); if (x.fixed) set(`pn.${x.key}.r`, bgPct(x.rate));
    set(`pn.${x.key}.a`, x.has ? (x.amt === null ? '<span class="neg" title="금리를 넣어주세요">금리?</span>' : bgF(x.amt, 1)) : '');
    const tot = x.side === 'use' ? p.inc : p.exp; set(`pn.${x.key}.s`, x.has && x.amt && tot ? `${((x.amt / tot) * 100).toFixed(1)}%` : '', 'mut');
    set(`pn.${x.key}.p`, x.per10 === null ? '' : bgS(x.per10, 1), tone(x.per10)); });
  p.groups.forEach(G => { set(`pg.${G.g}.b`, bgF(G.bal)); set(`pg.${G.g}.r`, bgPct(G.rate)); set(`pg.${G.g}.a`, `<b>${bgF(G.amt, 1)}</b>`); set(`pg.${G.g}.s`, `${(G.share * 100).toFixed(1)}%`, 'mut'); set(`pg.${G.g}.p`, G.spread === null ? '' : bgS(G.spread * 10, 1), tone(G.spread)); });
  el.querySelectorAll('[data-o^="ro."]').forEach(x => { const m = x.dataset.o.match(/^ro\.(.+)\.(rate|prate)$/); if (!m) return;   // 읽기 전용 금리(다른 화면에서 바뀐 값)
    const eff = bgRatesEff(m[2] === 'prate' ? 'prev' : 'plan'), k = Object.keys(BG_INT).find(z => BG_INT[z] === m[1]), v = bgV(m[1], m[2]) ?? (k ? bgN(eff[k]) : null); x.textContent = v === null ? '' : bgPct(v); });
  set('pt.src.b', bgF(p.srcBal)); set('pt.src.r', bgPct(p.costR)); set('pt.src.a', `<b>${bgF(p.exp, 1)}</b>`);
  set('pt.use.b', bgF(p.useBal)); set('pt.use.r', bgPct(p.yieldR)); set('pt.use.a', `<b>${bgF(p.inc, 1)}</b>`);
}

// 인쇄용 한 쪽
function bgPnlPrint(sc = 'all', part = 'sum'){
  if (sc !== 'all') return bgPnlPrintScope(sc, part);
  return bgPnlPrintAll();
}
// 본점 / 지점 손익 한 쪽: 요약 + 흐름 그래프 + 과목별 금리·이자 + 진단
function bgPnlPrintScope(sc, part){
  const L = bgLabels(), p = bgPnl(sc), a = bgPnl(sc, 'prev'), d = bgPnlDiag(p, 4);
  const ibAmt = (q) => (q.groups.find(G => G.g === 'ib') || { amt: 0 }).amt;
  const sumRows = [['이자수익', (q) => q.inc], ['이자비용', (q) => -q.exp], ['순이자이익', (q) => q.nii, 'sub'], [`└ 본지점 이자 (${sc === 'hq' ? '비용' : '수익'})`, (q) => ibAmt(q) * (sc === 'hq' ? -1 : 1)], ['출연금', (q) => -q.contrib], ['대손충당금', (q) => -q.prov], ['기타 수익 − 비용', (q) => q.oi - q.oc], ['사업총이익 (추정)', (q) => q.gross, 'tot']];
  const rr = [['운용수익률', (q) => q.yieldR], ['조달원가율', (q) => q.costR], ['이자마진(NIM)', (q) => q.nim], ['예대금리차', (q) => (q.loanR !== null && q.depR !== null ? q.loanR - q.depR : null)]];
  const sumT = `<table><colgroup><col style="width:34%"><col><col><col></colgroup><tr><th>구분</th><th>${L.y}</th><th>${L.prevY} 기준</th><th>증감</th></tr>
    ${sumRows.map(([k, f, cls]) => `<tr class="${cls || ''}"><td class="l">${k}</td><td><b>${bgS(f(p), 1)}</b></td><td>${bgS(f(a), 1)}</td><td>${bgS(f(p) - f(a), 1)}</td></tr>`).join('')}
    ${rr.map(([k, f]) => `<tr><td class="l">${k}</td><td><b>${bgPct(f(p))}</b></td><td>${bgPct(f(a))}</td><td>${f(p) === null || f(a) === null ? '' : bgPp(f(p) - f(a))}</td></tr>`).join('')}</table>`;
  const it = (sd) => { let h = `<table><colgroup><col style="width:34%"><col><col style="width:12%"><col><col style="width:9%"><col></colgroup><tr><th>과목</th><th>평잔</th><th>금리</th><th>${sd === 'src' ? '이자비용' : '이자수익'}</th><th>비중</th><th>10억당</th></tr>`;
    const tot = sd === 'src' ? p.exp : p.inc;
    p.groups.filter(G => G.side === sd).forEach(G => {
      const rs = p.rows.filter(x => x.g === G.g && x.has);
      if (G.g !== 'ib') rs.forEach(x => { h += `<tr><td class="l">${esc(x.lab)}</td><td>${bgF(x.bal)}</td><td>${x.rate === null ? '미입력' : bgPct(x.rate)}</td><td>${x.amt === null ? '' : bgF(x.amt, 1)}</td><td>${x.amt && tot ? ((x.amt / tot) * 100).toFixed(1) + '%' : ''}</td><td>${x.per10 === null ? '' : bgS(x.per10, 1)}</td></tr>`; });
      h += `<tr class="${G.g === 'ib' ? 'drv' : 'sub'}"><td class="l">${G.g === 'ib' ? '본지점자금 (본점·지점 공통 금리)' : esc(G.lab) + ' 소계'}</td><td>${bgF(G.bal)}</td><td>${bgPct(G.rate)}</td><td>${bgF(G.amt, 1)}</td><td>${(G.share * 100).toFixed(1)}%</td><td>${G.spread === null ? '' : bgS(G.spread * 10, 1)}</td></tr>`;
    });
    return h + `<tr class="tot"><td class="l">합계</td><td>${bgF(sd === 'src' ? p.srcBal : p.useBal)}</td><td>${bgPct(sd === 'src' ? p.costR : p.yieldR)}</td><td>${bgF(tot, 1)}</td><td>100%</td><td></td></tr></table>`; };
  const li = (x) => `<div>· ${esc(x.lab)} ${x.rate.toFixed(2)}% → 10억당 연 ${bgS(x.per10, 1)}</div>`;
  const basis = bgSet().pnlBasis === 'mid' ? `평잔 = (${L.novShort} 잔액 + ${L.y} 예산) ÷ 2` : `평잔 = ${L.y} 예산 잔액`;
  if (part === 'items') return `<div class="note" style="margin:0 0 3px">${BG_SC[sc]} 과목별 평잔 × 금리 · 10억당 = 그 과목을 10억 늘릴 때 1년 이익 변화 (기준금리 ${p.base === null || p.base === undefined ? '미정' : p.base.toFixed(2) + '%'})</div>
    <div class="two"><div><h2>조달 → 비용</h2>${it('src')}</div><div><h2>운용 → 수익</h2>${it('use')}</div></div>`;
  return `<div class="note" style="margin:0 0 3px">${BG_SC[sc]} · 평잔 × 금리로 추정 (${basis}) · 기준금리 ${p.base === null || p.base === undefined ? '미정' : p.base.toFixed(2) + '%'} (${p.baseSrc || '-'}) · 10억당 = 그 과목을 10억 늘릴 때 1년 이익 변화</div>
    <div class="two"><div><h2>${BG_SC[sc]} 손익 요약</h2>${sumT}</div><div><h2>수익 → 비용 → 사업총이익</h2><div class="ch">${bgWaterfall(p, 560, 220)}</div></div></div>
    <div class="two"><div><h2>늘리면 이익이 커지는 것</h2><div class="ck" style="columns:1">${d.up.map(li).join('') || '-'}</div></div><div><h2>줄이거나 금리를 다시 볼 것</h2><div class="ck" style="columns:1">${d.dn.map(li).join('') || '-'}</div></div></div>
    <div class="note">${d.notes.map(t => t.replace(/<[^>]+>/g, '')).join(' · ')}</div>`;
}
function bgPnlPrintAll(){
  const L = bgLabels(), P = { hq: bgPnl('hq'), br: bgPnl('br'), all: bgPnl('all') }, A = bgPnl('all', 'prev'), d = bgPnlDiag(P.all, 4);
  const gt = (sd) => `<table><colgroup><col style="width:26%"><col><col><col><col><col></colgroup><tr><th>과목군</th><th>평잔</th><th>평균 금리</th><th>${sd === 'src' ? '이자비용' : '이자수익'}</th><th>비중</th><th>기준 대비</th></tr>
    ${P.all.groups.filter(G => G.side === sd).map(G => `<tr><td class="l">${esc(G.lab)}</td><td>${bgF(G.bal)}</td><td>${bgPct(G.rate)}</td><td><b>${bgF(G.amt, 1)}</b></td><td>${(G.share * 100).toFixed(1)}%</td><td>${bgPp(G.spread)}</td></tr>`).join('')}
    <tr class="tot"><td class="l">합계</td><td>${bgF(sd === 'src' ? P.all.srcBal : P.all.useBal)}</td><td>${bgPct(sd === 'src' ? P.all.costR : P.all.yieldR)}</td><td>${bgF(sd === 'src' ? P.all.exp : P.all.inc, 1)}</td><td>100%</td><td></td></tr></table>`;
  const li = (x) => `<div>· ${P.all.sc === 'all' ? BG_SC[x.sc] + ' ' : ''}${esc(x.lab)} ${x.rate.toFixed(2)}% → 10억당 연 ${bgS(x.per10, 1)}</div>`;
  const basis = bgSet().pnlBasis === 'mid' ? `평잔 = (${L.novShort} 잔액 + ${L.y} 예산) ÷ 2` : `평잔 = ${L.y} 예산 잔액`;
  return `<div class="note" style="margin:0 0 3px">평잔 × 금리로 추정 (${basis}) · 기준금리 ${P.all.base === null || P.all.base === undefined ? '미정' : P.all.base.toFixed(2) + '%'} (${P.all.baseSrc || '-'}) · 본지점 이자는 합산에서 상계</div>
    <div class="two"><div><h2>본점 · 지점 손익 비교</h2>${bgPnlCompare(P, A, true)}</div><div><h2>수익 → 비용 → 사업총이익 <small>(합산)</small></h2><div class="ch">${bgWaterfall(P.all, 560, 200)}</div></div></div>
    <div class="two"><div><h2>조달 → 비용 <small>(과목군)</small></h2>${gt('src')}</div><div><h2>운용 → 수익 <small>(과목군)</small></h2>${gt('use')}</div></div>
    <div class="two"><div><h2>늘리면 이익이 커지는 것</h2><div class="ck" style="columns:1">${d.up.map(li).join('') || '-'}</div></div><div><h2>줄이거나 금리를 다시 볼 것</h2><div class="ck" style="columns:1">${d.dn.map(li).join('') || '-'}</div></div></div>
    <div class="note">${d.notes.map(t => t.replace(/<[^>]+>/g, '')).join(' · ')}</div>`;
}
// 엑셀 시트
function bgPnlSheet(){
  const L = bgLabels(), aoa = [[`${L.y}년 손익구조 추정 (평잔 × 금리, 단위: 백만원)`], [], ['구분', '조달/운용', '과목군', '과목', '평잔', `${L.y} 금리(%)`, '이자', '10억당 기여']];
  for (const sc of ['hq', 'br']){ const p = bgPnl(sc);
    p.rows.forEach(x => aoa.push([BG_SC[sc], x.side === 'src' ? '조달(비용)' : '운용(수익)', x.drv ? '본지점자금' : (BG_GROUPS.find(G => G.g === x.g) || {}).short, x.lab, x.has ? Math.round(x.bal * 100) / 100 : null, x.rate, x.amt === null ? null : Math.round(x.amt * 100) / 100, x.per10 === null ? null : Math.round(x.per10 * 100) / 100])); }
  aoa.push([], ['요약', '본점', '지점', '합산', `합산 ${L.prevY} 기준`]);
  const P = { hq: bgPnl('hq'), br: bgPnl('br'), all: bgPnl('all') }, A = bgPnl('all', 'prev'), r2 = (v) => (v === null ? null : Math.round(v * 100) / 100);
  [['이자수익', (p) => p.inc], ['이자비용', (p) => p.exp], ['순이자이익', (p) => p.nii], ['출연금', (p) => p.contrib], ['대손충당금', (p) => p.prov], ['기타수익', (p) => p.oi], ['기타비용', (p) => p.oc], ['사업총이익(추정)', (p) => p.gross],
    ['운용수익률(%)', (p) => p.yieldR], ['조달원가율(%)', (p) => p.costR], ['이자마진 NIM(%)', (p) => p.nim]].forEach(([k, f]) => aoa.push([k, r2(f(P.hq)), r2(f(P.br)), r2(f(P.all)), r2(f(A))]));
  return aoa;
}
