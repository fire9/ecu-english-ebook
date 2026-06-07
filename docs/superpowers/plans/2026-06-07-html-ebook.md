# 《人人都能用英语》HTML 电子书 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 GitHub 上《人人都能用英语》的 10 篇 Markdown 构建成一本现代极简、三主题、跨设备（PC/平板/手机）的多页静态 HTML 电子书，注重阅读体验。

**Architecture:** Node 构建脚本读取本地 `book-src/` 的 Markdown，经「渲染（markdown-it）→ 后处理（cheerio：锚点/脚注/链接/图片归一化）→ 生成 manifest → 套壳组装」产出纯静态站点 `ecu-english-ebook/`（HTML + 一份手写 `reader.css` 设计系统 + 一份手写 `reader.js` 行为）。渲染层是可替换接口：默认 `markdown-it`（确定、可测试、即为 spec 指定的回退渲染器），HTML Anything 作为可选的、同接口的增强渲染器（其守护进程在规划时未运行）。产物本地双击可读，亦可部署到 Vercel。

**Tech Stack:** Node.js 18+（内置 `fetch` 与 `node:test`）、`markdown-it`、`markdown-it-footnote`、`cheerio`；产物端为纯 HTML / CSS / 原生 JS（无前端框架）。

> 设计规格依据：`docs/superpowers/specs/2026-06-07-html-ebook-design.md`

---

## 文件结构（决策锁定）

```
/ (repo root)
├── package.json                 # 依赖与脚本
├── .gitignore
├── README.md                    # 项目说明（如何构建/预览/部署）
├── vercel.json                  # （可选）Vercel 静态部署配置
├── book-src/                    # 由 fetch 脚本填充：10 篇 .md + images/
├── build/
│   ├── fetch-source.mjs         # 从 GitHub 稀疏检出 /book → book-src/
│   ├── render.mjs               # 渲染接口：markdown-it + HTML Anything 探测/回退
│   ├── render.test.mjs
│   ├── postprocess.mjs          # cheerio 后处理 + 标题抽取
│   ├── postprocess.test.mjs
│   ├── manifest.mjs             # 章节标题推导 + manifest 组装
│   ├── manifest.test.mjs
│   ├── template.mjs             # 页面外壳模板（返回完整 HTML 字符串）
│   ├── template.test.mjs
│   ├── build.mjs                # 编排：读源→渲染→后处理→manifest→组装→写出
│   └── validate.mjs             # 产物校验（页面/资源/内链/图片/脚注）
├── src/assets/
│   ├── reader.css               # 设计系统 + 3 主题 + 响应式 + 组件样式
│   └── reader.js                # 全部阅读行为（渐进增强）
└── ecu-english-ebook/           # 构建输出（gitignored），部署对象
    ├── index.html chapter1..8.html end.html
    ├── assets/{reader.css,reader.js,manifest.js}
    └── images/
```

**职责边界**
- `build/*.mjs`：构建期纯 Node 逻辑，确定性强，**TDD 覆盖**（render / postprocess / manifest / template）。
- `src/assets/reader.{css,js}`：产物运行时，**浏览器视觉/交互验证**（preview 工具 + 截图）。
- 渲染与样式解耦：渲染只产出语义 HTML；视觉完全由 `reader.css` 决定（所以换渲染器不影响外观）。

---

## Task 1: 项目脚手架（依赖与配置）

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `README.md`

- [ ] **Step 1: 创建 `package.json`**

```json
{
  "name": "ecu-english-ebook",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "description": "《人人都能用英语》HTML 电子书",
  "scripts": {
    "fetch": "node build/fetch-source.mjs",
    "build": "node build/build.mjs",
    "build:sample": "node build/build.mjs --sample",
    "validate": "node build/validate.mjs",
    "test": "node --test build/",
    "serve": "npx --yes serve ecu-english-ebook"
  },
  "dependencies": {
    "cheerio": "^1.0.0",
    "markdown-it": "^14.1.0",
    "markdown-it-footnote": "^4.0.0"
  }
}
```

- [ ] **Step 2: 创建 `.gitignore`**

```gitignore
node_modules/
.tmp-ecu/
ecu-english-ebook/
.DS_Store
```

- [ ] **Step 3: 创建 `README.md`（项目说明骨架）**

```markdown
# 《人人都能用英语》HTML 电子书

把 [ZuodaoTech/everyone-can-use-english](https://github.com/ZuodaoTech/everyone-can-use-english) 的同名书做成现代极简、跨设备的 HTML 电子书。

## 使用

```bash
npm install
npm run fetch          # 拉取 /book 源到 book-src/
npm run build          # 构建到 ecu-english-ebook/
npm run serve          # 本地预览（或直接双击 ecu-english-ebook/index.html）
```

设计与计划见 `docs/superpowers/`。
```

- [ ] **Step 4: 安装依赖**

Run: `npm install`
Expected: 生成 `node_modules/` 与 `package-lock.json`，无 error。

- [ ] **Step 5: 验证 Node 版本满足要求**

Run: `node -p "process.version"`
Expected: `v18.x` 或更高（需要内置 `fetch` 与 `node:test`）。

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json .gitignore README.md
git commit -m "chore: 初始化电子书构建项目脚手架"
```

---

## Task 2: 拉取书籍源到 `book-src/`

**Files:**
- Create: `build/fetch-source.mjs`

- [ ] **Step 1: 创建 `build/fetch-source.mjs`**

```js
import { execSync } from 'node:child_process';
import { rmSync, mkdirSync, cpSync, existsSync } from 'node:fs';

const REPO = 'https://github.com/ZuodaoTech/everyone-can-use-english.git';
const TMP = '.tmp-ecu';

rmSync(TMP, { recursive: true, force: true });
console.log('Cloning (sparse) …');
execSync(`git clone --depth 1 --filter=blob:none --sparse ${REPO} ${TMP}`, { stdio: 'inherit' });
execSync(`git -C ${TMP} sparse-checkout set book`, { stdio: 'inherit' });

if (!existsSync(`${TMP}/book`)) {
  throw new Error('未找到 book/ 目录，仓库结构可能已变更');
}

rmSync('book-src', { recursive: true, force: true });
mkdirSync('book-src', { recursive: true });
cpSync(`${TMP}/book`, 'book-src', { recursive: true });
rmSync(TMP, { recursive: true, force: true });
console.log('Fetched /book → book-src/');
```

- [ ] **Step 2: 运行抓取**

Run: `npm run fetch`
Expected: 终端输出 `Fetched /book → book-src/`，无 error。

- [ ] **Step 3: 验证源文件齐全**

Run: `ls book-src && echo '---' && ls book-src/images | head`
Expected: 列出 `README.md chapter1.md … chapter8.md end.md images/`（共 10 个 .md），`images/` 下有图片文件。

- [ ] **Step 4: Commit（连同书源，保证可复现/离线构建）**

```bash
git add build/fetch-source.mjs book-src
git commit -m "feat: 抓取《人人都能用英语》book/ 源到 book-src/"
```

---

## Task 3: 渲染层 `render.mjs`（markdown-it + HTML Anything 探测/回退）

**Files:**
- Create: `build/render.mjs`
- Test: `build/render.test.mjs`

- [ ] **Step 1: 写失败测试 `build/render.test.mjs`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownItRender } from './render.mjs';

test('renders h1', () => {
  assert.match(markdownItRender('# 标题'), /<h1>标题<\/h1>/);
});

test('renders nested blockquote', () => {
  const h = markdownItRender('> a\n>\n> > b');
  assert.match(h, /<blockquote>[\s\S]*<blockquote>/);
});

test('renders footnote ref and section', () => {
  const h = markdownItRender('文字[^1]\n\n[^1]: 注释内容');
  assert.match(h, /class="footnote-ref"/);
  assert.match(h, /class="footnotes"/);
  assert.match(h, /id="fn1"/);
});

test('renders bold and external link', () => {
  const h = markdownItRender('**粗** [x](https://a.com)');
  assert.match(h, /<strong>粗<\/strong>/);
  assert.match(h, /href="https:\/\/a\.com"/);
});

test('escapes raw html in source (html:false)', () => {
  const h = markdownItRender('<script>x</script>');
  assert.match(h, /&lt;script&gt;/);
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test build/render.test.mjs`
Expected: FAIL，报错类似 `Cannot find module './render.mjs'`。

- [ ] **Step 3: 实现 `build/render.mjs`**

```js
import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';

export function createMarkdownRenderer() {
  const md = new MarkdownIt({
    html: false,      // 安全：源中的裸 HTML 转义
    linkify: true,    // 裸 URL 自动成链
    typographer: false,
    breaks: false,
  });
  md.use(footnote);
  return md;
}

const shared = createMarkdownRenderer();

export function markdownItRender(markdown) {
  return shared.render(markdown);
}

// 探测 HTML Anything（open-design）守护进程是否可用。
export async function isHtmlAnythingAvailable(url = 'http://127.0.0.1:7456') {
  try {
    const res = await fetch(url, { method: 'GET' });
    return res.status < 500;
  } catch {
    return false;
  }
}

// 渲染入口（渲染器无关）。当前默认 markdown-it；
// 若日后接通 HTML Anything 的渲染路由，可在此 preferHtmlAnything 分支接入，
// 只要其输出为语义 HTML，后处理与外壳无需改动。
export async function renderMarkdown(markdown, { preferHtmlAnything = false } = {}) {
  if (preferHtmlAnything && (await isHtmlAnythingAvailable())) {
    // 见 docs/.../specs：HTML Anything 渲染路由需在守护进程可用时现场确认后接入。
    // 在接入前，统一回退到 markdown-it（spec 指定的回退渲染器）。
  }
  return markdownItRender(markdown);
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test build/render.test.mjs`
Expected: PASS（5 项全过）。

- [ ] **Step 5: Commit**

```bash
git add build/render.mjs build/render.test.mjs
git commit -m "feat: 渲染层（markdown-it + 脚注 + HTML Anything 探测回退）"
```

---

## Task 4: 后处理 `postprocess.mjs`（锚点/脚注/链接/图片 + 标题抽取）

**Files:**
- Create: `build/postprocess.mjs`
- Test: `build/postprocess.test.mjs`

- [ ] **Step 1: 写失败测试 `build/postprocess.test.mjs`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postprocess } from './postprocess.mjs';

test('adds sequential heading ids and extracts them', () => {
  const { html, headings } = postprocess('<h1>章</h1><h2>节一</h2><h3>小</h3>');
  assert.match(html, /<h1 id="s1">章<\/h1>/);
  assert.equal(headings.length, 3);
  assert.deepEqual(headings[1], { id: 's2', level: 2, text: '节一' });
  assert.deepEqual(headings[2], { id: 's3', level: 3, text: '小' });
});

test('rewrites internal .md links to .html (README→index)', () => {
  const { html } = postprocess('<a href="chapter2.md">x</a><a href="README.md">y</a>');
  assert.match(html, /href="chapter2\.html"/);
  assert.match(html, /href="index\.html"/);
});

test('preserves anchor on internal link', () => {
  const { html } = postprocess('<a href="chapter2.md#s3">x</a>');
  assert.match(html, /href="chapter2\.html#s3"/);
});

test('marks external links with target/rel', () => {
  const { html } = postprocess('<a href="https://a.com">x</a>');
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('footnote ref gets data-fn + role', () => {
  const { html } = postprocess('<sup class="footnote-ref"><a href="#fn1" id="fnref1">[1]</a></sup>');
  assert.match(html, /data-fn="fn1"/);
  assert.match(html, /role="button"/);
});

test('footnotes section marked for css/js', () => {
  const { html } = postprocess('<section class="footnotes"><ol><li id="fn1">n</li></ol></section>');
  assert.match(html, /data-footnotes/);
});

test('normalizes image path + adds zoomable + lazy', () => {
  const { html } = postprocess('<img src="./images/a.png">');
  assert.match(html, /src="images\/a\.png"/);
  assert.match(html, /class="zoomable"/);
  assert.match(html, /loading="lazy"/);
});

test('strips inline style attributes', () => {
  const { html } = postprocess('<p style="color:red">x</p>');
  assert.doesNotMatch(html, /style=/);
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test build/postprocess.test.mjs`
Expected: FAIL，`Cannot find module './postprocess.mjs'`。

- [ ] **Step 3: 实现 `build/postprocess.mjs`**

```js
import * as cheerio from 'cheerio';

/**
 * 归一化渲染后的正文 HTML，并抽取标题列表。
 * @param {string} html 渲染器输出的正文 HTML 片段
 * @returns {{ html: string, headings: Array<{id:string,level:number,text:string}> }}
 */
export function postprocess(html) {
  const $ = cheerio.load(html, null, false); // fragment 模式

  // 1) 中和渲染器可能带来的内联样式，确保主题由 reader.css 统一控制
  $('[style]').removeAttr('style');

  // 2) 标题锚点 + 抽取
  const headings = [];
  $('h1, h2, h3').each((i, el) => {
    const $el = $(el);
    const id = 's' + (i + 1);
    $el.attr('id', id);
    headings.push({ id, level: Number(el.tagName.slice(1)), text: $el.text().trim() });
  });

  // 3) 脚注引用 → 弹层就绪（底部 section 保留作无 JS 回退）
  $('sup.footnote-ref > a').each((_, el) => {
    const $a = $(el);
    const fnId = ($a.attr('href') || '').replace(/^#/, '');
    if (fnId) {
      $a.attr('data-fn', fnId);
      $a.attr('role', 'button');
    }
  });
  $('section.footnotes').attr('data-footnotes', '');

  // 4) 链接：内部 .md→.html（README→index），外部加 target/rel
  $('a[href]').each((_, el) => {
    const $a = $(el);
    let href = $a.attr('href');
    if (!href) return;
    if (/^https?:\/\//i.test(href)) {
      $a.attr('target', '_blank');
      $a.attr('rel', 'noopener noreferrer');
    } else if (/\.md(#|$)/.test(href)) {
      href = href.replace(/README\.md/i, 'index.html').replace(/\.md(#|$)/, '.html$1');
      $a.attr('href', href);
    }
  });

  // 5) 图片：路径归一 + 懒加载 + 放大类
  $('img').each((_, el) => {
    const $img = $(el);
    let src = $img.attr('src') || '';
    if (!/^https?:/i.test(src)) {
      src = src.replace(/^\.?\//, '').replace(/^book-src\//, '');
      if (!src.startsWith('images/')) src = 'images/' + src.split('/').pop();
    }
    $img.attr('src', src);
    $img.attr('loading', 'lazy');
    $img.addClass('zoomable');
  });

  return { html: $.html(), headings };
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test build/postprocess.test.mjs`
Expected: PASS（8 项全过）。

- [ ] **Step 5: Commit**

```bash
git add build/postprocess.mjs build/postprocess.test.mjs
git commit -m "feat: 正文后处理（锚点/脚注/链接/图片归一化 + 标题抽取）"
```

---

## Task 5: 清单 `manifest.mjs`（标题推导 + 组装）

**Files:**
- Create: `build/manifest.mjs`
- Test: `build/manifest.test.mjs`

- [ ] **Step 1: 写失败测试 `build/manifest.test.mjs`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTitle, buildManifest } from './manifest.mjs';

test('derives title from first H1', () => {
  assert.equal(deriveTitle('# 第一章 起点\n正文', 'fallback'), '第一章 起点');
});

test('falls back when no H1', () => {
  assert.equal(deriveTitle('没有标题的文本', 'fb'), 'fb');
});

test('builds manifest shape', () => {
  const m = buildManifest([
    { id: 'index', file: 'index.html', title: '前言', headings: [] },
    { id: 'chapter1', file: 'chapter1.html', title: '第一章 起点', headings: [{ id: 's1', level: 2, text: 'x' }] },
  ]);
  assert.equal(m.title, '人人都能用英语');
  assert.equal(m.author, '李笑来');
  assert.equal(m.chapters.length, 2);
  assert.equal(m.chapters[1].headings[0].id, 's1');
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test build/manifest.test.mjs`
Expected: FAIL，`Cannot find module './manifest.mjs'`。

- [ ] **Step 3: 实现 `build/manifest.mjs`**

```js
export function deriveTitle(markdown, fallback) {
  const m = markdown.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : fallback;
}

export function buildManifest(chapters) {
  return {
    title: '人人都能用英语',
    author: '李笑来',
    chapters, // [{ id, file, title, headings }]
  };
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test build/manifest.test.mjs`
Expected: PASS（3 项全过）。

- [ ] **Step 5: Commit**

```bash
git add build/manifest.mjs build/manifest.test.mjs
git commit -m "feat: 清单构建（标题推导 + manifest 组装）"
```

---

## Task 6: 页面外壳 `template.mjs`

**Files:**
- Create: `build/template.mjs`
- Test: `build/template.test.mjs`

- [ ] **Step 1: 写失败测试 `build/template.test.mjs`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageHtml } from './template.mjs';

const base = {
  pageTitle: '第一章', bookTitle: '人人都能用英语', chapterId: 'chapter1',
  bodyHtml: '<p>正文</p>', coverHtml: '',
  prev: null, next: { file: 'chapter2.html', title: '第二章' },
};

test('includes assets and core structure', () => {
  const h = pageHtml(base);
  ['assets/reader.css', 'assets/reader.js', 'assets/manifest.js',
   'class="topbar"', 'class="progress"', 'class="toc"', 'class="pager"',
   'data-chapter="chapter1"', 'id="theme-btn"', 'id="menu-btn"',
   'id="font-plus"', 'id="font-minus"', 'class="lightbox"', 'class="totop'
  ].forEach((s) => assert.ok(h.includes(s), 'missing ' + s));
});

test('next present, prev disabled', () => {
  const h = pageHtml(base);
  assert.match(h, /id="next-link"[^>]*href="chapter2\.html"/);
  assert.match(h, /id="prev-link"[^>]*\bdisabled\b/);
});

test('contains FOUC theme init before stylesheet paint', () => {
  const h = pageHtml(base);
  assert.match(h, /localStorage\.getItem\('ecu-theme'\)/);
});

test('escapes title', () => {
  assert.match(pageHtml({ ...base, pageTitle: 'a<b>' }), /a&lt;b&gt;/);
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test build/template.test.mjs`
Expected: FAIL，`Cannot find module './template.mjs'`。

- [ ] **Step 3: 实现 `build/template.mjs`**

```js
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function pageHtml(o) {
  const prev = o.prev
    ? `<a id="prev-link" class="pv" href="${esc(o.prev.file)}"><span class="dir">上一章</span>${esc(o.prev.title)}</a>`
    : `<a id="prev-link" class="pv disabled" aria-disabled="true">　</a>`;
  const next = o.next
    ? `<a id="next-link" class="nx" href="${esc(o.next.file)}"><span class="dir">下一章</span>${esc(o.next.title)}</a>`
    : `<a id="next-link" class="nx disabled" aria-disabled="true">　</a>`;

  return `<!doctype html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(o.pageTitle)} · ${esc(o.bookTitle)}</title>
<link rel="stylesheet" href="assets/reader.css">
<script>(function(){try{var t=localStorage.getItem('ecu-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.setAttribute('data-theme',t);var f=localStorage.getItem('ecu-font');if(f)document.documentElement.style.setProperty('--font-scale',f);}catch(e){}})();</script>
</head>
<body data-chapter="${esc(o.chapterId)}">
<div class="progress"></div>
<header class="topbar">
  <button id="menu-btn" class="iconbtn menu-btn" aria-label="目录">☰</button>
  <span class="brand">${esc(o.bookTitle)}</span>
  <span class="spacer"></span>
  <button id="font-minus" class="iconbtn" aria-label="减小字号">A−</button>
  <button id="font-plus" class="iconbtn" aria-label="增大字号">A＋</button>
  <button id="theme-btn" class="iconbtn" aria-label="切换主题">◐</button>
</header>
<div class="scrim"></div>
<div class="layout">
  <nav class="toc" aria-label="目录"></nav>
  <main class="content">
    ${o.coverHtml || ''}
    <article class="article">${o.bodyHtml}</article>
    <nav class="pager">${prev}${next}</nav>
  </main>
</div>
<button class="totop iconbtn" aria-label="回到顶部">↑ 顶部</button>
<div class="lightbox"><img alt=""></div>
<script src="assets/manifest.js"></script>
<script src="assets/reader.js" defer></script>
</body>
</html>`;
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test build/template.test.mjs`
Expected: PASS（4 项全过）。

- [ ] **Step 5: Commit**

```bash
git add build/template.mjs build/template.test.mjs
git commit -m "feat: 页面外壳模板（顶栏/进度/目录/正文/翻页/灯箱）"
```

---

## Task 7: 构建编排 `build.mjs`

**Files:**
- Create: `build/build.mjs`
- 依赖前置：`src/assets/reader.css`、`src/assets/reader.js` 在 Task 8/9 创建；本任务先放占位副本以便先跑通管线（Step 2），Task 8/9 完成后再重跑。

- [ ] **Step 1: 实现 `build/build.mjs`**

```js
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderMarkdown } from './render.mjs';
import { postprocess } from './postprocess.mjs';
import { deriveTitle, buildManifest } from './manifest.mjs';
import { pageHtml } from './template.mjs';

const SRC = 'book-src';
const OUT = 'ecu-english-ebook';

const SOURCES = [
  { src: 'README.md', file: 'index.html', id: 'index', title: '前言', cover: true },
  { src: 'chapter1.md', file: 'chapter1.html', id: 'chapter1' },
  { src: 'chapter2.md', file: 'chapter2.html', id: 'chapter2' },
  { src: 'chapter3.md', file: 'chapter3.html', id: 'chapter3' },
  { src: 'chapter4.md', file: 'chapter4.html', id: 'chapter4' },
  { src: 'chapter5.md', file: 'chapter5.html', id: 'chapter5' },
  { src: 'chapter6.md', file: 'chapter6.html', id: 'chapter6' },
  { src: 'chapter7.md', file: 'chapter7.html', id: 'chapter7' },
  { src: 'chapter8.md', file: 'chapter8.html', id: 'chapter8' },
  { src: 'end.md', file: 'end.html', id: 'end', title: '后记' },
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 取 README 中「## 前言」及之后部分（丢弃书名 H1 与手写「## 目录」，目录改由本程序生成）
function prefaceMarkdown(text) {
  const i = text.indexOf('## 前言');
  return i >= 0 ? text.slice(i) : text;
}

function coverHtml(manifest) {
  const items = manifest.chapters
    .filter((c) => c.id !== 'index')
    .map((c) => `<li><a href="${esc(c.file)}">${esc(c.title)}</a></li>`)
    .join('');
  const first = manifest.chapters.find((c) => c.id !== 'index');
  return `<section class="cover">
    <h1 class="title">${esc(manifest.title)}</h1>
    <p class="author">${esc(manifest.author)}</p>
    <a class="cta" id="start-cta" href="${first ? esc(first.file) : '#'}">开始阅读</a>
  </section>
  <nav class="booktoc" aria-label="全书目录"><ol>${items}</ol></nav>`;
}

async function main() {
  const sample = process.argv.includes('--sample');
  const list = sample ? SOURCES.filter((s) => ['index', 'chapter1'].includes(s.id)) : SOURCES;

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 'assets'), { recursive: true });

  // 第一遍：渲染 + 后处理 + 收集标题
  const chapters = [];
  for (const s of list) {
    let md = readFileSync(join(SRC, s.src), 'utf8');
    if (s.cover) md = prefaceMarkdown(md);
    const raw = await renderMarkdown(md, { preferHtmlAnything: true });
    const { html, headings } = postprocess(raw);
    const title = s.title || deriveTitle(md, s.id);
    chapters.push({ id: s.id, file: s.file, title, headings, _body: html, _cover: !!s.cover });
  }

  // manifest（剔除内部 _ 字段）
  const manifest = buildManifest(chapters.map(({ _body, _cover, ...c }) => c));
  writeFileSync(join(OUT, 'assets', 'manifest.js'), 'window.__ECU_MANIFEST__=' + JSON.stringify(manifest) + ';');

  // 第二遍：套壳组装
  chapters.forEach((c, i) => {
    const prev = i > 0 ? chapters[i - 1] : null;
    const next = i < chapters.length - 1 ? chapters[i + 1] : null;
    const page = pageHtml({
      pageTitle: c.title,
      bookTitle: manifest.title,
      chapterId: c.id,
      bodyHtml: c._body,
      coverHtml: c._cover ? coverHtml(manifest) : '',
      prev: prev && { file: prev.file, title: prev.title },
      next: next && { file: next.file, title: next.title },
    });
    writeFileSync(join(OUT, c.file), page);
  });

  // 资源与图片
  cpSync('src/assets/reader.css', join(OUT, 'assets', 'reader.css'));
  cpSync('src/assets/reader.js', join(OUT, 'assets', 'reader.js'));
  if (existsSync(join(SRC, 'images'))) {
    cpSync(join(SRC, 'images'), join(OUT, 'images'), { recursive: true });
  }

  const usingHA = await renderMarkdown.__usedHtmlAnything; // 占位无意义；仅说明用途
  console.log(`Built ${chapters.length} page(s) → ${OUT}/ ${sample ? '(sample)' : ''}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
```

> 注：上面 `usingHA` 这一行是无意义的占位，请在实现时**删除**它（保留 `console.log` 那行）。它仅用于提醒：若日后接通 HTML Anything，可在 `render.mjs` 中记录所用渲染器并在此打印。

- [ ] **Step 2: 放置临时资源占位，先跑通管线**

```bash
mkdir -p src/assets
printf '/* placeholder */\n' > src/assets/reader.css
printf '/* placeholder */\n' > src/assets/reader.js
```

- [ ] **Step 3: 运行样章构建**

Run: `npm run build:sample`
Expected: 输出 `Built 2 page(s) → ecu-english-ebook/ (sample)`，无 error。

- [ ] **Step 4: 验证产物结构**

Run: `ls -R ecu-english-ebook | head -30`
Expected: 含 `index.html`、`chapter1.html`、`assets/manifest.js`、`assets/reader.css`、`assets/reader.js`、`images/`。

- [ ] **Step 5: 抽查 manifest 与正文已注入**

Run: `node -e "const s=require('fs').readFileSync('ecu-english-ebook/assets/manifest.js','utf8');console.log(s.slice(0,120))"`
Expected: 以 `window.__ECU_MANIFEST__={"title":"人人都能用英语"...` 开头。

- [ ] **Step 6: Commit**

```bash
git add build/build.mjs src/assets/reader.css src/assets/reader.js
git commit -m "feat: 构建编排（两遍式：渲染收集→套壳组装）"
```

---

## Task 8: 设计系统 `reader.css`（现代极简 + 三主题 + 响应式）

**Files:**
- Modify (覆盖占位): `src/assets/reader.css`

- [ ] **Step 1: 写入完整 `src/assets/reader.css`**

```css
:root {
  --font-scale: 1;
  --fs-base: calc(1.0625rem * var(--font-scale));
  --lh: 1.9;
  --measure: 38rem;
  --maxpage: 80rem;
  --sidebar: 17rem;
  --radius: 10px;
  --dur: .25s;
  --font-sans: system-ui, -apple-system, "Segoe UI", "PingFang SC",
    "Hiragino Sans GB", "Microsoft YaHei", "Source Han Sans SC", "Noto Sans CJK SC", sans-serif;
}
[data-theme="light"] {
  --bg: #ffffff; --bg-soft: #f6f7f8; --fg: #1f2328; --fg-soft: #5b6470;
  --border: #e6e8eb; --accent: #2f6df6; --accent-fg: #ffffff;
  --shadow: 0 6px 24px rgba(20, 20, 40, .12);
}
[data-theme="dark"] {
  --bg: #15171c; --bg-soft: #1d2026; --fg: #e6e8ec; --fg-soft: #a4abb6;
  --border: #2a2e36; --accent: #6aa0ff; --accent-fg: #0c0f14;
  --shadow: 0 6px 24px rgba(0, 0, 0, .5);
}
[data-theme="sepia"] {
  --bg: #f4ecd8; --bg-soft: #ece1c5; --fg: #4b4233; --fg-soft: #7a6f59;
  --border: #ddd0b0; --accent: #9a6a3a; --accent-fg: #ffffff;
  --shadow: 0 6px 24px rgba(80, 60, 20, .18);
}

* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
body {
  margin: 0; background: var(--bg); color: var(--fg);
  font-family: var(--font-sans); font-size: var(--fs-base); line-height: var(--lh);
  transition: background var(--dur), color var(--dur);
}
a { color: var(--accent); text-underline-offset: 2px; }
img { max-width: 100%; height: auto; display: block; }

/* progress bar */
.progress {
  position: fixed; top: 0; left: 0; height: 3px; width: 0;
  background: var(--accent); z-index: 40; transition: width .1s linear;
}

/* top bar */
.topbar {
  position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: .5rem;
  height: 52px; padding: 0 .75rem;
  background: color-mix(in srgb, var(--bg) 86%, transparent);
  backdrop-filter: saturate(1.2) blur(8px);
  border-bottom: 1px solid var(--border);
}
.topbar .spacer { flex: 1; }
.brand { font-weight: 600; font-size: .95rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 45vw; }
.iconbtn {
  appearance: none; border: 1px solid var(--border); background: var(--bg-soft); color: var(--fg);
  height: 34px; min-width: 34px; padding: 0 .55rem; border-radius: 8px; cursor: pointer;
  font-size: .95rem; line-height: 1; display: inline-flex; align-items: center; justify-content: center; gap: .25rem;
}
.iconbtn:hover { border-color: var(--accent); }

/* layout */
.layout { display: grid; grid-template-columns: var(--sidebar) 1fr; max-width: var(--maxpage); margin: 0 auto; }
.toc {
  position: sticky; top: 52px; align-self: start; height: calc(100vh - 52px);
  overflow: auto; padding: 1.25rem 1rem; border-right: 1px solid var(--border);
}
.toc h2 { font-size: .8rem; letter-spacing: .08em; text-transform: uppercase; color: var(--fg-soft); margin: .25rem 0 .75rem; }
.toc ol { list-style: none; margin: 0; padding: 0; }
.toc a { display: block; padding: .35rem .5rem; border-radius: 6px; color: var(--fg-soft); text-decoration: none; font-size: .92rem; line-height: 1.5; }
.toc a:hover { background: var(--bg-soft); color: var(--fg); }
.toc a.chap { margin-top: .5rem; font-weight: 600; color: var(--fg); }
.toc a.sub { padding-left: .9rem; font-size: .86rem; }
.toc a.sub2 { padding-left: 1.6rem; }
.toc a.current { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); font-weight: 600; }

/* content + article */
.content { min-width: 0; padding: 2.5rem clamp(1rem, 5vw, 3rem) 5rem; }
.article { max-width: var(--measure); margin: 0 auto; }
.article h1 { font-size: 1.9em; line-height: 1.3; margin: .2em 0 1em; letter-spacing: -.01em; }
.article h2 { font-size: 1.35em; line-height: 1.4; margin: 2.2em 0 .8em; }
.article h3 { font-size: 1.12em; margin: 1.8em 0 .6em; }
.article p { margin: 0 0 1.2em; }
.article blockquote { margin: 1.4em 0; padding: .2em 1.1em; border-left: 3px solid var(--border); color: var(--fg-soft); }
.article blockquote blockquote { margin: .6em 0; }
.article ul, .article ol { margin: 0 0 1.2em; padding-left: 1.4em; }
.article li { margin: .3em 0; }
.article strong { font-weight: 700; }
.article figure { margin: 1.6em 0; }
.article figcaption { font-size: .85em; color: var(--fg-soft); text-align: center; margin-top: .5em; }
.article img.zoomable { cursor: zoom-in; border-radius: var(--radius); margin: 0 auto; }
.article hr { border: none; border-top: 1px solid var(--border); margin: 2.4em 0; }

/* footnotes */
.footnote-ref a { font-variant-numeric: tabular-nums; text-decoration: none; font-size: .8em; padding: 0 .15em; color: var(--accent); font-weight: 600; cursor: pointer; }
section[data-footnotes] { margin-top: 3em; border-top: 1px solid var(--border); font-size: .9em; color: var(--fg-soft); }
body.js section[data-footnotes] { display: none; }
.fn-popover {
  position: absolute; z-index: 50; max-width: min(28rem, 90vw);
  background: var(--bg); color: var(--fg); border: 1px solid var(--border);
  border-radius: var(--radius); box-shadow: var(--shadow); padding: .9rem 1.1rem; font-size: .92em; line-height: 1.7;
}
.fn-popover p { margin: 0; }
.fn-popover .fn-close { position: absolute; top: .25rem; right: .35rem; cursor: pointer; color: var(--fg-soft); border: none; background: none; font-size: 1rem; }

/* cover (index) */
.cover { max-width: var(--measure); margin: 0 auto 2.5rem; text-align: center; padding: 2rem 0 1rem; }
.cover .title { font-size: 2.4em; font-weight: 800; letter-spacing: -.02em; margin: 0 0 .3em; }
.cover .author { color: var(--fg-soft); margin: 0 0 1.5em; }
.cover .cta { display: inline-block; background: var(--accent); color: var(--accent-fg); padding: .7em 1.6em; border-radius: 999px; text-decoration: none; font-weight: 600; }
.booktoc { max-width: var(--measure); margin: 0 auto 2.5rem; }
.booktoc ol { list-style: none; counter-reset: c; margin: 0; padding: 0; }
.booktoc li { counter-increment: c; border-bottom: 1px solid var(--border); }
.booktoc a { display: flex; gap: .8rem; padding: .85rem .4rem; text-decoration: none; color: var(--fg); }
.booktoc a:hover { color: var(--accent); }
.booktoc a::before { content: counter(c, decimal-leading-zero); color: var(--fg-soft); font-variant-numeric: tabular-nums; min-width: 2ch; }

/* pager */
.pager { display: flex; justify-content: space-between; gap: 1rem; max-width: var(--measure); margin: 3rem auto 0; }
.pager a { flex: 1; border: 1px solid var(--border); border-radius: var(--radius); padding: .9rem 1rem; text-decoration: none; color: var(--fg); background: var(--bg-soft); }
.pager a:hover { border-color: var(--accent); }
.pager .dir { display: block; font-size: .78rem; color: var(--fg-soft); margin-bottom: .2rem; }
.pager .nx { text-align: right; }
.pager .disabled { visibility: hidden; }

/* misc */
.totop { position: fixed; right: 1rem; bottom: 1rem; z-index: 35; opacity: 0; pointer-events: none; transition: opacity var(--dur); }
.totop.show { opacity: 1; pointer-events: auto; }
.scrim { position: fixed; inset: 0; background: rgba(0, 0, 0, .4); z-index: 25; opacity: 0; pointer-events: none; transition: opacity var(--dur); }
.scrim.show { opacity: 1; pointer-events: auto; }
.lightbox { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, .85); display: none; align-items: center; justify-content: center; padding: 2rem; cursor: zoom-out; }
.lightbox.open { display: flex; }
.lightbox img { max-width: 100%; max-height: 100%; border-radius: 6px; }

/* responsive */
@media (max-width: 1024px) {
  .layout { grid-template-columns: 1fr; }
  .toc {
    position: fixed; top: 0; left: 0; height: 100vh; width: min(82vw, 20rem);
    background: var(--bg); border-right: 1px solid var(--border);
    transform: translateX(-100%); transition: transform var(--dur); z-index: 40; box-shadow: var(--shadow);
  }
  .toc.open { transform: none; }
  .menu-btn { display: inline-flex; }
}
@media (min-width: 1025px) { .menu-btn { display: none; } .scrim { display: none; } }
@media (max-width: 600px) {
  :root { --lh: 1.85; --fs-base: calc(1.02rem * var(--font-scale)); }
  .content { padding: 1.5rem 1.1rem 4rem; }
  .brand { max-width: 38vw; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } html { scroll-behavior: auto; } }
```

- [ ] **Step 2: 重新构建样章并人工核对编译无误**

Run: `npm run build:sample && node -e "const s=require('fs').readFileSync('ecu-english-ebook/assets/reader.css','utf8');console.log('css bytes:',s.length)"`
Expected: 输出 `Built 2 page(s)…` 与 `css bytes:`（大于 4000），说明非占位内容已拷入。

- [ ] **Step 3: Commit**

```bash
git add src/assets/reader.css
git commit -m "feat: reader.css 设计系统（现代极简 + 浅/深/米三主题 + 响应式）"
```

---

## Task 9: 阅读行为 `reader.js`

**Files:**
- Modify (覆盖占位): `src/assets/reader.js`

- [ ] **Step 1: 写入完整 `src/assets/reader.js`**

```js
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
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  /* ---- theme ---- */
  var THEMES = ['light', 'sepia', 'dark'];
  function setTheme(t) { docEl.setAttribute('data-theme', t); LS.set('ecu-theme', t); }
  function cycleTheme() {
    var c = docEl.getAttribute('data-theme') || 'light';
    setTheme(THEMES[(THEMES.indexOf(c) + 1) % THEMES.length]);
  }

  /* ---- font scale ---- */
  var STEPS = [0.875, 1, 1.125, 1.25, 1.375];
  function curFont() { return parseFloat(getComputedStyle(docEl).getPropertyValue('--font-scale')) || 1; }
  function setFont(v) { docEl.style.setProperty('--font-scale', String(v)); LS.set('ecu-font', String(v)); }
  function bumpFont(d) {
    var i = STEPS.indexOf(curFont()); if (i < 0) i = 1;
    i = Math.max(0, Math.min(STEPS.length - 1, i + d));
    setFont(STEPS[i]);
  }

  /* ---- TOC ---- */
  var toc = $('.toc'), scrim = $('.scrim');
  function buildTOC() {
    if (!toc) return;
    var ol = el('ol');
    M.chapters.forEach(function (ch) {
      var li = el('li');
      var a = el('a', 'chap' + (ch.id === chapterId ? ' current' : ''), ch.title);
      a.href = ch.file; li.appendChild(a);
      if (ch.id === chapterId && ch.headings) {
        ch.headings.forEach(function (h) {
          if (h.level > 3) return;
          var sa = el('a', 'sub' + (h.level === 3 ? ' sub2' : ''), h.text);
          sa.href = '#' + h.id; sa.setAttribute('data-h', h.id);
          li.appendChild(sa);
        });
      }
      ol.appendChild(li);
    });
    var box = el('div');
    box.appendChild(el('h2', null, '目录'));
    box.appendChild(ol);
    toc.innerHTML = ''; toc.appendChild(box);
  }
  function openTOC(o) { if (!toc) return; toc.classList.toggle('open', o); if (scrim) scrim.classList.toggle('show', o); }

  /* ---- section spy ---- */
  function initSpy() {
    var links = {};
    $all('.toc a[data-h]').forEach(function (a) { links[a.getAttribute('data-h')] = a; });
    var ids = Object.keys(links);
    if (!ids.length || !('IntersectionObserver' in window)) return;
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          $all('.toc a[data-h]').forEach(function (a) { a.classList.remove('current'); });
          var a = links[e.target.id]; if (a) a.classList.add('current');
        }
      });
    }, { rootMargin: '-10% 0px -75% 0px' });
    ids.forEach(function (id) { var t = document.getElementById(id); if (t) obs.observe(t); });
  }

  /* ---- progress + position memory ---- */
  var bar = $('.progress'), toTop = $('.totop');
  var posKey = 'ecu-pos-' + chapterId, saveT;
  function savePos() {
    clearTimeout(saveT);
    saveT = setTimeout(function () { LS.set(posKey, String(window.scrollY)); LS.set('ecu-last', chapterId); }, 250);
  }
  function restorePos() {
    var y = LS.get(posKey);
    if (y != null) window.scrollTo(0, parseInt(y, 10) || 0);
  }
  function onScroll() {
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    var p = max > 0 ? h.scrollTop / max : 0;
    if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
    if (toTop) toTop.classList.toggle('show', h.scrollTop > 600);
    savePos();
  }

  /* ---- footnote popover ---- */
  var pop;
  function closePop() {
    if (pop) { pop.remove(); pop = null; document.removeEventListener('click', outside, true); }
  }
  function outside(e) {
    if (pop && !pop.contains(e.target) && !e.target.closest('.footnote-ref')) closePop();
  }
  function showFn(a) {
    closePop();
    var id = a.getAttribute('data-fn');
    var src = id && document.getElementById(id);
    if (!src) return;
    var content = src.innerHTML.replace(/<a[^>]*class="footnote-backref"[^>]*>[\s\S]*?<\/a>/g, '');
    pop = el('div', 'fn-popover');
    pop.appendChild(el('button', 'fn-close', '✕'));
    pop.appendChild(el('div', null, content));
    document.body.appendChild(pop);
    var r = a.getBoundingClientRect();
    var top = window.scrollY + r.bottom + 8;
    var left = window.scrollX + Math.min(r.left, window.innerWidth - pop.offsetWidth - 16);
    pop.style.top = top + 'px';
    pop.style.left = Math.max(8, left) + 'px';
    pop.querySelector('.fn-close').onclick = closePop;
    setTimeout(function () { document.addEventListener('click', outside, true); }, 0);
  }

  /* ---- lightbox ---- */
  var lb = $('.lightbox'), lbImg = lb && lb.querySelector('img');
  function openLb(src) { if (lb) { lbImg.src = src; lb.classList.add('open'); } }
  function closeLb() { if (lb) lb.classList.remove('open'); }

  /* ---- nav with view transitions ---- */
  function go(href) {
    if (!href) return;
    if (document.startViewTransition) document.startViewTransition(function () { location.href = href; });
    else location.href = href;
  }

  function ready() {
    buildTOC(); initSpy(); restorePos();

    var tb = $('#theme-btn'); if (tb) tb.onclick = cycleTheme;
    var fp = $('#font-plus'); if (fp) fp.onclick = function () { bumpFont(1); };
    var fm = $('#font-minus'); if (fm) fm.onclick = function () { bumpFont(-1); };
    var mb = $('#menu-btn'); if (mb) mb.onclick = function () { openTOC(!toc.classList.contains('open')); };
    if (scrim) scrim.onclick = function () { openTOC(false); };
    if (toc) toc.addEventListener('click', function (e) { if (e.target.closest('a')) openTOC(false); });

    // index：若读过别章，CTA 改为「继续阅读」
    if (chapterId === 'index') {
      var last = LS.get('ecu-last'); var cta = $('#start-cta');
      if (cta && last && last !== 'index') {
        var ch = M.chapters.filter(function (c) { return c.id === last; })[0];
        if (ch) { cta.textContent = '继续阅读 · ' + ch.title; cta.href = ch.file; }
      }
    }

    document.addEventListener('click', function (e) {
      var fnA = e.target.closest('.footnote-ref a, a[data-fn]');
      if (fnA) { e.preventDefault(); showFn(fnA); return; }
      var img = e.target.closest('img.zoomable');
      if (img) { openLb(img.getAttribute('src')); return; }
      if (e.target.closest('.lightbox')) closeLb();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closePop(); closeLb(); openTOC(false); }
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

    if (toTop) toTop.onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  if (document.readyState !== 'loading') ready();
  else document.addEventListener('DOMContentLoaded', ready);
})();
```

- [ ] **Step 2: 重新构建样章**

Run: `npm run build:sample && node -e "const s=require('fs').readFileSync('ecu-english-ebook/assets/reader.js','utf8');console.log('js bytes:',s.length)"`
Expected: `Built 2 page(s)…` 与 `js bytes:`（大于 4000）。

- [ ] **Step 3: Commit**

```bash
git add src/assets/reader.js
git commit -m "feat: reader.js（主题/字号/目录/进度/脚注弹层/位置记忆/键盘/灯箱）"
```

---

## Task 10: 样章浏览器验证 + 用户确认（前言 + 第一章）

**目的：** 这是 spec 约定的「先做样章确认」checkpoint。用真实渲染效果验证阅读体验，取得用户签字后再批量。

- [ ] **Step 1: 启动本地预览**

Run: `npm run serve`
Expected: 终端给出本地地址（如 `http://localhost:3000`）。

- [ ] **Step 2: 桌面端核对（≥1024）**

用 preview/浏览器打开 `index.html`，逐项确认：
- 封面标题/作者/「开始阅读」展示正常；全书目录列出第一章。
- 进入第一章：左侧常驻目录，正文版心居中、行宽适中。
- 顶栏：主题循环（浅→米→深）、字号 `A−/A＋`、均**刷新后仍保持**。
- 顶部阅读进度条随滚动增长；下滑出现「↑ 顶部」。
- 点击正文中的脚注 `[1]`：就地弹出注释卡片；点别处/Esc 关闭。
- 章内小节在左侧目录随滚动高亮。
- 上一章/下一章可用，切章有平滑过渡（支持的浏览器）。

截图留档：`preview_screenshot`（桌面宽度）。

- [ ] **Step 3: 平板端核对（约 768）**

调整窗口/设备到 ~768px：目录转为抽屉，点击 `☰` 滑出、点击遮罩关闭；版式不拥挤。
截图留档。

- [ ] **Step 4: 手机端核对（约 390）**

调整到 ~390px：顶栏精简、正文左右留白合适、字号可调、抽屉目录可用、脚注弹层不溢出屏幕。
截图留档。

- [ ] **Step 5: 三主题逐一肉眼检查**

浅色 / 米色护眼 / 深色：对比度舒适、边框/引用/脚注样式协调、无刺眼纯黑白。

- [ ] **Step 6: 取得用户确认（阻塞点）**

把三档截图与三主题截图呈交用户。**得到「可以/通过」后方可进入 Task 11。** 若有调整意见，回到 Task 8/9 修改并重做本任务。

- [ ] **Step 7: Commit（如本任务有微调）**

```bash
git add -A
git commit -m "polish: 样章阅读体验按验证结果微调"
```

---

## Task 11: 全量构建 + 产物校验

**Files:**
- Create: `build/validate.mjs`

- [ ] **Step 1: 实现 `build/validate.mjs`**

```js
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'ecu-english-ebook';
const PAGES = ['index.html', 'chapter1.html', 'chapter2.html', 'chapter3.html', 'chapter4.html',
  'chapter5.html', 'chapter6.html', 'chapter7.html', 'chapter8.html', 'end.html'];
const ASSETS = ['assets/reader.css', 'assets/reader.js', 'assets/manifest.js'];

let errors = 0;
const err = (m) => { console.error('✗', m); errors++; };

PAGES.forEach((f) => { if (!existsSync(join(OUT, f))) err('缺少页面 ' + f); });
ASSETS.forEach((a) => { if (!existsSync(join(OUT, a))) err('缺少资源 ' + a); });

PAGES.filter((f) => existsSync(join(OUT, f))).forEach((f) => {
  const h = readFileSync(join(OUT, f), 'utf8');
  ASSETS.forEach((a) => { if (!h.includes(a)) err(`${f} 未引用 ${a}`); });

  // 内部 .html 链接可解析
  [...h.matchAll(/href="([^"]+\.html)(?:#[^"]*)?"/g)].map((m) => m[1])
    .forEach((l) => { if (!/^https?:/.test(l) && !existsSync(join(OUT, l))) err(`${f} 坏内链 → ${l}`); });

  // 引用的本地图片存在
  [...h.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^https?:/.test(s))
    .forEach((s) => { if (!existsSync(join(OUT, s))) err(`${f} 缺图 → ${s}`); });

  // 脚注引用都有定义
  [...h.matchAll(/data-fn="([^"]+)"/g)].map((m) => m[1])
    .forEach((id) => { if (!h.includes(`id="${id}"`)) err(`${f} 脚注 ${id} 无定义`); });
});

console.log(errors ? `校验失败（${errors} 处问题）` : `校验通过（${PAGES.length} 页）`);
process.exit(errors ? 1 : 0);
```

- [ ] **Step 2: 全量构建（10 篇）**

Run: `npm run build`
Expected: `Built 10 page(s) → ecu-english-ebook/`，无 error。

- [ ] **Step 3: 运行校验**

Run: `npm run validate`
Expected: `校验通过（10 页）`，退出码 0。若报具体问题（坏链/缺图/脚注），定位对应 `book-src` 源或后处理逻辑修复后重跑 Step 2–3。

- [ ] **Step 4: 跑全部单元测试回归**

Run: `npm test`
Expected: render/postprocess/manifest/template 全部 PASS。

- [ ] **Step 5: 抽查最大章节（第三章）在浏览器中可正常滚动/脚注/目录**

`npm run serve` → 打开 `chapter3.html`，确认长章节性能正常、目录小节齐全、脚注弹层可用。

- [ ] **Step 6: Commit**

```bash
git add build/validate.mjs
git commit -m "feat: 产物校验脚本（页面/资源/内链/图片/脚注）+ 全量构建通过"
```

---

## Task 12: 项目说明、部署配置与收尾

**Files:**
- Modify: `README.md`
- Create: `vercel.json`（可选，按用户意愿）

- [ ] **Step 1: 完善 `README.md`**

```markdown
# 《人人都能用英语》HTML 电子书

把 [ZuodaoTech/everyone-can-use-english](https://github.com/ZuodaoTech/everyone-can-use-english) 的同名书做成现代极简、跨设备（PC/平板/手机）的 HTML 电子书。

## 构建

```bash
npm install
npm run fetch          # 拉取 /book 源到 book-src/（已随仓库提交，可跳过）
npm run build          # 构建全部 10 篇到 ecu-english-ebook/
npm run validate       # 校验产物
npm test               # 构建逻辑单元测试
```

## 预览
- 本地双击 `ecu-english-ebook/index.html` 即可阅读，或：
- `npm run serve` 启动本地静态服务器。

## 功能
响应式三档布局、全书+章内目录、章节导航与键盘翻页、阅读进度条、
浅/深/米色护眼三主题、字号调节、脚注点击弹层、阅读位置记忆、回到顶部、图片放大。

## 架构
`build/` 构建脚本（markdown-it 渲染 → cheerio 后处理 → 套壳组装）；
`src/assets/` 手写设计系统与行为；产物为纯静态站。详见 `docs/superpowers/`。
```

- [ ] **Step 2:（可选，需用户确认）创建 `vercel.json`**

> 仅当用户希望部署到 Vercel 时创建。

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "ecu-english-ebook",
  "framework": null,
  "cleanUrls": true
}
```

- [ ] **Step 3: 本地最终自测**

Run: `npm run build && npm run validate && npm test`
Expected: 构建 10 页、校验通过、测试全过。

- [ ] **Step 4: Commit**

```bash
git add README.md vercel.json
git commit -m "docs: 完善项目说明并添加 Vercel 部署配置"
```

- [ ] **Step 5:（可选，需用户确认）部署到 Vercel**

按用户指示执行部署（如 `vercel` CLI 或连接 Git 仓库自动部署）。输出目录为 `ecu-english-ebook`，构建命令 `npm run build`。

---

## Self-Review（计划自审记录）

**1. Spec 覆盖**
- 源内容/Markdown 特征 → Task 2（抓取）、Task 3/4（渲染脚注/嵌套引用/中英混排）。✓
- 混合渲染（HTML Anything + 外壳）→ Task 3 渲染接口（探测/回退）+ Task 6–9 外壳；HTML Anything 作可选增强（见下「偏差说明」）。✓
- 多页静态站 → Task 6/7 产物结构。✓
- 先样章后批量 → Task 7 `--sample`、Task 10 验证 checkpoint、Task 11 全量。✓
- 核心 10 项功能 → 响应式(8/9)、目录(9)、章节导航+键盘(9)、进度条(9)、三主题(8/9)、字号(9)、中英精排(8)、脚注弹层(4/8/9)、位置记忆(9)、回到顶部+图片放大(8/9)。✓
- 米色护眼主题 → Task 8 `[data-theme="sepia"]` + Task 9 主题循环含 sepia。✓
- 容错（daemon 回退/缺图/坏链/无 JS/localStorage）→ Task 3 回退、Task 11 校验、Task 8 `body.js` 无 JS 回退、Task 9 `LS` try/catch。✓
- 测试与验证 → Task 3–6 单测、Task 10 浏览器验证、Task 11 校验脚本。✓
- 部署 → Task 12 Vercel（可选）。✓

**2. 占位符扫描**：Task 7 Step 1 中 `usingHA` 行已明确标注为需删除的无意义占位并给出处理说明；其余步骤均为可执行的完整代码/命令。无 TBD/TODO 残留。

**3. 类型/命名一致性**：`renderMarkdown`/`markdownItRender`/`isHtmlAnythingAvailable`（render.mjs）、`postprocess`（postprocess.mjs）、`deriveTitle`/`buildManifest`（manifest.mjs）、`pageHtml`（template.mjs）在 build.mjs 的 import 与调用一致；模板 DOM 的 `id`/`class`（`#theme-btn`/`#menu-btn`/`#font-plus`/`#font-minus`/`#prev-link`/`#next-link`/`.progress`/`.toc`/`.scrim`/`.totop`/`.lightbox`/`.pager a`/`.footnote-ref`/`img.zoomable`/`#start-cta`）与 reader.js 选择器、reader.css 选择器三方一致；manifest `window.__ECU_MANIFEST__` 生产端（build.mjs）与消费端（reader.js）一致。✓

**偏差说明（需在执行交接时向用户确认）：** 因产物视觉由本项目 `reader.css` 完全掌控（现代极简），渲染器只需产出语义 HTML，且 HTML Anything 守护进程在规划时不可用——计划以 `markdown-it`（spec 指定的回退渲染器）为**具体默认渲染器**，HTML Anything 保留为**同接口的可选增强**（`render.mjs` 已含探测与接入位）。该选择完全满足 spec 的成功标准与阅读体验目标。
