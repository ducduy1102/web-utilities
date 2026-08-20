(function () {
  "use strict";

  // ---- màu theo danh mục (hash ổn định -> hue) ----
  function hashHue(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h % 360;
  }
  const catColor = {};
  CATEGORIES.forEach((c, idx) => {
    // trải đều theo index để tránh 2 danh mục cạnh nhau trùng tông màu
    const hue = (hashHue(c.id) + idx * 47) % 360;
    catColor[c.id] = `hsl(${hue} 70% 45%)`;
  });

  const catById = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));
  const countByCat = {};
  SITES.forEach(s => { countByCat[s.cat] = (countByCat[s.cat] || 0) + 1; });

  // ---- state ----
  let state = {
    cat: "all",
    query: "",
    view: "grid",
  };

  // ---- theme ----
  const root = document.documentElement;
  const savedTheme = localStorage.getItem("webhub-theme");
  if (savedTheme) root.setAttribute("data-theme", savedTheme);
  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = root.getAttribute("data-theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem("webhub-theme", next);
  });

  // ---- đo chiều cao header thật để thanh công cụ mobile dính đúng vị trí ----
  const topbarEl = document.querySelector(".topbar");
  function updateHeaderOffset() {
    root.style.setProperty("--header-h", topbarEl.offsetHeight + "px");
  }
  updateHeaderOffset();
  window.addEventListener("resize", updateHeaderOffset);

  // ---- sidebar / mobile bottom sheet ----
  const catListEl = document.getElementById("catList");
  const sidebarEl = document.getElementById("sidebar");
  const sheetBackdrop = document.getElementById("sheetBackdrop");
  const catTrigger = document.getElementById("catTrigger");
  const catTriggerIcon = document.getElementById("catTriggerIcon");
  const catTriggerLabel = document.getElementById("catTriggerLabel");
  const sheetClose = document.getElementById("sheetClose");

  function openSheet() {
    sidebarEl.classList.add("open");
    sheetBackdrop.classList.add("open");
    catTrigger.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }
  function closeSheet() {
    sidebarEl.classList.remove("open");
    sheetBackdrop.classList.remove("open");
    catTrigger.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }
  catTrigger.addEventListener("click", () => {
    sidebarEl.classList.contains("open") ? closeSheet() : openSheet();
  });
  sheetClose.addEventListener("click", closeSheet);
  sheetBackdrop.addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebarEl.classList.contains("open")) closeSheet();
  });

  function updateTrigger() {
    if (state.cat === "all") {
      catTrigger.style.setProperty("--dot-bg", "var(--accent)");
      catTriggerIcon.textContent = "✦";
      catTriggerLabel.textContent = "Tất cả";
    } else {
      const c = catById[state.cat];
      catTrigger.style.setProperty("--dot-bg", catColor[c.id]);
      catTriggerIcon.textContent = c.icon;
      catTriggerLabel.textContent = c.vi;
    }
  }

  function renderSidebar() {
    const items = [`
      <button class="cat-item ${state.cat === 'all' ? 'active' : ''}" data-cat="all">
        <span class="cat-item__icon" style="--dot-bg: var(--accent); color: var(--accent-contrast); background: var(--accent);">✦</span>
        <span class="cat-item__label">Tất cả <span class="quote">("All")</span></span>
        <span class="cat-item__count">${SITES.length}</span>
      </button>`];

    CATEGORIES.forEach(c => {
      const count = countByCat[c.id] || 0;
      if (!count) return;
      const color = catColor[c.id];
      items.push(`
      <button class="cat-item ${state.cat === c.id ? 'active' : ''}" data-cat="${c.id}" style="--dot-bg: ${color};">
        <span class="cat-item__icon" style="--dot-bg: ${color}; color:${color};">${c.icon}</span>
        <span class="cat-item__label">${c.vi} <span class="quote">("${c.en}")</span></span>
        <span class="cat-item__count">${count}</span>
      </button>`);
    });

    catListEl.innerHTML = items.join("");
    catListEl.querySelectorAll(".cat-item").forEach(btn => {
      btn.addEventListener("click", () => {
        state.cat = btn.dataset.cat;
        renderSidebar();
        renderCards();
        updateTrigger();
        closeSheet();
      });
    });
  }

  // ---- search helpers ----
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function highlight(text, query) {
    const safe = escapeHtml(text);
    if (!query) return safe;
    try {
      const re = new RegExp("(" + query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
      return safe.replace(re, "<mark>$1</mark>");
    } catch (e) { return safe; }
  }

  // ---- cards ----
  const cardGrid = document.getElementById("cardGrid");
  const emptyState = document.getElementById("emptyState");
  const resultInfo = document.getElementById("resultInfo");

  function faviconUrl(host) {
    return `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host)}`;
  }

  function getFiltered() {
    const q = state.query.trim().toLowerCase();
    return SITES.filter(s => {
      if (state.cat !== "all" && s.cat !== state.cat) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.desc.toLowerCase().includes(q) ||
        s.host.toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q)
      );
    });
  }

  function renderCards() {
    const list = getFiltered();
    const q = state.query.trim();

    const catLabel = state.cat === "all"
      ? "Tất cả"
      : `${catById[state.cat].vi} ("${catById[state.cat].en}")`;

    resultInfo.innerHTML = `Đang hiển thị <b>${list.length}</b> / ${SITES.length} trang · nhóm: <b>${catLabel}</b>`;

    if (!list.length) {
      cardGrid.innerHTML = "";
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    cardGrid.innerHTML = list.map(s => {
      const color = catColor[s.cat];
      const cat = catById[s.cat];
      return `
      <a class="card" href="${s.url}" target="_blank" rel="noopener noreferrer" style="--dot-bg: ${color};" title="${escapeHtml(s.url)}">
        <div class="card__head">
          <img class="card__favicon" src="${faviconUrl(s.host)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
          <div style="min-width:0;">
            <div class="card__title">${highlight(s.title, q)}</div>
            <div class="card__host">${highlight(s.host, q)}</div>
          </div>
        </div>
        <div class="card__desc">${highlight(s.desc, q)}</div>
        <span class="card__tag">${cat.icon} ${cat.vi}</span>
      </a>`;
    }).join("");
  }

  // ---- search input ----
  const searchInput = document.getElementById("searchInput");
  const clearSearch = document.getElementById("clearSearch");

  let debounceTimer = null;
  searchInput.addEventListener("input", () => {
    clearSearch.hidden = !searchInput.value;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      state.query = searchInput.value;
      renderCards();
    }, 120);
  });
  clearSearch.addEventListener("click", () => {
    searchInput.value = "";
    clearSearch.hidden = true;
    state.query = "";
    searchInput.focus();
    renderCards();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === "Escape" && document.activeElement === searchInput) {
      searchInput.value = "";
      clearSearch.hidden = true;
      state.query = "";
      renderCards();
    }
  });

  // ---- view toggle ----
  document.getElementById("viewGrid").addEventListener("click", () => setView("grid"));
  document.getElementById("viewList").addEventListener("click", () => setView("list"));
  function setView(view) {
    state.view = view;
    cardGrid.classList.toggle("list-view", view === "list");
    document.getElementById("viewGrid").classList.toggle("chip--active", view === "grid");
    document.getElementById("viewList").classList.toggle("chip--active", view === "list");
    localStorage.setItem("webhub-view", view);
  }
  const savedView = localStorage.getItem("webhub-view");
  if (savedView) setView(savedView);

  // ---- back to top ----
  const backToTop = document.getElementById("backToTop");
  let scrollTicking = false;
  window.addEventListener("scroll", () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      backToTop.classList.toggle("show", window.scrollY > 400);
      scrollTicking = false;
    });
  });
  backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ---- init ----
  renderSidebar();
  renderCards();
  updateTrigger();
})();
