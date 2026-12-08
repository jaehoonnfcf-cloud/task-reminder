// 입력 화면을 팝업 대신 '본문 전체 화면'으로 — 연체채권 등록 화면과 같은 방식.
// 등록한 팝업(.ov)이 열리면(style.display = 'block') 본문(#main)으로 옮겨 다른 내용을 가리고 그 자리에 크게 보여준다.
// · 위쪽 고정 막대: ← 취소(닫기) / 💾 저장 — 각 화면의 원래 닫기·저장 버튼을 그대로 눌러 준다(모듈 코드는 그대로)
// · 바깥(배경) 클릭·Esc 로 닫히지 않음 → 작성 중인 내용이 실수로 사라지지 않게
// · 입력 화면 위에서 또 입력 화면을 열면(상세 → 수정 등) 쌓였다가 닫으면 이전 화면·스크롤 위치로 돌아감
// · 이미 떠 있던 팝업(우측 업무 상세 등)은 입력 화면이 열려 있는 동안 숨겼다가 닫으면 다시 보여줌
// · 메뉴를 눌러 다른 화면으로 가면, 작성 중이면 확인 후 입력 화면을 닫고 이동
// 제외(팝업 유지): 현황판 입력(perf.js·orig.js), 일정 등록(calendar.js·event.js), 우측 업무 상세(detailOv), 작은 확인창.
// 연체채권(debt.js)은 자체 전체 화면 방식을 쓴다.
(function(){
  // ov: 팝업 id · close/save: 그 화면 안 닫기·저장 버튼 · form: 입력 화면(나갈 때 확인) · max: 본문 폭 상한(px, 작은 입력 화면)
  const PG = {
    formOv:    { close: '#fClose', save: '#fSave', form: true, max: 1000 },                                   // 공통업무·대출취급 새 업무 등록/수정
    pfOv:      { close: '#pfClose', save: '#pfSave', form: true, max: 820 },                       // 개인 할 일
    prOv:      { close: '#prClose', save: '#prSave', form: true, max: 820 },                       // 고정업무 등록
    dropOv:    { close: '#dClose', save: '#dSave', form: true, max: 820, saveTxt: '⛔ 미진행 처리' }, // 대출 미진행 처리
    adminOv:   { close: '#aClose', back: '닫기' },                                                  // 관리자 · 담당자 관리
    apFormOv:  { close: '[data-act=close]', save: '#apfSave', form: true },                         // 감정평가 의뢰 등록/수정
    apDetailOv:{ close: '[data-act=close]', back: '목록으로' },                                      // 감정평가 상세(가격·의견 입력)
    svFormOv:  { close: '[data-f=close]', save: '[data-f=save]', form: true, max: 980 },            // 정책자금실태조사 대상 등록/수정
    lcFireOv:  { close: '[data-lf=close]', save: '[data-lf=save]', form: true, max: 1100 },                   // 화재보험 가입여부 판단
    lkAdmOv:   { close: '[data-la=close]', back: '닫기' },                                          // 바로가기 관리
    lkFormOv:  { close: '[data-lf=close]', save: '[data-lf=save]', form: true, max: 820 },          // 링크 추가/수정
  };
  const st = document.createElement('style');
  st.textContent = `
  #main.pg-on > :not(.pg-top){ display:none !important; }
  .ov.pgv{ position:static !important; inset:auto !important; padding:0 !important; background:transparent !important; overflow:visible !important; z-index:auto !important; }
  .ov.pgv:not(.pg-top){ display:none !important; }
  .ov.pgv > .panel{ max-width:var(--pgmax, none) !important; width:auto !important; margin:0 auto !important; box-shadow:var(--sh); }
  .ov.pgv > .panel > .ph > .x{ display:none; }
  .ov.pg-hide{ display:none !important; }
  body.pg-mode{ overflow:auto !important; }
  .pgbar{ position:sticky; top:12px; z-index:6; display:flex; align-items:center; gap:10px; margin:0 auto 14px; max-width:var(--pgmax, none); }
  .pgbar .sp{ flex:1; }
  .pgbar .btn{ min-height:46px; padding:0 22px; font-size:15px; font-weight:800; border-radius:999px; box-shadow:0 6px 18px rgba(20,24,40,.14); }
  .pgbar .back{ border:0; background:var(--accent); color:#fff; padding:0 22px 0 16px; box-shadow:0 6px 18px rgba(154,91,0,.35); display:inline-flex; align-items:center; gap:6px; }
  .pgbar .back:hover{ background:#7a4500; color:#fff; } .pgbar .back b{ font-size:19px; line-height:1; }
  @media (max-width:560px){ .pgbar .btn{ min-height:42px; padding:0 16px; font-size:14px; } }`;
  document.head.appendChild(st);

  const stack = [];   // 열린 전체 화면 [{ el, scroll, hid: [이 화면이 숨긴 팝업] }]
  const main = () => document.getElementById('main');
  const shown = (el) => el.style.display === 'block';
  const cfgOf = (el) => el && PG[el.id];
  const q = (el, sel) => sel ? el.querySelector(sel) : null;

  function bar(el, cfg){
    let b = el.querySelector(':scope > .pgbar');
    if (!b){
      b = document.createElement('div'); b.className = 'pgbar';
      b.innerHTML = `<button type="button" class="btn back"><b>←</b> <span></span></button><span class="sp"></span><button type="button" class="btn primary save"></button>`;
      b.querySelector('.back').onclick = () => close(el);
      b.querySelector('.save').onclick = () => { const s = q(el, cfg.save); if (s && !s.disabled) s.click(); };
      el.insertBefore(b, el.firstChild);
      // 화면 내용이 다시 그려지면(권한·상태에 따라 저장 버튼이 없을 수 있음) 저장 버튼 표시를 맞춘다
      new MutationObserver((ms) => { if (ms.some(m => !b.contains(m.target))) syncSave(el, cfg); }).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'disabled', 'hidden'] });
    }
    b.querySelector('.back span').textContent = cfg.back || '취소';
    syncSave(el, cfg);
  }
  // 버튼이 화면 안에 실제로 보이는지 (자신·조상의 display:none / hidden 확인, 화면 자체는 빼고)
  function visIn(el, s){
    for (let x = s; x && x !== el; x = x.parentElement) if (x.hidden || x.style.display === 'none') return false;
    return !!s;
  }
  function syncSave(el, cfg){
    const b = el.querySelector(':scope > .pgbar'); if (!b) return;
    const s = q(el, cfg.save), btn = b.querySelector('.save');
    const disp = visIn(el, s) ? '' : 'none', t0 = cfg.saveTxt || (s && s.textContent.trim()) || '저장';
    const txt = /저장/.test(t0) ? '💾 ' + t0.replace(/^💾\s*/, '') : t0, dis = !!(s && s.disabled);
    // 바뀐 것만 고친다 (같은 값을 다시 쓰면 변경 감지가 되풀이됨)
    if (btn.style.display !== disp) btn.style.display = disp;
    if (btn.textContent !== txt) btn.textContent = txt;
    if (btn.disabled !== dis) btn.disabled = dis;
  }
  // 원래 닫기 버튼을 눌러 각 모듈이 상태를 정리하게 한다 (없으면 그냥 숨김)
  function close(el){
    const cfg = cfgOf(el), c = q(el, cfg && cfg.close);
    if (c) c.click(); else el.style.display = 'none';
  }
  function top(){ return stack.length ? stack[stack.length - 1].el : null; }
  function refresh(){
    const m = main(); if (!m) return;
    stack.forEach((s, i) => s.el.classList.toggle('pg-top', i === stack.length - 1));
    m.classList.toggle('pg-on', stack.length > 0);
    document.body.classList.toggle('pg-mode', stack.length > 0);
  }
  function open(el){
    const cfg = cfgOf(el), m = main(); if (!cfg || !m) return;
    if (stack.some(s => s.el === el)){ refresh(); return; }
    // 지금 떠 있는 일반 팝업(우측 업무 상세 등)은 이 화면이 열려 있는 동안 숨긴다
    const hid = [...document.querySelectorAll('.ov')].filter(o => o !== el && !o.classList.contains('pgv') && !o.classList.contains('pg-hide') && shown(o));
    hid.forEach(o => o.classList.add('pg-hide'));
    stack.push({ el, scroll: window.scrollY, hid });
    if (el.parentNode !== m) m.appendChild(el);
    el.classList.add('pgv'); const mx = cfg.max ? cfg.max + 'px' : 'none'; if (el.style.getPropertyValue('--pgmax') !== mx) el.style.setProperty('--pgmax', mx);
    bar(el, cfg); refresh();
    requestAnimationFrame(() => window.scrollTo(0, Math.max(0, m.getBoundingClientRect().top + window.scrollY - 12)));
  }
  function closed(el){
    const i = stack.findIndex(s => s.el === el); if (i < 0) return;
    const [s] = stack.splice(i, 1);
    el.classList.remove('pgv', 'pg-top');
    s.hid.forEach(o => o.classList.remove('pg-hide'));
    refresh();
    // 모듈이 화면을 닫으며 body 스크롤을 잠갔으면(뒤에 상세 팝업이 남아 있다고 보고) 그대로 두고, 아니면 원래 위치로
    requestAnimationFrame(() => window.scrollTo(0, s.scroll));
  }
  // 등록한 팝업의 열림/닫힘 감지 (나중에 만들어지는 팝업도 같은 방식으로 잡힘)
  new MutationObserver((ms) => {
    ms.forEach(m => {
      const el = m.target; if (!cfgOf(el) || !el.classList || !el.classList.contains('ov')) return;
      if (shown(el)) open(el); else closed(el);
    });
  }).observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });

  // 배경 클릭으로 닫히지 않게 (전체 화면이 된 팝업 자체를 누른 경우)
  document.addEventListener('click', (e) => { if (e.target.classList && e.target.classList.contains('pgv')) e.stopPropagation(); }, true);
  // Esc: 입력 화면에서는 닫지 않음 (실수로 작성 내용이 사라지지 않게). 그 위에 뜬 작은 팝업은 각자 처리
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !stack.length) return;
    const t = top(), cfg = cfgOf(t);
    const over = [...document.querySelectorAll('.ov')].some(o => !o.classList.contains('pgv') && !o.classList.contains('pg-hide') && shown(o));
    if (over) return;   // 위에 작은 팝업이 떠 있으면 그 팝업의 Esc 처리를 그대로
    e.stopImmediatePropagation();
    if (!cfg.form) close(t);
  }, true);
  // 메뉴로 다른 화면에 갈 때: 입력 중이면 확인하고, 열린 전체 화면을 모두 닫은 뒤 이동
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#divBtns [data-div], #tabBar [data-div], #tabBar [data-nav], #navSheet [data-nav], #navSheet [data-div]');
    if (!b || !stack.length) return;
    if (stack.some(s => cfgOf(s.el).form) && !confirm('작성 중인 내용은 저장되지 않아요. 이 화면을 닫고 이동할까요?')){ e.preventDefault(); e.stopImmediatePropagation(); return; }
    [...stack].reverse().forEach(s => close(s.el));
  }, true);
})();
