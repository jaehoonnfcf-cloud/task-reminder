// 📈 경영기획 (최상단 메뉴) — 💰 자금운영관리(fund.js) · 📑 예산편성(budget.js, budget_pnl.js)
//  예전에는 사후관리 안의 탭이었음. 보는 권한은 그대로:
//   자금운영관리 = 사후관리 권한자·관리자(debtCan), 예산편성 = 관리자·예산 본점/지점 담당자·사후관리 권한자(bgCanView)
//  둘 중 하나라도 볼 수 있으면 메뉴가 보인다.
let plTab = (() => {
  try {
    const t = localStorage.getItem('plTab'); if (t === 'fund' || t === 'budget') return t;
    const old = localStorage.getItem('dbTab'); if (old === 'fund' || old === 'budget') return old;   // 사후관리 탭에서 보던 화면 이어서
  } catch (e) {}
  return 'fund';
})();
const planCanFund = () => typeof debtCan === 'function' && debtCan();
const planCanBudget = () => typeof bgCanView === 'function' && bgCanView();
const planCanView = () => planCanFund() || planCanBudget();

function renderPlan(){
  const f = planCanFund(), b = planCanBudget();
  if (plTab === 'fund' && !f && b) plTab = 'budget';
  if (plTab === 'budget' && !b && f) plTab = 'fund';
  $('plTabFund').style.display = f ? '' : 'none'; $('plTabBudget').style.display = b ? '' : 'none';
  $('plTabs').style.display = f || b ? '' : 'none'; $('plNone').style.display = f || b ? 'none' : '';
  document.querySelectorAll('#plTabs button').forEach(x => x.classList.toggle('on', x.dataset.t === plTab));
  const showF = f && plTab === 'fund', showB = b && plTab === 'budget';
  $('fund').style.display = showF ? 'flex' : 'none'; $('budget').style.display = showB ? 'flex' : 'none';
  if (showB && typeof renderBudget === 'function') return renderBudget();
  if (showF && typeof renderFund === 'function') return renderFund();
}
async function loadPlan(){
  if (planCanFund() && typeof loadFund === 'function' && !fdLoaded) await loadFund();
  renderPlan();
}
(function(){
  const st = document.createElement('style');
  st.textContent = `#plan{ display:none; flex-direction:column; gap:18px; min-width:0; }`;
  document.head.appendChild(st);
  document.getElementById('plTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b || b.dataset.t === plTab) return;
    plTab = b.dataset.t; try { localStorage.setItem('plTab', plTab); } catch (x) {}
    if (typeof render === 'function') render(); else renderPlan();
    if (plTab === 'fund') loadPlan();
  });
})();
