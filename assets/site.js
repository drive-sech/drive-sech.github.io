// 모바일 메뉴
const btn = document.querySelector('.menu-btn'), nav = document.querySelector('.nav');
btn?.addEventListener('click', () => { const o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });

// 유튜브: 썸네일을 누르면 그때 영상을 불러온다 (페이지가 빨리 뜨도록)
document.addEventListener('click', e => {
  const v = e.target.closest('.video'); if (!v || v.querySelector('iframe')) return;
  v.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${v.dataset.yt}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="설교 영상"></iframe>`;
});

// 시범 사이트 디자인 전환
const setTheme = t => { document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) {} document.querySelectorAll('.pilot button').forEach(b => b.classList.toggle('on', b.dataset.set === t)); };
document.querySelectorAll('.pilot button').forEach(b => b.addEventListener('click', () => setTheme(b.dataset.set)));
setTheme(document.documentElement.dataset.theme || 'a');

// 설교 목록: 분류·검색·더 보기
if (window.SERMONS) {
  const list = document.getElementById('list'), count = document.getElementById('count'), more = document.getElementById('more'), q = document.getElementById('q');
  let kind = '', shown = 12;
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = d => { const [y, m, dd] = d.split('-'); return `${y}년 ${+m}월 ${+dd}일`; };
  const card = s => `<a class="card" href="/sermons/${s.u}/"><span class="thumb">${s.y ? `<img src="https://i.ytimg.com/vi/${s.y}/mqdefault.jpg" alt="" loading="lazy">` : ''}</span><span class="meta"><span class="tag">${esc(s.k)}</span> ${fmt(s.d)}</span><span class="title">${esc(s.t)}</span><span class="sub">${esc(s.s)}</span></a>`;
  const render = () => {
    const term = q.value.trim().toLowerCase();
    const hits = SERMONS.filter(s => (!kind || s.k === kind) && (!term || (s.t + ' ' + s.s + ' ' + s.p).toLowerCase().includes(term)));
    list.innerHTML = hits.slice(0, shown).map(card).join('');
    count.textContent = `${hits.length}편`;
    more.hidden = hits.length <= shown;
  };
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    kind = b.dataset.kind; shown = 12; render();
  }));
  q.addEventListener('input', () => { shown = 12; render(); });
  more.addEventListener('click', () => { shown += 12; render(); });
  render();
}
