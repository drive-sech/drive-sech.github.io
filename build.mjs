// 성은교회 홈페이지 빌드 스크립트
// 데이터(CSV)를 읽어 dist/ 폴더에 정적 HTML을 만든다.
// SERMONS_CSV_URL 환경변수가 있으면 구글 시트(웹에 게시한 CSV)에서, 없으면 data/sermons.csv에서 읽는다.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const DIST = path.join(ROOT, 'dist');
const SITE = {
  name: '성은교회',
  desc: '경기도 광명시 밤일안로 37 · 대한예수교장로회 합동 · 담임 최수림 목사',
  address: '(우)14260 경기도 광명시 밤일안로 37',
  tel: '02-865-2049', fax: '02-865-2054', email: 'sepc.korea@gmail.com',
  youtube: 'https://www.youtube.com/',
};
const MENU = [
  { name: '예배 안내', href: '/worship/times/' },
  { name: '교회 소개', href: '/about/people/' },
  { name: '말씀과 찬양', href: '/sermons/' },
  { name: '교회 소식', href: '/news/bulletin/' },
];

// ---------- 데이터 ----------
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = ''; if (row.some(v => v !== '')) rows.push(row); row = [];
    } else cur += c;
  }
  row.push(cur); if (row.some(v => v !== '')) rows.push(row);
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
async function loadCSV(envName, file) {
  const url = process.env[envName];
  if (url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${envName} 읽기 실패: ${res.status}`);
    return parseCSV(await res.text());
  }
  // data/ 안에서 이름이 file로 시작하는 CSV를 모두 합친다 (예: sermons-1.csv, sermons-2.csv)
  const base = file.replace(/\.csv$/, '');
  const names = (await fs.readdir(path.join(ROOT, 'data'))).filter(n => n.startsWith(base) && n.endsWith('.csv')).sort();
  const parts = await Promise.all(names.map(n => fs.readFile(path.join(ROOT, 'data', n), 'utf8')));
  return parts.flatMap(parseCSV);
}
const ytId = u => (u.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || [])[1] || '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function prepSermons(rows) {
  const list = rows
    .filter(r => r['날짜'] && r['제목'])
    .map(r => ({ date: r['날짜'].replace(/\./g, '-'), kind: r['예배'] || '주일예배', title: r['제목'], scripture: r['성경본문'], preacher: r['설교자'], yt: ytId(r['유튜브'] || '') }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const seen = {};
  for (const s of [...list].reverse()) { // 같은 날짜가 여러 개면 -2, -3을 붙인다
    seen[s.date] = (seen[s.date] || 0) + 1;
    s.slug = seen[s.date] === 1 ? s.date : `${s.date}-${seen[s.date]}`;
  }
  return list;
}

// ---------- 화면 조각 ----------
const fmtDate = d => { const [y, m, dd] = d.split('-'); return `${y}년 ${+m}월 ${+dd}일`; };
const video = (id, title) => id
  ? `<div class="video" data-yt="${id}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><button aria-label="${esc(title)} 영상 재생"><span></span></button></div>` : '';

const layout = ({ title, body, active = '' }) => `<!doctype html>
<html lang="ko" data-theme="a">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title ? esc(title) + ' | ' : ''}${SITE.name}</title>
<meta name="description" content="${esc(SITE.desc)}">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/assets/style.css">
<script>try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
</head>
<body>
<header class="top">
  <div class="wrap top-in">
    <a class="logo" href="/">성은교회</a>
    <button class="menu-btn" aria-label="메뉴 열기" aria-expanded="false">메뉴</button>
    <nav class="nav">${MENU.map(m => `<a href="${m.href}"${active === m.name ? ' aria-current="page"' : ''}>${m.name}</a>`).join('')}</nav>
  </div>
</header>
<main>${body}</main>
<footer class="foot">
  <div class="wrap">
    <strong>${SITE.name}</strong>
    <p>${SITE.address}</p>
    <p>전화 <a href="tel:${SITE.tel}">${SITE.tel}</a> · 팩스 ${SITE.fax} · <a href="mailto:${SITE.email}">${SITE.email}</a></p>
    <p class="copy">© SUNGEUN CHURCH</p>
  </div>
</footer>
<div class="pilot">시범 사이트 · 디자인 <button data-set="a">A 깔끔한 흰색</button><button data-set="b">B 따뜻한 종이</button></div>
<script src="/assets/site.js"></script>
</body>
</html>`;

const sermonCard = s => `<a class="card" href="/sermons/${s.slug}/">
  <span class="thumb">${s.yt ? `<img src="https://i.ytimg.com/vi/${s.yt}/mqdefault.jpg" alt="" loading="lazy">` : ''}</span>
  <span class="meta"><span class="tag">${esc(s.kind)}</span> ${fmtDate(s.date)}</span>
  <span class="title">${esc(s.title)}</span>
  <span class="sub">${esc(s.scripture)}</span>
</a>`;

// ---------- 페이지 ----------
function home(sermons) {
  const [latest, ...rest] = sermons;
  return layout({ body: `
<section class="hero"><div class="wrap">
  <p class="eyebrow">아름다운 내 아버지 집</p>
  <h1>성은교회에 오신 여러분을<br>환영합니다</h1>
  <div class="quick">
    <a href="/worship/times/">예배시간</a><a href="/worship/location/">오시는 길</a><a href="/news/album/">교회앨범</a><a href="/worship/offering/">온라인헌금</a>
  </div>
</div></section>
<section class="wrap block">
  <div class="block-head"><h2>이번 주 설교</h2><a href="/sermons/">전체 보기</a></div>
  <div class="feature">
    ${video(latest.yt, latest.title)}
    <div>
      <p class="meta"><span class="tag">${esc(latest.kind)}</span> ${fmtDate(latest.date)}</p>
      <h3><a href="/sermons/${latest.slug}/">${esc(latest.title)}</a></h3>
      <p class="sub">${esc(latest.scripture)}${latest.preacher ? ' · ' + esc(latest.preacher) : ''}</p>
    </div>
  </div>
</section>
<section class="wrap block">
  <div class="block-head"><h2>지난 설교</h2></div>
  <div class="grid">${rest.slice(0, 6).map(sermonCard).join('')}</div>
</section>` });
}

function sermonList(sermons) {
  const data = sermons.map(s => ({ d: s.date, k: s.kind, t: s.title, s: s.scripture, p: s.preacher, y: s.yt, u: s.slug }));
  return layout({ title: '예배설교', active: '말씀과 찬양', body: `
<section class="wrap block">
  <h1 class="page-title">예배설교</h1>
  <div class="tools">
    <div class="tabs" role="tablist">
      <button class="on" data-kind="">전체</button><button data-kind="주일예배">주일예배</button><button data-kind="특별예배">특별예배</button>
    </div>
    <input type="search" id="q" placeholder="제목·성경본문 검색" aria-label="설교 검색">
  </div>
  <p class="count" id="count"></p>
  <div class="grid" id="list">${sermons.slice(0, 12).map(sermonCard).join('')}</div>
  <button class="more" id="more">더 보기</button>
</section>
<script>window.SERMONS=${JSON.stringify(data).replace(/</g, '\\u003c')};</script>` });
}

function sermonPage(s, prev, next) {
  return layout({ title: s.title, active: '말씀과 찬양', body: `
<article class="wrap block narrow">
  <p class="crumb"><a href="/sermons/">예배설교</a></p>
  <p class="meta"><span class="tag">${esc(s.kind)}</span> ${fmtDate(s.date)}</p>
  <h1 class="page-title">${esc(s.title)}</h1>
  <dl class="facts"><div><dt>성경본문</dt><dd>${esc(s.scripture) || '-'}</dd></div>${s.preacher ? `<div><dt>설교자</dt><dd>${esc(s.preacher)}</dd></div>` : ''}</dl>
  ${video(s.yt, s.title)}
  <nav class="pager">
    ${next ? `<a href="/sermons/${next.slug}/">← 다음 설교<br><span>${esc(next.title)}</span></a>` : '<span></span>'}
    ${prev ? `<a class="r" href="/sermons/${prev.slug}/">이전 설교 →<br><span>${esc(prev.title)}</span></a>` : '<span></span>'}
  </nav>
</article>` });
}

const placeholder = (title, active) => layout({ title, active, body: `
<section class="wrap block narrow"><h1 class="page-title">${title}</h1><p class="sub">시범 사이트에서는 예배설교만 만들어 두었습니다. 이 페이지는 3단계에서 채웁니다.</p><p><a href="/sermons/">예배설교 보기 →</a></p></section>` });

// ---------- 출력 ----------
async function write(rel, html) {
  const file = path.join(DIST, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html);
}

const sermons = prepSermons(await loadCSV('SERMONS_CSV_URL', 'sermons.csv'));
await fs.rm(DIST, { recursive: true, force: true });
await fs.cp(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });
await write('index.html', home(sermons));
await write('sermons/index.html', sermonList(sermons));
for (let i = 0; i < sermons.length; i++) await write(`sermons/${sermons[i].slug}/index.html`, sermonPage(sermons[i], sermons[i + 1], sermons[i - 1]));
for (const [p, t, a] of [['worship/times', '예배시간', '예배 안내'], ['worship/location', '오시는 길', '예배 안내'], ['worship/offering', '온라인헌금', '예배 안내'], ['about/people', '섬기는이들', '교회 소개'], ['news/bulletin', '교회주보', '교회 소식'], ['news/album', '교회앨범', '교회 소식']])
  await write(`${p}/index.html`, placeholder(t, a));
await write('404.html', layout({ title: '페이지를 찾을 수 없습니다', body: `<section class="wrap block narrow"><h1 class="page-title">페이지를 찾을 수 없습니다</h1><p><a href="/">처음으로</a></p></section>` }));
await write('.nojekyll', '');
if (process.env.SITE_DOMAIN) await write('CNAME', process.env.SITE_DOMAIN);
console.log(`완료: 설교 ${sermons.length}건 → dist/`);
