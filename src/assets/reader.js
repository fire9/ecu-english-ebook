(function () {
  'use strict';
  document.body.classList.add('js');

  var M = window.__ECU_MANIFEST__ || { chapters: [] };
  var docEl = document.documentElement;
  var chapterId = document.body.getAttribute('data-chapter');

  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }

  /* —— 主题（编辑墨水 3 套调色板）—— */
  var THEMES = [{ id: 'light', label: '墨水经典' }, { id: 'sepia', label: '牛皮纸' }, { id: 'dark', label: '墨' }];
  function setTheme(id) { docEl.setAttribute('data-theme', id); LS.set('ecu-theme', id); }

  /* —— 字号 —— */
  var STEPS = [0.9, 1, 1.12, 1.25, 1.4];
  function curFont() { return parseFloat(getComputedStyle(docEl).getPropertyValue('--fs-scale')) || 1; }
  function setFont(v) { docEl.style.setProperty('--fs-scale', String(v)); LS.set('ecu-font', String(v)); }
  function bumpFont(d) { var i = STEPS.indexOf(curFont()); if (i < 0) i = 1; i = Math.max(0, Math.min(STEPS.length - 1, i + d)); setFont(STEPS[i]); }

  /* —— 阅读字体（按需懒加载；默认系统字体，可离线）—— */
  var FONTS = [
    { id: 'system', label: '系统默认（无需下载）' },
    { id: 'noto', label: '思源黑体 Noto Sans SC', stack: "'Noto Sans SC'", css: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap' },
    { id: 'oppo', label: 'OPPO Sans', stack: "'OPPOSans'", css: 'https://fonts.cdnfonts.com/css/opposans' },
    { id: 'puhui', label: '阿里巴巴普惠体', stack: "'Alibaba PuHuiTi'", face: "@font-face{font-family:'Alibaba PuHuiTi';font-display:swap;src:url('https://cdn.jsdelivr.net/gh/IlysvlVEizbr/via-font@0.3/AliPuHui.woff2') format('woff2')}" },
    { id: 'wenkai', label: '霞鹜文楷 · 屏读', stack: "'LXGW WenKai Screen'", css: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont/style.css' },
  ];
  function fontById(id) { for (var i = 0; i < FONTS.length; i++) if (FONTS[i].id === id) return FONTS[i]; return FONTS[0]; }
  function loadFont(f) {
    if (!f || f.loaded || f.id === 'system') return;
    if (f.css) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f.css; document.head.appendChild(l); }
    else if (f.face) { var s = document.createElement('style'); s.textContent = f.face; document.head.appendChild(s); }
    f.loaded = true;
  }
  function applyFont(id) {
    var f = fontById(id);
    loadFont(f);
    docEl.style.setProperty('--font-reading', f.id === 'system' ? 'var(--font-body)' : f.stack + ', var(--font-body)');
    LS.set('ecu-readfont', f.id);
  }

  /* —— 目录 —— */
  var toc = $('#toc'), scrim = $('#scrim');
  function buildTOC() {
    if (!toc) return;
    var ol = el('ol');
    M.chapters.forEach(function (ch) {
      var li = el('li');
      var a = el('a', 'chap' + (ch.id === chapterId ? ' current' : '')); a.href = ch.file; a.textContent = ch.title; li.appendChild(a);
      if (ch.id === chapterId && ch.headings) {
        ch.headings.forEach(function (h) {
          if (h.level > 3) return;
          var sa = el('a', 'sub' + (h.level === 3 ? ' sub2' : '')); sa.href = '#' + h.id; sa.textContent = h.text; sa.setAttribute('data-h', h.id); li.appendChild(sa);
        });
      }
      ol.appendChild(li);
    });
    toc.innerHTML = '';
    toc.appendChild(el('div', 'toc__head kicker', '目录 · Contents'));
    toc.appendChild(ol);
  }
  function openTOC(o) { if (!toc) return; toc.classList.toggle('open', o); if (scrim) scrim.classList.toggle('show', o); }

  function initSpy() {
    var links = {}; $all('a[data-h]', toc).forEach(function (a) { links[a.getAttribute('data-h')] = a; });
    var ids = Object.keys(links); if (!ids.length || !('IntersectionObserver' in window)) return;
    var obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { $all('a[data-h]', toc).forEach(function (a) { a.classList.remove('current'); }); var a = links[e.target.id]; if (a) a.classList.add('current'); }
      });
    }, { rootMargin: '-12% 0px -75% 0px' });
    ids.forEach(function (id) { var t = document.getElementById(id); if (t) obs.observe(t); });
  }

  /* —— 进度 + 位置记忆 —— */
  var bar = $('#progress'), totop = $('#totop');
  var posKey = 'ecu-pos-' + chapterId, saveT;
  function savePos() { clearTimeout(saveT); saveT = setTimeout(function () { LS.set(posKey, String(window.scrollY)); LS.set('ecu-last', chapterId); }, 250); }
  function restorePos() { var y = LS.get(posKey); if (y != null) window.scrollTo(0, parseInt(y, 10) || 0); }
  function onScroll() {
    var h = document.documentElement, max = h.scrollHeight - h.clientHeight, p = max > 0 ? h.scrollTop / max : 0;
    if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
    if (totop) totop.classList.toggle('show', h.scrollTop > 700);
    savePos();
  }

  /* —— 脚注弹层 —— */
  var pop;
  function closePop() { if (pop) { pop.remove(); pop = null; document.removeEventListener('click', outside, true); } }
  function outside(e) { if (pop && !pop.contains(e.target) && !e.target.closest('.footnote-ref')) closePop(); }
  function showFn(a) {
    closePop();
    var id = a.getAttribute('data-fn') || (a.getAttribute('href') || '').replace(/^#/, '');
    var src = id && document.getElementById(id); if (!src) return;
    var html = src.innerHTML.replace(/<a[^>]*class="footnote-backref"[^>]*>[\s\S]*?<\/a>/g, '');
    pop = el('div', 'fn-popover'); pop.appendChild(el('button', 'fn-close', '✕')); pop.appendChild(el('div', null, html));
    document.body.appendChild(pop);
    var r = a.getBoundingClientRect();
    pop.style.top = (window.scrollY + r.bottom + 8) + 'px';
    pop.style.left = Math.max(8, window.scrollX + Math.min(r.left, window.innerWidth - pop.offsetWidth - 16)) + 'px';
    pop.querySelector('.fn-close').onclick = closePop;
    setTimeout(function () { document.addEventListener('click', outside, true); }, 0);
  }

  /* —— 灯箱 —— */
  var lb = $('#lightbox'), lbImg = lb && lb.querySelector('img');
  function openLb(s) { if (lb) { lbImg.src = s; lb.classList.add('open'); } }
  function closeLb() { if (lb) lb.classList.remove('open'); }

  /* —— 翻页（View Transitions）—— */
  function go(href) { if (!href) return; if (document.startViewTransition) document.startViewTransition(function () { location.href = href; }); else location.href = href; }

  /* —— 阅读设置弹层（主题 / 字号 / 字体）—— */
  var sbtn, sbox;
  function buildSettings() {
    sbox = $('#settings'); if (!sbox) return;
    var themeRow = THEMES.map(function (t) { return '<button class="chip" data-theme-set="' + t.id + '">' + t.label + '</button>'; }).join('');
    var fontRows = FONTS.map(function (f) { return '<button class="fontopt" data-font="' + f.id + '"><span class="nm">' + f.label + '</span><span class="ck">✓</span></button>'; }).join('');
    sbox.innerHTML =
      '<div class="settings__grp"><div class="settings__lbl kicker">主题 · Theme</div><div class="settings__row" id="set-theme">' + themeRow + '</div></div>' +
      '<div class="settings__grp"><div class="settings__lbl kicker">字号 · Size</div><div class="settings__row"><button class="chip" id="set-fsm">A−</button><span class="fontsize-val" id="set-fsv"></span><button class="chip" id="set-fsp">A＋</button></div></div>' +
      '<div class="settings__grp"><div class="settings__lbl kicker">阅读字体 · Font</div><div class="fontlist">' + fontRows + '</div></div>';
    $all('[data-theme-set]', sbox).forEach(function (b) { b.onclick = function () { setTheme(b.getAttribute('data-theme-set')); syncSettings(); }; });
    $('#set-fsm').onclick = function () { bumpFont(-1); syncSettings(); };
    $('#set-fsp').onclick = function () { bumpFont(1); syncSettings(); };
    $all('.fontopt', sbox).forEach(function (b) { b.onclick = function () { applyFont(b.getAttribute('data-font')); syncSettings(); }; });
    syncSettings();
  }
  function syncSettings() {
    if (!sbox) return;
    var th = docEl.getAttribute('data-theme');
    $all('[data-theme-set]', sbox).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-theme-set') === th); });
    var v = $('#set-fsv'); if (v) v.textContent = Math.round(curFont() * 100) + '%';
    var rf = LS.get('ecu-readfont') || 'system';
    $all('.fontopt', sbox).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-font') === rf); });
  }
  function toggleSettings(open) {
    if (!sbox) return;
    sbox.hidden = !open;
    if (sbtn) sbtn.setAttribute('aria-expanded', String(open));
    if (open) syncSettings();
  }

  function ready() {
    buildTOC(); initSpy(); restorePos();
    applyFont(LS.get('ecu-readfont') || 'system');
    buildSettings();

    sbtn = $('#settings-btn');
    if (sbtn) sbtn.onclick = function (e) { e.stopPropagation(); toggleSettings(sbox.hidden); };
    var mb = $('#menu-btn'); if (mb) mb.onclick = function () { openTOC(!toc.classList.contains('open')); };
    if (scrim) scrim.onclick = function () { openTOC(false); };
    if (toc) toc.addEventListener('click', function (e) { if (e.target.closest('a')) openTOC(false); });

    document.addEventListener('click', function (e) {
      if (sbox && !sbox.hidden && !sbox.contains(e.target) && e.target !== sbtn && !(sbtn && sbtn.contains(e.target))) toggleSettings(false);
      var fnA = e.target.closest('.footnote-ref a, a[data-fn]');
      if (fnA) { e.preventDefault(); showFn(fnA); return; }
      var img = e.target.closest('img.zoomable');
      if (img) { openLb(img.getAttribute('src')); return; }
      if (e.target.closest('#lightbox')) closeLb();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closePop(); closeLb(); openTOC(false); toggleSettings(false); }
      if (e.target && e.target.matches && e.target.matches('input, textarea')) return;
      if (e.key === 'ArrowLeft') { var p = $('#prev-link'); if (p && !p.classList.contains('disabled')) go(p.getAttribute('href')); }
      if (e.key === 'ArrowRight') { var n = $('#next-link'); if (n && !n.classList.contains('disabled')) go(n.getAttribute('href')); }
    });
    $all('.pager a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (this.classList.contains('disabled')) { e.preventDefault(); return; }
        if (document.startViewTransition) { e.preventDefault(); go(this.getAttribute('href')); }
      });
    });
    if (totop) totop.onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  if (document.readyState !== 'loading') ready();
  else document.addEventListener('DOMContentLoaded', ready);
})();
