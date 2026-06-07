import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderMarkdown } from './render.mjs';
import { postprocess } from './postprocess.mjs';
import { buildManifest } from './manifest.mjs';
import { pageHtml, esc } from './template.mjs';

const SRC = 'book-src';
const OUT = 'ecu-english-ebook';
const BOOK = '人人都能用英语';
const AUTHOR = '李笑来';
const TAGLINE = 'A reader for long-form study.';
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const SOURCES = [
  { src: 'README.md', file: 'index.html', id: 'index', kind: 'preface' },
  { src: 'chapter1.md', file: 'chapter1.html', id: 'chapter1', kind: 'chapter', n: 1 },
  { src: 'chapter2.md', file: 'chapter2.html', id: 'chapter2', kind: 'chapter', n: 2 },
  { src: 'chapter3.md', file: 'chapter3.html', id: 'chapter3', kind: 'chapter', n: 3 },
  { src: 'chapter4.md', file: 'chapter4.html', id: 'chapter4', kind: 'chapter', n: 4 },
  { src: 'chapter5.md', file: 'chapter5.html', id: 'chapter5', kind: 'chapter', n: 5 },
  { src: 'chapter6.md', file: 'chapter6.html', id: 'chapter6', kind: 'chapter', n: 6 },
  { src: 'chapter7.md', file: 'chapter7.html', id: 'chapter7', kind: 'chapter', n: 7 },
  { src: 'chapter8.md', file: 'chapter8.html', id: 'chapter8', kind: 'chapter', n: 8 },
  { src: 'end.md', file: 'end.html', id: 'end', kind: 'epilogue' },
];

const N_CHAPTERS = SOURCES.filter((s) => s.kind === 'chapter').length;
const VERSION = Date.now().toString(36); // 资源版本号，防浏览器缓存
const pad2 = (n) => String(n).padStart(2, '0');
const prefaceMarkdown = (t) => { const i = t.indexOf('## 前言'); return i >= 0 ? t.slice(i) : t; };

function splitChapterTitle(h1, n) {
  const m = (h1 || '').match(/^(第.{1,4}章)\s*(.*)$/);
  if (m) return { kicker: `${m[1]} · ACT ${ROMAN[n] || n}`, label: m[2] || m[1], display: h1 };
  return { kicker: `ACT ${ROMAN[n] || n}`, label: h1 || `第${n}章`, display: h1 || `第${n}章` };
}

function booktocHtml(items) {
  const rows = items.filter((it) => it.id !== 'index')
    .map((it) => `<li><a href="${esc(it.file)}"><span class="t">${esc(it.displayTitle)}</span></a></li>`).join('');
  return `<nav class="booktoc" aria-label="全书目录"><div class="booktoc__head kicker">目录 · Contents</div><ol>${rows}</ol></nav>`;
}

function main() {
  const sample = process.argv.includes('--sample');
  const list = sample ? SOURCES.filter((s) => ['index', 'chapter1'].includes(s.id)) : SOURCES;

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 'assets'), { recursive: true });

  // pass 1 — 渲染 + 后处理 + 收集
  const items = [];
  for (const s of list) {
    let md = readFileSync(join(SRC, s.src), 'utf8');
    if (s.kind === 'preface') md = prefaceMarkdown(md);
    const { html, headings, title } = postprocess(renderMarkdown(md), { stripFirstH1: s.kind !== 'preface' });

    let cover, displayTitle, pageTitle;
    if (s.kind === 'preface') {
      cover = { kicker: '卷首 · Preface', title: `<span class="display">${esc(BOOK)}</span>`, folio: AUTHOR, footLeft: `${AUTHOR} · 2010`, footRight: TAGLINE };
      displayTitle = '前言'; pageTitle = BOOK;
    } else if (s.kind === 'epilogue') {
      cover = { kicker: '卷末 · Epilogue', title: esc(title || '后记'), folio: '', footLeft: AUTHOR, footRight: TAGLINE };
      displayTitle = title || '后记'; pageTitle = title || '后记';
    } else {
      const c = splitChapterTitle(title, s.n);
      cover = { kicker: c.kicker, title: esc(c.label), folio: `${pad2(s.n)} / ${pad2(N_CHAPTERS)}`, footLeft: `${AUTHOR} · ${BOOK}`, footRight: TAGLINE };
      displayTitle = c.display; pageTitle = c.display;
    }
    items.push({ ...s, html, headings, cover, displayTitle, pageTitle });
  }

  // manifest（供 TOC / 阅读位置使用）
  const manifest = buildManifest(items.map((it) => ({ id: it.id, file: it.file, title: it.displayTitle, headings: it.headings })));
  writeFileSync(join(OUT, 'assets', 'manifest.js'), 'window.__ECU_MANIFEST__=' + JSON.stringify(manifest) + ';');

  // pass 2 — 套壳组装
  items.forEach((it, i) => {
    const prev = i > 0 ? items[i - 1] : null;
    const next = i < items.length - 1 ? items[i + 1] : null;
    const page = pageHtml({
      bookTitle: BOOK, pageTitle: it.pageTitle, chapterId: it.id, cover: it.cover, version: VERSION,
      preBodyHtml: it.id === 'index' ? booktocHtml(items) : '',
      bodyHtml: it.html,
      prev: prev && { file: prev.file, title: prev.displayTitle },
      next: next && { file: next.file, title: next.displayTitle },
    });
    writeFileSync(join(OUT, it.file), page);
  });

  // 资源 + 图片
  cpSync('src/assets/reader.css', join(OUT, 'assets', 'reader.css'));
  cpSync('src/assets/reader.js', join(OUT, 'assets', 'reader.js'));
  if (existsSync(join(SRC, 'images'))) cpSync(join(SRC, 'images'), join(OUT, 'images'), { recursive: true });

  console.log(`Built ${items.length} page(s) → ${OUT}/ ${sample ? '(sample)' : ''}`);
}

main();
