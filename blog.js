'use strict';

const siteHeader = document.querySelector('#site-header');
const intro = document.querySelector('#intro');
const introCount = document.querySelector('#intro-count');
const heading = document.querySelector('#view-heading');
const filterBar = document.querySelector('#filter-bar');
const content = document.querySelector('#content');
const status = document.querySelector('#status');
const navigation = document.querySelector('#navigation');
const searchModal = document.querySelector('#search-modal');
const searchBackdrop = document.querySelector('#search-backdrop');
const searchToggle = document.querySelector('#search-toggle');
const closeSearchBtn = document.querySelector('#close-search');
const queryField = document.querySelector('#query');
const searchResults = document.querySelector('#search-results');
const searchMeta = document.querySelector('#search-meta');
const themeToggle = document.querySelector('#theme-toggle');
const backToTop = document.querySelector('#back-to-top');

const sources = ['./legacy-posts.json', './notes/notes.json'].map(url => ({ url, pending: true, posts: [] }));
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'sentence' });
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—' };

let activeCategory = '';
let searchOpen = false;
let composing = false;
let query = '';
let activeResultIndex = 0;
let previousFocus = null;
let hasAnimatedInitialFeed = false;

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
  const tagList = (Array.isArray(tags) ? tags : [tags]).map(string).filter(Boolean);
  const topics = new Set(tagList);
  const category = string(field(record, 'category')) || tagList[0] || '';
  if (category) topics.add(category);
  return {
    title,
    url,
    date,
    category,
    topics,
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
      existing.category ||= post.category;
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

function dateLabel(date, compact = false) {
  const label = element('time', compact ? date.slice(5) : date, 'post-date');
  label.dateTime = date;
  return label;
}

/* Sliding hover pill controller for any list */
function attachSlidingHover(list, rowSelector) {
  const pill = element('div', '', 'hover-pill');
  pill.setAttribute('aria-hidden', 'true');
  list.prepend(pill);

  function moveTo(row) {
    if (!row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    pill.style.transform = `translateY(${rowRect.top - listRect.top}px)`;
    pill.style.height = `${rowRect.height}px`;
    pill.classList.add('is-visible');
  }

  list.addEventListener('pointerover', event => {
    const row = event.target.closest(rowSelector);
    if (row && list.contains(row)) {
      moveTo(row);
    }
  });

  list.addEventListener('pointerleave', () => {
    pill.classList.remove('is-visible');
  });

  list.addEventListener('focusin', event => {
    const row = event.target.closest(rowSelector);
    if (row && list.contains(row)) {
      moveTo(row);
    }
  });

  list.addEventListener('focusout', event => {
    if (!list.contains(event.relatedTarget)) {
      pill.classList.remove('is-visible');
    }
  });
}

/* Sliding filter bar indicator */
function syncFilterIndicator() {
  const indicator = filterBar.querySelector('.filter-indicator');
  const active = filterBar.querySelector('.filter-tab[aria-pressed="true"]');
  if (!indicator || !active) return;
  indicator.style.width = `${active.offsetWidth}px`;
  indicator.style.height = `${active.offsetHeight}px`;
  indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
  indicator.classList.add('is-ready');
}

function renderFilterBar(allPosts) {
  const counts = new Map();
  for (const post of allPosts) {
    if (post.category) {
      counts.set(post.category, (counts.get(post.category) || 0) + 1);
    }
  }
  if (!counts.size) {
    filterBar.hidden = true;
    return;
  }
  const categories = [...counts.keys()].sort((a, b) => (counts.get(b) - counts.get(a)) || a.localeCompare(b, 'zh-CN'));
  const existingKeys = Array.from(filterBar.querySelectorAll('.filter-tab')).map(b => b.dataset.category);
  const nextKeys = ['', ...categories];
  const sameStructure = existingKeys.length === nextKeys.length && existingKeys.every((k, i) => k === nextKeys[i]);

  if (sameStructure) {
    for (const btn of filterBar.querySelectorAll('.filter-tab')) {
      const cat = btn.dataset.category || '';
      btn.setAttribute('aria-pressed', String(cat === activeCategory));
      const countNode = btn.querySelector('.filter-tab-count');
      if (countNode) countNode.textContent = String(cat ? counts.get(cat) : allPosts.length);
    }
  } else {
    const indicator = element('span', '', 'filter-indicator');
    indicator.setAttribute('aria-hidden', 'true');
    const tabs = nextKeys.map(cat => {
      const btn = element('button', '', 'filter-tab');
      btn.type = 'button';
      btn.dataset.category = cat;
      btn.setAttribute('aria-pressed', String(cat === activeCategory));
      btn.append(
        element('span', cat || '全部'),
        element('span', String(cat ? counts.get(cat) : allPosts.length), 'filter-tab-count')
      );
      return btn;
    });
    filterBar.replaceChildren(indicator, ...tabs);
  }
  filterBar.hidden = false;
  requestAnimationFrame(syncFilterIndicator);
}

function groupByYear(posts) {
  const groups = [];
  for (const post of posts) {
    const year = post.date ? post.date.slice(0, 4) : '未归档';
    const last = groups[groups.length - 1];
    if (!last || last.year !== year) {
      groups.push({ year, posts: [post] });
    } else {
      last.posts.push(post);
    }
  }
  return groups;
}

function renderFeed(posts) {
  const shouldStagger = !hasAnimatedInitialFeed && posts.length > 0;
  let globalIndex = 0;

  for (const { year, posts: yearPosts } of groupByYear(posts)) {
    const group = element('section', '', 'year-group');
    const yearHeader = element('div', '', 'year-header');
    yearHeader.append(
      element('h3', year, 'year-heading'),
      element('span', '', 'year-rule'),
      element('span', `${yearPosts.length} 篇`, 'year-count')
    );
    group.append(yearHeader);

    const list = element('ul', '', 'post-list');
    for (const post of yearPosts) {
      const li = element('li', '', 'post-item');
      if (shouldStagger && globalIndex < 12) {
        li.classList.add('is-stagger');
        li.style.setProperty('--stagger-delay', `${Math.min(globalIndex * 28, 260)}ms`);
      }
      globalIndex++;

      const row = element('a', '', 'post-row');
      row.href = post.url;

      const head = element('div', '', 'post-row-head');
      head.append(element('span', post.title, 'post-title'));

      const meta = element('span', '', 'post-meta');
      if (post.category) meta.append(element('span', post.category, 'post-cat'));
      if (post.date) meta.append(dateLabel(post.date, true));
      const arrow = element('span', '→', 'post-arrow');
      arrow.setAttribute('aria-hidden', 'true');
      meta.append(arrow);

      head.append(meta);
      row.append(head);

      if (post.summary) {
        row.append(element('p', post.summary, 'post-summary'));
      }

      li.append(row);
      list.append(li);
    }

    attachSlidingHover(list, '.post-row');
    group.append(list);
    content.append(group);
  }

  if (shouldStagger) {
    hasAnimatedInitialFeed = true;
  }
}

function renderArchive(posts) {
  for (const { year, posts: yearPosts } of groupByYear(posts)) {
    const group = element('section', '', 'year-group');
    const yearHeader = element('div', '', 'year-header');
    yearHeader.append(
      element('h3', year, 'year-heading'),
      element('span', '', 'year-rule'),
      element('span', `${yearPosts.length} 篇`, 'year-count')
    );
    group.append(yearHeader);

    const list = element('ul', '', 'archive-list');
    for (const post of yearPosts) {
      const li = element('li', '', 'archive-item');
      const row = element('a', '', 'archive-row');
      row.href = post.url;

      if (post.date) {
        const t = element('time', post.date.slice(5));
        t.dateTime = post.date;
        row.append(t);
      } else {
        row.append(element('span', '—'));
      }
      row.append(element('span', post.title, 'archive-title'));
      row.append(post.category ? element('span', post.category, 'archive-cat') : element('span'));
      const arrow = element('span', '→', 'post-arrow');
      arrow.setAttribute('aria-hidden', 'true');
      row.append(arrow);

      li.append(row);
      list.append(li);
    }

    attachSlidingHover(list, '.archive-row');
    group.append(list);
    content.append(group);
  }
}

function renderTopics(posts) {
  const counts = new Map();
  for (const post of posts) {
    for (const topic of post.topics) {
      counts.set(topic, (counts.get(topic) || 0) + 1);
    }
  }
  const list = element('ul', '', 'topic-list');
  const sorted = [...counts.keys()].sort((a, b) => (counts.get(b) - counts.get(a)) || a.localeCompare(b, 'zh-CN'));
  for (const topic of sorted) {
    const item = element('li');
    const link = element('a', '', 'topic-link');
    link.href = '#topics/' + encodeURIComponent(topic);
    link.append(element('span', topic), element('span', String(counts.get(topic)), 'topic-count'));
    item.append(link);
    list.append(item);
  }
  content.append(list);
}

function render() {
  const { view, topic } = currentRoute();
  const allPosts = articles();
  let posts = allPosts;

  if (introCount && allPosts.length) {
    introCount.textContent = `${allPosts.length} 篇笔记`;
  }

  const isHomeArticles = view === 'articles';
  intro.hidden = !isHomeArticles;
  heading.textContent = topic || { articles: '文章', archive: '归档', topics: '专题' }[view];
  heading.classList.toggle('is-quiet', isHomeArticles);

  for (const link of navigation.querySelectorAll('a[href^="#"]')) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  if (isHomeArticles) {
    renderFilterBar(allPosts);
    if (activeCategory) {
      posts = posts.filter(post => post.category === activeCategory);
    }
  } else {
    filterBar.hidden = true;
    if (topic) {
      posts = posts.filter(post => post.topics.has(topic));
    }
  }

  const pending = sources.some(source => source.pending);
  const failures = sources.filter(source => source.failed).length;
  const messages = [];
  if (pending && !posts.length) messages.push('正在读取文章索引…');
  if (failures === sources.length && !posts.length) messages.push('文章索引暂时无法读取，可访问下方旧站归档。');
  else if (failures) messages.push('部分文章暂时无法读取。');
  if (!pending && !posts.length && failures !== sources.length) messages.push('暂无文章。');
  status.textContent = messages.join(' ');

  content.replaceChildren();
  if (topic) {
    const back = element('a', '← 全部专题', 'topic-back');
    back.href = '#topics';
    content.append(back);
  }

  if (isHomeArticles || topic) {
    renderFeed(posts);
  } else if (view === 'archive') {
    renderArchive(posts);
  } else if (posts.length) {
    renderTopics(posts);
  }

  if (searchOpen) {
    renderSearchResults();
  }
}

/* Search Command Palette */
function matchingPosts(terms) {
  const all = articles();
  if (!terms.length) return all.slice(0, 6);
  const needles = terms.map(t => t.toLowerCase());
  return all.filter(post => {
    const fields = [post.title, post.summary, post.category, ...post.topics].map(t => t.toLowerCase());
    return needles.every(term => fields.some(text => text.includes(term)));
  });
}

function setActiveResult(index) {
  const items = searchResults.querySelectorAll('.search-result-item');
  if (!items.length) {
    activeResultIndex = -1;
    return;
  }
  activeResultIndex = (index + items.length) % items.length;
  items.forEach((item, i) => {
    const active = i === activeResultIndex;
    item.classList.toggle('is-active', active);
    item.setAttribute('aria-selected', String(active));
    if (active) item.scrollIntoView({ block: 'nearest' });
  });
}

function renderSearchResults() {
  const terms = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  const results = matchingPosts(terms);
  searchResults.replaceChildren();

  if (!results.length) {
    searchResults.append(element('div', '没有找到匹配的文章', 'search-empty'));
    searchMeta.textContent = '0 篇匹配';
    activeResultIndex = -1;
    return;
  }

  if (!terms.length) {
    searchResults.append(element('div', '最近文章', 'search-group-label'));
  }

  results.forEach((post, i) => {
    const item = element('a', '', 'search-result-item');
    item.href = post.url;
    item.role = 'option';
    item.dataset.index = String(i);

    const head = element('div', '', 'search-result-head');
    const title = element('span', '', 'search-result-title');
    highlight(title, post.title, terms);
    head.append(title);

    const meta = element('span', '', 'search-result-meta');
    if (post.category) meta.append(element('span', post.category));
    if (post.date) {
      const t = element('time', post.date);
      t.dateTime = post.date;
      meta.append(t);
    }
    head.append(meta);
    item.append(head);

    if (post.summary) {
      const summary = element('div', '', 'search-result-summary');
      highlight(summary, post.summary, terms);
      item.append(summary);
    }

    searchResults.append(item);
  });

  searchMeta.textContent = terms.length
    ? `找到 ${results.length} 篇文章`
    : `共 ${articles().length} 篇文章`;
  setActiveResult(0);
}

function openSearch() {
  if (!searchOpen) {
    previousFocus = document.activeElement;
  }
  searchOpen = true;
  searchModal.hidden = false;
  document.body.classList.add('modal-open');
  searchToggle.setAttribute('aria-expanded', 'true');
  renderSearchResults();
  queryField.focus();
  queryField.select();
}

function closeSearch(restoreFocus = true) {
  if (!searchOpen) return;
  searchOpen = composing = false;
  query = '';
  queryField.value = '';
  searchModal.hidden = true;
  document.body.classList.remove('modal-open');
  searchToggle.setAttribute('aria-expanded', 'false');
  if (restoreFocus) {
    const target = previousFocus && previousFocus.isConnected && previousFocus !== document.body
      ? previousFocus
      : searchToggle;
    target.focus();
  }
}

filterBar.addEventListener('click', event => {
  const btn = event.target.closest('.filter-tab');
  if (!btn || !filterBar.contains(btn)) return;
  const next = btn.dataset.category || '';
  activeCategory = next === activeCategory ? '' : next;
  render();
});

window.addEventListener('resize', () => {
  if (!filterBar.hidden) syncFilterIndicator();
}, { passive: true });

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    if (!filterBar.hidden) syncFilterIndicator();
  });
}

/* Header scroll glass transition */
function syncHeaderScroll() {
  if (!siteHeader) return;
  siteHeader.dataset.scrolled = window.scrollY > 12 ? 'true' : 'false';
}
window.addEventListener('scroll', syncHeaderScroll, { passive: true });
syncHeaderScroll();

if (backToTop) {
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

searchToggle.addEventListener('click', () => (searchOpen ? closeSearch() : openSearch()));
closeSearchBtn.addEventListener('click', () => closeSearch());
searchBackdrop.addEventListener('click', () => closeSearch());

searchResults.addEventListener('mousemove', event => {
  const item = event.target.closest('.search-result-item');
  if (!item) return;
  const idx = Number(item.dataset.index);
  if (Number.isFinite(idx) && idx !== activeResultIndex) {
    setActiveResult(idx);
  }
});

queryField.addEventListener('compositionstart', () => { composing = true; });
queryField.addEventListener('compositionend', () => {
  composing = false;
  query = queryField.value;
  renderSearchResults();
});
queryField.addEventListener('input', event => {
  if (composing || event.isComposing) return;
  query = queryField.value;
  renderSearchResults();
});

queryField.addEventListener('keydown', event => {
  if (composing || event.isComposing || event.keyCode === 229) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    setActiveResult(activeResultIndex + 1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    setActiveResult(activeResultIndex - 1);
  } else if (event.key === 'Enter') {
    const active = searchResults.querySelector('.search-result-item.is-active');
    if (active) {
      event.preventDefault();
      location.href = active.href;
    }
  }
});

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || composing || event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape' && searchOpen) {
    event.preventDefault();
    closeSearch();
    return;
  }
  const controlK = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
  if (controlK) {
    event.preventDefault();
    if (searchOpen) closeSearch();
    else openSearch();
    return;
  }
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    openSearch();
  }
});

function changeView() {
  if (searchOpen) closeSearch(false);
  render();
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

/* Theme toggle synchronized across homepage, Hexo pages, and Yejian notes */
let sessionTheme;
function updateThemeButton() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const label = isDark ? '切换到浅色模式' : '切换到深色模式';
  themeToggle.setAttribute('aria-label', label);
  themeToggle.setAttribute('aria-pressed', String(isDark));
  themeToggle.title = label;
}

themeToggle.addEventListener('click', () => {
  sessionTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = sessionTheme;
  document.documentElement.setAttribute('data-user-color-scheme', sessionTheme);
  try {
    localStorage.setItem(themeKey, sessionTheme);
    localStorage.setItem(legacyThemeKey, sessionTheme);
  } catch {}
  updateThemeButton();
});

systemTheme.addEventListener('change', () => {
  if (!sessionTheme) applyTheme();
  updateThemeButton();
});

window.addEventListener('storage', event => {
  if (event.key !== themeKey && event.key !== legacyThemeKey && event.key !== null) return;
  sessionTheme = undefined;
  applyTheme();
  updateThemeButton();
});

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

updateThemeButton();
render();
Promise.all(sources.map(loadSource)).then(async () => {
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
    if (original) {
      original.summary = /[。！？.!?]$/u.test(summary) ? summary : summary + '。';
      render();
    }
  } catch {}
});
