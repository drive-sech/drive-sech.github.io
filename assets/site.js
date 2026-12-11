// 모바일 메뉴
const btn = document.querySelector('.menu-btn'), nav = document.getElementById('nav');
btn?.addEventListener('click', () => { const open = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', open); });

// 유튜브: 재생 버튼을 누를 때 영상을 불러온다 (페이지가 빨리 뜨도록)
document.addEventListener('click', e => {
  const v = e.target.closest('.video'); if (!v || v.querySelector('iframe')) return;
  v.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${v.dataset.yt}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="설교 영상"></iframe>`;
});

// 설교 목록: 종류, 검색, 더 보기. 연도별로 묶어 보여준다
if (window.SERMONS) {
  const list = document.getElementById('list'), count = document.getElementById('count'), more = document.getElementById('more'), q = document.getElementById('q');
  const tabs = document.querySelectorAll('.tabs button');
  const STEP = 30;
  let kind = '', shown = STEP;
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const row = s => `<li><a class="row" href="/sermons/${s.u}/"><time datetime="${s.d}">${+s.d.slice(5, 7)}.${s.d.slice(8)}</time><span class="row-main"><span class="row-title">${esc(s.t)}</span><span class="row-sub">${esc(s.s)}</span></span>${s.k === '특별예배' ? '<span class="row-kind">특별예배</span>' : ''}</a></li>`;
  const render = () => {
    const term = q.value.trim().toLowerCase();
    const hits = SERMONS.filter(s => (!kind || s.k === kind) && (!term || `${s.t} ${s.s} ${s.p}`.toLowerCase().includes(term)));
    const groups = [];
    for (const s of hits.slice(0, shown)) {
      const y = s.d.slice(0, 4);
      if (!groups.length || groups[groups.length - 1].y !== y) groups.push({ y, items: [] });
      groups[groups.length - 1].items.push(s);
    }
    list.innerHTML = hits.length
      ? groups.map(g => `<h2 class="year">${g.y}년</h2><ol class="rows">${g.items.map(row).join('')}</ol>`).join('')
      : '<p class="empty">찾는 설교가 없습니다. 검색어를 줄이거나 다른 낱말로 찾아 보세요.</p>';
    count.textContent = term || kind ? `설교 ${hits.length}편 찾음` : `설교 ${hits.length}편`;
    more.hidden = hits.length <= shown;
  };
  tabs.forEach(b => b.addEventListener('click', () => {
    tabs.forEach(x => x.setAttribute('aria-pressed', x === b));
    kind = b.dataset.kind; shown = STEP; render();
  }));
  q.addEventListener('input', () => { shown = STEP; render(); });
  more.addEventListener('click', () => { shown += STEP; render(); });
  render();
}
