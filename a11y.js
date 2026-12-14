// 접근성 보조: 각 화면(JS)이 innerHTML로 그리는 모달·폼까지 한 곳에서 보정한다.
// - 모달(.ov > .panel): role="dialog", aria-modal, aria-labelledby(첫 제목), 열릴 때 포커스 이동 / 닫힐 때 원래 자리로 복귀
// - 닫기(.x)·아이콘 버튼: aria-label 보충
// - <label> 바로 뒤 입력칸: for 연결 (라벨 클릭 → 입력칸 포커스, 화면낭독기 연결)
(function () {
  let seq = 0;
  const uid = (p) => `${p}-${++seq}`;
  const isOpen = (ov) => ov.style.display === 'block' || ov.classList.contains('open');
  const docked = (ov) => ov.id === 'detailOv' && document.body.classList.contains('dock-open');
  const returnTo = new WeakMap();

  function fixPanel(ov) {
    const panel = ov.querySelector(':scope > .panel') || ov.firstElementChild;
    if (!panel) return null;
    if (!panel.hasAttribute('role')) panel.setAttribute('role', 'dialog');
    if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
    const h = panel.querySelector('h1, h2, h3');
    if (h) { if (!h.id) h.id = uid('dlg-title'); panel.setAttribute('aria-labelledby', h.id); }
    return panel;
  }

  function fixButtons(root) {
    root.querySelectorAll('button.x:not([aria-label])').forEach(b => b.setAttribute('aria-label', '닫기'));
    // 글자 없이 기호·이모지만 있는 버튼은 title 을 이름으로 쓴다
    root.querySelectorAll('button[title]:not([aria-label])').forEach(b => {
      if (!/[0-9A-Za-z가-힣]/.test(b.textContent)) b.setAttribute('aria-label', b.title);
    });
  }

  function fixLabels(root) {
    root.querySelectorAll('label:not([for])').forEach(l => {
      if (l.querySelector('input, select, textarea')) return;          // 감싸는 라벨은 이미 연결됨
      const c = l.nextElementSibling;
      if (!c || !c.matches('input:not([type=hidden]), select, textarea')) return;
      if (!c.id) c.id = uid('fld');
      l.htmlFor = c.id;
    });
  }

  function onToggle(ov) {
    const panel = fixPanel(ov);
    if (!panel) return;
    if (isOpen(ov)) {
      if (ov.dataset.a11yOpen === '1') return;
      ov.dataset.a11yOpen = '1';
      if (docked(ov)) panel.removeAttribute('aria-modal'); else panel.setAttribute('aria-modal', 'true');
      const prev = document.activeElement;
      if (prev && prev !== document.body && !ov.contains(prev)) returnTo.set(ov, prev);
      requestAnimationFrame(() => { if (!ov.contains(document.activeElement)) panel.focus({ preventScroll: true }); });
    } else if (ov.dataset.a11yOpen === '1') {
      ov.dataset.a11yOpen = '';
      const prev = returnTo.get(ov);
      returnTo.delete(ov);
      if (prev && prev.isConnected && (!document.activeElement || document.activeElement === document.body || ov.contains(document.activeElement))) prev.focus({ preventScroll: true });
    }
  }

  function scan(root) {
    if (!(root instanceof Element)) return;
    fixButtons(root);
    fixLabels(root);
    const ovs = root.matches('.ov') ? [root] : [];
    root.querySelectorAll('.ov').forEach(o => ovs.push(o));
    ovs.forEach(onToggle);
    const ov = root.closest('.ov');          // 열린 모달 안의 내용만 바뀐 경우 제목 연결 갱신
    if (ov) fixPanel(ov);
  }

  let pending = new Set(), queued = false;
  function flush() {
    queued = false;
    const list = [...pending]; pending = new Set();
    list.forEach(n => { if (n.isConnected) scan(n); });
  }
  const mo = new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === 'attributes') { if (m.target.classList && m.target.classList.contains('ov')) pending.add(m.target); }
      else m.addedNodes.forEach(n => { if (n.nodeType === 1) pending.add(n); });
    }
    if (!queued && pending.size) { queued = true; queueMicrotask(flush); }
  });

  function start() {
    scan(document.body);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
