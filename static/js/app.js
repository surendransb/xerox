document.addEventListener("DOMContentLoaded", () => {
  const MAX_FILES = 15;
  const MAX_BYTES = 15 * 1024 * 1024;
  const EDITABLE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

  const input = document.getElementById("fileInput");
  const uploadZone = document.getElementById("uploadZone");
  const fileListHeader = document.getElementById("fileListHeader");
  const fileListEl = document.getElementById("fileList");
  const limitNoticeEl = document.getElementById("fileLimitNotice");
  const successNoticeEl = document.getElementById("fileSuccessNotice");
  const pdfToolbar = document.getElementById("pdfToolbar");
  const selectAllImagesCb = document.getElementById("selectAllImages");
  const pdfSelectionInfo = document.getElementById("pdfSelectionInfo");
  const mergeTwoBtn = document.getElementById("mergeTwoBtn");
  const convertToPdfBtn = document.getElementById("convertToPdfBtn");
  const upDownPreviewPanel = document.getElementById("upDownPreviewPanel");
  const upDownTopImg = document.getElementById("upDownTopImg");
  const upDownBottomImg = document.getElementById("upDownBottomImg");
  const swapUpDownBtn = document.getElementById("swapUpDownBtn");
  const mergeTwoPdfBtn = document.getElementById("mergeTwoPdfBtn");
  const mergeTwoJpgBtn = document.getElementById("mergeTwoJpgBtn");
  const sheetPreviewModal = document.getElementById("sheetPreviewModal");
  const sheetPreviewTitle = document.getElementById("sheetPreviewTitle");
  const sheetPreviewImg = document.getElementById("sheetPreviewImg");
  const sheetPreviewCloseBtn = document.getElementById("sheetPreviewCloseBtn");
  const sheetPreviewDoneBtn = document.getElementById("sheetPreviewDoneBtn");
  const uploadForm = document.getElementById("uploadForm");
  const pricingJsonEl = document.getElementById("shopPricingData");
  const estimateTotalEl = document.getElementById("estimateTotal");
  const estimateLinesEl = document.getElementById("estimateLines");
  const estimateFootnoteEl = document.getElementById("estimateFootnote");
  const a3RateNoteEl = document.getElementById("a3RateNote");

  // Always initialize dashboard order PDF & merge controls even on /dashboard/
  function initDashboardPdfControls(root = document) {
    const forms = root.querySelectorAll(".dashboard-files-form");
    forms.forEach((form) => {
      const selectAll = form.querySelector(".js-order-select-all");
      const info = form.querySelector(".js-order-selection-info");
      const convertBtn = form.querySelector(".js-order-convert-btn");
      const mergeBtn = form.querySelector(".js-order-merge-btn");
      const mergeJpgBtn = form.querySelector(".js-order-merge-jpg-btn");
      const checkboxes = Array.from(form.querySelectorAll(".js-order-image-check"));
      if (!checkboxes.length || !convertBtn) return;

      function syncOrderSelection() {
        const checked = checkboxes.filter((cb) => cb.checked);
        let pageNum = 1;
        checkboxes.forEach((cb) => {
          const card = cb.closest(".order-file-card");
          const badge = card ? card.querySelector(".js-order-page-badge") : null;
          if (card) card.classList.toggle("is-selected", cb.checked);
          if (badge) {
            if (cb.checked) {
              badge.textContent = checked.length === 2 ? (pageNum === 1 ? "TOP" : "BOT") : `P${pageNum}`;
              pageNum++;
              badge.classList.remove("hidden");
            } else {
              badge.textContent = "";
              badge.classList.add("hidden");
            }
          }
        });
        if (selectAll) {
          selectAll.checked = checked.length === checkboxes.length;
          selectAll.indeterminate = checked.length > 0 && checked.length < checkboxes.length;
        }
        convertBtn.disabled = checked.length === 0;
        if (mergeBtn) mergeBtn.disabled = checked.length !== 2;
        if (mergeJpgBtn) mergeJpgBtn.disabled = checked.length !== 2;
        if (checked.length === 0) {
          convertBtn.textContent = "Convert to PDF";
          if (info) info.textContent = "Select 2 images for Up & Down 1-page merge, or any for multi-page PDF";
        } else if (checked.length === 1) {
          convertBtn.textContent = "Convert 1 image to PDF";
          if (info) info.textContent = "1 page PDF";
        } else if (checked.length === 2) {
          convertBtn.textContent = "Convert 2 images to PDF";
          if (info) info.textContent = "Ready: 1-page Up & Down (JPG/PDF) OR 2-page PDF";
        } else {
          convertBtn.textContent = `Convert ${checked.length} images to PDF`;
          if (info) info.textContent = `1 PDF (${checked.length} pages)`;
        }
      }

      if (selectAll) {
        selectAll.addEventListener("change", () => {
          checkboxes.forEach((cb) => {
            cb.checked = selectAll.checked;
          });
          syncOrderSelection();
        });
      }
      checkboxes.forEach((cb) => cb.addEventListener("change", syncOrderSelection));
      form.addEventListener("submit", (e) => {
        const submitter = e.submitter;
        if (submitter === mergeBtn && mergeBtn) {
          mergeBtn.disabled = true;
          mergeBtn.textContent = "Merging...";
        } else if (submitter === mergeJpgBtn && mergeJpgBtn) {
          mergeJpgBtn.disabled = true;
          mergeJpgBtn.textContent = "Merging...";
        } else {
          convertBtn.disabled = true;
          convertBtn.textContent = "Converting...";
        }
      });
      syncOrderSelection();
    });
  }

  initDashboardPdfControls();

  // ---- Owner Portal Sidebar, Order Detail Toggles, Count-ups & Animated Charts ----
  function initOwnerSidebar() {
    const shell = document.querySelector(".owner-shell");
    const toggleBtn = document.getElementById("sidebarToggleBtn");
    const closeBtn = document.getElementById("sidebarCloseBtn");
    const backdrop = document.getElementById("sidebarBackdrop");
    if (!shell) return;
    const closeMenu = () => shell.classList.remove("sidebar-open");
    if (toggleBtn) toggleBtn.addEventListener("click", () => shell.classList.toggle("sidebar-open"));
    if (closeBtn) closeBtn.addEventListener("click", closeMenu);
    if (backdrop) backdrop.addEventListener("click", closeMenu);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeMenu();
    });
  }

  function initOrderDetailToggles(root = document) {
    const btns = root.querySelectorAll(".js-toggle-order-details");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.dataset.target;
        if (!targetId) return;
        const row = document.getElementById(targetId);
        if (!row) return;
        const willOpen = row.classList.contains("hidden");
        row.classList.toggle("hidden", !willOpen);
        btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
        btn.textContent = willOpen ? "Hide files" : "Files / Manage";
      });
    });
  }

  function initCountUps() {
    const els = document.querySelectorAll(".js-countup");
    if (!els.length) return;
    els.forEach((el) => {
      const target = parseFloat(el.dataset.target || "0");
      if (!isFinite(target)) return;
      const prefix = el.dataset.prefix || "";
      const decimals = parseInt(el.dataset.decimals || "0", 10) || 0;
      const duration = 850;
      const start = performance.now();

      function tick(now) {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = target * eased;
        el.textContent = `${prefix}${current.toFixed(decimals)}`;
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          el.textContent = `${prefix}${target.toFixed(decimals)}`;
        }
      }
      requestAnimationFrame(tick);
    });
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }

  function ensureTooltip(wrap) {
    let tip = wrap.querySelector(".chart-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tooltip";
      wrap.appendChild(tip);
    }
    return tip;
  }

  function renderSalesBarChart(payload) {
    const wrap = document.getElementById("salesBarChart");
    if (!wrap || !payload || !Array.isArray(payload.days)) return;
    wrap.innerHTML = "";

    const days = payload.days;
    const maxAmt = Math.max(Number(payload.max_amount || 0), 10);
    const W = 560;
    const H = 240;
    const padL = 48;
    const padR = 16;
    const padT = 26;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "7-day sales amount and orders chart" });
    const defs = svgEl("defs");
    const grad = svgEl("linearGradient", { id: "barGradBlue", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#2563eb" }));
    grad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#60a5fa" }));
    const gradToday = svgEl("linearGradient", { id: "barGradToday", x1: "0", y1: "0", x2: "0", y2: "1" });
    gradToday.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#0d9488" }));
    gradToday.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#2dd4bf" }));
    defs.appendChild(grad);
    defs.appendChild(gradToday);
    svg.appendChild(defs);

    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const val = (maxAmt / ticks) * i;
      const y = padT + plotH - (plotH * i) / ticks;
      svg.appendChild(svgEl("line", {
        x1: padL, y1: y, x2: W - padR, y2: y,
        stroke: i === 0 ? "#cbd5e1" : "#e2e8f0",
        "stroke-dasharray": i === 0 ? "" : "4 4",
        "stroke-width": 1,
      }));
      const lbl = svgEl("text", {
        x: padL - 8, y: y + 4, "text-anchor": "end",
        fill: "#64748b", "font-size": 10.5, "font-weight": 600,
      });
      lbl.textContent = val >= 1000 ? `₹${(val / 1000).toFixed(1)}k` : `₹${Math.round(val)}`;
      svg.appendChild(lbl);
    }

    const tooltip = ensureTooltip(wrap);
    const slotW = plotW / Math.max(1, days.length);
    const barW = Math.min(44, slotW * 0.56);

    days.forEach((d, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const amt = Number(d.amount || 0);
      const rawH = amt > 0 ? Math.max(6, (amt / maxAmt) * plotH) : 3;
      const bx = cx - barW / 2;
      const by = padT + plotH - rawH;

      const rect = svgEl("rect", {
        x: bx, y: by, width: barW, height: rawH, rx: 7, ry: 7,
        fill: d.is_today ? "url(#barGradToday)" : (amt > 0 ? "url(#barGradBlue)" : "#e2e8f0"),
        class: "chart-bar-rect",
      });
      rect.style.setProperty("--bar-delay", `${idx * 70}ms`);

      rect.addEventListener("mouseenter", () => {
        tooltip.innerHTML = `<b>${d.short_date}${d.is_today ? " (Today)" : ""}</b>₹${Number(d.amount || 0).toFixed(2)} · ${d.orders} order${d.orders === 1 ? "" : "s"} · ${d.copies} copies`;
        const wrapRect = wrap.getBoundingClientRect();
        const rectBox = rect.getBoundingClientRect();
        tooltip.style.left = `${rectBox.left - wrapRect.left + rectBox.width / 2}px`;
        tooltip.style.top = `${rectBox.top - wrapRect.top}px`;
        tooltip.classList.add("visible");
      });
      rect.addEventListener("mouseleave", () => tooltip.classList.remove("visible"));
      svg.appendChild(rect);

      if (amt > 0) {
        const valLbl = svgEl("text", {
          x: cx, y: by - 7, "text-anchor": "middle",
          fill: d.is_today ? "#0f766e" : "#1d4ed8",
          "font-size": 10.5, "font-weight": 800,
          class: "chart-fade-label",
        });
        valLbl.style.setProperty("--lbl-delay", `${280 + idx * 60}ms`);
        valLbl.textContent = `₹${amt >= 1000 ? `${(amt / 1000).toFixed(1)}k` : Math.round(amt)}`;
        svg.appendChild(valLbl);
      }

      const dayLbl = svgEl("text", {
        x: cx, y: H - 20, "text-anchor": "middle",
        fill: d.is_today ? "#0f766e" : "#334155",
        "font-size": 11.5, "font-weight": d.is_today ? 800 : 700,
      });
      dayLbl.textContent = d.label;
      svg.appendChild(dayLbl);

      const ordLbl = svgEl("text", {
        x: cx, y: H - 6, "text-anchor": "middle",
        fill: "#64748b", "font-size": 10, "font-weight": 600,
      });
      ordLbl.textContent = `${d.orders} ord`;
      svg.appendChild(ordLbl);
    });

    wrap.appendChild(svg);
  }

  function renderStatusDonutChart(payload) {
    const wrap = document.getElementById("statusDonutChart");
    if (!wrap || !payload || !payload.counts) return;
    wrap.innerHTML = "";

    const counts = payload.counts;
    const segments = [
      { key: "NEW", label: "New", color: "#2563eb", value: Number(counts.NEW || 0) },
      { key: "IN_PROGRESS", label: "In progress", color: "#7c3aed", value: Number(counts.IN_PROGRESS || 0) },
      { key: "READY", label: "Ready", color: "#d97706", value: Number(counts.READY || 0) },
      { key: "COMPLETED", label: "Completed", color: "#059669", value: Number(counts.COMPLETED || 0) },
    ];
    const total = segments.reduce((sum, s) => sum + s.value, 0);

    const svgBox = document.createElement("div");
    svgBox.className = "donut-svg-box";
    const size = 160;
    const r = 60;
    const strokeW = 20;
    const circ = 2 * Math.PI * r;
    const svg = svgEl("svg", { viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": "Order status breakdown donut chart" });

    // Background track
    svg.appendChild(svgEl("circle", {
      cx: size / 2, cy: size / 2, r, fill: "none",
      stroke: "#e2e8f0", "stroke-width": strokeW,
    }));

    const circles = [];
    let offset = 0;
    if (total > 0) {
      segments.forEach((seg) => {
        if (seg.value <= 0) return;
        const frac = seg.value / total;
        const len = frac * circ;
        const c = svgEl("circle", {
          cx: size / 2, cy: size / 2, r, fill: "none",
          stroke: seg.color, "stroke-width": strokeW,
          "stroke-dasharray": `${len} ${circ}`,
          "stroke-dashoffset": circ,
          "stroke-linecap": "butt",
          class: "donut-segment",
        });
        c.dataset.targetOffset = String(-offset);
        svg.appendChild(c);
        circles.push(c);
        offset += len;
      });
    }

    svgBox.appendChild(svg);
    const center = document.createElement("div");
    center.className = "donut-center";
    center.innerHTML = `<b>${total}</b><span>Orders</span>`;
    svgBox.appendChild(center);

    const legend = document.createElement("div");
    legend.className = "donut-legend";
    segments.forEach((seg) => {
      const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
      const row = document.createElement("div");
      row.className = "donut-legend-row";
      row.innerHTML = `<div class="donut-legend-left"><span class="donut-dot" style="background:${seg.color}"></span><span>${seg.label}</span></div><span class="donut-legend-val">${seg.value} <span class="muted small">(${pct}%)</span></span>`;
      legend.appendChild(row);
    });

    wrap.appendChild(svgBox);
    wrap.appendChild(legend);

    // Trigger smooth dashoffset animation
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        circles.forEach((c) => {
          c.setAttribute("stroke-dashoffset", c.dataset.targetOffset);
        });
      });
    });
  }

  function renderCopiesLineChart(payload) {
    const wrap = document.getElementById("copiesLineChart");
    if (!wrap || !payload || !Array.isArray(payload.days)) return;
    wrap.innerHTML = "";

    const days = payload.days;
    const maxCopies = Math.max(Number(payload.max_copies || 0), 5);
    const W = 540;
    const H = 225;
    const padL = 42;
    const padR = 20;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "7-day total copies trend chart" });
    const defs = svgEl("defs");
    const areaGrad = svgEl("linearGradient", { id: "copiesAreaGrad", x1: "0", y1: "0", x2: "0", y2: "1" });
    areaGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#4f46e5", "stop-opacity": "0.28" }));
    areaGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#4f46e5", "stop-opacity": "0.02" }));
    defs.appendChild(areaGrad);
    svg.appendChild(defs);

    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const val = Math.round((maxCopies / ticks) * i);
      const y = padT + plotH - (plotH * i) / ticks;
      svg.appendChild(svgEl("line", {
        x1: padL, y1: y, x2: W - padR, y2: y,
        stroke: i === 0 ? "#cbd5e1" : "#e2e8f0",
        "stroke-dasharray": i === 0 ? "" : "4 4",
        "stroke-width": 1,
      }));
      const lbl = svgEl("text", {
        x: padL - 8, y: y + 4, "text-anchor": "end",
        fill: "#64748b", "font-size": 10.5, "font-weight": 600,
      });
      lbl.textContent = String(val);
      svg.appendChild(lbl);
    }

    const stepX = days.length > 1 ? plotW / (days.length - 1) : 0;
    const pts = days.map((d, idx) => {
      const copies = Number(d.copies || 0);
      const x = padL + stepX * idx;
      const y = padT + plotH - (copies / maxCopies) * plotH;
      return { x, y, d, copies };
    });

    if (pts.length) {
      const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
      const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

      svg.appendChild(svgEl("path", { d: areaD, fill: "url(#copiesAreaGrad)", class: "chart-area-path" }));
      svg.appendChild(svgEl("path", {
        d: lineD, fill: "none", stroke: "#4f46e5",
        "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round",
        class: "chart-line-path",
      }));

      const tooltip = ensureTooltip(wrap);
      pts.forEach((p, idx) => {
        const dot = svgEl("circle", {
          cx: p.x, cy: p.y, r: p.d.is_today ? 6 : 4.5,
          fill: p.d.is_today ? "#0d9488" : "#fff",
          stroke: p.d.is_today ? "#0f766e" : "#4f46e5",
          "stroke-width": 2.5,
          class: "chart-dot",
        });
        dot.style.setProperty("--dot-delay", `${380 + idx * 75}ms`);
        dot.addEventListener("mouseenter", () => {
          tooltip.innerHTML = `<b>${p.d.short_date}${p.d.is_today ? " (Today)" : ""}</b>${p.copies} cop${p.copies === 1 ? "y" : "ies"} · ${p.d.orders} order${p.d.orders === 1 ? "" : "s"}`;
          const wrapRect = wrap.getBoundingClientRect();
          const dotRect = dot.getBoundingClientRect();
          tooltip.style.left = `${dotRect.left - wrapRect.left + dotRect.width / 2}px`;
          tooltip.style.top = `${dotRect.top - wrapRect.top}px`;
          tooltip.classList.add("visible");
        });
        dot.addEventListener("mouseleave", () => tooltip.classList.remove("visible"));
        svg.appendChild(dot);

        if (p.copies > 0) {
          const vl = svgEl("text", {
            x: p.x, y: p.y - 11, "text-anchor": "middle",
            fill: "#312e81", "font-size": 10.5, "font-weight": 800,
            class: "chart-fade-label",
          });
          vl.style.setProperty("--lbl-delay", `${480 + idx * 70}ms`);
          vl.textContent = String(p.copies);
          svg.appendChild(vl);
        }

        const dl = svgEl("text", {
          x: p.x, y: H - 10, "text-anchor": "middle",
          fill: p.d.is_today ? "#0f766e" : "#475569",
          "font-size": 11, "font-weight": p.d.is_today ? 800 : 700,
        });
        dl.textContent = p.d.label;
        svg.appendChild(dl);
      });
    }

    wrap.appendChild(svg);
  }

  function initDashboardCharts() {
    const dataEl = document.getElementById("dashboardChartData");
    if (!dataEl) return;
    let payload = null;
    try {
      payload = JSON.parse(dataEl.textContent);
    } catch (_) {
      return;
    }
    renderSalesBarChart(payload);
    renderStatusDonutChart(payload);
    renderCopiesLineChart(payload);
  }

  function initAjaxTablePagination() {
    const panels = document.querySelectorAll(".js-ajax-table-panel[id]");
    if (!panels.length || typeof fetch !== "function" || typeof DOMParser === "undefined") return;

    async function loadTablePage(panel, targetUrl, pushHistory = true) {
      if (!panel || !panel.id || !targetUrl) return;
      panel.classList.add("is-loading");
      try {
        const resp = await fetch(targetUrl, {
          headers: { "X-Requested-With": "XMLHttpRequest" },
          credentials: "same-origin",
        });
        if (!resp.ok) {
          window.location.href = targetUrl;
          return;
        }
        const html = await resp.text();
        const doc = new DOMParser().parseFromString(html, "text/html");
        const nextPanel = doc.getElementById(panel.id);
        if (!nextPanel) {
          window.location.href = targetUrl;
          return;
        }
        panel.innerHTML = nextPanel.innerHTML;
        if (pushHistory && window.history && typeof window.history.pushState === "function") {
          window.history.pushState({ panelId: panel.id }, "", targetUrl);
        }
        initOrderDetailToggles(panel);
        initDashboardPdfControls(panel);
      } catch (_) {
        window.location.href = targetUrl;
      } finally {
        panel.classList.remove("is-loading");
      }
    }

    document.addEventListener("click", (e) => {
      const link = e.target.closest(".js-ajax-table-panel .table-pagination a.page-btn");
      if (!link) return;
      const panel = link.closest(".js-ajax-table-panel[id]");
      if (!panel) return;
      e.preventDefault();
      loadTablePage(panel, link.href, true);
    });

    document.addEventListener("change", (e) => {
      const select = e.target.closest(".js-ajax-table-panel .per-page-select");
      if (!select) return;
      const panel = select.closest(".js-ajax-table-panel[id]");
      const form = select.closest("form");
      if (!panel || !form) return;
      const params = new URLSearchParams(new FormData(form));
      const base = form.getAttribute("action") || window.location.pathname;
      const targetUrl = `${base}?${params.toString()}`;
      loadTablePage(panel, targetUrl, true);
    });

    document.addEventListener("submit", (e) => {
      const form = e.target.closest(".js-ajax-table-panel .per-page-form");
      if (!form) return;
      const panel = form.closest(".js-ajax-table-panel[id]");
      if (!panel) return;
      e.preventDefault();
      const params = new URLSearchParams(new FormData(form));
      const base = form.getAttribute("action") || window.location.pathname;
      loadTablePage(panel, `${base}?${params.toString()}`, true);
    });

    window.addEventListener("popstate", () => {
      const firstPanel = document.querySelector(".js-ajax-table-panel[id]");
      if (firstPanel) {
        window.location.reload();
      }
    });
  }

  initOwnerSidebar();
  initOrderDetailToggles();
  initCountUps();
  initDashboardCharts();
  initAjaxTablePagination();

  if (!input || !fileListEl) return;

  // Modal elements
  const modal = document.getElementById("cropModal");
  const cropWorkspace = document.querySelector(".crop-workspace");
  const cropStage = document.getElementById("cropStage");
  const cropCanvas = document.getElementById("cropCanvas");
  const cropBox = document.getElementById("cropBox");
  const cropMeta = document.getElementById("cropMeta");
  const cropTitle = document.getElementById("cropModalTitle");
  const cropCloseBtn = document.getElementById("cropCloseBtn");
  const cropCancelBtn = document.getElementById("cropCancelBtn");
  const cropResetBtn = document.getElementById("cropResetBtn");
  const cropApplyBtn = document.getElementById("cropApplyBtn");
  const rotateLeftBtn = document.getElementById("rotateLeftBtn");
  const rotateRightBtn = document.getElementById("rotateRightBtn");
  const flipHBtn = document.getElementById("flipHBtn");
  const flipVBtn = document.getElementById("flipVBtn");
  const aspectButtons = document.getElementById("aspectButtons");
  const filterButtons = document.getElementById("filterButtons");

  let entries = [];
  let nextId = 1;
  let mergeSwapped = false;
  let shopPricing = null;
  if (pricingJsonEl) {
    try {
      shopPricing = JSON.parse(pricingJsonEl.textContent);
    } catch (_) {
      shopPricing = null;
    }
  }

  // Active editor state
  let activeEntry = null;
  let activeImg = null;
  let transformedCanvas = document.createElement("canvas");
  let rotation = 0; // 0, 90, 180, 270
  let flipH = false;
  let flipV = false;
  let filterMode = "none"; // none | bw | contrast
  let aspectRatio = null; // number (width/height) or null for free
  let crop = { x: 0, y: 0, w: 1, h: 1 }; // normalized [0, 1]
  let dragState = null;

  function getExt(name) {
    const idx = name.lastIndexOf(".");
    return idx >= 0 ? name.slice(idx).toLowerCase() : "";
  }

  function isEditableImage(file) {
    return EDITABLE_EXTS.has(getExt(file.name)) || /^image\/(jpeg|png|webp)$/i.test(file.type);
  }

  function formatSize(bytes) {
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showNotice(msg) {
    if (!limitNoticeEl) return;
    if (!msg) {
      limitNoticeEl.textContent = "";
      limitNoticeEl.classList.add("hidden");
    } else {
      limitNoticeEl.textContent = msg;
      limitNoticeEl.classList.remove("hidden");
    }
  }

  function showSuccess(msg) {
    if (!successNoticeEl) return;
    if (!msg) {
      successNoticeEl.textContent = "";
      successNoticeEl.classList.add("hidden");
    } else {
      successNoticeEl.textContent = msg;
      successNoticeEl.classList.remove("hidden");
    }
  }

  function formatRupees(val) {
    return `₹${Number(val || 0).toFixed(2)}`;
  }

  async function detectPdfPages(file) {
    try {
      if (file.size > 15 * 1024 * 1024 || typeof file.text !== "function") {
        return { pages: 1, estimated: true };
      }
      const text = await file.text();
      const matches = text.match(/\/Type\s*\/Page(?!s)\b/g);
      if (matches && matches.length > 0) {
        return { pages: matches.length, estimated: false };
      }
    } catch (_) {}
    return { pages: 1, estimated: true };
  }

  function updateEstimate() {
    if (!shopPricing || !estimateTotalEl || !estimateLinesEl || !uploadForm) return;
    const paperEl = uploadForm.querySelector('[name="paper_size"]');
    const typeEl = uploadForm.querySelector('[name="print_type"]');
    const sidesEl = uploadForm.querySelector('[name="sides"]');
    const copiesEl = uploadForm.querySelector('[name="copies"]');
    const scanEl = uploadForm.querySelector('[name="scanning"]');
    const lamEl = uploadForm.querySelector('[name="lamination"]');
    const bindEl = uploadForm.querySelector('[name="binding"]');

    const paper = paperEl ? paperEl.value : "A4";
    const printType = typeEl ? typeEl.value : "BW";
    const sides = sidesEl ? sidesEl.value : "SINGLE";
    const copies = Math.max(1, parseInt(copiesEl ? copiesEl.value : "1", 10) || 1);
    const scanning = Boolean(scanEl && scanEl.checked);
    const lamination = Boolean(lamEl && lamEl.checked);
    const binding = Boolean(bindEl && bindEl.checked);

    if (a3RateNoteEl) a3RateNoteEl.classList.toggle("hidden", paper !== "A3");
    if (typeEl) {
      typeEl.disabled = paper === "A3";
    }

    if (!entries.length) {
      estimateTotalEl.textContent = "₹0.00";
      estimateLinesEl.innerHTML = '<div class="muted small">Upload files to see your price breakdown.</div>';
      if (estimateFootnoteEl) estimateFootnoteEl.classList.add("hidden");
      return;
    }

    let totalPages = 0;
    let hasEstimated = false;
    entries.forEach((e) => {
      if (e.isImage) {
        totalPages += 1;
      } else if (getExt(e.file.name) === ".pdf") {
        totalPages += e.pageCount || 1;
        if (e.pageEstimated) hasEstimated = true;
      } else {
        totalPages += 1;
        hasEstimated = true;
      }
    });
    totalPages = Math.max(1, totalPages);
    const sheets = sides === "DOUBLE" ? Math.ceil(totalPages / 2) : totalPages;

    let unitRate = 0;
    if (paper === "A3") {
      unitRate = Number(shopPricing.price_a3_printing || 0);
    } else {
      const key = `price_${paper.toLowerCase()}_${printType.toLowerCase()}_${sides.toLowerCase()}`;
      unitRate = Number(shopPricing[key] || 0);
    }

    const printingCost = unitRate * sheets * copies;
    const scanCost = scanning ? Number(shopPricing.price_scanning || 0) * totalPages : 0;
    const lamCost = lamination ? Number(shopPricing.price_lamination || 0) * copies : 0;
    const bindCost = binding ? Number(shopPricing.price_binding || 0) * copies : 0;
    const grandTotal = printingCost + scanCost + lamCost + bindCost;

    const lines = [];
    const formatLabel = paper === "A3" ? "A3 Printing" : `${paper} ${printType === "COLOR" ? "Colour" : "B&W"} ${sides === "DOUBLE" ? "Double" : "Single"}`;
    lines.push([
      `${formatLabel} (${sheets} sheet${sheets === 1 ? "" : "s"} × ${formatRupees(unitRate)} × ${copies})`,
      formatRupees(printingCost),
    ]);
    if (scanning) lines.push([`Scanning (${totalPages} page${totalPages === 1 ? "" : "s"})`, formatRupees(scanCost)]);
    if (lamination) lines.push([`Lamination (${copies} cop${copies === 1 ? "y" : "ies"})`, formatRupees(lamCost)]);
    if (binding) lines.push([`Binding (${copies} cop${copies === 1 ? "y" : "ies"})`, formatRupees(bindCost)]);

    estimateLinesEl.innerHTML = "";
    lines.forEach(([label, amt]) => {
      const row = document.createElement("div");
      row.className = "estimate-line";
      const left = document.createElement("span");
      left.textContent = label;
      const right = document.createElement("b");
      right.textContent = amt;
      row.appendChild(left);
      row.appendChild(right);
      estimateLinesEl.appendChild(row);
    });
    estimateTotalEl.textContent = formatRupees(grandTotal);

    if (estimateFootnoteEl) {
      if (hasEstimated) {
        estimateFootnoteEl.textContent = "Note: Non-PDF document page count is estimated at 1 page per file; final amount will be confirmed by the shop owner.";
        estimateFootnoteEl.classList.remove("hidden");
      } else {
        estimateFootnoteEl.textContent = `Calculated from ${totalPages} page${totalPages === 1 ? "" : "s"} (${sheets} sheet${sheets === 1 ? "" : "s"} per copy).`;
        estimateFootnoteEl.classList.remove("hidden");
      }
    }
  }

  function updatePdfToolbar() {
    if (!pdfToolbar) return;
    const imageEntries = entries.filter((e) => e.isImage);
    if (!imageEntries.length) {
      pdfToolbar.classList.add("hidden");
      return;
    }
    pdfToolbar.classList.remove("hidden");
    const selectedImages = imageEntries.filter((e) => e.selected);
    if (selectAllImagesCb) {
      selectAllImagesCb.checked = selectedImages.length === imageEntries.length;
      selectAllImagesCb.indeterminate = selectedImages.length > 0 && selectedImages.length < imageEntries.length;
    }
    if (mergeTwoBtn) {
      mergeTwoBtn.disabled = selectedImages.length !== 2;
      mergeTwoBtn.textContent = "Merge 2 → 1 Sheet (Up & Down)";
    }
    if (upDownPreviewPanel) {
      if (selectedImages.length === 2) {
        const topEntry = mergeSwapped ? selectedImages[1] : selectedImages[0];
        const bottomEntry = mergeSwapped ? selectedImages[0] : selectedImages[1];
        if (upDownTopImg && topEntry.previewUrl) upDownTopImg.src = topEntry.previewUrl;
        if (upDownBottomImg && bottomEntry.previewUrl) upDownBottomImg.src = bottomEntry.previewUrl;
        upDownPreviewPanel.classList.remove("hidden");
      } else {
        mergeSwapped = false;
        upDownPreviewPanel.classList.add("hidden");
      }
    }
    if (convertToPdfBtn) {
      convertToPdfBtn.disabled = selectedImages.length === 0;
      if (selectedImages.length === 0) {
        convertToPdfBtn.textContent = "Convert to PDF";
      } else if (selectedImages.length === 1) {
        convertToPdfBtn.textContent = "Convert 1 image to PDF";
      } else {
        convertToPdfBtn.textContent = `Convert ${selectedImages.length} images to PDF`;
      }
    }
    if (pdfSelectionInfo) {
      if (selectedImages.length === 0) {
        pdfSelectionInfo.textContent = `0 of ${imageEntries.length} images selected`;
      } else if (selectedImages.length === 2) {
        pdfSelectionInfo.textContent = "2 selected · Up & Down = 1 sheet · Convert to PDF = 2 separate pages";
      } else {
        pdfSelectionInfo.textContent = `${selectedImages.length} selected · creates 1 PDF (${selectedImages.length} page${selectedImages.length === 1 ? "" : "s"})`;
      }
    }
  }

  function syncInputFiles() {
    if (!entries.length) {
      input.value = "";
      return;
    }
    if (typeof DataTransfer === "undefined") return;
    const dt = new DataTransfer();
    entries.forEach((entry) => dt.items.add(entry.file));
    input.files = dt.files;
  }

  function renderFileList() {
    fileListEl.innerHTML = "";
    if (fileListHeader) {
      if (!entries.length) {
        fileListHeader.textContent = "";
        fileListHeader.classList.add("hidden");
      } else {
        const imgCount = entries.filter((e) => e.isImage).length;
        const hint = imgCount ? " · Tick checkboxes to combine images into 1 PDF or click Crop / Edit" : "";
        fileListHeader.textContent = `Selected files (${entries.length}/${MAX_FILES})${hint}`;
        fileListHeader.classList.remove("hidden");
      }
    }

    const selectedImagesCount = entries.filter((e) => e.isImage && e.selected).length;
    let pageCounter = 1;
    entries.forEach((entry) => {
      const card = document.createElement("div");
      card.className = "upload-file-card";
      if (entry.isImage && entry.selected) card.classList.add("is-selected");

      // Checkbox column for images so users can select multiple images to merge into 1 PDF
      if (entry.isImage) {
        const selectWrap = document.createElement("label");
        selectWrap.className = "file-select-wrap";
        selectWrap.title = `Select ${entry.file.name} for merge or PDF conversion`;

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(entry.selected);
        cb.setAttribute("aria-label", `Select ${entry.file.name} to merge or convert to PDF`);
        cb.addEventListener("change", () => {
          entry.selected = cb.checked;
          renderFileList();
        });
        selectWrap.appendChild(cb);

        if (entry.selected) {
          const idx = pageCounter++;
          const pBadge = document.createElement("span");
          if (selectedImagesCount === 2) {
            const isTop = mergeSwapped ? idx === 2 : idx === 1;
            pBadge.className = isTop ? "page-num-badge is-top" : "page-num-badge is-bottom";
            pBadge.textContent = isTop ? "TOP" : "BOT";
          } else {
            pBadge.className = "page-num-badge";
            pBadge.textContent = `P${idx}`;
          }
          selectWrap.appendChild(pBadge);
        }
        card.appendChild(selectWrap);
      } else {
        const spacer = document.createElement("div");
        spacer.className = "file-select-spacer";
        card.appendChild(spacer);
      }

      const thumbWrap = document.createElement("div");
      thumbWrap.className = "upload-thumb";
      if (entry.sheetPreviewUrl) {
        thumbWrap.classList.add("is-sheet-thumb");
        const img = document.createElement("img");
        img.src = entry.sheetPreviewUrl;
        img.alt = entry.file.name;
        img.title = "Click to preview full merged sheet";
        thumbWrap.addEventListener("click", () => openSheetPreview(entry.sheetPreviewUrl, entry.file.name));
        thumbWrap.appendChild(img);
      } else if (entry.isImage && entry.previewUrl) {
        const img = document.createElement("img");
        img.src = entry.previewUrl;
        img.alt = entry.file.name;
        thumbWrap.appendChild(img);
      } else {
        const extLabel = (getExt(entry.file.name).replace(".", "") || "FILE").toUpperCase();
        if (extLabel === "PDF") thumbWrap.classList.add("is-pdf-thumb");
        const badge = document.createElement("span");
        badge.className = extLabel === "PDF" ? "file-ext-badge is-pdf" : "file-ext-badge";
        badge.textContent = extLabel;
        thumbWrap.appendChild(badge);
      }

      const info = document.createElement("div");
      info.className = "upload-file-info";

      const nameEl = document.createElement("div");
      nameEl.className = "upload-file-name";
      nameEl.textContent = entry.file.name;

      const metaEl = document.createElement("div");
      metaEl.className = "upload-file-meta";
      metaEl.textContent = formatSize(entry.file.size);

      if (entry.isEdited) {
        const editedBadge = document.createElement("span");
        editedBadge.className = "edited-badge";
        editedBadge.textContent = "Edited";
        metaEl.appendChild(editedBadge);
      }

      if (entry.badgeText) {
        const customBadge = document.createElement("span");
        customBadge.className = "pages-badge";
        customBadge.textContent = entry.badgeText;
        metaEl.appendChild(customBadge);
      } else if (entry.pageCount && getExt(entry.file.name) === ".pdf") {
        const pagesBadge = document.createElement("span");
        pagesBadge.className = "pages-badge";
        pagesBadge.textContent = `${entry.pageCount} page${entry.pageCount === 1 ? "" : "s"}`;
        metaEl.appendChild(pagesBadge);
      }

      info.appendChild(nameEl);
      info.appendChild(metaEl);

      const actions = document.createElement("div");
      actions.className = "upload-file-actions";

      if (entry.sheetPreviewUrl) {
        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "btn ghost small-btn";
        viewBtn.textContent = "Preview";
        viewBtn.addEventListener("click", () => openSheetPreview(entry.sheetPreviewUrl, entry.file.name));
        actions.appendChild(viewBtn);
      }
      if (entry.isImage && modal) {
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn ghost small-btn";
        editBtn.textContent = entry.isEdited ? "Re-edit" : "Crop / Edit";
        editBtn.addEventListener("click", () => openCropper(entry));
        actions.appendChild(editBtn);
      } else if (!entry.sheetPreviewUrl && entry.previewUrl && getExt(entry.file.name) === ".pdf") {
        const previewLink = document.createElement("a");
        previewLink.href = entry.previewUrl;
        previewLink.target = "_blank";
        previewLink.rel = "noopener";
        previewLink.className = "btn ghost small-btn";
        previewLink.textContent = "Preview";
        actions.appendChild(previewLink);
      }

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn remove-btn small-btn";
      removeBtn.setAttribute("aria-label", `Remove ${entry.file.name}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
        entries = entries.filter((e) => e.id !== entry.id);
        syncInputFiles();
        showNotice("");
        showSuccess("");
        renderFileList();
      });
      actions.appendChild(removeBtn);

      card.appendChild(thumbWrap);
      card.appendChild(info);
      card.appendChild(actions);
      fileListEl.appendChild(card);
    });

    updatePdfToolbar();
    updateEstimate();
  }

  function openSheetPreview(src, title) {
    if (!sheetPreviewModal || !sheetPreviewImg) return;
    sheetPreviewImg.src = src;
    if (sheetPreviewTitle) sheetPreviewTitle.textContent = title || "Front & Back preview";
    sheetPreviewModal.classList.remove("hidden");
    document.body.classList.add("modal-open");
  }

  function closeSheetPreview() {
    if (!sheetPreviewModal) return;
    sheetPreviewModal.classList.add("hidden");
    document.body.classList.remove("modal-open");
  }

  if (sheetPreviewCloseBtn) sheetPreviewCloseBtn.addEventListener("click", closeSheetPreview);
  if (sheetPreviewDoneBtn) sheetPreviewDoneBtn.addEventListener("click", closeSheetPreview);
  if (sheetPreviewModal) {
    sheetPreviewModal.addEventListener("click", (e) => {
      if (e.target === sheetPreviewModal) closeSheetPreview();
    });
  }

  function buildLocalSheetPreview(topUrl, bottomUrl) {
    return new Promise((resolve) => {
      if (!topUrl || !bottomUrl || typeof Image === "undefined") {
        resolve(null);
        return;
      }
      const load = (src) =>
        new Promise((res) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = () => res(null);
          im.src = src;
        });
      Promise.all([load(topUrl), load(bottomUrl)]).then(([topImg, botImg]) => {
        if (!topImg || !botImg) {
          resolve(null);
          return;
        }
        try {
          const w = 620;
          const h = 877;
          const half = Math.floor(h / 2);
          const pad = 28;
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          [topImg, botImg].forEach((im, idx) => {
            const slotW = w - 2 * pad;
            const slotH = half - 2 * pad;
            const sc = Math.min(slotW / im.naturalWidth, slotH / im.naturalHeight);
            const dw = Math.max(1, Math.round(im.naturalWidth * sc));
            const dh = Math.max(1, Math.round(im.naturalHeight * sc));
            const x = Math.round((w - dw) / 2);
            const y = (idx === 0 ? 0 : half) + Math.round((half - dh) / 2);
            ctx.drawImage(im, x, y, dw, dh);
          });
          ctx.strokeStyle = "#cbd8e8";
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(24, half);
          ctx.lineTo(w - 24, half);
          ctx.stroke();
          resolve(canvas.toDataURL("image/jpeg", 0.9));
        } catch (_) {
          resolve(null);
        }
      });
    });
  }

  async function mergeSelectedTwoImages(outputFormat = "pdf") {
    const mergeUrl = uploadForm ? uploadForm.dataset.mergeUrl : "";
    const selectedEntries = entries.filter((e) => e.isImage && e.selected);
    if (selectedEntries.length !== 2) {
      showNotice("Please select exactly 2 image checkboxes (front & back) to merge onto 1 page.");
      return;
    }
    if (!mergeUrl) {
      showNotice("Image merge endpoint is not available.");
      return;
    }

    const orderedEntries = mergeSwapped
      ? [selectedEntries[1], selectedEntries[0]]
      : [selectedEntries[0], selectedEntries[1]];

    const csrfInput = uploadForm.querySelector('input[name="csrfmiddlewaretoken"]');
    const formData = new FormData();
    formData.append("output", outputFormat);
    orderedEntries.forEach((entry) => formData.append("images", entry.file, entry.file.name));

    showNotice("");
    showSuccess("");
    if (mergeTwoBtn) {
      mergeTwoBtn.disabled = true;
      mergeTwoBtn.textContent = "Merging...";
    }
    if (mergeTwoPdfBtn) mergeTwoPdfBtn.disabled = true;
    if (mergeTwoJpgBtn) mergeTwoJpgBtn.disabled = true;

    try {
      const sheetPreviewDataUrl = await buildLocalSheetPreview(
        orderedEntries[0].previewUrl,
        orderedEntries[1].previewUrl
      );

      const response = await fetch(mergeUrl, {
        method: "POST",
        headers: csrfInput ? { "X-CSRFToken": csrfInput.value } : {},
        body: formData,
      });

      if (!response.ok) {
        let errMsg = "Failed to merge images.";
        try {
          const data = await response.json();
          if (data && data.error) errMsg = data.error;
        } catch (_) {}
        showNotice(errMsg);
        updatePdfToolbar();
        return;
      }

      const blob = await response.blob();
      const isJpg = outputFormat === "jpg";
      const mergedName = isJpg ? "front-back-1page.jpg" : "front-back-1page.pdf";
      const mime = isJpg ? "image/jpeg" : "application/pdf";
      const mergedFile = new File([blob], mergedName, { type: mime, lastModified: Date.now() });

      const selectedIds = new Set(selectedEntries.map((e) => e.id));
      const firstIdx = entries.findIndex((e) => selectedIds.has(e.id));

      selectedEntries.forEach((e) => {
        if (e.previewUrl) URL.revokeObjectURL(e.previewUrl);
      });

      const mergedEntry = {
        id: nextId++,
        file: mergedFile,
        originalFile: mergedFile,
        isImage: isJpg,
        isEdited: false,
        selected: false,
        pageCount: 1,
        pageEstimated: false,
        badgeText: "Up & Down · 1 sheet",
        previewUrl: URL.createObjectURL(blob),
        sheetPreviewUrl: sheetPreviewDataUrl || (isJpg ? URL.createObjectURL(blob) : null),
        editState: null,
      };

      const remaining = entries.filter((e) => !selectedIds.has(e.id));
      const insertAt = Math.max(0, Math.min(remaining.length, firstIdx));
      remaining.splice(insertAt, 0, mergedEntry);
      entries = remaining;
      mergeSwapped = false;

      syncInputFiles();
      renderFileList();
      showSuccess(`Merged both images (Up & Down) into ${mergedName} — 1 single A4 sheet!`);
      if (mergedEntry.sheetPreviewUrl) {
        openSheetPreview(mergedEntry.sheetPreviewUrl, mergedName);
      }
    } catch (_) {
      showNotice("Network error while merging images. Please try again.");
      updatePdfToolbar();
    } finally {
      if (mergeTwoPdfBtn) mergeTwoPdfBtn.disabled = false;
      if (mergeTwoJpgBtn) mergeTwoJpgBtn.disabled = false;
    }
  }

  async function convertSelectedImagesToPdf() {
    const pdfUrl = uploadForm ? uploadForm.dataset.pdfUrl : "";
    const selectedEntries = entries.filter((e) => e.isImage && e.selected);
    if (!selectedEntries.length) {
      showNotice("Please select at least one image checkbox first.");
      return;
    }
    if (!pdfUrl) {
      showNotice("PDF conversion endpoint is not available.");
      return;
    }

    const csrfInput = uploadForm.querySelector('input[name="csrfmiddlewaretoken"]');
    const formData = new FormData();
    selectedEntries.forEach((entry) => formData.append("images", entry.file, entry.file.name));

    showNotice("");
    showSuccess("");
    if (convertToPdfBtn) {
      convertToPdfBtn.disabled = true;
      convertToPdfBtn.textContent = "Converting to PDF...";
    }

    try {
      const response = await fetch(pdfUrl, {
        method: "POST",
        headers: csrfInput ? { "X-CSRFToken": csrfInput.value } : {},
        body: formData,
      });

      if (!response.ok) {
        let errMsg = "Failed to convert images to PDF.";
        try {
          const data = await response.json();
          if (data && data.error) errMsg = data.error;
        } catch (_) {}
        showNotice(errMsg);
        updatePdfToolbar();
        return;
      }

      const blob = await response.blob();
      const pageCount = parseInt(response.headers.get("X-Page-Count") || String(selectedEntries.length), 10);
      const pdfName = pageCount > 1 ? `combined-${pageCount}-pages.pdf` : "combined-image.pdf";
      const pdfFile = new File([blob], pdfName, { type: "application/pdf", lastModified: Date.now() });

      const selectedIds = new Set(selectedEntries.map((e) => e.id));
      const firstIdx = entries.findIndex((e) => selectedIds.has(e.id));

      selectedEntries.forEach((e) => {
        if (e.previewUrl) URL.revokeObjectURL(e.previewUrl);
      });

      const pdfEntry = {
        id: nextId++,
        file: pdfFile,
        originalFile: pdfFile,
        isImage: false,
        isEdited: false,
        selected: false,
        pageCount,
        pageEstimated: false,
        badgeText: null,
        previewUrl: URL.createObjectURL(blob),
        editState: null,
      };

      const remaining = entries.filter((e) => !selectedIds.has(e.id));
      const insertAt = Math.max(0, Math.min(remaining.length, firstIdx));
      remaining.splice(insertAt, 0, pdfEntry);
      entries = remaining;

      syncInputFiles();
      renderFileList();
      showSuccess(`Converted ${pageCount} image${pageCount === 1 ? "" : "s"} into ${pdfName} (${pageCount} page${pageCount === 1 ? "" : "s"}).`);
    } catch (_) {
      showNotice("Network error while converting images to PDF. Please try again.");
      updatePdfToolbar();
    }
  }

  if (selectAllImagesCb) {
    selectAllImagesCb.addEventListener("change", () => {
      const checked = selectAllImagesCb.checked;
      entries.forEach((e) => {
        if (e.isImage) e.selected = checked;
      });
      renderFileList();
    });
  }

  if (swapUpDownBtn) {
    swapUpDownBtn.addEventListener("click", () => {
      mergeSwapped = !mergeSwapped;
      renderFileList();
    });
  }

  if (mergeTwoBtn) {
    mergeTwoBtn.addEventListener("click", () => mergeSelectedTwoImages("pdf"));
  }

  if (mergeTwoPdfBtn) {
    mergeTwoPdfBtn.addEventListener("click", () => mergeSelectedTwoImages("pdf"));
  }

  if (mergeTwoJpgBtn) {
    mergeTwoJpgBtn.addEventListener("click", () => mergeSelectedTwoImages("jpg"));
  }

  if (convertToPdfBtn) {
    convertToPdfBtn.addEventListener("click", convertSelectedImagesToPdf);
  }

  if (uploadForm) {
    ["paper_size", "print_type", "sides", "copies", "scanning", "lamination", "binding"].forEach((name) => {
      const el = uploadForm.querySelector(`[name="${name}"]`);
      if (!el) return;
      el.addEventListener("change", updateEstimate);
      el.addEventListener("input", updateEstimate);
    });
  }

  function addFiles(picked) {
    if (!picked || !picked.length) return;
    const warnings = [];
    for (const file of picked) {
      if (entries.length >= MAX_FILES) {
        warnings.push(`Maximum ${MAX_FILES} files per order.`);
        break;
      }
      if (file.size > MAX_BYTES) {
        warnings.push(`${file.name} exceeds 15 MB limit.`);
        continue;
      }
      const isImage = isEditableImage(file);
      const newEntry = {
        id: nextId++,
        file,
        originalFile: file,
        isImage,
        isEdited: false,
        selected: false,
        pageCount: isImage ? 1 : 1,
        pageEstimated: !isImage,
        badgeText: null,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
        editState: null,
      };
      entries.push(newEntry);
      if (getExt(file.name) === ".pdf") {
        detectPdfPages(file).then(({ pages, estimated }) => {
          newEntry.pageCount = pages;
          newEntry.pageEstimated = estimated;
          renderFileList();
        });
      }
    }

    syncInputFiles();
    showNotice(warnings.join(" "));
    renderFileList();
  }

  input.addEventListener("change", () => {
    const picked = Array.from(input.files || []);
    addFiles(picked);
  });

  if (uploadZone) {
    ["dragenter", "dragover"].forEach((evt) => {
      uploadZone.addEventListener(evt, (e) => {
        e.preventDefault();
        uploadZone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      uploadZone.addEventListener(evt, (e) => {
        e.preventDefault();
        uploadZone.classList.remove("dragover");
      });
    });
    uploadZone.addEventListener("drop", (e) => {
      const dropped = e.dataTransfer ? Array.from(e.dataTransfer.files || []) : [];
      addFiles(dropped);
    });
  }

  const printAnimModal = document.getElementById("printAnimModal");
  const printAnimCard = printAnimModal ? printAnimModal.querySelector(".print-anim-card") : null;
  const printAnimStatus = document.getElementById("printAnimStatus");
  const printAnimSub = document.getElementById("printAnimSub");
  const printProgressFill = document.getElementById("printProgressFill");
  const animInvoiceMeta = document.getElementById("animInvoiceMeta");
  const animInvoiceTotal = document.getElementById("animInvoiceTotal");
  const submitOrderBtn = document.getElementById("submitOrderBtn");
  const submitBtnText = document.getElementById("submitBtnText");
  const uploadPageRoot = document.getElementById("uploadPageRoot");
  const submittedViewHost = document.getElementById("submittedViewHost");
  let isSubmittingOrder = false;

  function setAnimStep(stepNum) {
    if (!printAnimModal) return;
    printAnimModal.querySelectorAll(".print-step-dots span").forEach((el) => {
      const s = parseInt(el.dataset.step || "0", 10);
      el.classList.toggle("done", s < stepNum);
      el.classList.toggle("active", s === stepNum);
    });
  }

  function resetPrintAnim() {
    if (!printAnimModal || !printAnimCard) return;
    printAnimModal.classList.add("hidden");
    document.body.classList.remove("modal-open");
    printAnimCard.classList.remove("stage-enter", "stage-printing", "stage-invoice", "stage-expand");
    if (printProgressFill) printProgressFill.style.width = "0%";
    if (animInvoiceMeta) animInvoiceMeta.textContent = "Preparing bill...";
    if (animInvoiceTotal) animInvoiceTotal.textContent = "";
    setAnimStep(1);
  }

  function delayMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function runPrinterSubmitFlow() {
    if (isSubmittingOrder) return;
    isSubmittingOrder = true;

    if (submitOrderBtn) submitOrderBtn.disabled = true;
    if (submitBtnText) submitBtnText.textContent = "Submitting...";

    const typeEl = uploadForm.querySelector('[name="print_type"]');
    const wasTypeDisabled = Boolean(typeEl && typeEl.disabled);
    if (typeEl) typeEl.disabled = false;
    syncInputFiles();
    const formData = new FormData(uploadForm);
    if (typeEl && wasTypeDisabled) typeEl.disabled = true;

    // Fallback to standard submit if animation modal is missing
    if (!printAnimModal || !printAnimCard || typeof fetch !== "function") {
      uploadForm.submit();
      return;
    }

    // Start AJAX POST immediately in parallel with the 5.5s animation
    const submitPromise = fetch(uploadForm.getAttribute("action") || window.location.href, {
      method: "POST",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      body: formData,
    }).then(async (resp) => {
      const data = await resp.json().catch(() => null);
      return { ok: resp.ok && data && data.ok, status: resp.status, data };
    }).catch(() => ({ ok: false, networkError: true }));

    // Open animation modal
    printAnimCard.classList.remove("stage-enter", "stage-printing", "stage-invoice", "stage-expand");
    printAnimModal.classList.remove("hidden");
    document.body.classList.add("modal-open");

    // Stage 1 (0.0s - 1.2s): White paper enters printer
    if (printAnimStatus) printAnimStatus.textContent = "Preparing Your Print Order...";
    if (printAnimSub) printAnimSub.textContent = "Feeding documents into printer";
    if (printProgressFill) printProgressFill.style.width = "22%";
    setAnimStep(1);
    printAnimCard.classList.add("stage-enter");
    await delayMs(1200);

    // Stage 2 (1.2s - 3.2s): Printer blue light printing effect
    printAnimCard.classList.remove("stage-enter");
    printAnimCard.classList.add("stage-printing");
    if (printAnimStatus) printAnimStatus.textContent = "Processing...";
    if (printAnimSub) printAnimSub.textContent = "Printing & calculating your invoice";
    if (printProgressFill) printProgressFill.style.width = "62%";
    setAnimStep(2);
    await delayMs(2000);

    // Stage 3 (3.2s - 4.7s): Invoice comes out of printer
    printAnimCard.classList.remove("stage-printing");
    printAnimCard.classList.add("stage-invoice");
    if (printAnimStatus) printAnimStatus.textContent = "Generating Your Invoice...";
    if (printAnimSub) printAnimSub.textContent = "Almost ready!";
    if (printProgressFill) printProgressFill.style.width = "88%";
    setAnimStep(3);

    // Wait for both the 1.5s invoice-out animation and the server response
    const [result] = await Promise.all([submitPromise, delayMs(1500)]);

    if (!result.ok) {
      resetPrintAnim();
      isSubmittingOrder = false;
      if (submitOrderBtn) submitOrderBtn.disabled = false;
      if (submitBtnText) submitBtnText.textContent = "Submit Print Request";
      const errMsg = (result.data && result.data.error)
        ? result.data.error
        : "Could not submit your order. Please check your details and try again.";
      showNotice(errMsg);
      if (limitNoticeEl) limitNoticeEl.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    // Populate mini invoice sheet with real order details before expanding
    if (animInvoiceMeta && result.data) {
      animInvoiceMeta.textContent = `${result.data.invoice_no || ""} · #${result.data.order_code || ""}`;
    }
    if (animInvoiceTotal && result.data && result.data.total_amount) {
      animInvoiceTotal.textContent = `₹${result.data.total_amount}`;
    }

    // Stage 4 (4.7s - 5.5s): Invoice smoothly expands into final bill screen
    if (printAnimStatus) printAnimStatus.textContent = "Order Submitted Successfully!";
    if (printAnimSub) printAnimSub.textContent = `Order Code #${result.data.order_code}`;
    if (printProgressFill) printProgressFill.style.width = "100%";
    setAnimStep(4);
    printAnimCard.classList.add("stage-expand");
    await delayMs(800);

    // Reveal final invoice screen
    resetPrintAnim();
    if (uploadPageRoot) uploadPageRoot.classList.add("hidden");
    if (submittedViewHost && result.data && result.data.invoice_html) {
      submittedViewHost.innerHTML = result.data.invoice_html;
      submittedViewHost.classList.remove("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.location.reload();
    }
  }

  if (uploadForm) {
    uploadForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (isSubmittingOrder) return;
      if (!entries.length) {
        showNotice("Please select at least one file.");
        return;
      }
      if (typeof uploadForm.reportValidity === "function" && !uploadForm.reportValidity()) {
        return;
      }
      runPrinterSubmitFlow();
    });
  }

  // ---- Crop & Edit modal logic ----
  function getCanvasFilter(mode) {
    if (mode === "bw") return "grayscale(100%) contrast(1.15)";
    if (mode === "contrast") return "grayscale(100%) contrast(1.65) brightness(1.08)";
    return "none";
  }

  function fitCropStage() {
    if (!transformedCanvas.width || !transformedCanvas.height || !cropWorkspace) return;
    const dstW = transformedCanvas.width;
    const dstH = transformedCanvas.height;
    const wsRect = cropWorkspace.getBoundingClientRect();
    const maxW = Math.max(180, Math.min(700, wsRect.width - 32));
    const maxH = Math.max(180, Math.min(460, Math.round(window.innerHeight * 0.50)));
    const fit = Math.min(maxW / dstW, maxH / dstH);
    const displayW = Math.max(1, Math.round(dstW * fit));
    const displayH = Math.max(1, Math.round(dstH * fit));
    cropStage.style.width = `${displayW}px`;
    cropStage.style.height = `${displayH}px`;
  }

  function rebuildTransformedCanvas() {
    if (!activeImg) return;
    const natW = activeImg.naturalWidth;
    const natH = activeImg.naturalHeight;
    const swap = rotation === 90 || rotation === 270;
    const fullW = swap ? natH : natW;
    const fullH = swap ? natW : natH;

    // Cap extreme dimensions to keep mobile browsers fast while staying print-sharp
    const maxDim = 3200;
    const scale = Math.min(1, maxDim / Math.max(fullW, fullH));
    const dstW = Math.max(1, Math.round(fullW * scale));
    const dstH = Math.max(1, Math.round(fullH * scale));

    transformedCanvas.width = dstW;
    transformedCanvas.height = dstH;

    const ctx = transformedCanvas.getContext("2d");
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.filter = getCanvasFilter(filterMode);
    ctx.translate(dstW / 2, dstH / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    const drawW = natW * scale;
    const drawH = natH * scale;
    ctx.drawImage(activeImg, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Paint preview canvas at natural display scale
    cropCanvas.width = dstW;
    cropCanvas.height = dstH;
    const pCtx = cropCanvas.getContext("2d");
    pCtx.drawImage(transformedCanvas, 0, 0);

    fitCropStage();
    updateCropBoxUI();
  }

  function applyAspectToCrop(newRatio) {
    aspectRatio = newRatio;
    if (!transformedCanvas.width || !transformedCanvas.height || !aspectRatio) {
      updateCropBoxUI();
      return;
    }
    const imgRatio = transformedCanvas.width / transformedCanvas.height;
    // ratio in normalized [0..1] space: normW / normH = aspectRatio / imgRatio
    const targetNormRatio = aspectRatio / imgRatio;
    const cx = crop.x + crop.w / 2;
    const cy = crop.y + crop.h / 2;

    let w = crop.w;
    let h = w / targetNormRatio;
    if (h > crop.h) {
      h = crop.h;
      w = h * targetNormRatio;
    }
    if (w > 1) {
      w = 1;
      h = w / targetNormRatio;
    }
    if (h > 1) {
      h = 1;
      w = h * targetNormRatio;
    }
    crop = {
      x: Math.max(0, Math.min(1 - w, cx - w / 2)),
      y: Math.max(0, Math.min(1 - h, cy - h / 2)),
      w,
      h,
    };
    updateCropBoxUI();
  }

  function updateCropBoxUI() {
    if (!cropBox) return;
    cropBox.style.left = `${crop.x * 100}%`;
    cropBox.style.top = `${crop.y * 100}%`;
    cropBox.style.width = `${crop.w * 100}%`;
    cropBox.style.height = `${crop.h * 100}%`;

    const pxW = Math.max(1, Math.round(crop.w * transformedCanvas.width));
    const pxH = Math.max(1, Math.round(crop.h * transformedCanvas.height));
    cropMeta.textContent = `Output: ${pxW} × ${pxH} px`;
  }

  function setActiveChip(container, attr, value) {
    if (!container) return;
    container.querySelectorAll(".chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset[attr] === String(value));
    });
  }

  function openCropper(entry) {
    activeEntry = entry;
    cropTitle.textContent = `Edit · ${entry.file.name}`;
    const state = entry.editState || {
      rotation: 0,
      flipH: false,
      flipV: false,
      filterMode: "none",
      aspectRatio: null,
      crop: { x: 0, y: 0, w: 1, h: 1 },
    };
    rotation = state.rotation;
    flipH = state.flipH;
    flipV = state.flipV;
    filterMode = state.filterMode;
    aspectRatio = state.aspectRatio;
    crop = { ...state.crop };

    setActiveChip(aspectButtons, "ratio", aspectRatio === null ? "free" : aspectRatio);
    setActiveChip(filterButtons, "filter", filterMode);
    flipHBtn.classList.toggle("active", flipH);
    flipVBtn.classList.toggle("active", flipV);

    const readerUrl = URL.createObjectURL(entry.originalFile);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(readerUrl);
      activeImg = img;
      modal.classList.remove("hidden");
      document.body.classList.add("modal-open");
      rebuildTransformedCanvas();
    };
    img.onerror = () => {
      URL.revokeObjectURL(readerUrl);
      showNotice(`Could not open ${entry.file.name} for editing.`);
    };
    img.src = readerUrl;
  }

  function closeCropper() {
    modal.classList.add("hidden");
    document.body.classList.remove("modal-open");
    activeEntry = null;
    activeImg = null;
    dragState = null;
  }

  function resetEditor() {
    rotation = 0;
    flipH = false;
    flipV = false;
    filterMode = "none";
    aspectRatio = null;
    crop = { x: 0, y: 0, w: 1, h: 1 };
    setActiveChip(aspectButtons, "ratio", "free");
    setActiveChip(filterButtons, "filter", "none");
    flipHBtn.classList.remove("active");
    flipVBtn.classList.remove("active");
    rebuildTransformedCanvas();
  }

  function applyCrop() {
    if (!activeEntry || !transformedCanvas.width) return;

    const sx = Math.round(crop.x * transformedCanvas.width);
    const sy = Math.round(crop.y * transformedCanvas.height);
    const sw = Math.max(1, Math.min(transformedCanvas.width - sx, Math.round(crop.w * transformedCanvas.width)));
    const sh = Math.max(1, Math.min(transformedCanvas.height - sy, Math.round(crop.h * transformedCanvas.height)));

    const outCanvas = document.createElement("canvas");
    outCanvas.width = sw;
    outCanvas.height = sh;
    const outCtx = outCanvas.getContext("2d");
    outCtx.drawImage(transformedCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const ext = getExt(activeEntry.originalFile.name);
    let mime = "image/jpeg";
    if (ext === ".png") mime = "image/png";
    else if (ext === ".webp") mime = "image/webp";

    const entryRef = activeEntry;
    const savedState = {
      rotation,
      flipH,
      flipV,
      filterMode,
      aspectRatio,
      crop: { ...crop },
    };

    cropApplyBtn.disabled = true;
    cropApplyBtn.textContent = "Applying...";

    outCanvas.toBlob(
      (blob) => {
        cropApplyBtn.disabled = false;
        cropApplyBtn.textContent = "Apply crop";
        if (!blob) {
          showNotice("Failed to export edited image.");
          closeCropper();
          return;
        }
        if (blob.size > MAX_BYTES) {
          showNotice("Edited image is larger than 15 MB. Try cropping tighter or using JPG.");
          return;
        }
        const newFile = new File([blob], entryRef.originalFile.name, {
          type: mime,
          lastModified: Date.now(),
        });
        if (entryRef.previewUrl) URL.revokeObjectURL(entryRef.previewUrl);
        entryRef.file = newFile;
        entryRef.isEdited = true;
        entryRef.editState = savedState;
        entryRef.previewUrl = URL.createObjectURL(newFile);

        syncInputFiles();
        showNotice("");
        renderFileList();
        closeCropper();
      },
      mime,
      mime === "image/png" ? undefined : 0.92
    );
  }

  // Pointer drag & resize handling on the crop box
  if (cropBox) {
    cropBox.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const rect = cropCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const handle = e.target.dataset.handle || "move";
      cropBox.setPointerCapture(e.pointerId);
      dragState = {
        pointerId: e.pointerId,
        handle,
        startX: e.clientX,
        startY: e.clientY,
        startCrop: { ...crop },
        rect,
      };
    });

    cropBox.addEventListener("pointermove", (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const { handle, startX, startY, startCrop, rect } = dragState;
      const dx = (e.clientX - startX) / rect.width;
      const dy = (e.clientY - startY) / rect.height;
      const minW = Math.min(0.08, startCrop.w);
      const minH = Math.min(0.08, startCrop.h);

      let { x, y, w, h } = startCrop;

      if (handle === "move") {
        x = Math.max(0, Math.min(1 - w, x + dx));
        y = Math.max(0, Math.min(1 - h, y + dy));
      } else {
        let left = x;
        let top = y;
        let right = x + w;
        let bottom = y + h;

        if (handle.includes("w")) left = Math.max(0, Math.min(right - minW, left + dx));
        if (handle.includes("e")) right = Math.min(1, Math.max(left + minW, right + dx));
        if (handle.includes("n")) top = Math.max(0, Math.min(bottom - minH, top + dy));
        if (handle.includes("s")) bottom = Math.min(1, Math.max(top + minH, bottom + dy));

        w = right - left;
        h = bottom - top;

        if (aspectRatio) {
          const imgRatio = transformedCanvas.width / transformedCanvas.height;
          const targetNormRatio = aspectRatio / imgRatio;
          if (handle === "n" || handle === "s") {
            w = h * targetNormRatio;
            const cx = (left + right) / 2;
            left = cx - w / 2;
            if (left < 0) left = 0;
            if (left + w > 1) {
              left = Math.max(0, 1 - w);
              if (w > 1) {
                w = 1;
                h = w / targetNormRatio;
                if (handle === "n") top = bottom - h;
              }
            }
          } else {
            h = w / targetNormRatio;
            if (handle.includes("n")) {
              top = bottom - h;
              if (top < 0) {
                top = 0;
                h = bottom;
                w = h * targetNormRatio;
                if (handle.includes("w")) left = right - w;
              }
            } else {
              if (top + h > 1) {
                h = 1 - top;
                w = h * targetNormRatio;
                if (handle.includes("w")) left = right - w;
              }
            }
            if (left < 0) {
              left = 0;
              w = right;
              h = w / targetNormRatio;
            }
            if (left + w > 1) {
              w = 1 - left;
              h = w / targetNormRatio;
            }
          }
        }
        x = left;
        y = top;
      }

      crop = {
        x: Math.max(0, Math.min(1 - w, x)),
        y: Math.max(0, Math.min(1 - h, y)),
        w: Math.max(0.02, Math.min(1, w)),
        h: Math.max(0.02, Math.min(1, h)),
      };
      updateCropBoxUI();
    });

    const endDrag = (e) => {
      if (dragState && e.pointerId === dragState.pointerId) {
        dragState = null;
      }
    };
    cropBox.addEventListener("pointerup", endDrag);
    cropBox.addEventListener("pointercancel", endDrag);
  }

  // Modal controls wiring
  if (modal) {
    cropCloseBtn.addEventListener("click", closeCropper);
    cropCancelBtn.addEventListener("click", closeCropper);
    cropResetBtn.addEventListener("click", resetEditor);
    cropApplyBtn.addEventListener("click", applyCrop);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeCropper();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!modal.classList.contains("hidden")) closeCropper();
        if (sheetPreviewModal && !sheetPreviewModal.classList.contains("hidden")) closeSheetPreview();
      }
    });

    window.addEventListener("resize", () => {
      if (!modal.classList.contains("hidden")) fitCropStage();
    });

    rotateLeftBtn.addEventListener("click", () => {
      rotation = (rotation + 270) % 360;
      crop = { x: 0, y: 0, w: 1, h: 1 };
      rebuildTransformedCanvas();
      if (aspectRatio) applyAspectToCrop(aspectRatio);
    });

    rotateRightBtn.addEventListener("click", () => {
      rotation = (rotation + 90) % 360;
      crop = { x: 0, y: 0, w: 1, h: 1 };
      rebuildTransformedCanvas();
      if (aspectRatio) applyAspectToCrop(aspectRatio);
    });

    flipHBtn.addEventListener("click", () => {
      flipH = !flipH;
      flipHBtn.classList.toggle("active", flipH);
      rebuildTransformedCanvas();
    });

    flipVBtn.addEventListener("click", () => {
      flipV = !flipV;
      flipVBtn.classList.toggle("active", flipV);
      rebuildTransformedCanvas();
    });

    aspectButtons.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      const val = btn.dataset.ratio;
      setActiveChip(aspectButtons, "ratio", val);
      if (val === "free") {
        aspectRatio = null;
        updateCropBoxUI();
      } else {
        applyAspectToCrop(parseFloat(val));
      }
    });

    filterButtons.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      filterMode = btn.dataset.filter;
      setActiveChip(filterButtons, "filter", filterMode);
      rebuildTransformedCanvas();
    });
  }
});
