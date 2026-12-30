// 모바일 메뉴
const btn = document.querySelector('.menu-btn'), nav = document.getElementById('nav');
btn?.addEventListener('click', () => { const open = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', open); });

// 휴대폰 첫 화면: 오늘의 큐티 / 이번 주 암송 탭 (좌우 화살표 키도 된다)
const utabs = [...document.querySelectorAll('.utabs button')];
const pick = b => utabs.forEach(t => {
  const on = t === b;
  t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
  document.getElementById(t.getAttribute('aria-controls')).classList.toggle('on', on);
});
utabs.forEach((b, i) => {
  b.addEventListener('click', () => pick(b));
  b.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const n = utabs[1 - i]; pick(n); n.focus(); } });
});

// 오늘의 큐티: 한국 날짜에 맞는 본문으로 바꾼다. 켜 둔 화면을 다시 볼 때도 확인한다
if (window.QT) {
  const showQt = () => {
    const k = new Date(Date.now() + 9 * 36e5), d = k.toISOString().slice(0, 10);
    document.getElementById('qt-day').textContent = `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 ${'일월화수목금토'[k.getUTCDay()]}요일`;
    document.getElementById('qt-ref').innerHTML = (QT[d] || '오늘의 말씀').replace(/[&<>]/g, '').replace(/\d.*$/, '<span>$&</span>').replace(/:/g, '<i>:</i>');
  };
  showQt();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) showQt(); });
}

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
