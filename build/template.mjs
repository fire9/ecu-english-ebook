export function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function pageHtml(o) {
  const prev = o.prev
    ? `<a id="prev-link" class="pv" href="${esc(o.prev.file)}"><span class="dir kicker">上一章</span><span class="t">${esc(o.prev.title)}</span></a>`
    : `<a id="prev-link" class="pv disabled" aria-hidden="true"></a>`;
  const next = o.next
    ? `<a id="next-link" class="nx" href="${esc(o.next.file)}"><span class="dir kicker">下一章</span><span class="t">${esc(o.next.title)}</span></a>`
    : `<a id="next-link" class="nx disabled" aria-hidden="true"></a>`;

  const cover = o.cover ? `
<section class="act" aria-label="${esc(o.cover.kicker)}">
  <div class="act__inner">
    <div class="act__head">
      <span class="kicker act__chapter">${esc(o.cover.kicker)}</span>
      <span class="kicker folio">${esc(o.cover.folio || '')}</span>
    </div>
    <h1 class="act__title">${o.cover.title}</h1>
    <div class="act__foot">
      <span class="kicker">${esc(o.cover.footLeft || '')}</span>
      <span class="serif-em">${esc(o.cover.footRight || '')}</span>
    </div>
  </div>
</section>` : '';

  return `<!doctype html>
<html lang="zh-CN" data-theme="sepia">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${o.pageTitle === o.bookTitle ? esc(o.bookTitle) : esc(o.pageTitle) + ' · ' + esc(o.bookTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/reader.css?v=${o.version}">
<script>(function(){try{var t=localStorage.getItem('ecu-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'sepia');document.documentElement.setAttribute('data-theme',t);var f=localStorage.getItem('ecu-font');if(f)document.documentElement.style.setProperty('--fs-scale',f);}catch(e){}})();</script>
</head>
<body data-chapter="${esc(o.chapterId)}">
<div class="progress" id="progress" aria-hidden="true"></div>
<header class="topbar">
  <button id="menu-btn" class="iconbtn menu-btn" aria-label="目录">☰</button>
  <span class="brand">${esc(o.bookTitle)}</span>
  <span class="spacer"></span>
  <button id="settings-btn" class="iconbtn" aria-haspopup="true" aria-expanded="false" aria-label="阅读设置">Aa 设置</button>
</header>
<div class="settings" id="settings" hidden></div>
<div class="scrim" id="scrim"></div>
<div class="layout">
  <nav class="toc" id="toc" aria-label="目录"></nav>
  <main class="content">
    ${cover}
    ${o.preBodyHtml || ''}
    <article class="article">${o.bodyHtml}</article>
    <nav class="pager">${prev}${next}</nav>
  </main>
</div>
<button class="totop iconbtn" id="totop" aria-label="回到顶部">↑ 顶部</button>
<div class="lightbox" id="lightbox"><img alt=""></div>
<script src="assets/manifest.js?v=${o.version}"></script>
<script src="assets/reader.js?v=${o.version}" defer></script>
</body>
</html>`;
}
