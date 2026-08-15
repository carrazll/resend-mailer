/**
 * markdown.js —— Markdown 解析与渲染
 */
import matter from 'gray-matter';
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: true });

/** 解析 Markdown，返回 { data: front matter 配置, content: 正文 } */
export function parseMarkdown(raw) {
  return matter(raw);
}

/** 将 Markdown 正文渲染为 HTML */
export async function renderMarkdown(content) {
  return marked.parse(content);
}
