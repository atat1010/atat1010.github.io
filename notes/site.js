(() => {
  "use strict";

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
  const wideIndex = matchMedia("(min-width: 60rem)");
  let notes = [];
  let activeTag = "";

  function dateOf(value) {
    const date = String(value ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    return date && !Number.isNaN(new Date(date + "T00:00:00Z").getTime()) ? date : "";
  }

  function normalize(data) {
    if (!Array.isArray(data)) throw new Error("invalid catalog");
    return data.filter((entry) => entry && typeof entry === "object").map((entry) => {
      const id = String(entry.Id ?? entry.id ?? "");
      const tags = entry.Tags ?? entry.tags;
      return {
        id,
        title: String(entry.Title ?? entry.title ?? "").trim() || "无标题",
        summary: String(entry.Summary ?? entry.summary ?? "").trim(),
        tags: Array.isArray(tags) ? [...new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 24) : [],
        date: dateOf(entry.Date ?? entry.date ?? entry.Created ?? entry.created),
      };
    }).filter((entry) => /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(entry.id))
      .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "zh-CN"));
  }

  function node(type, className, content) {
    const el = document.createElement(type);
    if (className) el.className = className;
    if (content) el.textContent = content;
    return el;
  }

  function row(note) {
    const result = node("li", "entry");
    const date = node("div", "entry-date");
    if (note.date) {
      const time = node("time", "", note.date.replace(/-/g, "."));
      time.dateTime = note.date;
      date.append(time);
    }
    const body = node("div", "entry-info");
    const heading = node("h3");
    const link = node("a", "", note.title);
    link.href = safeBase + encodeURIComponent(note.id) + "/";
    heading.append(link);
    body.append(heading);
    if (note.summary) body.append(node("p", "", note.summary));
    if (note.tags.length) {
      const tags = node("ul", "note-tags");
      for (const tag of note.tags) tags.append(node("li", "", tag));
      body.append(tags);
    }
    result.append(date, body);
    return result;
  }

  function render() {
    const query = search.value.trim().normalize("NFKC").toLocaleLowerCase();
    const words = query.split(/\s+/).filter(Boolean);
    const visible = notes.filter((note) => {
      if (activeTag && !note.tags.includes(activeTag)) return false;
      const index = [note.title, note.summary, ...note.tags].join(" ").normalize("NFKC").toLocaleLowerCase();
      return words.every((word) => index.includes(word));
    });
    const isFiltered = Boolean(query || activeTag);
    caption.textContent = isFiltered ? `${visible.length} 篇匹配` : `${visible.length} 篇笔记`;
    list.replaceChildren(...visible.map(row));
    emptyState.hidden = visible.length > 0;
    emptyState.textContent = notes.length ? "没有符合条件的笔记。" : "这里还没有公开笔记。";
    if (reset) reset.hidden = !isFiltered || visible.length > 0;
  }

  function chooseTopic(tag) {
    activeTag = tag;
    for (const button of filterBar.children) button.setAttribute("aria-pressed", String(button.dataset.tag === tag));
    if (activeTopic) activeTopic.textContent = tag || "全部";
    render();
  }

  function tagButtons() {
    const counts = new Map();
    for (const { tags } of notes) {
      for (const tag of tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    if (!counts.size) return;
    const tags = [...counts.keys()].sort((a, b) => a.localeCompare(b, "zh-CN"));
    const buttons = ["", ...tags].map(tag => {
      const button = node("button", "filter-button");
      button.type = "button";
      button.dataset.tag = tag;
      button.setAttribute("aria-pressed", String(tag === activeTag));
      const name = node("span", "topic-name", tag || "全部");
      if (tag) name.title = tag;
      button.append(name, node("span", "topic-count", String(tag ? counts.get(tag) : notes.length)));
      button.addEventListener("click", () => {
        chooseTopic(tag);
        if (topicPicker && !wideIndex.matches) {
          topicPicker.open = false;
          topicPicker.querySelector("summary").focus();
        }
      });
      return button;
    });
    filterBar.replaceChildren(...buttons);
    filterBar.hidden = false;
    if (topicPicker) topicPicker.hidden = false;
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
      search.closest("label").hidden = notes.length === 0;
      tagButtons();
      render();
    } catch {
      if (list.children.length) return;
      emptyState.hidden = false;
      emptyState.textContent = "笔记索引暂时无法加载。";
    }
  }

  if (topicPicker) {
    const matchLayout = () => {
      const restoreFocus = !wideIndex.matches && topicPicker.contains(document.activeElement);
      topicPicker.open = wideIndex.matches;
      if (restoreFocus) topicPicker.querySelector("summary").focus();
    };
    matchLayout();
    wideIndex.addEventListener("change", matchLayout);
  }
  if (reset) reset.addEventListener("click", () => {
    search.value = "";
    chooseTopic("");
    search.focus();
  });
  search.addEventListener("input", render);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || search.closest("label").hidden) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    event.preventDefault();
    search.focus();
  });

  start();
})();
