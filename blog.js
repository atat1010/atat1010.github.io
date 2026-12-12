'use strict';

const intro = document.querySelector('#intro');
const heading = document.querySelector('#view-heading');
const content = document.querySelector('#content');
const status = document.querySelector('#status');
const navigation = document.querySelector('#navigation');
const searchPanel = document.querySelector('#search-panel');
const searchToggle = document.querySelector('#search-toggle');
const queryField = document.querySelector('#query');
const themeToggle = document.querySelector('#theme-toggle');
const sources = ['./legacy-posts.json', './notes/notes.json'].map(url => ({ url, pending: true, posts: [] }));
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'sentence' });
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—' };
let searchOpen = false;
let composing = false;
let query = '';
let previousFocus;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function field(record, name) {
  return record[name] ?? record[name[0].toUpperCase() + name.slice(1)];
}

function string(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function safeUrl(value) {
  const raw = string(value);
  if (!raw || /[\u0000-\u001f\u007f\\]/u.test(raw) || raw.startsWith('//')) return '';
  try {
    const url = new URL(raw, document.baseURI);
    if (url.username || url.password || url.origin !== location.origin) return '';
    if (/^[a-z][a-z\d+.-]*:/i.test(raw) && url.protocol !== 'https:') return '';
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.href;
  } catch {
    return '';
  }
}

function decodeEntities(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, name) => {
    const entity = name.toLowerCase();
    if (!entity.startsWith('#')) return Object.hasOwn(entities, entity) ? entities[entity] : match;
    const point = entity.startsWith('#x') ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

function cleanSummary(value) {
  const plain = decodeEntities(string(value))
    .replace(/<!--[\s\S]*?-->|{[%{][\s\S]*?[%}]}/g, ' ')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/?(?:a|b|strong|em|i|code|span)\b(?:\s+[^>]*?)?>/gi, '')
    .replace(/<\/?(?:p|br|div|li|ul|ol|pre|blockquote|h[1-6]|img|hr|table|tbody|tr|td|th|figure|figcaption)\b[^>]*>/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)\n]*\)/g, '')
    .replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
    .replace(/^[ \t]*(?:#{1,6}\s+|>\s+|[-*+]\s+|~{3,}\w*|\x60{3,}\w*)/gm, '')
    .replace(/(\*{1,2}|__|~~)(\S(?:[^\n]*?\S)?)\1/g, '$2')
    .replace(/\x60+([^\n\x60]+)\x60+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(segmenter.segment(plain), ({ segment }) => segment).slice(0, 2).join('').trim();
}

function parseDate(value) {
  const day = /^\d{4}-\d{2}-\d{2}(?=$|[T ])/u.exec(string(value))?.[0];
  if (!day) return '';
  const parsed = new Date(day);
  return Number.isFinite(+parsed) && parsed.toISOString().startsWith(day) ? day : '';
}

function normalize(record) {
  if (!record || typeof record !== 'object') return null;
  const title = string(field(record, 'title'));
  const id = string(field(record, 'id'));
  const rawUrl = field(record, 'url');
  const url = safeUrl(rawUrl) || (!rawUrl && /^[a-z\d_-]+$/i.test(id) ? safeUrl('./notes/' + id + '/') : '');
  if (!title || !url) return null;
  const published = field(record, 'publishedAt');
  const date = parseDate(field(record, 'date')) || parseDate(published) || parseDate(field(record, 'updated'));
  const tags = field(record, 'tags');
  const topics = new Set((Array.isArray(tags) ? tags : [tags]).map(string).filter(Boolean));
  const category = string(field(record, 'category'));
  if (category) topics.add(category);
  return {
    title, url, date, topics,
    order: (parseDate(published) === date && string(published)) || date,
    summary: cleanSummary(field(record, 'summary'))
  };
}

function articles() {
  const distinct = new Map();
  for (const { posts } of sources) {
    for (const post of posts) {
      const key = post.date
        ? post.date + '|' + post.title.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
        : post.url;
      const existing = distinct.get(key);
      if (!existing) {
        distinct.set(key, { ...post, topics: new Set(post.topics) });
        continue;
      }
      for (const topic of post.topics) existing.topics.add(topic);
      existing.summary ||= post.summary;
    }
  }
  return Array.from(distinct.values()).sort((a, b) => b.order.localeCompare(a.order) || a.title.localeCompare(b.title, 'zh-CN'));
}

function currentRoute() {
  const hash = location.hash.slice(1);
  if (hash === 'archive') return { view: 'archive' };
  if (hash === 'topics') return { view: 'topics' };
  if (hash.startsWith('topics/')) {
    try { return { view: 'topics', topic: decodeURIComponent(hash.slice(7)) }; } catch {}
  }
  return { view: 'articles' };
}

function topicLink(topic, terms) {
  const link = element('a');
  link.href = '#topics/' + encodeURIComponent(topic);
  highlight(link, topic, terms);
  return link;
}

function highlight(node, text, terms = []) {
  if (!terms.length) {
    node.textContent = text;
    return;
  }
  const escaped = terms.map(term => term.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(escaped.join('|'), 'giu');
  let start = 0;
  for (const match of text.matchAll(pattern)) {
    node.append(text.slice(start, match.index), element('mark', match[0]));
    start = match.index + match[0].length;
  }
  node.append(text.slice(start));
}

function titleLink(post, terms) {
  const link = element('a');
  link.href = post.url;
  highlight(link, post.title, terms);
  return link;
}

function dateLabel(date, compact = false) {
  const label = element('time', compact ? date.slice(5) : date);
  label.dateTime = date;
  return label;
}

function renderFeed(posts, terms) {
  for (const post of posts) {
    const article = element('article');
    const title = element('h3');
    title.append(titleLink(post, terms));
    article.append(title);
    if (post.summary) {
      const summary = element('p', '', 'summary');
      highlight(summary, post.summary, terms);
      article.append(summary);
    }
    const metadata = element('div', '', 'metadata');
    if (post.date) metadata.append(dateLabel(post.date));
    for (const topic of post.topics) metadata.append(topicLink(topic, terms));
    if (metadata.childNodes.length) article.append(metadata);
    content.append(article);
  }
}

function renderArchive(posts) {
  let year;
  let list;
  for (const post of posts) {
    const nextYear = post.date.slice(0, 4);
    if (nextYear !== year) {
      year = nextYear;
      list = element('ul', '', 'archive-list');
      content.append(element('h3', year || '日期未记录', 'archive-year'), list);
    }
    const row = element('li');
    row.append(post.date ? dateLabel(post.date, true) : element('span'), titleLink(post));
    list.append(row);
  }
}

function renderTopics(posts) {
  const topics = new Set(posts.flatMap(post => [...post.topics]));
  const list = element('ul', '', 'topic-list');
  for (const topic of [...topics].sort((a, b) => a.localeCompare(b, 'zh-CN'))) {
    const item = element('li');
    item.append(topicLink(topic));
    list.append(item);
  }
  content.append(list);
}

function linkContext(link) {
  if (!(link instanceof HTMLAnchorElement) || !content.contains(link)) return null;
  return { href: link.href, article: link.closest('article')?.querySelector('h3 a').href };
}

function restoreLink(context, preventScroll) {
  if (!context) return false;
  for (const link of content.querySelectorAll('a')) {
    const candidate = linkContext(link);
    if (candidate.href === context.href && candidate.article === context.article) {
      link.focus({ preventScroll });
      return true;
    }
  }
  return false;
}

function render() {
  const { view, topic } = currentRoute();
  const terms = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  let posts = articles();

  intro.hidden = searchOpen || view !== 'articles';
  heading.textContent = searchOpen ? '搜索结果' : topic || { articles: '文章', archive: '归档', topics: '专题' }[view];
  heading.setAttribute('aria-level', searchOpen || view === 'articles' ? '2' : '1');
  for (const link of navigation.querySelectorAll('a[href^="#"]')) {
    if (!searchOpen && link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  if (searchOpen && terms.length) {
    const needles = terms.map(term => term.toLowerCase());
    posts = posts.filter(post => {
      const fields = [post.title, post.summary, ...post.topics].map(text => text.toLowerCase());
      return needles.every(term => fields.some(text => text.includes(term)));
    });
  } else if (!searchOpen && topic) {
    posts = posts.filter(post => post.topics.has(topic));
  }

  const pending = sources.some(source => source.pending);
  const failures = sources.filter(source => source.failed).length;
  const messages = [];
  if (pending && !posts.length) messages.push('正在读取文章索引…');
  if (failures === sources.length && !posts.length) messages.push('文章索引暂时无法读取，可访问下方旧站归档。');
  else if (failures) messages.push('部分文章暂时无法读取。');
  if (searchOpen && !terms.length) messages.push('输入关键词开始搜索。');
  else if (!pending && !posts.length && failures !== sources.length) {
    messages.push(searchOpen ? '没有匹配的文章。' : '暂无文章。');
  } else if (searchOpen && posts.length) messages.push('找到 ' + posts.length + ' 篇文章。');
  status.textContent = messages.join(' ');

  const focusedLink = linkContext(document.activeElement);
  content.replaceChildren();
  if (searchOpen && !terms.length) return;
  if (!searchOpen && topic) {
    const back = element('a', '全部专题', 'topic-back');
    back.href = '#topics';
    content.append(back);
  }
  if (searchOpen || view === 'articles' || topic) renderFeed(posts, searchOpen ? terms : []);
  else if (view === 'archive') renderArchive(posts);
  else if (posts.length) renderTopics(posts);
  restoreLink(focusedLink, true);
}

async function loadSource(source) {
  try {
    const response = await fetch(source.url, { cache: 'no-cache', signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw new Error('Article index unavailable');
    const data = await response.json();
    if (!Array.isArray(data)) throw new TypeError('Expected an article array');
    source.posts = data.map(normalize).filter(Boolean);
    source.failed = source.posts.length !== data.length;
  } catch {
    source.failed = true;
  } finally {
    source.pending = false;
    render();
  }
}

function openSearch() {
  if (!searchOpen) {
    const node = document.activeElement;
    previousFocus = { node, link: linkContext(node) };
  }
  searchOpen = true;
  searchPanel.hidden = false;
  searchToggle.setAttribute('aria-expanded', 'true');
  render();
  queryField.focus();
}

function closeSearch() {
  searchOpen = composing = false;
  queryField.value = query = '';
  searchPanel.hidden = true;
  searchToggle.setAttribute('aria-expanded', 'false');
}

function dismissSearch() {
  closeSearch();
  render();
  const node = previousFocus?.node;
  const target = node?.isConnected && node !== document.body ? node : searchToggle;
  if (!restoreLink(previousFocus?.link, false)) target.focus();
}

searchToggle.addEventListener('click', () => searchOpen ? dismissSearch() : openSearch());
document.querySelector('#close-search').addEventListener('click', dismissSearch);
queryField.addEventListener('compositionstart', () => { composing = true; });
queryField.addEventListener('compositionend', () => {
  composing = false;
  query = queryField.value;
  render();
});
queryField.addEventListener('input', event => {
  if (composing || event.isComposing) return;
  query = queryField.value;
  render();
});

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || composing || event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape' && searchOpen) {
    event.preventDefault();
    dismissSearch();
    return;
  }
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
  const controlK = event.key.toLowerCase() === 'k' && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
  if (slash || controlK) {
    event.preventDefault();
    openSearch();
  }
});

function changeView() {
  if (searchOpen) closeSearch();
  render();
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => {
  if (location.hash !== '#main') changeView();
});
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash && link.hash !== '#main' && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    changeView();
  }
});

let sessionTheme;
function updateThemeButton() {
  themeToggle.textContent = document.documentElement.dataset.theme === 'dark' ? '浅色' : '深色';
  themeToggle.setAttribute('aria-label', '切换到' + themeToggle.textContent + '主题');
}
themeToggle.addEventListener('click', () => {
  sessionTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = sessionTheme;
  try { localStorage.setItem(themeKey, sessionTheme); } catch {}
  updateThemeButton();
});
systemTheme.addEventListener('change', () => {
  if (!sessionTheme) applyTheme();
  updateThemeButton();
});
window.addEventListener('storage', event => {
  if (event.key !== themeKey && event.key !== null) return;
  sessionTheme = undefined;
  applyTheme();
  updateThemeButton();
});

updateThemeButton();
render();
Promise.all(sources.map(loadSource)).then(async () => {
  // Preserve the existing homepage excerpt when the notes index omits a summary.
  const note = articles().find(post => !post.summary && new URL(post.url).pathname.startsWith('/notes/'));
  if (!note) return;
  try {
    const response = await fetch(note.url, { cache: 'no-cache', signal: AbortSignal.timeout(2500) });
    if (!response.ok) return;
    const html = await response.text();
    const prose = html.split('<div class="prose">')[1];
    const excerpt = /<p>([\s\S]*?)(?:<br\s*\/?>|<\/p>)/i.exec(prose || '')?.[1];
    const summary = cleanSummary(excerpt);
    if (!summary) return;
    const original = sources.flatMap(source => source.posts).find(post => post.url === note.url);
    original.summary = /[。！？.!?]$/u.test(summary) ? summary : summary + '。';
    render();
  } catch {
    // The index remains usable when the optional excerpt is unavailable.
  }
});
