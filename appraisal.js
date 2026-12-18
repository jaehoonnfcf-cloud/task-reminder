// 감정평가 관리 — index.html 의 전역(sb, $, esc, me, meRow, members, nameOf, kstToday, toast, divn …)을 함께 쓴다.
// 상태 구분 없이: 의뢰 등록 → 담당자가 평가기관별 가격을 받아 입력 → (선택) 채택

const VWORLD_KEY = '77A8D989-2D72-4900-A553-C5CF92742E9C';   // 브이월드 인증키 (NFCF_CRM 과 동일, 도메인 등록 필요)
const AP_FONT = "'Pretendard Variable',Pretendard,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif";
const AP_FONT_LINK = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.css">';
const AP_KINDS = {
  '토지':   { area: '토지면적 (㎡)', detail: '비고' },
  '건물':   { area: '건물면적 (㎡)', detail: '건물명 · 비고', land: true },
  '집합건물': { area: '전용면적 (㎡)', detail: '동 · 호수' },
};
const AP_JIMOK = ['대', '전', '답', '임야', '잡종지', '공장용지', '도로', '구거', '하천', '과수원', '목장용지', '학교용지', '주차장', '주유소용지', '창고용지', '체육용지', '종교용지', '철도용지', '제방', '유지', '수도용지', '공원', '묘지', '양어장', '염전', '광천지', '사적지', '유원지'];
const AP_JIMOK_ABBR = { '대': '대', '전': '전', '답': '답', '임': '임야', '잡': '잡종지', '공': '공장용지', '도': '도로', '구': '구거', '천': '하천', '과': '과수원', '목': '목장용지', '학': '학교용지', '차': '주차장', '주': '주유소용지', '창': '창고용지', '체': '체육용지', '종': '종교용지', '철': '철도용지', '제': '제방', '수': '수도용지', '원': '공원', '묘': '묘지' };

let apCases = [], apFirms = [], apSettings = {}, apOpenId = null, apFormId = null, apTimer = null;
let apTab = (() => { try { const t = localStorage.getItem('apTab'); return t === 'rti' || t === 'dep' || t === 'fire' ? t : 'ap'; } catch (e) { return 'ap'; } })();
let apMainView = (() => { try { return localStorage.getItem('apMain') || 'map'; } catch (e) { return 'map'; } })();
let apQ = '', apMine = false, apScope = 'all', apType = 'all', apView = 'active';

const AP_TYPES = ['신규대출', '추가대출', '기한연장', '채권관리', '기타'];
const apTypeText = (c) => c.handling_type ? (c.handling_type === '기타' && c.handling_note ? `기타 · ${c.handling_note}` : c.handling_type) : '-';
const apCaseNo = (c) => `${String(c.request_date || '').slice(0, 4)}-${String(c.id).padStart(4, '0')}`;
const apCan = () => !!(meRow && (meRow.is_admin || meRow.perm_appraisal));

// ---------- 금액 ----------
const apWon = (n) => {
  if (n === null || n === undefined || n === '') return '-';
  n = Number(n); if (!n) return '0원';
  const e = Math.floor(n / 1e8), m = Math.floor(n % 1e8 / 1e4), r = n % 1e4;
  return [e && `${e}억`, m && `${m.toLocaleString('ko-KR')}만`, r && `${r.toLocaleString('ko-KR')}`].filter(Boolean).join(' ') + '원';
};
const apNum = (s) => { const d = String(s ?? '').replace(/[^0-9]/g, ''); return d ? Number(d) : null; };
const apComma = (s) => { const n = apNum(s); return n === null ? '' : n.toLocaleString('ko-KR'); };
// ㎡ → 평 (1평 = 400/121㎡ ≈ 3.3058㎡). 소수 둘째 자리까지
const apPy = (m2) => { const n = Number(String(m2 ?? '').replace(/,/g, '')); return m2 === null || m2 === undefined || m2 === '' || isNaN(n) || n <= 0 ? '' : (n / (400 / 121)).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '평'; };
const apM2Py = (m2) => { const p = apPy(m2); return `${Number(m2).toLocaleString('ko-KR')}㎡${p ? ` (${p})` : ''}`; };

// ---------- 스타일 ----------
(function(){
  const st = document.createElement('style');
  st.textContent = `
  #appraisal{ display:none; flex-direction:column; gap:14px; min-width:0; }
  .aphead,.aprow{ display:grid; grid-template-columns:minmax(170px,1.1fr) minmax(200px,1.5fr) minmax(170px,1.3fr) 190px 86px; gap:12px; align-items:center; padding:0 26px; }
  .aphead{ font-size:12px; font-weight:700; color:var(--muted); padding-top:4px; padding-bottom:8px; }
  .aprow{ padding-top:16px; padding-bottom:16px; cursor:pointer; background:#fff; border-radius:22px; box-shadow:var(--sh); margin-bottom:12px; transition:box-shadow .15s, transform .15s; }
  .aprow:hover{ background:#fff; box-shadow:var(--sh-hover); transform:translateY(-1px); }
  .aprow .tt{ font-size:16.5px; letter-spacing:-.02em; font-weight:700; line-height:1.35; word-break:break-word; }
  .aprow .ts{ font-size:12.5px; color:var(--muted); margin-top:2px; }
  .afc{ display:inline-flex; align-items:center; gap:3px; font-size:12.5px; font-weight:700; padding:4px 11px; border-radius:99px; margin:2px 4px 2px 0; background:var(--warn-soft); color:var(--warn); white-space:nowrap; }
  .afc.ok{ background:var(--green-soft); color:var(--green); }
  .apmoney{ font-size:14px; font-weight:700; line-height:1.4; }
  .apmoney small{ display:block; font-size:12px; font-weight:500; color:var(--muted); }
  .chip.sc-본점{ background:var(--accent-soft); color:var(--accent); } .chip.sc-지점{ background:#eef1f6; color:#4b5563; } .chip.sc-통합{ background:#fbeed3; color:#7a4500; }
  .apPanel{ max-width:1040px !important; }
  .apsec{ margin-top:22px; } .apsec > .k{ font-size:13px; font-weight:800; color:#44546f; margin-bottom:8px; }
  .apinfo{ margin-top:14px; display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px 18px; }
  .apinfo .k{ font-size:12px; color:var(--muted); font-weight:600; } .apinfo .v{ font-size:15px; font-weight:600; margin-top:2px; word-break:break-word; }
  table.apt{ width:100%; border-collapse:collapse; font-size:14px; }
  table.apt th{ text-align:left; font-size:12.5px; color:#5a6172; font-weight:700; background:var(--field); padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:bottom; }
  table.apt td{ padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
  .apcmts{ display:flex; flex-direction:column; gap:2px; }
  .apcmt{ display:flex; gap:10px; padding:10px 2px; border-bottom:1px solid var(--line); }
  .apcmt .bd{ flex:1; min-width:0; } .apcmt .hd{ font-size:12.5px; color:var(--muted); display:flex; gap:4px; align-items:center; } .apcmt .hd b{ color:var(--ink); }
  .apcmt .tx{ font-size:14.5px; line-height:1.5; white-space:pre-wrap; word-break:break-word; margin-top:2px; }
  .apce{ display:flex; align-items:center; gap:8px; margin-top:8px; flex-wrap:wrap; } .apce label{ margin:0; display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:600; color:var(--muted); } .apce input[type=date]{ width:auto; min-height:36px; padding:4px 10px; font-size:13.5px; }
  .apcmt .del.edt{ margin-left:auto; } .apcmt .del.edt + .del{ margin-left:0; }
  .apcmt .del{ margin-left:auto; border:0; background:transparent; color:var(--muted); cursor:pointer; font-size:14px; }
  #apCmtInput{ width:100%; margin-top:10px; }
  .pyh{ font-size:12.5px; font-weight:700; color:var(--accent); margin-top:4px; min-height:16px; }
  .apm{ overflow-x:auto; } .apm table{ min-width:560px; }
  .apm th.f{ min-width:170px; } .apm td.c{ min-width:170px; }
  .apm input.amt,.apm input.tamt{ width:100%; text-align:right; font-weight:700; }
  .apm textarea.note{ width:100%; font-size:14px; }
  .apm input.amt.miss{ border-color:#f0a24b; background:#fff8ec; } .apwarn{ margin-top:6px; font-size:12px; font-weight:700; color:var(--warn); }
  .apm .hint{ font-size:12px; color:var(--muted); text-align:right; margin-top:2px; min-height:16px; }
  .apm tr.tot td{ background:var(--chipbg); font-weight:800; font-size:15px; text-align:right; }
  .apm tr.tot td:first-child{ text-align:left; }
  .apm th.f.chosen, .apm td.chosen{ background:#e6f7ee; }
  .apm .fh{ display:flex; align-items:center; gap:6px; font-size:15px; color:var(--ink); }
  .apm .ftel{ display:block; margin:2px 0 4px; font-size:13px; font-weight:600; color:var(--ink); text-decoration:none; white-space:nowrap; } .apm .ftel:hover{ text-decoration:underline; }
  .apm .fh label{ display:inline-flex; align-items:center; gap:4px; margin:0; font-size:12.5px; font-weight:700; color:var(--green); }
  .apm .fmv{ margin-left:auto; display:inline-flex; gap:2px; }
  .apm .fmv button{ width:26px; height:26px; min-height:0; padding:0; border:0; border-radius:8px; background:#fff; color:#5a6172; font-size:10px; cursor:pointer; box-shadow:0 0 0 1px var(--line) inset; }
  .apm .fmv button:hover:not(:disabled){ background:var(--accent-soft); color:var(--accent); }
  .apm .fmv button:disabled{ opacity:.3; cursor:default; }
  .apm .fh input[type=radio]{ width:16px; height:16px; min-height:0; -webkit-appearance:auto; appearance:auto; }
  .apm input[type=date]{ font-size:13px; padding:5px 8px; min-height:34px; margin-top:6px; }
  .apblock{ border:0; border-radius:20px; padding:14px 16px; margin-bottom:12px; background:var(--field); }
  .apblock .bh{ display:flex; align-items:center; justify-content:space-between; font-weight:800; font-size:14px; margin-bottom:6px; }
  .apblock .grid{ display:grid; grid-template-columns:130px 1fr; gap:0 10px; }
  .apblock .grid3{ display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:0 10px; }
  .apres{ border:1px solid var(--line); border-radius:16px; background:#fff; max-height:240px; overflow:auto; margin-top:6px; display:none; }
  .apres .it{ padding:9px 12px; cursor:pointer; border-bottom:1px solid var(--line); font-size:14px; } .apres .it:hover{ background:var(--accent-soft); }
  .apres .it small{ display:block; color:var(--muted); font-size:12px; }
  .apst{ font-size:12.5px; margin-top:4px; color:var(--muted); } .apst.ok{ color:var(--green); } .apst.bad{ color:var(--danger); }
  .apaddr{ font-weight:600; }
  #apFirmList,#apNotifyList{ display:flex; flex-wrap:wrap; gap:4px 16px; }
  .apmapbox{ display:grid; grid-template-columns:minmax(0,1fr) 380px; gap:16px; height:calc(100vh - 300px); min-height:520px; }
  #apMapEl{ min-height:300px; background:#e8ecf1; z-index:0; border-radius:28px; box-shadow:var(--sh); overflow:hidden; } #apMapPanel{ overflow-y:auto; padding:18px 18px; background:#fff; border-radius:28px; box-shadow:var(--sh); }
  .aplegend{ display:flex; flex-wrap:wrap; gap:6px 16px; align-items:center; padding:14px 8px 2px; font-size:12.5px; color:var(--muted); }
  .aplegend i.apin{ display:inline-block; width:12px; height:12px; margin-right:5px; vertical-align:-1px; }
  .apin{ border-radius:50% 50% 50% 0; transform:rotate(-45deg); border:2px solid #fff; box-shadow:0 1px 4px rgba(0,0,0,.45); }
  .apin.s-wait{ background:#f59e0b; } .apin.s-done{ background:#2563eb; } .apin.s-sel{ background:#16a34a; } .apin.s-arc{ background:#9ca3af; }
  .apin-wrap{ background:none !important; border:0 !important; } .apin-wrap .apin{ width:26px; height:26px; display:flex; align-items:center; justify-content:center; }
  .apin-wrap .apin b{ transform:rotate(45deg); color:#fff; font-size:11px; font-weight:800; }
  .apq{ width:18px; height:18px; border-radius:50%; background:#ef4444; border:3px solid #fff; box-shadow:0 0 0 4px rgba(239,68,68,.35); }
  .aprec{ border:0; border-radius:18px; padding:12px 14px; margin-bottom:10px; cursor:pointer; background:var(--chipbg); transition:box-shadow .15s; } .aprec:hover{ background:#eceff5; }
  .aprec .h{ font-weight:800; font-size:14.5px; } .aprec .m{ font-size:12.5px; color:var(--muted); margin-top:2px; } .aprec .w{ font-size:13.5px; font-weight:700; margin-top:4px; }
  .aprec.same{ background:#e6f7ee; } .aprec.same:hover{ background:#dcf3e6; }
  .apnew{ border:2px dashed #cdd3df; border-radius:20px; padding:16px; text-align:center; margin-bottom:10px; }
  .apdup{ margin-top:6px; padding:8px 12px; border-radius:14px; background:var(--warn-soft); color:#8a5a00; font-size:12.5px; font-weight:600; }
  .leaflet-popup-content{ font-family:inherit; font-size:13.5px; line-height:1.5; margin:12px 14px; } .leaflet-popup-content button{ margin-top:6px; }
  @media (max-width:900px){
    .apmapbox{ grid-template-columns:1fr; height:auto; } #apMapEl{ height:56vh; } #apMapPanel{ max-height:none; }
    .aprow{ padding:12px 14px; border-radius:18px; margin-bottom:9px; } .aprow .tt{ font-size:14.5px; } .aprow .ts{ font-size:11.5px; } .afc{ font-size:11.5px; padding:3px 9px; } .apmoney{ font-size:13px; }
    .aprec{ padding:10px 12px; border-radius:16px; } .aprec .h{ font-size:13.5px; } .aprec .m{ font-size:11.5px; } .aprec .w{ font-size:12.5px; } #apMapPanel{ padding:14px; border-radius:22px; } #apMapEl{ border-radius:22px; }
    .aphead{ display:none; }
    .aprow{ grid-template-columns:minmax(0,1fr) auto; gap:6px 10px; padding:12px 14px; }
    .aprow > :nth-child(2),.aprow > :nth-child(3){ grid-column:1 / -1; }
    .apblock .grid{ grid-template-columns:1fr; } .apblock .grid3{ grid-template-columns:1fr; }
  }`;
  document.head.appendChild(st);
})();

// ---------- 오버레이(상세 / 등록·수정) ----------
(function(){
  const d = document.createElement('div');
  d.innerHTML = `
  <div class="ov" id="apDetailOv"><div class="panel apPanel" id="apDetailPanel"></div></div>
  <div class="ov" id="apFormOv"><div class="panel apPanel" id="apFormPanel"></div></div>
  <div class="ov" id="apBundleOv" style="z-index:30"><div class="panel" id="apBundlePanel" style="max-width:520px"></div></div>
  <div class="ov" id="apFaxOv" style="z-index:30"><div class="panel" id="apFaxPanel" style="max-width:540px"></div></div>`;
  document.body.appendChild(d);
  $('apDetailOv').addEventListener('click', (e) => { if (e.target === $('apDetailOv')) apCloseDetail(); });
  $('apFormOv').addEventListener('click', (e) => { if (e.target === $('apFormOv')) apCloseForm(); });
  $('apBundleOv').addEventListener('click', (e) => { if (e.target === $('apBundleOv')) apBundleClose(); });
  $('apFaxOv').addEventListener('click', (e) => { if (e.target === $('apFaxOv')) apCloseFax(); });
})();

// ---------- 데이터 ----------
const apProps = (c) => [...(c.appraisal_properties || [])].sort((a, b) => a.seq - b.seq);
const apFirmName = (id) => (apFirms.find(f => f.id === id) || {}).name || '?';
// 기관 순서: 건마다 직접 정한 순서(sort_order)가 우선, 없으면 평가기관 기본 순서
const apFirmSort = (r) => (apFirms.find(f => f.id === r.firm_id) || {}).sort || 0;
const apReqs = (c) => [...(c.appraisal_requests || [])].sort((a, b) => {
  const ao = a.sort_order ?? null, bo = b.sort_order ?? null;
  if (ao !== null && bo !== null && ao !== bo) return ao - bo;
  if (ao !== null && bo === null) return -1;
  if (ao === null && bo !== null) return 1;
  return apFirmSort(a) - apFirmSort(b) || a.id - b.id;
});
// 평가기관이 가격을 한 번에 불러준 물건들(의뢰별 bundles: [[물건id, 물건id], …])을 하나의 '단위'로 본다. 가격은 묶음의 첫 물건(key)에 저장한다.
function apUnits(props, bundles){
  const ids = new Set(props.map(p => p.id)), inB = new Map(), out = [];
  (bundles || []).forEach((b, bi) => { const m = (b || []).filter(id => ids.has(id)); if (m.length >= 2) m.forEach(id => inB.set(id, bi)); });
  const seen = new Map();
  props.forEach((p, idx) => {
    if (!inB.has(p.id)){ out.push({ key: p.id, members: [p], nos: [idx + 1], group: false }); return; }
    const bi = inB.get(p.id); let u = seen.get(bi);
    if (!u){ u = { key: p.id, members: [], nos: [], group: true, bi }; seen.set(bi, u); out.push(u); }
    u.members.push(p); u.nos.push(idx + 1);
  });
  return out;
}
// 물건 번호 표기: 연속이면 1~5, 떨어져 있으면 1~3·5
const apRange = (nos) => { const out = []; let i = 0; while (i < nos.length){ let j = i; while (j + 1 < nos.length && nos[j + 1] === nos[j] + 1) j++; out.push(j > i ? `${nos[i]}~${nos[j]}` : `${nos[i]}`); i = j + 1; } return out.join('·'); };
const apNos = (u) => apRange(u.nos);
function apReqSum(r, props){
  const m = new Map((r.appraisal_prices || []).map(p => [p.property_id, Number(p.amount)]));
  const units = apUnits(props, r.bundles), have = units.filter(u => m.has(u.key));
  const useTotal = have.length === 0 && r.total_amount !== null && r.total_amount !== undefined;   // 물건별 입력 없이 총액만 받은 경우
  return { total: useTotal ? Number(r.total_amount) : units.reduce((s, u) => s + (m.get(u.key) || 0), 0), filled: have.length, done: useTotal || (units.length > 0 && have.length === units.length), mode: useTotal ? 'total' : have.length ? 'items' : 'none', map: m, count: units.length, miss: units.filter(u => !m.has(u.key)).map(u => apNos(u)) };
}

async function loadAppraisal(){
  const [c, f, st] = await Promise.all([
    sb.from('appraisal_cases').select('*, appraisal_properties(*), appraisal_requests(*, appraisal_prices(*), appraisal_reply_files(*)), appraisal_comments(*)').order('id', { ascending: false }),
    sb.from('appraisal_firms').select('*').order('sort'),
    sb.from('appraisal_settings').select('*'),
  ]);
  if (!st.error) apSettings = Object.fromEntries((st.data || []).map(x => [x.scope, x]));
  if (c.error || f.error){ console.warn('감정평가 불러오기 실패', c.error || f.error); return; }
  apCases = (c.data || []).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id);   // 최근 등록이 맨 위
  apFirms = f.data || [];
  apBadge();
  if (typeof renderRecentComments === 'function') renderRecentComments();
  if (divn === 'appraisal') renderAppraisal();
  if (apOpenId && !(document.activeElement && $('apDetailOv').contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) renderApDetail();
  if (typeof apRenderFirms === 'function' && $('aFirms')) apRenderFirms();
  if ($('aContacts') && !$('aContacts').contains(document.activeElement)) apRenderContacts();
  if ($('aGeo')) apRenderGeo();
}
function scheduleAp(){ clearTimeout(apTimer); apTimer = setTimeout(() => { if (me) loadAppraisal(); }, 400); }
function apBadge(){
  const n = apCases.filter(c => !c.archived_at && apReqs(c).some(r => !apReqSum(r, apProps(c)).done)).length;
  const el = $('nAppraisal'); if (!el) return;
  el.textContent = n || ''; el.style.display = n ? '' : 'none';
}

// ---------- 목록 ----------
// 담보심사 요약 위젯: 상태별 건수 + 의뢰 추이 + 평가기관별 + 취급구분별 (가격 대기 / 가격 도착 / 채택 완료 / 보관)
function apSummaryHtml(){
  const act = apCases.filter(c => !c.archived_at), arc = apCases.length - act.length;
  const st = (c) => c.chosen_firm_id ? 'sel' : (!apReqs(c).length || apReqs(c).some(r => !apReqSum(r, apProps(c)).done)) ? 'wait' : 'done';
  const g = { wait: act.filter(c => st(c) === 'wait'), done: act.filter(c => st(c) === 'done'), sel: act.filter(c => st(c) === 'sel') };
  const amt = (a) => { const n = a.reduce((s, c) => s + (Number(c.loan_amount) || 0), 0); return n ? `대출신청금액 ${apWon(n)}` : ''; };
  const cards = [smCard('t3', '', '가격 대기', '평가기관 회신 전', g.wait.length, amt(g.wait)), smCard('t2', '', '가격 도착', '채택 대기', g.done.length, amt(g.done)), smCard('t5', '', '채택 완료', '진행중 의뢰 중', g.sel.length, amt(g.sel)), smCard('t1', '', '보관', '보관함', arc, '')].join('');
  const wk = smWeeks(apCases.map(c => c.request_date));
  const trend = smWidget('의뢰 추이', '최근 8주 · 신규 의뢰', smChart(wk, '#e8950f', 'smg2') + smNums([['이번 주', wk[wk.length - 1].n + '건'], ['지난 주', wk[wk.length - 2].n + '건'], ['진행중 전체', act.length + '건']]));
  const fc = apFirms.map(f => { const rs = act.flatMap(c => apReqs(c)).filter(r => r.firm_id === f.id); return { f, n: rs.length, sel: act.filter(c => c.chosen_firm_id === f.id).length }; }).filter(x => x.n || x.sel), fm = Math.max(1, ...fc.map(x => x.n));
  const firm = smWidget('평가기관별', '의뢰 · 채택', smBars(fc.map(x => ({ l: x.f.name, r: `${x.n}건 · 채택 ${x.sel}`, p: x.n / fm * 100, c: '#3b82c4' })), '진행중 의뢰가 없어요.'));
  const ty = AP_TYPES.map(k => ({ k, n: act.filter(c => c.handling_type === k).length })).filter(x => x.n), tm = Math.max(1, ...ty.map(x => x.n));
  const typ = smWidget('취급구분별', '진행중 의뢰', smBars(ty.map(x => ({ l: x.k, r: x.n + '건', p: x.n / tm * 100, c: '#f2b44d' })), '진행중 의뢰가 없어요.'));
  return `<div class="smx">${smSection('감정평가 진행 현황', cards)}<div class="smx-grid">${trend}${firm}${typ}</div></div>`;
}
function renderAppraisal(){
  const el = $('appraisal');
  if (!el.dataset.ready){
    el.dataset.ready = '1';
    el.innerHTML = `<div class="seg" id="apTabs" style="align-self:flex-start"><button data-t="ap">🏛 감정평가</button><button data-t="rti">🧮 임대사업자 RTI 계산</button><button data-t="dep">🏠 임차보증금 차감계산</button><button data-t="fire">🔥 화재보험 가입여부</button></div>
    <div id="apSum"></div>
    <div class="seg" id="apMain" style="align-self:flex-start;background:#fff;box-shadow:var(--sh)"><button data-m="map">🗺 지도 (기록 찾기)</button><button data-m="list">📋 목록</button></div>
    <div id="apMapWrap" class="list-panel" style="display:none">
      <div class="toolbar" style="position:relative">
        <input id="apMq" class="search" type="search" placeholder="🔍 지번 검색 (예: 동산면 원창리 99) — 기존 감정 기록 찾기" style="min-width:240px" />
        <button class="btn primary small" id="apMgo">검색</button>
        <select id="apMr" title="근처 기록 반경"><option value="200">반경 200m</option><option value="300" selected>반경 300m</option><option value="500">반경 500m</option><option value="1000">반경 1km</option></select>
        <div class="seg" id="apMlayer"><button data-l="base" class="on">일반</button><button data-l="sat">항공</button></div>
        <label class="chk"><input type="checkbox" id="apMcad" checked /> 지적도</label>
        <label class="chk"><input type="checkbox" id="apMarch" checked /> 보관 기록 포함</label>
        <div id="apMres" class="apres" style="position:absolute;left:12px;top:100%;z-index:500;width:min(520px,calc(100% - 24px));box-shadow:0 6px 20px rgba(9,30,66,.3)"></div>
      </div>
      <div class="apmapbox"><div id="apMapEl"></div><div id="apMapPanel"></div></div>
      <div class="aplegend"><span><i class="apin s-wait"></i>가격 대기</span><span><i class="apin s-done"></i>가격 도착</span><span><i class="apin s-sel"></i>채택 완료</span><span><i class="apin s-arc"></i>보관</span><span id="apMnote" class="muted"></span></div>
    </div>
    <div id="apListWrap" class="list-panel" style="display:none">
      <div class="toolbar">
        <div class="seg" id="apView"><button data-v="active">진행중 <span id="apNA"></span></button><button data-v="archive">📦 보관함 <span id="apNB"></span></button></div>
        <select id="apScope"><option value="all">본점·지점</option><option value="본점">본점</option><option value="지점">지점</option></select>
        <select id="apType"><option value="all">취급구분 전체</option>${AP_TYPES.map(v => `<option>${v}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" id="apMine" /> 내 의뢰만</label>
        <input id="apQ" class="search" type="search" placeholder="🔍 채무자·소재지 검색" />
      </div>
      <div class="aphead"><span>채무자</span><span>물건</span><span>평가기관 (✓ 가격 입력 완료)</span><span>금액</span><span>의뢰일</span></div>
      <div id="apList"></div></div>`;
    $('apTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b || b.dataset.t === apTab) return; apTab = b.dataset.t; try { localStorage.setItem('apTab', apTab); } catch (x) {} apSetMain(apMainView, true); if (apTab === 'rti') renderRti(); if (apTab === 'dep' && typeof renderDep === 'function') renderDep(); if (apTab === 'fire' && typeof renderFireTab === 'function') renderFireTab(); if (typeof applyDivUI === 'function') applyDivUI(); };
    $('apMain').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) apSetMain(b.dataset.m); };
    apMapWire();
    $('apView').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; apView = b.dataset.v; renderAppraisal(); };
    $('apScope').onchange = () => { apScope = $('apScope').value; renderAppraisal(); };
    $('apType').onchange = () => { apType = $('apType').value; renderAppraisal(); };
    $('apMine').onchange = () => { apMine = $('apMine').checked; renderAppraisal(); };
    $('apQ').oninput = () => { apQ = $('apQ').value.trim().toLowerCase(); renderAppraisal(); };
    $('apList').addEventListener('click', (e) => { const r = e.target.closest('[data-ap]'); if (r) apOpenDetail(+r.dataset.ap); });
  }
  apSetMain(apMainView, true);
  { const sm = $('apSum'); if (sm) sm.innerHTML = apTab === 'ap' ? apSummaryHtml() : ''; }
  if (apTab === 'rti' && typeof renderRti === 'function') renderRti();
  if (apTab === 'dep' && typeof renderDep === 'function') renderDep();
  if (apTab === 'fire' && typeof renderFireTab === 'function') renderFireTab();
  const nb = apCases.filter(c => c.archived_at).length;
  $('apNA').textContent = apCases.length - nb; $('apNB').textContent = nb;
  document.querySelectorAll('#apView button').forEach(b => b.classList.toggle('on', b.dataset.v === apView));
  const shown = apCases.filter(c => (apView === 'archive' ? !!c.archived_at : !c.archived_at) && (apScope === 'all' || c.scope === apScope) && (apType === 'all' || c.handling_type === apType)
    && (!apMine || c.requester_email === me)
    && (!apQ || [c.debtor_name, c.memo, ...apProps(c).map(p => p.address), ...apProps(c).map(p => p.owner)].some(v => (v || '').toLowerCase().includes(apQ))));
  if (apView === 'archive') shown.sort((a, b) => String(b.archived_at).localeCompare(String(a.archived_at)));
  // 본점 → 지점 구역으로 나눠서 (구역 머리에 건수)
  $('apList').innerHTML = (shown.length && typeof scopeSplit === 'function' ? scopeSplit(shown, shown, { sel: apScope, body: (arr) => arr.map(apRowHtml).join(''), empty: apView === 'archive' ? '보관된 의뢰가 없어요.' : '진행 중인 의뢰가 없어요.' }) : shown.map(apRowHtml).join('')) || `<div class="blk-empty">${apView === 'archive' ? '보관함이 비어 있어요. 가격이 모두 도착한 의뢰는 상세 창에서 📦 보관함으로 옮길 수 있어요.' : apCases.length ? '조건에 맞는 의뢰가 없어요.' : '등록된 감정평가 의뢰가 없어요.'}</div>`;
}
function apRowHtml(c){
  const props = apProps(c), reqs = apReqs(c);
  const chosen = reqs.find(r => r.firm_id === c.chosen_firm_id);
  let money = '<span class="muted">-</span>';
  if (chosen && apReqSum(chosen, props).mode !== 'none'){ money = `<div class="apmoney">${apWon(apReqSum(chosen, props).total)}<small>채택 · ${esc(apFirmName(chosen.firm_id))}</small></div>`; }
  else {
    const t = reqs.map(r => apReqSum(r, props)).filter(s => s.done).map(s => s.total);
    if (t.length) money = `<div class="apmoney">${t.length > 1 && Math.min(...t) !== Math.max(...t) ? `${apWon(Math.min(...t))} ~ ${apWon(Math.max(...t))}` : apWon(t[0])}<small>${t.length}곳 입력됨 · 미채택</small></div>`;
  }
  const first = props[0];
  return `<div class="aprow" data-ap="${c.id}">
    <div><div class="tt"><span class="chip sc-${esc(c.scope)}">${esc(c.scope)}</span> ${esc(c.debtor_name)}${apCmts(c).length ? ` <span class="cmtc">💬 ${apCmts(c).length}</span>` : ''}${c.loan_task_id ? ' <span class="cmtc">💰 대출연결</span>' : ''}</div><div class="ts">${c.handling_type ? `<b>${esc(c.handling_type === '기타' && c.handling_note ? `기타·${c.handling_note}` : c.handling_type)}</b> · ` : ''}의뢰 ${esc(nameOf(c.requester_email))}${c.loan_amount !== null && c.loan_amount !== undefined ? ` · 신청 ${esc(apWon(c.loan_amount))}` : ''}${c.archived_at ? ` · 📦 보관 ${esc(c.archived_at.slice(5, 10).replace('-', '/'))}` : ''}</div></div>
    <div><b>${props.length}건</b>${first ? ` · ${esc(first.address)}${props.length > 1 ? ` 외 ${props.length - 1}` : ''}` : ''}</div>
    <div>${reqs.map(r => `${(() => { const sm = apReqSum(r, props); return `<span class="afc ${sm.done ? 'ok' : ''}" ${sm.mode === 'items' && !sm.done ? `title="미입력: ${esc(sm.miss.join(', '))}번"` : ''}>${esc(apFirmName(r.firm_id))}${sm.done ? ' ✓' : sm.mode === 'items' ? ` ${sm.filled}/${sm.count}` : ''}</span>`; })()}`).join('') || '<span class="muted">의뢰기관 없음</span>'}</div>
    <div>${money}</div>
    <div class="muted">${esc(c.request_date.slice(5).replace('-', '/'))}</div></div>`;
}

// ---------- 상세 ----------
// 담당자 의견 날짜: 한국시간 기준으로 표시하고, 작성할 때 날짜를 고를 수 있다
const apKst = (iso) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString();   // 한국시간을 UTC 표기처럼 만든 값 (앞 10자리 = 날짜, 11~19자리 = 시각)
const apCmtTs = (iso) => apKst(iso).slice(0, 16).replace('T', ' ');
const apNowKst = () => new Date((typeof nowMs === 'function' ? nowMs() : Date.now()) + 9 * 3600e3).toISOString();
// 고른 날짜가 오늘이면 지금 시각(서버 기본값), 다른 날이면 그 날짜 + 지금 시각(같은 날 여러 건이 입력 순서대로 정렬되도록)
const apCmtAt = (date) => { const n = apNowKst(); return date && date !== n.slice(0, 10) ? new Date(`${date}T${n.slice(11, 19)}+09:00`).toISOString() : null; };
let apCmtEdit = null;   // 수정 중인 의견 id (본인 의견만)
const apCmts = (c) => [...(c.appraisal_comments || [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id - b.id);
// 의견 한 줄: 보기 / 수정 중 (수정은 본인 의견만, 삭제는 본인 또는 관리자)
function apCmtHtml(m, edBody, edDate){
  const av = avHtml(m.author_email, '', 'margin:0;width:32px;height:32px;font-size:13px;border-width:0;flex:none'), own = m.author_email === me;
  if (own && apCmtEdit === m.id){
    return `<div class="apcmt">${av}<div class="bd"><div class="hd"><b>${esc(nameOf(m.author_email))}</b> · 의견 수정 중</div>
      <textarea id="apCmtEditBody" rows="3" maxlength="1000" style="width:100%;margin-top:6px">${esc(edBody !== null ? edBody : m.body)}</textarea>
      <div class="apce"><label>의견 날짜 <input type="date" id="apCmtEditDate" value="${esc(edDate || apKst(m.created_at).slice(0, 10))}" /></label><span style="flex:1"></span><button class="btn small" data-act="cmtcancel">취소</button><button class="btn primary small" data-act="cmtsave" data-cid="${m.id}">저장</button></div></div></div>`;
  }
  return `<div class="apcmt">${av}<div class="bd"><div class="hd"><b>${esc(nameOf(m.author_email))}</b> · ${esc(apCmtTs(m.created_at))}${m.edited_at ? ' · 수정됨' : ''}${own ? `<button class="del edt" data-cedit="${m.id}" title="수정">✎</button>` : ''}${own || isAdmin() ? `<button class="del" data-cdel="${m.id}" title="삭제">✕</button>` : ''}</div><div class="tx">${esc(m.body)}</div></div></div>`;
}
async function apSaveCommentEdit(id){
  const c = apCases.find(x => x.id === apOpenId), m = c && apCmts(c).find(x => x.id === id); if (!m) return;
  const body = (($('apCmtEditBody') || {}).value || '').trim(); if (!body) return alert('의견 내용을 입력해주세요.');
  const date = ($('apCmtEditDate') || {}).value, kst = apKst(m.created_at), patch = { body, edited_at: new Date().toISOString() };
  if (date && date !== kst.slice(0, 10)) patch.created_at = new Date(`${date}T${kst.slice(11, 19)}+09:00`).toISOString();   // 날짜만 바꾸고 시각은 그대로
  if (body === m.body && !patch.created_at){ apCmtEdit = null; return renderApDetail(); }   // 바뀐 게 없음
  const btn = document.querySelector('[data-act=cmtsave]'); if (btn) btn.disabled = true;
  const { data, error } = await sb.from('appraisal_comments').update(patch).eq('id', id).select('id');
  if (btn) btn.disabled = false;
  if (error) return alert(error.message);
  if (!data || !data.length) return alert('의견을 수정하지 못했어요. 본인이 쓴 의견만 수정할 수 있어요.');
  apCmtEdit = null; await loadAppraisal();
}
async function apSendComment(){
  const c = apCases.find(x => x.id === apOpenId), t = $('apCmtInput'); if (!c || !t) return;
  const body = t.value.trim(); if (!body) return;
  $('apCmtSend').disabled = true;
  const row = { case_id: c.id, body }, at = apCmtAt(($('apCmtDate') || {}).value); if (at) row.created_at = at;
  const { data, error } = await sb.from('appraisal_comments').insert(row).select('id');
  if ($('apCmtSend')) $('apCmtSend').disabled = false;
  if (error) return alert(error.message);
  t.value = ''; { const d = $('apCmtDate'); if (d) d.value = ''; }   // 등록하면 날짜는 다시 오늘로 (다음 의견이 엉뚱한 날짜에 쌓이지 않게)
  if (data && data[0]) sb.functions.invoke('task-notify', { body: { event: 'appraisal_comment', case_id: c.id, comment_id: data[0].id } });   // 알림 받는 사람에게 (실패해도 등록은 유지)
  await loadAppraisal();
  const w = $('apCmtWrap'); if (w) w.scrollIntoView({ block: 'nearest' });
}
// 가격 입력표의 평가기관 순서를 좌우로 옮긴다 (이 건에만 적용, 바로 저장)
async function apMoveFirm(rid, dir){
  const c = apCases.find(x => x.id === apOpenId); if (!c) return;
  const reqs = apReqs(c), i = reqs.findIndex(r => r.id === rid), j = i + dir;
  if (i < 0 || j < 0 || j >= reqs.length) return;
  [reqs[i], reqs[j]] = [reqs[j], reqs[i]];
  const prev = new Map(reqs.map(r => [r.id, r.sort_order ?? null]));
  reqs.forEach((r, k) => { r.sort_order = k + 1; });
  renderApDetail();   // 화면 먼저 바꾸고 (입력 중인 금액은 그대로 유지됨)
  const ch = reqs.filter(r => prev.get(r.id) !== r.sort_order);
  const res = await Promise.all(ch.map(r => sb.from('appraisal_requests').update({ sort_order: r.sort_order }).eq('id', r.id)));
  const err = res.find(x => x.error);
  if (err){ reqs.forEach(r => { r.sort_order = prev.get(r.id); }); renderApDetail(); alert('순서를 저장하지 못했어요: ' + err.error.message); }
}
function apOpenDetail(id){ apOpenId = id; apCmtEdit = null; renderApDetail(); $('apDetailOv').style.display = 'block'; document.body.style.overflow = 'hidden'; }
function apCloseDetail(){ apOpenId = null; $('apDetailOv').style.display = 'none'; document.body.style.overflow = $('apFormOv').style.display === 'block' ? 'hidden' : ''; }
function renderApDetail(){
  const c = apCases.find(x => x.id === apOpenId);
  if (!c){ if (apOpenId) apCloseDetail(); return; }
  const props = apProps(c), reqs = apReqs(c), can = apCan();
  // 다시 그리기 전에, 아직 저장하지 않고 입력 중인 금액(다른 기관 칸)을 보존한다
  const edBody = $('apCmtEditBody') ? $('apCmtEditBody').value : null, edDate = $('apCmtEditDate') ? $('apCmtEditDate').value : null;   // 수정 중인 내용도 다시 그려도 유지
  const cdraft = ($('apCmtInput') || {}).value || '', cdate = ($('apCmtDate') || {}).value || '';   // 작성 중인 의견·날짜는 다시 그려도 유지
  const draft = [...$('apDetailPanel').querySelectorAll('[data-k]')].filter(i => i.value !== i.dataset.orig).map(i => [i.dataset.k, i.value]);
  const unit = (p) => p.kind === '토지' ? '토지' : p.kind === '건물' ? '연면적' : '전용';
  const propRows = props.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.kind)}</td><td>${esc(p.address)}${p.owner ? `<div class="muted">소유자 ${esc(p.owner)}</div>` : ''}${p.detail ? `<div class="muted">${esc(p.detail)}</div>` : ''}</td><td>${esc(p.jimok || '-')}</td><td style="text-align:right">${p.kind === '건물' ? `대지 ${p.land_area !== null && p.land_area !== undefined ? apM2Py(p.land_area) : '-'}<div>건물 ${p.area !== null ? apM2Py(p.area) : '-'}</div>` : `${p.area !== null ? apM2Py(p.area) : '-'}<div class="muted">${unit(p)}</div>`}</td></tr>`).join('');
  const head = reqs.map((r, ri) => {
    const sel = c.chosen_firm_id === r.firm_id;
    const mv = can && reqs.length > 1 ? `<span class="fmv"><button type="button" data-act="fmove" data-r="${r.id}" data-d="-1" ${ri === 0 ? 'disabled' : ''} title="왼쪽으로" aria-label="${esc(apFirmName(r.firm_id))} 왼쪽으로 이동">◀</button><button type="button" data-act="fmove" data-r="${r.id}" data-d="1" ${ri === reqs.length - 1 ? 'disabled' : ''} title="오른쪽으로" aria-label="${esc(apFirmName(r.firm_id))} 오른쪽으로 이동">▶</button></span>` : '';
    return `<th class="f ${sel ? 'chosen' : ''}"><div class="fh"><b>${esc(apFirmName(r.firm_id))}</b>${can ? `<label><input type="radio" name="apChosen" value="${r.firm_id}" ${sel ? 'checked' : ''} data-act="choose"/> 채택</label>` : sel ? '<label>✔ 채택</label>' : ''}${mv}</div>
      ${(() => { const f = apFirms.find(x => x.id === r.firm_id); return f && f.phone ? `<a class="ftel" href="tel:${esc(f.phone.replace(/[^0-9+]/g, ''))}" title="전화 걸기">📞 ${esc(f.phone)}</a>` : ''; })()}
      <input type="date" class="rcv" data-r="${r.id}" value="${esc(r.received_at || '')}" ${can ? '' : 'disabled'} title="가격 수령일"/>
      ${(() => { const sm = apReqSum(r, props); return sm.mode === 'items' && !sm.done ? `<div class="apwarn">⚠ 미입력 ${esc(sm.miss.join(', '))}번</div>` : ''; })()}
      ${can && props.length > 1 ? `<button class="btn small" data-act="bundle" data-r="${r.id}" style="margin-top:6px;width:100%" title="이 평가기관이 여러 물건의 가격을 한 번에 불러준 경우">🔗 물건 묶기${apUnits(props, r.bundles).some(u => u.group) ? ' (' + apUnits(props, r.bundles).filter(u => u.group).length + ')' : ''}</button>` : ''}</th>`;
  }).join('');
  const unitSub = (p) => `${esc(p.kind)}${p.kind === '건물' && p.land_area ? ` · 대지 ${apM2Py(p.land_area)}` : ''}${p.area !== null ? ` · ${p.kind === '건물' ? '건물 ' : ''}${apM2Py(p.area)}` : ''}`;
  const body = props.map((p, i) => `<tr><td>${i + 1}. ${esc(p.address)}<div class="muted">${unitSub(p)}</div></td>${reqs.map(r => {
    const u = apUnits(props, r.bundles).find(x => x.members.some(m => m.id === p.id)), cls = `c ${c.chosen_firm_id === r.firm_id ? 'chosen' : ''}`;
    if (u && u.group && u.key !== p.id) return `<td class="${cls}"><div class="muted" style="text-align:center;padding:10px 0">↳ ${esc(apNos(u))}번 일괄</div></td>`;
    const v = apReqSum(r, props).map.get(p.id), tag = u && u.group ? `<div class="muted" style="margin-bottom:3px;text-align:right">🔗 ${esc(apNos(u))}번 일괄 가격</div>` : '';
    return `<td class="${cls}">${tag}<input class="amt ${v === undefined && apReqSum(r, props).mode === 'items' ? 'miss' : ''}" inputmode="numeric" data-r="${r.id}" data-p="${p.id}" data-k="a:${r.id}:${p.id}" placeholder="${can ? '원 단위' : ''}" value="${v === undefined ? '' : v.toLocaleString('ko-KR')}" data-orig="${v === undefined ? '' : v.toLocaleString('ko-KR')}" ${can ? '' : 'disabled'}/><div class="hint">${v === undefined ? '' : apWon(v)}</div></td>`;
  }).join('')}</tr>`).join('');
  const tinp = reqs.map(r => {
    const sm = apReqSum(r, props), has = sm.mode === 'items', v = sm.mode === 'total' ? Number(r.total_amount).toLocaleString('ko-KR') : '';
    return `<td class="c ${c.chosen_firm_id === r.firm_id ? 'chosen' : ''}"><input class="tamt" inputmode="numeric" data-r="${r.id}" data-k="t:${r.id}" data-orig="${v}" value="${v}" placeholder="${has ? '물건별 입력의 합계가 적용됨' : '총액만 받은 경우'}" ${can && !has ? '' : 'disabled'}/><div class="hint">${v ? apWon(sm.total) : ''}</div></td>`;
  }).join('');
  const notes = reqs.map(r => `<td class="c ${c.chosen_firm_id === r.firm_id ? 'chosen' : ''}"><textarea class="note" rows="2" maxlength="500" data-r="${r.id}" data-k="n:${r.id}" data-orig="${esc(r.note || '')}" placeholder="${can ? '이 기관의 코멘트·특이사항' : ''}" ${can ? '' : 'disabled'}>${esc(r.note || '')}</textarea></td>`).join('');
  const tot = reqs.map(r => `<td class="${c.chosen_firm_id === r.firm_id ? 'chosen' : ''}" data-tot="${r.id}">${apWon(apReqSum(r, props).total)}</td>`).join('');
  const save = reqs.map(r => `<td>${can ? `<button class="btn primary small" data-act="save" data-r="${r.id}" style="width:100%">💾 ${esc(apFirmName(r.firm_id))} 저장</button>` : ''}</td>`).join('');
  $('apDetailPanel').innerHTML = `
    <div class="ph"><div><div style="margin-bottom:8px"><span class="chip sc-${esc(c.scope)}">${esc(c.scope)}</span> <span class="chip" style="background:#fdf2f8;color:#9d174d">감정평가</span></div><h2>${esc(c.debtor_name)}</h2></div><button class="x" data-act="close" aria-label="닫기">✕</button></div>
    ${c.archived_at ? `<div style="margin-top:12px;padding:9px 12px;border-radius:8px;background:#f1f2f4;font-size:13.5px">📦 보관함 · ${esc(c.archived_at.slice(0, 10))} ${esc(nameOf(c.archived_by))}님이 보관했어요</div>` : ''}
    <div class="apinfo">
      <div><div class="k">의뢰번호</div><div class="v">${esc(apCaseNo(c))}</div></div>
      <div><div class="k">취급구분</div><div class="v">${esc(apTypeText(c))}</div></div>
      ${c.loan_task_id && typeof byId === 'function' && byId(c.loan_task_id) ? `<div style="grid-column:1/-1"><div class="k">연결 대출 건</div><div class="v"><button class="btn small" data-act="goloan" style="max-width:100%;white-space:normal;text-align:left;height:auto;line-height:1.4">💰 ${esc(typeof loanLine === 'function' ? loanLine(byId(c.loan_task_id)) : byId(c.loan_task_id).title)} ›</button></div></div>` : ''}
      <div><div class="k">의뢰자</div><div class="v">${esc(nameOf(c.requester_email))}</div></div>
      <div><div class="k">의뢰일</div><div class="v">${esc(c.request_date)}</div></div>
      <div><div class="k">대출신청금액</div><div class="v">${c.loan_amount === null || c.loan_amount === undefined ? '-' : `${esc(apWon(c.loan_amount))}<div class="muted" style="font-weight:500">${Number(c.loan_amount).toLocaleString('ko-KR')}원</div>`}</div></div>
      <div><div class="k">알림 받는 사람</div><div class="v">${esc((c.notify_emails || []).map(nameOf).join(', ') || '없음')}</div></div>
    </div>
    ${c.memo ? `<div class="apsec"><div class="k">메모</div><div style="white-space:pre-wrap">${esc(c.memo)}</div></div>` : ''}
    <div class="apsec"><div class="k">물건 (${props.length}건)</div><div class="apm"><table class="apt"><thead><tr><th>#</th><th>구분</th><th>소재지</th><th>지목</th><th style="text-align:right">면적</th></tr></thead><tbody>${propRows || '<tr><td colspan="5" class="muted">등록된 물건이 없어요.</td></tr>'}</tbody></table></div></div>
    <div class="apsec"><div class="k">평가기관별 가격 ${can ? '· 기관별로 입력하고 저장하세요' : ''}</div>
      ${reqs.length && props.length ? `<div class="apm"><table class="apt"><thead><tr><th>물건</th>${head}</tr></thead><tbody>${body}<tr><td><b>전체금액만 입력</b><div class="muted">물건별 금액 없이 총액만 받은 경우</div></td>${tinp}</tr><tr class="tot"><td>합계</td>${tot}</tr><tr><td><b>특이사항</b><div class="muted">기관별 코멘트</div></td>${notes}</tr>${typeof aprCell === 'function' ? `<tr><td><b>회신 이미지</b><div class="muted">가격을 이미지·PDF로 받은 경우</div></td>${reqs.map(r => `<td class="c ${c.chosen_firm_id === r.firm_id ? 'chosen' : ''}">${aprCell(r, can)}</td>`).join('')}</tr>` : ''}<tr><td></td>${save}</tr></tbody></table></div>` : '<div class="blk-empty">의뢰한 평가기관이나 물건이 없어요. 수정에서 추가해주세요.</div>'}
      ${can && c.chosen_firm_id ? '<div style="margin-top:8px"><button class="btn small" data-act="unchoose">채택 해제 (가격만 조회)</button></div>' : ''}
    </div>
    <div class="apsec" id="apCmtWrap"><div class="k">💬 담당자 의견 · 대출가능액 <span class="muted" style="font-weight:500">(${apCmts(c).length}건)</span></div>
      <div class="apcmts">${apCmts(c).map(m => apCmtHtml(m, edBody, edDate)).join('') || '<div class="muted" style="padding:4px 2px 8px">아직 의견이 없어요. 감정평가 내역으로 책정한 대출가능액을 남겨주세요.</div>'}</div>
      ${can ? `<textarea id="apCmtInput" rows="3" maxlength="1000" placeholder="예: 감정평가 결과를 검토해 대출가능액을 2억 5천만원으로 책정 (담보인정비율 70%)">${esc(cdraft)}</textarea><div class="apce"><label>의견 날짜 <input type="date" id="apCmtDate" value="${esc(cdate || apNowKst().slice(0, 10))}" /></label><span style="flex:1"></span><button class="btn primary small" data-act="cmtsend" id="apCmtSend">등록</button></div>` : '<div class="muted" style="font-size:13px">감정평가 권한이 있는 담당자만 의견을 남길 수 있어요.</div>'}</div>
    <div class="foot" style="margin-top:22px"><button class="btn" data-act="map">🗺 지도에서 보기</button><button class="btn" data-act="print">🖨 보고서 인쇄</button><button class="btn" data-act="fax">📠 감정평가 의뢰서 (팩스)</button>${can ? `<button class="btn" data-act="edit">✏ 수정</button><button class="btn" data-act="${c.archived_at ? 'unarchive' : 'archive'}">${c.archived_at ? '↩ 보관함에서 꺼내기' : '📦 보관함으로 이동'}</button>${(c.created_by === me || isAdmin()) ? '<button class="btn danger" data-act="del">삭제</button>' : ''}` : '<span class="muted">👀 감정평가 권한이 없어 보기만 할 수 있어요.</span>'}</div>`;
  draft.sort((a, b) => (a[0][0] === 't') - (b[0][0] === 't')).forEach(([k, val]) => {
    const inp = $('apDetailPanel').querySelector(`[data-k="${k}"]`);
    if (inp && !inp.disabled && inp.value !== val){ inp.value = val; inp.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  if (typeof aprHydrate === 'function') aprHydrate();
}
$('apDetailPanel').addEventListener('input', (e) => {
  const inp = e.target.closest('input.amt, input.tamt'); if (!inp) return;
  inp.value = apComma(inp.value);
  inp.nextElementSibling.textContent = inp.value ? apWon(apNum(inp.value)) : '';
  const rid = inp.dataset.r, P = $('apDetailPanel');
  const items = [...P.querySelectorAll(`input.amt[data-r="${rid}"]`)], tin = P.querySelector(`input.tamt[data-r="${rid}"]`);
  const any = items.some(i => apNum(i.value) !== null);
  // 물건별 금액이 하나라도 있으면 합산이 우선(전체금액 칸은 잠김), 없으면 전체금액만 입력 가능
  tin.disabled = any || !apCan();
  if (any){ tin.value = ''; tin.nextElementSibling.textContent = ''; tin.placeholder = '물건별 입력의 합계가 적용됨'; } else tin.placeholder = '총액만 받은 경우';
  const sum = any ? items.reduce((s, i) => s + (apNum(i.value) || 0), 0) : (apNum(tin.value) || 0);
  P.querySelector(`[data-tot="${rid}"]`).textContent = apWon(sum);
});
$('apDetailPanel').addEventListener('change', async (e) => {
  if (e.target.matches('input.rfin') && typeof aprUpload === 'function') return aprUpload(e.target);
  const c = apCases.find(x => x.id === apOpenId); if (!c) return;
  if (e.target.matches('input[data-act=choose]')){
    const fid = +e.target.value;
    const { error } = await sb.from('appraisal_cases').update({ chosen_firm_id: fid }).eq('id', c.id);
    if (error) return alert(error.message);
    sb.functions.invoke('task-notify', { body: { event: 'appraisal_chosen', case_id: c.id, firm_id: fid } });
    await loadAppraisal();
  }
});
$('apDetailPanel').addEventListener('click', async (e) => {
  const rf = e.target.closest('[data-rf]'); if (rf && typeof aprClick === 'function') return aprClick(rf);
  const cd = e.target.closest('[data-cdel]');
  if (cd){
    if (!confirm('이 의견을 삭제할까요?')) return;
    const { error } = await sb.from('appraisal_comments').delete().eq('id', +cd.dataset.cdel);
    if (error) return alert(error.message);
    return loadAppraisal();
  }
  const ce = e.target.closest('[data-cedit]'); if (ce){ apCmtEdit = +ce.dataset.cedit; return renderApDetail(); }
  if (e.target.closest('[data-act=cmtcancel]')){ apCmtEdit = null; return renderApDetail(); }
  const cs = e.target.closest('[data-act=cmtsave]'); if (cs) return apSaveCommentEdit(+cs.dataset.cid);
  if (e.target.closest('[data-act=cmtsend]')) return apSendComment();
  const fm = e.target.closest('[data-act=fmove]'); if (fm) return apMoveFirm(+fm.dataset.r, +fm.dataset.d);
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT') return;
  const c = apCases.find(x => x.id === apOpenId); if (!c) return;
  const act = b.dataset.act;
  if (act === 'close') return apCloseDetail();
  if (act === 'edit') return apOpenForm(c.id);
  if (act === 'goloan') return typeof goLoanTask === 'function' && goLoanTask(c.loan_task_id);
  if (act === 'map') return apShowOnMap(c);
  if (act === 'print') return apPrint(c);
  if (act === 'fax') return apOpenFax(c);
  if (act === 'archive' || act === 'unarchive'){
    if (act === 'archive'){
      const wait = apReqs(c).filter(r => !apReqSum(r, apProps(c)).done).length;
      if (!confirm(wait ? `아직 가격이 입력되지 않은 평가기관이 ${wait}곳 있어요.\n그래도 보관함으로 옮길까요?` : `"${c.debtor_name}" 의뢰를 보관함으로 옮길까요?\n진행중 목록에서는 빠지고, 보관함에서 언제든 찾아볼 수 있어요.`)) return;
    }
    const { error } = await sb.from('appraisal_cases').update(act === 'archive' ? { archived_at: new Date().toISOString(), archived_by: me } : { archived_at: null, archived_by: null }).eq('id', c.id);
    if (error) return alert(error.message);
    apCloseDetail(); toast(act === 'archive' ? '📦 보관함으로 옮겼어요' : '↩ 진행중으로 꺼냈어요');
    return loadAppraisal();
  }
  if (act === 'unchoose'){
    const { error } = await sb.from('appraisal_cases').update({ chosen_firm_id: null }).eq('id', c.id);
    if (error) return alert(error.message);
    return loadAppraisal();
  }
  if (act === 'del'){
    if (!confirm(`"${c.debtor_name}" 의뢰를 삭제할까요?\n물건과 입력한 가격이 모두 삭제됩니다.`)) return;
    const { error } = await sb.from('appraisal_cases').delete().eq('id', c.id);
    if (error) return alert(error.message);
    apCloseDetail(); return loadAppraisal();
  }
  if (act === 'bundle') return apBundleOpen(c.id, +b.dataset.r);
  if (act === 'save'){
    b.disabled = true;
    try { await apSavePrices(c, +b.dataset.r); } finally { b.disabled = false; }
  }
});
async function apSavePrices(c, rid){
  const props = apProps(c), req = c.appraisal_requests.find(r => r.id === rid); if (!req) return;
  const up = [], del = [];
  $('apDetailPanel').querySelectorAll(`input.amt[data-r="${rid}"]`).forEach(i => {
    const v = apNum(i.value);
    if (v === null) del.push(+i.dataset.p); else up.push({ request_id: rid, property_id: +i.dataset.p, amount: v });
  });
  const before = apReqSum(req, props).map;
  const tval = apNum($('apDetailPanel').querySelector(`input.tamt[data-r="${rid}"]`).value);
  const totalAmount = up.length ? null : tval;                       // 물건별 입력이 있으면 합산 사용, 총액은 비움
  const note = $('apDetailPanel').querySelector(`textarea.note[data-r="${rid}"]`).value.trim() || null;
  const changed = up.some(u => before.get(u.property_id) !== u.amount) || del.some(id => before.has(id)) || (totalAmount ?? null) !== (req.total_amount ?? null) || note !== (req.note ?? null);
  if (up.length){ const { error } = await sb.from('appraisal_prices').upsert(up, { onConflict: 'request_id,property_id' }); if (error) return alert(error.message); }
  if (del.length){ const { error } = await sb.from('appraisal_prices').delete().eq('request_id', rid).in('property_id', del); if (error) return alert(error.message); }
  const inDate = $('apDetailPanel').querySelector(`input.rcv[data-r="${rid}"]`).value || null;
  const recv = inDate || ((up.length === apUnits(props, req.bundles).length && up.length) || totalAmount !== null ? kstToday() : null);
  const { error: e2 } = await sb.from('appraisal_requests').update({ received_at: recv, total_amount: totalAmount, note }).eq('id', rid);
  if (e2) return alert(e2.message);
  if (changed && (up.length || totalAmount !== null || note)) sb.functions.invoke('task-notify', { body: { event: 'appraisal_priced', case_id: c.id, firm_id: req.firm_id } });
  toast(`💾 ${apFirmName(req.firm_id)} 가격을 저장했어요`);
  await loadAppraisal();
}

// ---------- 주소 검색 (브이월드) ----------
function apJsonp(url, timeout = 12000){
  return new Promise((resolve, reject) => {
    const cb = 'apCb' + Date.now() + Math.floor(Math.random() * 1e4);
    const s = document.createElement('script');
    const done = (fn, v) => { clearTimeout(t); delete window[cb]; s.remove(); fn(v); };
    const t = setTimeout(() => done(reject, new Error('시간 초과')), timeout);
    window[cb] = (data) => done(resolve, data);
    s.onerror = () => done(reject, new Error('요청 실패'));
    s.src = `${url}${url.includes('?') ? '&' : '?'}callback=${cb}`;
    document.body.appendChild(s);
  });
}
const apCoord = (v) => { const n = parseFloat(v); return isFinite(n) ? n : null; };
// 반환: { items: [{addr, road, pnu, lat, lng}], raw }
async function apSearchAddr(q){
  let raw = null;
  try {   // 1순위: 검색 API 2.0 (지번 주소 + 필지 고유번호)
    raw = await apJsonp(`https://api.vworld.kr/req/search?service=search&request=search&version=2.0&crs=EPSG:4326&size=10&page=1&type=address&category=parcel&format=json&errorformat=json&key=${VWORLD_KEY}&domain=${encodeURIComponent(location.hostname)}&query=${encodeURIComponent(q)}`);
    const arr = raw && raw.response && raw.response.result && raw.response.result.items;
    if (arr && arr.length) return { raw, items: arr.map(it => ({ addr: (it.address && (it.address.parcel || it.address.road)) || '', road: (it.address && it.address.road) || '', pnu: it.id || '', lat: apCoord(it.point && it.point.y), lng: apCoord(it.point && it.point.x) })).filter(x => x.addr) };
  } catch (e) { raw = { error: String(e.message || e) }; }
  try {   // 2순위: NFCF_CRM 에서 쓰던 지번 검색
    const d = await apJsonp(`https://map.vworld.kr/search.do?category=jibun&q=${encodeURIComponent(q)}&pageunit=10&output=json&pageindex=1&apiKey=${VWORLD_KEY}`);
    const cands = [d && d.response && d.response.result && d.response.result.items, d && d.response && d.response.result && d.response.result.item, d && d.response && d.response.items, d && d.response && d.response.LIST && d.response.LIST.item, d && d.LIST && d.LIST.item, d && d.LIST, d && d.result && d.result.items, d && d.items];
    const arr = (cands.find(Boolean) ? [].concat(cands.find(Boolean)) : []);
    const items = arr.map(it => ({ addr: it.JUSO || it.juso || it.address || it.nameFull || it.jibunAddr || '', road: '', pnu: it.PNU || it.pnu || it.id || '' })).filter(x => x.addr);
    return { raw: { primary: raw, fallback: d }, items };
  } catch (e) { return { raw: { primary: raw, fallback: { error: String(e.message || e) } }, items: [] }; }
}
// 지목·면적 자동조회 (확인되는 것만 반환)
function apDeepFind(o, test){ if (!o || typeof o !== 'object') return null; if (test(o)) return o; for (const k of Object.keys(o)){ const r = apDeepFind(o[k], test); if (r) return r; } return null; }
async function apLookupLand(pnu){
  const out = { jimok: '', area: null, note: '' };
  if (!pnu) return Object.assign(out, { note: '필지번호가 없어 자동조회를 건너뜁니다' });
  try {   // 토지특성 (지목·면적)
    const res = await fetch(`https://api.vworld.kr/ned/data/getLandCharacteristics?key=${VWORLD_KEY}&domain=${encodeURIComponent(location.hostname)}&pnu=${encodeURIComponent(pnu)}&format=json&numOfRows=5&pageNo=1`);
    const j = await res.json();
    const f = apDeepFind(j, (x) => x.lndcgrCodeNm !== undefined || x.lndpclAr !== undefined);
    if (f){
      if (f.lndcgrCodeNm) out.jimok = String(f.lndcgrCodeNm);
      if (f.lndpclAr && !isNaN(Number(f.lndpclAr))) out.area = Number(f.lndpclAr);
    }
  } catch (e) { out.note = '토지특성 조회 실패'; }
  if (!out.jimok){   // 지목만이라도: 연속지적도 지번 끝글자
    try {
      const d = await apJsonp(`https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LP_PA_CBND_BUBUN&key=${VWORLD_KEY}&domain=${encodeURIComponent(location.hostname)}&format=json&size=1&geometry=false&attrFilter=${encodeURIComponent('pnu:=:' + pnu)}`);
      const f = apDeepFind(d, (x) => typeof x.jibun === 'string');
      if (f){ const ch = f.jibun.trim().slice(-1); if (AP_JIMOK_ABBR[ch]) out.jimok = AP_JIMOK_ABBR[ch]; }
    } catch (e) {}
  }
  return out;
}

// ---------- 등록 / 수정 폼 ----------
function apOpenForm(id, prefill, loanPre){
  if (!apCan()) return alert('감정평가에 등록할 권한이 없어요. 관리자에게 문의해주세요.');
  apFormId = id || null;
  const c = id ? apCases.find(x => x.id === id) : null;
  const props = c ? apProps(c) : [], have = new Set(c ? c.appraisal_requests.map(r => r.firm_id) : []);
  const notify = new Set(c ? c.notify_emails : [me]);
  $('apFormPanel').innerHTML = `
    <div class="ph"><h2>${c ? '감정평가 의뢰 수정' : '새 감정평가 의뢰'}</h2><button class="x" data-act="close" aria-label="닫기">✕</button></div>
    <label>본점 / 지점 <span style="color:var(--danger)">*</span></label>
    <div class="checks" id="apfScope">${['본점', '지점'].map(v => `<label><input type="radio" name="apfScopeR" value="${v}" ${c && c.scope === v ? 'checked' : ''}/> ${v}</label>`).join('')}</div>
    <label>취급구분 <span style="color:var(--danger)">*</span></label>
    <div class="checks" id="apfType">${AP_TYPES.map(v => `<label><input type="radio" name="apfTypeR" value="${v}" ${c && c.handling_type === v ? 'checked' : ''}/> ${v}</label>`).join('')}</div>
    <input id="apfTypeNote" maxlength="100" placeholder="기타 사유를 입력하세요 (필수)" style="margin-top:8px;display:none" />
    <div id="apfLoanLink" style="display:none"><label>연결할 대출 건 (대출취급) <span class="muted" style="font-weight:500">· 신규대출 단계 3 '감정평가'와 이어져요</span></label><select id="apfLoanTask"></select></div>
    <div class="row">
      <div><label>채무자 (예정자) <span style="color:var(--danger)">*</span></label><input id="apfDebtor" maxlength="60" placeholder="이름" /></div>
      <div><label>의뢰자 (자동)</label><input id="apfReq" disabled /></div>
    </div>
    <div class="row">
      <div><label>의뢰일</label><input id="apfDate" type="date" /></div>
      <div><label>대출신청금액 (원)</label><input id="apfLoan" inputmode="numeric" placeholder="원 단위" /><div class="apst" id="apfLoanHint"></div></div>
    </div>
    <div class="apsec"><div class="k">물건 <span style="color:var(--danger)">*</span> <span class="muted" style="font-weight:500">· 소재지는 검색 결과에서 선택한 주소만 입력됩니다</span></div>
      <div id="apfProps"></div>
      <button class="btn small" id="apfAddProp" type="button">＋ 물건 추가</button></div>
    <div class="apsec"><div class="k">평가기관 (의뢰할 곳 체크)</div><div class="checks" id="apFirmList">${apFirms.filter(f => f.active || have.has(f.id)).map(f => `<label><input type="checkbox" value="${f.id}" ${have.has(f.id) ? 'checked' : ''}/> ${esc(f.name)}</label>`).join('')}</div></div>
    <div class="apsec"><div class="k">알림 받을 사람 (체크한 사람에게만 텔레그램)</div><div class="checks" id="apNotifyList">${members.filter(m => m.is_admin || m.perm_appraisal || notify.has(m.email)).map(m => `<label><input type="checkbox" value="${esc(m.email)}" ${notify.has(m.email) ? 'checked' : ''}/> ${esc(m.name)}</label>`).join('')}</div></div>
    <label>메모 (선택)</label><textarea id="apfMemo" rows="2"></textarea>
    <div class="acts" style="margin-top:20px"><button class="btn primary" id="apfSave" style="min-height:44px;padding:8px 28px">저장</button><button class="btn" data-act="close" style="min-height:44px">취소</button></div>`;
  $('apfTypeNote').value = c ? (c.handling_note || '') : ''; apTypeSync();
  $('apfDebtor').value = c ? c.debtor_name : '';
  $('apfReq').value = nameOf(c ? c.requester_email : me); $('apfDate').value = c ? c.request_date : kstToday(); $('apfLoan').value = c && c.loan_amount !== null && c.loan_amount !== undefined ? Number(c.loan_amount).toLocaleString('ko-KR') : ''; apLoanHint(); $('apfMemo').value = c ? (c.memo || '') : '';
  if (typeof tasks !== 'undefined'){   // 연결 가능한 대출 건: 진행 중인 건 + 이미 연결된 건
    const cur = c ? c.loan_task_id : null;
    const opts = tasks.filter(t => t.task_type === 'loan' && ((!t.dropped_at && !isDone(t)) || t.id === cur || (loanPre && t.id === loanPre.id)));
    $('apfLoanTask').innerHTML = '<option value="">(연결 안 함)</option>' + opts.map(t => `<option value="${t.id}">${esc(typeof loanLine === 'function' ? loanLine(t) : t.title)}${t.scope ? ' · ' + esc(t.scope) : ''}</option>`).join('');
    $('apfLoanTask').value = cur ? String(cur) : '';
  }
  if (loanPre && !c){   // 대출 건에서 '감정 의뢰'로 들어온 경우: 고객명·본점/지점·신규대출을 미리 채움
    $('apfDebtor').value = loanPre.title || '';
    const sr = document.querySelector(`input[name=apfScopeR][value="${loanPre.scope}"]`); if (sr) sr.checked = true;
    const tr = document.querySelector('input[name=apfTypeR][value="신규대출"]'); if (tr) tr.checked = true;
    $('apfLoanTask').value = String(loanPre.id); apTypeSync();
  }
  (props.length ? props : [null]).forEach(p => apAddPropBlock(p));
  if (prefill && !c){ const b0 = document.querySelector('#apfProps .apblock'); b0.querySelector('.pq').value = prefill.addr; apApplyAddress(b0, prefill); }
  $('apFormOv').style.display = 'block'; document.body.style.overflow = 'hidden';
  setTimeout(() => { try { $('apfDebtor').focus(); } catch (e) {} }, 50);
}
function apLoanHint(){ const n = apNum($('apfLoan').value); $('apfLoanHint').textContent = n === null ? '' : apWon(n); }
function apTypeSync(){
  const t = document.querySelector('input[name=apfTypeR]:checked');
  $('apfTypeNote').style.display = t && t.value === '기타' ? 'block' : 'none';
  const ll = $('apfLoanLink'); if (ll) ll.style.display = t && t.value === '신규대출' ? 'block' : 'none';   // 연결은 신규대출만
}
function apCloseForm(){ $('apFormOv').style.display = 'none'; apFormId = null; document.body.style.overflow = $('apDetailOv').style.display === 'block' ? 'hidden' : ''; }
function apRenumber(){
  const bl = [...document.querySelectorAll('#apfProps .apblock')];
  bl.forEach((b, i) => { b.querySelector('.bn').textContent = `물건 ${i + 1}`; b.querySelector('[data-pa=up]').disabled = i === 0; b.querySelector('[data-pa=down]').disabled = i === bl.length - 1; });
}
function apPySync(blk){
  [['.pl', '.pyl'], ['.pr', '.pyr']].forEach(([i, h]) => { const t = apPy(blk.querySelector(i).value); blk.querySelector(h).textContent = t ? `≈ ${t}` : ''; });
}
function apKindSync(blk){
  const k = AP_KINDS[blk.querySelector('.pk').value];
  blk.querySelector('.lwc').style.display = k.land ? '' : 'none';
  blk.querySelector('.la').textContent = k.area; blk.querySelector('.ld').textContent = k.detail;
  blk.querySelector('.pj').placeholder = blk.querySelector('.pk').value === '토지' ? '필수' : '선택';
  apPySync(blk);
}
function apAddPropBlock(p){
  const blk = document.createElement('div'); blk.className = 'apblock';
  if (p) blk.dataset.id = p.id;
  blk.innerHTML = `<div class="bh"><span class="bn"></span><span style="display:flex;gap:6px"><button class="btn small" type="button" data-pa="up" title="위로">▲</button><button class="btn small" type="button" data-pa="down" title="아래로">▼</button><button class="btn danger small" type="button" data-pa="del">삭제</button></span></div>
    <div class="grid"><div><label>구분</label><select class="pk"><option>토지</option><option>건물</option><option>집합건물</option></select></div>
      <div><label>소재지 (지번) <span style="color:var(--danger)">*</span></label>
        <div style="display:flex;gap:6px"><input class="pq" placeholder="예: 제주시 연동 312, 또는 동 이름 + 번지" style="flex:1" /><button class="btn small" type="button" data-pa="search">검색</button></div>
        <div class="apres"></div></div></div>
    <input class="pa apaddr" maxlength="200" placeholder="↑ 검색해서 주소를 선택하면 여기에 채워져요 (직접 고칠 수 있어요)" style="margin-top:8px" />
    <div class="apst"></div>
    <div class="grid3"><div><label>소유자</label><input class="po" maxlength="60" placeholder="예: 홍길동" /></div><div><label>지목</label><input class="pj" list="apJimokDl" /></div><div class="lwc"><label>대지면적 (㎡)</label><input class="pl" inputmode="decimal" /><div class="pyh pyl"></div></div><div><label class="la">면적</label><input class="pr" inputmode="decimal" /><div class="pyh pyr"></div></div><div><label class="ld">비고</label><input class="pd" maxlength="80" /></div></div>`;
  $('apfProps').appendChild(blk);
  blk.addEventListener('input', (e) => { if (e.target.matches('.pl, .pr')) apPySync(blk); });
  if (!$('apJimokDl')){ const dl = document.createElement('datalist'); dl.id = 'apJimokDl'; dl.innerHTML = AP_JIMOK.map(j => `<option value="${j}">`).join(''); document.body.appendChild(dl); }
  if (p){
    blk.querySelector('.pk').value = p.kind; blk.querySelector('.pa').value = p.address; blk.dataset.verified = '1'; blk.dataset.pnu = p.pnu || ''; blk.dataset.lat = p.lat ?? ''; blk.dataset.lng = p.lng ?? '';
    blk.querySelector('.pj').value = p.jimok || ''; blk.querySelector('.pl').value = p.land_area === null || p.land_area === undefined ? '' : p.land_area; blk.querySelector('.pr').value = p.area === null ? '' : p.area; blk.querySelector('.pd').value = p.detail || ''; blk.querySelector('.po').value = p.owner || '';
  }
  apKindSync(blk); apRenumber();
}
$('apFormPanel').addEventListener('input', (e) => { if (e.target.id === 'apfLoan'){ e.target.value = apComma(e.target.value); apLoanHint(); } });
$('apFormPanel').addEventListener('change', (e) => { if (e.target.matches('input[name=apfTypeR]')){ apTypeSync(); if (e.target.value === '기타') $('apfTypeNote').focus(); } if (e.target.matches('.pk')) apKindSync(e.target.closest('.apblock')); });
$('apFormPanel').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.pq')){ e.preventDefault(); apDoSearch(e.target.closest('.apblock')); } });
$('apFormPanel').addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act],[data-pa],.it,#apfAddProp,#apfSave'); if (!el) return;
  if (el.dataset.act === 'close') return apCloseForm();
  if (el.id === 'apfAddProp') return apAddPropBlock(null);
  if (el.id === 'apfSave') return apSaveForm();
  const blk = el.closest('.apblock');
  if (el.dataset.pa === 'del'){
    if (document.querySelectorAll('#apfProps .apblock').length <= 1) return alert('물건은 최소 1개가 필요해요.');
    blk.remove(); return apRenumber();
  }
  if (el.dataset.pa === 'up' || el.dataset.pa === 'down'){
    const up = el.dataset.pa === 'up', sib = up ? blk.previousElementSibling : blk.nextElementSibling;
    if (!sib) return;
    if (up) sib.before(blk); else sib.after(blk);
    apRenumber(); return blk.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  if (el.dataset.pa === 'search') return apDoSearch(blk);
  if (el.classList.contains('it')){
    blk.querySelector('.apres').style.display = 'none'; blk.querySelector('.apres').innerHTML = '';
    return apApplyAddress(blk, { addr: el.dataset.addr, pnu: el.dataset.pnu || '', lat: apCoord(el.dataset.lat), lng: apCoord(el.dataset.lng) });
  }
});
const apNorm = (t) => String(t || '').replace(/\s+/g, '');
// 같은 필지(PNU 또는 주소 일치)의 기존 기록
function apSameRecords(pnu, addr, excludeCid){
  const out = [];
  apCases.forEach(c => { if (c.id === excludeCid) return; const hit = apProps(c).find(p => (pnu && p.pnu && p.pnu === pnu) || (addr && apNorm(p.address) === apNorm(addr))); if (hit) out.push({ c, p: hit }); });
  return out.sort((a, b) => String(b.c.request_date).localeCompare(String(a.c.request_date)));
}
function apCaseMoney(c){
  const props = apProps(c), reqs = apReqs(c), ch = reqs.find(r => r.firm_id === c.chosen_firm_id);
  if (ch && apReqSum(ch, props).mode !== 'none') return `채택 ${apFirmName(ch.firm_id)} ${apWon(apReqSum(ch, props).total)}`;
  const t = reqs.map(r => apReqSum(r, props)).filter(x => x.done).map(x => x.total);
  if (!t.length) return '가격 미접수';
  const mn = Math.min(...t), mx = Math.max(...t);
  return mn === mx ? apWon(mn) : `${apWon(mn)} ~ ${apWon(mx)}`;
}
async function apApplyAddress(blk, a){
  const st = blk.querySelector('.apst');
  blk.querySelector('.pa').value = a.addr; blk.dataset.verified = '1'; blk.dataset.pnu = a.pnu || '';
  blk.dataset.lat = a.lat ?? ''; blk.dataset.lng = a.lng ?? '';
  st.className = 'apst ok'; st.textContent = '✔ 확인된 주소입니다. 지목·면적을 조회하는 중…';
  const dup = apSameRecords(a.pnu, a.addr, apFormId);
  const dupHtml = dup.length ? `<div class="apdup">⚠ 이 필지에 기존 감정평가 기록이 ${dup.length}건 있어요 — ${dup.slice(0, 3).map(d => `${esc(d.c.request_date)} ${esc(d.c.scope)} ${esc(apTypeText(d.c))} · ${esc(apCaseMoney(d.c))}`).join(' / ')}${dup.length > 3 ? ' …' : ''}</div>` : '';
  const land = await apLookupLand(a.pnu);
  const kind = blk.querySelector('.pk').value, filled = [];
  const setIf = (sel, v, label) => { if (v !== '' && v !== null && !blk.querySelector(sel).value){ blk.querySelector(sel).value = v; filled.push(label); } };
  setIf('.pj', land.jimok, '지목');
  if (kind === '토지') setIf('.pr', land.area ?? '', '면적'); else if (kind === '건물') setIf('.pl', land.area ?? '', '대지면적');
  apPySync(blk);
  st.className = 'apst ok';
  st.innerHTML = (filled.length ? `✔ 확인된 주소 · ${filled.join('·')} 자동 입력됨 (다르면 직접 고쳐주세요)` : `✔ 확인된 주소 · 지목·면적은 자동조회가 되지 않아 직접 입력해주세요${land.note ? ` (${esc(land.note)})` : ''}`) + dupHtml;
}
async function apDoSearch(blk){
  const q = blk.querySelector('.pq').value.trim(), res = blk.querySelector('.apres');
  if (q.length < 2) return alert('검색어를 두 글자 이상 입력해주세요.');
  res.style.display = 'block'; res.innerHTML = '<div class="it" style="cursor:default">검색 중…</div>';
  const { items, raw } = await apSearchAddr(q);
  if (!items.length){
    res.innerHTML = `<div class="it" style="cursor:default;color:var(--danger)">검색 결과가 없어요. 주소를 다시 확인해주세요.<small>동·리 이름과 번지를 함께 입력해보세요 (예: 연동 312)</small></div>
      <details style="padding:6px 12px"><summary class="muted" style="cursor:pointer;font-size:12px">🔧 응답 원본 보기</summary><pre style="white-space:pre-wrap;font-size:11px;max-height:160px;overflow:auto">${esc(JSON.stringify(raw, null, 1)).slice(0, 2500)}</pre></details>`;
    return;
  }
  res.innerHTML = items.map(it => `<div class="it" data-addr="${esc(it.addr)}" data-pnu="${esc(it.pnu)}" data-lat="${it.lat ?? ''}" data-lng="${it.lng ?? ''}">${esc(it.addr)}${it.road ? `<small>${esc(it.road)}</small>` : ''}</div>`).join('');
}
async function apSaveForm(){
  const scope = (document.querySelector('input[name=apfScopeR]:checked') || {}).value, debtor = $('apfDebtor').value.trim();
  const htype = (document.querySelector('input[name=apfTypeR]:checked') || {}).value, hnote = $('apfTypeNote').value.trim();
  if (!scope) return alert('본점 / 지점 중 하나를 선택해주세요.');
  if (!htype) return alert('취급구분(신규대출 / 추가대출 / 기한연장 / 채권관리 / 기타)을 선택해주세요.');
  if (htype === '기타' && !hnote) return alert('기타를 선택했어요. 사유를 입력해주세요.');
  if (!debtor) return alert('채무자(예정자) 이름을 입력해주세요.');
  const blocks = [...document.querySelectorAll('#apfProps .apblock')];
  const props = [];
  for (const [i, b] of blocks.entries()){
    const kind = b.querySelector('.pk').value, addr = b.querySelector('.pa').value.trim(), jimok = b.querySelector('.pj').value.trim(), areaS = b.querySelector('.pr').value.trim();
    if (!addr || b.dataset.verified !== '1') return alert(`물건 ${i + 1}: 소재지를 검색해서 확인된 주소를 선택해주세요.`);
    if (kind === '토지' && !jimok) return alert(`물건 ${i + 1}: 지목을 입력해주세요.`);
    const area = areaS === '' ? null : Number(areaS.replace(/,/g, ''));
    if (area !== null && (isNaN(area) || area <= 0)) return alert(`물건 ${i + 1}: ${kind === '건물' ? '건물면적' : '면적'}(㎡)은 0보다 큰 숫자로 입력하거나, 모르면 비워두세요.`);   // 면적은 필수가 아님 (값이 없는 경우가 있음)
    let landArea = null;
    if (kind === '건물'){
      const laS = b.querySelector('.pl').value.trim();
      landArea = laS === '' ? null : Number(laS.replace(/,/g, ''));
      if (landArea !== null && (isNaN(landArea) || landArea <= 0)) return alert(`물건 ${i + 1}: 대지면적(㎡)은 0보다 큰 숫자로 입력하거나, 모르면 비워두세요.`);
    }
    props.push({ id: b.dataset.id ? +b.dataset.id : null, seq: i + 1, kind, address: addr, pnu: b.dataset.pnu || null, lat: b.dataset.lat ? Number(b.dataset.lat) : null, lng: b.dataset.lng ? Number(b.dataset.lng) : null, jimok: jimok || null, area, land_area: landArea, detail: b.querySelector('.pd').value.trim() || null, owner: b.querySelector('.po').value.trim() || null });
  }
  const firms = [...document.querySelectorAll('#apFirmList input:checked')].map(i => +i.value);
  const notify = [...document.querySelectorAll('#apNotifyList input:checked')].map(i => i.value);
  const patch = { scope, handling_type: htype, handling_note: htype === '기타' ? hnote : null, debtor_name: debtor, request_date: $('apfDate').value || kstToday(), loan_amount: apNum($('apfLoan').value), memo: $('apfMemo').value.trim() || null, notify_emails: notify };
  { const lt = htype === '신규대출' && $('apfLoanTask') ? $('apfLoanTask').value : '', old = apFormId ? (apCases.find(x => x.id === apFormId) || {}).loan_task_id : null;
    if (lt || old) patch.loan_task_id = lt ? +lt : null; }   // 연결 안 쓰면 컬럼을 건드리지 않음
  $('apfSave').disabled = true;
  try {
    let cid = apFormId;
    if (!cid){
      const { data, error } = await sb.from('appraisal_cases').insert(patch).select('id').single();
      if (error) return alert(error.message);
      cid = data.id;
      const ins = await sb.from('appraisal_properties').insert(props.map(({ id, ...p }) => ({ ...p, case_id: cid })));
      if (ins.error) return alert('물건 저장 실패: ' + ins.error.message);
      if (firms.length){ const r = await sb.from('appraisal_requests').insert(firms.map(f => ({ case_id: cid, firm_id: f, requested_at: patch.request_date }))); if (r.error) return alert('평가기관 저장 실패: ' + r.error.message); }
      sb.functions.invoke('task-notify', { body: { event: 'appraisal_created', case_id: cid } });
    } else {
      const c = apCases.find(x => x.id === cid);
      const upd = { ...patch }; if (c.chosen_firm_id && !firms.includes(c.chosen_firm_id)) upd.chosen_firm_id = null;
      let err = (await sb.from('appraisal_cases').update(upd).eq('id', cid)).error;
      const oldIds = apProps(c).map(p => p.id), keep = props.filter(p => p.id).map(p => p.id);
      const gone = oldIds.filter(i => !keep.includes(i));
      if (!err && gone.length) err = (await sb.from('appraisal_properties').delete().in('id', gone)).error;
      for (const p of props.filter(p => p.id)){ if (err) break; const { id, ...rest } = p; err = (await sb.from('appraisal_properties').update(rest).eq('id', id)).error; }
      const news = props.filter(p => !p.id);
      if (!err && news.length) err = (await sb.from('appraisal_properties').insert(news.map(({ id, ...p }) => ({ ...p, case_id: cid })))).error;
      const oldF = c.appraisal_requests.map(r => r.firm_id);
      const rmF = oldF.filter(f => !firms.includes(f)), addF = firms.filter(f => !oldF.includes(f));
      if (!err && rmF.length){
        const hasPrice = c.appraisal_requests.some(r => rmF.includes(r.firm_id) && (r.appraisal_prices || []).length);
        if (hasPrice && !confirm('가격이 입력된 평가기관을 뺍니다. 입력한 가격도 함께 삭제돼요. 계속할까요?')) return;
        err = (await sb.from('appraisal_requests').delete().eq('case_id', cid).in('firm_id', rmF)).error;
      }
      if (!err && addF.length) err = (await sb.from('appraisal_requests').insert(addF.map(f => ({ case_id: cid, firm_id: f, requested_at: kstToday() })))).error;
      if (err) return alert(err.message);
    }
    apCloseForm();
    await loadAppraisal();
    apOpenDetail(cid);
  } finally { $('apfSave').disabled = false; }
}

// ---------- 관리자: 평가기관 목록 (평가법인명 · 연락처 · 팩스) ----------
// 전화·팩스번호: 숫자만 입력해도 하이픈을 넣어 정리 (02-123-4567, 033-252-1800, 1588-1234, 010-1234-5678)
function apTel(v){
  const raw = String(v || '').trim(), d = raw.replace(/\D/g, '');
  if (!d || /[^\d\s\-().]/.test(raw)) return raw;   // 내선·문자 등 섞이면 그대로
  if (/^(15|16|18)\d{6}$/.test(d)) return d.replace(/(\d{4})(\d{4})/, '$1-$2');
  if (d.startsWith('02')) return d.length === 9 ? d.replace(/(\d{2})(\d{3})(\d{4})/, '$1-$2-$3') : d.length === 10 ? d.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3') : raw;
  if (d.length === 10) return d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
  if (d.length === 11) return d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
  return raw;
}
const apFirmRowHtml = (f) => `<tr data-f="${f ? f.id : ''}" class="${f ? (f.active ? '' : 'off') : 'new'}">
    <td><input class="fn" maxlength="30" value="${esc(f ? f.name : '')}" placeholder="화면 표시 (예: 가온감정)" /></td>
    <td><input class="fu" maxlength="60" value="${esc(f ? f.full_name || '' : '')}" placeholder="의뢰서 표기 (예: 가온감정 강원지사)" /></td>
    <td><input class="fp tel" maxlength="30" inputmode="tel" value="${esc(f ? f.phone || '' : '')}" placeholder="연락처 (예: 033-123-4567)" /></td>
    <td><input class="ff tel" maxlength="30" inputmode="tel" value="${esc(f ? f.fax || '' : '')}" placeholder="팩스 (예: 033-123-4568)" /></td>
    ${f ? `<td class="c"><label class="sw"><input type="checkbox" class="fa" ${f.active ? 'checked' : ''}/> 사용</label></td>
    <td class="c nw"><button class="btn small primary" data-fa="save">저장</button> <button class="btn small danger" data-fa="del">삭제</button></td>`
      : `<td></td><td class="c nw"><button class="btn small primary" data-fa="add">＋ 추가</button></td>`}</tr>`;
function apRenderFirms(){
  const box = $('aFirms'); if (!box) return;
  if (box.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName)) return;   // 입력 중에는 다시 그리지 않음
  box.innerHTML = `<style>
    #aFirms table{ width:100%; border-collapse:separate; border-spacing:0 6px; }
    #aFirms th{ text-align:left; font-size:12.5px; color:var(--muted); font-weight:700; padding:0 6px; }
    #aFirms td{ padding:0 4px; vertical-align:middle; } #aFirms td input.fn,#aFirms td input.fu,#aFirms td input.tel{ width:100%; min-width:0; }
    #aFirms td.c{ text-align:center; } #aFirms td.nw{ white-space:nowrap; } #aFirms tr.off input.fn{ color:var(--muted); text-decoration:line-through; }
    #aFirms tr.dirty input{ background:var(--warn-soft); }
    #aFirms .sw{ display:inline-flex; align-items:center; gap:4px; margin:0; font-size:13px; white-space:nowrap; }
    #aFirms tr.new td{ padding-top:10px; border-top:1px dashed var(--line); }
    @media (max-width:720px){ #aFirms thead{ display:none; } #aFirms tr{ display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:10px; border-radius:16px; background:var(--field); margin-bottom:8px; }
      #aFirms td{ padding:0; } #aFirms td:first-child{ grid-column:1 / -1; } #aFirms td.c{ text-align:left; } #aFirms tr.new td:empty{ display:none; } }
  </style>
  <table><thead><tr><th style="width:16%">요약이름 (화면)</th><th style="width:24%">평가법인명 (의뢰서)</th><th style="width:17%">연락처</th><th style="width:17%">팩스</th><th>사용</th><th></th></tr></thead>
  <tbody>${apFirms.map(apFirmRowHtml).join('')}</tbody>
  <tbody>${apFirmRowHtml(null)}</tbody></table>
  <div class="muted" style="font-size:12.5px;margin-top:4px">번호는 숫자만 입력해도 자동으로 하이픈(-)이 들어갑니다. 요약이름은 목록·대시보드에, 평가법인명은 의뢰서 수신처에 쓰입니다(비우면 요약이름). 바꾼 줄은 노란색으로 표시되니 <b>저장</b>을 눌러주세요. 사용을 끄면 새 의뢰에서 선택되지 않습니다.</div>`;
}
document.addEventListener('focusout', (e) => { const i = e.target; if (i.matches && i.matches('#aFirms input.tel, #apFaxFirms input.tel')) i.value = apTel(i.value); });
document.addEventListener('input', (e) => { const tr = e.target.closest && e.target.closest('#aFirms tr[data-f]:not(.new)'); if (tr) tr.classList.add('dirty'); });
document.addEventListener('change', (e) => { const tr = e.target.closest && e.target.closest('#aFirms tr[data-f]:not(.new)'); if (tr) tr.classList.add('dirty'); });
document.addEventListener('keydown', (e) => {   // 입력칸에서 Enter = 그 줄 저장/추가
  if (e.key !== 'Enter' || !e.target.closest || !e.target.closest('#aFirms')) return;
  const tr = e.target.closest('tr[data-f]'), b = tr && tr.querySelector('[data-fa=save],[data-fa=add]'); if (b){ e.preventDefault(); e.target.blur(); b.click(); }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('#aFirms [data-fa]'); if (!b) return;
  e.preventDefault();
  const tr = b.closest('tr[data-f]'), id = +tr.dataset.f, f = apFirms.find(x => x.id === id);
  const val = () => ({ name: tr.querySelector('.fn').value.trim(), full_name: tr.querySelector('.fu').value.trim().slice(0, 60), phone: apTel(tr.querySelector('.fp').value).slice(0, 30), fax: apTel(tr.querySelector('.ff').value).slice(0, 30) });
  let error;
  b.disabled = true;
  try {
    if (b.dataset.fa === 'add'){
      const v = val(); if (!v.name){ tr.querySelector('.fn').focus(); return alert('요약이름을 입력해주세요.'); }
      ({ error } = await sb.from('appraisal_firms').insert({ ...v, sort: (Math.max(0, ...apFirms.map(x => x.sort)) + 1) }));
      if (error) return alert(error.code === '23505' ? '이미 있는 평가기관이에요.' : '추가하지 못했어요: ' + error.message);
      toast(`${v.name} 평가기관을 추가했어요`);
    } else if (b.dataset.fa === 'save'){
      const v = val(); if (!v.name){ tr.querySelector('.fn').focus(); return alert('요약이름을 입력해주세요.'); }
      ({ error } = await sb.from('appraisal_firms').update({ ...v, active: tr.querySelector('.fa').checked }).eq('id', id));
      if (error) return alert(error.code === '23505' ? '같은 이름의 평가기관이 이미 있어요.' : '저장하지 못했어요: ' + error.message);
      toast(`${v.name} 정보를 저장했어요`);
    } else {
      if (!confirm(`${f.name} 평가기관을 삭제할까요?`)) return;
      ({ error } = await sb.from('appraisal_firms').delete().eq('id', id));
      if (error) return alert(error.code === '23503' ? '이미 의뢰 내역이 있어 삭제할 수 없어요. "사용"을 꺼주세요.' : error.message);
    }
  } finally { b.disabled = false; }
  if (document.activeElement && $('aFirms').contains(document.activeElement)) document.activeElement.blur();
  loadAppraisal();
});


// ---------- 보고서 인쇄 ----------
function apReportHtml(c, mapHtml){
  const props = apProps(c), reqs = apReqs(c), n = (v) => Number(v).toLocaleString('ko-KR');
  const sums = reqs.map(r => apReqSum(r, props));
  const chosenIdx = reqs.findIndex(r => r.firm_id === c.chosen_firm_id);
  const num = (v) => (v === null || v === undefined || v === '') ? '-' : n(v);
  const numPy = (v) => (v === null || v === undefined || v === '') ? '-' : `${n(v)}${apPy(v) ? `<br><span class="m">(${apPy(v)})</span>` : ''}`;   // ㎡ 아래에 평 병기
  const nameOfFirm = (r) => apFirmName(r.firm_id);
  const cmts = apCmts(c);   // 담당자 의견(대출가능액 등)도 보고서에 기재
  const propRows = props.map((p, i) => `<tr><td class="c nw">${i + 1}</td><td class="c nw">${esc(p.kind)}</td><td>${esc(p.address)}${p.detail ? ` <span class="m">(${esc(p.detail)})</span>` : ''}</td><td class="c nw">${esc(p.owner || '-')}</td><td class="c nw">${esc(p.jimok || '-')}</td>
    <td class="r nw">${p.kind === '건물' ? numPy(p.land_area) : (p.kind === '토지' ? numPy(p.area) : '-')}</td><td class="r nw">${p.kind === '토지' ? '-' : numPy(p.area)}</td></tr>`).join('');
  const many = reqs.length > 4;
  const head = reqs.map((r, i) => `<th class="nw ${i === chosenIdx ? 'sel' : ''}">${esc(nameOfFirm(r))}${i === chosenIdx ? ' ★' : ''}</th>`).join('');
  const unitsK = reqs.map(r => apUnits(props, r.bundles));
  const body = props.map((p, i) => `<tr><td>${i + 1}. ${esc(p.address)}</td>${reqs.map((r, k) => {
    const u = unitsK[k].find(x => x.members.some(m => m.id === p.id)), sel = k === chosenIdx ? 'sel' : '';
    if (u && u.group && u.key !== p.id) return `<td class="c nw ${sel}"><span class="m">〃 (${esc(apNos(u))} 일괄)</span></td>`;
    const v = sums[k].map.get(u ? u.key : p.id);
    return `<td class="r nw ${sel}">${v === undefined ? '-' : n(v)}${u && u.group ? `<br><span class="m">(${esc(apNos(u))} 일괄)</span>` : ''}</td>`;
  }).join('')}</tr>`).join('');
  const total = reqs.map((r, k) => `<td class="r nw b ${k === chosenIdx ? 'sel' : ''}">${sums[k].mode === 'none' ? '-' : n(sums[k].total)}${sums[k].mode === 'total' ? ' *' : ''}</td>`).join('');
  const recv = reqs.map((r, k) => `<td class="c nw ${k === chosenIdx ? 'sel' : ''}">${esc(r.received_at || '-')}</td>`).join('');
  const hasNote = reqs.some(r => r.note);
  const notes = reqs.map((r, k) => `<td class="${k === chosenIdx ? 'sel' : ''}">${esc(r.note || '')}</td>`).join('');
  const foot = [sums.some(s => s.mode === 'total') && '* 물건별 금액 없이 총액만 접수한 평가기관입니다.', chosenIdx >= 0 && '★ 채택한 평가기관입니다.'].filter(Boolean).join('　');
  const ch = chosenIdx >= 0 ? sums[chosenIdx] : null;
  const priced = sums.filter(s => s.mode !== 'none').map(s => s.total);
  const summary = ch && ch.mode !== 'none'
    ? `채택: <b>${esc(nameOfFirm(reqs[chosenIdx]))}</b> — 평가금액 합계 <b>${n(ch.total)}원</b> (${esc(apWon(ch.total))})`
    : priced.length ? `채택 없음 (가격 조회용) — 평가금액 ${n(Math.min(...priced))}원 ~ ${n(Math.max(...priced))}원` : '평가금액 미접수';
  const css = `@page{size:A4;margin:15mm 13mm}*{box-sizing:border-box}body{font-family:${AP_FONT};color:#111;font-size:12px;line-height:1.45;margin:0}
  .top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px}.top .ttl{flex:1;text-align:center;padding-top:6px}.top .sp{width:190px}
  h1{font-size:22px;margin:0 0 4px;letter-spacing:2px}.sub{color:#555;font-size:12px}
  .sign{border-collapse:collapse;width:190px;table-layout:fixed}.sign td,.sign th{border:1px solid #333;text-align:center;font-size:11px;padding:0}.sign th{height:20px;background:#f3f3f3}.sign td{height:46px}
  h2{font-size:14px;margin:18px 0 6px;padding-left:8px;border-left:4px solid #333}.h2u{display:flex;justify-content:space-between;align-items:baseline}.h2u .unit{font-size:12px;font-weight:400;color:#444}
  table.t{width:100%;border-collapse:collapse}table.t th,table.t td{border:1px solid #444;padding:5px 8px;vertical-align:middle;word-break:keep-all}
  table.t th{background:#eee;font-weight:700;text-align:center}table.t td.k{background:#f3f3f3;font-weight:700;text-align:center;white-space:nowrap;width:1%}
  .mapwrap{margin-top:10px;page-break-inside:avoid}.mapwrap img.map{width:100%;display:block;border:1px solid #444}.mapwrap .mapbox{margin:0 !important}
  .nw{white-space:nowrap}.r{text-align:right}.c{text-align:center}.b{font-weight:700}.m{color:#666;font-size:11px;font-weight:400}.sel{background:#fff6d6 !important}
  .box{border:2px solid #333;padding:9px 12px;margin-top:14px;font-size:13px}tr{page-break-inside:avoid}
  .note{margin-top:5px;color:#555;font-size:11px}.foot{margin-top:18px;color:#666;font-size:10.5px;text-align:right}
  ${many ? 'table.price th,table.price td{font-size:11px;padding:4px 5px}' : ''}`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>감정평가 결과 보고서 - ${esc(c.debtor_name)}</title>${AP_FONT_LINK}<style>${css}</style></head><body>
  <div class="top"><div class="sp"></div><div class="ttl"><h1>감정평가 결과 보고서</h1><div class="sub">${esc(c.scope)}${c.handling_type ? ` · ${esc(c.handling_type === '기타' && c.handling_note ? `기타(${c.handling_note})` : c.handling_type)}` : ''}</div></div>
  <table class="sign"><tr><th>담당</th><th>과장</th><th>상무</th></tr><tr><td></td><td></td><td></td></tr></table></div>
  <table class="t"><tr><td class="k">채무자(예정자)</td><td>${esc(c.debtor_name)}</td><td class="k">구분</td><td>${esc(c.scope)}</td></tr>
  <tr><td class="k">취급구분</td><td>${esc(apTypeText(c))}</td><td class="k">대출신청금액</td><td>${c.loan_amount === null || c.loan_amount === undefined ? '-' : `${n(c.loan_amount)}원 <span class="m">(${esc(apWon(c.loan_amount))})</span>`}</td></tr>
  <tr><td class="k">의뢰자</td><td>${esc(nameOf(c.requester_email))}</td><td class="k">의뢰일</td><td>${esc(c.request_date)}</td></tr>
  ${c.memo ? `<tr><td class="k">메모</td><td colspan="3" style="white-space:pre-wrap">${esc(c.memo)}</td></tr>` : ''}</table>
  <h2>1. 물건 내역 (${props.length}건)</h2>
  <table class="t"><thead><tr><th class="nw">번호</th><th class="nw">구분</th><th>소재지</th><th class="nw">소유자</th><th class="nw">지목</th><th class="nw">대지·토지(㎡)</th><th class="nw">건물·전용(㎡)</th></tr></thead><tbody>${propRows}</tbody></table>${mapHtml ? `<div class="mapwrap">${mapHtml}<div class="note">▲ 물건 위치도 — 지도의 번호는 위 물건 번호와 같습니다.</div></div>` : ''}
  <h2 class="h2u"><span>2. 평가기관별 평가금액</span><span class="unit">(단위: 원)</span></h2>
  ${reqs.length ? `<table class="t price"><thead><tr><th>물건</th>${head}</tr></thead><tbody>${body}<tr><td class="b">합계</td>${total}</tr><tr><td class="b nw">가격 수령일</td>${recv}</tr>${hasNote ? `<tr><td class="b nw">특이사항</td>${notes}</tr>` : ''}</tbody></table>${foot ? `<div class="note">${foot}</div>` : ''}` : '<div>의뢰한 평가기관이 없습니다.</div>'}
  ${cmts.length ? `<h2>3. 담당자 의견</h2><table class="t cmt"><thead><tr><th style="width:13%">작성자</th><th style="width:15%">작성일</th><th>의견</th></tr></thead><tbody>${cmts.map(m => `<tr><td class="c nw">${esc(nameOf(m.author_email))}</td><td class="c nw">${esc(new Date(new Date(m.created_at).getTime() + 9 * 3600e3).toISOString().slice(0, 10))}</td><td style="white-space:pre-wrap;word-break:break-word">${esc(m.body)}</td></tr>`).join('')}</tbody></table>` : ''}
  <div class="box">${summary}</div>
  </body></html>`;
}
let apMapType = (() => { try { return localStorage.getItem('apMapType') === 'sat' ? 'sat' : 'base'; } catch (e) { return 'base'; } })();
// 보고서에 넣을 물건 위치도 (좌표가 있는 물건만, 번호 = 물건 번호). 일반지도/항공지도 선택
async function apReportMap(c, type){
  const items = apProps(c).map((p, i) => ({ ...p, no: i + 1 })).filter(p => p.lat != null && p.lng != null);
  if (!items.length || typeof svMapImage !== 'function') return '';
  return (await svMapImage([{ items, color: '#d9453d', line: false, label: (k, it) => it.no }], 1400, 640, type).catch(() => null)) || '';
}
async function apPrint(c){
  const go = async (type) => {
    apMapType = type; try { localStorage.setItem('apMapType', type); } catch (e) {}
    const map = await apReportMap(c, type);
    apPreview(apReportHtml(c, map), '결과 보고서', `감정평가결과_${c.debtor_name}_${apCaseNo(c)}`, false, go);
    $('apPvMapSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === type));
    const miss = apProps(c).filter(p => p.lat == null || p.lng == null).length;
    const msg = !map && apProps(c).length ? (miss ? '좌표가 등록된 물건이 없어 지도를 넣지 못했어요. 물건을 주소 검색으로 다시 등록하면 지도가 들어가요.' : '지도를 불러오지 못했어요. 잠시 후 다시 시도해주세요.') : miss ? `좌표가 없는 물건 ${miss}건은 지도에 표시되지 않았어요.` : '';
    if (msg){ $('apPvMsg').textContent = msg; $('apPvMsg').style.display = 'block'; }
  };
  toast('🗺 지도를 불러오는 중...'); await go(apMapType);
}


// ---------- 감정평가 의뢰서 (팩스용) ----------
const apFmt2 = (v) => Number(v).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const AP_HANGUL = ['가', '나', '다', '라', '마', '바', '사', '아', '자', '차', '카', '타', '파', '하', '거', '너', '더', '러', '머', '버', '서', '어', '저', '처', '커', '터', '퍼', '허'];
const apHangul = (n) => n < AP_HANGUL.length ? AP_HANGUL[n] : `${AP_HANGUL[n % AP_HANGUL.length]}${Math.floor(n / AP_HANGUL.length)}`;   // 28개를 넘으면 가1, 나1 …
const AP_FAX_ROWS = 20;   // 한 장에 들어가는 물건 줄 수 (넘으면 다음 장으로, 장마다 머리글 반복)
function apFaxPage(c, firm, purpose){
  const props = apProps(c), st = apSettings[c.scope] || { org_name: '', staff_text: '', contact_text: '' };
  const org = st.org_name || '', rows = [];
  props.forEach(p => {
    if (p.kind === '건물'){
      rows.push({ addr: p.address, jimok: p.jimok || '', area: p.land_area, land: true, note: '' });
      rows.push({ addr: p.address, jimok: '건물', area: p.area, land: false, bld: true, note: p.detail || '' });
    } else rows.push({ addr: p.address, jimok: p.kind === '집합건물' ? '집합건물' : (p.jimok || ''), area: p.area, land: p.kind === '토지', note: p.detail || '' });
  });
  { let nn = 0, bb = 0; rows.forEach(r => { r.sym = r.bld ? apHangul(bb++) : String(++nn); }); }   // 건물은 가·나·다…, 토지·집합건물은 1·2·3…
  const landSum = rows.filter(r => r.land && r.area).reduce((s, r) => s + Number(r.area), 0);
  const bldSum = rows.filter(r => !r.land && r.area).reduce((s, r) => s + Number(r.area), 0);
  const chunks = []; for (let k = 0; k < rows.length; k += AP_FAX_ROWS) chunks.push(rows.slice(k, k + AP_FAX_ROWS));
  if (!chunks.length) chunks.push([]);
  const total = chunks.length, logo = new URL('logo-sj.png', location.href).href;
  const tel = [firm && firm.phone ? `연락처 ${esc(firm.phone)}` : '', firm && firm.fax ? `팩스 ${esc(firm.fax)}` : ''].filter(Boolean).join('<i>|</i>');
  const to = firm ? `<div class="to"><span class="tk">수 신</span><div><div class="tn"><b>${esc(firm.full_name || firm.name)}</b> 귀중</div>${tel ? `<div class="tt">${tel}</div>` : ''}</div></div>` : '';
  return chunks.map((chunk, pi) => {
    const last = pi === total - 1;
    const body = chunk.map((r, i) => `<tr><td class="c">${esc(r.sym)}</td><td>${esc(r.addr)}</td><td class="c">${esc(r.jimok)}</td><td class="r">${r.area === null || r.area === undefined ? '' : apFmt2(r.area)}</td><td class="c">${esc(r.note)}</td></tr>`).join('');
    return `<div class="page">
    <div class="hd"><h1>탁상감정의뢰서</h1><img class="logo" src="${logo}" alt="${esc(org)}"></div>
    ${to}
    <table class="info">
      <tr><th><span>의뢰번호</span></th><td>${esc(apCaseNo(c))}</td></tr>
      <tr><th><span class="l3">발신자</span></th><td>${esc(org)}(${esc(c.scope)})</td></tr>
      <tr><th><span>의뢰일자</span></th><td>${esc(c.request_date)}</td></tr>
      <tr><th><span class="l3">담당자</span></th><td>${esc(st.staff_text || nameOf(c.requester_email))}</td></tr>
      <tr><th><span class="l3">연락처</span></th><td>${esc(st.contact_text || '')}</td></tr>
    </table>
    <table class="items"><thead><tr><th style="width:8%">기호</th><th>소재지</th><th style="width:13%">지목</th><th style="width:17%">면적(㎡)</th><th style="width:20%">비고</th></tr></thead><tbody>${body}${last ? `
      <tr class="sum"><td></td><td class="c">${bldSum ? '합 계 (토지)' : '합  계'}</td><td></td><td class="r">${apFmt2(landSum)}</td><td></td></tr>
      ${bldSum ? `<tr class="sum"><td></td><td class="c">합 계 (건물·전용)</td><td></td><td class="r">${apFmt2(bldSum)}</td><td></td></tr>` : ''}` : ''}</tbody></table>
    ${last && purpose ? `<div class="purpose">${esc(purpose)}</div>` : ''}
    ${!last ? '<div class="cont">※ 다음 장에 계속됩니다.</div>' : ''}
    <div class="pg">- ${pi + 1} / ${total} -</div></div>`;
  }).join('');
}
function apOpenFax(c){
  const reqs = apReqs(c), st = apSettings[c.scope] || {};
  const miss = !st.staff_text && !st.contact_text;
  $('apFaxPanel').innerHTML = `<div class="ph"><h2>📠 감정평가 의뢰서 (팩스)</h2><button class="x" data-fx="close" aria-label="닫기">✕</button></div>
    <div class="apsec" style="margin-top:6px"><div class="k">수신처 (체크한 기관마다 의뢰서가 기관마다 따로 인쇄되고, 물건이 많으면 여러 장으로 나뉩니다)</div>
      ${reqs.length ? `<div id="apFaxFirms">${reqs.map(r => { const f = apFirms.find(x => x.id === r.firm_id) || {}; return `<div class="fxr" data-fid="${r.firm_id}">
        <label><input type="checkbox" value="${r.firm_id}" checked/> ${esc(apFirmName(r.firm_id))}</label>
        <input class="fp tel" maxlength="30" inputmode="tel" value="${esc(f.phone || '')}" placeholder="연락처" />
        <input class="ff tel" maxlength="30" inputmode="tel" value="${esc(f.fax || '')}" placeholder="팩스" /></div>`; }).join('')}
        <div class="muted" style="font-size:12.5px;margin-top:4px">연락처·팩스가 비어 있으면 여기서 바로 입력하세요.${isAdmin() ? ' 바꾼 번호는 평가기관 정보에도 저장됩니다.' : ' (이번 인쇄에만 쓰이며, 저장은 관리자 화면에서 합니다)'}</div>
        <style>#apFaxFirms .fxr{ display:grid; grid-template-columns:minmax(0,1.3fr) 1fr 1fr; gap:6px; align-items:center; margin-bottom:6px; } #apFaxFirms .fxr label{ margin:0; display:flex; align-items:center; gap:8px; font-weight:700; font-size:15px; color:var(--ink); white-space:nowrap; min-width:0; } #apFaxFirms .fxr input[type=checkbox]{ flex:0 0 auto; width:20px; height:20px; min-height:0; padding:0; -webkit-appearance:auto; appearance:auto; } #apFaxFirms .fxr input.tel{ min-width:0; padding:6px 10px; min-height:36px; font-size:14px; }
        @media (max-width:520px){ #apFaxFirms .fxr{ grid-template-columns:1fr 1fr; } #apFaxFirms .fxr label{ grid-column:1 / -1; } }</style></div>` : ''}
      <div class="checks" style="margin-top:6px"><label><input type="checkbox" id="apFaxNoTo" ${reqs.length ? '' : 'checked'}/> 수신처 없이 인쇄 (수신 표시 없이 1장)</label></div></div>
    <label>특이사항 (선택)</label><textarea id="apFaxPurpose" rows="3" maxlength="300" placeholder="평가의뢰서에 입력할 내용을 기재하세요"></textarea>
    <div class="apsec"><div class="k">${esc(c.scope)} 회신 연락처</div>
      <div style="font-size:14px">${esc(st.org_name || '')}(${esc(c.scope)})<br>담당자: ${esc(st.staff_text || nameOf(c.requester_email))}<br>연락처: ${esc(st.contact_text || '-')}</div>
      ${miss ? `<div class="apst bad" style="margin-top:6px">${esc(c.scope)} 회신 연락처가 아직 등록되지 않았어요. 관리자 화면 → "의뢰서 회신 연락처"에서 입력해주세요.</div>` : '<div class="muted" style="margin-top:4px">바꾸려면 관리자 화면 → "의뢰서 회신 연락처"</div>'}</div>
    <div class="acts" style="margin-top:18px"><button class="btn primary" data-fx="print" style="min-height:44px;padding:8px 26px">🖨 인쇄</button><button class="btn" data-fx="close" style="min-height:44px">취소</button></div>`;
  $('apFaxPanel').dataset.cid = c.id;
  document.querySelectorAll('#apFaxFirms input').forEach(i => { i.disabled = $('apFaxNoTo').checked; });
  $('apFaxOv').style.display = 'block';
}
$('apFaxPanel').addEventListener('change', (e) => { if (e.target.id === 'apFaxNoTo') document.querySelectorAll('#apFaxFirms input').forEach(i => { i.disabled = e.target.checked; }); });
function apCloseFax(){ $('apFaxOv').style.display = 'none'; }
$('apFaxPanel').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-fx]'); if (!b) return;
  if (b.dataset.fx === 'close') return apCloseFax();
  const c = apCases.find(x => x.id === +$('apFaxPanel').dataset.cid); if (!c) return;
  const noTo = $('apFaxNoTo').checked;
  const ids = noTo ? [] : [...document.querySelectorAll('#apFaxFirms input:checked')].map(i => +i.value);
  if (!noTo && !ids.length) return alert('수신처를 하나 이상 체크하거나, "수신처 없이 인쇄"를 체크해주세요.');
  const purpose = $('apFaxPurpose').value.trim();
  const firmOf = (id) => {   // 다이얼로그에서 입력한 연락처·팩스를 우선 사용
    const f = apFirms.find(x => x.id === id) || { id, name: apFirmName(id), phone: '', fax: '' }, row = document.querySelector(`#apFaxFirms .fxr[data-fid="${id}"]`);
    return row ? { ...f, phone: apTel(row.querySelector('.fp').value), fax: apTel(row.querySelector('.ff').value) } : f;
  };
  const used = ids.map(firmOf);
  if (isAdmin()){   // 관리자는 바꾼 번호를 평가기관 정보에도 저장
    const ch = used.filter(u => { const f = apFirms.find(x => x.id === u.id); return f && ((f.phone || '') !== u.phone || (f.fax || '') !== u.fax); });
    for (const u of ch){ const { error } = await sb.from('appraisal_firms').update({ phone: u.phone.slice(0, 30), fax: u.fax.slice(0, 30) }).eq('id', u.id); if (error){ alert(`${u.name} 번호를 저장하지 못했어요: ` + error.message); break; } }
    if (ch.length){ toast(`평가기관 연락처·팩스 ${ch.length}곳을 저장했어요`); loadAppraisal(); }
  }
  const pages = used.length ? used.map(u => apFaxPage(c, u, purpose)) : [apFaxPage(c, null, purpose)];
  apPreview(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>탁상감정의뢰서 - ${esc(c.debtor_name)}</title>${AP_FONT_LINK}<style>
  @page{size:A4;margin:16mm 14mm}*{box-sizing:border-box}body{font-family:${AP_FONT};color:#000;font-size:14px;margin:0}
  .page{page-break-after:always}.page:last-child{page-break-after:auto}
  .hd{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:14px}h1{font-size:30px;margin:0;display:inline-block;border-bottom:3px solid #000;padding-bottom:2px;letter-spacing:1px}.logo{height:46px;width:auto}
  .to{display:flex;gap:22px;align-items:baseline;margin:4px 0 14px;padding-bottom:10px;border-bottom:1px solid #000}.to .tk{font-size:15px;font-weight:700;width:4em;white-space:nowrap;text-align:justify;text-align-last:justify;flex:0 0 auto}.to .tn{font-size:17px}.to .tt{font-size:14px;color:#222;margin-top:3px}.to .tt i{font-style:normal;color:#999;margin:0 10px}
  table.info{border-collapse:collapse;margin-bottom:16px}table.info th{text-align:left;font-weight:700;padding:3px 22px 3px 0;white-space:nowrap;font-size:15px}table.info th span{display:block;width:4em;white-space:nowrap}table.info th span.l3{letter-spacing:.3334em}table.info td{padding:3px 0;font-size:15px}
  table.items{width:100%;border-collapse:collapse}table.items th,table.items td{border:1px solid #000;padding:4px 8px;white-space:nowrap}table.items td:nth-child(2){white-space:normal}
  table.items th{background:#fff;font-weight:700;text-align:center;border-bottom:2px solid #000}.c{text-align:center}.r{text-align:right}tr{page-break-inside:avoid}
  table.items tr.sum td{font-weight:700;border-top:2px solid #000}.pg{text-align:center;color:#444;font-size:12px;margin-top:16px}.cont{margin-top:8px;color:#444;font-size:12px;text-align:right}.purpose{margin-top:22px;font-size:15px;font-weight:700;white-space:pre-wrap}
  </style></head><body>${pages.join('')}</body></html>`, '탁상감정의뢰서', `탁상감정의뢰서_${c.debtor_name}_${apCaseNo(c)}`);
  apCloseFax();
});
// ---------- 미리보기 / 인쇄 / 이미지 공유 (PC·휴대폰 공통) ----------
let apPvRegen = null, apPvHtml = '', apPvName = '', apPvTitle = '';
(function(){
  const d = document.createElement('div');
  d.innerHTML = `<div class="ov" id="apPvOv" style="z-index:40;background:#6b7280;padding:0 0 30px">
    <div id="apPvBar" style="position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;padding-top:max(10px, env(safe-area-inset-top));background:#1f2937;color:#fff">
      <b id="apPvT" style="margin-right:auto;font-size:15px"></b>
      <style>#apPvMapSeg button{color:#e5e7eb}#apPvMapSeg button.on{color:#111}</style><span class="seg" id="apPvMapSeg" style="display:none;background:#374151"><button data-t="base">🗺 일반지도</button><button data-t="sat">🛰 항공지도</button></span>
      <button class="btn primary small" id="apPvPrint">🖨 인쇄</button>
      <button class="btn glass small" id="apPvShare">📤 이미지로 공유 (카톡 등)</button>
      <button class="btn glass small" id="apPvClose">✕ 닫기</button></div>
    <div id="apPvMsg" style="display:none;padding:8px 14px;background:#fff7d6;color:#7a4b00;font-size:13px"></div>
    <div id="apPvBox" style="overflow:hidden;margin:12px auto 0"><iframe id="apPvFrame" style="width:794px;border:0;background:#fff;transform-origin:0 0;display:block"></iframe></div></div>`;
  document.body.appendChild(d);
  $('apPvMapSeg').onclick = async (e) => { const b = e.target.closest('[data-t]'); if (!b || !apPvRegen) return; toast('🗺 지도를 불러오는 중...'); await apPvRegen(b.dataset.t); };
  $('apPvClose').onclick = apClosePv;
  $('apPvPrint').onclick = apPvPrint;
  $('apPvShare').onclick = apPvShare;
  window.addEventListener('resize', apPvFit);
})();
// 인쇄가 막히는 곳은 'iPhone/iPad 의 홈 화면 앱' 뿐이다. PC 에 설치한 앱(크롬·엣지)과 안드로이드는 인쇄가 된다
const apIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
const apStandalone = () => apIos() && (navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
let apPvW = 794;   // 미리보기 폭: 세로 A4 794px, 가로 A4 1123px
function apPreview(html, title, name, landscape, mapRegen){
  apPvW = landscape ? 1123 : 794; $('apPvFrame').style.width = apPvW + 'px';
  $('apPvMapSeg').style.display = mapRegen ? '' : 'none'; apPvRegen = mapRegen || null;
  apPvHtml = html; apPvTitle = title; apPvName = name; $('apPvT').textContent = `📄 ${title} 미리보기`;
  const inject = '<style>@media screen{html{background:#fff}body{width:' + apPvW + 'px;margin:0;padding:22px 42px;box-sizing:border-box}.page{padding-bottom:18px;margin-bottom:22px;border-bottom:1px dashed #aaa}.page:last-child{border-bottom:0}}</style>';
  const fr = $('apPvFrame'), sa = apStandalone();
  // 홈 화면에 추가한 웹앱(스탠드얼론)에서는 브라우저 인쇄가 막혀 있어서, 이미지 공유(공유창의 프린트·카카오톡)로 안내한다
  $('apPvPrint').style.display = sa ? 'none' : '';
  $('apPvShare').className = sa ? 'btn primary small' : 'btn glass small';
  $('apPvMsg').textContent = sa ? '홈 화면 앱에서는 바로 인쇄가 안 돼요. "이미지로 공유"를 누른 뒤 공유 창에서 프린트(인쇄) 또는 카카오톡을 선택하세요.' : '';
  $('apPvMsg').style.display = sa ? 'block' : 'none';
  fr.onload = () => { apPvFit(); try { fr.contentDocument.fonts.ready.then(apPvFit); } catch (e) {} };
  fr.srcdoc = html.replace('</head>', inject + '</head>');
  $('apPvOv').style.display = 'block'; document.body.style.overflow = 'hidden';
  $('apPvOv').scrollTop = 0;
}
function apPvFit(){
  const fr = $('apPvFrame'); if (!fr.contentDocument || !fr.contentDocument.body) return;
  const k = Math.min(1, (window.innerWidth - 16) / apPvW), h = fr.contentDocument.documentElement.scrollHeight;
  fr.style.height = h + 'px'; fr.style.transform = `scale(${k})`;
  const box = $('apPvBox'); box.style.width = Math.round(apPvW * k) + 'px'; box.style.height = Math.round(h * k) + 'px';
}
function apClosePv(){ $('apPvOv').style.display = 'none'; $('apPvFrame').srcdoc = ''; document.body.style.overflow = ($('apDetailOv').style.display === 'block' || $('apFormOv').style.display === 'block') ? 'hidden' : ''; }
async function apPvPrint(){
  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  // PDF 로 저장할 때 파일 이름은 '인쇄하는 페이지의 제목'이 된다 → 인쇄하는 동안만 제목을 보고서 이름으로 바꿨다가 되돌린다
  const fname = String(apPvName || apPvTitle || '보고서').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '보고서';
  if (!mobile){
    const fr = $('apPvFrame'), t0 = document.title; let restored = false;
    const restore = () => { if (restored) return; restored = true; document.title = t0; };
    try {
      await fr.contentDocument.fonts.ready; document.title = fname; try { fr.contentDocument.title = fname; } catch (e) {}
      window.addEventListener('afterprint', restore, { once: true }); try { fr.contentWindow.addEventListener('afterprint', restore, { once: true }); } catch (e) {}
      setTimeout(restore, 120000);
      fr.contentWindow.focus(); fr.contentWindow.print(); return;
    } catch (e) { restore(); }
  }
  // 휴대폰: 화면 안의 iframe 은 인쇄가 안 되는 경우가 많아, 새 창에 열어서 인쇄한다
  const w = window.open('', '_blank');
  if (!w){ $('apPvMsg').textContent = '팝업이 차단돼서 인쇄 창을 열 수 없어요. 팝업을 허용하거나, "이미지로 공유"를 이용해주세요.'; $('apPvMsg').style.display = 'block'; return; }
  w.document.open(); w.document.write(apPvHtml.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(fname)}</title>`)); w.document.close();
  const go = () => { try { w.focus(); w.print(); } catch (e) {} };
  setTimeout(() => { try { w.document.fonts.ready.then(go); } catch (e) { go(); } }, 400);
}
function apLoadH2C(){
  if (window.html2canvas) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/html2canvas.min.js?v=1'; s.onload = res; s.onerror = () => rej(new Error('이미지 도구를 불러오지 못했어요')); document.head.appendChild(s); });
}
async function apPvShare(){
  const btn = $('apPvShare'), msg = $('apPvMsg'), old = btn.textContent;
  btn.disabled = true; btn.textContent = '이미지 만드는 중…';
  try {
    await apLoadH2C();
    const fr = $('apPvFrame'), doc = fr.contentDocument;
    try { await doc.fonts.ready; } catch (e) {}
    let els = [...doc.querySelectorAll('.page')]; if (!els.length) els = [doc.body];
    const files = [];
    for (const [i, el] of els.entries()){
      const cv = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      files.push(new File([blob], `${apPvName}${els.length > 1 ? `_${i + 1}` : ''}.png`, { type: 'image/png' }));
    }
    if (navigator.canShare && navigator.canShare({ files })){
      try { await navigator.share({ files }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    files.forEach(f => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); });
    msg.textContent = `이미지 ${files.length}장을 저장했어요. 사진/파일 앱에서 카카오톡으로 보내세요.`; msg.style.display = 'block';
  } catch (e) {
    msg.textContent = '이미지를 만들지 못했어요: ' + (e.message || e); msg.style.display = 'block';
  } finally { btn.disabled = false; btn.textContent = old; }
}

// ---------- 관리자: 회신 연락처 ----------
function apRenderContacts(){
  const box = $('aContacts'); if (!box) return;
  box.innerHTML = ['본점', '지점'].map(sc => { const v = apSettings[sc] || {}; return `<div class="apblock" data-sc="${sc}"><div class="bh"><span>${sc}</span><button class="btn small primary" data-ac="save">저장</button></div>
    <div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
      <div><label>조합명</label><input class="ao" maxlength="40" value="${esc(v.org_name || '')}" placeholder="예: 춘천시산림조합" /></div>
      <div><label>담당자 표기</label><input class="as" maxlength="80" value="${esc(v.staff_text || '')}" placeholder="예: 정재훈 과장, 정다정 사원" /></div>
      <div><label>회신 연락처</label><input class="ac" maxlength="80" value="${esc(v.contact_text || '')}" placeholder="예: 사무실 033-252-1800 (내선2)" /></div></div></div>`; }).join('');
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ac=save]'); if (!b) return;
  const blk = b.closest('[data-sc]'), sc = blk.dataset.sc;
  const row = { scope: sc, org_name: blk.querySelector('.ao').value.trim(), staff_text: blk.querySelector('.as').value.trim(), contact_text: blk.querySelector('.ac').value.trim(), updated_at: new Date().toISOString() };
  b.disabled = true;
  const { error } = await sb.from('appraisal_settings').upsert(row, { onConflict: 'scope' });
  b.disabled = false;
  if (error) return alert('저장하지 못했어요: ' + error.message);
  apSettings[sc] = row; toast(`${sc} 회신 연락처를 저장했어요`);
});

// ---------- 지도: 기존 감정 기록 찾기 (브이월드 타일 + Leaflet) ----------
let apMap = null, apCluster = null, apTemp = null, apBase = null, apSat = null, apHyb = null, apCad = null, apFallback = null;
let apMapInitP = null, apMapFirst = true, apMapLast = null, apMarkers = {}, apTileErr = 0, apTileOk = 0;
const AP_CENTER = [37.8813, 127.7298];   // 춘천시청 부근 (기록이 없을 때)
const AP_STATE = { wait: '가격 대기', done: '가격 도착', sel: '채택 완료', arc: '보관' };

function apLoadScript(src){ return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('지도 도구를 불러오지 못했어요')); document.head.appendChild(s); }); }
function apLoadCss(href){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
function apLoadLeaflet(){
  if (window.L && L.markerClusterGroup) return Promise.resolve();
  if (!apMapInitP) apMapInitP = (async () => {
    ['vendor/leaflet.css?v=1', 'vendor/MarkerCluster.css?v=1', 'vendor/MarkerCluster.Default.css?v=1'].forEach(apLoadCss);
    await apLoadScript('vendor/leaflet.js?v=1'); await apLoadScript('vendor/leaflet.markercluster.js?v=1');
  })().catch(e => { apMapInitP = null; throw e; });
  return apMapInitP;
}
function apSetMain(v, quiet){
  apMainView = v === 'list' ? 'list' : 'map';
  if (!quiet){ try { localStorage.setItem('apMain', apMainView); } catch (e) {} }
  document.querySelectorAll('#apMain button').forEach(b => b.classList.toggle('on', b.dataset.m === apMainView));
  $('apMapWrap').style.display = apMainView === 'map' ? 'block' : 'none';
  $('apListWrap').style.display = apMainView === 'list' ? 'block' : 'none';
  if (apMainView === 'map' && apTab !== 'rti' && apTab !== 'dep' && apTab !== 'fire') apMapEnsure();
  apApplyTab();
}
function apApplyTab(){   // 상단 탭: 감정평가(지도·목록) / 임대사업자 RTI 계산
  document.querySelectorAll('#apTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === apTab));
  const rti = apTab === 'rti', dep = apTab === 'dep', fire = apTab === 'fire', other = rti || dep || fire;
  $('apMain').style.display = other ? 'none' : ''; if (other){ $('apMapWrap').style.display = 'none'; $('apListWrap').style.display = 'none'; }
  if ($('rti')) $('rti').style.display = rti && divn === 'appraisal' ? 'flex' : 'none';
  if ($('dep')) $('dep').style.display = dep && divn === 'appraisal' ? 'flex' : 'none';
  if ($('fire')) $('fire').style.display = fire && divn === 'appraisal' ? 'flex' : 'none';
}
async function apMapEnsure(){
  try { await apLoadLeaflet(); } catch (e) { $('apMapPanel').innerHTML = `<div class="apdup">${esc(e.message)} — 목록 화면을 이용해주세요.</div>`; return; }
  if ($('apMapWrap').style.display === 'none') return;
  if (!apMap) apMapCreate();
  apMap.invalidateSize();
  apMapRefresh();
}
function apMapCreate(){
  const key = VWORLD_KEY, tile = (layer, ext) => `https://api.vworld.kr/req/wmts/1.0.0/${key}/${layer}/{z}/{y}/{x}.${ext}`;
  apMap = L.map('apMapEl', { zoomControl: true, preferCanvas: true }).setView(AP_CENTER, 13);
  const opt = { maxZoom: 19, maxNativeZoom: 18, attribution: '© 브이월드(국토교통부)' };
  apBase = L.tileLayer(tile('Base', 'png'), opt).addTo(apMap);
  apSat = L.tileLayer(tile('Satellite', 'jpeg'), opt); apHyb = L.tileLayer(tile('Hybrid', 'png'), { ...opt, maxNativeZoom: 18 });
  apCad = L.tileLayer.wms('https://api.vworld.kr/req/wms', { layers: 'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun', styles: 'lp_pa_cbnd_bubun_line,lp_pa_cbnd_bonbun_line', format: 'image/png', transparent: true, version: '1.3.0', key, domain: location.hostname, maxZoom: 19, opacity: .9 });
  apCad.addTo(apMap);
  // 브이월드 타일이 계속 실패하면(키·도메인 문제 등) 기본 지도로 대체
  [apBase, apSat].forEach(l => { l.on('tileload', () => { apTileOk++; }); l.on('tileerror', () => { apTileErr++; if (apTileErr >= 6 && !apTileOk && !apFallback) apMapFallback(); }); });
  apCluster = L.markerClusterGroup({ maxClusterRadius: 45, showCoverageOnHover: false }); apMap.addLayer(apCluster);
  apMap.on('click', () => { /* 지도 빈 곳 클릭: 아무 동작 없음 */ });
}
function apMapFallback(){
  apFallback = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(apMap);
  apFallback.bringToBack();
  $('apMnote').textContent = '⚠ 브이월드 지도를 불러오지 못해 기본 지도로 표시 중이에요 (인증키·도메인 등록 확인 필요).';
}
function apCaseState(c){
  if (c.archived_at) return 'arc';
  const props = apProps(c), reqs = apReqs(c), ch = reqs.find(r => r.firm_id === c.chosen_firm_id);
  if (ch && apReqSum(ch, props).mode !== 'none') return 'sel';
  return reqs.some(r => apReqSum(r, props).done) ? 'done' : 'wait';
}
function apMapRefresh(){
  if (!apMap || !apCluster) return;
  apCluster.clearLayers(); apMarkers = {};
  const withArc = $('apMarch').checked; let missing = 0, latest = null;
  apCases.forEach(c => {
    if (c.archived_at && !withArc) return;
    const props = apProps(c), st = apCaseState(c);
    props.forEach((p, i) => {
      if (p.lat === null || p.lat === undefined || p.lng === null || p.lng === undefined){ missing++; return; }
      const icon = L.divIcon({ className: 'apin-wrap', html: `<div class="apin s-${st}"><b>${props.length > 1 ? i + 1 : ''}</b></div>`, iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24] });
      const m = L.marker([p.lat, p.lng], { icon }).bindPopup(apPopupHtml(c, p, i, props.length, st));
      apCluster.addLayer(m); (apMarkers[c.id] = apMarkers[c.id] || []).push(m);
      if (!latest || String(c.request_date) > String(latest.c.request_date) || (c.request_date === latest.c.request_date && c.id > latest.c.id)) latest = { c, p };   // 의뢰일이 가장 최근인 기록
    });
  });
  const note = $('apMnote');
  if (!apFallback) note.textContent = missing ? `⚠ 좌표가 없는 물건 ${missing}개는 지도에 표시되지 않아요 (관리자 화면 → 지도 좌표 채우기)` : '';
  if (apMapFirst && latest){
    apMapFirst = false;
    apMap.setView([latest.p.lat, latest.p.lng], 15);   // 가장 최근 등록 위치부터
  }
  apMapPanelRender();
}
function apPopupHtml(c, p, i, n, st){
  return `<b>${esc(c.debtor_name)}</b> <span class="chip sc-${esc(c.scope)}">${esc(c.scope)}</span><br>${esc(p.address)}${n > 1 ? ` <span class="muted">(물건 ${n}개 중 ${i + 1}번)</span>` : ''}
    <br><span class="muted">${esc(p.kind)}${p.jimok ? ` · ${esc(p.jimok)}` : ''}${p.area ? ` · ${apM2Py(p.area)}` : ''}${p.owner ? ` · 소유자 ${esc(p.owner)}` : ''}</span>
    <br>${esc(apTypeText(c))} · ${esc(c.request_date)}<br><b>${esc(apCaseMoney(c))}</b> <span class="muted">· ${AP_STATE[st]}</span>
    <br><button class="btn small primary" data-apopen="${c.id}">상세 보기</button>`;
}
const apDist = (a, b, c2, d) => { const R = 6371000, t = Math.PI / 180, dLa = (c2 - a) * t, dLo = (d - b) * t, x = Math.sin(dLa / 2) ** 2 + Math.cos(a * t) * Math.cos(c2 * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const apDistText = (m) => m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`;
function apRecHtml(c, p, extra, cls){
  return `<div class="aprec ${cls || ''}" data-apopen="${c.id}" data-aplat="${p && p.lat !== null && p.lat !== undefined ? p.lat : ''}" data-aplng="${p && p.lng !== null && p.lng !== undefined ? p.lng : ''}">
    <div class="h"><span class="chip sc-${esc(c.scope)}">${esc(c.scope)}</span> ${esc(c.debtor_name)}${c.archived_at ? ' <span class="muted">📦</span>' : ''}</div>
    <div class="m">${p ? esc(p.address) : ''}${extra ? ` · <b>${esc(extra)}</b>` : ''}</div>
    <div class="m">${esc(c.request_date)} · ${esc(apTypeText(c))} · ${esc(nameOf(c.requester_email))}</div>
    <div class="w">${esc(apCaseMoney(c))}</div></div>`;
}
function apMapPanelRender(){
  const el = $('apMapPanel'), a = apMapLast;
  if (!a){
    const rec = [...apCases].sort((x, y) => String(y.request_date).localeCompare(String(x.request_date)) || String(y.created_at).localeCompare(String(x.created_at))).slice(0, 8);   // 의뢰일자 최신순 (과거 자료를 나중에 입력해도 최근 의뢰가 위)
    el.innerHTML = `<div style="font-weight:800;margin-bottom:6px">🔎 새 의뢰 전에 기존 기록부터 찾아보세요</div>
      <div class="muted" style="margin-bottom:12px;font-size:13px">위 검색창에 지번을 입력하면 그 위치로 이동하고, 같은 필지와 근처의 기존 감정 기록을 보여 드려요.</div>
      <div style="font-weight:800;margin:8px 0">최근 의뢰 기록 <span class="muted" style="font-weight:500">(의뢰일 순)</span></div>${rec.map(c => apRecHtml(c, apProps(c)[0], '')).join('') || '<div class="muted">아직 기록이 없어요.</div>'}`;
    return;
  }
  const r = +$('apMr').value, withArc = $('apMarch').checked;
  const same = apSameRecords(a.pnu, a.addr, null).filter(x => withArc || !x.c.archived_at);
  const sameIds = new Set(same.map(x => x.c.id + ':' + x.p.id));
  const near = [];
  if (a.lat !== null && a.lng !== null) apCases.forEach(c => { if (c.archived_at && !withArc) return; apProps(c).forEach(p => {
    if (p.lat === null || p.lat === undefined || sameIds.has(c.id + ':' + p.id)) return;
    const d = apDist(a.lat, a.lng, p.lat, p.lng); if (d <= r) near.push({ c, p, d }); }); });
  near.sort((x, y) => x.d - y.d);
  let h = `<div style="font-weight:800;font-size:15px;margin-bottom:2px">📍 ${esc(a.addr)}</div><div class="muted" style="margin-bottom:12px;font-size:12.5px">${a.lat === null ? '좌표를 가져오지 못해 지도 이동과 근처 검색은 되지 않았어요.' : `검색한 위치 · 반경 ${r >= 1000 ? r / 1000 + 'km' : r + 'm'} 기준`}</div>`;
  if (same.length) h += `<div style="font-weight:800;margin:6px 0">✅ 이 필지 기록 ${same.length}건</div>` + same.map(x => apRecHtml(x.c, x.p, '', 'same')).join('');
  else h += `<div class="apnew"><div style="font-weight:800;margin-bottom:4px">🆕 신규 — 이 필지의 기록이 없어요</div>${apCan() ? '<button class="btn primary" data-apnew="1">＋ 이 주소로 감정평가 의뢰</button>' : '<div class="muted" style="font-size:12.5px">의뢰 등록은 감정평가 권한이 있는 담당자가 할 수 있어요.</div>'}</div>`;
  if (near.length) h += `<div style="font-weight:800;margin:12px 0 6px">📌 근처 기록 ${near.length}건 <span class="muted" style="font-weight:500">(가까운 순)</span></div>` + near.slice(0, 30).map(x => apRecHtml(x.c, x.p, apDistText(x.d))).join('') + (near.length > 30 ? `<div class="muted">… 외 ${near.length - 30}건</div>` : '');
  else if (same.length === 0) h += `<div class="muted" style="margin-top:6px">반경 ${r >= 1000 ? r / 1000 + 'km' : r + 'm'} 안에 다른 기록도 없어요.</div>`;
  if (same.length && apCan()) h += `<div style="margin-top:10px"><button class="btn small" data-apnew="1">그래도 새로 의뢰하기</button></div>`;
  el.innerHTML = h;
}
function apMapLocate(a){
  apMapLast = a;
  if (apTemp){ apMap.removeLayer(apTemp); apTemp = null; }
  if (a.lat !== null && a.lng !== null){
    apTemp = L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'apin-wrap', html: '<div class="apq"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000 }).addTo(apMap);
    apMap.setView([a.lat, a.lng], 17);
  }
  apMapPanelRender();
  $('apMapPanel').scrollTop = 0;
}
async function apMapSearch(){
  const q = $('apMq').value.trim(), res = $('apMres');
  if (q.length < 2) return alert('검색어를 두 글자 이상 입력해주세요.');
  res.style.display = 'block'; res.innerHTML = '<div class="it" style="cursor:default">검색 중…</div>';
  const { items, raw } = await apSearchAddr(q);
  if (!items.length){
    res.innerHTML = `<div class="it" style="cursor:default;color:var(--danger)">검색 결과가 없어요. 동·리 이름과 번지를 함께 입력해보세요.</div>
      <details style="padding:6px 12px"><summary class="muted" style="cursor:pointer;font-size:12px">🔧 응답 원본 보기</summary><pre style="white-space:pre-wrap;font-size:11px;max-height:160px;overflow:auto">${esc(JSON.stringify(raw, null, 1)).slice(0, 2500)}</pre></details>`;
    return;
  }
  res.innerHTML = items.map(it => `<div class="it" data-addr="${esc(it.addr)}" data-pnu="${esc(it.pnu)}" data-lat="${it.lat ?? ''}" data-lng="${it.lng ?? ''}">${esc(it.addr)}${it.road ? `<small>${esc(it.road)}</small>` : ''}</div>`).join('');
}
function apMapWire(){
  $('apMgo').onclick = apMapSearch;
  $('apMq').addEventListener('keydown', (e) => { if (e.key === 'Enter'){ e.preventDefault(); apMapSearch(); } });
  $('apMres').addEventListener('click', (e) => {
    const it = e.target.closest('.it[data-addr]'); if (!it) return;
    $('apMres').style.display = 'none'; $('apMq').value = it.dataset.addr;
    if (!apMap) return;
    apMapLocate({ addr: it.dataset.addr, pnu: it.dataset.pnu || '', lat: apCoord(it.dataset.lat), lng: apCoord(it.dataset.lng) });
  });
  $('apMr').onchange = apMapPanelRender;
  $('apMarch').onchange = apMapRefresh;
  $('apMcad').onchange = () => { if (!apMap) return; $('apMcad').checked ? apCad.addTo(apMap) : apMap.removeLayer(apCad); };
  $('apMlayer').onclick = (e) => {
    const b = e.target.closest('[data-l]'); if (!b || !apMap) return;
    document.querySelectorAll('#apMlayer button').forEach(x => x.classList.toggle('on', x === b));
    if (b.dataset.l === 'sat'){ apMap.removeLayer(apBase); apSat.addTo(apMap); apHyb.addTo(apMap); apSat.bringToBack(); } else { apMap.removeLayer(apSat); apMap.removeLayer(apHyb); apBase.addTo(apMap); apBase.bringToBack(); }
    if (apFallback) apFallback.bringToBack();
  };
  $('apMapPanel').addEventListener('click', (e) => {
    if (e.target.closest('[data-apnew]') && apMapLast) return apOpenForm(null, apMapLast);
    const r = e.target.closest('[data-apopen]'); if (!r) return;
    const lat = apCoord(r.dataset.aplat), lng = apCoord(r.dataset.aplng);
    if (lat !== null && lng !== null && apMap) apMap.setView([lat, lng], Math.max(apMap.getZoom(), 17));
    apOpenDetail(+r.dataset.apopen);
  });
  $('apMapEl').addEventListener('click', (e) => { const b = e.target.closest('[data-apopen]'); if (b) apOpenDetail(+b.dataset.apopen); });
  document.addEventListener('click', (e) => { if (!e.target.closest('#apMres') && !e.target.closest('#apMq') && !e.target.closest('#apMgo')) { const r = $('apMres'); if (r) r.style.display = 'none'; } });
}
async function apShowOnMap(c){
  apCloseDetail(); apSetMain('map');
  await apMapEnsure();
  const ms = apMarkers[c.id];
  if (ms && ms.length){
    apMap.setView(ms[0].getLatLng(), 17);
    apCluster.zoomToShowLayer(ms[0], () => ms[0].openPopup());
  } else toast('이 의뢰의 물건에는 좌표가 없어 지도에 표시할 수 없어요');
}

// ---------- 관리자: 지도 좌표 채우기 ----------
function apRenderGeo(){
  const box = $('aGeo'); if (!box) return;
  const miss = apCases.flatMap(c => apProps(c)).filter(p => p.lat === null || p.lat === undefined);
  box.innerHTML = `<div style="font-size:14px">좌표가 없는 물건: <b>${miss.length}개</b> <span class="muted">(지도에 표시되려면 좌표가 필요해요. 새로 등록하는 물건은 자동으로 저장돼요)</span></div>
    <button class="btn primary small" id="aGeoRun" style="margin-top:8px" ${miss.length ? '' : 'disabled'}>📍 좌표 채우기</button> <span id="aGeoMsg" class="muted" style="margin-left:8px"></span>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('#aGeoRun'); if (!b) return;
  const miss = apCases.flatMap(c => apProps(c)).filter(p => p.lat === null || p.lat === undefined);
  b.disabled = true; let done = 0, fail = 0;
  for (const p of miss){
    $('aGeoMsg').textContent = `처리 중… ${done + fail}/${miss.length}`;
    const { items } = await apSearchAddr(p.address);
    const hit = items.find(x => x.pnu && p.pnu && x.pnu === p.pnu && x.lat !== null) || items.find(x => x.lat !== null);
    if (hit){ const { error } = await sb.from('appraisal_properties').update({ lat: hit.lat, lng: hit.lng, pnu: p.pnu || hit.pnu || null }).eq('id', p.id); if (error) fail++; else done++; } else fail++;
    await new Promise(r => setTimeout(r, 250));
  }
  $('aGeoMsg').textContent = `완료: ${done}개 저장, ${fail}개 실패`;
  await loadAppraisal(); b.disabled = false;
});


// ---------- 평가기관별 '물건 묶기' (가격을 한 번에 불러준 경우) ----------
let apBundleCtx = null;
function apBundleOpen(cid, rid){ apBundleCtx = { cid, rid }; apBundleRender(); $('apBundleOv').style.display = 'block'; }
function apBundleClose(){ $('apBundleOv').style.display = 'none'; apBundleCtx = null; }
function apBundleRender(){
  const c = apCases.find(x => x.id === apBundleCtx.cid), req = c && c.appraisal_requests.find(x => x.id === apBundleCtx.rid);
  if (!c || !req){ apBundleClose(); return; }
  const props = apProps(c), units = apUnits(props, req.bundles), inB = new Set(units.filter(u => u.group).flatMap(u => u.members.map(m => m.id)));
  const nm = apFirmName(req.firm_id);
  $('apBundlePanel').innerHTML = `<div class="ph"><h2>🔗 물건 묶기 · ${esc(nm)}</h2><button class="x" data-bn="close" aria-label="닫기">✕</button></div>
    <div class="muted" style="margin:6px 0 12px;font-size:13px">${esc(nm)}에서 여러 물건의 가격을 <b>한 번에</b> 불러줬다면 그 물건들을 묶으세요. 묶은 물건은 가격표에서 한 칸으로 입력해요. 다른 평가기관에는 영향이 없어요.</div>
    ${units.filter(u => u.group).length ? `<div style="font-weight:800;margin-bottom:6px">현재 묶음</div>${units.filter(u => u.group).map(u => `<div class="aprec" style="cursor:default;display:flex;align-items:center;gap:10px"><div style="flex:1"><b>🔗 ${esc(apNos(u))}번 일괄</b><div class="m">${u.members.map(m => esc(m.address)).join(' / ')}</div></div><button class="btn small danger" data-bn="unbind" data-i="${u.bi}">풀기</button></div>`).join('')}` : '<div class="muted" style="margin-bottom:8px">아직 묶은 물건이 없어요.</div>'}
    <div style="font-weight:800;margin:14px 0 6px">새로 묶기 <span class="muted" style="font-weight:500">(2개 이상 체크)</span></div>
    <div class="checks" style="flex-direction:column;align-items:flex-start;gap:2px">${props.map((p, i) => `<label ${inB.has(p.id) ? 'style="opacity:.45"' : ''}><input type="checkbox" class="bnchk" value="${p.id}" ${inB.has(p.id) ? 'disabled' : ''}/> ${i + 1}. ${esc(p.address)} <span class="muted">${esc(p.kind)}${p.area ? ` · ${apM2Py(p.area)}` : ''}</span></label>`).join('')}</div>
    <div class="acts" style="margin-top:16px"><button class="btn primary" data-bn="bind" style="min-height:44px">선택한 물건 묶기</button><button class="btn" data-bn="close" style="min-height:44px">닫기</button></div>`;
}
async function apBundleSave(c, req, bundles, clearIds){
  const hasPrice = (req.appraisal_prices || []).some(pr => clearIds.includes(pr.property_id));
  if (hasPrice && !confirm('묶음이 바뀌면 이 평가기관에 입력된 관련 물건의 가격이 지워져요. 계속할까요?')) return false;
  let err = (await sb.from('appraisal_requests').update({ bundles }).eq('id', req.id)).error;
  if (!err && hasPrice) err = (await sb.from('appraisal_prices').delete().eq('request_id', req.id).in('property_id', clearIds)).error;
  if (err){ alert(err.message); return false; }
  return true;
}
$('apBundlePanel').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-bn]'); if (!b || !apBundleCtx) return;
  if (b.dataset.bn === 'close') return apBundleClose();
  const c = apCases.find(x => x.id === apBundleCtx.cid), req = c && c.appraisal_requests.find(x => x.id === apBundleCtx.rid); if (!req) return;
  const cur = (req.bundles || []).map(x => [...x]);
  if (b.dataset.bn === 'bind'){
    const ids = [...document.querySelectorAll('#apBundlePanel .bnchk:checked')].map(i => +i.value);
    if (ids.length < 2) return alert('묶을 물건을 2개 이상 체크해주세요.');
    const order = apProps(c).map(p => p.id); ids.sort((x, y) => order.indexOf(x) - order.indexOf(y));
    if (!await apBundleSave(c, req, [...cur, ids], ids)) return;
  } else if (b.dataset.bn === 'unbind'){
    const i = +b.dataset.i, units = apUnits(apProps(c), req.bundles), u = units.find(x => x.group && x.bi === i); if (!u) return;
    const left = cur.filter((_, k) => k !== i);
    if (!await apBundleSave(c, req, left, u.members.map(m => m.id))) return;
  }
  await loadAppraisal(); if (apBundleCtx) apBundleRender();
});
