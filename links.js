// 업무 바로가기 — 자주 쓰는 업무 사이트를 분류별 카드로 모아 두고, 누르면 새 탭(설치형 앱이면 기본 브라우저)으로 연다.
// 조회는 팀원 전체, 분류·링크 추가/수정/삭제/순서 변경은 관리자만 (⚙ 바로가기 관리). 크롬·엣지 북마크 내보내기 파일(.html)로 한꺼번에 가져올 수 있다.
// 저장: link_cats(분류) · links(링크). 전역(sb, $, esc, me, isAdmin, divn, toast)을 함께 쓴다.

let lkCats = [], lkRows = [], lkQ = '', lkEdit = null;   // lkEdit: 수정 중인 링크 {id?, cat_id, ...}
const LK_COLORS = ['#5b4bff', '#0d783b', '#ce1d23', '#975a00', '#0c66e4', '#8e4ec6', '#0d9488', '#db2777'];
const lkColor = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return LK_COLORS[h % LK_COLORS.length]; };
const lkHost = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return u; } };
const lkInitial = (t) => { const m = String(t).trim().match(/[0-9A-Za-z가-힣]/); return m ? m[0].toUpperCase() : '•'; };
const lkOf = (cid) => lkRows.filter(r => r.cat_id === cid).sort((a, b) => a.sort - b.sort || a.id - b.id);
const lkNormUrl = (u) => String(u).trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase();
const lkA = 'target="_blank" rel="noopener noreferrer"';
// 사이트 아이콘(파비콘): 관리자가 넣은 아이콘 주소가 있으면 그것, 없으면 구글 파비콘 서비스로 자동. 내부 IP·localhost 는 조회하지 않음.
// 이미지를 못 받으면 글자 아이콘이 그대로 남는다. 한 번 받은 아이콘은 다시 그릴 때 깜빡이지 않도록 기억해 둔다.
const lkFavDone = new Set();
function lkIconSrc(r){
  if (r.icon) return r.icon;
  let h; try { h = new URL(r.url).hostname; } catch (e) { return ''; }
  if (!h || /^(\d+\.){3}\d+$|^localhost$|^\[|\.local$/i.test(h)) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64`;
}
function lkFavOk(img){ if (img.naturalWidth < 2) return img.remove(); lkFavDone.add(img.getAttribute('src')); img.parentElement.classList.add('fav'); }

(function(){
  const st = document.createElement('style');
  st.textContent = `
  #links{ display:none; flex-direction:column; gap:14px; min-width:0; }
  .lktop{ display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .lktop input{ flex:1 1 240px; max-width:420px; padding-left:40px; background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238a90a0' stroke-width='2'><circle cx='7' cy='7' r='5'/><path d='M11 11l4 4'/></svg>"); background-repeat:no-repeat; background-position:14px center; }
  .lktop .sp{ flex:1; }
  .lkfav{ display:flex; gap:10px; flex-wrap:wrap; }
  .lkfav a{ display:flex; align-items:center; gap:9px; background:#fff; border-radius:99px; padding:6px 16px 6px 6px; box-shadow:var(--sh); text-decoration:none; color:var(--ink); font-weight:700; font-size:14px; transition:box-shadow .15s; }
  .lkfav a:hover{ box-shadow:var(--sh-hover); }
  .lkfav .lkic{ width:30px; height:30px; border-radius:50%; font-size:12.5px; }
  .lksecs{ columns:3 300px; column-gap:14px; }
  .lksec{ break-inside:avoid; background:#fff; border-radius:22px; box-shadow:var(--sh); padding:16px 12px 8px; margin-bottom:14px; }
  .lksec h3{ font-size:15px; margin:0 6px 8px; display:flex; align-items:center; gap:8px; }
  .lksec h3 small{ color:var(--muted); font-weight:600; font-size:12px; }
  .lk{ display:flex; align-items:center; gap:11px; padding:8px; border-radius:12px; text-decoration:none; color:var(--ink); }
  .lk:hover{ background:var(--field); } .lk:hover .lkx{ color:var(--accent); }
  .lk .tx{ flex:1; min-width:0; }
  .lk b{ display:block; font-size:14.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .lk .d{ display:block; font-size:12px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .lkic{ flex:none; position:relative; overflow:hidden; width:36px; height:36px; border-radius:11px; display:flex; align-items:center; justify-content:center; background:var(--c); color:#fff; font-weight:800; font-size:14.5px; }
  .lkic img{ position:absolute; left:18%; top:18%; width:64%; height:64%; object-fit:contain; opacity:0; }
  .lkic.fav{ background:#fff; color:transparent; box-shadow:inset 0 0 0 1px #e6e2d9; } .lkic.fav img{ opacity:1; }
  .lkx{ flex:none; color:#b5bac6; font-size:14px; }
  .lkstar{ color:#f5a524; }
  .lkempty{ background:#fff; border-radius:22px; box-shadow:var(--sh); padding:40px 20px; text-align:center; color:var(--muted); }
  /* 관리 */
  #lkAdmOv .panel{ max-width:900px; }
  .lkacat{ border:1px solid var(--line); border-radius:18px; padding:12px; margin-top:14px; }
  .lkacat .ch{ display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
  .lkacat .ch input{ flex:1 1 200px; min-height:40px; font-weight:700; }
  .lkarow{ display:flex; align-items:center; gap:8px; padding:7px 4px; border-top:1px dashed var(--line); }
  .lkarow:first-of-type{ margin-top:8px; }
  .lkarow .tx{ flex:1; min-width:0; } .lkarow .tx b{ display:block; font-size:14px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .lkarow .tx span{ display:block; font-size:12px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .lkarow .lkic{ width:30px; height:30px; border-radius:9px; font-size:12.5px; }
  .lkib{ border:0; background:var(--chipbg); border-radius:10px; min-width:34px; height:34px; padding:0 9px; cursor:pointer; font:inherit; font-size:13px; font-weight:700; color:var(--ink); flex:none; }
  .lkib:hover{ background:#e7e2d8; } .lkib:disabled{ opacity:.3; cursor:default; } .lkib.del{ color:var(--danger); } .lkib.on{ color:#f5a524; }
  .lkatools{ display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }
  #lkFormOv{ z-index:30; } #lkFormOv .panel{ max-width:480px; }
  #lkFormOv .chk{ display:flex; align-items:center; gap:8px; font-size:14px; margin-top:14px; } #lkFormOv .chk input{ width:auto; min-height:0; }
  @media (max-width:700px){ .lksecs{ columns:1; } .lkarow .lkic{ display:none; } }`;
  document.head.appendChild(st);
  const ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'lkAdmOv';
  ov.innerHTML = `<div class="panel"><div class="ph"><h2>⚙ 바로가기 관리</h2><button class="x" data-la="close">✕</button></div>
    <p class="muted" style="margin:6px 0 0;line-height:1.55">바꾸면 바로 저장되고 팀원 화면에도 곧바로 반영돼요. ★ 를 켠 사이트는 맨 위 '자주 쓰는 사이트'에 나와요.</p>
    <div class="lkatools"><button class="btn primary small" data-la="addcat">＋ 분류 추가</button><button class="btn small" data-la="import">📥 북마크 파일 가져오기</button><input type="file" id="lkFile" accept=".html,.htm,text/html" hidden /></div>
    <div id="lkAdmBody"></div></div>`;
  document.body.appendChild(ov);
  const fo = document.createElement('div'); fo.className = 'ov'; fo.id = 'lkFormOv';
  fo.innerHTML = `<div class="panel"><div class="ph"><h2 id="lkfH">링크 추가</h2><button class="x" data-lf="close">✕</button></div>
    <label>분류</label><select id="lkfCat"></select>
    <label>사이트 이름 <span style="color:var(--danger)">*</span></label><input id="lkfTitle" maxlength="80" placeholder="예: 인터넷등기소" />
    <label>주소 <span style="color:var(--danger)">*</span></label><input id="lkfUrl" maxlength="2000" inputmode="url" placeholder="https://..." autocomplete="off" />
    <label>설명 (선택)</label><input id="lkfNote" maxlength="100" placeholder="예: 등기부등본 열람·발급" />
    <label for="lkfIcon">아이콘 이미지 주소 (선택 · 비우면 사이트 아이콘 자동)</label><div style="display:flex;gap:10px;align-items:center"><span id="lkfIcoPv"></span><input id="lkfIcon" maxlength="2000" inputmode="url" placeholder="https://.../logo.png" autocomplete="off" /></div>
    <label class="chk"><input type="checkbox" id="lkfPin" /> ★ 자주 쓰는 사이트 (맨 위에 표시)</label>
    <p class="muted" style="margin:12px 0 0;line-height:1.5">⚠ 비밀번호·아이디 같은 정보는 이름이나 설명에 적지 마세요. 팀원 모두에게 보여요.</p>
    <div class="acts" style="margin-top:18px;display:flex;gap:8px"><button class="btn primary" data-lf="save" style="min-height:44px;padding:8px 26px">저장</button><button class="btn" data-lf="close" style="min-height:44px">취소</button></div></div>`;
  document.body.appendChild(fo);
})();

async function loadLinks(){
  const [c, l] = await Promise.all([
    sb.from('link_cats').select('id,name,sort').order('sort').order('id'),
    sb.from('links').select('id,cat_id,title,url,note,icon,pinned,sort').order('sort').order('id')]);
  if (c.error || l.error) return;
  lkCats = c.data || []; lkRows = l.data || [];
  if (typeof divn !== 'undefined' && divn === 'links') renderLinks();
  if ($('lkAdmOv').style.display === 'block') renderLinkAdmin();
}
let lkTimer = null; const scheduleLinks = () => { clearTimeout(lkTimer); lkTimer = setTimeout(() => { if (me) loadLinks(); }, 400); };

function lkIcon(r){
  const src = lkIconSrc(r), ok = src && lkFavDone.has(src);
  return `<span class="lkic${ok ? ' fav' : ''}" style="--c:${lkColor(r.title)}">${esc(lkInitial(r.title))}${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onload="lkFavOk(this)" onerror="this.remove()" />` : ''}</span>`;
}
function renderLinks(){
  const el = $('links'), focused = document.activeElement && document.activeElement.id === 'lkQ';
  const q = lkQ.trim().toLowerCase(), hit = (r) => !q || `${r.title} ${r.note} ${r.url}`.toLowerCase().includes(q);
  const favs = lkRows.filter(r => r.pinned && hit(r)).sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  const secs = lkCats.map(c => ({ c, rows: lkOf(c.id).filter(hit) })).filter(s => s.rows.length);
  const item = (r) => `<a class="lk" href="${esc(r.url)}" ${lkA} title="${esc(r.url)}">${lkIcon(r)}<span class="tx"><b>${esc(r.title)}${r.pinned ? ' <span class="lkstar">★</span>' : ''}</b><span class="d">${esc(r.note || lkHost(r.url))}</span></span><span class="lkx">↗</span></a>`;
  el.innerHTML = `<div class="lktop"><input id="lkQ" placeholder="사이트 이름·주소 검색" value="${esc(lkQ)}" autocomplete="off" /><span class="sp"></span>${isAdmin() ? '<button class="btn small" data-la="open">⚙ 바로가기 관리</button>' : ''}</div>
    ${favs.length ? `<div class="lkfav">${favs.map(r => `<a href="${esc(r.url)}" ${lkA} title="${esc(r.note || r.url)}">${lkIcon(r)}${esc(r.title)}</a>`).join('')}</div>` : ''}
    ${secs.length ? `<div class="lksecs">${secs.map(s => `<div class="lksec"><h3>${esc(s.c.name)} <small>${s.rows.length}</small></h3>${s.rows.map(item).join('')}</div>`).join('')}</div>`
      : `<div class="lkempty">${q ? `'${esc(lkQ)}'에 맞는 사이트가 없어요.` : `아직 등록된 사이트가 없어요.${isAdmin() ? '<br>⚙ 바로가기 관리에서 추가해 주세요.' : ''}`}</div>`}`;
  if (focused){ const i = $('lkQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// ---------- 관리 ----------
function openLinkAdmin(){ if (!isAdmin()) return; renderLinkAdmin(); $('lkAdmOv').style.display = 'block'; document.body.style.overflow = 'hidden'; }
function closeLinkAdmin(){ $('lkAdmOv').style.display = 'none'; document.body.style.overflow = ''; }
function renderLinkAdmin(){
  const n = lkCats.length;
  $('lkAdmBody').innerHTML = lkCats.map((c, ci) => {
    const rows = lkOf(c.id);
    return `<div class="lkacat" data-c="${c.id}"><div class="ch"><input value="${esc(c.name)}" maxlength="40" data-cn="${c.id}" title="분류 이름 (고치면 바로 저장)" />
      <button class="lkib" data-la="cup" ${ci === 0 ? 'disabled' : ''} title="위로">▲</button><button class="lkib" data-la="cdown" ${ci === n - 1 ? 'disabled' : ''} title="아래로">▼</button>
      <button class="lkib" data-la="add" title="이 분류에 링크 추가">＋ 링크</button><button class="lkib del" data-la="cdel" title="분류 삭제">삭제</button></div>
      ${rows.map((r, ri) => `<div class="lkarow" data-r="${r.id}"><button class="lkib ${r.pinned ? 'on' : ''}" data-la="pin" title="자주 쓰는 사이트">${r.pinned ? '★' : '☆'}</button>${lkIcon(r)}
        <span class="tx"><b>${esc(r.title)}</b><span>${esc(r.note ? `${r.note} · ${r.url}` : r.url)}</span></span>
        <button class="lkib" data-la="up" ${ri === 0 ? 'disabled' : ''} title="위로">▲</button><button class="lkib" data-la="down" ${ri === rows.length - 1 ? 'disabled' : ''} title="아래로">▼</button>
        <button class="lkib" data-la="edit">수정</button><button class="lkib del" data-la="del">삭제</button></div>`).join('') || '<div class="muted" style="padding:10px 4px 2px">링크가 없어요.</div>'}</div>`;
  }).join('') || '<p class="muted" style="margin-top:16px">분류가 없어요. ＋ 분류 추가부터 해 주세요.</p>';
}
async function lkRun(p, okMsg){
  const { error } = await p;
  if (error){ alert(`저장하지 못했어요: ${error.message}`); return false; }
  if (okMsg) toast(okMsg);
  await loadLinks(); return true;
}
// 두 항목의 순서를 바꾼다 (sort 값을 목록 순서대로 다시 매긴 뒤 교환)
async function lkSwap(table, list, i, j){
  if (j < 0 || j >= list.length) return;
  const arr = list.map(x => x.id); [arr[i], arr[j]] = [arr[j], arr[i]];
  const ups = arr.map((id, k) => ({ id, sort: k * 10 })).filter(u => (list.find(x => x.id === u.id) || {}).sort !== u.sort);
  const res = await Promise.all(ups.map(u => sb.from(table).update({ sort: u.sort }).eq('id', u.id)));
  const err = res.find(r => r.error); if (err) alert(`순서를 바꾸지 못했어요: ${err.error.message}`);
  await loadLinks();
}
function openLinkForm(r){
  lkEdit = r;
  $('lkfH').textContent = r.id ? '링크 수정' : '링크 추가';
  $('lkfCat').innerHTML = lkCats.map(c => `<option value="${c.id}" ${c.id === r.cat_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  $('lkfTitle').value = r.title || ''; $('lkfUrl').value = r.url || ''; $('lkfNote').value = r.note || ''; $('lkfIcon').value = r.icon || ''; $('lkfPin').checked = !!r.pinned; lkIcoPreview();
  $('lkFormOv').style.display = 'block'; setTimeout(() => $('lkfTitle').focus(), 30);
}
function lkIcoPreview(){
  let url = $('lkfUrl').value.trim(); if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  $('lkfIcoPv').innerHTML = lkIcon({ title: $('lkfTitle').value.trim() || '?', url, icon: $('lkfIcon').value.trim() });
}
function closeLinkForm(){ $('lkFormOv').style.display = 'none'; lkEdit = null; }
async function saveLinkForm(){
  const title = $('lkfTitle').value.trim(), note = $('lkfNote').value.trim(), cat_id = +$('lkfCat').value, pinned = $('lkfPin').checked;
  let url = $('lkfUrl').value.trim();
  if (!title) return alert('사이트 이름을 적어 주세요.');
  if (!url) return alert('주소를 적어 주세요.');
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  try { new URL(url); } catch (e) { return alert('주소 형식이 올바르지 않아요.'); }
  if (!cat_id) return alert('분류를 골라 주세요.');
  const dup = lkRows.find(x => x.id !== lkEdit.id && lkNormUrl(x.url) === lkNormUrl(url));
  if (dup && !confirm(`같은 주소가 이미 '${dup.title}'(으)로 등록돼 있어요. 그래도 저장할까요?`)) return;
  const icon = $('lkfIcon').value.trim();
  if (icon && !/^https?:\/\/\S+$/i.test(icon)) return alert('아이콘 주소는 http:// 또는 https:// 로 시작해야 해요.');
  const row = { title, url, note, icon, cat_id, pinned };
  if (!lkEdit.id || lkEdit.cat_id !== cat_id){ const last = lkOf(cat_id).pop(); row.sort = last ? last.sort + 10 : 0; }
  const ok = await lkRun(lkEdit.id ? sb.from('links').update(row).eq('id', lkEdit.id) : sb.from('links').insert(row), lkEdit.id ? '✏️ 수정했어요' : '🔗 추가했어요');
  if (ok) closeLinkForm();
}
// 크롬·엣지 '북마크 내보내기' HTML: 폴더(H3) → 분류, 폴더 밖 링크 → '미분류'. 이미 있는 주소는 건너뛴다.
async function importBookmarks(file){
  const doc = new DOMParser().parseFromString(await file.text(), 'text/html');
  const groups = new Map(), seen = new Set(lkRows.map(r => lkNormUrl(r.url)));
  doc.querySelectorAll('a[href]').forEach(a => {
    const url = a.getAttribute('href') || ''; if (!/^https?:\/\//i.test(url)) return;
    const k = lkNormUrl(url); if (seen.has(k)) return; seen.add(k);
    const dl = a.closest('dl'), dt = dl && dl.parentElement && dl.parentElement.closest('dt'), h3 = dt && dt.querySelector(':scope > h3');
    let folder = h3 ? h3.textContent.trim() : ''; if (!folder || /^(북마크바|북마크 바|bookmarks bar|즐겨찾기 모음|favorites bar)$/i.test(folder)) folder = '📥 미분류 (정리 필요)';
    const title = (a.textContent.trim() || lkHost(url)).slice(0, 80);
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push({ title, url: url.slice(0, 2000) });
  });
  const total = [...groups.values()].reduce((s, g) => s + g.length, 0);
  if (!total) return alert('새로 가져올 링크가 없어요. (이미 모두 등록돼 있거나, 북마크 파일이 아니에요)');
  if (!confirm(`${groups.size}개 분류, 새 링크 ${total}개를 가져올까요?\n(이미 등록된 주소는 건너뛰어요. 이름에 비밀번호가 들어 있지 않은지 가져온 뒤 꼭 확인해 주세요.)`)) return;
  let nextSort = lkCats.reduce((m, c) => Math.max(m, c.sort), -10) + 10;
  for (const [name, items] of groups){
    let cat = lkCats.find(c => c.name === name.slice(0, 40));
    if (!cat){
      const { data, error } = await sb.from('link_cats').insert({ name: name.slice(0, 40), sort: nextSort }).select('id,name,sort').single();
      if (error){ alert(`분류 '${name}'을(를) 만들지 못했어요: ${error.message}`); continue; }
      cat = data; lkCats.push(cat); nextSort += 10;
    }
    const base = (lkOf(cat.id).pop() || { sort: -10 }).sort + 10;
    const { error } = await sb.from('links').insert(items.map((it, i) => ({ ...it, cat_id: cat.id, sort: base + i * 10 })));
    if (error) alert(`'${name}' 링크를 넣지 못했어요: ${error.message}`);
  }
  toast(`📥 ${total}개 가져왔어요`);
  await loadLinks();
}

document.addEventListener('input', (e) => {
  if (e.target.id === 'lkQ'){ lkQ = e.target.value; renderLinks(); }
  if (['lkfTitle', 'lkfUrl', 'lkfIcon'].includes(e.target.id)){ clearTimeout(lkIcoPreview.t); lkIcoPreview.t = setTimeout(lkIcoPreview, 400); }
});
document.addEventListener('click', async (e) => {
  const lf = e.target.closest('[data-lf]');
  if (lf){ if (lf.dataset.lf === 'close') closeLinkForm(); else if (lf.dataset.lf === 'save') saveLinkForm(); return; }
  if (e.target.id === 'lkFormOv') return closeLinkForm();
  if (e.target.id === 'lkAdmOv') return closeLinkAdmin();
  const b = e.target.closest('[data-la]'); if (!b) return;
  const a = b.dataset.la;
  if (a === 'open') return openLinkAdmin();
  if (a === 'close') return closeLinkAdmin();
  if (!isAdmin()) return;
  if (a === 'import') return $('lkFile').click();
  if (a === 'addcat'){
    const name = (prompt('새 분류 이름 (예: 🏛 공공·조회)') || '').trim(); if (!name) return;
    return lkRun(sb.from('link_cats').insert({ name: name.slice(0, 40), sort: lkCats.reduce((m, c) => Math.max(m, c.sort), -10) + 10 }), '📁 분류를 추가했어요');
  }
  const cEl = b.closest('[data-c]'), cid = cEl && +cEl.dataset.c, ci = lkCats.findIndex(c => c.id === cid);
  if (a === 'cup' || a === 'cdown') return lkSwap('link_cats', lkCats, ci, ci + (a === 'cup' ? -1 : 1));
  if (a === 'add') return openLinkForm({ cat_id: cid });
  if (a === 'cdel'){
    const c = lkCats[ci], cnt = lkOf(cid).length;
    if (!confirm(cnt ? `'${c.name}' 분류와 그 안의 링크 ${cnt}개를 모두 지울까요?` : `'${c.name}' 분류를 지울까요?`)) return;
    return lkRun(sb.from('link_cats').delete().eq('id', cid), '🗑 분류를 지웠어요');
  }
  const rEl = b.closest('[data-r]'), rid = rEl && +rEl.dataset.r, r = lkRows.find(x => x.id === rid); if (!r) return;
  const sib = lkOf(r.cat_id), ri = sib.findIndex(x => x.id === rid);
  if (a === 'up' || a === 'down') return lkSwap('links', sib, ri, ri + (a === 'up' ? -1 : 1));
  if (a === 'pin') return lkRun(sb.from('links').update({ pinned: !r.pinned }).eq('id', rid));
  if (a === 'edit') return openLinkForm({ ...r });
  if (a === 'del'){ if (!confirm(`'${r.title}'을(를) 지울까요?`)) return; return lkRun(sb.from('links').delete().eq('id', rid), '🗑 지웠어요'); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'lkFile'){ const f = e.target.files[0]; e.target.value = ''; if (f) importBookmarks(f); return; }
  const cn = e.target.dataset && e.target.dataset.cn; if (!cn) return;
  const name = e.target.value.trim().slice(0, 40), c = lkCats.find(x => x.id === +cn);
  if (!name){ e.target.value = c ? c.name : ''; return alert('분류 이름은 비울 수 없어요.'); }
  if (c && c.name !== name) lkRun(sb.from('link_cats').update({ name }).eq('id', +cn), '✏️ 분류 이름을 바꿨어요');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && $('lkFormOv').style.display === 'block' && e.target.tagName === 'INPUT') saveLinkForm();
  if (e.key === 'Escape'){ if ($('lkFormOv').style.display === 'block') closeLinkForm(); else if ($('lkAdmOv').style.display === 'block') closeLinkAdmin(); }
});
