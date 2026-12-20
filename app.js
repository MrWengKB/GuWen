(() => {
  const state = {
    data: null,
    pinyin: {},
    essays: [],
    byId: new Map(),
    volumes: [], // [{ vol, dynasty, items: [...] }]
    currentId: null,
    showPinyin: true,
    fontScale: 1.18,
    expandedVols: new Set(["卷一"]),
  };

  const els = {
    sidebar: document.getElementById("sidebar"),
    backdrop: document.getElementById("backdrop"),
    menuBtn: document.getElementById("menuBtn"),
    brandHome: document.getElementById("brandHome"),
    searchInput: document.getElementById("searchInput"),
    searchClear: document.getElementById("searchClear"),
    expandAllBtn: document.getElementById("expandAllBtn"),
    collapseAllBtn: document.getElementById("collapseAllBtn"),
    tocContainer: document.getElementById("tocContainer"),
    breadcrumb: document.getElementById("breadcrumb"),
    mainContent: document.getElementById("mainContent"),
    togglePinyinBtn: document.getElementById("togglePinyinBtn"),
    fontDownBtn: document.getElementById("fontDownBtn"),
    fontUpBtn: document.getElementById("fontUpBtn"),
  };

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // 繁簡通檢與異體字展開（沿用 fold.js）
  function toRx(term) {
    const EXP = window.EXP || {};
    let src = "";
    for (const ch of term) {
      const alts = EXP[ch];
      src += alts
        ? "[" + alts.replace(/[\\\]^-]/g, "\\$&") + "]"
        : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
    return new RegExp(src, "giu");
  }

  function hasRx(re, s) {
    re.lastIndex = 0;
    return re.test(s);
  }

  function highlightRange(raw, rxList, start, end) {
    const marks = [];
    for (const t of rxList) {
      t.lastIndex = start;
      let m;
      while ((m = t.exec(raw)) && m.index < end) {
        marks.push([m.index, m.index + m[0].length]);
        if (!m[0].length) t.lastIndex++;
      }
    }
    marks.sort((x, y) => x[0] - y[0]);
    let html = "";
    let cur = start;
    for (const [a, b] of marks) {
      if (a < cur) {
        if (b > cur) {
          html += "<mark>" + esc(raw.slice(cur, b)) + "</mark>";
          cur = b;
        }
        continue;
      }
      html += esc(raw.slice(cur, a)) + "<mark>" + esc(raw.slice(a, b)) + "</mark>";
      cur = b;
    }
    html += esc(raw.slice(cur, end));
    return html;
  }

  function searchEssays(query) {
    const terms = query.trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return { terms: [], rxList: [], hits: [] };
    const rxList = terms.map(toRx);
    const hits = [];
    for (const e of state.essays) {
      const fullText = e.paragraphs.join(" ");
      const metaText = `${e.vol} ${e.dynasty} ${e.author} ${e.title}`;
      const combined = `${metaText} ${fullText}`;
      if (rxList.every((re) => hasRx(re, combined))) {
        let snippetHtml = "";
        let pos = -1;
        for (const re of rxList) {
          re.lastIndex = 0;
          const m = re.exec(fullText);
          if (m && (pos < 0 || m.index < pos)) pos = m.index;
        }
        if (pos >= 0) {
          const a = Math.max(0, pos - 12);
          const b = Math.min(fullText.length, pos + 46);
          snippetHtml =
            (a > 0 ? "…" : "") +
            highlightRange(fullText, rxList, a, b) +
            (b < fullText.length ? "…" : "");
        } else {
          snippetHtml = esc((e.paragraphs[0] || "").slice(0, 46));
        }
        const titleHtml = highlightRange(e.title, rxList, 0, e.title.length);
        hits.push({ essay: e, titleHtml, snippetHtml });
      }
    }
    return { terms, rxList, hits };
  }

  function buildVolumes(essays) {
    const map = new Map();
    const list = [];
    for (const e of essays) {
      if (!map.has(e.vol)) {
        const node = { vol: e.vol, dynasty: e.dynasty, items: [] };
        map.set(e.vol, node);
        list.push(node);
      }
      map.get(e.vol).items.push(e);
    }
    return list;
  }

  function closeSidebar() {
    els.sidebar.classList.remove("open");
    els.backdrop.classList.remove("visible");
  }

  function openSidebar() {
    els.sidebar.classList.add("open");
    els.backdrop.classList.add("visible");
  }

  function renderToc() {
    const q = els.searchInput.value.trim();
    els.searchClear.classList.toggle("visible", q.length > 0);
    if (q) {
      renderSearchResults(q);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const v of state.volumes) {
      const g = document.createElement("div");
      g.className = "lv1-group" + (state.expandedVols.has(v.vol) ? " expanded" : "");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lv1-btn";
      const label = v.vol === "序" ? "序・例言" : `${v.vol}　${v.dynasty}`;
      btn.innerHTML = `<span class="lv1-left"><span class="chevron">▸</span><span>${esc(label)}</span></span><span class="count-badge">${v.items.length}篇</span>`;
      btn.addEventListener("click", () => {
        if (state.expandedVols.has(v.vol)) {
          state.expandedVols.delete(v.vol);
          g.classList.remove("expanded");
        } else {
          state.expandedVols.add(v.vol);
          g.classList.add("expanded");
        }
      });

      const children = document.createElement("div");
      children.className = "lv1-children";

      for (const e of v.items) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "lv3-item" + (e.id === state.currentId ? " active" : "");
        item.dataset.id = e.id;
        item.innerHTML = `<span>${esc(e.title)}</span>${e.author ? `<span class="item-meta">${esc(e.author)}</span>` : ""}`;
        item.addEventListener("click", () => {
          selectEssay(e.id);
          closeSidebar();
        });
        children.appendChild(item);
      }

      g.appendChild(btn);
      g.appendChild(children);
      frag.appendChild(g);
    }

    els.tocContainer.innerHTML = "";
    els.tocContainer.appendChild(frag);
  }

  function renderSearchResults(q) {
    const { hits } = searchEssays(q);
    els.tocContainer.innerHTML = "";
    const info = document.createElement("div");
    info.className = "search-results-info";
    info.textContent = `找到 ${hits.length} 筆結果`;
    els.tocContainer.appendChild(info);

    const frag = document.createDocumentFragment();
    for (const h of hits.slice(0, 120)) {
      const e = h.essay;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "search-hit";
      const meta = e.author ? `${e.vol}・${e.author}` : e.vol;
      btn.innerHTML = `<div><span class="search-hit-title">${h.titleHtml}</span><span class="search-hit-path">${esc(meta)}</span></div><div class="search-hit-snippet">${h.snippetHtml}</div>`;
      btn.addEventListener("click", () => {
        selectEssay(e.id);
        closeSidebar();
      });
      frag.appendChild(btn);
    }
    els.tocContainer.appendChild(frag);
  }

  function renderHome() {
    state.currentId = null;
    els.breadcrumb.innerHTML = `古文觀止<span class="sep">›</span>總目`;

    let overviewHtml = `<section class="overview-section"><h2>全書目錄</h2><div class="vol-accordion">`;
    for (const v of state.volumes) {
      const title = v.vol === "序" ? "序・例言" : `${v.vol}　${v.dynasty}`;
      let essayBtns = "";
      for (const e of v.items) {
        const authorTag = e.author ? `<span class="vol-essay-author">${esc(e.author)}</span>` : "";
        essayBtns += `<button type="button" class="vol-essay-btn" data-id="${esc(e.id)}" data-vol="${esc(v.vol)}"><span class="vol-essay-title">${esc(e.title)}</span>${authorTag}</button>`;
      }
      overviewHtml += `
        <div class="vol-card">
          <button type="button" class="vol-toggle" aria-expanded="false">
            <span class="vol-toggle-left"><span class="vol-caret">▸</span><span class="vol-name">${esc(title)}</span></span>
            <span class="vol-count">${v.items.length} 篇</span>
          </button>
          <div class="vol-essay-grid">${essayBtns}</div>
        </div>
      `;
    }
    overviewHtml += `</div></section>`;

    els.mainContent.innerHTML = `
      <section class="hero">
        <h2 class="hero-title"><img src="img/title.png" alt="古文觀止" class="hero-title-img hero-title-wide"></h2>
        <div class="hero-search-wrap">
          <div class="hero-search-box">
            <input type="search" id="homeSearchInput" placeholder="檢索篇名、作者或內文（支援繁簡通檢，多詞以空格分隔）……" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="檢索古文觀止全文">
            <button type="button" class="search-clear" id="homeSearchClear" aria-label="清除搜尋">×</button>
          </div>
        </div>
      </section>
      <div id="homeSearchResults" class="home-search-results" hidden></div>
      <div id="homeOverview">${overviewHtml}</div>
    `;

    const homeInput = document.getElementById("homeSearchInput");
    const homeClear = document.getElementById("homeSearchClear");
    const homeResults = document.getElementById("homeSearchResults");
    const homeOverview = document.getElementById("homeOverview");

    const runHomeSearch = () => {
      const q = homeInput.value.trim();
      homeClear.classList.toggle("visible", q.length > 0);
      if (!q) {
        homeResults.hidden = true;
        homeResults.innerHTML = "";
        homeOverview.hidden = false;
        return;
      }
      const { hits } = searchEssays(q);
      homeOverview.hidden = true;
      homeResults.hidden = false;
      if (hits.length === 0) {
        homeResults.innerHTML = `<p class="home-search-stat">未找到符合「${esc(q)}」的篇目或內文。</p>`;
        return;
      }
      let rhtml = `<p class="home-search-stat">找到 ${hits.length} 篇相關篇目</p><div class="home-hit-list">`;
      for (const h of hits.slice(0, 120)) {
        const e = h.essay;
        const meta = [e.vol, e.dynasty, e.author].filter(Boolean).join("・");
        rhtml += `
          <button type="button" class="home-hit-card" data-id="${esc(e.id)}">
            <div class="home-hit-head">
              <span class="home-hit-title">${h.titleHtml}</span>
              <span class="home-hit-path">${esc(meta)}</span>
            </div>
            <div class="home-hit-snippet">${h.snippetHtml}</div>
          </button>
        `;
      }
      rhtml += `</div>`;
      homeResults.innerHTML = rhtml;
      homeResults.querySelectorAll(".home-hit-card").forEach((btn) => {
        btn.addEventListener("click", () => selectEssay(btn.dataset.id));
      });
    };

    homeInput.addEventListener("input", runHomeSearch);
    homeClear.addEventListener("click", () => {
      homeInput.value = "";
      runHomeSearch();
      homeInput.focus();
    });

    els.mainContent.querySelectorAll(".vol-card").forEach((card) => {
      const btn = card.querySelector(".vol-toggle");
      btn.addEventListener("click", () => {
        const isOpen = card.classList.toggle("open");
        btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    });

    els.mainContent.querySelectorAll(".vol-essay-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.expandedVols.add(btn.dataset.vol);
        selectEssay(btn.dataset.id);
      });
    });

    renderToc();
  }

  function renderAnnotatedText(text) {
    if (!state.showPinyin) return esc(text);
    let out = "";
    for (const ch of text) {
      const py = state.pinyin[ch];
      if (py) {
        out += `<ruby>${esc(ch)}<rp>(</rp><rt>${esc(py)}</rt><rp>)</rp></ruby>`;
      } else {
        out += esc(ch);
      }
    }
    return out;
  }

  function renderEssay(essay) {
    const idx = state.essays.indexOf(essay);
    const prev = idx > 0 ? state.essays[idx - 1] : null;
    const next = idx < state.essays.length - 1 ? state.essays[idx + 1] : null;

    const volLabel = essay.vol === "序" ? "序" : `${essay.vol}・${essay.dynasty}`;
    els.breadcrumb.innerHTML = `${esc(volLabel)}<span class="sep">›</span><strong>${esc(essay.title)}</strong>`;

    const kickerParts = [essay.vol];
    if (essay.dynasty) kickerParts.push(essay.dynasty);
    if (essay.author) kickerParts.push(essay.author);
    if (essay.essay_num) kickerParts.push(`第 ${essay.essay_num} 篇`);

    const aiList = Array.isArray(essay.ai_trans) ? essay.ai_trans : [];
    let bodyHtml = `<div class="poem-body essay-body${state.showPinyin ? " with-pinyin" : ""}" id="essayBody">`;
    for (let i = 0; i < essay.paragraphs.length; i++) {
      const para = essay.paragraphs[i];
      const transText = aiList[i] || "";
      let transHtml = "";
      if (transText) {
        const transParas = transText
          .split("\n")
          .filter(Boolean)
          .map((p) => `<p>${esc(p)}</p>`)
          .join("");
        transHtml = `
          <div class="stanza-ai">
            <button type="button" class="stanza-ai-btn" aria-expanded="false">AI譯文 <span class="stanza-ai-caret">▸</span></button>
            <div class="stanza-trans">${transParas}</div>
          </div>`;
      }
      bodyHtml += `<div class="essay-para-block"><p class="essay-para" data-idx="${i}">${renderAnnotatedText(para)}</p>${transHtml}</div>`;
    }
    bodyHtml += `</div>`;

    const [pagePath, anchor] = essay.ws_page.split("#");
    const wsUrl =
      "https://zh.wikisource.org/zh-hant/" +
      encodeURIComponent(pagePath) +
      (anchor ? "#" + encodeURIComponent(anchor) : "");

    els.mainContent.innerHTML = `
      <article>
        <header class="poem-header">
          <div class="poem-kicker">${esc(kickerParts.join(" · "))}</div>
          <h2 class="poem-title">${esc(essay.title)}</h2>
        </header>
        ${bodyHtml}
        <div style="text-align:center;font-size:0.8rem;font-family:var(--sans);color:var(--subtle);">
          <a href="${wsUrl}" target="_blank" rel="noopener">查看維基文庫原頁 ↗</a>
        </div>
        <nav class="poem-nav" aria-label="上下篇切換">
          <button type="button" class="nav-btn prev" id="prevBtn" ${prev ? "" : "disabled"}>
            <span class="nav-dir">← 上一篇</span>
            <span class="nav-name">${prev ? esc(prev.vol + " · " + prev.title) : "已至首篇"}</span>
          </button>
          <button type="button" class="nav-btn next" id="nextBtn" ${next ? "" : "disabled"}>
            <span class="nav-dir">下一篇 →</span>
            <span class="nav-name">${next ? esc(next.vol + " · " + next.title) : "已至末篇"}</span>
          </button>
        </nav>
      </article>
    `;

    els.mainContent.querySelectorAll(".stanza-ai").forEach((box) => {
      const btn = box.querySelector(".stanza-ai-btn");
      btn.addEventListener("click", () => {
        const isOpen = box.classList.toggle("open");
        btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    });

    if (prev) {
      document.getElementById("prevBtn").addEventListener("click", () => selectEssay(prev.id));
    }
    if (next) {
      document.getElementById("nextBtn").addEventListener("click", () => selectEssay(next.id));
    }

    document.title = `${essay.title}（${essay.vol}）— 古文觀止`;
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function selectEssay(id, updateHash = true) {
    const essay = state.byId.get(id);
    if (!essay) {
      renderHome();
      return;
    }
    state.currentId = id;
    state.expandedVols.add(essay.vol);
    if (updateHash && location.hash !== "#" + id) {
      history.pushState(null, "", "#" + id);
    }
    renderEssay(essay);
    if (!els.searchInput.value.trim()) {
      renderToc();
      const activeEl = els.tocContainer.querySelector(`.lv3-item[data-id="${id}"]`);
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  }

  function applyFontScale() {
    document.documentElement.style.setProperty("--poem-size", state.fontScale.toFixed(2) + "rem");
  }

  function bindEvents() {
    els.menuBtn.addEventListener("click", openSidebar);
    els.backdrop.addEventListener("click", closeSidebar);

    els.brandHome.addEventListener("click", () => {
      if (location.hash) history.pushState(null, "", location.pathname);
      document.title = "古文觀止 — 全文典藏";
      renderHome();
      closeSidebar();
    });

    els.searchInput.addEventListener("input", renderToc);
    els.searchClear.addEventListener("click", () => {
      els.searchInput.value = "";
      renderToc();
      els.searchInput.focus();
    });

    els.expandAllBtn.addEventListener("click", () => {
      for (const v of state.volumes) state.expandedVols.add(v.vol);
      renderToc();
    });

    els.collapseAllBtn.addEventListener("click", () => {
      state.expandedVols.clear();
      renderToc();
    });

    els.togglePinyinBtn.addEventListener("click", () => {
      state.showPinyin = !state.showPinyin;
      els.togglePinyinBtn.classList.toggle("active", state.showPinyin);
      if (state.currentId) {
        const essay = state.byId.get(state.currentId);
        const bodyEl = document.getElementById("essayBody");
        if (essay && bodyEl) {
          bodyEl.classList.toggle("with-pinyin", state.showPinyin);
          bodyEl.querySelectorAll(".essay-para").forEach((pEl) => {
            const idx = Number(pEl.dataset.idx);
            if (!Number.isNaN(idx) && essay.paragraphs[idx] !== undefined) {
              pEl.innerHTML = renderAnnotatedText(essay.paragraphs[idx]);
            }
          });
        }
      }
    });

    els.fontDownBtn.addEventListener("click", () => {
      state.fontScale = Math.max(0.95, state.fontScale - 0.1);
      applyFontScale();
    });

    els.fontUpBtn.addEventListener("click", () => {
      state.fontScale = Math.min(1.85, state.fontScale + 0.1);
      applyFontScale();
    });

    window.addEventListener("hashchange", () => {
      const id = location.hash.replace(/^#/, "");
      if (id && state.byId.has(id)) {
        selectEssay(id, false);
      } else {
        renderHome();
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (!state.currentId) return;
      const idx = state.essays.findIndex((x) => x.id === state.currentId);
      if (e.key === "ArrowLeft" && idx > 0) {
        selectEssay(state.essays[idx - 1].id);
      } else if (e.key === "ArrowRight" && idx < state.essays.length - 1) {
        selectEssay(state.essays[idx + 1].id);
      }
    });
  }

  async function init() {
    applyFontScale();
    bindEvents();
    try {
      const [res, pyRes] = await Promise.all([
        fetch("data/guwen.json"),
        fetch("data/pinyin.json").catch(() => null),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      if (pyRes && pyRes.ok) {
        state.pinyin = await pyRes.json();
      }
      state.essays = state.data.essays;
      for (const e of state.essays) state.byId.set(e.id, e);
      state.volumes = buildVolumes(state.essays);

      const initialId = location.hash.replace(/^#/, "");
      if (initialId && state.byId.has(initialId)) {
        selectEssay(initialId, false);
      } else {
        renderHome();
      }
    } catch (err) {
      els.mainContent.innerHTML = `<p style="text-align:center;color:var(--accent);padding:3rem 0;">載入資料失敗：${esc(err.message)}</p>`;
    }
  }

  init();
})();
