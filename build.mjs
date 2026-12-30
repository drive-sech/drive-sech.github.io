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
  youtube: 'https://www.youtube.com/@sungeun.church',
};
const MENU = [
  { name: '예배 안내', href: '/worship/times/' },
  { name: '교회 소개', href: '/about/people/' },
  { name: '말씀과 찬양', href: '/sermons/' },
  { name: '교회 소식', href: '/news/bulletin/' },
];
const QUICK = [['예배시간', '/worship/times/'], ['오시는 길', '/worship/location/'], ['차량운행', '/worship/shuttle/'], ['온라인헌금', '/worship/offering/']];

// 이번 주 암송. 아직 입력 시트가 없어 비워 둔다. 비어 있으면 "준비 중입니다"로 나온다.
// SAMPLE=1 node build.mjs 로 만들면 시안의 자리 표시 문구가 들어간 화면을 볼 수 있다 (배포에는 쓰지 않는다).
const SAMPLE = process.env.SAMPLE === '1';
// 오늘의 큐티: 매일성경 읽기표의 날짜와 본문 범위만 data/qt.csv에 둔다.
// 성경 본문과 해설은 저작권이 있어 싣지 않고 매일성경 페이지로 연결한다.
const QT_URL = 'https://sum.su.or.kr:8888/bible/today';
const MEMO = SAMPLE ? { ref: '시편 119:53', no: '53절', verse: '[이번 주 암송 구절이 여기에 글자로 나옵니다]' } : null;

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
    .map(r => ({ date: r['날짜'].replace(/\./g, '-'), kind: r['예배'] || '주일예배', title: r['제목'], scripture: r['성경본문'], preacher: r['설교자'], yt: ytId(r['유튜브'] || ''), tags: (r['주제 키워드'] || '').split(/[,#]/).map(t => t.trim()).filter(Boolean), summary: (r['3줄 요약'] || '').split('\n').map(t => t.trim()).filter(Boolean) }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const seen = {};
  for (const s of [...list].reverse()) { // 같은 날짜가 여러 개면 -2, -3을 붙인다
    seen[s.date] = (seen[s.date] || 0) + 1;
    s.slug = seen[s.date] === 1 ? s.date : `${s.date}-${seen[s.date]}`;
  }
  return list;
}

// 찬양대, 찬양팀 영상 목록 (data/choir.csv, data/praise.csv). 가장 최근 영상이 첫 화면에 나온다
const prepSongs = (rows, title, sub) => rows
  .map(r => ({ date: (r['날짜'] || '').replace(/\./g, '-'), title: r[title], sub: r[sub], yt: ytId(r['유튜브'] || '') }))
  .filter(v => v.date && v.title && v.yt)
  .sort((a, b) => b.date.localeCompare(a.date));

// ---------- 고정 정보 (나중에 시트로 옮길 수 있음) ----------
const WORSHIP = [
  ['주일 1부 예배', '주일 오전 9:00'],
  ['주일 2부 예배', '주일 오전 11:00'],
  ['수요예배', '수요일 오후 8:00'],
  ['금요성령집회', '금요일 오후 8:30'],
  ['새벽기도회', '월–금 오전 6:00'],
];
// 앨범: 드라이브를 연결하기 전까지 여기에 적는다. 맨 위 앨범이 첫 화면에 나온다
const ALBUMS = [
  { name: '25년 봄대청소', photos: [['album-cleaning-1.jpg', '식당 의자를 올리고 바닥을 닦는 교인들'], ['album-cleaning-2.jpg', '주차장을 물청소하는 교인들']] },
  { name: '주방봉사', photos: [['album-kitchen.jpg', '주방에서 음식을 준비하는 교인들']] },
];
const MAP_URL = 'https://map.naver.com/p/search/%EA%B2%BD%EA%B8%B0%EB%8F%84%20%EA%B4%91%EB%AA%85%EC%8B%9C%20%EB%B0%A4%EC%9D%BC%EC%95%88%EB%A1%9C%2037';

// ---------- 화면 조각 ----------
const fmtDate = d => { const [y, m, dd] = d.split('-'); return `${y}년 ${+m}월 ${+dd}일`; };
const video = (id, title) => id
  ? `<div class="video" data-yt="${id}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><button type="button" aria-label="${esc(title)} 영상 재생"><span class="play"></span></button></div>` : '';

const layout = ({ title, body, active = '', desc = SITE.desc, home = false, hero = '' }) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title ? esc(title) + ' | ' : ''}${SITE.name}</title>
<meta name="description" content="${esc(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300..900&family=Noto+Serif+KR:wght@700;900&display=swap">
<link rel="stylesheet" href="/assets/style.css">
</head>
<body${home ? ' class="home"' : ''}>
<a class="skip" href="#main">본문으로 건너뛰기</a>
<div class="gline"></div>
<div class="sky">
<header class="wrap top">
  <a class="mark" href="/"><img src="/assets/img/logo.png" width="600" height="106" alt="내 아버지집 성은교회"></a>
  <button class="menu-btn" type="button" aria-label="메뉴" aria-expanded="false" aria-controls="nav"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
  <nav class="nav" id="nav" aria-label="주 메뉴">${MENU.map(m => `<a href="${m.href}"${active === m.name ? ' aria-current="page"' : ''}>${m.name}</a>`).join('')}</nav>
</header>
${hero}
</div>
<main id="main">${body}</main>
<div class="gline"></div>
<footer class="foot">
  <div class="wrap foot-in">
    <div class="foot-id"><p class="foot-name">성은교회</p><p class="foot-motto">복음 전하는 교회, 영혼 살리는 교회</p></div>
    <nav class="foot-nav" aria-label="바로가기">${QUICK.map(([n, h]) => `<a href="${h}">${n}</a>`).join('')}</nav>
    <address>경기도 광명시 밤일안로 37<br><span>전화 <a href="tel:${SITE.tel}">${SITE.tel}</a> · 팩스 ${SITE.fax}</span><span class="pc"> · </span><span>이메일 <a href="mailto:${SITE.email}">${SITE.email}</a></span></address>
    ${SITE.youtube ? `<a class="foot-yt" href="${SITE.youtube}" target="_blank" rel="noopener">성은교회 유튜브 채널 →</a>` : ''}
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
const refMark = r => esc(r).replace(/\d.*$/, '<span>$&</span>').replace(/:/g, '<i>:</i>');
const passage = (p, soon) => p
  ? `<h2 class="ref">${refMark(p.ref)}</h2>
        <div class="quote" aria-hidden="true">“</div>
        <p class="verse"><b>${esc(p.no)}</b> ${esc(p.verse)}</p>${p.question ? `
        <div class="ask"><p>묵상 질문</p><p>${esc(p.question)}</p></div>` : ''}`
  : `<h2 class="ref">준비 중입니다</h2>
        <p class="verse">${soon}</p>`;

// 한국 날짜 (YYYY-MM-DD)
const kstDate = (t = Date.now()) => new Date(t + 9 * 36e5).toISOString().slice(0, 10);
const dayLabel = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${'일월화수목금토'[new Date(d).getUTCDay()]}요일`;
// 만든 날의 본문을 먼저 넣어 두고, 화면을 열 때 site.js가 그날 본문으로 바꾼다
const qtPanel = qt => {
  const d = kstDate(), days = Object.fromEntries(Object.entries(qt).filter(([k]) => k >= kstDate(Date.now() - 864e5)));
  return `<p class="eyebrow"><span class="pc">오늘의 큐티</span><span class="day" id="qt-day">${dayLabel(d)}</span></p>
        <h2 class="ref" id="qt-ref">${refMark(qt[d] || '오늘의 말씀')}</h2>
        <p class="verse">매일성경 순서를 따라 함께 묵상합니다.</p>
        <p><a class="btn" href="${QT_URL}" target="_blank" rel="noopener">매일성경에서 본문과 해설 읽기</a></p>
        <script>window.QT=${JSON.stringify(days).replace(/</g, '\\u003c')};</script>`;
};

const todayHero = qt => `<section class="wrap today" aria-label="오늘의 큐티와 이번 주 암송">
    <h1 class="sr">성은교회</h1>
    <div class="utabs" role="tablist" aria-label="큐티와 암송">
      <button type="button" role="tab" id="tab-qt" aria-controls="qt" aria-selected="true">오늘의 큐티</button>
      <button type="button" role="tab" id="tab-memo" aria-controls="memo" aria-selected="false" tabindex="-1">이번 주 암송</button>
    </div>
    <div class="panel on" id="qt">
        ${qtPanel(qt)}
    </div>
    <div class="panel memo" id="memo">
        <p class="eyebrow"><span class="pc">이번 주 암송</span></p>
        ${passage(MEMO, '이번 주에 함께 외울 말씀이 이 자리에 나옵니다.')}
    </div>
  </section>`;

const tileThumb = v => v ? `<img src="https://i.ytimg.com/vi/${v.yt}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><span class="play"></span>` : '';

// 가장 최근 설교가 7일 안의 것일 때만 "이번 주 말씀"이라고 부른다
const isThisWeek = d => Date.now() - Date.parse(`${d}T00:00:00+09:00`) < 8 * 864e5;

function home(sermons, choir, praise, qt) {
  const s = sermons[0];
  return layout({ home: true, hero: todayHero(qt), body: `
<section class="band">
  <div class="wrap">
    <h2 class="sec"><span class="num" aria-hidden="true">01</span>${isThisWeek(s.date) ? '이번 주 말씀' : '최근 말씀'}</h2>
    <div class="word">
      ${video(s.yt, s.title)}
      <div class="word-txt">
        <p class="kind">${s.kind === '주일예배' ? '주일 설교' : esc(s.kind)} · <time datetime="${s.date}">${fmtDate(s.date)}</time></p>
        <h3><a href="/sermons/${s.slug}/">${esc(s.title)}</a></h3>
        <p class="by">${[s.scripture, s.preacher].filter(Boolean).map(esc).join(' · ')}</p>
        ${s.tags.length ? `<p class="tags">${s.tags.map(t => `<span># ${esc(t)}</span>`).join('')}</p>` : ''}
        ${s.summary.length ? `<div class="sum"><p>3줄 요약</p><ol>${s.summary.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
        <a class="btn soft" href="/sermons/">지난 설교 보기</a>
      </div>
    </div>
  </div>
</section>
<section class="band ivory">
  <div class="wrap">
    <h2 class="sec"><span class="num" aria-hidden="true">02</span>교회 소식과 찬양</h2>
    <div class="tiles">
      <a class="tile album" href="/news/album/"><img src="/assets/img/${ALBUMS[0].photos[0][0]}" alt="${ALBUMS[0].photos[0][1]}" loading="lazy"><span class="cap"><span>최근 앨범</span><b>${ALBUMS[0].name}</b></span></a>
      <a class="tile bulletin" href="/news/bulletin/"><img src="/assets/img/bulletin.jpg" alt="" loading="lazy"><span class="cap"><b>주보</b></span></a>
      <a class="tile choir" href="/choir/">${tileThumb(choir[0])}<span class="cap"><b>찬양대</b></span></a>
      <a class="tile praise" href="/praise/">${tileThumb(praise[0])}<span class="cap"><b>찬양팀</b></span></a>
    </div>
  </div>
</section>` });
}

// 예배시간·오시는 길: 예전 첫 화면에 있던 내용을 각 페이지로 옮겼다
const timesPage = () => layout({ title: '예배시간', active: '예배 안내', body: `
<section class="wrap page"><h1 class="page-title">예배시간</h1>
  <table class="times"><tbody>${WORSHIP.map(([n, t]) => `<tr><th scope="row">${n}</th><td>${t}</td></tr>`).join('')}</tbody></table>
  <p class="lead">교회학교와 부서별 예배 시간은 다음 단계에서 채웁니다.</p></section>` });
const albumPage = () => layout({ title: '교회앨범', active: '교회 소식', body: `
<section class="wrap page"><h1 class="page-title">교회앨범</h1>
  ${ALBUMS.map(a => `<h2 class="year">${a.name}</h2><div class="photos">${a.photos.map(([f, alt]) => `<img src="/assets/img/${f}" width="480" height="480" alt="${alt}" loading="lazy">`).join('')}</div>`).join('')}</section>` });
const bulletinPage = () => layout({ title: '교회주보', active: '교회 소식', body: `
<section class="wrap page"><h1 class="page-title">교회주보</h1>
  <a href="/assets/img/bulletin.jpg"><img class="sheet" src="/assets/img/bulletin.jpg" width="600" height="853" alt="주보 안내면: 교회 비전, 섬기는 이들, 예배 안내, 찾아오시는 길"></a>
  <p class="lead">주보를 누르면 사진만 크게 볼 수 있습니다.</p></section>` });
const songPage = (title, list) => layout({ title, active: '말씀과 찬양', body: `
<section class="wrap page"><h1 class="page-title">${title}</h1>
  ${video(list[0].yt, list[0].title)}
  <p class="now"><b>${esc(list[0].title)}</b><br>${esc(list[0].sub)}, ${fmtDate(list[0].date)}</p>
  ${list.length > 1 ? `<h2 class="year">지난 찬양</h2>
  <ol class="rows">${list.slice(1).map(v => `<li><a class="row" href="https://www.youtube.com/watch?v=${v.yt}" target="_blank" rel="noopener"><time datetime="${v.date}">${+v.date.slice(5, 7)}.${v.date.slice(8)}</time><span class="row-main"><span class="row-title">${esc(v.title)}</span><span class="row-sub">${esc(v.sub)}</span></span></a></li>`).join('')}</ol>` : ''}
  <p><a class="text-link" href="${SITE.youtube}" target="_blank" rel="noopener">유튜브 채널에서 더 보기</a></p></section>` });
const locationPage = () => layout({ title: '오시는 길', active: '예배 안내', body: `
<section class="wrap page"><h1 class="page-title">오시는 길</h1>
  <p class="addr">경기도 광명시 밤일안로 37<br>(하안동 876-1)</p>
  <p>전화 <a href="tel:${SITE.tel}">${SITE.tel}</a></p>
  <p class="links"><a class="btn" href="${MAP_URL}" target="_blank" rel="noopener">네이버 지도에서 보기</a><a class="text-link" href="/worship/shuttle/">교회 차량 운행 안내</a></p></section>` });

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
const choir = prepSongs(await loadCSV('CHOIR_CSV_URL', 'choir.csv'), '곡명', '찬양대');
const praise = prepSongs(await loadCSV('PRAISE_CSV_URL', 'praise.csv'), '팀', '예배');
const qt = Object.fromEntries((await loadCSV('QT_CSV_URL', 'qt.csv')).filter(r => r['날짜'] && r['본문']).map(r => [r['날짜'], r['본문']]));
await fs.rm(DIST, { recursive: true, force: true });
await fs.cp(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });
await write('index.html', home(sermons, choir, praise, qt));
await write('sermons/index.html', sermonList(sermons));
for (let i = 0; i < sermons.length; i++) await write(`sermons/${sermons[i].slug}/index.html`, sermonPage(sermons[i], sermons[i + 1], sermons[i - 1]));
for (const [p, t, a] of [['worship/shuttle', '차량운행', '예배 안내'], ['worship/offering', '온라인헌금', '예배 안내'], ['about/people', '섬기는이들', '교회 소개']])
  await write(`${p}/index.html`, placeholder(t, a));
await write('worship/times/index.html', timesPage());
await write('choir/index.html', choir.length ? songPage('찬양대', choir) : placeholder('찬양대', '말씀과 찬양'));
await write('praise/index.html', praise.length ? songPage('찬양팀', praise) : placeholder('찬양팀', '말씀과 찬양'));
await write('news/album/index.html', albumPage());
await write('news/bulletin/index.html', bulletinPage());
await write('worship/location/index.html', locationPage());
await write('404.html', layout({ title: '페이지를 찾을 수 없습니다', body: `<section class="wrap page"><h1 class="page-title">페이지를 찾을 수 없습니다</h1><p class="lead">주소가 바뀌었거나 없는 페이지입니다.</p><p><a class="text-link" href="/">처음 화면으로</a></p></section>` }));
await write('.nojekyll', '');
if (process.env.SITE_DOMAIN) await write('CNAME', process.env.SITE_DOMAIN);
console.log(`완료: 설교 ${sermons.length}건 → dist/`);
