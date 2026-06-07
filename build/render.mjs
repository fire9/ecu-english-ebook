import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';

// Markdown → 语义化正文 HTML。视觉完全由 reader.css（贵赞编辑墨水）掌控，
// 故渲染器只需产出干净的标准 HTML（标题/段落/引用/列表/脚注/图片）。
export function createRenderer() {
  const md = new MarkdownIt({ html: false, linkify: true, typographer: false, breaks: false });
  md.use(footnote);
  return md;
}

const shared = createRenderer();
export function renderMarkdown(markdown) {
  return shared.render(markdown);
}
