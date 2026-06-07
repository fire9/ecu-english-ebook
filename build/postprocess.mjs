import * as cheerio from 'cheerio';

const pad2 = (n) => String(n).padStart(2, '0');
// 书中对 book/files/ 附件（GRE/TOEFL 题库、音频等）的引用 → 指向原仓库
const GH_FILES = 'https://github.com/ZuodaoTech/everyone-can-use-english/blob/main/book/';

/**
 * 归一化渲染后的正文 HTML，并抽取标题。
 * @returns {{ html:string, headings:Array<{id,level,text}>, title:string }}
 */
export function postprocess(html, { stripFirstH1 = true } = {}) {
  const $ = cheerio.load(html, null, false);

  // 中和内联样式，确保主题由 reader.css 统一控制
  $('[style]').removeAttr('style');

  // 抽取并（按需）移除首个 H1，作为封页章题
  let title = '';
  const firstH1 = $('h1').first();
  if (firstH1.length) {
    title = firstH1.text().trim();
    if (stripFirstH1) firstH1.remove();
  }

  // 标题锚点 + 抽取章内小节（h2/h3）
  const headings = [];
  let i = 0;
  $('h1, h2, h3').each((_, el) => {
    const $el = $(el);
    const id = 's' + (++i);
    $el.attr('id', id);
    const level = Number(el.tagName.slice(1));
    if (level >= 2) headings.push({ id, level, text: $el.text().trim().replace(/^\d+[.、]\s*/, '') });
  });

  // h2 folio：把开头的「N.」拆成 data-folio，正文只留标题
  $('h2').each((_, el) => {
    const $el = $(el);
    const m = $el.text().match(/^\s*(\d+)[.、]\s*(.+)$/);
    if (m) { $el.attr('data-folio', pad2(m[1])); $el.text(m[2]); }
  });

  // 脚注引用 → 弹层钩子
  $('sup.footnote-ref > a').each((_, el) => {
    const $a = $(el);
    const fn = ($a.attr('href') || '').replace(/^#/, '');
    if (fn) { $a.attr('data-fn', fn); $a.attr('role', 'button'); }
  });

  // 链接：内部 .md→.html（README→index），外部加 target/rel
  $('a[href]').each((_, el) => {
    const $a = $(el);
    let href = $a.attr('href');
    if (!href) return;
    if (/^https?:\/\//i.test(href)) {
      $a.attr('target', '_blank'); $a.attr('rel', 'noopener noreferrer');
    } else if (/(^|\/)files\//i.test(href)) {
      // 附件（未随站点打包）→ 指向原仓库，外链打开
      $a.attr('href', GH_FILES + href.replace(/^\.?\//, ''));
      $a.attr('target', '_blank'); $a.attr('rel', 'noopener noreferrer');
    } else if (/\.md(#|$)/i.test(href)) {
      href = href.replace(/README\.md/i, 'index.html').replace(/\.md(#|$)/i, '.html$1');
      $a.attr('href', href);
    }
  });

  // 图片：路径归一 + 懒加载 + 放大
  $('img').each((_, el) => {
    const $img = $(el);
    let src = $img.attr('src') || '';
    if (!/^https?:/i.test(src)) {
      src = src.replace(/^\.?\//, '').replace(/^book-src\//, '');
      if (!src.startsWith('images/')) src = 'images/' + src.split('/').pop();
    }
    $img.attr('src', src);
    $img.attr('loading', 'lazy');
    $img.attr('decoding', 'async');
    $img.addClass('zoomable');
  });

  return { html: $.html(), headings, title };
}
