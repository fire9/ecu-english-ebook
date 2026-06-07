export function deriveTitle(markdown, fallback) {
  const m = markdown.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : fallback;
}

export function buildManifest(chapters) {
  return { title: '人人都能用英语', author: '李笑来', chapters };
}
