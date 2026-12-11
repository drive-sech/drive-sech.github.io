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

// ---------- 고정 정보 (나중에 시트로 옮길 수 있음) ----------
const WORSHIP = [
  ['주일 1부 예배', '주일 오전 9:00'],
  ['주일 2부 예배', '주일 오전 11:00'],
  ['수요예배', '수요일 오후 8:00'],
  ['금요성령집회', '금요일 오후 8:30'],
  ['새벽기도회', '월–금 오전 6:00'],
];
const MAP_URL = 'https://map.naver.com/p/search/%EA%B2%BD%EA%B8%B0%EB%8F%84%20%EA%B4%91%EB%AA%85%EC%8B%9C%20%EB%B0%A4%EC%9D%BC%EC%95%88%EB%A1%9C%2037';

// ---------- 화면 조각 ----------
const fmtDate = d => { const [y, m, dd] = d.split('-'); return `${y}년 ${+m}월 ${+dd}일`; };
const video = (id, title) => id
  ? `<div class="video" data-yt="${id}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><button type="button" aria-label="${esc(title)} 영상 재생"><span class="play"></span></button></div>` : '';

const layout = ({ title, body, active = '', desc = SITE.desc }) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title ? esc(title) + ' | ' : ''}${SITE.name}</title>
<meta name="description" content="${esc(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/assets/style.css">
</head>
<body>
<a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="top">
  <div class="wrap top-in">
    <a class="mark" href="/">성은교회</a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="nav">메뉴</button>
    <nav class="nav" id="nav" aria-label="주 메뉴">${MENU.map(m => `<a href="${m.href}"${active === m.name ? ' aria-current="page"' : ''}>${m.name}</a>`).join('')}</nav>
  </div>
</header>
<main id="main">${body}</main>
<footer class="foot">
  <div class="wrap foot-in">
    <p class="foot-name">대한예수교장로회 성은교회</p>
    <address>${SITE.address}<br>전화 <a href="tel:${SITE.tel}">${SITE.tel}</a>, 팩스 ${SITE.fax}<br><a href="mailto:${SITE.email}">${SITE.email}</a></address>
  </div>
</footer>
<script src="/assets/site.js"></script>
</body>
</html>`;

const sermonRow = s => `<li><a class="row" href="/sermons/${s.slug}/">
  <time datetime="${s.date}">${+s.date.slice(5, 7)}.${s.date.slice(8)}</time>
  <span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(s.scripture)}</span></span>
  ${s.kind === '특별예배' ? '<span class="row-kind">특별예배</span>' : ''}
</a></li>`;

// ---------- 페이지 ----------
function home(sermons) {
  const [latest, ...rest] = sermons;
  return layout({ body: `
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-words">
      <h1>아름다운<br>내 아버지 집</h1>
      <p>경기도 광명시 밤일안로 37<br>대한예수교장로회(합동) 성은교회</p>
    </div>
    <article class="this-week">
      <h2>이번 주일 설교</h2>
      ${video(latest.yt, latest.title)}
      <p class="tw-date"><time datetime="${latest.date}">${fmtDate(latest.date)}</time></p>
      <h3><a href="/sermons/${latest.slug}/">${esc(latest.title)}</a></h3>
      <p class="tw-sub">${esc(latest.scripture)}${latest.preacher ? `<br>${esc(latest.preacher)}` : ''}</p>
    </article>
  </div>
</section>
<section class="wrap visit">
  <div>
    <h2>예배 시간</h2>
    <table class="times">
      <tbody>${WORSHIP.map(([n, t]) => `<tr><th scope="row">${n}</th><td>${t}</td></tr>`).join('')}</tbody>
    </table>
    <a class="text-link" href="/worship/times/">교회학교와 부서별 예배 시간</a>
  </div>
  <div>
    <h2>오시는 길</h2>
    <p class="addr">경기도 광명시 밤일안로 37<br>(하안동 876-1)</p>
    <p>전화 <a href="tel:${SITE.tel}">${SITE.tel}</a></p>
    <p class="links"><a class="btn" href="${MAP_URL}" target="_blank" rel="noopener">네이버 지도에서 보기</a><a class="text-link" href="/worship/shuttle/">교회 차량 운행 안내</a></p>
  </div>
</section>
<section class="wrap recent">
  <div class="sec-head"><h2>지난 설교</h2><a class="text-link" href="/sermons/">설교 전체 보기</a></div>
  <ol class="rows">${rest.slice(0, 5).map(sermonRow).join('')}</ol>
</section>` });
}

function sermonList(sermons) {
  const data = sermons.map(s => ({ d: s.date, k: s.kind, t: s.title, s: s.scripture, p: s.preacher, u: s.slug }));
  return layout({ title: '예배설교', active: '말씀과 찬양', body: `
<section class="wrap page">
  <h1 class="page-title">예배설교</h1>
  <div class="tools">
    <div class="tabs" role="group" aria-label="예배 종류">
      <button type="button" aria-pressed="true" data-kind="">전체</button><button type="button" aria-pressed="false" data-kind="주일예배">주일예배</button><button type="button" aria-pressed="false" data-kind="특별예배">특별예배</button>
    </div>
    <label class="search"><span class="sr">설교 검색</span><input type="search" id="q" placeholder="제목, 성경본문으로 찾기"></label>
  </div>
  <p class="count" id="count" aria-live="polite">설교 ${sermons.length}편</p>
  <div id="list"><ol class="rows">${sermons.slice(0, 30).map(sermonRow).join('')}</ol></div>
  <button class="btn more" type="button" id="more">더 보기</button>
</section>
<script>window.SERMONS=${JSON.stringify(data).replace(/</g, '\\u003c')};</script>` });
}

function sermonPage(s, older, newer) {
  return layout({ title: s.title, active: '말씀과 찬양', desc: `${fmtDate(s.date)} ${s.kind} 설교, ${s.scripture}`, body: `
<article class="wrap page sermon">
  <a class="back" href="/sermons/">예배설교 목록</a>
  <p class="s-date"><time datetime="${s.date}">${fmtDate(s.date)}</time>, ${esc(s.kind)}</p>
  <h1 class="page-title">${esc(s.title)}</h1>
  <p class="s-sub">${esc(s.scripture)}${s.preacher ? `<br>${esc(s.preacher)}` : ''}</p>
  ${video(s.yt, s.title)}
  <nav class="pager" aria-label="다른 설교">
    ${older ? `<a href="/sermons/${older.slug}/"><span>이전 설교</span>${esc(older.title)}</a>` : '<span></span>'}
    ${newer ? `<a class="r" href="/sermons/${newer.slug}/"><span>다음 설교</span>${esc(newer.title)}</a>` : '<span></span>'}
  </nav>
</article>` });
}

const placeholder = (title, active) => layout({ title, active, body: `
<section class="wrap page"><h1 class="page-title">${title}</h1><p class="lead">이 페이지는 다음 단계에서 채웁니다. 지금은 예배설교만 옮겨져 있습니다.</p><p><a class="text-link" href="/sermons/">예배설교 보기</a></p></section>` });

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
for (const [p, t, a] of [['worship/times', '예배시간', '예배 안내'], ['worship/location', '오시는 길', '예배 안내'], ['worship/shuttle', '차량운행', '예배 안내'], ['worship/offering', '온라인헌금', '예배 안내'], ['about/people', '섬기는이들', '교회 소개'], ['news/bulletin', '교회주보', '교회 소식'], ['news/album', '교회앨범', '교회 소식']])
  await write(`${p}/index.html`, placeholder(t, a));
await write('404.html', layout({ title: '페이지를 찾을 수 없습니다', body: `<section class="wrap page"><h1 class="page-title">페이지를 찾을 수 없습니다</h1><p class="lead">주소가 바뀌었거나 없는 페이지입니다.</p><p><a class="text-link" href="/">처음 화면으로</a></p></section>` }));
await write('.nojekyll', '');
if (process.env.SITE_DOMAIN) await write('CNAME', process.env.SITE_DOMAIN);
console.log(`완료: 설교 ${sermons.length}건 → dist/`);
