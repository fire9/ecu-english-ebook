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
  ASSETS.forEach((a) => { if (h.indexOf(a) < 0) err(`${f} 未引用 ${a}`); });
  // 内部 .html 链接可解析
  [...h.matchAll(/href="([^"]+\.html)(?:[?#][^"]*)?"/g)].map((m) => m[1])
    .forEach((l) => { if (!/^https?:/.test(l) && !existsSync(join(OUT, l))) err(`${f} 坏内链 → ${l}`); });
  // 引用的本地图片存在
  [...h.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^https?:/.test(s))
    .forEach((s) => { if (!existsSync(join(OUT, s.split('?')[0]))) err(`${f} 缺图 → ${s}`); });
  // 脚注引用都有定义
  [...h.matchAll(/data-fn="([^"]+)"/g)].map((m) => m[1])
    .forEach((id) => { if (h.indexOf('id="' + id + '"') < 0) err(`${f} 脚注 ${id} 无定义`); });
});

console.log(errors ? `校验失败（${errors} 处问题）` : `校验通过（${PAGES.length} 页）`);
process.exit(errors ? 1 : 0);
