// 📈 경영기획 (최상단 메뉴) — 탭 순서: 💧 유동성관리(liquidity.js) · 💰 자금운영관리(fund.js) · 📑 예산편성(budget.js, budget_pnl.js)
//  예전에는 사후관리 안의 탭이었음. 보는 권한은 그대로:
//   자금운영관리 = 사후관리 권한자·관리자(debtCan), 예산편성 = 관리자·예산 본점/지점 담당자·사후관리 권한자(bgCanView)
//   유동성관리 = 팀원 전체 (예전에는 따로 있던 메뉴). 그래서 경영기획 메뉴는 모두에게 보인다.
let plTab = (() => {
  try {
    const t = localStorage.getItem('plTab'); if (t === 'fund' || t === 'budget' || t === 'liq') return t;
    const old = localStorage.getItem('dbTab'); if (old === 'fund' || old === 'budget') return old;   // 사후관리 탭에서 보던 화면 이어서
  } catch (e) {}
  return 'liq';   // 처음엔 첫 탭(유동성관리)
})();
const planCanFund = () => typeof debtCan === 'function' && debtCan();
const planCanBudget = () => typeof bgCanView === 'function' && bgCanView();
const planCanLiq = () => true;
const planCanView = () => planCanFund() || planCanBudget() || planCanLiq();

function renderPlan(){
  const f = planCanFund(), b = planCanBudget(), l = planCanLiq(), can = { fund: f, budget: b, liq: l };
  if (!can[plTab]) plTab = l ? 'liq' : f ? 'fund' : 'budget';
  $('plTabFund').style.display = f ? '' : 'none'; $('plTabBudget').style.display = b ? '' : 'none'; $('plTabLiq').style.display = l ? '' : 'none';
  $('plTabs').style.display = f || b || l ? '' : 'none'; $('plNone').style.display = f || b || l ? 'none' : '';
  document.querySelectorAll('#plTabs button').forEach(x => x.classList.toggle('on', x.dataset.t === plTab));
  const showF = f && plTab === 'fund', showB = b && plTab === 'budget', showL = l && plTab === 'liq';
  $('fund').style.display = showF ? 'flex' : 'none'; $('budget').style.display = showB ? 'flex' : 'none'; $('liq').style.display = showL ? 'flex' : 'none';
  if (showL && typeof renderLiq === 'function') return renderLiq();
  if (showB && typeof renderBudget === 'function') return renderBudget();
  if (showF && typeof renderFund === 'function') return renderFund();
}
async function loadPlan(){
  if (plTab === 'liq' && typeof loadLiq === 'function') loadLiq();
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
    if (plTab === 'fund' || plTab === 'liq') loadPlan();
  });
})();
