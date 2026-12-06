// 경영기획 > 예산편성 — 엑셀 「예산편성기초자료」(2025년도 시트 + 예산검토서식)의 구조·수식을 화면으로 옮긴 것.
// 본점·지점 담당자가 같은 화면에서 각자 과목의 [전년 예산 · 전년 11월말 잔액 · 1~11월 평잔·이자(실효금리 자동) · 새해 예산]을 입력하면(칸마다 바로 저장·실시간 반영),
// 총괄에서 합산·조달=운용 균형·상환준비예치금(예수금×10%)·본지점자금·분담금(예금자보호·농신보·서민금융 출연금, 본지점·자금수수 이자)을 자동 계산한다.
// 엑셀 수식 대응:
//   예수금 = 요구불 + 저축성(본점·지점) / 자금조달 총계 = 예수금 + 자금수수 + 차입금(정책자금)
//   자금운용 총계 = 상호금융대출(본점·지점) + 정책자금대출 + 대내예치(중앙회) + 대외예치(본점·지점)
//   본지점자금(내부손익 차액) = 지점 조달(지점 예수금) − 지점 운영(지점 대출 + 지점 대외예치) → 본점 조달 / 지점 운용으로 들어가 본점·지점 각각 균형
//   상환준비예치금 = 예수금 합계 × 10% (일치 검사) / 조달운영 검토 = 조달 총계 − 운용 총계 = 0
//   예금자보호 출연금 = 예수금 × 0.15% / 농신보 출연금 = (일반대출 + 예탁금대출) × 0.013% / 서민금융진흥원 출연금 = 같은 기준 × 0.045%
//   본지점 이자 = 본지점자금 × 금리 / 자금수수 이자 = 요구불 × 금리 + 저축성 × 금리
// 금액 단위 백만원. 실제 금액·내부 금리는 저장소(공개)에 넣지 않고 DB(budget_years / budget_vals / budget_submit)에만 둔다.
// 전역(sb, $, esc, me, meRow, nameOf, kstToday, toast)과 appraisal.js 의 apPreview / apSettings / AP_FONT 를 함께 쓴다.

const BG_SC = { hq: '본점', br: '지점' };
const BG_GROUPS = [
  { g: 'dd', side: 'src', lab: '예수금 · 요구불', short: '요구불', sc: ['hq', 'br'] },
  { g: 'sv', side: 'src', lab: '예수금 · 저축성', short: '저축성', sc: ['hq', 'br'] },
  { g: 'xf', side: 'src', lab: '자금수수', short: '자금수수', sc: ['hq'] },
  { g: 'bw', side: 'src', lab: '차입금', short: '차입금', sc: ['hq'] },
  { g: 'ln', side: 'use', lab: '대출 · 상호금융대출', short: '상호대출', sc: ['hq', 'br'] },
  { g: 'pl', side: 'use', lab: '대출 · 정책자금대출', short: '정책대출', sc: ['hq'] },
  { g: 'in', side: 'use', lab: '예치금 · 대내(중앙회)', short: '대내예치', sc: ['hq'] },
  { g: 'ex', side: 'use', lab: '예치금 · 대외', short: '대외예치', sc: ['hq', 'br'] },
];
// [id, 이름, 상위 과목, 태그] — 태그 agri = 농신보·서민금융 출연금 기준(일반대출 + 예탁금대출), reserve = 상환준비예치금
const BG_DEF = {
  dd: [['ord', '보통예탁금'], ['jr', '자립', '자립예탁금'], ['kn', '큰나무자립', '자립예탁금'], ['fr', '자유저축예탁금'], ['co', '기업자유예탁금']],
  sv: [['td', '정기예탁', '정기예탁금'], ['tdm', '상부상조', '정기예탁금'], ['moa', '모아모아', '정기예탁금'], ['sj', 'SJ숲처럼', '정기예탁금'], ['ms', '만세예탁', '정기예탁금'],
    ['is', '정기적금'], ['ism', '상부상조(적금)'], ['fi', '자유적립적금'], ['sc', '장학적금'], ['hj', '재형저축']],
  xf: [['dd', '요구불'], ['sv', '저축성']],
  bw: [['pol', '정책자금']],
  ln: [['ri', '정기적금', '범위내대출'], ['rf', '자유적립', '범위내대출'], ['rt', '정기예탁', '범위내대출'], ['gen', '일반대출', '', ['agri']],
    ['dj', '자립예탁', '예탁금대출', ['agri']], ['df', '자유저축', '예탁금대출', ['agri']], ['dc', '기업자유', '예탁금대출', ['agri']],
    ['hs', '주택자금대출'], ['ag', '농림업자우대대출'], ['fo', '산림사업종합자금(자체)']],
  pl: [['gov', '정책자금대출(국고)']],
  in: [['rsv', '상환준비예치금', '', ['reserve']], ['m1', '1개월', '중앙회 정기예탁금'], ['m3', '3개월', '중앙회 정기예탁금'], ['m6', '6개월', '중앙회 정기예탁금'],
    ['m12', '12개월', '중앙회 정기예탁금'], ['m24', '24개월', '중앙회 정기예탁금'], ['m36', '36개월', '중앙회 정기예탁금'], ['hw', '환담보예치금'], ['lump', '중앙회일시자금'], ['hl', '환일시자금']],
  'ex.hq': [['oc', '타조합예치'], ['oi', '타기관예치']],
  'ex.br': [['oi', '타기관예치']],
};
// 엑셀(2025년도 시트) 위치 → 항목: [키, 행, 좌(L: 라벨 E/F·값 G/H) | 우(R: 라벨 O/P·값 Q/R), 라벨 확인용 글자]
const BG_XL = [
  ['hq.dd.ord', 3, 'L', '보통'], ['hq.dd.jr', 5, 'L', '자립'], ['hq.dd.kn', 6, 'L', '큰나무'], ['hq.dd.fr', 7, 'L', '자유저축'], ['hq.dd.co', 8, 'L', '기업자유'],
  ['br.dd.ord', 10, 'L', '보통'], ['br.dd.jr', 12, 'L', '자립'], ['br.dd.kn', 13, 'L', '큰나무'], ['br.dd.fr', 14, 'L', '자유저축'], ['br.dd.co', 15, 'L', '기업자유'],
  ['hq.sv.td', 19, 'L', '정기예탁'], ['hq.sv.tdm', 20, 'L', '상부상조'], ['hq.sv.sj', 21, 'L', 'SJ'], ['hq.sv.ms', 22, 'L', '만세'], ['hq.sv.is', 23, 'L', '정기적금'],
  ['hq.sv.ism', 24, 'L', '상부상조'], ['hq.sv.fi', 25, 'L', '자유적립'], ['hq.sv.sc', 26, 'L', '장학'], ['hq.sv.hj', 27, 'L', '재형'],
  ['br.sv.td', 31, 'L', '정기예탁'], ['br.sv.tdm', 32, 'L', '상부상조'], ['br.sv.moa', 33, 'L', '모아'], ['br.sv.sj', 34, 'L', 'SJ'], ['br.sv.ms', 35, 'L', '만세'],
  ['br.sv.is', 36, 'L', '정기적금'], ['br.sv.ism', 37, 'L', '상부상조'], ['br.sv.fi', 38, 'L', '자유적립'], ['br.sv.sc', 39, 'L', '장학'], ['br.sv.hj', 40, 'L', '재형'],
  ['hq.xf.dd', 45, 'L', '요구불'], ['hq.xf.sv', 46, 'L', '저축성'], ['hq.bw.pol', 48, 'L', '정책'],
  ['hq.ln.ri', 4, 'R', '정기적금'], ['hq.ln.rf', 5, 'R', '자유적립'], ['hq.ln.rt', 6, 'R', '정기예탁'], ['hq.ln.gen', 7, 'R', '일반'], ['hq.ln.dj', 9, 'R', '자립'],
  ['hq.ln.df', 10, 'R', '자유저축'], ['hq.ln.dc', 11, 'R', '기업자유'], ['hq.ln.hs', 12, 'R', '주택'], ['hq.ln.ag', 13, 'R', '농림'], ['hq.ln.fo', 14, 'R', '산림'],
  ['br.ln.ri', 17, 'R', '정기적금'], ['br.ln.rf', 18, 'R', '자유적립'], ['br.ln.rt', 19, 'R', '정기예탁'], ['br.ln.gen', 20, 'R', '일반'], ['br.ln.dj', 22, 'R', '자립'],
  ['br.ln.df', 23, 'R', '자유저축'], ['br.ln.dc', 24, 'R', '기업자유'], ['br.ln.hs', 25, 'R', '주택'], ['br.ln.ag', 26, 'R', '농림'],
  ['hq.pl.gov', 29, 'R', '정책'],
  ['hq.in.rsv', 32, 'R', '상환준비'], ['hq.in.m1', 35, 'R', '1개월'], ['hq.in.m3', 36, 'R', '3개월'], ['hq.in.m6', 37, 'R', '6개월'], ['hq.in.m12', 38, 'R', '12개월'],
  ['hq.in.m24', 39, 'R', '24개월'], ['hq.in.m36', 40, 'R', '36개월'], ['hq.in.hw', 41, 'R', '환담보'], ['hq.in.lump', 42, 'R', '중앙회일시'], ['hq.in.hl', 43, 'R', '환일시'],
  ['hq.ex.oc', 45, 'R', '타조합'], ['hq.ex.oi', 46, 'R', '타기관'], ['br.ex.oi', 47, 'R', '타기관'],
];
// 요율(%) — 법정 출연금 요율만 기본값으로 두고, 내부 금리(본지점·자금수수)는 엑셀 불러오기나 설정에서 입력
const BG_RATES = [['depins', '예금자보호기금 출연금', '예수금 평잔 ×', 0.15], ['agri', '농신보 출연금', '일반·예탁금대출 평잔 ×', 0.013], ['kinfa', '서민금융진흥원 출연금', '일반·예탁금대출 평잔 ×', 0.045],
  ['ib', '본지점자금 이자', '본지점자금 ×', null], ['xfdd', '자금수수 이자(요구불)', '자금수수 요구불 ×', null], ['xfsv', '자금수수 이자(저축성)', '자금수수 저축성 ×', null]];
const BG_SERIES = { prev: '#9aa3b2', nov: '#00a888', plan: '#257de0' };   // 전년 예산(기준, 회색) · 11월말 잔액(청록) · 새해 예산(파랑)
const BG_CAT = ['#257de0', '#f47230', '#00b894', '#f2a600'];              // 구성 차트 (dataviz 기본 범주색 1~4 순서)

let bgPerfY = {}, bgYears = [], bgYear = 0, bgVals = new Map(), bgSubmit = [], bgLoaded = false, bgLoading = false, bgSetDraft = null, bgItemsCache = null;
let bgTab = (() => { try { return localStorage.getItem('bgTab') || ''; } catch (e) { return ''; } })();
const BG_VIEWS = { all: '전체', bal: '잔액 편성', pnl: '금리 · 손익' };   // 본점·지점 입력 표에서 보이는 열
let bgView = (() => { try { return localStorage.getItem('bgView') || 'all'; } catch (e) { return 'all'; } })();
let bgChkOpen = false;   // 점검 목록: 문제(⛔)만 늘 보이고 나머지는 펼쳐서
const bgFoldSt = (() => { try { return JSON.parse(localStorage.getItem('bgFold') || '{}'); } catch (e) { return {}; } })();
const bgFold = (id, def) => (id in bgFoldSt ? !!bgFoldSt[id] : def);
// 접었다 펼치는 카드 (펼침 상태는 브라우저에 기억) — 총괄·본점·지점·손익구조 공통
const bgFoldBox = (id, title, sub, body, def) => `<details class="bgsec bgfold" data-fold="${id}"${bgFold(id, def) ? ' open' : ''}><summary><h3>${title} ${sub ? `<small>${sub}</small>` : ''}</h3></summary>${body}</details>`;
const bgPending = new Map();   // 저장 대기 중인 칸 (key|col → timer)

const bgCanView = () => !!(meRow && (meRow.is_admin || meRow.perm_debt || meRow.perm_budget_hq || meRow.perm_budget_br));
const bgAdmin = () => !!(meRow && meRow.is_admin);
const bgCur = () => bgYears.find(y => y.year === bgYear) || null;
const bgLocked = () => !!(bgCur() && bgCur().locked);
const bgCanEdit = (sc) => !!(meRow && (meRow.is_admin || (sc === 'hq' ? meRow.perm_budget_hq : meRow.perm_budget_br))) && (!bgLocked() || bgAdmin());
function bgSet(y){
  const s = Object.assign({}, (y || bgCur() || {}).settings || {});
  s.rates = Object.assign(Object.fromEntries(BG_RATES.map(([k, , , d]) => [k, d])), s.rates || {});
  s.reservePct = s.reservePct ?? 10; s.reserveAuto = s.reserveAuto !== false; s.balanceItem = s.balanceItem || 'hq.in.m12';
  s.round = s.round ?? 10; s.pnlBasis = s.pnlBasis || 'plan'; s.provBase = s.provBase || 'nov'; s.provLoans = s.provLoans || 'ln'; s.ftp = s.ftp ?? null; s.growth = Object.assign({}, s.growth || {}); s.extra = s.extra || [];
  s.baseDate = s.baseDate || `${(y || bgCur() || { year: bgYear }).year - 1}-11-30`;
  return s;
}
// 화면용 숫자
const bgN = (x) => (x === null || x === undefined || x === '' || !isFinite(Number(x)) ? null : Number(x));
const bgF = (n, dp = 0) => (n === null || n === undefined || !isFinite(n) ? '' : Number(n).toLocaleString('ko-KR', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
const bgS = (n, dp = 0) => (n === null || n === undefined || !isFinite(n) ? '' : (n > 0 ? '+' : n < 0 ? '−' : '±') + bgF(Math.abs(n), dp));
const bgP = (a, b) => (a === null || b === null || !b ? '' : `${((a / b) * 100).toFixed(1)}%`);
const bgParse = (s) => { const t = String(s ?? '').replace(/[,\s]/g, '').replace(/[−–]/g, '-'); if (t === '' || t === '-') return null; const v = Number(t); return isFinite(v) ? Math.round(v * 100) / 100 : NaN; };
const bgRound = (v, u) => (u > 0 ? Math.round(v / u) * u : Math.round(v));
const bgLabels = () => { const s = bgSet(), y = bgYear, m = +String(s.baseDate).slice(5, 7) || 11, by = String(s.baseDate).slice(0, 4);
  return { prev: `${y - 1} 예산`, nov: `${by}.${m}월말 잔액`, plan: `${y} 예산`, novShort: `${m}월말`, avg: `${by}.1~${m}월 평잔`, int: `${by}.1~${m}월 이자`, avgShort: `1~${m}월 평잔`, intShort: `1~${m}월 이자`, prevY: y - 1, y }; };
// 기준일까지 실적(평잔·이자) → 연환산 실효금리(%): 이자 ÷ 평잔 × (연 일수 ÷ 1/1~기준일 일수)
function bgAnn(){ const d = String(bgSet().baseDate), y = +d.slice(0, 4), t = Date.UTC(y, +d.slice(5, 7) - 1, +d.slice(8, 10)), n = Math.round((t - Date.UTC(y, 0, 1)) / 864e5) + 1, yd = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
  return isFinite(n) && n > 0 ? { days: n, yd, f: yd / n } : { days: 334, yd: 365, f: 365 / 334 }; }
const bgEr = (int, avg) => (int === null || int === undefined || !avg ? null : (int / avg) * 100 * bgAnn().f);
const bgErF = (v) => (v === null || !isFinite(v) ? '' : `${v.toFixed(2)}%`);
// 과목 묶음의 실적 합계 — 이율은 평잔·이자가 둘 다 있는 과목만으로 계산 (한쪽만 넣은 과목이 이율을 왜곡하지 않게)
function bgAct(its){ let avg = 0, int = 0, ba = 0, has = false, hasI = false;
  its.forEach(it => { const a = bgV(it.key, 'avg'), i = bgV(it.key, 'int'); if (a !== null){ avg += a; has = true; } if (i !== null){ int += i; hasI = true; } if (a && i !== null) ba += a; });
  const ii = its.reduce((x, it) => x + (bgV(it.key, 'avg') && bgV(it.key, 'int') !== null ? bgV(it.key, 'int') : 0), 0);
  return { avg: has ? avg : null, int: hasI ? int : null, er: ba ? bgEr(ii, ba) : null }; }

function bgItems(){
  if (bgItemsCache && bgItemsCache.y === bgYear) return bgItemsCache.list;
  const s = bgSet(), list = [];
  for (const sc of ['hq', 'br']) for (const G of BG_GROUPS){
    if (!G.sc.includes(sc)) continue;
    (BG_DEF[`${G.g}.${sc}`] || BG_DEF[G.g]).forEach(([id, lab, sub, tags]) => list.push({ key: `${sc}.${G.g}.${id}`, sc, g: G.g, side: G.side, lab, sub: sub || '', tags: tags || [] }));
    s.extra.filter(x => x.sc === sc && x.g === G.g).forEach(x => list.push({ key: x.key, sc, g: G.g, side: G.side, lab: x.lab, sub: x.sub || '', tags: x.tags || [], extra: true }));
  }
  bgItemsCache = { y: bgYear, list }; return list;
}
// 연 목표(현황판 perf_year와 같은 값, 백만원): 수신 = 예수금(요구불+저축성), 여신 = 상호금융대출 — 예산검토서식의 수신예산(A)·여신예산(E)와 같은 기준
function bgTargets(y = bgYear){ const r = bgPerfY[y] || {}, n = (v) => (v === null || v === undefined ? null : Number(v)); return { dep: { hq: n(r.dep_hq_t), br: n(r.dep_br_t) }, loan: { hq: n(r.loan_hq_t), br: n(r.loan_br_t) } }; }
const bgHasTarget = (t = bgTargets()) => [t.dep.hq, t.dep.br, t.loan.hq, t.loan.br].some(v => v !== null);
const bgEok = (v) => (v === null || v === undefined ? '' : `${bgF(v)} (${bgF(v / 100, v % 100 ? 1 : 0)}억)`);
// 목표 대비 입력값: kind dep|loan, sc hq|br|all
function bgTgtRow(kind, sc, c){ const t = bgTargets()[kind], tv = sc === 'all' ? (t.hq === null && t.br === null ? null : (t.hq || 0) + (t.br || 0)) : t[sc];
  const val = (cc) => (kind === 'dep' ? (sc === 'hq' ? cc.depHq : sc === 'br' ? cc.depBr : cc.dep) : (sc === 'all' ? cc.S.hq.ln + cc.S.br.ln : cc.S[sc].ln));
  return { t: tv, v: val(c || bgCalc('plan')), val }; }
const bgV = (key, col) => { const r = bgVals.get(`${key}|${col}`); return r ? bgN(r.val) : null; };
// 내부금리(본지점자금 · 자금수수 요구불/저축성): 본점 입력 화면(본지점자금 줄·자금수수 과목 줄)에서 입력한 값(hq.ib / hq.xf.dd / hq.xf.sv 의 rate·prate) → 없으면 ⚙ 설정 요율
// 본지점자금 금리는 hq.ib 한 칸만 두어 본점 비용 = 지점 수익이 항상 같은 금리
const BG_INT = { ib: 'hq.ib', xfdd: 'hq.xf.dd', xfsv: 'hq.xf.sv' };
function bgRatesEff(col = 'plan', y){
  const s = bgSet(y), rc = col === 'prev' ? 'prate' : 'rate', out = Object.assign({}, s.rates);
  Object.entries(BG_INT).forEach(([k, key]) => { const v = bgV(key, rc) ?? (rc === 'prate' ? bgV(key, 'rate') : null); if (v !== null) out[k] = v; });
  return out;
}

// ---------- 계산 (화면·총괄·인쇄·엑셀 공통) ----------
function bgCalc(col){
  const s = bgSet(), items = bgItems(), r = bgRatesEff(col), S = { hq: {}, br: {} }, agri = { hq: 0, br: 0 }, xf = { dd: 0, sv: 0 };
  BG_GROUPS.forEach(G => { S.hq[G.g] = 0; S.br[G.g] = 0; });
  const autoRes = col === 'plan' && s.reserveAuto;
  items.forEach(it => {
    if (autoRes && it.tags.includes('reserve')) return;
    const v = bgV(it.key, col) || 0; S[it.sc][it.g] += v;
    if (it.tags.includes('agri')) agri[it.sc] += v;
    if (it.key === 'hq.xf.dd') xf.dd += v; else if (it.g === 'xf') xf.sv += v;
  });
  const depHq = S.hq.dd + S.hq.sv, depBr = S.br.dd + S.br.sv, dep = depHq + depBr, resReq = dep * s.reservePct / 100;
  const res = autoRes ? Math.round(resReq) : (bgV('hq.in.rsv', col) || 0);
  if (autoRes) S.hq.in += res;
  const side = (sc, sd) => BG_GROUPS.filter(G => G.side === sd).reduce((a, G) => a + S[sc][G.g], 0);
  const ib = side('br', 'src') - side('br', 'use');
  const src = side('hq', 'src') + side('br', 'src'), use = side('hq', 'use') + side('br', 'use');
  const pc = (x, k) => (r[k] === null || r[k] === undefined || r[k] === '' ? null : x * Number(r[k]) / 100);
  const contrib = {
    depins: { hq: pc(depHq, 'depins'), br: pc(depBr, 'depins') },
    agri: { hq: pc(agri.hq, 'agri'), br: pc(agri.br, 'agri') },
    kinfa: { hq: pc(agri.hq, 'kinfa'), br: pc(agri.br, 'kinfa') },
    ib: pc(ib, 'ib'), xf: (pc(xf.dd, 'xfdd') ?? 0) + (pc(xf.sv, 'xfsv') ?? 0), xfOk: r.xfdd !== null && r.xfdd !== '' || r.xfsv !== null && r.xfsv !== '',
  };
  const sumC = (sc) => [contrib.depins[sc], contrib.agri[sc], contrib.kinfa[sc]].reduce((a, b) => a + (b || 0), 0);
  contrib.hqTotal = sumC('hq'); contrib.brTotal = sumC('br'); contrib.total = contrib.hqTotal + contrib.brTotal;
  // 엑셀 「예산검토서식」: 본점 A 수신·B 자금수수·C 본지점자금 / E 여신·G 여유자금운용, 지점 A 수신 / E 여신·F 본지점자금·G 여유자금 (정책자금 차입·대출은 서식 밖)
  const review = {
    hq: { A: depHq, B: S.hq.xf, C: ib, E: S.hq.ln, F: 0, G: S.hq.in + S.hq.ex },
    br: { A: depBr, B: S.br.xf, C: 0, E: S.br.ln, F: ib, G: S.br.ex },
  };
  ['hq', 'br'].forEach(k => { const v = review[k]; v.D = v.A + v.B + v.C; v.H = v.E + v.F + v.G; });
  return { S, agri, xf, depHq, depBr, dep, resReq, res, autoRes, ib, src, use, diff: src - use, hqSrc: side('hq', 'src') + ib, hqUse: side('hq', 'use'), brSrc: side('br', 'src'), brUse: side('br', 'use') + ib,
    side, contrib, review, policy: { bw: S.hq.bw, pl: S.hq.pl } };
}
// 그룹 합계 (본점+지점)
const bgG = (c, g) => c.S.hq[g] + c.S.br[g];
// 대손충당금 (예산 손익용, 백만원): 자동 = 대출 증가분 × 요율 + 추가 = 연체채권·건전성 재분류 금액 × 요율
//  키: {sc}.pv.ar(자동 요율) · {sc}.pv.od / odr(연체채권 금액·요율) · {sc}.pv.rc / rcr(재분류 금액·요율) — col plan, {sc}.pv.tot — col prev(전년 전입액, 수기)
//  대출 = 상호금융대출(⚙ 설정에서 정책자금대출 포함 가능), 증가분 기준 = 11월말 잔액(⚙ 설정에서 전년 예산으로 변경, 11월말이 비면 전년 예산)
const BG_PV = [['od', '연체채권 추가충당금'], ['rc', '건전성 재분류 추가충당금']];
function bgProv(sc, col = 'plan'){
  if (sc === 'all'){ const h = bgProv('hq', col), b = bgProv('br', col);
    return { all: true, plan: h.plan + b.plan, base: h.base + b.base, growth: h.growth + b.growth, auto: (h.auto ?? 0) + (b.auto ?? 0), autoMiss: h.autoMiss || b.autoMiss,
      lines: BG_PV.map(([k, lab], i) => ({ k, lab, amt: (h.lines[i].amt || 0) + (b.lines[i].amt || 0), v: h.lines[i].v + b.lines[i].v })), add: h.add + b.add, total: h.total + b.total, baseLab: h.baseLab, prevSet: h.prevSet || b.prevSet, rates: [h.rate, b.rate] }; }
  if (col !== 'plan'){ const v = col === 'prev' ? bgV(`${sc}.pv.tot`, 'prev') : null; return { plan: 0, base: 0, growth: 0, auto: 0, lines: BG_PV.map(([k, lab]) => ({ k, lab, amt: null, rt: null, v: 0 })), add: 0, total: v ?? 0, prevSet: v !== null }; }
  const s = bgSet(), gs = s.provLoans === 'lnpl' ? ['ln', 'pl'] : ['ln'], its = bgItems().filter(it => it.sc === sc && gs.includes(it.g));
  const sum = (c) => its.reduce((a, it) => a + (bgV(it.key, c) || 0), 0), hasNov = its.some(it => bgV(it.key, 'nov') !== null), useNov = s.provBase !== 'prev' && hasNov;
  const plan = sum('plan'), base = useNov ? sum('nov') : sum('prev'), growth = plan - base, rate = bgV(`${sc}.pv.ar`, 'plan');
  const auto = rate === null ? null : (Math.max(0, growth) * rate) / 100;
  const lines = BG_PV.map(([k, lab]) => { const amt = bgV(`${sc}.pv.${k}`, 'plan'), rt = bgV(`${sc}.pv.${k}r`, 'plan'); return { k, lab, amt, rt, v: amt !== null && rt !== null ? (amt * rt) / 100 : 0 }; });
  const add = lines.reduce((a, x) => a + x.v, 0);
  return { plan, base, growth, rate, auto, autoMiss: rate === null && growth > 0, lines, add, total: (auto || 0) + add, baseLab: useNov ? bgLabels().novShort + ' 잔액' : bgLabels().prev, prevSet: bgV(`${sc}.pv.tot`, 'prev') !== null };
}
// 과목 한 칸의 계산값 (상환준비예치금 자동이면 계산값)
function bgCell(it, col, c){ if (col === 'plan' && it.tags.includes('reserve') && bgSet().reserveAuto) return (c || bgCalc('plan')).res; return bgV(it.key, col); }
function bgProp(it){
  if (it.tags.includes('reserve') && bgSet().reserveAuto) return null;
  const s = bgSet(), base = bgV(it.key, 'nov') ?? bgV(it.key, 'prev'); if (base === null) return null;
  const g = Number(s.growth[it.g] ?? 0) || 0; return bgRound(base * (1 + g / 100), Number(s.round) || 0);
}

// 경고·점검 목록 (총괄·각 화면 상단·입력완료·확정 때 사용)
function bgChecks(){
  const c = bgCalc('plan'), s = bgSet(), L = bgLabels(), out = [], items = bgItems();
  const anyPlan = items.some(it => bgV(it.key, 'plan') !== null);
  if (!anyPlan) { out.push({ lv: 'info', t: `${L.y} 예산이 아직 입력되지 않았어요. 본점·지점 화면에서 과목별로 입력하세요.` }); return { list: out, c }; }
  if (Math.abs(c.diff) >= 0.5) out.push({ lv: 'bad', t: c.diff > 0 ? `조달이 운용보다 ${bgF(c.diff)} 많아요 → 운용 ${bgF(c.diff)} 부족 (예치금·대출 편성을 늘리거나 조달을 줄이세요)` : `운용이 조달보다 ${bgF(-c.diff)} 많아요 → 조달 ${bgF(-c.diff)} 부족 (수신·자금수수를 늘리거나 운용을 줄이세요)`, fix: 'balance' });
  else out.push({ lv: 'ok', t: `조달 총계 = 운용 총계 (${bgF(c.src)}) 일치` });
  const tg = bgTargets();
  if (!bgHasTarget(tg)) out.push({ lv: 'warn', t: `${L.y}년 수신·여신 목표가 없어요 (⚙ 설정 또는 현황판 ⚙ 목표에서 입력)` });
  else { const bad = [];
    [['dep', '수신'], ['loan', '여신']].forEach(([k, n]) => ['hq', 'br'].forEach(sc => { const r = bgTgtRow(k, sc, c); if (r.t === null) return; const d = r.v - r.t;
      if (Math.abs(d) >= 0.5){ bad.push(1); out.push({ lv: 'bad', t: `${BG_SC[sc]} ${n} ${L.y} 예산 ${bgF(r.v)} — 목표 ${bgF(r.t)}보다 ${bgF(Math.abs(d))} ${d < 0 ? '부족' : '초과'} (${n === '수신' ? '예수금 요구불+저축성' : '상호금융대출'} 합계 기준)`, sc, fix: 'alloc', kind: k }); } }));
    if (!bad.length) out.push({ lv: 'ok', t: `수신·여신 예산 = ${L.y} 목표 일치 (수신 ${bgF((tg.dep.hq || 0) + (tg.dep.br || 0))} · 여신 ${bgF((tg.loan.hq || 0) + (tg.loan.br || 0))})` }); }
  if (!c.autoRes){ if (Math.abs(c.res - c.resReq) >= 0.5) out.push({ lv: 'bad', t: `상환준비예치금 ${bgF(c.res)} ≠ 예수금 합계 × ${s.reservePct}% = ${bgF(c.resReq, 1)} (불일치)` }); else out.push({ lv: 'ok', t: `상환준비예치금 = 예수금 × ${s.reservePct}% 일치` }); }
  else out.push({ lv: 'ok', t: `상환준비예치금 자동 = 예수금 ${bgF(c.dep)} × ${s.reservePct}% = ${bgF(c.res)}` });
  if (c.ib < 0) out.push({ lv: 'warn', t: `지점 운용(${bgF(c.brUse - c.ib)})이 지점 조달(${bgF(c.brSrc)})보다 많아 본점에서 ${bgF(-c.ib)} 지원해야 해요 (본지점자금 음수)` });
  if (Math.abs(c.policy.bw - c.policy.pl) >= 0.5) out.push({ lv: 'warn', t: `정책자금 차입(${bgF(c.policy.bw)})과 정책자금대출(${bgF(c.policy.pl)})이 달라요 — 예산검토서식(본점 조달=운용)이 ${bgF(c.policy.bw - c.policy.pl)} 어긋나요` });
  ['hq', 'br'].forEach(sc => {
    const miss = items.filter(it => it.sc === sc && !(it.tags.includes('reserve') && s.reserveAuto) && bgV(it.key, 'plan') === null && ((bgV(it.key, 'prev') || 0) !== 0 || (bgV(it.key, 'nov') || 0) !== 0));
    if (miss.length) out.push({ lv: 'warn', t: `${BG_SC[sc]}: ${L.prevY} 예산이나 ${L.novShort} 잔액이 있는데 ${L.y} 예산이 빈 과목 ${miss.length}개 (${miss.slice(0, 4).map(it => (it.sub ? it.sub + ' ' : '') + it.lab).join(', ')}${miss.length > 4 ? ' 외' : ''})`, sc });
    const low = items.filter(it => it.sc === sc && (it.side === 'src' && (it.g === 'dd' || it.g === 'sv')) && bgV(it.key, 'plan') !== null && bgV(it.key, 'nov') !== null && bgV(it.key, 'plan') < bgV(it.key, 'nov'));
    if (low.length) out.push({ lv: 'info', t: `${BG_SC[sc]}: ${L.y} 수신 예산이 ${L.novShort} 잔액보다 낮은 과목 ${low.length}개 (${low.slice(0, 3).map(it => it.lab).join(', ')}${low.length > 3 ? ' 외' : ''}) — 감소 계획이 맞는지 확인`, sc });
  });
  ['hq', 'br'].forEach(sc => { const pv = bgProv(sc); if (pv.autoMiss) out.push({ lv: 'info', t: `${BG_SC[sc]} 대출이 ${bgF(pv.growth)} 늘어나는데 대손충당금 요율이 없어요 (분담금 표에서 입력)` }); });
  const rs = bgRatesEff(); if (rs.ib === null || rs.ib === '') out.push({ lv: 'info', t: '본지점자금 금리가 없어요 — 🏢 본점 입력 화면의 본지점자금 줄에서 넣어주세요 (본지점 이자 계산 안 됨)' });
  return { list: out, c };
}

// ---------- 불러오기 ----------
async function loadBudget(){
  if (!bgCanView() || bgLoading) return; bgLoading = true;
  try {
    const { data: ys, error } = await sb.from('budget_years').select('*').order('year', { ascending: false });
    if (error){ console.warn('예산편성 불러오기 실패', error.message); return; }
    bgYears = ys || []; bgItemsCache = null;
    const py = await sb.from('perf_year').select('year,dep_hq_t,dep_br_t,loan_hq_t,loan_br_t'); if (!py.error) bgPerfY = Object.fromEntries((py.data || []).map(r => [r.year, r]));
    if (!bgYears.some(y => y.year === bgYear)) bgYear = bgYears.length ? bgYears[0].year : 0;
    await bgLoadYear();
    bgLoaded = true;
  } finally { bgLoading = false; }
  if (typeof divn !== 'undefined' && divn === 'plan' && typeof plTab !== 'undefined' && plTab === 'budget') renderBudget();
}
async function bgLoadYear(){
  bgVals = new Map(); bgSubmit = []; bgSetDraft = null; bgItemsCache = null; if (!bgYear) return;
  const all = []; let from = 0;
  for (;;){ const { data, error } = await sb.from('budget_vals').select('item,scope,col,val,updated_by,updated_at').eq('year', bgYear).range(from, from + 999); if (error) break; all.push(...(data || [])); if (!data || data.length < 1000) break; from += 1000; }
  all.forEach(r => bgVals.set(`${r.item}|${r.col}`, { val: r.val, by: r.updated_by, at: r.updated_at }));
  const { data: sm } = await sb.from('budget_submit').select('*').eq('year', bgYear); bgSubmit = sm || [];
}
let bgRemoteT = null;
function bgOnRemote(kind, p){
  if (!bgLoaded) return;
  if (kind === 'vals'){
    const n = p.new && Object.keys(p.new).length ? p.new : null, o = p.old || {};
    if (n && n.year === bgYear){
      const k = `${n.item}|${n.col}`; if (bgPending.has(k)) return;
      bgVals.set(k, { val: n.val, by: n.updated_by, at: n.updated_at });
      const inp = document.querySelector(`#budget input.bgi[data-k="${CSS.escape(n.item)}"][data-c="${n.col}"]`);
      if (inp && inp !== document.activeElement){ inp.value = bgN(n.val) === null ? '' : bgF(n.val, Number(n.val) % 1 ? 2 : 0); inp.classList.add('bgflash'); setTimeout(() => inp.classList.remove('bgflash'), 1200); }
      return bgRefreshSoon();
    }
    if (!n && p.eventType === 'DELETE' && o.year === bgYear){ bgVals.delete(`${o.item}|${o.col}`); return bgRefreshSoon(); }
    return;
  }
  clearTimeout(bgRemoteT); bgRemoteT = setTimeout(() => { if (!document.querySelector('#budget input:focus')) loadBudget(); }, 700);
}
let bgRefT = null;
function bgRefreshSoon(){ clearTimeout(bgRefT); bgRefT = setTimeout(() => { if (bgTab === 'sum' && !document.querySelector('#budget input:focus')) bgRerender(); else bgRefresh(); }, 250); }

// ---------- 스타일 ----------
(function(){
  const st = document.createElement('style');
  st.textContent = `
  #budget{ display:none; flex-direction:column; gap:12px; min-width:0; }
  .bgbar{ display:flex; flex-wrap:wrap; gap:8px 10px; align-items:center; background:#fff; border-radius:22px; box-shadow:var(--sh); padding:12px 16px; }
  .bgbar select{ width:auto; font-weight:800; min-height:38px; }
  .bgtabs{ display:inline-flex; background:#f1f3f7; border-radius:99px; padding:3px; gap:2px; flex-wrap:wrap; } .bgtabs button{ border:0; background:transparent; cursor:pointer; font:inherit; font-size:13.5px; font-weight:700; padding:7px 14px; border-radius:99px; color:#44546f; } .bgtabs button.on{ background:#16181d; color:#fff; }
  .bgst{ display:inline-flex; align-items:center; gap:4px; font-size:12px; font-weight:800; padding:4px 10px; border-radius:99px; background:#eef1f6; color:#5a6172; white-space:nowrap; } .bgst.ok{ background:#e4f6ea; color:#0a7a2a; } .bgst.lock{ background:#16181d; color:#fff; }
  .bgchk{ background:#fff; border-radius:22px; box-shadow:var(--sh); padding:12px 16px; display:flex; flex-direction:column; gap:6px; }
  .bgchk .it{ display:flex; gap:8px; align-items:flex-start; font-size:13.5px; line-height:1.45; } .bgchk .it i{ font-style:normal; flex:none; width:20px; text-align:center; }
  .bgchk .bad{ color:#b42318; font-weight:800; } .bgchk .warn{ color:#8a5200; font-weight:700; } .bgchk .ok{ color:#0a7a2a; } .bgchk .info{ color:#44546f; }
  .bgchk.sticky{ position:sticky; top:8px; z-index:5; }
  .bgsec{ background:#fff; border-radius:22px; box-shadow:var(--sh); padding:16px 18px; min-width:0; } .bgsec > h3{ margin:0 0 10px; font-size:16.5px; letter-spacing:-.02em; display:flex; align-items:center; gap:8px; flex-wrap:wrap; } .bgsec > h3 small{ font-size:12px; font-weight:500; color:var(--muted); }
  .bgsc{ overflow-x:auto; -webkit-overflow-scrolling:touch; }
  .bgt{ width:100%; border-collapse:separate; border-spacing:0; font-size:13.5px; min-width:900px; } .bgt th{ font-size:12px; color:var(--muted); font-weight:700; text-align:right; padding:6px 6px; white-space:nowrap; border-bottom:1px solid var(--line); background:#fff; position:sticky; top:0; } .bgt th:first-child{ text-align:left; }
  .bgt td{ padding:3px 6px; border-top:1px solid var(--line); text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; } .bgt td:first-child{ text-align:left; position:sticky; left:0; background:#fff; z-index:1; min-width:170px; white-space:normal; }
  .bgt .gh td{ background:#f6f7fb; font-weight:800; color:#16181d; text-align:left; } .bgt .sd td{ background:#16181d; color:#fff; font-weight:800; text-align:left; letter-spacing:.2em; }
  .bgt .sub td{ background:#fafbfd; font-weight:800; } .bgt .tot td{ background:#eef3ff; font-weight:800; } .bgt .drv td{ background:#f3efff; font-weight:700; color:#4c2fae; } .bgt .bal td{ font-weight:800; }
  .bgt td .sb{ color:var(--muted); font-size:12px; font-weight:500; margin-right:4px; }
  .bgt th.bgpn{ background:#eef4ff; color:#1d4fa3; } .bgt td.bgpn{ background:#f6f9ff; } .bgt .sub td.bgpn, .bgt .tot td.bgpn{ background:#e8f0ff; } .bgt input.bgi.bgr{ width:64px; }
  .bgscl{ font-size:13px; font-weight:800; margin:4px 2px 6px; } .bgscl small{ font-weight:500; color:var(--muted); margin-left:6px; }
  .bgt th.bgact{ background:#f2fbf8; color:#0a6b55; } .bgt th small{ font-weight:500; } .bgt td.bgact{ background:#f7fcfa; } .bgt .sub td.bgact, .bgt .tot td.bgact{ background:#eaf6f1; }
  .bgt .sd td .sdn{ letter-spacing:0; font-weight:600; font-size:12px; opacity:.7; margin-left:12px; }
  .bgt input.bgi{ width:112px; text-align:right; padding:6px 8px; font-size:14px; min-height:34px; font-variant-numeric:tabular-nums; border-radius:10px; }
  /* 본점·지점 편성 표 — 묶음 머리글 · 촘촘한 입력칸 · 묶음 색 */
  .bgtsec{ padding:12px 14px; } .bgtbar{ display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:8px; } .bgtbar > b{ font-size:15.5px; } .bgviews button{ padding:5px 12px; font-size:13px; }
  .bglegx{ margin-left:auto; font-size:12px; color:var(--muted); display:inline-flex; align-items:center; gap:5px; } .bglegx i{ width:11px; height:11px; border-radius:3px; display:inline-block; margin-left:6px; }
  .bgst2{ font-size:13px; min-width:0; } .bgst2 thead th{ position:sticky; top:0; z-index:2; padding:5px 6px; font-size:12px; } .bgst2 thead tr.bggh th{ text-align:center; font-size:12.5px; color:#16181d; font-weight:800; border-bottom:0; padding-top:7px; } .bgst2 thead tr:nth-child(2) th{ top:29px; }
  .bgst2 thead th[rowspan]{ vertical-align:bottom; z-index:3; left:0; }
  .bgst2 td{ padding:2px 6px; height:32px; } .bgst2 td:first-child{ min-width:150px; font-size:13px; }
  .bgst2 input.bgi{ vertical-align:middle; box-sizing:border-box; width:92px; height:28px; min-height:0; padding:3px 7px; font-size:13px; border-radius:7px; border:1px solid #d9dde5; background:#fff; box-shadow:none; } .bgst2 input.bgi:hover{ border-color:#aab2c0; } .bgst2 input.bgi:focus{ border-color:#257de0; outline:2px solid #cfe2fb; outline-offset:0; }
  .bgst2 input.bgi.bgr{ width:58px; height:28px; min-height:0; padding:3px 6px; font-size:13px; } .bgst2 td > small{ display:block; font-size:11px; color:var(--muted); line-height:1.1; } .bgst2 .bgprop{ padding:2px 7px; font-size:12px; }
  .bgst2 .bgc-first{ border-left:1px solid #dfe3ea; } .bgc-a{ background:#f5fbf8; } .bgc-p{ background:#f4f8ff; } .bgst2 th.bgc-a{ background:#e9f6f0; color:#0a6b55; } .bgst2 th.bgc-p{ background:#e7f0ff; color:#1d4fa3; } .bgst2 th.bgc-b, .bgst2 th.bgc-x{ background:#f6f7fa; }
  .bglegx i.bgc-a{ background:#cfeee0; } .bglegx i.bgc-p{ background:#cfe0fb; }
  .bgst2 .sub td.bgc-a, .bgst2 .tot td.bgc-a{ background:#e6f4ee; } .bgst2 .sub td.bgc-p, .bgst2 .tot td.bgc-p{ background:#e4edfc; }
  .bgst2 .sd td{ letter-spacing:0; padding:6px 8px; } .bgst2 .sd .bgsdl{ letter-spacing:.3em; } .bgst2 .gh td{ font-size:12.5px; color:#44546f; padding-top:8px; } .bgst2 .bger{ color:#0a6b55; font-weight:700; }
  .bgsteps{ display:flex; flex-wrap:wrap; align-items:center; gap:6px; font-size:12.5px; color:#44546f; margin:-2px 0 10px; } .bgsteps span{ background:#f3f4f8; border-radius:99px; padding:4px 11px; } .bgsteps b{ color:#16181d; } .bgsteps i{ font-style:normal; color:#a3abb9; }
  .bgfold > summary{ list-style:none; cursor:pointer; } .bgfold > summary::-webkit-details-marker{ display:none; } .bgfold > summary h3{ margin:0; font-size:15.5px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; } .bgfold > summary h3 small{ font-size:12px; font-weight:500; color:var(--muted); }
  .bgfold > summary h3::after{ content:'펼치기 ▼'; margin-left:auto; font-size:12px; color:var(--muted); font-weight:600; } .bgfold[open] > summary h3::after{ content:'접기 ▲'; } .bgfold[open] > summary{ margin-bottom:10px; }
  .bghelp summary{ cursor:pointer; font-size:12.5px; color:var(--muted); font-weight:600; } .bgpnlh h3{ margin-bottom:4px !important; }
  .bgcbox{ min-width:0; } .bgcbox h4{ margin:4px 0 4px; font-size:14px; } .bgcbox h4 small{ font-size:12px; font-weight:500; color:var(--muted); } .bgfold .bgtwo{ gap:18px 22px; margin-bottom:12px; }
  .bgnote{ background:#fff; border-radius:16px; box-shadow:var(--sh); padding:10px 16px; font-size:13.5px; color:#44546f; display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .bgfsg{ display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr)); gap:12px; } .bgfs{ border:1px solid var(--line); border-radius:16px; padding:10px 14px 14px; margin:0; min-width:0; } .bgfs legend{ font-weight:800; font-size:14px; padding:0 6px; } .bgfsd{ font-size:12px; color:var(--muted); margin:-2px 0 8px; } .bgfs .bgform{ grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); }
  .bgyr{ display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:10px; } .bgyr > div{ border:1px solid var(--line); border-radius:16px; padding:12px 14px; display:flex; flex-direction:column; gap:6px; align-items:flex-start; } .bgyr span{ font-size:12.5px; color:var(--muted); line-height:1.5; flex:1; } .bgyr .dz{ border-color:#f3c4bf; background:#fff8f7; }
  .bgchkh{ display:flex; align-items:center; gap:12px; border:0; background:transparent; font:inherit; font-size:13.5px; cursor:pointer; padding:0; text-align:left; width:100%; } .bgchkh span{ font-weight:800; }
  .bgt input.bgi.saving{ background:#fff8e1; } .bgt input.bgi.err{ background:#fdecec; border-color:#d93b2b; } .bgt input.bgi.bgflash{ background:#e6f7ee; transition:background .3s; }
  .bgt .pos{ color:#14407d; } .bgt .neg{ color:#b42318; } .bgt .mut{ color:var(--muted); }
  .bgprop{ border:0; background:#eef3ff; color:#2f55c8; font:inherit; font-size:12.5px; font-weight:700; border-radius:8px; padding:4px 8px; cursor:pointer; font-variant-numeric:tabular-nums; } .bgprop:disabled{ background:transparent; color:var(--muted); cursor:default; }
  .bgauto{ font-size:11px; font-weight:800; color:#5b21b6; background:#ede9fe; border-radius:99px; padding:2px 7px; margin-left:4px; }
  .bghint{ font-size:12.5px; color:var(--muted); margin-top:6px; line-height:1.55; }
  .bgflow{ display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin-bottom:10px; } .bgflow > div{ background:#f6f7fb; border-radius:16px; padding:10px 12px; font-size:12.5px; color:#44546f; } .bgflow b{ display:block; color:#16181d; font-size:13.5px; margin-bottom:2px; }
  .bgkpi{ display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:10px; } .bgkpi > div{ background:#fff; border-radius:18px; box-shadow:var(--sh); padding:12px 14px; min-width:0; } .bgkpi .k{ font-size:12px; color:var(--muted); font-weight:700; } .bgkpi .v{ font-size:19px; font-weight:800; margin-top:3px; letter-spacing:-.02em; font-variant-numeric:tabular-nums; } .bgkpi .d{ font-size:12px; color:#5a6172; margin-top:2px; } .bgkpi .bad .v{ color:#b42318; } .bgkpi .okk .v{ color:#0a7a2a; }
  .bgtwo{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
  .bgleg{ display:flex; flex-wrap:wrap; gap:6px 14px; font-size:12.5px; color:#44546f; margin:2px 0 6px; } .bgleg span{ display:inline-flex; align-items:center; gap:6px; } .bgleg i{ width:12px; height:12px; border-radius:3px; display:inline-block; }
  .bgchart{ position:relative; } .bgchart svg{ width:100%; height:auto; display:block; } .bgchart [data-tip]{ cursor:default; }
  .bgtip{ position:fixed; z-index:9999; pointer-events:none; background:#16181d; color:#fff; font-size:12.5px; line-height:1.5; padding:7px 10px; border-radius:10px; box-shadow:0 8px 20px rgba(0,0,0,.2); white-space:pre; display:none; }
  .bgrv{ width:100%; border-collapse:collapse; font-size:13.5px; min-width:760px; } .bgrv th,.bgrv td{ border:1px solid var(--line); padding:6px 8px; text-align:right; font-variant-numeric:tabular-nums; } .bgrv th{ background:#f6f7fb; font-size:12px; color:#44546f; text-align:center; } .bgrv td:first-child{ text-align:center; font-weight:800; } .bgrv .tot td{ background:#eef3ff; font-weight:800; }
  .bgform{ display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:10px 14px; } .bgform label{ font-size:12.5px; font-weight:700; color:#44546f; display:flex; flex-direction:column; gap:4px; } .bgform input,.bgform select{ min-height:38px; }
  .bgtgs{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-bottom:10px; } .bgtg{ background:#fff8e6; border:1px solid #f5dfa8; border-radius:16px; padding:10px 14px; } .bgtg .k{ font-size:12.5px; font-weight:800; color:#7a4500; } .bgtg .v{ font-size:18px; font-weight:800; font-variant-numeric:tabular-nums; } .bgtg .d{ font-size:12.5px; color:#44546f; margin-top:2px; } .bgtg .ok{ color:#0a7a2a; font-weight:800; } .bgtg .bad{ color:#b42318; font-weight:800; }
  .bgbarx{ height:6px; border-radius:99px; background:#f1e3bf; margin-top:6px; overflow:hidden; } .bgbarx i{ display:block; height:100%; background:#257de0; border-radius:99px; }
  .bgdiag{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px 18px; font-size:13.5px; } .bgdiag h4{ margin:4px 0 4px; font-size:14px; } .bgdiag ul{ margin:0; padding-left:18px; line-height:1.65; } .bgdiag .pos{ color:#0a7a2a; } .bgdiag .neg{ color:#b42318; } .bgdiag .mut{ color:var(--muted); }
  .bgph{ margin:2px 0 6px; font-size:14px; letter-spacing:.2em; } .bgph small{ letter-spacing:0; font-weight:500; color:var(--muted); }
  .bgpw{ display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr)); gap:14px 18px; align-items:start; }   /* 손익 표: 나란히 넣을 폭이 안 되면 위아래로 */
  .bgt.bgpt{ min-width:0; font-size:13px; } .bgt.bgpt th,.bgt.bgpt td{ padding:3px 5px; } .bgt.bgpt td:first-child{ min-width:0; } .bgt.bgpt th:first-child{ width:34%; }
  .bgt input.bgi.bgr{ width:64px; padding:5px 6px; font-size:13.5px; } .bgt input.bgi.bgr::placeholder{ color:#a3abb9; } .bgt .pos{ color:#0a7a2a; }
  .bgsubok{ font-size:12.5px; font-weight:800; color:#0a7a2a; }
  @media (max-width:1100px){ .bgkpi{ grid-template-columns:repeat(3,minmax(0,1fr)); } .bgflow{ grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (max-width:760px){ .bgdiag{ grid-template-columns:1fr; } .bgt.bgpt{ font-size:12px; } .bgt.bgpt tr > :nth-child(5):not([colspan]){ display:none; } .bgt.bgpt th,.bgt.bgpt td{ padding:3px 3px; } .bgt input.bgi.bgr{ width:46px; padding:4px 3px; font-size:12.5px; min-height:30px; } .bgt.bgpt td .sb{ display:block; font-size:11px; } .bgtgs{ grid-template-columns:1fr; } .bgkpi{ grid-template-columns:repeat(2,minmax(0,1fr)); } .bgtwo{ grid-template-columns:1fr; } .bgflow{ grid-template-columns:1fr; } .bgt td:first-child{ min-width:130px; } .bgt input.bgi{ width:96px; } }`;
  document.head.appendChild(st);
  const tip = document.createElement('div'); tip.className = 'bgtip'; tip.id = 'bgTip'; document.body.appendChild(tip);
})();

// ---------- 화면 ----------
function renderBudget(){
  const el = $('budget'); if (!el) return;
  if (!bgCanView()){ el.innerHTML = '<div class="bgsec">예산편성을 볼 권한이 없어요.</div>'; return; }
  if (!bgLoaded){ el.innerHTML = '<div class="bgsec muted">불러오는 중…</div>'; loadBudget(); return; }
  if (!el.dataset.ready){ el.dataset.ready = '1'; bgWire(el); }
  // 다른 화면 갱신(실시간 알림 등)으로 다시 그려질 때, 입력 중인 칸이 있으면 계산값만 갱신 (입력 내용·커서 유지)
  const sig = `${bgYear}|${bgTab}|${bgYears.length}`, ae = document.activeElement;
  if (el.dataset.sig === sig && ae && el.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT')) return bgRefresh();
  el.dataset.sig = sig;
  const adm = bgAdmin(), cur = bgCur();
  if (!['sum', 'hq', 'br', 'pnl', 'set'].includes(bgTab)) bgTab = meRow && !adm && meRow.perm_budget_hq && !meRow.perm_budget_br ? 'hq' : meRow && !adm && meRow.perm_budget_br && !meRow.perm_budget_hq ? 'br' : 'sum';
  if (bgTab === 'set' && !adm) bgTab = 'sum';
  if (!cur){
    const ny = bgDefaultYear();
    el.innerHTML = `<div class="bgsec"><h3>📑 예산편성</h3><div style="font-size:14px;line-height:1.7">아직 만든 편성연도가 없어요.${adm ? '' : ' 관리자가 편성연도를 만들면 입력할 수 있어요.'}</div>
      ${adm ? `<div class="dbline" style="margin-top:12px"><button class="btn primary" data-a="newyear" data-y="${ny}">＋ ${ny}년 예산편성 시작</button></div>` : ''}</div>`;
    return;
  }
  const L = bgLabels(), sub = (sc) => bgSubmit.find(x => x.scope === BG_SC[sc]);
  const stChip = (sc) => { const x = sub(sc); return x ? `<span class="bgst ok" title="${esc(nameOf(x.submitted_by))} · ${esc(String(x.submitted_at).slice(0, 16).replace('T', ' '))}">✓ ${BG_SC[sc]} 입력완료${bgEditedAfter(sc) ? ' (이후 수정됨)' : ''}</span>` : `<span class="bgst">✎ ${BG_SC[sc]} 작성중</span>`; };
  el.innerHTML = `<div class="bgbar"><select id="bgYearSel" title="편성연도">${bgYears.map(y => `<option value="${y.year}" ${y.year === bgYear ? 'selected' : ''}>${y.year}년 예산편성</option>`).join('')}</select>
      <span class="bgtabs">${[['sum', '📊 총괄(합산)'], ['hq', '🏢 본점 입력'], ['br', '🏬 지점 입력'], ['pnl', '💹 손익구조'], ...(adm ? [['set', '⚙ 설정']] : [])].map(([k, n]) => `<button data-tab="${k}" class="${bgTab === k ? 'on' : ''}">${n}</button>`).join('')}</span>
      <span style="flex:1"></span>${stChip('hq')}${stChip('br')}${cur.locked ? '<span class="bgst lock">🔒 확정(잠금)</span>' : ''}
      ${bgTab === 'set' ? '' : `<button class="btn small" data-a="print" title="지금 화면의 내용만 A4 가로로 인쇄">🖨 ${{ sum: '총괄', hq: '본점', br: '지점', pnl: '손익구조' }[bgTab] || '총괄'} 보고서</button>`}<button class="btn small" data-a="xlsx">📥 엑셀</button></div>
    <div class="bgchk sticky" id="bgChecks"></div>
    <div id="bgBody"></div>`;
  const body = $('bgBody');
  body.innerHTML = bgTab === 'sum' ? bgSumHtml() : bgTab === 'set' ? bgSetHtml() : bgTab === 'pnl' ? bgPnlHtml() : bgScopeHtml(bgTab);
  bgRefresh();
  if (bgTab === 'sum') bgDrawCharts();
}
function bgDefaultYear(){ const t = kstToday(), y = +t.slice(0, 4); return +t.slice(5, 7) >= 7 ? y + 1 : y; }
function bgEditedAfter(sc){
  const x = bgSubmit.find(s => s.scope === BG_SC[sc]); if (!x) return false;
  for (const [k, v] of bgVals) if (k.startsWith(sc + '.') && v.at && v.at > x.submitted_at) return true;
  return false;
}
function bgRerender(){ const y = window.scrollY; renderBudget(); window.scrollTo(0, y); }

// 본점 / 지점 입력 화면
function bgScopeHtml(sc){
  const L = bgLabels(), can = bgCanEdit(sc), adm = bgAdmin() && !bgLocked(), s = bgSet(), items = bgItems().filter(it => it.sc === sc), c = bgCalc('plan');
  const subm = bgSubmit.find(x => x.scope === BG_SC[sc]);
  const inp = (it, col) => { const v = bgV(it.key, col); return `<input class="bgi" data-k="${esc(it.key)}" data-c="${col}" data-sc="${sc}" inputmode="decimal" value="${v === null ? '' : bgF(v, v % 1 ? 2 : 0)}" />`; };
  const cellPrev = (it) => (adm ? inp(it, 'prev') : `<span>${bgF(bgV(it.key, 'prev'))}</span>`);
  const cellNov = (it) => (can ? inp(it, 'nov') : `<span>${bgF(bgV(it.key, 'nov'))}</span>`);
  const cellAct = (it, col) => (can ? inp(it, col) : `<span>${bgF(bgV(it.key, col), col === 'int' ? 1 : 0)}</span>`);   // 기준일까지 실적: avg = 평잔, int = 이자(조달 비용 · 운용 수익)
  const an = bgAnn(), canHq = bgCanEdit('hq');
  const cellRate = (it, col) => bgRin(it.key, col, sc, can, bgRinPh(it.key));   // 과목 금리(%) — 손익 추정에 씀
  const ibRate = (col) => bgRin(BG_INT.ib, col, 'hq', canHq, bgRinPh(BG_INT.ib));
  const cellPlan = (it) => (it.tags.includes('reserve') && s.reserveAuto ? `<span data-o="rsv.plan"></span><span class="bgauto" title="예수금 합계(본점+지점) × ${s.reservePct}% 자동">자동 ${s.reservePct}%</span>` : can ? inp(it, 'plan') : `<span>${bgF(bgV(it.key, 'plan'))}</span>`);
  const pb = s.pnlBasis === 'mid' ? `(${L.novShort} 잔액 + ${L.y} 예산) ÷ 2` : `${L.y} 예산 잔액`;
  const view = BG_VIEWS[bgView] ? bgView : 'all';
  // 열 정의 — g: 묶음(b 기준 · a 실적 · p 계획 · x 비교), v: 보이는 보기. 계산값은 <span data-o>에 넣어 칸 배경색(묶음)을 지킴
  const o = (k, cls = '') => `<span data-o="${k}"${cls ? ` class="${cls}"` : ''}></span>`;
  const COLS = [
    { g: 'b', v: 'all bal pnl', lab: '예산', tip: `${L.prev} (관리자가 엑셀로 넣은 확정 예산)`, cell: (it) => cellPrev(it), sum: (k) => o(`${k}.prev`) },
    { g: 'b', v: 'all pnl', lab: '금리 %', tip: `${L.prevY} 적용 금리 — 전년 손익 비교용`, cell: (it) => cellRate(it, 'prate'), sum: (k, rt) => rt.prate || '' },
    { g: 'a', v: 'all bal pnl', lab: `${L.novShort} 잔액`, tip: `${esc(s.baseDate)} 기준 잔액`, cell: (it) => cellNov(it), sum: (k) => o(`${k}.nov`) },
    { g: 'a', v: 'bal', lab: '진도율', tip: `${L.novShort} 잔액 ÷ ${L.prev}`, cell: (it) => o(`r.${it.key}.rt`, 'mut'), sum: (k) => o(`${k}.rt`, 'mut') },
    { g: 'a', v: 'all pnl', lab: '평잔', tip: `1월 1일 ~ ${esc(s.baseDate)} 일평균 잔액`, cell: (it) => cellAct(it, 'avg'), sum: (k) => o(`${k}.avg`) },
    { g: 'a', v: 'all pnl', lab: '이자', tip: `1월 1일 ~ ${esc(s.baseDate)} 이자 누계 — 조달은 이자비용, 운용은 이자수익`, cell: (it) => cellAct(it, 'int'), sum: (k) => o(`${k}.int`) },
    { g: 'a', v: 'all pnl', lab: '실효금리', tip: `이자 ÷ 평잔 × ${an.yd}/${an.days} (연환산)`, cell: (it) => o(`r.${it.key}.er`, 'bger'), sum: (k) => o(`${k}.er`, 'bger') },
    { g: 'p', v: 'all bal pnl', lab: '예산', tip: `${L.y} 예산 잔액 — 엑셀 여러 줄 붙여넣기 가능`, cell: (it) => cellPlan(it), sum: (k) => `<b>${o(`${k}.plan`)}</b>` },
    { g: 'p', v: 'all pnl', lab: '금리 %', tip: '새해 적용 금리 — 실효금리(실적)와 비교해 정하세요', cell: (it) => cellRate(it, 'rate'), sum: (k, rt) => rt.rate || o(`${k}.rr`) },
    { g: 'p', v: 'all pnl', lab: '예상 이자', tip: `평잔(${pb}) × ${L.y} 금리 — 조달은 이자비용, 운용은 이자수익`, cell: (it) => o(`r.${it.key}.pa`), sum: (k) => o(`${k}.pa`) },
    { g: 'x', v: 'all bal', lab: `${L.prevY} 대비`, tip: `${L.y} 예산 − ${L.prev} (아래 작은 글씨 = 증감률)`, cell: (it) => o(`r.${it.key}.d`) + `<small>${o(`r.${it.key}.dp`)}</small>`, sum: (k) => o(`${k}.d`) + `<small>${o(`${k}.dp`)}</small>` },
    { g: 'x', v: 'bal', lab: `${L.novShort} 대비`, tip: `${L.y} 예산 − ${L.novShort} 잔액 (앞으로 늘려야 할 금액)`, cell: (it) => o(`r.${it.key}.dn`), sum: (k) => o(`${k}.dn`) },
    { g: 'x', v: 'all pnl', lab: '10억당', tip: '이 과목을 10억 늘리면 1년 이익 변화 (백만원, 남는 자금은 기준금리로 굴린다고 봄)', cell: (it) => o(`r.${it.key}.p10`), sum: (k) => o(`${k}.p10`) },
    { g: 'x', v: 'all bal', lab: '제안값', tip: `${L.novShort} 잔액(없으면 ${L.prev}) × (1 + 그룹 증가율), ${s.round || 1} 단위 반올림 · 누르면 ${L.y} 예산에 넣어요`, cell: (it) => o(`r.${it.key}.pp`), sum: () => '' },
  ].filter(c => c.v.split(' ').includes(view));
  const GRP = { b: `${L.prevY} 기준`, a: `${L.prevY} 실적 <small>(1~${+String(s.baseDate).slice(5, 7) || 11}월)</small>`, p: `${L.y} 계획`, x: '비교' };
  const span = []; COLS.forEach(c => { const l = span[span.length - 1]; if (l && l.g === c.g) l.n++; else span.push({ g: c.g, n: 1 }); });
  const N = COLS.length + 1, gcls = (c, i) => `bgc-${c.g}${i === 0 || COLS[i - 1].g !== c.g ? ' bgc-first' : ''}`;
  const head = `<thead><tr class="bggh"><th rowspan="2">과목</th>${span.map(x => `<th colspan="${x.n}" class="bgc-${x.g} bgc-first">${GRP[x.g]}</th>`).join('')}</tr>
    <tr>${COLS.map((c, i) => `<th class="${gcls(c, i)}" title="${c.tip}">${c.lab}</th>`).join('')}</tr></thead>`;
  const name = (it) => `${it.sub ? `<span class="sb">${esc(it.sub)}</span>` : ''}${esc(it.lab)}${it.key === s.balanceItem ? '<span class="bgauto" title="조달·운용 차액을 맞출 때 쓰는 조정 과목">조정</span>' : ''}`;
  const row = (it) => `<tr data-row="${esc(it.key)}"><td>${name(it)}</td>${COLS.map((c, i) => `<td class="${gcls(c, i)}">${c.cell(it)}</td>`).join('')}</tr>`;
  const sumRow = (cls, label, key, rt = {}) => `<tr class="${cls}"><td>${label}</td>${COLS.map((c, i) => `<td class="${gcls(c, i)}">${c.sum(key, rt)}</td>`).join('')}</tr>`;
  let rows = '';
  for (const side of ['src', 'use']){
    rows += `<tr class="sd"><td colspan="${N}"><span class="bgsdl">${side === 'src' ? '조 달' : '운 용'}</span><span class="sdn">${side === 'src' ? '이자 = 이자비용' : '이자 = 이자수익'}</span></td></tr>`;
    BG_GROUPS.filter(G => G.side === side && G.sc.includes(sc)).forEach(G => {
      rows += `<tr class="gh"><td colspan="${N}">${esc(G.lab)}</td></tr>` + items.filter(it => it.g === G.g).map(row).join('') + sumRow('sub', `${esc(G.short)} 소계`, `g.${sc}.${G.g}`);
      if (sc === 'hq' && G.g === 'sv') rows += sumRow('sub', '본점 예수금 합계', 'dep.hq'); if (sc === 'br' && G.g === 'sv') rows += sumRow('sub', '지점 예수금 합계', 'dep.br');
    });
    const ibr = { prate: ibRate('prate'), rate: ibRate('rate') };   // 본지점자금 금리는 본점·지점 공통 한 칸
    if (sc === 'hq' && side === 'src') rows += sumRow('drv', '본지점자금 <span class="sb" style="color:inherit">지점 → 본점 · 자동</span>', 'ib', ibr);
    if (sc === 'br' && side === 'use') rows += sumRow('drv', '본지점자금 <span class="sb" style="color:inherit">지점 → 본점 · 자동</span>', 'ib', ibr);
    rows += sumRow('tot', `${BG_SC[sc]} ${side === 'src' ? '조달' : '운용'} 합계`, `side.${sc}.${side}`);
  }
  rows += sumRow('bal', `조달 − 운용 <span class="sb">${COLS.some(c => c.lab === '예상 이자') ? '예상 이자 = 순이자이익' : ''}</span>`, `bal.${sc}`);
  const steps = `<div class="bgsteps"><span><b>①</b> ${L.novShort} 잔액 · 실적</span><i>→</i><span><b>②</b> 제안값 확인</span><i>→</i><span><b>③</b> ${L.y} 예산 · 금리</span><i>→</i><span><b>④</b> ${sc === 'hq' ? '차액 맞추고 ' : ''}입력완료</span></div>`;
  const bal = sc === 'hq' && can ? `<button class="btn small" data-a="balance" title="조달·운용 차액을 조정 과목(${esc(bgItemName(s.balanceItem))})에 반영">⚖ 차액 맞추기</button>` : '';
  const views = `<span class="bgtabs bgviews" title="보이는 열 고르기">${Object.entries(BG_VIEWS).map(([k, n]) => `<button data-a="bgview" data-v="${k}" class="${view === k ? 'on' : ''}">${n}</button>`).join('')}</span>`;
  const fold = bgFoldBox;
  return `<div class="bgsec"><h3>${sc === 'hq' ? '🏢 본점' : '🏬 지점'} 조달 · 운용 <small>백만원 · ${can ? '고치면 바로 저장' : '보기 전용'}</small>
      <span style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">${can ? `<button class="btn small" data-a="fillprop" data-sc="${sc}" title="${L.y} 예산이 빈 칸에만 제안값을 넣어요">💡 빈 칸 제안값</button>${bal}${subm ? `<button class="btn small" data-a="unsubmit" data-sc="${sc}">입력완료 취소</button>` : `<button class="btn small primary" data-a="submit" data-sc="${sc}">✅ 입력완료</button>`}` : ''}</span></h3>
    ${steps}${bgTgtStrip(sc, can)}
    <div class="bgscl">💹 ${BG_SC[sc]} 손익 (추정) <small>평잔 = ${pb}</small></div><div id="bgScKpi"></div></div>
    <div class="bgsec bgtsec"><div class="bgtbar"><b>과목별 편성</b>${views}<span class="bglegx"><i class="bgc-a"></i>실적 <i class="bgc-p"></i>계획 · 칸 제목에 마우스를 올리면 설명</span></div>
    <div class="bgsc"><table class="bgt bgst2 bgv-${view}">${head}<tbody>${rows}</tbody></table></div>
    <div class="bghint">실효금리 = 이자 ÷ 평잔 × ${an.yd}/${an.days}. 소계·합계는 평잔·이자를 둘 다 넣은 과목만으로 계산해요.${sc === 'br' ? ' 지점은 조달 − 운용 차이가 본지점자금으로 본점에 넘어가 항상 균형이에요 (음수면 본점에서 지원).' : ' 본점 조달에는 지점에서 넘어오는 본지점자금이 자동으로 들어가요.'}</div></div>
    ${fold('pnl', '📊 손익 그래프 · 진단', '수익 → 비용 → 사업총이익, 금리 구조, 늘리면 좋은 과목', '<div id="bgScPnl"></div>', false)}
    ${fold('oth', '➕ 기타 영업수익 · 비용', '선택 · 수수료수익 등 이자 외 연간 금액', bgPnlOtherHtml(sc), false)}
    ${fold('ctb', '🧾 분담금 · 대손충당금 · 내부이자', '출연금 요율은 ⚙ 설정 · 충당금 요율은 여기서', bgContribHtml(sc, true), false)}`;
}
function bgTgtStrip(sc, can){
  const L = bgLabels(), t = bgTargets();
  const card = (k, n, what) => { const tv = t[k][sc]; return `<div class="bgtg"><div class="k">🎯 ${L.y} ${n} 목표 <span class="muted" style="font-weight:500">(${what})</span></div>
    ${tv === null ? '<div class="v mut">목표 없음</div>' : `<div class="v">${bgEok(tv)}</div><div class="d">입력 합계 <b data-o="tg.${k}.${sc}.v"></b> · <span data-o="tg.${k}.${sc}.d"></span></div><div class="bgbarx"><i data-o="tg.${k}.${sc}.bar"></i></div>
    ${can ? `<button class="btn small" data-a="alloc" data-sc="${sc}" data-kind="${k}" style="margin-top:6px" title="${L.novShort} 잔액(없으면 ${L.prev}) 비중대로 목표를 과목별로 나눠 ${L.y} 예산 칸에 넣어요">🎯 목표에 맞춰 과목별 배분</button>` : ''}`}</div>`; };
  return `<div class="bgtgs">${card('dep', '수신', '예수금 요구불+저축성')}${card('loan', '여신', '상호금융대출')}</div>`;
}
const bgItemName = (key) => { const it = bgItems().find(x => x.key === key); return it ? `${BG_SC[it.sc]} ${it.sub ? it.sub + ' ' : ''}${it.lab}` : key; };

// 분담금 (각 화면 아래)
function bgContribHtml(sc, bare){
  const L = bgLabels();
  if (bare) return `<div class="bgsc" data-ctb="ctb" data-sc="${sc}">${bgContribT(sc, 'ctb')}</div>
    <h4 class="bgph" style="margin-top:14px;letter-spacing:0">🛡 대손충당금 <small>(자동 = 대출 증가분 × 요율 · 추가 = 금액 × 요율)</small></h4>${bgProvHtml(sc)}
    <h4 class="bgph" style="margin-top:14px;letter-spacing:0">🔁 내부이자</h4><div class="bgsc" data-ctb="int" data-sc="${sc}">${bgContribT(sc, 'int')}</div>`;
  return `<div class="bgsec"><h3>🧾 ${sc === 'all' ? '분담금 · 대손충당금 · 내부이자 (본점+지점)' : `${BG_SC[sc]} 분담금 · 대손충당금 · 내부이자`} <small>(백만원 · 출연금 요율은 ⚙ 설정 · 충당금 요율은 아래에서 입력 · 내부금리는 과목별 입력 표의 금리 칸)</small></h3>
    <div class="bgsc" data-ctb="ctb" data-sc="${sc}">${bgContribT(sc, 'ctb')}</div>
    <h4 class="bgph" style="margin-top:14px;letter-spacing:0">🛡 대손충당금 <small>(단위 : 백만원 · 자동 = 대출 증가분 × 요율 · 추가 = 금액 × 요율)</small></h4>${bgProvHtml(sc)}
    <h4 class="bgph" style="margin-top:14px;letter-spacing:0">🔁 내부이자 <small>(단위 : 백만원)</small></h4><div class="bgsc" data-ctb="int" data-sc="${sc}">${bgContribT(sc, 'int')}</div></div>`;
}
function bgContribT(sc, part){
  const L = bgLabels(), r = bgRatesEff(), a = bgCalc('prev'), b = bgCalc('plan');
  const pr = (k) => (r[k] === null || r[k] === '' || r[k] === undefined ? '<span class="mut">미설정</span>' : `${Number(r[k])}%`);
  const line = (lab, base, k, va, vb, note = '') => `<tr><td>${lab}${note ? `<div class="sb">${note}</div>` : ''}</td><td>${base}</td><td>${pr(k)}</td><td>${bgF(va, 2)}</td><td>${bgF(vb, 2)}</td><td class="${vb - va > 0 ? 'pos' : vb - va < 0 ? 'neg' : ''}">${va === null || vb === null ? '' : bgS(vb - va, 2)}</td></tr>`;
  const head = `<tr><th>항목</th><th>${L.y} 기준금액</th><th>요율</th><th>${L.prev} 기준</th><th>${L.y} 예산 기준</th><th>증감</th></tr>`;
  if (part === 'int'){
    let h = '';
    if (sc !== 'br') h += line('자금수수 이자 <span class="sb">(본점 비용)</span>', `요구불 ${bgF(b.xf.dd)} · 저축성 ${bgF(b.xf.sv)}`, 'xfsv', b.contrib.xfOk ? a.contrib.xf : null, b.contrib.xfOk ? b.contrib.xf : null, `요구불 × ${pr('xfdd')} + 저축성 × ${pr('xfsv')}`).replace(/<td>(<span class="mut">미설정<\/span>|[\d.]+%)<\/td>/, '<td></td>');
    h += line(`본지점 이자 <span class="sb">(${sc === 'br' ? '지점 수익' : sc === 'hq' ? '본점 비용' : '지점 수익 = 본점 비용'})</span>`, `본지점자금 ${bgF(b.ib)}`, 'ib', a.contrib.ib, b.contrib.ib, '본지점자금 × 금리 (내부손익)');
    return `<table class="bgt" style="min-width:720px">${head}${h}</table>`;
  }
  const dep = (c) => (sc === 'hq' ? c.depHq : sc === 'br' ? c.depBr : c.dep), ag = (c) => (sc === 'all' ? c.agri.hq + c.agri.br : c.agri[sc]);
  const pick = (c, k) => (sc === 'all' ? ((c.contrib[k].hq ?? null) === null ? null : c.contrib[k].hq + c.contrib[k].br) : c.contrib[k][sc]);
  const tot = (c) => (sc === 'all' ? c.contrib.total : sc === 'hq' ? c.contrib.hqTotal : c.contrib.brTotal);
  return `<table class="bgt" style="min-width:720px">${head}
    ${line('예금자보호기금 출연금', `예수금 ${bgF(dep(b))}`, 'depins', pick(a, 'depins'), pick(b, 'depins'), '목표 예수금 평잔 × 요율')}
    ${line('농신보 출연금', `일반·예탁금대출 ${bgF(ag(b))}`, 'agri', pick(a, 'agri'), pick(b, 'agri'), '일반대출 + 예탁금대출(자립·자유저축·기업자유) 평잔 × 요율')}
    ${line('서민금융진흥원 출연금', `일반·예탁금대출 ${bgF(ag(b))}`, 'kinfa', pick(a, 'kinfa'), pick(b, 'kinfa'), '같은 기준 × 요율')}
    <tr class="tot"><td>출연금 합계</td><td></td><td></td><td>${bgF(tot(a), 2)}</td><td>${bgF(tot(b), 2)}</td><td>${bgS(tot(b) - tot(a), 2)}</td></tr></table>`;
}
// 대손충당금 표 (입력칸은 그대로, 계산값은 data-o 로 갱신)
function bgProvHtml(sc){
  const L = bgLabels(), all = sc === 'all', can = !all && bgCanEdit(sc), o = (k) => `data-o="pv.${sc}.${k}"`;
  const inp = (key, col, rate) => { const v = bgV(key, col); return can ? `<input class="bgi${rate ? ' bgr' : ''}" data-k="${key}" data-c="${col}" data-sc="${sc}" inputmode="decimal" placeholder="${rate ? '%' : '백만원'}"${!rate && bgUnitOdd(key, v) ? ' title="원 단위로 입력된 것 같아요 — 칸을 눌렀다 나오면 백만원으로 바꿀 수 있어요" style="background:#fdecec;border-color:#d93b2b"' : ''} value="${v === null ? '' : rate ? v : bgF(v, v % 1 ? 2 : 0)}" />` : `<span>${v === null ? '' : rate ? bgPct2(v) : bgF(v)}</span>`; };
  const rows = [`<tr><td>대출 증가분 충당금 <span class="bgauto">자동</span><div class="sb" ${o('gd')}></div></td><td ${o('g')}></td><td>${all ? `<span ${o('ar')}></span>` : inp(`${sc}.pv.ar`, 'plan', 1)}</td><td></td><td ${o('auto')}></td><td></td></tr>`,
    ...BG_PV.map(([k, lab]) => `<tr><td>${lab} <span class="bgauto" style="background:#fff3d6;color:#7a4500">수기</span><div class="sb">${k === 'od' ? '연체채권 금액 × 요율' : '건전성 재분류(요주의·고정 이하 등) 금액 × 요율'}</div></td><td>${all ? `<span ${o(k + 'a')}></span>` : inp(`${sc}.pv.${k}`, 'plan')}</td><td>${all ? '' : inp(`${sc}.pv.${k}r`, 'plan', 1)}</td><td></td><td ${o(k)}></td><td></td></tr>`),
    `<tr class="tot"><td>대손충당금 합계</td><td></td><td></td><td>${all ? `<span ${o('pt')}></span>` : inp(`${sc}.pv.tot`, 'prev')}</td><td ${o('tot')}></td><td ${o('d')}></td></tr>`,
    `<tr class="drv"><td>출연금 + 대손충당금</td><td></td><td></td><td ${o('ga')}></td><td ${o('gb')}></td><td ${o('gd2')}></td></tr>`];
  return `<div class="bgsc"><table class="bgt" style="min-width:720px"><tr><th>항목</th><th>기준금액<br><small>(백만원)</small></th><th>요율(%)</th><th>${L.prev} 기준</th><th>${L.y} 예산 기준</th><th>증감</th></tr>${rows.join('')}</table></div>
    <div class="bghint">금액은 모두 <b>백만원</b> 단위로 입력해요 (예: 10억 원 → 1,000). 자동분은 늘어난 대출에만 적용(줄면 0). ${L.prev} 기준 칸에는 전년 대손충당금 전입액을 넣으면 비교돼요${all ? ' — 본점·지점 화면에서 입력' : ''}.</div>`;
}
// 금액 칸은 백만원. 충당금·기타손익 금액이 100만 이상(=1조 원)·일반 과목이 1억 이상(=100조 원)이면 원 단위로 넣은 것으로 봄
const bgUnitOdd = (key, v) => v !== null && v !== undefined && Math.abs(v) >= (/\.(pv|pn)\./.test(key || '') ? 1e6 : 1e8);
const bgPct2 = (v) => (v === null || v === undefined ? '' : `${Number(v)}%`);
function bgProvRefresh(el){
  el.querySelectorAll('[data-ctb]').forEach(x => { x.innerHTML = bgContribT(x.dataset.sc, x.dataset.ctb); });
  ['hq', 'br', 'all'].forEach(sc => { if (!el.querySelector(`[data-o="pv.${sc}.tot"]`)) return;
    const p = bgProv(sc), pa = bgProv(sc, 'prev'), b = bgCalc('plan'), a = bgCalc('prev'), set = (k, v, cls) => el.querySelectorAll(`[data-o="pv.${sc}.${k}"]`).forEach(x => { x.innerHTML = v; if (cls !== undefined) x.className = cls; });
    const ct = (c) => (sc === 'all' ? c.contrib.total : sc === 'hq' ? c.contrib.hqTotal : c.contrib.brTotal);
    set('g', `증가분 ${bgS(p.growth)}`); set('gd', `${bgLabels().y} 예산 ${bgF(p.plan)} − ${p.baseLab || ''} ${bgF(p.base)}${bgSet().provLoans === 'lnpl' ? ' (정책자금대출 포함)' : ' (상호금융대출)'}`);
    set('auto', p.auto === null ? '<span class="mut">요율 입력</span>' : bgF(p.auto, 2)); if (sc === 'all') set('ar', `본점 ${bgPct2(p.rates[0]) || '-'} · 지점 ${bgPct2(p.rates[1]) || '-'}`);
    p.lines.forEach(x => { set(x.k, x.v ? bgF(x.v, 2) : ''); if (sc === 'all') set(x.k + 'a', x.amt ? bgF(x.amt) : ''); });
    set('tot', `<b>${bgF(p.total, 2)}</b>`); if (sc === 'all') set('pt', pa.prevSet ? bgF(pa.total, 2) : '');
    set('d', pa.prevSet ? bgS(p.total - pa.total, 2) : '');
    set('ga', bgF(ct(a) + pa.total, 2)); set('gb', `<b>${bgF(ct(b) + p.total, 2)}</b>`); set('gd2', bgS(ct(b) + p.total - ct(a) - pa.total, 2)); });
}

// 총괄(합산)
function bgSumHtml(){
  const L = bgLabels(), a = bgCalc('prev'), n = bgCalc('nov'), b = bgCalc('plan'), s = bgSet();
  const kpi = (k, v, d, cls = '') => `<div class="${cls}"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  const dd = (x, y) => `${L.prevY} 대비 ${bgS(x - y)}${y ? ` (${(((x - y) / y) * 100).toFixed(1)}%)` : ''}`;
  const ok = Math.abs(b.diff) < 0.5;
  const kpis = `<div class="bgkpi">${kpi(`${L.y} 자금조달 총계`, bgF(b.src), dd(b.src, a.src))}${kpi(`${L.y} 자금운용 총계`, bgF(b.use), dd(b.use, a.use))}
    ${kpi('조달 − 운용 차액', ok ? '✓ 0 (일치)' : (b.diff > 0 ? '⚠ 운용 ' + bgF(b.diff) + ' 부족' : '⚠ 조달 ' + bgF(-b.diff) + ' 부족'), ok ? '조달운영 검토 일치' : '맞출 때까지 확정할 수 없어요', ok ? 'okk' : 'bad')}
    ${kpi('예수금 합계', bgF(b.dep), `${dd(b.dep, a.dep)} · ${L.novShort} ${bgF(n.dep)}`)}${kpi('본지점자금', bgF(b.ib), `${L.prevY} ${bgF(a.ib)} · 지점→본점${b.ib < 0 ? ' (음수: 본점 지원)' : ''}`, b.ib < 0 ? 'bad' : '')}
    ${kpi('출연금 합계', bgF(b.contrib.total, 1), `${L.prevY} ${bgF(a.contrib.total, 1)} · ${bgS(b.contrib.total - a.contrib.total, 1)}`)}</div>`;
  // 예산검토서식 (엑셀과 같은 표)
  const rv = (k, v) => `<tr><td>${k}</td><td>${bgF(v.A)}</td><td>${bgF(v.B)}</td><td>${bgF(v.C)}</td><td><b>${bgF(v.D)}</b></td><td>${bgF(v.E)}</td><td>${bgF(v.F)}</td><td>${bgF(v.G)}</td><td><b>${bgF(v.H)}</b></td><td>${Math.abs(v.D - v.H) < 0.5 ? '<span style="color:#0a7a2a;font-weight:800">일치</span>' : `<span style="color:#b42318;font-weight:800">불일치 ${bgS(v.D - v.H)}</span>`}</td></tr>`;
  const R = b.review, T = Object.fromEntries('ABCDEFGH'.split('').map(k => [k, R.hq[k] + R.br[k]]));
  const review = `<div class="bgsec"><h3>📋 예산검토서식 <small>${L.y} 예산 · 엑셀 「예산검토서식」과 같은 구성</small></h3><div class="bgsc"><table class="bgrv">
    <tr><th rowspan="2">구분</th><th colspan="4">자금조달</th><th colspan="4">자금운용</th><th rowspan="2">조달운영 검토</th></tr>
    <tr><th>수신예산(A)</th><th>자금수수(B)</th><th>본지점자금(C)</th><th>조달자금계(D=A+B+C)</th><th>여신예산(E)</th><th>본지점자금(F)</th><th>여유자금운용(G)</th><th>운용자금계(H=E+F+G)</th></tr>
    ${rv('본점', R.hq)}${rv('지점', R.br)}<tr class="tot">${rv('합계', T).slice(4)}</table></div>
    <div class="bghint">정책자금 차입 ${bgF(b.policy.bw)} · 정책자금대출 ${bgF(b.policy.pl)} 은 서식 밖에서 같은 금액으로 상계돼요${Math.abs(b.policy.bw - b.policy.pl) >= 0.5 ? ` — <b style="color:#b42318">지금 ${bgS(b.policy.bw - b.policy.pl)} 차이</b>` : ''}. 여유자금운용(G) = 본점 대내(중앙회)+대외 예치, 지점 대외예치. 상환준비예치금 ${bgF(b.res)} (예수금 × ${s.reservePct}% = ${bgF(b.resReq, 1)}) ${Math.abs(b.res - b.resReq) < 0.5 ? '✓ 일치' : '⚠ 불일치'}.</div></div>`;
  // 내부보고용 요약 (2026 · 11월말 · 2027)
  const lines = [
    ['조달', '예수금', '요구불', (c) => bgG(c, 'dd')], ['', '', '저축성', (c) => bgG(c, 'sv')], ['', '', '소계', (c) => c.dep, 'sub'],
    ['', '자금수수', '요구불·저축성', (c) => bgG(c, 'xf')], ['', '차입', '정책자금', (c) => bgG(c, 'bw')], ['', '합계', '', (c) => c.src, 'tot'],
    ['운용', '예치', '대내(중앙회)', (c) => bgG(c, 'in')], ['', '', '대외', (c) => bgG(c, 'ex')], ['', '', '소계', (c) => bgG(c, 'in') + bgG(c, 'ex'), 'sub'],
    ['', '대출', '상호대출', (c) => bgG(c, 'ln')], ['', '', '정책자금', (c) => bgG(c, 'pl')], ['', '', '소계', (c) => bgG(c, 'ln') + bgG(c, 'pl'), 'sub'], ['', '합계', '', (c) => c.use, 'tot'],
    ['', '차액', '조달 − 운용', (c) => c.diff, 'bal'],
  ];
  const rep = `<div class="bgsc"><table class="bgt" style="min-width:820px">
    <tr><th>구분</th><th>${L.prev}</th><th>${L.novShort}</th><th>진도율</th><th>${L.y} 예산</th><th>${L.prevY} 대비 증감</th><th>증감률</th><th>${L.novShort} 대비</th><th>본점 / 지점 (${L.y})</th></tr>
    ${lines.map(([g1, g2, g3, f, cls]) => { const x = f(a), y = f(n), z = f(b), split = bgSplit(g3, g2, f), nn = cls === 'bal';
      return `<tr class="${cls || ''}"><td>${[g1, g2, g3].filter(Boolean).join(' · ')}</td><td>${bgF(x)}</td><td>${nn ? '' : bgF(y)}</td><td class="mut">${nn ? '' : bgP(y, x)}</td><td><b>${bgF(z)}</b></td><td class="${z - x > 0 ? 'pos' : z - x < 0 ? 'neg' : ''}">${bgS(z - x)}</td><td class="mut">${x ? `${(((z - x) / x) * 100).toFixed(1)}%` : ''}</td><td>${nn ? '' : bgS(z - y)}</td><td class="mut">${split}</td></tr>`; }).join('')}
  </table></div>`;
  // 내부손익 (본지점)
  const ibx = `<h4 class="bgph" style="letter-spacing:0">🔁 내부손익 · 본지점자금 <small>지점 조달 − 지점 운영 = 본점으로 넘어가는 자금</small></h4><div class="bgsc"><table class="bgt" style="min-width:640px">
    <tr><th>구분</th><th>${L.prev}</th><th>${L.nov}</th><th>${L.y} 예산</th><th>증감</th></tr>
    ${[['지점 조달 (예수금)', (c) => c.brSrc], ['지점 운영 (대출 + 대외예치)', (c) => c.brUse - c.ib], ['본지점자금 (차액)', (c) => c.ib, 'drv']].map(([k, f, cls]) => `<tr class="${cls || ''}"><td>${k}</td><td>${bgF(f(a))}</td><td>${bgF(f(n))}</td><td><b>${bgF(f(b))}</b></td><td>${bgS(f(b) - f(a))}</td></tr>`).join('')}
    <tr><td>본지점 이자 (금리 ${bgRatesEff().ib === null || bgRatesEff().ib === '' ? '미설정' : Number(bgRatesEff().ib) + '%'})</td><td>${bgF(a.contrib.ib, 1)}</td><td></td><td><b>${bgF(b.contrib.ib, 1)}</b></td><td>${a.contrib.ib === null ? '' : bgS(b.contrib.ib - a.contrib.ib, 1)}</td></tr></table></div>`;
  const leg3 = `<div class="bgleg"><span><i style="background:${BG_SERIES.prev}"></i>${L.prev}</span><span><i style="background:${BG_SERIES.nov}"></i>${L.nov}</span><span><i style="background:${BG_SERIES.plan}"></i>${L.y} 예산</span></div>`;
  const cbox = (t, sub, body) => `<div class="bgcbox"><h4>${t} <small>${sub}</small></h4>${body}</div>`;
  const charts = `<div class="bgtwo">${cbox('과목군별 비교', `${L.prev} · ${L.novShort} · ${L.y} 예산`, `${leg3}<div class="bgchart" id="bgCh1"></div>`)}
      ${cbox(`${L.prevY} 대비 증감`, '과목군별', `<div class="bgleg"><span><i style="background:#257de0"></i>증가</span><span><i style="background:#f47230"></i>감소</span></div><div class="bgchart" id="bgCh3"></div>`)}
      ${cbox('조달 구성', `${L.prev} vs ${L.y} · 막대 안 숫자 = 구성비`, `<div class="bgleg">${['요구불', '저축성', '자금수수', '차입금'].map((k, i) => `<span><i style="background:${BG_CAT[i]}"></i>${k}</span>`).join('')}</div><div class="bgchart" id="bgCh2a"></div>`)}
      ${cbox('운용 구성', `${L.prev} vs ${L.y}`, `<div class="bgleg">${['상호대출', '정책대출', '대내예치', '대외예치'].map((k, i) => `<span><i style="background:${BG_CAT[i]}"></i>${k}</span>`).join('')}</div><div class="bgchart" id="bgCh2b"></div>`)}</div>
    ${cbox('본점 · 지점 수신 / 여신', `점선 = ${L.y} 목표 · 여신은 상호금융대출`, `${leg3}<div class="bgchart" id="bgCh4"></div>`)}`;
  // 위: 꼭 볼 것(요약 숫자 · 목표 · 검토서식 · 손익) / 아래: 접어 둔 참고 자료
  return `${kpis}${bgTgtTable()}${review}${bgPnlSumHtml()}
    ${bgFoldBox('s-ch', '📊 그래프', '과목군 비교 · 증감 · 구성 · 본점/지점', charts, true)}
    ${bgFoldBox('s-rep', '📈 내부보고용 요약', `본점+지점 · ${L.prev} · ${L.novShort} · ${L.y} 예산`, rep, false)}
    ${bgFoldBox('s-ctb', '🧾 분담금 · 대손충당금 · 내부이자', '본점+지점', bgContribHtml('all', true) + ibx, false)}
    ${bgDetailHtml()}`;
}
function bgTgtTable(print){
  const L = bgLabels(), a = bgCalc('prev'), n = bgCalc('nov'), b = bgCalc('plan');
  if (!bgHasTarget()) return print ? '' : `<div class="bgnote">🎯 ${L.y}년 수신·여신 목표가 없어요 — ${bgAdmin() ? '<button class="btn small" data-tab="set">⚙ 설정에서 입력</button>' : '관리자가 입력하면 목표 대비가 여기에 나와요.'}</div>`;
  const rows = []; [['dep', '수신'], ['loan', '여신']].forEach(([k, nm]) => ['hq', 'br', 'all'].forEach(sc => { const r = bgTgtRow(k, sc, b), p = r.val(a), v = r.val(n), d = r.t === null ? null : r.v - r.t;
    rows.push(`<tr class="${sc === 'all' ? 'tot' : ''}"><td${print ? ' class="l"' : ''}>${nm} · ${sc === 'all' ? '합계' : BG_SC[sc]}</td><td>${bgF(r.t)}</td><td>${bgF(p)}</td><td>${r.t !== null && p ? `+${(((r.t - p) / p) * 100).toFixed(1)}%`.replace('+-', '−') : ''}</td><td>${bgF(v)}</td><td>${r.t !== null ? bgS(r.t - v) : ''}</td><td><b>${bgF(r.v)}</b></td><td>${d === null ? '' : Math.abs(d) < 0.5 ? (print ? '일치' : '<span style="color:#0a7a2a;font-weight:800">✓ 일치</span>') : (print ? `${bgF(Math.abs(d))} ${d < 0 ? '부족' : '초과'}` : `<span style="color:#b42318;font-weight:800">⚠ ${bgF(Math.abs(d))} ${d < 0 ? '부족' : '초과'}</span>`)}</td></tr>`); }));
  const t = `<table class="${print ? '' : 'bgt'}" ${print ? '' : 'style="min-width:820px"'}><tr><th>구분</th><th>${L.y} 목표</th><th>${L.prev}</th><th>목표 증가율</th><th>${L.nov}</th><th>목표까지 (목표−잔액)</th><th>${L.y} 예산 입력</th><th>목표 대비</th></tr>${rows.join('')}</table>`;
  return print ? t : `<div class="bgsec"><h3>🎯 ${L.y} 목표 대비 <small>수신 = 예수금, 여신 = 상호금융대출 · 현황판과 같은 목표</small></h3><div class="bgsc">${t}</div></div>`;
}
function bgSplit(g3, g2, f){   // 내부보고 표의 본점/지점 나눠 보기 (수신·대출만)
  const b = bgCalc('plan'), map = { 요구불: 'dd', 저축성: 'sv', 상호대출: 'ln' };
  if (g2 === '예수금' && map[g3]) return `${bgF(b.S.hq[map[g3]])} / ${bgF(b.S.br[map[g3]])}`;
  if (g2 === '예수금' && g3 === '소계') return `${bgF(b.depHq)} / ${bgF(b.depBr)}`;
  if (g3 === '상호대출') return `${bgF(b.S.hq.ln)} / ${bgF(b.S.br.ln)}`;
  if (g3 === '대외') return `${bgF(b.S.hq.ex)} / ${bgF(b.S.br.ex)}`;
  return '';
}
// 과목별 합산표 (본점 + 지점 = 합계)
function bgDetailHtml(){
  const L = bgLabels(), c = bgCalc('plan'), items = bgItems(), seen = new Map();
  items.forEach(it => { const id = it.key.slice(3), r = seen.get(id) || { g: it.g, side: it.side, lab: it.lab, sub: it.sub, hq: null, br: null }; r[it.sc] = it; seen.set(id, r); });
  const v = (it, col) => (it ? bgCell(it, col, c) : null), z = (x) => x || 0;
  let rows = '';
  BG_GROUPS.forEach(G => {
    const list = [...seen.values()].filter(r => r.g === G.g); if (!list.length) return;
    rows += `<tr class="gh"><td colspan="7">${G.side === 'src' ? '조달' : '운용'} · ${esc(G.lab)}</td></tr>` + list.map(r => {
      const p = z(v(r.hq, 'prev')) + z(v(r.br, 'prev')), h = v(r.hq, 'plan'), b = v(r.br, 'plan'), t = z(h) + z(b);
      return `<tr><td>${r.sub ? `<span class="sb">${esc(r.sub)}</span>` : ''}${esc(r.lab)}</td><td>${bgF(p)}</td><td>${bgF(z(v(r.hq, 'nov')) + z(v(r.br, 'nov')))}</td><td>${r.hq ? bgF(h) : '<span class="mut">—</span>'}</td><td>${r.br ? bgF(b) : '<span class="mut">—</span>'}</td><td><b>${bgF(t)}</b></td><td class="${t - p > 0 ? 'pos' : t - p < 0 ? 'neg' : ''}">${bgS(t - p)}</td></tr>`; }).join('')
      + `<tr class="sub"><td>${esc(G.short)} 소계</td><td>${bgF(bgG(bgCalc('prev'), G.g))}</td><td>${bgF(bgG(bgCalc('nov'), G.g))}</td><td>${bgF(c.S.hq[G.g])}</td><td>${bgF(c.S.br[G.g])}</td><td><b>${bgF(bgG(c, G.g))}</b></td><td>${bgS(bgG(c, G.g) - bgG(bgCalc('prev'), G.g))}</td></tr>`;
  });
  return bgFoldBox('s-det', '🗂 과목별 합산표', '본점 + 지점 = 합계', `<div class="bgsc"><table class="bgt" style="min-width:760px"><tr><th>과목</th><th>${L.prev}</th><th>${L.nov}</th><th>${L.y} 본점</th><th>${L.y} 지점</th><th>${L.y} 합계</th><th>증감</th></tr>${rows}</table></div>`, false);
}

// 설정 (관리자)
function bgSetHtml(){
  const cur = bgCur(), L = bgLabels();
  if (!bgSetDraft) bgSetDraft = JSON.parse(JSON.stringify(bgSet()));
  const s = bgSetDraft, inItems = bgItems().filter(it => it.g === 'in' && !it.tags.includes('reserve'));
  const rate = (k, lab, base) => `<label>${lab}<span class="muted" style="font-weight:500">${base} 요율(%)</span><input data-s="rates.${k}" inputmode="decimal" value="${s.rates[k] ?? ''}" placeholder="%" /></label>`;
  const gr = BG_GROUPS.map(G => `<label>${G.short} 증가율(%)<input data-s="growth.${G.g}" inputmode="decimal" value="${s.growth[G.g] ?? ''}" placeholder="0" /></label>`).join('');
  const ex = s.extra.map((x, i) => `<tr><td>${BG_SC[x.sc]}</td><td>${esc((BG_GROUPS.find(G => G.g === x.g) || {}).lab || x.g)}</td><td>${esc(x.sub || '')}</td><td>${esc(x.lab)}</td><td>${(x.tags || []).includes('agri') ? '출연금 기준' : ''}</td><td><button class="btn small danger" data-a="exdel" data-i="${i}">삭제</button></td></tr>`).join('');
  const grp = (t, d, body) => `<fieldset class="bgfs"><legend>${t}</legend>${d ? `<div class="bgfsd">${d}</div>` : ''}<div class="bgform">${body}</div></fieldset>`;
  const sel = (k, opts) => `<select data-s="${k}">${opts.map(([v, n, on]) => `<option value="${v}" ${on ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const nx = Math.max(...bgYears.map(y => y.year)) + 1;
  return `<div class="bgsec"><h3>⚙ ${bgYear}년 편성 설정 <small>관리자 · 저장하면 모든 담당자 화면에 바로 반영</small>
      <span style="margin-left:auto"><button class="btn primary" data-a="setsave">💾 설정 저장</button></span></h3>
    <div class="bgfsg">
      ${grp('📅 기본', '', `<label>잔액 기준일<input type="date" data-s="baseDate" value="${esc(s.baseDate)}" /></label>
        <label>제안값 반올림 단위(백만원)<select data-s="round">${[1, 10, 50, 100, 500].map(u => `<option ${Number(s.round) === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>`)}
      ${grp('🏦 상환준비예치금 · 차액 조정', '', `<label>비율(%)<input data-s="reservePct" inputmode="decimal" value="${s.reservePct}" /></label>
        <label>계산 방식${sel('reserveAuto', [['1', `${L.y} 예산은 자동(예수금 × 비율)`, s.reserveAuto], ['0', '직접 입력(불일치 경고)', !s.reserveAuto]])}</label>
        <label>조달·운용 차액 조정 과목<select data-s="balanceItem">${inItems.map(it => `<option value="${esc(it.key)}" ${it.key === s.balanceItem ? 'selected' : ''}>${esc((it.sub ? it.sub + ' ' : '') + it.lab)}</option>`).join('')}</select></label>`)}
      ${grp('💹 손익 추정', '과목별 금리는 본점·지점 입력 화면에서', `<label>평잔 기준${sel('pnlBasis', [['plan', `${L.y} 예산 잔액`, s.pnlBasis !== 'mid'], ['mid', `(${L.novShort} 잔액 + ${L.y} 예산) ÷ 2`, s.pnlBasis === 'mid']])}</label>
        <label>기준금리(%)<input data-s="ftp" inputmode="decimal" value="${s.ftp ?? ''}" placeholder="비우면 자동(중앙회 예치 평균)" /></label>`)}
      ${grp('🛡 대손충당금', '', `<label>대출 범위${sel('provLoans', [['ln', '상호금융대출', s.provLoans !== 'lnpl'], ['lnpl', '상호금융대출 + 정책자금대출', s.provLoans === 'lnpl']])}</label>
        <label>증가분 기준${sel('provBase', [['nov', `${L.novShort} 잔액 대비`, s.provBase !== 'prev'], ['prev', `${L.prev} 대비`, s.provBase === 'prev']])}</label>`)}
      ${grp('🧾 분담금 요율', '본지점자금·자금수수 금리는 본점 입력 화면의 금리 칸에서', BG_RATES.filter(([k]) => !(k in BG_INT)).map(([k, lab, base]) => rate(k, lab, base)).join(''))}
      ${grp('💡 제안값 증가율', `${L.novShort} 잔액 × (1 + 증가율) — 담당자 화면의 ‘제안값’`, gr)}
    </div></div>
  <div class="bgsec"><h3>🎯 ${L.y}년 수신 · 여신 목표 <small>억원 · 현황판 목표와 같은 값 (여기서 바꾸면 현황판도 바뀜)</small>
      <span style="margin-left:auto"><button class="btn" data-a="tgsave">🎯 목표 저장</button></span></h3>
    <div class="bgform">${[['dep_hq_t', '수신 · 본점'], ['dep_br_t', '수신 · 지점'], ['loan_hq_t', '여신 · 본점'], ['loan_br_t', '여신 · 지점']].map(([k, n]) => { const v = (bgPerfY[bgYear] || {})[k]; return `<label>${n} (억원)<input data-tg="${k}" inputmode="decimal" value="${v === null || v === undefined ? '' : Number(v) / 100}" placeholder="예: 1100" /></label>`; }).join('')}</div>
    <div class="bghint">수신 = 예수금(요구불+저축성) 합계, 여신 = 상호금융대출 합계(정책자금대출 제외) — 예산검토서식의 수신예산(A)·여신예산(E)와 같은 기준이에요.</div></div>
  ${bgFoldBox('x-extra', '➕ 과목 추가', `새 상품 등 기본 과목에 없는 항목 · 지금 ${s.extra.length}개`, `
    ${ex ? `<div class="bgsc"><table class="bgt" style="min-width:600px"><tr><th>구분</th><th>그룹</th><th>상위 과목</th><th>과목명</th><th>태그</th><th></th></tr>${ex}</table></div>` : '<div class="muted" style="font-size:13px">추가한 과목이 없어요.</div>'}
    <div class="bgform" style="margin-top:10px"><label>구분<select id="bgExSc"><option value="hq">본점</option><option value="br">지점</option></select></label>
      <label>그룹<select id="bgExG">${BG_GROUPS.map(G => `<option value="${G.g}">${esc(G.lab)}</option>`).join('')}</select></label>
      <label>상위 과목(선택)<input id="bgExSub" placeholder="예: 정기예탁금" /></label><label>과목명<input id="bgExLab" placeholder="예: 새 상품" /></label>
      <label>농신보·서민금융 출연금 기준<select id="bgExAgri"><option value="0">아니오</option><option value="1">예 (일반·예탁금대출 성격)</option></select></label></div>
    <div class="dbline" style="margin-top:10px"><button class="btn small" data-a="exadd">＋ 과목 추가</button></div>`, false)}
  ${bgFoldBox('x-xl', '📥 엑셀 불러오기', `예산편성기초자료 → ${L.prev} 칸`, `
    <div style="font-size:13.5px;line-height:1.65">엑셀 「예산편성기초자료」 파일(2025년도 시트 형식)을 고르면 <b>${L.prevY}년 열</b>을 찾아 과목별 <b>${L.prev}</b>로 넣고, 본지점 금리·자금수수 금리도 설정에 넣어요. 파일은 브라우저에서만 읽고 서버로 보내지 않아요.</div>
    <div class="dbline" style="margin-top:10px"><input type="file" id="bgXl" accept=".xlsx,.xls" style="max-width:320px" /><span class="muted" id="bgXlMsg" style="font-size:12.5px"></span></div>`, false)}
  <div class="bgsec"><h3>🔒 확정 · 연도 관리 <small>${cur.locked ? '지금 확정(잠금) 상태' : '지금 작성 중'}</small></h3>
    <div class="bgyr"><div><b>${cur.locked ? '🔓 확정 해제' : '🔒 예산 확정'}</b><span>${cur.locked ? '담당자가 다시 고칠 수 있게 풀어요.' : '담당자는 더 이상 못 고쳐요(관리자만). 조달 = 운용이 맞아야 확정돼요.'}</span>${cur.locked ? '<button class="btn" data-a="unlock">🔓 확정 해제</button>' : '<button class="btn primary" data-a="lock">🔒 예산 확정(잠금)</button>'}</div>
      <div><b>＋ 다음 연도</b><span>이 연도 예산이 ${nx}년 화면의 ‘전년 예산’으로 복사돼요.</span><button class="btn" data-a="newyear" data-y="${nx}">＋ ${nx}년 편성 시작</button></div>
      <div class="dz"><b>🗑 삭제</b><span>${bgYear}년 입력값을 모두 지워요. 되돌릴 수 없어요.</span><button class="btn danger" data-a="delyear">${bgYear}년 편성 삭제</button></div></div></div>`;
}

// ---------- 계산 결과만 갱신 (입력칸은 그대로) ----------
function bgRefresh(){
  const el = $('budget'); if (!el || !bgCur()) return;
  const cols = ['prev', 'nov', 'plan'], C = Object.fromEntries(cols.map(k => [k, bgCalc(k)])), set = (k, v, cls) => el.querySelectorAll(`[data-o="${k}"]`).forEach(x => { x.innerHTML = v; if (cls !== undefined) x.className = cls; });
  const trio = (key, f, noNov) => { const p = f(C.prev), n = f(C.nov), q = f(C.plan);   // noNov: 11월말 잔액은 참고용 — 조달·운용 차액은 표시 안 함
    set(`${key}.prev`, bgF(p)); set(`${key}.nov`, noNov ? '' : bgF(n)); set(`${key}.plan`, `<b>${bgF(q)}</b>`); set(`${key}.rt`, noNov ? '' : bgP(n, p), 'mut');
    set(`${key}.d`, bgS(q - p), q - p > 0 ? 'pos' : q - p < 0 ? 'neg' : ''); set(`${key}.dp`, p ? `${(((q - p) / p) * 100).toFixed(1)}%` : '', 'mut'); set(`${key}.dn`, noNov ? '' : bgS(q - n)); };
  ['hq', 'br'].forEach(sc => { BG_GROUPS.forEach(G => { if (G.sc.includes(sc)) trio(`g.${sc}.${G.g}`, (c) => c.S[sc][G.g]); });
    trio(`side.${sc}.src`, (c) => (sc === 'hq' ? c.hqSrc : c.brSrc)); trio(`side.${sc}.use`, (c) => (sc === 'hq' ? c.hqUse : c.brUse));
    trio(`bal.${sc}`, (c) => (sc === 'hq' ? c.hqSrc - c.hqUse : c.brSrc - c.brUse), true); });
  trio('dep.hq', (c) => c.depHq); trio('dep.br', (c) => c.depBr); trio('ib', (c) => c.ib);
  // 기준일까지 실적 (평잔 · 이자 · 실효금리) — 소계·합계
  { const its = bgItems(), act = (key, list, avgAdd) => { if (!el.querySelector(`[data-o="${key}.avg"]`)) return; const a = bgAct(list), av = a.avg === null && !avgAdd ? null : (a.avg || 0) + (avgAdd || 0);
      set(`${key}.avg`, bgF(av)); set(`${key}.int`, a.int === null ? '' : bgF(a.int, a.int % 1 ? 1 : 0)); set(`${key}.er`, bgErF(a.er), 'bger'); };
    const ibAvg = (() => { const b = its.filter(it => it.sc === 'br'); if (!b.some(it => bgV(it.key, 'avg') !== null)) return null; return b.reduce((x, it) => x + (bgV(it.key, 'avg') || 0) * (it.side === 'src' ? 1 : -1), 0); })();
    ['hq', 'br'].forEach(sc => { const mine = its.filter(it => it.sc === sc);
      BG_GROUPS.forEach(G => { if (G.sc.includes(sc)) act(`g.${sc}.${G.g}`, mine.filter(it => it.g === G.g)); });
      act(`dep.${sc}`, mine.filter(it => it.g === 'dd' || it.g === 'sv'));
      act(`side.${sc}.src`, mine.filter(it => it.side === 'src'), sc === 'hq' ? ibAvg : 0); act(`side.${sc}.use`, mine.filter(it => it.side === 'use'), sc === 'br' ? ibAvg : 0); });
    set('ib.avg', bgF(ibAvg)); }
  set('rsv.plan', `<b>${bgF(C.plan.res)}</b>`);
  ['dep', 'loan'].forEach(k => ['hq', 'br'].forEach(sc => { if (!el.querySelector(`[data-o="tg.${k}.${sc}.v"]`)) return; const r = bgTgtRow(k, sc, C.plan); if (r.t === null) return; const d = r.v - r.t;
    set(`tg.${k}.${sc}.v`, bgF(r.v)); set(`tg.${k}.${sc}.d`, Math.abs(d) < 0.5 ? '✓ 목표와 일치' : `${bgF(Math.abs(d))} ${d < 0 ? '부족' : '초과'}`, Math.abs(d) < 0.5 ? 'ok' : 'bad');
    el.querySelectorAll(`[data-o="tg.${k}.${sc}.bar"]`).forEach(x => { x.style.width = `${Math.min(100, r.t ? (r.v / r.t) * 100 : 0)}%`; x.style.background = Math.abs(d) < 0.5 ? '#1f845a' : d > 0 ? '#c9372c' : '#257de0'; }); }));
  bgItems().forEach(it => {
    if (!el.querySelector(`[data-o="r.${it.key}.d"]`)) return;
    const p = bgCell(it, 'prev', C.prev), n = bgCell(it, 'nov', C.nov), q = bgCell(it, 'plan', C.plan), pr = bgProp(it);
    set(`r.${it.key}.rt`, bgP(n, p), 'mut'); set(`r.${it.key}.er`, bgErF(bgEr(bgV(it.key, 'int'), bgV(it.key, 'avg'))), 'bger');
    set(`r.${it.key}.d`, q === null ? '' : bgS(q - (p || 0)), q === null ? 'mut' : q - (p || 0) > 0 ? 'pos' : q - (p || 0) < 0 ? 'neg' : '');
    set(`r.${it.key}.dp`, q === null || !p ? '' : `${(((q - p) / p) * 100).toFixed(1)}%`, 'mut');
    set(`r.${it.key}.dn`, q === null || n === null ? '' : bgS(q - n));
    set(`r.${it.key}.pp`, pr === null ? '' : `<button class="bgprop" data-a="prop" data-k="${esc(it.key)}" data-v="${pr}" ${bgCanEdit(it.sc) && q !== pr ? '' : 'disabled'} title="${q === pr ? '예산과 같아요' : '눌러서 예산에 넣기'}">${bgF(pr)}</button>`);
  });
  // 균형 줄 색
  el.querySelectorAll('[data-o^="bal."]').forEach(x => { if (x.dataset.o.endsWith('.plan')) { const v = C.plan.diff; x.style.color = Math.abs(v) >= 0.5 && x.dataset.o.includes('hq') ? '#b42318' : '#0a7a2a'; } });
  // 점검 목록
  const ck = bgChecks(), box = $('bgChecks');
  if (box){
    const ic = { bad: '⛔', warn: '⚠️', ok: '✅', info: 'ℹ️' }, scopeOnly = bgTab === 'hq' || bgTab === 'br';
    const list = ck.list.filter(x => !scopeOnly || !x.sc || x.sc === bgTab);
    const bad = list.filter(x => x.lv === 'bad').length;
    box.style.borderLeft = `6px solid ${bad ? '#d93b2b' : list.some(x => x.lv === 'warn') ? '#f2a600' : '#1f845a'}`;
    const cnt = (lv) => list.filter(x => x.lv === lv).length, shown = bgChkOpen ? list : list.filter(x => x.lv === 'bad');
    box.innerHTML = `<button class="bgchkh" data-a="chk"><b>점검</b>${[['bad', '⛔'], ['warn', '⚠️'], ['info', 'ℹ️'], ['ok', '✅']].map(([lv, ic]) => cnt(lv) ? `<span class="${lv}">${ic} ${cnt(lv)}</span>` : '').join('')}<span class="mut" style="margin-left:auto">${bgChkOpen ? '접기 ▲' : '모두 보기 ▼'}</span></button>` + shown.map(x => `<div class="it ${x.lv}"><i>${ic[x.lv]}</i><span>${esc(x.t)}${x.fix === 'balance' && bgCanEdit('hq') ? ` <button class="btn small" data-a="balance" style="margin-left:6px">⚖ ${esc(bgItemName(bgSet().balanceItem))}에 반영</button>` : ''}${x.fix === 'alloc' && bgCanEdit(x.sc) ? ` <button class="btn small" data-a="alloc" data-sc="${x.sc}" data-kind="${x.kind}" style="margin-left:6px">🎯 목표에 맞춰 배분</button>` : ''}</span></div>`).join('');
  }
  bgProvRefresh(el);
  if (bgTab === 'pnl') bgPnlRefresh();
  if (bgTab === 'hq' || bgTab === 'br') bgScopePnlRefresh(bgTab);
}

// ---------- 차트 (SVG) ----------
function bgNice(max){ if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))), m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
const bgTipAttr = (s) => `data-tip="${esc(s)}"`;
function bgGroupedBars(cats, series, W = 640, H = 260, marks){
  const padL = 52, padB = 34, padT = 18, padR = marks && marks.some(m => m !== null && m !== undefined) ? 78 : 8, iw = W - padL - padR, ih = H - padT - padB;
  const max = bgNice(Math.max(1, ...cats.flatMap(c => series.map(s => c.v[s.k] || 0)), ...(marks || []).map(m => m || 0))), y = (v) => padT + ih - (v / max) * ih;
  const gw = iw / cats.length, bw = Math.min(22, (gw - 12) / series.length - 2);
  let g = '';
  for (let i = 0; i <= 4; i++){ const v = (max / 4) * i, yy = y(v); g += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" stroke="#e6e8ee" stroke-width="1"/><text x="${padL - 6}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#6b7385">${bgF(v)}</text>`; }
  cats.forEach((c, i) => {
    const x0 = padL + gw * i + (gw - (bw + 2) * series.length) / 2;
    series.forEach((s, j) => { const v = c.v[s.k] || 0, x = x0 + j * (bw + 2), yy = y(Math.max(0, v)), h = Math.max(0, padT + ih - yy);
      g += `<path d="M${x},${padT + ih}V${yy + Math.min(4, h)}q0,-4 4,-4h${bw - 8}q4,0 4,4V${padT + ih}Z" fill="${s.c}" ${bgTipAttr(`${c.lab} · ${s.n}\n${bgF(v)} 백만원`)}/>`;
      const ly = marks && marks[i] !== null && marks[i] !== undefined && Math.abs(yy - y(marks[i])) < 14 ? Math.min(yy, y(marks[i])) - 6 : yy - 4;   // 목표선과 겹치면 숫자를 선 위로
      if (s.label && v) g += `<text x="${x + bw / 2}" y="${ly}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#16181d">${bgF(v)}</text>`; });
    if (marks && marks[i] !== null && marks[i] !== undefined){ const ym = y(marks[i]), x1 = x0 - 6, x2 = x0 + (bw + 2) * series.length + 4;
      g += `<line x1="${x1}" x2="${x2}" y1="${ym}" y2="${ym}" stroke="#16181d" stroke-width="2" stroke-dasharray="5 3" ${bgTipAttr(`${c.lab} · 목표\n${bgF(marks[i])} 백만원`)}/><text x="${x2 + 3}" y="${ym + 4}" font-size="11" font-weight="800" fill="#16181d">목표 ${bgF(marks[i])}</text>`; }
    g += `<text x="${padL + gw * i + gw / 2}" y="${H - padB + 16}" text-anchor="middle" font-size="12" fill="#44546f" font-weight="700">${esc(c.lab)}</text>`;
  });
  g += `<line x1="${padL}" x2="${W - padR}" y1="${padT + ih}" y2="${padT + ih}" stroke="#9aa3b2"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="과목군별 비교 막대그래프">${g}</svg>`;
}
function bgStackBars(rows, cats, W = 520, H = 150){   // rows: [{lab, vals:[..]}]
  const padL = 70, padR = 16, padT = 18, bh = 34, gap = 18, iw = W - padL - padR, max = Math.max(1, ...rows.map(r => r.vals.reduce((a, b) => a + b, 0)));
  let g = '';
  rows.forEach((r, i) => {
    const yy = padT + i * (bh + gap), tot = r.vals.reduce((a, b) => a + b, 0); let x = padL;
    g += `<text x="${padL - 8}" y="${yy + bh / 2 + 4}" text-anchor="end" font-size="12" font-weight="700" fill="#44546f">${esc(r.lab)}</text>`;
    r.vals.forEach((v, j) => { if (v <= 0) return; const w = (v / max) * iw, ww = Math.max(0, w - 2);
      g += `<rect x="${x}" y="${yy}" width="${ww}" height="${bh}" rx="${j === 0 ? 4 : 0}" fill="${BG_CAT[j]}" ${bgTipAttr(`${r.lab} · ${cats[j]}\n${bgF(v)} 백만원 (${((v / tot) * 100).toFixed(1)}%)`)}/>`;
      if (ww > 38) g += `<text x="${x + ww / 2}" y="${yy + bh / 2 + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" pointer-events="none">${((v / tot) * 100).toFixed(0)}%</text>`;
      x += w; });
    g += `<text x="${Math.min(x + 4, W - 2)}" y="${yy - 4}" text-anchor="end" font-size="11" fill="#16181d" font-weight="800">${bgF(tot)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${padT + rows.length * (bh + gap)}" role="img" aria-label="구성 누적 막대">${g}</svg>`;
}
function bgDiverge(items, W = 560){   // 증감 막대: 이름 칸 · 음수 숫자 칸 · 0축 · 양수 숫자 칸을 따로 잡아 겹치지 않게
  const rowH = 26, padL = 86, room = 66, H = items.length * rowH + 10, vals = items.filter(x => x.v !== null);
  if (!vals.length) return `<div class="muted" style="font-size:13px;padding:28px 0;text-align:center">새해 예산을 입력하면 과목군별 증감이 여기에 나와요.</div>`;
  const neg = Math.max(0, ...vals.map(x => -x.v)), pos = Math.max(0, ...vals.map(x => x.v)), lr = neg ? room : 0, rr = pos ? room : 0;
  const k = (W - padL - lr - rr - 6) / Math.max(1, neg + pos), mid = padL + lr + neg * k;
  let g = `<line x1="${mid}" x2="${mid}" y1="0" y2="${H}" stroke="#9aa3b2"/>`;
  items.forEach((it, i) => { const yy = 5 + i * rowH;
    g += `<text x="${padL - 10}" y="${yy + 15}" text-anchor="end" font-size="12" font-weight="700" fill="#44546f">${esc(it.lab)}</text>`;
    if (it.v === null){ g += `<text x="${mid + 6}" y="${yy + 15}" font-size="11.5" fill="#8590a2">미입력</text>`; return; }
    const w = Math.abs(it.v) * k, p = it.v >= 0, x = p ? mid : mid - w;
    if (w > 0) g += `<rect x="${x}" y="${yy + 3}" width="${Math.max(1, w)}" height="${rowH - 8}" rx="4" fill="${p ? '#257de0' : '#f47230'}" ${bgTipAttr(`${it.lab}\n${bgS(it.v)} 백만원${it.p !== null ? ` (${it.p})` : ''}`)}/>`;
    g += `<text x="${p ? mid + w + 5 : mid - w - 5}" y="${yy + 15}" text-anchor="${p ? 'start' : 'end'}" font-size="11.5" font-weight="800" fill="#16181d">${bgS(it.v)}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="증감 막대">${g}</svg>`;
}
function bgChartsData(){
  const a = bgCalc('prev'), n = bgCalc('nov'), b = bgCalc('plan'), L = bgLabels();
  const groups = BG_GROUPS.map(G => ({ lab: G.short, v: { prev: bgG(a, G.g), nov: bgG(n, G.g), plan: bgG(b, G.g) } }));
  const series = [{ k: 'prev', n: L.prev, c: BG_SERIES.prev }, { k: 'nov', n: L.nov, c: BG_SERIES.nov }, { k: 'plan', n: `${L.y} 예산`, c: BG_SERIES.plan, label: true }];
  const comp = (c, gs) => gs.map(g => bgG(c, g));
  const auto = bgSet().reserveAuto, has = (g) => bgItems().some(it => it.g === g && !(auto && it.tags.includes('reserve')) && bgV(it.key, 'plan') !== null);   // 새해 예산을 하나도 안 넣은 과목군은 '미입력'
  const delta = BG_GROUPS.map(G => { const p = bgG(a, G.g), q = bgG(b, G.g); return has(G.g) ? { lab: G.short, v: q - p, p: p ? `${(((q - p) / p) * 100).toFixed(1)}%` : null } : { lab: G.short, v: null, p: null }; });
  const branch = [{ lab: '본점 수신', v: { prev: a.depHq, nov: n.depHq, plan: b.depHq } }, { lab: '지점 수신', v: { prev: a.depBr, nov: n.depBr, plan: b.depBr } },
    { lab: '본점 여신', v: { prev: a.S.hq.ln, nov: n.S.hq.ln, plan: b.S.hq.ln } }, { lab: '지점 여신', v: { prev: a.S.br.ln, nov: n.S.br.ln, plan: b.S.br.ln } }];   // 여신 = 상호금융대출 (목표와 같은 기준)
  const tg = bgTargets(), marks = [tg.dep.hq, tg.dep.br, tg.loan.hq, tg.loan.br];
  return { groups, series, delta, branch, marks, L,
    srcRows: [{ lab: `${L.prevY} 조달`, vals: comp(a, ['dd', 'sv', 'xf', 'bw']) }, { lab: `${L.y} 조달`, vals: comp(b, ['dd', 'sv', 'xf', 'bw']) }],
    useRows: [{ lab: `${L.prevY} 운용`, vals: comp(a, ['ln', 'pl', 'in', 'ex']) }, { lab: `${L.y} 운용`, vals: comp(b, ['ln', 'pl', 'in', 'ex']) }] };
}
function bgDrawCharts(){
  const d = bgChartsData(), put = (id, h) => { const x = $(id); if (x) x.innerHTML = h; };
  put('bgCh1', bgGroupedBars(d.groups, d.series, 720, 270));
  put('bgCh2a', bgStackBars(d.srcRows, ['요구불', '저축성', '자금수수', '차입금']));
  put('bgCh2b', bgStackBars(d.useRows, ['상호대출', '정책대출', '대내예치', '대외예치']));
  put('bgCh3', bgDiverge(d.delta));
  put('bgCh4', bgGroupedBars(d.branch, d.series, 1100, 260, d.marks));
}

// ---------- 저장 ----------
function bgQueue(key, col, sc, val){
  const k = `${key}|${col}`; clearTimeout(bgPending.get(k));
  bgVals.set(k, { val, by: me, at: new Date().toISOString() });
  bgPending.set(k, setTimeout(() => bgSaveCell(key, col, sc, val), 600));
}
async function bgSaveCell(key, col, sc, val){
  const k = `${key}|${col}`, inp = document.querySelector(`#budget input.bgi[data-k="${CSS.escape(key)}"][data-c="${col}"]`);
  if (inp) inp.classList.add('saving');
  const { error } = await sb.from('budget_vals').upsert({ year: bgYear, item: key, scope: BG_SC[sc], col, val, updated_by: me, updated_at: new Date().toISOString() }, { onConflict: 'year,item,col' });
  bgPending.delete(k);
  if (inp){ inp.classList.remove('saving'); inp.classList.toggle('err', !!error); }
  if (error){ toast('⚠ 저장 실패: ' + error.message); }
}
async function bgSaveMany(rows){   // rows: [{key, col, val}]
  if (!rows.length) return true;
  const it = new Map(bgItems().map(x => [x.key, x])), now = new Date().toISOString();
  const payload = rows.map(r => ({ year: bgYear, item: r.key, scope: BG_SC[(it.get(r.key) || { sc: r.key.slice(0, 2) }).sc], col: r.col, val: r.val, updated_by: me, updated_at: now }));
  for (let i = 0; i < payload.length; i += 300){ const { error } = await sb.from('budget_vals').upsert(payload.slice(i, i + 300), { onConflict: 'year,item,col' }); if (error){ alert('저장하지 못했어요: ' + error.message); return false; } }
  payload.forEach(p => bgVals.set(`${p.item}|${p.col}`, { val: p.val, by: me, at: now }));
  return true;
}
async function bgSaveYear(patch){
  const { error } = await sb.from('budget_years').update(Object.assign({ updated_by: me, updated_at: new Date().toISOString() }, patch)).eq('year', bgYear);
  if (error){ alert('저장하지 못했어요: ' + error.message); return false; }
  return true;
}

// ---------- 이벤트 ----------
function bgWire(el){
  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.classList.contains('bgi')){
      const v = bgParse(t.value); if (Number.isNaN(v)){ t.classList.add('err'); return; } t.classList.remove('err');
      bgQueue(t.dataset.k, t.dataset.c, t.dataset.sc, v); bgRefresh(); return;
    }
    if (t.dataset.s && bgSetDraft){ const [a, b] = t.dataset.s.split('.'); let v = t.value; if (a === 'reserveAuto') v = v === '1'; if (b) bgSetDraft[a][b] = v; else bgSetDraft[a] = v; }
  });
  el.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'bgYearSel'){ if (document.querySelector('#budget input:focus')) document.activeElement.blur(); bgYear = +t.value; bgLoaded = false; await bgLoadYear(); bgLoaded = true; return renderBudget(); }
    if (t.dataset.s && bgSetDraft){ const [a, b] = t.dataset.s.split('.'); let v = t.value; if (a === 'reserveAuto') v = v === '1'; if (b) bgSetDraft[a][b] = v; else bgSetDraft[a] = v; }
    if (t.id === 'bgXl' && t.files[0]){ const f = t.files[0]; t.value = ''; bgImportXl(f); }
  });
  el.addEventListener('focusout', (e) => {   // 칸을 떠나면 숫자 모양(쉼표)으로 정리하고 바로 저장
    const t = e.target; if (!t.classList || !t.classList.contains('bgi')) return;
    let v = bgParse(t.value); if (Number.isNaN(v)) return;
    if (!t.classList.contains('bgr') && bgUnitOdd(t.dataset.k, v)){   // 원 단위로 넣은 값 → 백만원으로
      const m = Math.round((v / 1e6) * 100) / 100;
      if (confirm(`${bgF(v)} 은(는) 원 단위로 보여요.\n이 화면의 금액 단위는 백만원이에요.\n\n${bgF(v)} 원 → ${bgF(m, m % 1 ? 2 : 0)} 백만원으로 바꿀까요?`)){ v = m; bgQueue(t.dataset.k, t.dataset.c, t.dataset.sc, v); bgRefresh(); }
    }
    t.style.background = t.style.borderColor = ''; t.removeAttribute('title');
    t.value = v === null ? '' : bgF(v, v % 1 ? 2 : 0);
    const k = `${t.dataset.k}|${t.dataset.c}`; if (bgPending.has(k)){ clearTimeout(bgPending.get(k)); bgSaveCell(t.dataset.k, t.dataset.c, t.dataset.sc, v); }
  });
  el.addEventListener('keydown', (e) => {   // Enter / ↑↓ 로 같은 열의 위·아래 칸 이동
    const t = e.target; if (!t.classList || !t.classList.contains('bgi')) return;
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const list = [...el.querySelectorAll(`input.bgi[data-c="${t.dataset.c}"]`)], i = list.indexOf(t), n = list[e.key === 'ArrowUp' ? i - 1 : i + 1];
    if (n){ e.preventDefault(); n.focus(); n.select(); }
  });
  el.addEventListener('paste', (e) => {   // 엑셀에서 여러 줄 복사 → 지금 칸부터 아래로 채움 (첫 번째 열만)
    const t = e.target; if (!t.classList || !t.classList.contains('bgi')) return;
    const txt = (e.clipboardData || window.clipboardData).getData('text'); if (!/[\n\t]/.test(txt.trim())) return;
    e.preventDefault();
    const vals = txt.replace(/\r/g, '').split('\n').filter((l, i, a) => !(i === a.length - 1 && l === '')).map(l => bgParse(l.split('\t')[0]));
    const list = [...el.querySelectorAll(`input.bgi[data-c="${t.dataset.c}"][data-sc="${t.dataset.sc}"]`)], i0 = list.indexOf(t); let n = 0;
    vals.forEach((v, j) => { const inp = list[i0 + j]; if (!inp || Number.isNaN(v)) return; inp.value = v === null ? '' : bgF(v, v % 1 ? 2 : 0); bgQueue(inp.dataset.k, inp.dataset.c, inp.dataset.sc, v); n++; });
    bgRefresh(); toast(`📋 ${n}칸에 붙여넣었어요`);
  });
  el.addEventListener('mousemove', (e) => {
    const tip = $('bgTip'), x = e.target.closest && e.target.closest('[data-tip]');
    if (!x){ tip.style.display = 'none'; return; }
    tip.textContent = x.getAttribute('data-tip'); tip.style.display = 'block';
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
  });
  el.addEventListener('mouseleave', () => { $('bgTip').style.display = 'none'; });
  el.addEventListener('toggle', (e) => { const d = e.target; if (!d.dataset || !d.dataset.fold) return; bgFoldSt[d.dataset.fold] = d.open; try { localStorage.setItem('bgFold', JSON.stringify(bgFoldSt)); } catch (x) {} if (d.open) bgRefresh(); }, true);
  el.addEventListener('click', async (e) => {
    const tb = e.target.closest('[data-tab]'); if (tb){ bgTab = tb.dataset.tab; try { localStorage.setItem('bgTab', bgTab); } catch (x) {} if (bgTab !== 'set') bgSetDraft = null; return renderBudget(); }
    const tipEl = e.target.closest('[data-tip]'); if (tipEl && window.matchMedia('(hover:none)').matches){ const tip = $('bgTip'); tip.textContent = tipEl.getAttribute('data-tip'); tip.style.display = 'block'; tip.style.left = Math.max(8, Math.min(window.innerWidth - 200, e.clientX - 60)) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; setTimeout(() => { tip.style.display = 'none'; }, 2500); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'chk'){ bgChkOpen = !bgChkOpen; return bgRefresh(); }
    if (a === 'bgview'){ bgView = b.dataset.v; try { localStorage.setItem('bgView', bgView); } catch (x) {} return bgRerender(); }
    if (a === 'prop'){
      const it = bgItems().find(x => x.key === b.dataset.k); if (!it || !bgCanEdit(it.sc)) return;
      const v = Number(b.dataset.v), inp = el.querySelector(`input.bgi[data-k="${CSS.escape(it.key)}"][data-c="plan"]`); if (inp) inp.value = bgF(v);
      bgQueue(it.key, 'plan', it.sc, v); bgSaveCell(it.key, 'plan', it.sc, v); clearTimeout(bgPending.get(`${it.key}|plan`)); return bgRefresh();
    }
    if (a === 'fillprop'){
      const sc = b.dataset.sc, s = bgSet(), rows = bgItems().filter(it => it.sc === sc && bgV(it.key, 'plan') === null && bgProp(it) !== null && !(it.tags.includes('reserve') && s.reserveAuto)).map(it => ({ key: it.key, col: 'plan', val: bgProp(it) }));
      if (!rows.length) return toast('채울 빈 칸이 없어요 (이미 입력된 예산은 그대로 둬요)');
      if (!confirm(`${BG_SC[sc]} ${rows.length}개 과목의 빈 ${bgYear} 예산 칸에 제안값을 넣을까요?\n(이미 입력된 칸은 바꾸지 않아요)`)) return;
      if (await bgSaveMany(rows)){ toast(`💡 ${rows.length}칸을 채웠어요`); bgRerender(); } return;
    }
    if (a === 'alloc'){
      const sc = b.dataset.sc, kind = b.dataset.kind, r = bgTgtRow(kind, sc), s = bgSet(), u = Number(s.round) || 0, L = bgLabels();
      if (!bgCanEdit(sc)) return; if (r.t === null) return alert('목표가 없어요. ⚙ 설정에서 먼저 입력하세요.');
      const its = bgItems().filter(it => it.sc === sc && (kind === 'dep' ? (it.g === 'dd' || it.g === 'sv') : it.g === 'ln'));
      const w = its.map(it => Math.max(0, bgV(it.key, 'nov') ?? bgV(it.key, 'prev') ?? 0)), W = w.reduce((x, y) => x + y, 0);
      if (!W) return alert(`${L.novShort} 잔액이나 ${L.prev}가 있어야 비중대로 나눌 수 있어요.`);
      const vals = w.map(x => (x ? bgRound(r.t * x / W, u) : 0)); let top = w.indexOf(Math.max(...w)); vals[top] = Math.round((vals[top] + r.t - vals.reduce((x, y) => x + y, 0)) * 100) / 100;   // 반올림 차이는 가장 큰 과목에
      const rows = its.map((it, i) => ({ key: it.key, col: 'plan', val: vals[i] })).filter((x, i) => w[i] || bgV(x.key, 'plan') !== null);
      const name = kind === 'dep' ? '수신(예수금)' : '여신(상호금융대출)';
      if (!confirm(`${BG_SC[sc]} ${name} 목표 ${bgF(r.t)}을(를) ${L.novShort} 잔액(없으면 ${L.prev}) 비중대로 과목별 ${L.y} 예산에 나눠 넣을까요?\n(${rows.length}개 과목 · ${u || 1} 단위 반올림 · 이미 입력한 값은 덮어써요)\n\n${rows.slice(0, 8).map(x => `• ${bgItemName(x.key)}: ${bgV(x.key, 'plan') === null ? '빈칸' : bgF(bgV(x.key, 'plan'))} → ${bgF(x.val)}`).join('\n')}${rows.length > 8 ? '\n…' : ''}`)) return;
      if (await bgSaveMany(rows)){ toast(`🎯 ${name} 목표를 ${rows.length}개 과목에 나눴어요`); bgRerender(); } return;
    }
    if (a === 'balance'){
      const s = bgSet(), it = bgItems().find(x => x.key === s.balanceItem); if (!it || !bgCanEdit(it.sc)) return alert('조정 과목을 고칠 권한이 없어요.');
      const c = bgCalc('plan'); if (Math.abs(c.diff) < 0.5) return toast('이미 조달 = 운용이에요');
      const cur = bgV(it.key, 'plan') || 0, nv = Math.round((cur + c.diff) * 100) / 100;
      if (nv < 0) return alert(`${bgItemName(it.key)}을(를) ${bgF(nv)}(음수)로 만들어야 해서 자동으로 맞출 수 없어요. 대출이나 다른 예치 과목을 줄여주세요.`);
      if (!confirm(`${bgItemName(it.key)} ${bgYear} 예산을 ${bgF(cur)} → ${bgF(nv)} (${bgS(c.diff)}) 로 바꿔 조달 = 운용을 맞출까요?`)) return;
      if (await bgSaveMany([{ key: it.key, col: 'plan', val: nv }])){ toast('⚖ 차액을 반영했어요'); bgRerender(); } return;
    }
    if (a === 'submit'){
      const sc = b.dataset.sc, ck = bgChecks().list.filter(x => (x.lv === 'bad' || x.lv === 'warn') && (!x.sc || x.sc === sc));
      if (ck.length && !confirm(`아래 확인할 사항이 있어요. 그래도 ${BG_SC[sc]} 입력완료로 표시할까요?\n\n${ck.map(x => '• ' + x.t).join('\n')}`)) return;
      const { error } = await sb.from('budget_submit').upsert({ year: bgYear, scope: BG_SC[sc], submitted_by: me, submitted_at: new Date().toISOString() }, { onConflict: 'year,scope' });
      if (error) return alert(error.message); toast(`✅ ${BG_SC[sc]} 입력완료`); await bgLoadYear(); return bgRerender();
    }
    if (a === 'unsubmit'){ const { error } = await sb.from('budget_submit').delete().eq('year', bgYear).eq('scope', BG_SC[b.dataset.sc]); if (error) return alert(error.message); await bgLoadYear(); return bgRerender(); }
    if (a === 'print') return bgPrint();
    if (a === 'xlsx') return bgExport();
    if (!bgAdmin()) return;
    if (a === 'newyear') return bgNewYear(+b.dataset.y);
    if (a === 'setsave'){
      const d = bgSetDraft; if (!d) return;
      const num = (x, lab, lo = 0, hi = 100) => { if (x === '' || x === null || x === undefined) return null; const v = Number(String(x).replace(/[^0-9.\-]/g, '')); if (!isFinite(v) || v < lo || v > hi) throw new Error(`${lab} 값을 확인해주세요`); return v; };
      try {
        const out = { baseDate: d.baseDate, reservePct: num(d.reservePct, '상환준비예치금 비율') ?? 10, reserveAuto: !!d.reserveAuto, balanceItem: d.balanceItem, round: num(d.round, '반올림 단위', 0, 100000) ?? 10, pnlBasis: d.pnlBasis === 'mid' ? 'mid' : 'plan', provBase: d.provBase === 'prev' ? 'prev' : 'nov', provLoans: d.provLoans === 'lnpl' ? 'lnpl' : 'ln', ftp: num(d.ftp, '손익 기준금리', 0, 30),
          rates: Object.fromEntries(BG_RATES.map(([k, lab]) => [k, num(d.rates[k], lab, 0, 30)])), growth: Object.fromEntries(BG_GROUPS.map(G => [G.g, num(d.growth[G.g], `${G.short} 증가율`, -100, 1000)]).filter(([, v]) => v !== null)), extra: d.extra };
        if (await bgSaveYear({ settings: Object.assign({}, bgCur().settings, out) })){ toast('💾 설정을 저장했어요'); bgSetDraft = null; await loadBudget(); }
      } catch (x){ alert(x.message); }
      return;
    }
    if (a === 'tgsave'){
      const row = { year: bgYear, updated_by: me, updated_at: new Date().toISOString() };
      for (const x of el.querySelectorAll('input[data-tg]')){ const t = x.value.replace(/[,\s]/g, ''); if (t === ''){ row[x.dataset.tg] = null; continue; } const v = Number(t); if (!isFinite(v) || v < 0) return alert('목표 금액(억원)을 확인해주세요.'); row[x.dataset.tg] = Math.round(v * 100); }
      if (!confirm(`${bgYear}년 목표를 저장할까요? (현황판 목표도 같이 바뀌어요)\n수신 본점 ${bgEok(row.dep_hq_t)} · 지점 ${bgEok(row.dep_br_t)}\n여신 본점 ${bgEok(row.loan_hq_t)} · 지점 ${bgEok(row.loan_br_t)}`)) return;
      const { error } = await sb.from('perf_year').upsert(row, { onConflict: 'year' }); if (error) return alert('저장하지 못했어요: ' + error.message);
      toast('🎯 목표를 저장했어요'); if (typeof loadPerf === 'function') loadPerf(); await loadBudget(); return;
    }
    if (a === 'exadd'){
      const sc = $('bgExSc').value, g = $('bgExG').value, lab = $('bgExLab').value.trim(), sub = $('bgExSub').value.trim();
      if (!lab) return alert('과목명을 입력해주세요.'); if (!BG_GROUPS.find(G => G.g === g).sc.includes(sc)) return alert(`${BG_SC[sc]}에는 그 그룹이 없어요.`);
      const cur = bgSet(), x = { key: `${sc}.${g}.x${Date.now().toString(36)}`, sc, g, lab: lab.slice(0, 30), sub: sub.slice(0, 20), tags: $('bgExAgri').value === '1' ? ['agri'] : [] };
      if (await bgSaveYear({ settings: Object.assign({}, bgCur().settings, { extra: [...cur.extra, x] }) })){ toast('➕ 과목을 추가했어요'); bgSetDraft = null; await loadBudget(); }
      return;
    }
    if (a === 'exdel'){
      const cur = bgSet(), x = cur.extra[+b.dataset.i]; if (!x) return;
      if (!confirm(`‘${x.lab}’ 과목을 삭제할까요? 입력된 금액도 함께 지워져요.`)) return;
      await sb.from('budget_vals').delete().eq('year', bgYear).eq('item', x.key);
      if (await bgSaveYear({ settings: Object.assign({}, bgCur().settings, { extra: cur.extra.filter((_, i) => i !== +b.dataset.i) }) })){ bgSetDraft = null; await loadBudget(); }
      return;
    }
    if (a === 'lock'){
      const ck = bgChecks(); if (Math.abs(ck.c.diff) >= 0.5) return alert(`조달 총계(${bgF(ck.c.src)})와 운용 총계(${bgF(ck.c.use)})가 ${bgF(Math.abs(ck.c.diff))} 차이 나요.\n먼저 맞춘 뒤 확정하세요.`);
      const w = ck.list.filter(x => x.lv === 'bad' || x.lv === 'warn');
      if (!confirm(`${bgYear}년 예산을 확정(잠금)할까요?${w.length ? `\n\n확인할 사항:\n${w.map(x => '• ' + x.t).join('\n')}` : ''}`)) return;
      if (await bgSaveYear({ locked: true })){ toast('🔒 확정했어요'); await loadBudget(); } return;
    }
    if (a === 'unlock'){ if (!confirm('확정을 해제할까요? 담당자가 다시 고칠 수 있어요.')) return; if (await bgSaveYear({ locked: false })){ await loadBudget(); } return; }
    if (a === 'delyear'){
      if (prompt(`${bgYear}년 편성 자료(입력값 전부)를 삭제합니다. 삭제하려면 ${bgYear} 를 입력하세요.`) !== String(bgYear)) return;
      const { error } = await sb.from('budget_years').delete().eq('year', bgYear); if (error) return alert(error.message);
      toast('삭제했어요'); bgYear = 0; return loadBudget();
    }
  });
}
async function bgNewYear(y){
  if (!y || bgYears.some(x => x.year === y)) return alert(`${y}년 편성이 이미 있어요.`);
  const prevY = bgYears.find(x => x.year === y - 1);
  let copy = false; if (prevY) copy = confirm(`${y}년 예산편성을 만들어요.\n\n${y - 1}년 예산(입력된 ${y - 1} 예산 칸)을 ${y}년 화면의 ‘${y - 1} 예산’으로 복사할까요?\n(설정·추가 과목도 함께 복사)`);
  else if (!confirm(`${y}년 예산편성을 만들까요?\n${y - 1} 예산은 ⚙ 설정의 엑셀 불러오기로 넣을 수 있어요.`)) return;
  const settings = prevY ? Object.assign({}, prevY.settings, { baseDate: `${y - 1}-11-30` }) : {};
  const { error } = await sb.from('budget_years').insert({ year: y, settings, updated_by: me });
  if (error) return alert('만들지 못했어요: ' + error.message);
  if (copy){
    const { data } = await sb.from('budget_vals').select('item,scope,val').eq('year', y - 1).eq('col', 'plan');
    const rows = (data || []).filter(r => r.val !== null && !/^(hq|br)\.pv\./.test(r.item)).map(r => ({ year: y, item: r.item, scope: r.scope, col: 'prev', val: r.val, updated_by: me }));
    // 대손충당금: 전년 편성의 합계(자동 + 추가)를 새해 화면의 ‘전년 기준’으로
    (data || []).filter(r => r.val !== null && /^(hq|br)\.pv\.ar$/.test(r.item)).forEach(r => rows.push({ year: y, item: r.item, scope: r.scope, col: 'plan', val: r.val, updated_by: me }));   // 자동 요율은 그대로 이어서
    { const keep = bgYear; bgYear = y - 1; await bgLoadYear(); ['hq', 'br'].forEach(sc => { const t = bgProv(sc).total; if (t) rows.push({ year: y, item: `${sc}.pv.tot`, scope: BG_SC[sc], col: 'prev', val: Math.round(t * 100) / 100, updated_by: me }); }); bgYear = keep; }
    // 자동 상환준비예치금은 저장값이 없으니 계산값으로 넣는다
    if (prevY && bgSet(prevY).reserveAuto){ const keep = bgYear; bgYear = y - 1; await bgLoadYear(); const res = bgCalc('plan').res; bgYear = keep; const i = rows.findIndex(r => r.item === 'hq.in.rsv'); if (i >= 0) rows[i].val = res; else rows.push({ year: y, item: 'hq.in.rsv', scope: '본점', col: 'prev', val: res, updated_by: me }); }
    // 과목별 금리: 전년 금리(prate)로, 새해 금리(rate)의 시작값으로 복사
    const { data: rt } = await sb.from('budget_vals').select('item,scope,val').eq('year', y - 1).eq('col', 'rate');
    (rt || []).filter(r => r.val !== null).forEach(r => { rows.push({ year: y, item: r.item, scope: r.scope, col: 'prate', val: r.val, updated_by: me }); rows.push({ year: y, item: r.item, scope: r.scope, col: 'rate', val: r.val, updated_by: me }); });
    for (let i = 0; i < rows.length; i += 300){ const r = await sb.from('budget_vals').upsert(rows.slice(i, i + 300), { onConflict: 'year,item,col' }); if (r.error) alert(r.error.message); }
  }
  toast(`📑 ${y}년 편성을 만들었어요`); bgYear = y; await loadBudget();
}

// ---------- 엑셀 불러오기 (2025년도 시트 형식) ----------
function bgXlsxLib(){
  if (window.XLSX) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('엑셀 모듈을 불러오지 못했어요')); document.head.appendChild(s); });
}
async function bgImportXl(file){
  const msg = $('bgXlMsg'); if (msg) msg.textContent = '읽는 중…';
  try {
    await bgXlsxLib();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames.find(n => { const w = wb.Sheets[n]; return w.E2 && /항/.test(String(w.E2.v)) || w.G2 && /\d{4}년/.test(String(w.G2.v)); }) || wb.SheetNames[0]];
    const cell = (a) => (ws[a] ? ws[a].v : null), want = `${bgYear - 1}년`;
    // 왼쪽(G/H)·오른쪽(Q/R) 헤더에서 전년도 열 찾기 — 없으면 가장 최근 연도 열
    const pickCol = (cands) => { const hit = cands.find(c => String(cell(c + '2') || '').trim() === want); return hit || cands.filter(c => /\d{4}년/.test(String(cell(c + '2') || ''))).pop(); };
    const LC = pickCol(['G', 'H']), RC = pickCol(['Q', 'R']);
    if (!LC || !RC) throw new Error('연도 열(예: 2026년)을 찾지 못했어요. 「예산편성기초자료」 형식 파일인지 확인해주세요.');
    const yLab = String(cell(LC + '2')), rows = [], miss = [];
    const known = new Set(bgItems().map(x => x.key));
    BG_XL.forEach(([key, r, side, lab]) => {
      if (!known.has(key)) return;
      const labs = side === 'L' ? [cell('E' + r), cell('F' + r)] : [cell('O' + r), cell('P' + r)], labTxt = labs.filter(Boolean).join(' ');
      if (!labTxt.replace(/\s/g, '').includes(lab)) { miss.push(`${bgItemName(key)} (${r}행: ‘${labTxt || '빈 칸'}’)`); return; }
      const v = cell((side === 'L' ? LC : RC) + r); rows.push({ key, col: 'prev', val: v === null || v === '' ? null : Math.round(Number(v) * 100) / 100 });
    });
    const pct = (v, frac) => (v === null || v === '' || !isFinite(Number(v)) ? null : Math.round(Number(v) * (frac ? 100 : 1) * 10000) / 10000);
    const ib = pct(cell('Q89'), true), xfdd = cell('R93') !== null ? pct(cell('R93'), true) : pct(cell('J45')), xfsv = cell('R94') !== null ? pct(cell('R94'), true) : pct(cell('J46'));
    const sum = (pre) => rows.filter(r => r.key.split('.')[1] && BG_GROUPS.find(G => G.g === r.key.split('.')[1]).side === pre).reduce((a, r) => a + (r.val || 0), 0);
    if (msg) msg.textContent = '';
    if (!confirm(`「${file.name}」의 ${yLab} 열을 ${bgYear}년 화면의 ‘${bgYear - 1} 예산’으로 넣을까요?\n\n· 과목 ${rows.length}개 (조달 ${bgF(sum('src'))} / 운용 ${bgF(sum('use'))} 백만원)\n· 본지점 금리 ${ib ?? '-'}% · 자금수수 금리 요구불 ${xfdd ?? '-'}% / 저축성 ${xfsv ?? '-'}%${miss.length ? `\n\n⚠ 라벨이 달라 건너뛴 과목 ${miss.length}개:\n${miss.slice(0, 8).join('\n')}` : ''}\n\n기존 ‘${bgYear - 1} 예산’ 값은 덮어써요.`)) return;
    if (!(await bgSaveMany(rows))) return;
    const cur = bgSet(), rates = Object.assign({}, cur.rates); if (ib !== null) rates.ib = ib; if (xfdd !== null) rates.xfdd = xfdd; if (xfsv !== null) rates.xfsv = xfsv;
    await bgSaveYear({ settings: Object.assign({}, bgCur().settings, { rates }) });
    toast(`📥 ${rows.length}개 과목을 불러왔어요`); bgSetDraft = null; await loadBudget();
  } catch (x){ if (msg) msg.textContent = ''; alert('불러오지 못했어요: ' + x.message); }
}

// ---------- 엑셀 내려받기 ----------
async function bgExport(){
  try { await bgXlsxLib(); } catch (x){ return alert(x.message); }
  const L = bgLabels(), a = bgCalc('prev'), n = bgCalc('nov'), b = bgCalc('plan'), items = bgItems(), wb = XLSX.utils.book_new();
  for (const sc of ['hq', 'br']){
    const aoa = [[`${BG_SC[sc]} 과목별 예산편성 (단위: 백만원)`], ['구분', '그룹', '상위 과목', '과목', L.prev, L.nov, L.avg, `${L.int} (조달 비용·운용 수익)`, '실효금리(연환산 %)', '진도율', `${L.y} 예산`, '증감', '증감률', `${L.novShort} 대비`]];
    const er = (x) => (x === null ? null : Math.round(x * 100) / 100);
    BG_GROUPS.filter(G => G.sc.includes(sc)).forEach(G => {
      items.filter(it => it.sc === sc && it.g === G.g).forEach(it => { const p = bgCell(it, 'prev', a), v = bgCell(it, 'nov', n), q = bgCell(it, 'plan', b);
        aoa.push([G.side === 'src' ? '조달' : '운용', G.lab, it.sub, it.lab, p, v, bgV(it.key, 'avg'), bgV(it.key, 'int'), er(bgEr(bgV(it.key, 'int'), bgV(it.key, 'avg'))), p && v !== null ? v / p : null, q, q === null ? null : q - (p || 0), q !== null && p ? (q - p) / p : null, q !== null && v !== null ? q - v : null]); });
      const ac = bgAct(items.filter(it => it.sc === sc && it.g === G.g));
      aoa.push(['', `${G.short} 소계`, '', '', a.S[sc][G.g], n.S[sc][G.g], ac.avg, ac.int, er(ac.er), null, b.S[sc][G.g], b.S[sc][G.g] - a.S[sc][G.g], null, b.S[sc][G.g] - n.S[sc][G.g]]);
    });
    aoa.push(['', '본지점자금', '', '', a.ib, n.ib, null, null, null, null, b.ib, b.ib - a.ib, null, b.ib - n.ib]);
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 16 }, { wch: 18 }, ...Array(10).fill({ wch: 13 })];
    XLSX.utils.book_append_sheet(wb, ws, BG_SC[sc]);
  }
  const R = b.review, T = Object.fromEntries('ABCDEFGH'.split('').map(k => [k, R.hq[k] + R.br[k]]));
  const sum = [[`${L.y}년 예산편성 총괄 (단위: 백만원)`], [], ['예산검토서식'], ['구분', '수신예산(A)', '자금수수(B)', '본지점자금(C)', '조달자금계(D)', '여신예산(E)', '본지점자금(F)', '여유자금운용(G)', '운용자금계(H)', '검토'],
    ...[['본점', R.hq], ['지점', R.br], ['합계', T]].map(([k, v]) => [k, v.A, v.B, v.C, v.D, v.E, v.F, v.G, v.H, Math.abs(v.D - v.H) < 0.5 ? '일치' : '불일치']), [],
    ['내부보고용', L.prev, L.nov, `${L.y} 예산`, '증감', '증감률'],
    ...[['예수금 요구불', (c) => bgG(c, 'dd')], ['예수금 저축성', (c) => bgG(c, 'sv')], ['예수금 소계', (c) => c.dep], ['자금수수', (c) => bgG(c, 'xf')], ['차입(정책자금)', (c) => bgG(c, 'bw')], ['조달 합계', (c) => c.src],
      ['대내예치(중앙회)', (c) => bgG(c, 'in')], ['대외예치', (c) => bgG(c, 'ex')], ['상호대출', (c) => bgG(c, 'ln')], ['정책자금대출', (c) => bgG(c, 'pl')], ['운용 합계', (c) => c.use], ['조달 − 운용', (c) => c.diff, 1], ['본지점자금', (c) => c.ib]]
      .map(([k, f, nn]) => [k, f(a), nn ? null : f(n), f(b), f(b) - f(a), f(a) ? (f(b) - f(a)) / f(a) : null]), [],
    ['분담금·충당금·내부이자', `${L.prev} 기준`, `${L.y} 예산 기준`, '증감'],
    ...[['예금자보호 출연금(본점)', (c) => c.contrib.depins.hq], ['예금자보호 출연금(지점)', (c) => c.contrib.depins.br], ['농신보 출연금(본점)', (c) => c.contrib.agri.hq], ['농신보 출연금(지점)', (c) => c.contrib.agri.br],
      ['서민금융진흥원 출연금(본점)', (c) => c.contrib.kinfa.hq], ['서민금융진흥원 출연금(지점)', (c) => c.contrib.kinfa.br], ['출연금 합계', (c) => c.contrib.total], ['본지점 이자', (c) => c.contrib.ib], ['자금수수 이자', (c) => c.contrib.xf]]
      .map(([k, f]) => [k, f(a), f(b), f(a) === null || f(b) === null ? null : f(b) - f(a)]),
    ...['hq', 'br'].flatMap(sc => { const p = bgProv(sc), pp = bgProv(sc, 'prev');
      return [[`대손충당금 자동(${BG_SC[sc]}) — 대출 증가분 ${Math.round(p.growth)} × ${p.rate ?? '-'}%`, null, p.auto, null], ...p.lines.map(x => [`${x.lab}(${BG_SC[sc]}) — ${x.amt ?? '-'} × ${x.rt ?? '-'}%`, null, x.v, null]),
        [`대손충당금 합계(${BG_SC[sc]})`, pp.prevSet ? pp.total : null, p.total, pp.prevSet ? p.total - pp.total : null]]; }),
    [], [`${L.y} 목표 대비`, '목표', `${L.y} 예산`, '차이'],
    ...[['dep', '수신'], ['loan', '여신']].flatMap(([k, nm]) => ['hq', 'br', 'all'].map(sc => { const r = bgTgtRow(k, sc, b); return [`${nm} ${sc === 'all' ? '합계' : BG_SC[sc]}`, r.t, r.v, r.t === null ? null : r.v - r.t]; })),
    [], ['상환준비예치금', b.res, `예수금 × ${bgSet().reservePct}% = ${bgF(b.resReq, 1)}`]];
  const ws = XLSX.utils.aoa_to_sheet(sum); ws['!cols'] = [{ wch: 26 }, ...Array(9).fill({ wch: 14 })];
  XLSX.utils.book_append_sheet(wb, ws, '총괄');
  { const w2 = XLSX.utils.aoa_to_sheet(bgPnlSheet()); w2['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 28 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }]; XLSX.utils.book_append_sheet(wb, w2, '손익추정'); }
  wb.SheetNames.unshift(...wb.SheetNames.splice(wb.SheetNames.indexOf('총괄'), 1));   // 총괄을 맨 앞으로
  XLSX.writeFile(wb, `예산편성_${L.y}.xlsx`);
}

// ---------- 보고서 인쇄 ----------
function bgPrint(){
  // 지금 보고 있는 화면의 내용만 인쇄(화면과 같은 순서): 총괄 = 요약 → 손익(합산) → 그래프 → 내부보고·분담금, 본점/지점 = 손익 요약 → 조달 편성 → 운용 편성, 손익구조 = 합산 1쪽
  const scr = ['hq', 'br', 'pnl'].includes(bgTab) ? bgTab : 'sum', scrName = { sum: '총괄', hq: '본점', br: '지점', pnl: '손익구조' }[scr];
  // A4 가로 고정 쪽: 쪽마다 297×210mm 상자(여백 포함)로 그리고, 내용이 길면 그 쪽 안에서만 축소 → 다음 쪽으로 넘쳐 모양이 틀어지지 않음
  const L = bgLabels(), a = bgCalc('prev'), n = bgCalc('nov'), b = bgCalc('plan'), s = bgSet(), items = bgItems(), ck = bgChecks().list.filter(x => x.lv !== 'info');
  const org = (typeof apSettings !== 'undefined' && apSettings['본점'] && apSettings['본점'].org_name) || '';
  const font = typeof AP_FONT !== 'undefined' ? AP_FONT : "'Apple SD Gothic Neo','Malgun Gothic',sans-serif", link = typeof AP_FONT_LINK !== 'undefined' ? AP_FONT_LINK : '';
  const css = `@page{size:A4 landscape;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  html,body{margin:0;padding:0;background:#fff}body.bgp{font-family:${font};color:#111;font-size:10px;line-height:1.35;padding:0!important;width:297mm!important}
  body.bgp .page{width:297mm;height:210mm;padding:9mm 11mm 11mm;overflow:hidden;position:relative;page-break-after:always;break-after:page}.page:last-child{page-break-after:auto;break-after:auto}
  .in{width:100%;margin:0 auto}.ft{position:absolute;left:11mm;right:11mm;bottom:5mm;display:flex;justify-content:space-between;font-size:8.5px;color:#777;border-top:1px solid #ccc;padding-top:2px}
  @media screen{body.bgp{background:#9aa0aa!important}body.bgp .page{background:#fff;margin:0 0 10px;border:0;box-shadow:0 2px 8px rgba(0,0,0,.25)}}
  .title{display:flex;align-items:flex-end;justify-content:space-between;border-bottom:2.5px solid #111;padding-bottom:4px;margin-bottom:6px}.title h1{font-size:17px;margin:0;letter-spacing:2px}.title .sub{color:#555;font-size:9.5px;text-align:right}.title .org{font-size:10px;font-weight:700;color:#444;letter-spacing:3px}
  h2{font-size:11.5px;margin:7px 0 3px;padding-left:6px;border-left:4px solid #111}h2 small{font-weight:500;color:#555;font-size:9.5px;margin-left:5px}
  table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #666;padding:1.5px 4px;vertical-align:middle;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}th{background:#ececec;font-size:9.5px;text-align:center}td.l{text-align:left}
  .tot td{font-weight:800;background:#efefef}.sub td{font-weight:700;background:#f8f8f8}.gh td{font-weight:800;background:#e6ecfa;text-align:left}.drv td{background:#f1edff;font-weight:700}
  .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:9mm}.grid4{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto auto;gap:4mm 9mm}
  .ck{border:1px solid #666;padding:3px 7px;font-size:9.5px;columns:2;column-gap:8mm}.ck div{break-inside:avoid}.note{font-size:9px;color:#333;margin-top:2px}
  .leg{font-size:9px;color:#444;margin:1px 0}.leg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin:0 3px 0 7px;vertical-align:-1px}.ch svg{width:100%;height:auto;max-height:68mm;display:block}
  .bgpd th.ga{background:#dff1e8}.bgpd th.gp{background:#dde8fb}.bgpd td.ga{background:#f4faf7}.bgpd td.gp{background:#f3f7fe}.bgpd .sub td.ga,.bgpd .tot td.ga{background:#e6f4ee}.bgpd .sub td.gp,.bgpd .tot td.gp{background:#e4edfc}`;
  const R = b.review, T = Object.fromEntries('ABCDEFGH'.split('').map(k => [k, R.hq[k] + R.br[k]]));
  const rv = (k, v, cls = '') => `<tr class="${cls}"><td class="l">${k}</td><td>${bgF(v.A)}</td><td>${bgF(v.B)}</td><td>${bgF(v.C)}</td><td><b>${bgF(v.D)}</b></td><td>${bgF(v.E)}</td><td>${bgF(v.F)}</td><td>${bgF(v.G)}</td><td><b>${bgF(v.H)}</b></td><td style="text-align:center">${Math.abs(v.D - v.H) < 0.5 ? '일치' : '불일치'}</td></tr>`;
  const pct = (x, y) => (y ? `${(((x - y) / y) * 100).toFixed(1)}%` : '');
  const rep = [['예수금 요구불', (c) => bgG(c, 'dd')], ['예수금 저축성', (c) => bgG(c, 'sv')], ['예수금 소계', (c) => c.dep, 'sub'], ['자금수수', (c) => bgG(c, 'xf')], ['차입(정책자금)', (c) => bgG(c, 'bw')], ['자금조달 합계', (c) => c.src, 'tot'],
    ['대내예치(중앙회)', (c) => bgG(c, 'in')], ['대외예치', (c) => bgG(c, 'ex')], ['예치금 소계', (c) => bgG(c, 'in') + bgG(c, 'ex'), 'sub'], ['상호대출', (c) => bgG(c, 'ln')], ['정책자금대출', (c) => bgG(c, 'pl')], ['대출 소계', (c) => bgG(c, 'ln') + bgG(c, 'pl'), 'sub'], ['자금운용 합계', (c) => c.use, 'tot'], ['조달 − 운용', (c) => c.diff, 'bal'], ['본지점자금', (c) => c.ib, 'drv']];
  const repT = `<table><colgroup><col style="width:25%"><col><col><col style="width:10%"><col><col><col style="width:10%"></colgroup><tr><th>구분</th><th>${L.prev}</th><th>${L.novShort}</th><th>진도율</th><th>${L.y} 예산</th><th>증감</th><th>증감률</th></tr>${rep.map(([k, f, cls]) => `<tr class="${cls === 'bal' ? '' : cls || ''}"><td class="l">${k}</td><td>${bgF(f(a))}</td><td>${cls === 'bal' ? '' : bgF(f(n))}</td><td>${cls === 'bal' ? '' : bgP(f(n), f(a))}</td><td><b>${bgF(f(b))}</b></td><td>${bgS(f(b) - f(a))}</td><td>${pct(f(b), f(a))}</td></tr>`).join('')}</table>`;
  const cRows = [['예금자보호기금 출연금', 'depins'], ['농신보 출연금', 'agri'], ['서민금융진흥원 출연금', 'kinfa']];
  const conT = `<table><colgroup><col style="width:30%"><col style="width:12%"><col><col><col><col><col></colgroup><tr><th>항목</th><th>요율</th><th>본점 ${L.prevY}</th><th>본점 ${L.y}</th><th>지점 ${L.prevY}</th><th>지점 ${L.y}</th><th>합계 ${L.y}</th></tr>
    ${cRows.map(([k, r]) => `<tr><td class="l">${k}</td><td>${s.rates[r] ?? '-'}%</td><td>${bgF(a.contrib[r].hq, 2)}</td><td>${bgF(b.contrib[r].hq, 2)}</td><td>${bgF(a.contrib[r].br, 2)}</td><td>${bgF(b.contrib[r].br, 2)}</td><td><b>${bgF((b.contrib[r].hq || 0) + (b.contrib[r].br || 0), 2)}</b></td></tr>`).join('')}
    <tr class="tot"><td class="l">출연금 합계</td><td></td><td>${bgF(a.contrib.hqTotal, 2)}</td><td>${bgF(b.contrib.hqTotal, 2)}</td><td>${bgF(a.contrib.brTotal, 2)}</td><td>${bgF(b.contrib.brTotal, 2)}</td><td>${bgF(b.contrib.total, 2)}</td></tr>
    ${(() => { const P = { hq: bgProv('hq'), br: bgProv('br') }, A = { hq: bgProv('hq', 'prev'), br: bgProv('br', 'prev') }, pa = (x) => (x.prevSet ? bgF(x.total, 2) : '-');
      return `<tr><td class="l">대출 증가분 충당금 (자동)</td><td>${bgPct2(P.hq.rate) || '-'} / ${bgPct2(P.br.rate) || '-'}</td><td></td><td>${bgF(P.hq.auto ?? 0, 2)}</td><td></td><td>${bgF(P.br.auto ?? 0, 2)}</td><td>${bgF((P.hq.auto ?? 0) + (P.br.auto ?? 0), 2)}</td></tr>
      <tr><td class="l">연체·재분류 추가충당금</td><td>수기</td><td></td><td>${bgF(P.hq.add, 2)}</td><td></td><td>${bgF(P.br.add, 2)}</td><td>${bgF(P.hq.add + P.br.add, 2)}</td></tr>
      <tr class="tot"><td class="l">대손충당금 합계</td><td></td><td>${pa(A.hq)}</td><td>${bgF(P.hq.total, 2)}</td><td>${pa(A.br)}</td><td>${bgF(P.br.total, 2)}</td><td>${bgF(P.hq.total + P.br.total, 2)}</td></tr>`; })()}</table>
    <table style="margin-top:3mm"><colgroup><col style="width:30%"><col style="width:18%"><col><col><col></colgroup><tr><th>내부이자</th><th>금리</th><th>${L.prevY} 기준</th><th>${L.y} 기준</th><th>증감</th></tr>
    <tr><td class="l">본지점 이자 (지점 수익·본점 비용)</td><td>${bgRatesEff().ib ?? '-'}%</td><td>${bgF(a.contrib.ib, 2)}</td><td><b>${bgF(b.contrib.ib, 2)}</b></td><td>${a.contrib.ib === null ? '' : bgS(b.contrib.ib - a.contrib.ib, 2)}</td></tr>
    <tr><td class="l">자금수수 이자 (본점 비용)</td><td>${bgRatesEff().xfdd ?? '-'}% / ${bgRatesEff().xfsv ?? '-'}%</td><td>${bgF(a.contrib.xf, 2)}</td><td><b>${bgF(b.contrib.xf, 2)}</b></td><td>${bgS(b.contrib.xf - a.contrib.xf, 2)}</td></tr></table>`;
  const ibT = `<table><colgroup><col style="width:40%"><col><col><col><col></colgroup><tr><th>본지점자금</th><th>${L.prev}</th><th>${L.novShort}</th><th>${L.y} 예산</th><th>증감</th></tr>
    ${[['지점 조달 (예수금)', (c) => c.brSrc], ['지점 운영 (대출 + 대외예치)', (c) => c.brUse - c.ib], ['본지점자금 (지점 → 본점)', (c) => c.ib, 'drv']].map(([k, f, cls]) => `<tr class="${cls || ''}"><td class="l">${k}</td><td>${bgF(f(a))}</td><td>${bgF(f(n))}</td><td><b>${bgF(f(b))}</b></td><td>${bgS(f(b) - f(a))}</td></tr>`).join('')}</table>`;
  const d = bgChartsData();
  const leg3 = `<div class="leg"><i style="background:${BG_SERIES.prev}"></i>${L.prev}<i style="background:${BG_SERIES.nov}"></i>${L.nov}<i style="background:${BG_SERIES.plan}"></i>${L.y} 예산</div>`;
  // 본점·지점 과목별 편성 — 화면 표와 같은 묶음 [전년 기준 · 전년 실적 · 새해 계획 · 비교], 조달·운용 한 쪽씩
  const side = (sc, sd) => {
    const P = bgPnl(sc), pr = new Map(P.rows.map(x => [x.key, x])), gp = (g) => P.groups.find(G => G.g === g) || {};
    const r1 = (v) => (v === null || v === undefined ? '' : bgF(v, v % 1 ? 1 : 0)), rt = (v) => (v === null || v === undefined ? '' : bgPct(v));
    let h = `<table class="bgpd"><colgroup><col style="width:19%"><col><col style="width:5.5%"><col><col><col style="width:6.5%"><col style="width:6%"><col><col style="width:5.5%"><col style="width:7.5%"><col><col style="width:6%"></colgroup>
      <tr><th rowspan="2">과목</th><th colspan="2">${L.prevY} 기준</th><th colspan="4" class="ga">${L.prevY} 실적 (1~${+String(s.baseDate).slice(5, 7) || 11}월)</th><th colspan="3" class="gp">${L.y} 계획</th><th colspan="2">${L.prevY} 대비</th></tr>
      <tr><th>예산</th><th>금리</th><th class="ga">${L.novShort} 잔액</th><th class="ga">평잔</th><th class="ga">이자</th><th class="ga">실효금리</th><th class="gp">예산</th><th class="gp">금리</th><th class="gp">예상 이자</th><th>증감</th><th>증감률</th></tr>`;
    const line = (lab, x, cls) => `<tr class="${cls || ''}"><td class="l">${lab}</td><td>${bgF(x.p)}</td><td>${rt(x.pr)}</td><td class="ga">${bgF(x.v)}</td><td class="ga">${bgF(x.avg)}</td><td class="ga">${r1(x.int)}</td><td class="ga">${bgErF(x.er ?? null)}</td><td class="gp"><b>${bgF(x.q)}</b></td><td class="gp">${rt(x.r)}</td><td class="gp">${r1(x.pa)}</td><td>${x.q === null || x.q === undefined ? '' : bgS(x.q - (x.p || 0))}</td><td>${x.q !== null && x.q !== undefined && x.p ? pct(x.q, x.p) : ''}</td></tr>`;
    BG_GROUPS.filter(G => G.side === sd && G.sc.includes(sc)).forEach(G => {
      const its = items.filter(it => it.sc === sc && it.g === G.g);
      h += `<tr class="gh"><td colspan="12">${G.lab}</td></tr>` + its.map(it => { const q = bgCell(it, 'plan', b), x = pr.get(it.key) || {};
        const o = { p: bgCell(it, 'prev', a), pr: bgRate(it, 'prate'), v: bgCell(it, 'nov', n), avg: bgV(it.key, 'avg'), int: bgV(it.key, 'int'), er: bgEr(bgV(it.key, 'int'), bgV(it.key, 'avg')), q, r: bgRate(it, 'rate'), pa: x.has ? x.amt : null };
        return o.p === null && o.v === null && q === null && o.avg === null && o.int === null ? '' : line(`${it.sub ? it.sub + ' · ' : ''}${esc(it.lab)}`, o); }).join('');
      const ac = bgAct(its), g = gp(G.g);
      h += line(`${G.short} 소계`, { p: a.S[sc][G.g], v: n.S[sc][G.g], avg: ac.avg, int: ac.int, er: ac.er, q: b.S[sc][G.g], r: g.rate, pa: g.amt }, 'sub');
      if (G.g === 'sv'){ const ad = bgAct(items.filter(it => it.sc === sc && (it.g === 'dd' || it.g === 'sv')));
        h += line(`${BG_SC[sc]} 예수금 합계`, { p: sc === 'hq' ? a.depHq : a.depBr, v: sc === 'hq' ? n.depHq : n.depBr, avg: ad.avg, int: ad.int, er: ad.er, q: sc === 'hq' ? b.depHq : b.depBr }, 'sub'); }
    });
    if ((sc === 'hq' && sd === 'src') || (sc === 'br' && sd === 'use')){ const g = gp('ib'); h += line('본지점자금 (지점 → 본점, 자동)', { p: a.ib, pr: bgN(bgRatesEff('prev').ib), v: n.ib, q: b.ib, r: g.rate, pa: g.amt }, 'drv'); }
    const tot = (c) => (sc === 'hq' ? (sd === 'src' ? c.hqSrc : c.hqUse) : (sd === 'src' ? c.brSrc : c.brUse)), at = bgAct(items.filter(it => it.sc === sc && it.side === sd));
    return h + line(`${BG_SC[sc]} ${sd === 'src' ? '조달' : '운용'} 합계`, { p: tot(a), v: tot(n), avg: at.avg, int: at.int, er: at.er, q: tot(b), r: sd === 'src' ? P.costR : P.yieldR, pa: sd === 'src' ? P.exp : P.inc }, 'tot') + '</table>';
  };
  const detail = (sc, sd) => { const bal = (c) => (sc === 'hq' ? c.hqSrc - c.hqUse : c.brSrc - c.brUse), P = bgPnl(sc), an = bgAnn();
    return `${side(sc, sd)}<div class="note" style="margin-top:3px">${sd === 'src' ? `이자 = 이자비용 · 실효금리 = 이자 ÷ 평잔 × ${an.yd}/${an.days} · 예상 이자 = 평잔 × ${L.y} 금리${sc === 'hq' ? ' · 본점 조달에는 지점에서 넘어오는 본지점자금 포함' : ''}`
      : `이자 = 이자수익 · ${BG_SC[sc]} 조달 − 운용 : ${L.prev} ${bgS(bal(a))} · ${L.y} 예산 ${bgS(bal(b))} · 예상 순이자이익 ${bgS(P.nii, 1)}${sc === 'br' ? ' (지점의 남는 자금은 본지점자금으로 본점에 이전)' : ''}`}</div>`; };
  const pages = [
    ['예산편성 · 요약', `<h2>점검 결과</h2><div class="ck">${ck.map(x => `<div>${x.lv === 'ok' ? '✓' : x.lv === 'bad' ? '✗' : '!'} ${esc(x.t)}</div>`).join('') || '-'}</div>
      ${bgHasTarget() ? `<h2>${L.y} 목표 대비 <small>(수신 = 예수금, 여신 = 상호금융대출)</small></h2>${bgTgtTable(true)}` : ''}
      <h2>예산검토서식 <small>(${L.y} 예산)</small></h2><table><colgroup><col style="width:8%"><col><col><col><col><col><col><col><col><col style="width:8%"></colgroup><tr><th rowspan="2">구분</th><th colspan="4">자금조달</th><th colspan="4">자금운용</th><th rowspan="2">검토</th></tr><tr><th>수신예산(A)</th><th>자금수수(B)</th><th>본지점자금(C)</th><th>조달자금계(D)</th><th>여신예산(E)</th><th>본지점자금(F)</th><th>여유자금운용(G)</th><th>운용자금계(H)</th></tr>${rv('본점', R.hq)}${rv('지점', R.br)}${rv('합계', T, 'tot')}</table>
      <div class="note">정책자금 차입 ${bgF(b.policy.bw)} / 정책자금대출 ${bgF(b.policy.pl)} (서식 밖 상계) · 상환준비예치금 ${bgF(b.res)} = 예수금 ${bgF(b.dep)} × ${s.reservePct}% · 여유자금운용(G) = 본점 대내·대외 예치, 지점 대외예치</div>`],
    ['손익 (추정 · 합산)', () => { const q = bgPnl('all'); return q.inc || q.exp ? bgPnlPrint('all') : null; }, 'sum'],
    ['예산편성 그래프', `<div class="grid4"><div class="ch"><h2>과목군별 비교</h2>${leg3}${bgGroupedBars(d.groups, d.series, 720, 260)}</div><div class="ch"><h2>${L.prevY} 대비 증감 <small>(${L.y} 예산 − ${L.prev})</small></h2>${bgDiverge(d.delta, 600)}</div>
      <div class="ch"><h2>조달 · 운용 구성</h2><div class="leg">${['요구불', '저축성', '자금수수', '차입금'].map((k, i) => `<i style="background:${BG_CAT[i]}"></i>${k}`).join('')}</div>${bgStackBars(d.srcRows, ['요구불', '저축성', '자금수수', '차입금'], 600)}<div class="leg">${['상호대출', '정책대출', '대내예치', '대외예치'].map((k, i) => `<i style="background:${BG_CAT[i]}"></i>${k}`).join('')}</div>${bgStackBars(d.useRows, ['상호대출', '정책대출', '대내예치', '대외예치'], 600)}</div>
      <div class="ch"><h2>본점 · 지점 수신 / 여신 <small>(점선 = ${L.y} 목표)</small></h2>${leg3}${bgGroupedBars(d.branch, d.series, 720, 260, d.marks)}</div></div>`],
    ['내부보고 · 분담금', `<div class="two"><div><h2>내부보고용 요약 <small>(본점 + 지점)</small></h2>${repT}</div>
      <div><h2>분담금 · 대손충당금 · 내부이자</h2>${conT}<h2>내부손익 · 본지점자금</h2>${ibT}</div></div>`, 'sum'],
    ['손익 구조 (추정 · 합산)', () => bgPnlPrint('all'), 'pnl'],
    // 본점·지점: 화면 순서대로 손익 요약 → 조달 편성 → 운용 편성
    ...['hq', 'br'].flatMap(sc => [[`${BG_SC[sc]} 손익 (추정)`, () => bgPnlPrint(sc, 'sum'), sc], [`${BG_SC[sc]} 조달 편성`, () => detail(sc, 'src'), sc], [`${BG_SC[sc]} 운용 편성`, () => detail(sc, 'use'), sc]]),
  ].filter(x => (x[2] || 'sum') === scr).map(([t, body]) => [t, typeof body === 'function' ? body() : body]).filter(x => x[1] !== null);
  const N = pages.length, stamp = `${L.y}년 예산편성 · 잔액 기준일 ${esc(s.baseDate)} · 단위 : 백만원 · ${bgLocked() ? '확정' : '작성중'}`;
  const fit = `<script>(function(){function fit(){document.querySelectorAll('.page').forEach(function(p){var i=p.querySelector('.in');i.style.zoom='';var cs=getComputedStyle(p),max=p.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom),h=i.scrollHeight;if(h>max)i.style.zoom=Math.max(.55,(max-2)/h).toFixed(3);});}
    fit();window.addEventListener('load',fit);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);window.addEventListener('beforeprint',fit);})();<\/script>`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>예산편성 · ${scrName}</title>${link}<style>${css}</style></head><body class="bgp">
  ${pages.map(([t, body], i) => `<section class="page"><div class="in"><div class="title"><div><div class="org">${esc(org)}</div><h1>${t}</h1></div><div class="sub">${stamp}<br>출력 ${esc(kstToday())}</div></div>${body}</div><div class="ft"><span>${esc(org)} 예산편성 ${L.y}</span><span>${i + 1} / ${N}</span></div></section>`).join('')}
  ${fit}</body></html>`;
  if (typeof apPreview === 'function') apPreview(html, `예산편성 · ${scrName}`, `예산편성_${L.y}_${scrName}`, true);
  else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); }
}
