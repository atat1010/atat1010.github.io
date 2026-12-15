(function () {
  'use strict';

  var THEME_KEY = 'yejian-public-theme';
  var LEGACY_KEY = 'Fluid_Color_Scheme';

  function getResolvedTheme() {
    var root = document.documentElement;
    var attr = root.getAttribute('data-theme') || root.getAttribute('data-user-color-scheme');
    if (attr === 'dark' || attr === 'light') return attr;
    try {
      var stored = localStorage.getItem(THEME_KEY) || localStorage.getItem(LEGACY_KEY);
      if (stored === 'dark' || stored === 'light') return stored;
    } catch (e) {}
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function setResolvedTheme(next) {
    var root = document.documentElement;
    root.setAttribute('data-user-color-scheme', next);
    root.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
      localStorage.setItem(LEGACY_KEY, next);
    } catch (e) {}
    var lightCss = document.getElementById('highlight-css');
    var darkCss = document.getElementById('highlight-css-dark');
    if (next === 'dark') {
      if (darkCss) darkCss.removeAttribute('disabled');
      if (lightCss) lightCss.setAttribute('disabled', '');
    } else {
      if (lightCss) lightCss.removeAttribute('disabled');
      if (darkCss) darkCss.setAttribute('disabled', '');
    }
  }

  function openHexoSearch() {
    var modal = document.getElementById('modalSearch');
    if (modal && window.jQuery) {
      window.jQuery(modal).modal('show');
      setTimeout(function () {
        var input = document.getElementById('local-search-input');
        if (input) input.focus();
      }, 160);
    } else {
      location.href = '/#articles';
    }
  }

  /* 1. 100% Unified V3.5 Header */
  function initUnifiedHeader() {
    if (document.querySelector('.v3-site-header')) return;
    var legacyNav = document.getElementById('navbar');
    var headerHost = legacyNav ? legacyNav.parentElement : document.querySelector('header');
    if (!headerHost) return;

    var pathname = location.pathname || '/';
    var isAbout = pathname.indexOf('/about') === 0;
    var isArchive = pathname.indexOf('/archives') === 0;
    var isTopics = pathname.indexOf('/categories') === 0 || pathname.indexOf('/tags') === 0;
    var isArticles = !isAbout && !isArchive && !isTopics;

    var header = document.createElement('header');
    header.className = 'v3-site-header';
    header.id = 'v3-site-header';
    header.innerHTML =
      '<div class="v3-wrap v3-header-inner">' +
        '<a class="v3-brand" href="/#articles" aria-label="啦啦啦，首页">' +
          '<span class="v3-brand-dot" aria-hidden="true"></span>' +
          '<span>啦啦啦</span>' +
        '</a>' +
        '<div class="v3-header-right">' +
          '<nav class="v3-nav" aria-label="主导航">' +
            '<a href="/#articles"' + (isArticles ? ' aria-current="page"' : '') + '>文章</a>' +
            '<a href="/#archive"' + (isArchive ? ' aria-current="page"' : '') + '>归档</a>' +
            '<a href="/#topics"' + (isTopics ? ' aria-current="page"' : '') + '>专题</a>' +
            '<a href="/about/"' + (isAbout ? ' aria-current="page"' : '') + '>关于</a>' +
          '</nav>' +
          '<div class="v3-header-tools">' +
            '<button type="button" class="v3-search-trigger" id="v3-search-btn" aria-label="搜索文章（快捷键 Ctrl+K 或 /）" title="搜索文章（Ctrl+K 或 /）">' +
              '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"></circle><path d="M20 20l-3.6-3.6"></path></svg>' +
              '<span class="v3-search-label">搜索</span>' +
              '<kbd aria-hidden="true">⌘K</kbd>' +
            '</button>' +
            '<button type="button" class="v3-icon-btn" id="v3-theme-btn" aria-label="切换明暗主题" title="切换明暗主题">' +
              '<svg class="icon-moon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"></path></svg>' +
              '<svg class="icon-sun" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2.5v2M12 19.5v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2.5 12h2M19.5 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    if (legacyNav) {
      legacyNav.classList.add('v3-replaced');
      legacyNav.insertAdjacentElement('beforebegin', header);
    } else {
      headerHost.prepend(header);
    }

    var searchBtn = document.getElementById('v3-search-btn');
    var themeBtn = document.getElementById('v3-theme-btn');

    function syncThemeBtn() {
      var dark = getResolvedTheme() === 'dark';
      setResolvedTheme(dark ? 'dark' : 'light');
      if (themeBtn) {
        var label = dark ? '切换到浅色模式' : '切换到深色模式';
        themeBtn.setAttribute('aria-label', label);
        themeBtn.setAttribute('aria-pressed', String(dark));
        themeBtn.title = label;
      }
    }

    syncThemeBtn();

    if (searchBtn) {
      searchBtn.addEventListener('click', openHexoSearch);
    }
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var next = getResolvedTheme() === 'dark' ? 'light' : 'dark';
        setResolvedTheme(next);
        syncThemeBtn();
      });
    }

    function syncScroll() {
      header.dataset.scrolled = window.scrollY > 12 ? 'true' : 'false';
    }
    window.addEventListener('scroll', syncScroll, { passive: true });
    syncScroll();
  }

  /* 2. Back Link on Article Pages */
  function initBackLink() {
    if (!document.body || !document.body.classList.contains('post-page')) return;
    var heroContent = document.querySelector('.page-hero-content');
    if (!heroContent || heroContent.querySelector('.v3-back-link')) return;
    var back = document.createElement('a');
    back.className = 'v3-back-link';
    back.href = '/#articles';
    back.innerHTML = '<span class="v3-back-arrow" aria-hidden="true">←</span><span>返回文章</span>';
    heroContent.prepend(back);
  }

  /* 3. Top 1.5px Monochrome Reading Progress Bar */
  function initReadingProgress() {
    if (!document.body || !document.body.classList.contains('post-page')) return;
    if (document.querySelector('.v3-reading-progress')) return;

    var track = document.createElement('div');
    track.className = 'v3-reading-progress';
    track.setAttribute('aria-hidden', 'true');
    var bar = document.createElement('div');
    bar.className = 'v3-reading-progress-bar';
    track.appendChild(bar);
    document.body.appendChild(track);

    var rafId = 0;
    function update() {
      rafId = 0;
      var scrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      var ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }

    function schedule() {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    update();
  }

  /* 4. Crafted Code Blocks (language header + copy button with feedback) */
  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        var ok = document.execCommand('copy');
        document.body.removeChild(area);
        if (ok) resolve();
        else reject(new Error('copy failed'));
      } catch (err) {
        document.body.removeChild(area);
        reject(err);
      }
    });
  }

  function detectLanguage(container) {
    var fig = container.tagName === 'FIGURE' ? container : container.querySelector('figure.highlight');
    if (fig) {
      var cls = (fig.className || '').split(/\s+/);
      for (var i = 0; i < cls.length; i++) {
        if (cls[i] && cls[i] !== 'highlight') return cls[i];
      }
    }
    var code = container.querySelector('code');
    if (code) {
      var match = (code.className || '').match(/\blanguage-([a-z0-9_+-]+)\b/i);
      if (match) return match[1];
    }
    var widget = container.querySelector('.code-widget .code-lang, .code-widget span');
    if (widget && widget.textContent.trim()) return widget.textContent.trim();
    return 'TEXT';
  }

  function extractCode(container) {
    var codeCell = container.querySelector('td.code pre');
    if (codeCell) return codeCell.innerText || codeCell.textContent || '';
    var codeEl = container.querySelector('pre > code') || container.querySelector('pre');
    if (!codeEl) return '';
    return codeEl.innerText || codeEl.textContent || '';
  }

  function initCodeBlocks() {
    var body = document.querySelector('.markdown-body');
    if (!body) return;
    var candidates = body.querySelectorAll('.code-wrapper, figure.highlight');
    candidates.forEach(function (box) {
      if (box.closest('.v3-code-enhanced')) return;
      if (box.tagName === 'FIGURE' && box.parentElement && box.parentElement.classList.contains('code-wrapper')) return;
      if (box.querySelector('.v3-code-bar')) return;

      box.classList.add('v3-code-enhanced');
      var lang = detectLanguage(box);
      var bar = document.createElement('div');
      bar.className = 'v3-code-bar';

      var langEl = document.createElement('span');
      langEl.className = 'v3-code-lang';
      langEl.textContent = lang;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v3-code-copy';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制代码');

      btn.addEventListener('click', function () {
        var text = extractCode(box);
        copyText(text).then(function () {
          btn.dataset.copied = 'true';
          btn.textContent = '已复制 ✓';
          clearTimeout(btn._t);
          btn._t = setTimeout(function () {
            delete btn.dataset.copied;
            btn.textContent = '复制';
          }, 1800);
        });
      });

      bar.append(langEl, btn);
      box.prepend(bar);
    });
  }

  /* 5. Minimalist Wide-Screen Sticky TOC (>= 1280px, non-intrusive right margin) */
  function initStickyToc() {
    if (!document.body || !document.body.classList.contains('post-page')) return;
    if (document.querySelector('.v3-sticky-toc')) return;
    var md = document.querySelector('.markdown-body');
    if (!md) return;

    var headings = Array.from(md.querySelectorAll('h2, h3')).filter(function (h) {
      return h.textContent && h.textContent.trim().length > 0;
    });
    if (headings.length < 2) return;

    headings.forEach(function (h, idx) {
      if (!h.id) h.id = 'v3-sec-' + (idx + 1);
    });

    var aside = document.createElement('aside');
    aside.className = 'v3-sticky-toc';
    aside.setAttribute('aria-label', '本页目录');

    var title = document.createElement('p');
    title.className = 'v3-toc-title';
    title.textContent = '目录';

    var list = document.createElement('ul');
    list.className = 'v3-toc-list';

    var links = headings.map(function (h) {
      var li = document.createElement('li');
      li.className = h.tagName === 'H3' ? 'v3-toc-item is-sub' : 'v3-toc-item';
      var a = document.createElement('a');
      a.className = 'v3-toc-link';
      a.href = '#' + h.id;
      var label = h.textContent.replace(/^§\s*/, '').trim();
      a.textContent = label;
      a.title = label;
      li.appendChild(a);
      list.appendChild(li);
      return { heading: h, link: a };
    });

    aside.append(title, list);
    document.body.appendChild(aside);

    var rafId = 0;
    function syncActive() {
      rafId = 0;
      var active = links[0];
      for (var i = 0; i < links.length; i++) {
        if (links[i].heading.getBoundingClientRect().top <= 120) {
          active = links[i];
        } else {
          break;
        }
      }
      for (var j = 0; j < links.length; j++) {
        var isCurrent = links[j] === active;
        links[j].link.classList.toggle('is-active', isCurrent);
        if (isCurrent) links[j].link.setAttribute('aria-current', 'location');
        else links[j].link.removeAttribute('aria-current');
      }
    }

    function schedule() {
      if (!rafId) rafId = window.requestAnimationFrame(syncActive);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    syncActive();
  }

  /* 6. 100% Unified V3.5 Precision Footer */
  function initUnifiedFooter() {
    var footerInner = document.querySelector('footer .footer-inner');
    if (!footerInner || footerInner.dataset.v3Footer === 'true') return;
    footerInner.dataset.v3Footer = 'true';
    footerInner.innerHTML =
      '<span class="v3-footer-brand">啦啦啦 <span aria-hidden="true">·</span> <span class="v3-footer-year">© 2026</span></span>' +
      '<div class="v3-footer-links">' +
        '<a href="https://github.com/atat1010" target="_blank" rel="noopener">GitHub <span aria-hidden="true">↗</span></a>' +
        '<a href="/notes/">页间笔记</a>' +
        '<a href="/archives/">旧站归档</a>' +
        '<a href="/links/">友链</a>' +
        '<button type="button" class="v3-footer-top" id="v3-back-to-top" aria-label="回到顶部">回到顶部 <span aria-hidden="true">↑</span></button>' +
      '</div>';

    var topBtn = document.getElementById('v3-back-to-top');
    if (topBtn) {
      topBtn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  /* 7. Search Shortcut (Ctrl+K / Cmd+K / /) */
  function initSearchShortcut() {
    document.addEventListener('keydown', function (event) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      var controlK = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
      var target = event.target;
      var inField = target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
      var slash = !inField && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (controlK || slash) {
        event.preventDefault();
        openHexoSearch();
      }
    });
  }

  function init() {
    initUnifiedHeader();
    initBackLink();
    initReadingProgress();
    initCodeBlocks();
    initStickyToc();
    initUnifiedFooter();
    initSearchShortcut();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
