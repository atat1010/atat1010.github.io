(() => {
  "use strict";

  const THEME_STORAGE_KEY = "yejian-public-theme";
  const isEmbedded = document.body && document.body.classList.contains("preview-embedded");

  // 离线摘要短码兜底表（与 site.js 保持一致，零外网请求）
  const FALLBACK_EMOJI = Object.freeze(Object.assign(Object.create(null), {
    grinning: "😀", smiley: "😃", smile: "😄", grin: "😁", laughing: "😆", joy: "😂",
    rofl: "🤣", slightly_smiling_face: "🙂", wink: "😉", blush: "😊", thinking: "🤔",
    sunglasses: "😎", wave: "👋", ok_hand: "👌", clap: "👏", pray: "🙏", muscle: "💪",
    "+1": "👍", thumbsup: "👍", "-1": "👎", thumbsdown: "👎", brain: "🧠", eyes: "👀",
    heart: "❤️", red_heart: "❤️", 100: "💯", sparkles: "✨", zap: "⚡", fire: "🔥",
    flame: "🔥", star: "⭐", star2: "🌟", sun: "☀️", moon: "🌔", rocket: "🚀",
    tada: "🎉", trophy: "🏆", dart: "🎯", bulb: "💡", memo: "📝", pencil: "📝",
    pencil2: "✏️", book: "📖", open_book: "📖", books: "📚", notebook: "📓",
    bookmark: "🔖", label: "🏷️", pushpin: "📌", pin: "📌", paperclip: "📎",
    bar_chart: "📊", chart_with_upwards_trend: "📈", microscope: "🔬", telescope: "🔭",
    test_tube: "🧪", dna: "🧬", computer: "💻", laptop: "💻", keyboard: "⌨️",
    mag: "🔍", link: "🔗", lock: "🔒", key: "🔑", wrench: "🔧", gear: "⚙️",
    package: "📦", bell: "🔔", clock: "🕒", shield: "🛡️", check: "✅",
    white_check_mark: "✅", heavy_check_mark: "✔️", x: "❌", warning: "⚠️",
    question: "❓", exclamation: "❗", info: "ℹ️", information_source: "ℹ️",
    recycle: "♻️", infinity: "♾️", arrow_right: "➡️", arrow_left: "⬅️",
    coffee: "☕", tea: "🍵", robot: "🤖", bug: "🐛", seedling: "🌱"
  }));
  const EMOJI_OR_URI_RE = /(?<![A-Za-z0-9_+-])(?:https?|ftp|ftps|file|mailto|data|blob|asset|urn|tel|ssh|git|ws|wss):[^\s<>()[\]{}"'`]+|:([a-z0-9_+-]+):/gi;
  const CJK_CHAR_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
  const LATIN_WORD_RE = /[A-Za-z0-9]+/g;

  function cleanSummary(raw, maxLen = 180) {
    let s = String(raw ?? "");
    if (!s.trim()) return "";
    s = s.replace(/<!--[\s\S]*?-->/g, " ");
    s = s.replace(/\{%[\s\S]*?%\}/g, " ");
    s = s.replace(/\{\{[\s\S]*?\}\}/g, " ");
    s = s.replace(/^[ \t]*(?:`{3,}|~{3,})[^\n]*$/gm, " ");
    s = s.replace(/!\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, (_, alt) => {
      const cleanedAlt = String(alt || "").replace(/\\([\\[\]])/g, "$1").trim();
      if (!cleanedAlt || /^asset:|^[a-f0-9]{16,}\./i.test(cleanedAlt)) return " ";
      return " " + cleanedAlt + " ";
    });
    s = s.replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, (_, label) =>
      String(label || "").replace(/\\([\\[\]])/g, "$1")
    );
    s = s.replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+\[[ xX]\][ \t]+|[-*+][ \t]+|\d{1,9}[.)][ \t]+)/gm, "");
    s = s.replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*?)?>/g, " ");
    s = s.replace(/(`+)([^`]+?)\1/g, "$2");
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, " $1 ");
    s = s.replace(/(^|[^\\])\$([^$\n]+?)\$/g, "$1$2");
    s = s.replace(/(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/g, "$2");
    s = s.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2");
    s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "$1");
    s = s.replace(/(^|[^\w*])\*(?=\S)([^*\n]+?\S)\*(?=[^\w*]|$)/g, "$1$2");
    s = s.replace(/(^|[^\w_])_(?=\S)([^_\n]+?\S)_(?=[^\w_]|$)/g, "$1$2");
    s = s.replace(/\\([\\`*_{}[\]()#+\-.!~|$])/g, "$1");
    s = s.replace(EMOJI_OR_URI_RE, (match, code) => {
      if (!code) return match;
      const key = code.toLowerCase();
      if (typeof FALLBACK_EMOJI[key] === "string") return FALLBACK_EMOJI[key];
      return /^[a-z][a-z0-9_+-]{1,31}$/i.test(code) ? "" : match;
    });
    s = s.replace(/\s+/g, " ").trim();
    if (maxLen > 0 && s.length > maxLen) {
      let cut = maxLen - 1;
      const code = s.charCodeAt(cut - 1);
      if (code >= 0xD800 && code <= 0xDBFF) cut--;
      s = s.slice(0, cut).trimEnd() + "…";
    }
    return s;
  }

  function estimateReadingMinutes(source) {
    const plain = cleanSummary(source, 0);
    if (!plain) return 0;
    const cjk = (plain.match(CJK_CHAR_RE) || []).length;
    const latin = (plain.match(LATIN_WORD_RE) || []).length;
    if (cjk === 0 && latin === 0) return 0;
    return Math.max(1, Math.ceil(cjk / 350 + latin / 220));
  }

  function node(type, className, content) {
    const el = document.createElement(type);
    if (className) el.className = className;
    if (content) el.textContent = content;
    return el;
  }

  // =========================================================================
  // 1. 深浅色主题切换（零闪烁 + 持久化，内嵌预览态禁用）
  // =========================================================================

  function initThemeToggle() {
    if (isEmbedded) return;
    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    const prefersDark = () => Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const currentTheme = () => {
      const attr = document.documentElement.getAttribute("data-theme");
      if (attr === "dark" || attr === "light") return attr;
      return prefersDark() ? "dark" : "light";
    };

    function syncButton(theme) {
      const dark = theme === "dark";
      toggle.setAttribute("aria-pressed", String(dark));
      toggle.setAttribute("aria-label", dark ? "切换到浅色主题" : "切换到深色主题");
      toggle.title = dark ? "切换到浅色主题" : "切换到深色主题";
    }

    syncButton(currentTheme());

    toggle.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      document.documentElement.setAttribute("data-user-color-scheme", next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
        localStorage.setItem("Fluid_Color_Scheme", next);
      } catch {
        // 隐私模式或受限 iframe 下静默忽略存储异常
      }
      syncButton(next);
    });
  }

  // =========================================================================
  // 2. 首页索引、主题筛选与即时搜索
  // =========================================================================

  function initHomeCatalog() {
    const collection = document.querySelector("[data-catalog]");
    if (!collection) return;

    const baseline = collection.dataset.entryBase || "./";
    const safeBase = /^[\w+.-]+:/.test(baseline) && !/^https?:\/\//i.test(baseline) ? "./" : baseline;
    const list = document.getElementById("index-notes");
    const search = document.getElementById("notes-query");
    const filterBar = document.getElementById("notes-tags");
    const emptyState = document.getElementById("empty-state");
    const caption = document.getElementById("result-caption");
    const embedded = document.getElementById("initial-notes");
    const topicPicker = document.getElementById("topic-picker");
    const activeTopic = document.getElementById("mobile-active-topic");
    const reset = document.getElementById("reset-filters");
    const frontStats = document.getElementById("front-stats");
    const wideIndex = window.matchMedia ? window.matchMedia("(min-width: 60rem)") : { matches: true, addEventListener() {} };
    let notes = [];
    let activeTag = "";

    function dateOf(value) {
      const date = String(value ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      return date && !Number.isNaN(new Date(date + "T00:00:00Z").getTime()) ? date : "";
    }

    function normalize(data) {
      if (!Array.isArray(data)) throw new Error("invalid catalog");
      return data
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => {
          const id = String(entry.Id ?? entry.id ?? "");
          const tags = entry.Tags ?? entry.tags;
          const summary = cleanSummary(entry.Summary ?? entry.summary ?? "", 180);
          const explicitMin = Number(entry.ReadingMinutes ?? entry.readingMinutes);
          const rawBody = String(entry.Body ?? entry.body ?? "");
          const readingMinutes = Number.isFinite(explicitMin) && explicitMin > 0
            ? Math.round(explicitMin)
            : (rawBody ? estimateReadingMinutes(rawBody) : (summary ? estimateReadingMinutes(summary) : 0));
          return {
            id,
            title: String(entry.Title ?? entry.title ?? "").trim() || "无标题",
            summary,
            tags: Array.isArray(tags) ? [...new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 24) : [],
            date: dateOf(entry.Date ?? entry.date ?? entry.Created ?? entry.created),
            readingMinutes
          };
        })
        .filter((entry) => /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(entry.id))
        .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "zh-CN"));
    }

    function row(note, isLatest) {
      const result = node("li", isLatest ? "entry is-latest" : "entry");
      const date = node("div", "entry-date");
      if (note.date) {
        const time = node("time", "", note.date.replace(/-/g, "."));
        time.dateTime = note.date;
        date.append(time);
      }
      if (note.readingMinutes > 0) {
        date.append(node("span", "entry-reading", `约 ${note.readingMinutes} 分钟`));
      }
      const body = node("div", "entry-info");
      const titleRow = node("div", "entry-title-row");
      const heading = node("h3");
      const link = node("a", "", note.title);
      link.href = safeBase + encodeURIComponent(note.id) + "/";
      heading.append(link);
      titleRow.append(heading);
      if (isLatest) titleRow.append(node("span", "entry-badge", "最新"));
      body.append(titleRow);
      if (note.summary) body.append(node("p", "entry-summary", note.summary));
      if (note.tags.length) {
        const tags = node("ul", "note-tags");
        for (const tag of note.tags) {
          const item = node("li", "", tag);
          item.dataset.filterTag = tag;
          item.title = `筛选主题：${tag}`;
          tags.append(item);
        }
        body.append(tags);
      }
      result.append(date, body);
      return result;
    }

    function updateStats(topicCount) {
      if (!frontStats) return;
      if (!notes.length) {
        frontStats.hidden = true;
        return;
      }
      const parts = [node("span", "", `${notes.length} 篇文章`)];
      if (topicCount > 0) {
        const dot = node("span", "meta-dot", "·");
        dot.setAttribute("aria-hidden", "true");
        parts.push(dot, node("span", "", `${topicCount} 个主题`));
      }
      frontStats.replaceChildren(...parts);
      frontStats.hidden = false;
    }

    function render() {
      const query = search ? search.value.trim().normalize("NFKC").toLocaleLowerCase() : "";
      const words = query.split(/\s+/).filter(Boolean);
      const visible = notes.filter((note) => {
        if (activeTag && !note.tags.includes(activeTag)) return false;
        const index = [note.title, note.summary, ...note.tags].join(" ").normalize("NFKC").toLocaleLowerCase();
        return words.every((word) => index.includes(word));
      });
      const isFiltered = Boolean(query || activeTag);
      if (caption) {
        caption.textContent = isFiltered ? `${visible.length} 篇匹配` : `${visible.length} 篇笔记`;
      }
      const frag = document.createDocumentFragment();
      const showYears = visible.length >= 2;
      let currentYear = "";
      for (let i = 0; i < visible.length; i++) {
        const item = visible[i];
        const year = item.date ? item.date.slice(0, 4) : "";
        if (showYears && year && year !== currentYear) {
          currentYear = year;
          const divider = node("li", "year-divider");
          divider.setAttribute("aria-hidden", "true");
          divider.append(node("span", "", year));
          frag.append(divider);
        }
        frag.append(row(item, !isFiltered && i === 0));
      }
      if (list) list.replaceChildren(frag);
      if (emptyState) {
        emptyState.hidden = visible.length > 0;
        emptyState.textContent = notes.length ? "没有符合条件的笔记。" : "这里还没有公开笔记。";
      }
      if (reset) reset.hidden = !isFiltered;
    }

    function chooseTopic(tag) {
      activeTag = tag;
      if (filterBar) {
        for (const button of filterBar.children) {
          button.setAttribute("aria-pressed", String(button.dataset.tag === tag));
        }
      }
      if (activeTopic) activeTopic.textContent = tag || "全部";
      render();
    }

    function tagButtons() {
      if (!filterBar) return 0;
      const counts = new Map();
      for (const { tags } of notes) {
        for (const tag of tags) counts.set(tag, (counts.get(tag) || 0) + 1);
      }
      if (!counts.size) {
        if (topicPicker) topicPicker.hidden = true;
        return 0;
      }
      const tags = [...counts.keys()].sort((a, b) => (counts.get(b) - counts.get(a)) || a.localeCompare(b, "zh-CN"));
      const buttons = ["", ...tags].map((tag) => {
        const button = node("button", "filter-button");
        button.type = "button";
        button.dataset.tag = tag;
        button.setAttribute("aria-pressed", String(tag === activeTag));
        const name = node("span", "topic-name", tag || "全部");
        if (tag) name.title = tag;
        button.append(name, node("span", "topic-count", String(tag ? counts.get(tag) : notes.length)));
        return button;
      });
      filterBar.replaceChildren(...buttons);
      filterBar.hidden = false;
      if (topicPicker) topicPicker.hidden = false;
      return tags.length;
    }

    // 事件委托：主题筛选栏与文章内标签胶囊点击联动
    if (filterBar) {
      filterBar.addEventListener("click", (event) => {
        const button = event.target.closest ? event.target.closest(".filter-button") : null;
        if (!button || !filterBar.contains(button)) return;
        const tag = button.dataset.tag || "";
        chooseTopic(tag && tag === activeTag ? "" : tag);
        if (topicPicker && !wideIndex.matches) {
          topicPicker.open = false;
          const summaryEl = topicPicker.querySelector("summary");
          if (summaryEl) summaryEl.focus();
        }
      });
    }

    if (list) {
      list.addEventListener("click", (event) => {
        const chip = event.target.closest ? event.target.closest("[data-filter-tag]") : null;
        if (!chip || !list.contains(chip)) return;
        const tag = chip.dataset.filterTag || "";
        if (!tag) return;
        chooseTopic(tag === activeTag ? "" : tag);
      });
    }

    async function start() {
      try {
        const payload = embedded
          ? JSON.parse(embedded.textContent)
          : await fetch(collection.dataset.catalog, { cache: "no-cache" }).then((response) => {
            if (!response.ok) throw new Error("catalog unavailable");
            return response.json();
          });
        notes = normalize(payload);
        if (search) {
          const label = search.closest("label");
          if (label) label.hidden = notes.length === 0;
        }
        const topicCount = tagButtons();
        updateStats(topicCount);
        render();
      } catch {
        if (list && list.children.length) return;
        if (emptyState) {
          emptyState.hidden = false;
          emptyState.textContent = "笔记索引暂时无法加载。";
        }
      }
    }

    if (topicPicker) {
      const matchLayout = () => {
        const restoreFocus = !wideIndex.matches && topicPicker.contains(document.activeElement);
        topicPicker.open = wideIndex.matches;
        if (restoreFocus) {
          const summaryEl = topicPicker.querySelector("summary");
          if (summaryEl) summaryEl.focus();
        }
      };
      matchLayout();
      wideIndex.addEventListener("change", matchLayout);
    }
    if (reset) {
      reset.addEventListener("click", () => {
        if (search) search.value = "";
        chooseTopic("");
        if (search) search.focus();
      });
    }
    if (search) {
      search.addEventListener("input", render);
      search.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          if (search.value) {
            search.value = "";
            render();
          } else {
            search.blur();
          }
        }
      });
    }
    document.addEventListener("keydown", (event) => {
      if (!search || event.key !== "/" || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      const label = search.closest("label");
      if (label && label.hidden) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      event.preventDefault();
      search.focus();
    });

    start();
  }

  // =========================================================================
  // 3. 文章阅读页增强（阅读进度条、章节目录高亮、代码一键复制、无转圈图片渐显）
  // =========================================================================

  function copyPlainText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (ok) resolve();
        else reject(new Error("copy failed"));
      } catch (err) {
        document.body.removeChild(area);
        reject(err);
      }
    });
  }

  function initArticleEnhancements() {
    const prose = document.querySelector(".prose");
    if (!prose) return;

    // 3.1 代码块一键复制（保留 pre > code 既有 DOM 层级）
    const blocks = prose.querySelectorAll("pre");
    for (let i = 0; i < blocks.length; i++) {
      const pre = blocks[i];
      if (pre.parentElement && pre.parentElement.classList.contains("code-block")) continue;
      const code = pre.querySelector(":scope > code") || pre.firstElementChild;
      if (!code || code.tagName !== "CODE") continue;

      const wrap = node("div", "code-block");
      const bar = node("div", "code-block-bar");
      const langMatch = (code.className || "").match(/\blanguage-([a-z0-9_+-]+)\b/i);
      if (langMatch) {
        bar.append(node("span", "code-lang", langMatch[1]));
      }
      const btn = node("button", "code-copy", "复制");
      btn.type = "button";
      btn.setAttribute("aria-label", "复制代码");
      bar.append(btn);

      pre.parentNode.insertBefore(wrap, pre);
      wrap.append(bar, pre);
    }

    prose.addEventListener("click", (event) => {
      const btn = event.target.closest ? event.target.closest(".code-copy") : null;
      if (!btn || !prose.contains(btn)) return;
      const wrap = btn.closest(".code-block");
      const code = wrap ? wrap.querySelector("pre > code") : null;
      if (!code) return;
      const raw = code.textContent || "";
      copyPlainText(raw).then(() => {
        btn.dataset.copied = "true";
        btn.textContent = "已复制";
        btn.setAttribute("aria-label", "代码已复制");
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(() => {
          delete btn.dataset.copied;
          btn.textContent = "复制";
          btn.setAttribute("aria-label", "复制代码");
        }, 1800);
      }, () => {
        btn.textContent = "复制失败";
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(() => { btn.textContent = "复制"; }, 1800);
      });
    });

    // 3.2 图片零转圈平滑渐显与失败降级
    const images = prose.querySelectorAll("img");
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      if (!img.getAttribute("decoding")) img.decoding = "async";

      const markBroken = () => {
        if (img.classList.contains("is-broken")) return;
        img.classList.remove("is-loading");
        img.classList.add("is-broken");
        const fallback = node("span", "prose-image-fallback", "图片暂不可用：" + (img.alt || "未命名图片"));
        fallback.setAttribute("role", "img");
        fallback.setAttribute("aria-label", img.alt || "图片暂不可用");
        img.insertAdjacentElement("afterend", fallback);
      };

      const markLoaded = () => {
        img.classList.remove("is-loading");
        img.classList.add("is-loaded");
      };

      if (img.complete) {
        if (img.naturalWidth > 0) markLoaded();
        else if (img.getAttribute("src")) markBroken();
      } else {
        if (!isEmbedded) img.classList.add("is-loading");
        img.addEventListener("load", markLoaded, { once: true });
        img.addEventListener("error", markBroken, { once: true });
      }
    }

    // 3.3 阅读进度条与公开站 TOC 滚动高亮（内嵌预览态由 preview-links.js 负责）
    if (isEmbedded) return;

    const progressBar = document.getElementById("reading-progress-bar");
    const tocLinks = Array.from(document.querySelectorAll('nav a[href^="#section-"]'));
    const headings = Array.from(new Set(tocLinks.map((link) => link.getAttribute("href"))))
      .map((hash) => document.getElementById(hash.slice(1)))
      .filter(Boolean);

    let rafId = 0;
    function updateOnScroll() {
      rafId = 0;
      if (progressBar) {
        const scrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
        progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      if (headings.length) {
        let current = null;
        for (let i = 0; i < headings.length; i++) {
          if (headings[i].getBoundingClientRect().top <= 96) current = headings[i];
          else break;
        }
        const activeHash = current ? "#" + current.id : "";
        for (let i = 0; i < tocLinks.length; i++) {
          const link = tocLinks[i];
          if (activeHash && link.getAttribute("href") === activeHash) {
            link.setAttribute("aria-current", "location");
          } else {
            link.removeAttribute("aria-current");
          }
        }
      }
    }

    function scheduleScrollUpdate() {
      if (!rafId) rafId = window.requestAnimationFrame(updateOnScroll);
    }

    if (progressBar || headings.length) {
      window.addEventListener("scroll", scheduleScrollUpdate, { passive: true });
      window.addEventListener("resize", scheduleScrollUpdate, { passive: true });
      updateOnScroll();
    }
  }

  function initUnifiedPublicChrome() {
    if (isEmbedded) return;
    const header = document.querySelector(".site-header");
    if (header && !header.dataset.v3Unified) {
      header.dataset.v3Unified = "true";
      header.innerHTML =
        '<div class="site-bound header-inner">' +
          '<a class="wordmark" href="/#articles" aria-label="啦啦啦，首页">' +
            '<span class="brand-mark-dot" aria-hidden="true"></span>' +
            '<span>啦啦啦</span>' +
          '</a>' +
          '<div class="header-right">' +
            '<nav class="unified-nav" aria-label="主导航">' +
              '<a href="/#articles" aria-current="page">文章</a>' +
              '<a href="/#archive">归档</a>' +
              '<a href="/#topics">专题</a>' +
              '<a href="/about/">关于</a>' +
            '</nav>' +
            '<div class="header-actions">' +
              '<a class="search-trigger" href="/#articles" aria-label="前往首页搜索">' +
                '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"></circle><path d="M20 20l-3.6-3.6"></path></svg>' +
                '<span class="search-trigger-label">搜索</span>' +
                '<kbd aria-hidden="true">⌘K</kbd>' +
              '</a>' +
              '<button class="theme-toggle" id="theme-toggle" type="button" aria-label="切换深浅色主题" title="切换深浅色主题">' +
                '<svg class="icon-moon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>' +
                '<svg class="icon-sun" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2.5 12h2M19.5 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      const syncScroll = () => {
        header.dataset.scrolled = window.scrollY > 12 ? "true" : "false";
      };
      window.addEventListener("scroll", syncScroll, { passive: true });
      syncScroll();
    }

    const back = document.querySelector(".back-link");
    if (back) {
      back.href = "/#articles";
      back.innerHTML = '<span class="back-arrow" aria-hidden="true">←</span>返回文章';
    }
  }

  initUnifiedPublicChrome();
  initThemeToggle();
  initHomeCatalog();
  initArticleEnhancements();
})();
