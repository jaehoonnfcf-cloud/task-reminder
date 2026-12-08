// 현황판 — 연체율 변동사항. 연체율이 전 영업일보다 바뀐 날, 어떤 채권 때문에 바뀌었는지 기록한다.
//  · 증가 = 새로 연체된 채권, 감소 = 연체가 해소된 채권. 여신잔액(분모)만 바뀐 날은 채무자 없이 '여신잔액 변동(분모)'.
//  · 실적 입력에서 연체율이 바뀐 채로 저장하면 이 입력창이 이어서 열린다(나중에 기록해도 됨).
//  · 현황판 연체율 탭 아래에 최근 변동일별 기록 목록 — 미기록인 날은 ⚠ 표시.
//  · 사후관리 채권(debt_cases)에서 고르면 채무자·본점/지점·연체 원금이 채워지고, 해소 시 종결 처리도 함께 할 수 있다.
// perf.js(perfRows, pfMd, pfDow, pfNm, pfSg, renderPerf, loadPerf …)와 index.html 전역(sb, $, esc, me, canPerf, toast)을 쓴다.

let dqRows = [], dqDate = null, dqDir = 'up', dqEditId = null;

const DQ_REASONS = {
  up: ['신규 연체', '재연체', '기한이익상실', '여신잔액 변동(분모)', '기타'],
  down: ['전액 상환', '일부 상환', '연체 해소(정상화)', '매각', '상각', '경·공매 배당', '여신잔액 변동(분모)', '기타'],
};
const DQ_NODEBTOR = '여신잔액 변동(분모)';                       // 채무자 없이 남기는 사유
const DQ_CLOSE = ['전액 상환', '매각', '상각', '경·공매 배당'];    // 사후관리 채권 종결을 함께 제안하는 사유
const dqWon = (n) => (n === null || n === undefined || n === '') ? '-' : typeof dbWon === 'function' ? dbWon(n) : Number(n).toLocaleString('ko-KR') + '원';
const dqNum = (s) => { const d = String(s ?? '').replace(/[^0-9]/g, ''); return d ? Number(d) : null; };
const dqOf = (d) => dqRows.filter(x => x.base_date === d);

// 그 날짜와 직전 입력일의 연체율·여신 비교 (rows 는 perfRows: 날짜 오름차순)
function dqDelta(d){
  const i = perfRows.findIndex(r => r.base_date === d); if (i < 0) return null;
  const r = perfRows[i], p = i > 0 ? perfRows[i - 1] : null; if (!p) return { r, p: null, dv: null };
  const dv = Math.round((Number(r.delinq) - Number(p.delinq)) * 100) / 100;
  // 연체채권 추정(백만원) = 연체율 × 여신잔액. 연체율이 소수 둘째 자리로 반올림돼 있어 ±(0.005% × 여신) 정도 오차가 있다
  const lo = (x) => Number(x.loan_hq) + Number(x.loan_br), est = (x) => Number(x.delinq) / 100 * lo(x);
  // 두 날의 연체율이 각각 ±0.005%p 반올림돼 있으므로, 추정 연체채권 변동이 그 오차(tol) 안이면 연체채권은 그대로이고
  // 여신잔액(분모)만 바뀐 것 — 대출 취급·상환으로 여신이 늘거나 줄어 생기는 0.01%p 안팎의 움직임이 여기에 해당한다.
  const estD = est(r) - est(p), tol = 0.005 / 100 * (lo(r) + lo(p));
  return { r, p, dv, estD, tol, dLoan: lo(r) - lo(p), real: !!dv && Math.abs(estD) > tol };
}
const dqChanged = (d) => { const x = dqDelta(d); return !!(x && x.dv); };   // 연체율 숫자가 바뀐 날
const dqNeeds = (d) => { const x = dqDelta(d); return !!(x && x.real); };   // 연체채권 자체가 바뀌어 사유 기록이 필요한 날

async function loadDq(){
  const { data, error } = await sb.from('delinq_changes').select('*').order('base_date', { ascending: false }).order('id').limit(1000);
  if (error){ console.warn('연체율 변동사항 불러오기 실패', error.message); dqRows = []; return; }
  dqRows = data || [];
  if (dqDate && $('pfOvDq') && $('pfOvDq').style.display === 'block') dqRender();
}

(function(){
  const st = document.createElement('style');
  st.textContent = `
  .dqsum{ background:#fff6ec; border-radius:18px; padding:14px 16px; margin-top:6px; font-size:13.5px; line-height:1.6; }
  .dqsum .big{ font-size:20px; font-weight:800; letter-spacing:-.03em; } .dqsum .gd{ color:#0a7a2a; font-weight:800; } .dqsum .bd{ color:#c23030; font-weight:800; } .dqsum .fl{ color:var(--muted); font-weight:700; }
  .dqsum .mt{ color:#5a6172; font-size:12.5px; }
  .dqseg{ display:inline-flex; background:#eef0f6; border-radius:99px; padding:3px; gap:2px; flex-wrap:wrap; }
  .dqseg button{ border:0; background:transparent; padding:7px 14px; border-radius:99px; font-size:13px; font-weight:800; color:#6a7185; cursor:pointer; }
  .dqseg button.on{ background:#fff; box-shadow:0 1px 3px rgba(20,24,40,.12); } .dqseg button.on.up{ color:#c23030; } .dqseg button.on.down{ color:#0a7a2a; } .dqseg button.on.n{ color:var(--accent); }
  .dqlist{ display:flex; flex-direction:column; gap:6px; margin-top:8px; }
  .dqit{ display:flex; align-items:flex-start; gap:10px; background:#f6f7fb; border-radius:14px; padding:9px 12px; font-size:13.5px; }
  .dqit.up{ background:#fff1f0; } .dqit.down{ background:#ecf8f0; } .dqit.ed{ outline:2px solid var(--accent); }
  .dqit .ic{ font-size:15px; line-height:1.4; } .dqit .bd2{ flex:1; min-width:0; } .dqit .nm{ font-weight:800; } .dqit .rs{ color:#5a6172; font-weight:700; } .dqit .am{ font-weight:800; white-space:nowrap; }
  .dqit .mm{ color:#5a6172; font-size:12.5px; margin-top:2px; word-break:break-all; } .dqit .ac{ display:flex; gap:4px; flex:none; }
  .dqit .ac button{ border:0; background:#fff; border-radius:8px; padding:4px 8px; font-size:12px; font-weight:700; cursor:pointer; color:#44546f; }
  .dqform{ background:#fafbfd; border:1px solid #e8ebf3; border-radius:18px; padding:14px 16px; margin-top:14px; }
  .dqform .row2{ display:grid; grid-template-columns:1fr 1fr; gap:4px 14px; } @media (max-width:560px){ .dqform .row2{ grid-template-columns:1fr; } }
  .dqform .amt{ text-align:right; font-weight:700; }
  .dqchk{ display:flex; align-items:center; gap:8px; margin-top:10px; font-size:13px; font-weight:700; color:#44546f; } .dqchk input{ -webkit-appearance:checkbox; appearance:auto; width:18px; height:18px; min-height:0; padding:0; margin:0; flex:none; accent-color:var(--accent); }
  /* 현황판 연체율 탭 아래 기록 목록 */
  .pfdq{ margin-top:14px; background:#faf8f3; border-radius:18px; padding:14px 16px; }
  .pfdq-h{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; } .pfdq-h b{ font-size:15px; } .pfdq-h .sp{ flex:1; }
  .pfdq-d{ border-top:1px solid #eef0f5; padding:10px 0 8px; } .pfdq-d:first-of-type{ border-top:0; }
  .pfdq-d.sel{ background:#fff1dc; margin:0 -16px; padding:10px 16px 8px; }
  .pfdq-dh{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:13.5px; } .pfdq-dh .dt{ font-weight:800; cursor:pointer; } .pfdq-dh .sp{ flex:1; }
  .pfdq-dh .gd{ color:#0a7a2a; font-weight:800; } .pfdq-dh .bd{ color:#c23030; font-weight:800; } .pfdq-dh .fl{ color:var(--muted); font-weight:700; }
  .pfdq-miss{ color:#b42318; background:#fdecec; border-radius:99px; padding:2px 9px; font-size:12px; font-weight:800; }
  .pfdq-den{ color:#5a6172; background:#eceff5; border-radius:99px; padding:2px 9px; font-size:12px; font-weight:700; }
  .pfdq-last{ font-size:12px; color:#5a6172; text-align:right; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .pfdq-last .bd{ color:#c23030; font-weight:800; }
  .pfdq-ok{ color:#0a7a2a; background:#e4f6ea; border-radius:99px; padding:2px 9px; font-size:12px; font-weight:800; }
  .pfdq-e{ font-size:13px; color:#44546f; margin-top:4px; padding-left:2px; line-height:1.5; } .pfdq-e b{ color:var(--ink); }
  .pfdq-e .mm{ color:var(--muted); }
  .pfdq-empty{ color:var(--muted); font-size:13px; padding:8px 0 2px; }`;
  document.head.appendChild(st);
  const d = document.createElement('div');
  d.innerHTML = `<div class="ov" id="pfOvDq"><div class="panel" style="max-width:600px" id="pfDqPanel"></div></div>`;
  document.body.appendChild(d);
  $('pfOvDq').addEventListener('click', (e) => { if (e.target === $('pfOvDq')) dqClose(); });
  $('pfDqPanel').addEventListener('click', dqClick);
  $('pfDqPanel').addEventListener('change', dqChange);
})();

// ---------- 입력창 ----------
function dqOpen(date, opts = {}){
  dqDate = date; dqEditId = null;
  const x = dqDelta(date); dqDir = x && x.dv < 0 ? 'down' : 'up';
  dqRender(opts);
  $('pfOvDq').style.display = 'block'; document.body.style.overflow = 'hidden';
}
function dqClose(){ $('pfOvDq').style.display = 'none'; document.body.style.overflow = ''; dqDate = null; dqEditId = null; }

function dqSumHtml(d, list){
  const x = dqDelta(d); if (!x) return '';
  const md = (iso) => `${pfMd(iso)}(${pfDow(iso)})`;
  let h = `<div class="big">${md(d)} ${pfNm(x.r.delinq, 2)}%`;
  if (!x.p) return h + `</div><div class="mt">직전 입력일이 없어 비교할 수 없어요.</div>`;
  const cls = x.dv > 0 ? 'bd' : x.dv < 0 ? 'gd' : 'fl';
  h += ` <span class="${cls}">${x.dv === 0 ? '변동 없음' : `${pfSg(x.dv, '%p', 2)} ${x.dv > 0 ? '증가' : '감소'}`}</span></div>
    <div class="mt">직전 ${md(x.p.base_date)} ${pfNm(x.p.delinq, 2)}% · 여신잔액 ${x.dLoan === 0 ? '변동 없음' : pfSg(Math.round(x.dLoan / 100), '억원')}</div>
    <div class="mt">연체채권 추정 변동 <b>약 ${pfSg(Math.round(x.estD / 10) / 10, '억원', 1)}</b> <span style="opacity:.8">(연체율×여신잔액, 반올림 탓에 ±${pfNm(x.tol / 100, 1)}억원 오차)</span></div>${x.dv && !x.real ? `<div class="mt" style="margin-top:4px">💡 연체채권은 거의 그대로이고 <b>여신잔액 변동(분모)</b>으로 움직인 것으로 보여요 — 기록하지 않아도 돼요.</div>` : ''}`;
  const amt = (dir) => list.filter(e => e.direction === dir && e.amount !== null).reduce((s, e) => s + Number(e.amount), 0);
  if (list.length){
    const net = (amt('up') - amt('down')) / 1e8, gap = net - x.estD / 100, ok = Math.abs(gap) <= Math.max(x.tol / 100, 0.1);
    h += `<div class="mt">기록 합계 증가 <b class="bd">${dqWon(amt('up'))}</b> · 감소 <b class="gd">${dqWon(amt('down'))}</b> → 순 <b>${pfSg(Math.round(net * 10) / 10, '억원', 1)}</b>
      ${ok ? '<span class="gd">✓ 추정과 비슷해요</span>' : `<span class="bd">추정과 ${pfNm(Math.abs(gap), 1)}억원 차이 — 빠진 채권이 없는지 확인해 주세요</span>`}</div>`;
  }
  return h;
}
function dqItemHtml(e, ro){
  const ic = e.direction === 'up' ? '📈' : '📉';
  return `<div class="dqit ${e.direction} ${e.id === dqEditId ? 'ed' : ''}"><span class="ic">${ic}</span><div class="bd2">
      <div>${e.scope ? `<span class="chip sc-${esc(e.scope)}">${esc(e.scope)}</span> ` : ''}<span class="nm">${esc(e.debtor_name || '채무자 없음')}</span> · <span class="rs">${esc(e.reason)}</span>${e.case_id ? ' <span title="사후관리 채권과 연결됨">🔗</span>' : ''}</div>
      ${e.memo ? `<div class="mm">${esc(e.memo)}</div>` : ''}</div>
    <span class="am">${e.amount === null ? '' : (e.direction === 'up' ? '+' : '▲') + dqWon(e.amount)}</span>
    ${ro ? '' : `<span class="ac"><button data-q="edit" data-id="${e.id}">수정</button><button data-q="del" data-id="${e.id}">삭제</button></span>`}</div>`;
}
function dqCaseOpts(){
  const cs = typeof debtCases !== 'undefined' ? debtCases : [];   // 종결 채권도 아래 묶음에 — 해소하면서 종결한 채권의 기록을 고칠 때 연결이 풀리지 않게
  const act = cs.filter(c => c.status !== '종결'), end = cs.filter(c => c.status === '종결');
  const o = (c) => `<option value="${c.id}">[${esc(c.scope)}] ${esc(c.debtor_name)}${c.principal !== null ? ' · ' + esc(dqWon(c.principal)) : ''}${c.status === '종결' ? ' (종결)' : ''}</option>`;
  return `<option value="">— 직접 입력 —</option>${act.length ? `<optgroup label="관리 중">${act.map(o).join('')}</optgroup>` : ''}${end.length ? `<optgroup label="종결">${end.map(o).join('')}</optgroup>` : ''}`;
}
function dqRender(opts = {}){
  const d = dqDate; if (!d) return;
  const list = dqOf(d), ro = !canPerf(), x = dqDelta(d), ed = dqEditId ? list.find(e => e.id === dqEditId) : null;
  if (ed) dqDir = ed.direction;
  const empty = !list.length && x && x.real;
  $('pfDqPanel').innerHTML = `<div class="ph"><h2>📝 연체율 변동사항</h2><button class="x" data-q="close">✕</button></div>
    ${opts.fromSave && x && x.real ? `<div class="pfsub" style="margin-bottom:4px">실적을 저장했어요. 연체율이 바뀌었으니 <b>어떤 채권 때문인지</b> 남겨 주세요.</div>` : ''}
    <div class="dqsum">${dqSumHtml(d, list)}</div>
    <div class="pfsub" style="margin-top:14px;font-weight:800;color:#44546f">기록된 변동사항 ${list.length ? list.length + '건' : ''}</div>
    <div class="dqlist">${list.length ? list.map(e => dqItemHtml(e, ro)).join('') : `<div class="pfdq-empty">아직 기록이 없어요.</div>`}</div>
    ${ro ? '' : `<div class="dqform">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:14px">${ed ? '✏️ 수정' : '＋ 변동 추가'}</b>
        <span class="dqseg"><button data-q="dir" data-v="up" class="up ${dqDir === 'up' ? 'on' : ''}">📈 증가 · 새로 연체</button><button data-q="dir" data-v="down" class="down ${dqDir === 'down' ? 'on' : ''}">📉 감소 · 연체 해소</button></span></div>
      <label>사후관리 채권에서 고르기 <span class="muted" style="font-weight:500">(선택 — 고르면 아래가 채워져요)</span></label><select id="dqCase">${dqCaseOpts()}</select>
      <div class="row2"><div><label>채무자명</label><input id="dqName" maxlength="100" placeholder="예: 홍길동" /></div>
        <div><label>본점 / 지점</label><span class="dqseg" id="dqScope"><button data-q="scope" data-v="본점">본점</button><button data-q="scope" data-v="지점">지점</button><button data-q="scope" data-v="" class="n">구분 안 함</button></span></div>
        <div><label>${dqDir === 'up' ? '연체 원금' : '해소 금액'} (원)</label><input id="dqAmt" class="amt" inputmode="numeric" placeholder="예: 120,000,000" /></div>
        <div><label>사유</label><select id="dqReason">${DQ_REASONS[dqDir].map(r => `<option>${esc(r)}</option>`).join('')}</select></div></div>
      <label>메모 <span class="muted" style="font-weight:500">(선택, 300자)</span></label><input id="dqMemo" maxlength="300" placeholder="${dqDir === 'up' ? '예: 11월분 이자 미납, 담당 김OO 연락 중' : '예: 12/7 원리금 전액 입금'}" />
      <label class="dqchk" id="dqCloseWrap" style="display:none"><input type="checkbox" id="dqCloseCase" /> 사후관리 채권도 <b>종결</b> 처리하기</label>
      <div class="acts" style="margin-top:14px"><button class="btn primary" data-q="save" style="min-height:42px;padding:6px 22px">${ed ? '수정 저장' : '＋ 추가'}</button>${ed ? '<button class="btn" data-q="cancel" style="min-height:42px">수정 취소</button>' : ''}</div></div>`}
    <div class="acts" style="margin-top:18px;justify-content:flex-end"><button class="btn" data-q="close" style="min-height:44px;padding:8px 26px">${empty && !ro ? '나중에 기록할게요' : '닫기'}</button></div>`;
  if (ro) return;
  const sc = ed ? (ed.scope || '') : '본점';
  dqSetScope(sc);
  if (ed){
    $('dqCase').value = ed.case_id ? String(ed.case_id) : '';
    $('dqName').value = ed.debtor_name || ''; $('dqAmt').value = ed.amount === null ? '' : Number(ed.amount).toLocaleString('ko-KR');
    if (!DQ_REASONS[dqDir].includes(ed.reason)) $('dqReason').insertAdjacentHTML('beforeend', `<option>${esc(ed.reason)}</option>`);
    $('dqReason').value = ed.reason; $('dqMemo').value = ed.memo || '';
  }
  $('dqAmt').oninput = () => { const n = dqNum($('dqAmt').value); $('dqAmt').value = n === null ? '' : n.toLocaleString('ko-KR'); };
  dqSyncClose();
}
function dqSetScope(v){ document.querySelectorAll('#dqScope button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); $('dqScope').dataset.v = v; }
function dqSyncClose(){
  const w = $('dqCloseWrap'); if (!w) return;
  const id = $('dqCase').value, c = id && typeof debtCases !== 'undefined' ? debtCases.find(x => String(x.id) === id) : null;
  const show = dqDir === 'down' && c && c.status !== '종결' && typeof debtCan === 'function' && debtCan() && DQ_CLOSE.includes($('dqReason').value);
  w.style.display = show ? '' : 'none'; if (!show) $('dqCloseCase').checked = false;
  $('dqName').placeholder = $('dqReason').value === DQ_NODEBTOR ? '비워도 돼요' : '예: 홍길동';
}
function dqChange(ev){
  if (ev.target.id === 'dqCase'){
    const c = (typeof debtCases !== 'undefined' ? debtCases : []).find(x => String(x.id) === ev.target.value);
    if (c){ $('dqName').value = c.debtor_name; dqSetScope(c.scope || ''); if (c.principal !== null) $('dqAmt').value = Number(c.principal).toLocaleString('ko-KR'); }
  }
  if (ev.target.id === 'dqCase' || ev.target.id === 'dqReason') dqSyncClose();
}
async function dqClick(ev){
  const b = ev.target.closest('[data-q]'); if (!b) return;
  const a = b.dataset.q;
  if (a === 'close') return dqClose();
  if (a === 'dir'){ if (dqDir === b.dataset.v) return; dqDir = b.dataset.v; dqEditId = null; return dqRender(); }
  if (a === 'scope') return dqSetScope(b.dataset.v);
  if (a === 'edit'){ dqEditId = Number(b.dataset.id); dqRender(); setTimeout(() => { try { $('dqName').focus(); } catch (x) {} }, 30); return; }
  if (a === 'cancel'){ dqEditId = null; return dqRender(); }
  if (a === 'del'){
    const e = dqRows.find(x => x.id === Number(b.dataset.id)); if (!e) return;
    if (!confirm(`${e.debtor_name || e.reason} 기록을 삭제할까요?`)) return;
    const { error } = await sb.from('delinq_changes').delete().eq('id', e.id);
    if (error) return alert(error.message);
    if (dqEditId === e.id) dqEditId = null;
    toast('삭제했어요'); await loadDq(); dqRender(); if (typeof renderPerf === 'function') renderPerf(); return;
  }
  if (a === 'save'){
    const reason = $('dqReason').value, name = $('dqName').value.trim(), caseId = $('dqCase').value ? Number($('dqCase').value) : null;
    if (!name && reason !== DQ_NODEBTOR) return alert(`채무자명을 입력해주세요. (여신잔액만 바뀐 경우는 사유를 '${DQ_NODEBTOR}'로 골라주세요)`);
    const row = { base_date: dqDate, direction: dqDir, scope: $('dqScope').dataset.v || null, debtor_name: name || null, case_id: caseId,
      amount: dqNum($('dqAmt').value), reason, memo: $('dqMemo').value.trim() || null, updated_at: new Date().toISOString() };
    const closeCase = $('dqCloseCase').checked && caseId;
    b.disabled = true;
    const { error } = dqEditId ? await sb.from('delinq_changes').update(row).eq('id', dqEditId) : await sb.from('delinq_changes').insert({ ...row, created_by: me });
    if (!error && closeCase){
      const r2 = await sb.from('debt_cases').update({ status: '종결', closed_at: new Date().toISOString(), next_action_date: null, next_action_note: null }).eq('id', caseId);
      if (r2.error) alert('변동사항은 저장했지만 사후관리 종결 처리는 실패했어요: ' + r2.error.message);
      else if (typeof loadDebt === 'function') loadDebt();
    }
    b.disabled = false;
    if (error) return alert(error.message);
    toast(dqEditId ? '✏️ 수정했어요' : `📝 ${dqDir === 'up' ? '증가' : '감소'} 사유를 기록했어요${closeCase ? ' · 사후관리 종결' : ''}`);
    dqEditId = null; await loadDq(); dqRender(); if (typeof renderPerf === 'function') renderPerf();
  }
}

// 실적 저장 직후: 연체율이 바뀌었으면 변동사항 입력창을 이어서 연다
function dqAfterSave(date){ if (canPerf() && dqNeeds(date)) dqOpen(date, { fromSave: true }); }   // 분모 효과뿐인 날은 열지 않는다

// ---------- 현황판: 연체율 탭 아래 기록 목록 ----------
// 최근 20영업일 중 연체율이 바뀐 날(또는 기록이 있는 날)을 최신순으로. 선택한 기준일은 강조.
function pfDqHtml(m, adm){
  const days = [...m.rows].reverse().map(p => p.d).filter(d => dqChanged(d) || dqOf(d).length);
  const miss = days.filter(d => dqNeeds(d) && !dqOf(d).length).length;
  const day = (d) => {
    const x = dqDelta(d), list = dqOf(d), cls = !x || !x.dv ? 'fl' : x.dv > 0 ? 'bd' : 'gd';
    const items = list.map(e => `<div class="pfdq-e">${e.direction === 'up' ? '📈' : '📉'} ${e.scope ? `[${esc(e.scope)}] ` : ''}<b>${esc(e.debtor_name || '채무자 없음')}</b> · ${esc(e.reason)}${e.amount !== null ? ` · <b>${e.direction === 'up' ? '+' : '▲'}${esc(dqWon(e.amount))}</b>` : ''}${e.memo ? ` <span class="mm">— ${esc(e.memo)}</span>` : ''}</div>`).join('');
    return `<div class="pfdq-d ${d === perfSel ? 'sel' : ''}"><div class="pfdq-dh"><span class="dt" data-pf="dqsel" data-d="${d}" title="이 날짜로 이동">${pfMd(d).replace(' ', '')}(${pfDow(d)})</span>
      <span>${x ? pfNm(x.r.delinq, 2) + '%' : ''}</span>${x && x.dv !== null ? `<span class="${cls}">${x.dv === 0 ? '±0' : pfSg(x.dv, '%p', 2)}</span>` : ''}
      ${list.length ? `<span class="pfdq-ok">기록 ${list.length}건</span>` : x && x.real ? `<span class="pfdq-miss">⚠ 변동사유 미기록</span>` : `<span class="pfdq-den" title="연체채권 추정 변동 ${pfSg(Math.round(x.estD), '백만원')} — 반올림 오차 범위 안">여신잔액 변동(분모) · 기록 불필요</span>`}<span class="sp"></span>
      <button class="btn small" data-pf="dq" data-d="${d}" style="min-height:28px;padding:2px 11px;font-size:12px">${adm ? (list.length ? '수정·추가' : x && x.real ? '기록하기' : '자세히') : '자세히'}</button></div>${items}</div>`;
  };
  return `<div class="pfdq"><div class="pfdq-h"><b>📝 연체율 주요 변동사항</b><span class="pfsub">최근 ${m.rows.length}영업일 중 변동일 · 여신잔액(분모)만 바뀐 날은 기록 불필요</span>${miss ? `<span class="pfdq-miss">미기록 ${miss}일</span>` : ''}<span class="sp"></span>
      ${adm && perfSel ? `<button class="btn small" data-pf="dq" data-d="${perfSel}">＋ ${pfMd(perfSel).replace(' ', '')} 기록</button>` : ''}</div>
    ${days.length ? days.map(day).join('') : `<div class="pfdq-empty">최근 ${m.rows.length}영업일 동안 연체율 변동이 없어요.</div>`}</div>`;
}
// 연체율 타일 아래 한 줄: 선택한 날의 기록 상태. 그날 변동이 없으면 그 이전 가장 최근 변동(기록이 있거나 기록이 필요한 날)을 보여준다
function pfDqTileRow(){
  if (!perfSel) return '';
  const want = (d) => dqNeeds(d) || dqOf(d).length > 0;
  if (want(perfSel)){
    const n = dqOf(perfSel).length;
    return `<span class="pft-r"><span>변동사유</span><b>${n ? `<span class="gd">기록 ${n}건</span>` : '<span class="bd">⚠ 미기록</span>'}</b></span>`;
  }
  const last = [...perfRows].reverse().find(r => r.base_date < perfSel && want(r.base_date)); if (!last) return '';
  const d = last.base_date, x = dqDelta(d), list = dqOf(d);
  const head = `${pfMd(d).replace(' ', '')}(${pfDow(d)})${x && x.dv !== null ? ` <span class="${x.dv > 0 ? 'bd' : x.dv < 0 ? 'gd' : 'fl'}">${x.dv === 0 ? '±0' : pfSg(x.dv, '%p', 2)}</span>` : ''}`;
  const f = list[0], who = f ? `${f.direction === 'up' ? '📈' : '📉'} ${esc(f.debtor_name || '채무자 없음')} ${esc(f.reason)}${list.length > 1 ? ` 외 ${list.length - 1}건` : ''}` : '<span class="bd">⚠ 변동사유 미기록</span>';
  return `<span class="pft-br"><span class="pft-r"><span>최근 변동</span><b>${head}</b></span><span class="pfdq-last">${who}</span></span>`;
}
