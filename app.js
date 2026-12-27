/* ==========================================================================
   Dhaval Soni — Interactive Canvas Portfolio Engine
   Faithful reproduction of all interactions & animations from dhval.mp4:
   - Dotted canvas zoom-out/pan/zoom-in transitions between artboards
   - Interactive Canvas Overview mode (100% / Esc)
   - Typewriter + acid-lime selection highlight + collaborator cursor tags
   - Draggable 8-handle hero portrait resizer with live W × H pill
   - Global dynamic Figma bounding box hover inspector
   - Connected SVG bezier node-graph process flow with traveling signal dot
   - Footer giant letter proximity lime spotlight
   - Live Gujarat (IST) clock, click-to-copy email, lightbox, printable resume
   ========================================================================== */

(() => {
  const DATA = window.PORTFOLIO_DATA;
  const appRoot = document.getElementById("app-root");
  const viewportShell = document.getElementById("viewport-shell");
  const header = document.getElementById("site-header");
  const overviewLayer = document.getElementById("canvas-overview");
  const overviewTrack = document.getElementById("overview-track");
  const tbZoom = document.getElementById("tb-zoom");
  const tbZoomLabel = document.getElementById("tb-zoom-label");
  const inspectToggle = document.getElementById("inspect-toggle");
  const hoverInspector = document.getElementById("hover-inspector");
  const inspLabel = document.getElementById("insp-label");
  const inspDims = document.getElementById("insp-dims");
  const toastEl = document.getElementById("toast");

  const panStage = document.getElementById("pan-stage");
  const panTrack = document.getElementById("pan-track");
  const ARTBOARD_ORDER = ["home", "work", "about", "journal", "contact"];
  let currentRoute = "home";
  let overviewOpen = false;
  let inspectEnabled = true;
  let activeWorkFilter = "All";
  let workViewMode = "grid";
  let activeJournalFilter = "All";
  let typewriterTimer = null;
  let portraitCommentTimer = null;
  let activeLightboxIdx = 0;
  let transitionBusy = false;
  let inspectedEl = null;
  let adminState = {
    authed: false,
    token: sessionStorage.getItem("dhaval_admin_token") || "",
    tab: "dashboard",
    visits: [],
    enquiries: [],
    events: [],
    emails: [],
    unsub: null,
    selectedDay: null,
    calMonth: { y: new Date().getFullYear(), m: new Date().getMonth() },
    error: "",
  };

  /* ---------------- Utilities ---------------- */
  const escHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function copyText(text, label = "Copied!") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(label)).catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(label);
  }

  /* ---------------- Live Gujarat (IST) Clock ---------------- */
  function getGujaratTime() {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: DATA.profile.timezone,
      }).format(new Date());
    } catch {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
  }

  function updateClocks() {
    const t = `${getGujaratTime()} in ${DATA.profile.cityLabel}`;
    const fc = document.getElementById("footer-clock");
    if (fc) fc.textContent = t;
    const cc = document.getElementById("contact-clock");
    if (cc) cc.textContent = t;
  }

  /* ---------------- Giant Footer Letter Spotlight ---------------- */
  function initFooterSpotlight() {
    const wrap = document.getElementById("footer-giant-wrap");
    const target = document.getElementById("footer-giant-name");
    if (!wrap || !target) return;
    target.innerHTML = DATA.profile.name
      .split("")
      .map((ch) =>
        ch === " "
          ? `<span class="fg-char space" aria-hidden="true"></span>`
          : `<span class="fg-char">${escHtml(ch)}</span>`
      )
      .join("");

    const chars = Array.from(target.querySelectorAll(".fg-char:not(.space)"));

    wrap.addEventListener("pointermove", (e) => {
      const mouseX = e.clientX;
      chars.forEach((ch) => {
        const rect = ch.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const dist = Math.abs(mouseX - cx);
        const radius = Math.max(150, window.innerWidth * 0.14);
        const t = Math.max(0, 1 - dist / radius);
        const smooth = t * t * (3 - 2 * t);
        if (smooth > 0.02) {
          const r = Math.round(38 + (212 - 38) * smooth);
          const g = Math.round(38 + (255 - 38) * smooth);
          const b = Math.round(36 + (56 - 36) * smooth);
          ch.style.color = `rgb(${r},${g},${b})`;
          ch.style.transform = `translateY(${(-18 * smooth).toFixed(1)}px)`;
        } else {
          ch.style.color = "#262624";
          ch.style.transform = "translateY(0)";
        }
      });
    });

    wrap.addEventListener("pointerleave", () => {
      chars.forEach((ch) => {
        ch.style.color = "#262624";
        ch.style.transform = "translateY(0)";
      });
    });
  }

  /* ---------------- Sticky Header ---------------- */
  window.addEventListener("scroll", () => {
    header.classList.toggle("scrolled", window.scrollY > 24);
    hideInspector();
  }, { passive: true });

  /* ---------------- Global Figma Hover Bounding Box Inspector ---------------- */
  function hideInspector() {
    inspectedEl = null;
    hoverInspector.classList.remove("visible");
  }

  function updateInspectorRect() {
    if (!inspectEnabled || !inspectedEl || overviewOpen) {
      hideInspector();
      return;
    }
    const r = inspectedEl.getBoundingClientRect();
    if (r.width < 20 || r.height < 20 || r.bottom < 0 || r.top > window.innerHeight) {
      hideInspector();
      return;
    }
    hoverInspector.style.left = `${r.left - 2}px`;
    hoverInspector.style.top = `${r.top - 2}px`;
    hoverInspector.style.width = `${r.width + 4}px`;
    hoverInspector.style.height = `${r.height + 4}px`;
    inspLabel.textContent = `# ${inspectedEl.dataset.inspect || "Frame"}`;
    inspDims.textContent = `${Math.round(r.width)} × ${Math.round(r.height)}`;
    hoverInspector.classList.add("visible");
  }

  document.addEventListener("pointermove", (e) => {
    if (!inspectEnabled || overviewOpen || window.innerWidth < 780) {
      if (inspectedEl) hideInspector();
      return;
    }
    const hit = e.target.closest("[data-inspect]");
    if (!hit) {
      if (inspectedEl) hideInspector();
      return;
    }
    if (hit !== inspectedEl) {
      inspectedEl = hit;
    }
    updateInspectorRect();
  }, { passive: true });

  inspectToggle?.addEventListener("click", () => {
    inspectEnabled = !inspectEnabled;
    inspectToggle.classList.toggle("active", inspectEnabled);
    if (!inspectEnabled) hideInspector();
    showToast(inspectEnabled ? "Figma Inspect ON" : "Figma Inspect OFF");
  });
  inspectToggle?.classList.add("active");

  /* ---------------- Scroll Reveal & Redline Crosshair Observer ---------------- */
  let observer = null;
  function revealAboveFold() {
    const vh = window.innerHeight || 900;
    appRoot.querySelectorAll(".reveal:not(.in-view), .redline-wrap:not(.in-view)").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.96) {
        el.classList.add("in-view");
        if (observer) observer.unobserve(el);
      }
    });
  }

  function initReveals() {
    if (observer) observer.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("in-view");
            if (en.target.classList.contains("process-node")) {
              const idx = Number(en.target.dataset.nodeIdx || 0);
              const wire = document.getElementById(`wire-${idx - 1}`);
              if (wire) wire.classList.add("drawn");
              document.querySelectorAll(".process-node").forEach((n) => n.classList.remove("active"));
              en.target.classList.add("active");
            }
            observer.unobserve(en.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -20px 0px" }
    );
    appRoot.querySelectorAll(".reveal, .redline-wrap, .process-node").forEach((el) => observer.observe(el));
    const fr = document.querySelector("#site-footer .redline-wrap");
    if (fr) observer.observe(fr);
    requestAnimationFrame(revealAboveFold);
  }

  window.addEventListener("scroll", revealAboveFold, { passive: true });

  /* ---------------- Reusable Project Cover Renderer ---------------- */
  function renderCodeScanCover() {
    return `
      <div class="codescan-mock" aria-label="CodeScan AI dashboard preview">
        <aside class="cs-sidebar">
          <div class="cs-brand"><span class="cs-brand-dot"></span>CodeScan</div>
          <div class="cs-nav-item active">Review</div>
          <div class="cs-nav-item">History</div>
          <div class="cs-nav-item">Projects</div>
          <div class="cs-nav-item">Summary</div>
          <div class="cs-nav-item">Admin</div>
        </aside>
        <div class="cs-main">
          <div>
            <div class="cs-top-note">Automated analysis &middot; PHP + SQLite</div>
            <h4 class="cs-title">2 issues spotted, <span>ready to optimize.</span></h4>
          </div>
          <div class="cs-code-box">
            <div><span style="color:#7FD39B">function</span> calcTotal(items) {</div>
            <span class="cs-line-warn">  let unused = 0; // dead variable</span>
            <div>  <span class="cs-line-ok">return items.reduce((a, b) =&gt; a + b.price, 0);</span></div>
            <div>}</div>
          </div>
          <div class="cs-cards">
            <div class="cs-stat-card primary"><small>Score</small><strong>94 / 100</strong></div>
            <div class="cs-stat-card"><small>Languages</small><strong>Py · JS · C</strong></div>
            <div class="cs-stat-card"><small>Status</small><strong>Clean</strong></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderProjectCard(p, showLayer = true) {
    const inspectAttr = showLayer ? `data-inspect="${escHtml(p.layer)}"` : "";
    const coverHtml =
      p.customCover === "codescan"
        ? renderCodeScanCover()
        : `<img src="${escHtml(p.heroImage)}" alt="${escHtml(p.title)} project showcase" loading="lazy" />`;
    const liveBadge = p.liveUrl ? `<span class="cover-pill-live"><span class="dot-live"></span>LIVE</span>` : "";

    return `
      <button type="button" class="project-card reveal" data-route="work/${escHtml(p.slug)}">
        <div class="project-cover theme-${escHtml(p.cardTheme)}" ${inspectAttr}>
          ${liveBadge}
          ${coverHtml}
        </div>
        <div class="project-meta">
          <h3 class="project-title">${escHtml(p.title)}</h3>
          <span class="project-tag-right">${escHtml(p.category)} &middot; ${escHtml(p.year)}</span>
        </div>
        <p class="project-desc">${escHtml(p.tagline)}</p>
      </button>
    `;
  }

  /* ---------------- HOME View ---------------- */
  function renderHome() {
    const featured = DATA.projects.filter((p) => p.featured);
    const homeJournal = DATA.journal.slice(0, 3);

    return `
      <!-- HERO -->
      <section class="hero-section">
        <div class="container hero-grid">
          <div class="hero-left">
            <div class="availability-pill">
              <span class="dot-live"></span>
              <span>${escHtml(DATA.profile.availability)}</span>
            </div>

            <div class="hero-headline-wrap">
              <div class="redline-wrap redline-block in-view">
                <h1 class="hero-headline">
                  <span class="hero-line-muted">Hello, I am</span>
                  <span class="hero-line-ink">${escHtml(DATA.profile.name)},</span>
                  <span class="hero-line-role">
                    <span class="role-type-box" id="role-type-box">a UI/UX Designer</span><span class="type-caret"></span>
                    <span class="collab-cursor" id="hero-cursor" style="left: 100%; top: 44%;">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="#0A0A0A" stroke="#fff" stroke-width="1.5">
                        <path d="M5 3l14 7.5-6.2 1.8L10.5 19z"/>
                      </svg>
                      <span class="collab-tag lime">UI &middot; Live</span>
                    </span>
                  </span>
                </h1>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
            </div>

            <p class="hero-sub">${escHtml(DATA.profile.heroSub)}</p>

            <div class="hero-ctas">
              <a href="#/work" class="btn-dark" data-route="work">View my work</a>
              <a href="#/contact" class="btn-light" data-route="contact">Say hello</a>
            </div>

            <div class="trust-strip">
              <span class="trust-label">Certified &amp; reached globally</span>
              <div class="trust-items">
                ${DATA.profile.trustChips.map((c) => `<span>${escHtml(c)}</span>`).join("")}
              </div>
            </div>
          </div>

          <div class="hero-portrait-stage">
            <div class="resizable-frame" id="hero-resizable">
              <span class="rf-layer-name"># dhaval-portrait.jpg</span>
              <img src="assets/dhaval-portrait.jpg" alt="Portrait of Dhaval Soni" />

              <span class="rf-handle tl" data-h="tl"></span>
              <span class="rf-handle tm" data-h="tm"></span>
              <span class="rf-handle tr" data-h="tr"></span>
              <span class="rf-handle ml" data-h="ml"></span>
              <span class="rf-handle mr" data-h="mr"></span>
              <span class="rf-handle bl" data-h="bl"></span>
              <span class="rf-handle bm" data-h="bm"></span>
              <span class="rf-handle br" data-h="br"></span>

              <div class="portrait-comment-bubble" id="pcb">
                <div class="pcb-author">Dev &middot; Mode</div>
                <div class="pcb-text" id="pcb-text">${escHtml(DATA.profile.portraitComments[0])}</div>
              </div>

              <span class="collab-cursor portrait-cursor" id="portrait-cursor">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="#0A0A0A" stroke="#fff" stroke-width="1.5">
                  <path d="M5 3l14 7.5-6.2 1.8L10.5 19z"/>
                </svg>
                <span class="collab-tag black">Dev &middot; Mode</span>
              </span>

              <span class="rf-dims" id="rf-dims">450 &times; 560</span>
              <span class="rf-hint">Drag a handle to resize me</span>
            </div>
          </div>
        </div>
      </section>

      <!-- SELECTED WORKS -->
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div class="redline-wrap reveal">
              <h2 class="section-title">Selected works</h2>
              <span class="redline-v" aria-hidden="true"></span>
              <span class="redline-h" aria-hidden="true"></span>
            </div>
            <a href="#/work" class="btn-light" data-route="work">All works</a>
          </div>
          <div class="works-grid">
            ${featured.map((p) => renderProjectCard(p)).join("")}
          </div>
        </div>
      </section>

      <!-- ABOUT POLAROID PREVIEW -->
      <section class="section">
        <div class="container about-strip">
          <div class="polaroid-card reveal" data-route="about" data-inspect="About / Polaroid">
            <div class="polaroid-photo-wrap">
              <img src="assets/dhaval-portrait.jpg" alt="Dhaval Soni polaroid portrait" loading="lazy" />
            </div>
            <div class="polaroid-caption">
              <strong>${escHtml(DATA.profile.name)}</strong>
              <span>UI/UX Designer &amp; Full-Stack Developer</span>
            </div>
          </div>
          <div class="reveal">
            <p class="editorial-lead">
              From rough sketch to live URL, I build digital products that stay
              sharp on screen, feel intuitive in the hand, and solve real problems.
            </p>
            <div class="trust-strip" style="margin-bottom: 30px;">
              <span class="trust-label">Reaching users across 26+ countries</span>
              <div class="trust-items">
                <span>PromptAI</span>
                <span>Bill Lense</span>
                <span>CodeScan AI</span>
                <span>Crafty Hands</span>
              </div>
            </div>
            <a href="#/about" class="btn-dark" data-route="about">More about me</a>
          </div>
        </div>
      </section>

      <!-- SERVICES (Full-bleed Hover Morph!) -->
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="redline-wrap reveal">
                <h2 class="section-title">What I can help you with</h2>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <p class="section-subtitle">
                From early research to polished UI and deployed code — every stage handled with clarity and craft.
              </p>
            </div>
          </div>
          <div class="services-grid">
            ${DATA.services
              .map(
                (s) => `
              <article class="service-card reveal" data-inspect="${escHtml(s.layer)}" data-route="contact">
                <div class="service-media">
                  <img src="${escHtml(s.image)}" alt="${escHtml(s.title)}" loading="lazy" />
                  <div class="service-scrim"></div>
                </div>
                <div class="service-content">
                  <h3>${escHtml(s.title)}</h3>
                  <p>${escHtml(s.desc)}</p>
                  <span class="service-pill">${escHtml(s.timeline)}</span>
                </div>
              </article>
            `
              )
              .join("")}
          </div>
        </div>
      </section>

      <!-- PROCESS NODE GRAPH -->
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="redline-wrap reveal">
                <h2 class="section-title">How I shape every project</h2>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <p class="section-subtitle">
                A clear path from rough thought to live launch, wired like an interactive prototype. Click any node.
              </p>
            </div>
          </div>

          <div class="node-graph-wrap" id="node-graph-wrap">
            <svg class="node-svg-overlay" id="node-svg"></svg>
            ${DATA.processNodes
              .map(
                (n, i) => `
              <div class="process-node ${n.position} reveal ${i === 0 ? "active" : ""}" data-node-idx="${i}" data-inspect="Process / ${escHtml(n.tag)}">
                <div class="pn-text">
                  <span class="pn-eyebrow">${escHtml(n.num)} / ${escHtml(n.tag)}</span>
                  <div>
                    <h3>${escHtml(n.title)}</h3>
                    <p>${escHtml(n.desc)}</p>
                  </div>
                </div>
                <div class="pn-media">
                  <img src="${escHtml(n.image)}" alt="${escHtml(n.title)}" loading="lazy" />
                </div>
              </div>
            `
              )
              .join("")}
          </div>

          <div class="bean-card reveal">
            <div class="bean-text">
              <span class="pn-eyebrow">05 / BONUS</span>
              <h3>&ldquo;Scrolled this far? Nice!&rdquo;</h3>
              <p>Mr. Bean approves. Now let&apos;s build something good together.</p>
            </div>
            <div class="bean-media">
              <img src="assets/mr-bean.png" alt="Mr. Bean giving a thumbs up" loading="lazy" />
            </div>
          </div>
        </div>
      </section>

      <!-- COMMENTS / DESIGN NOTES IN DOTTED CANVAS -->
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="redline-wrap reveal">
                <h2 class="section-title">Notes left on my craft</h2>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <p class="section-subtitle">
                The principles I pin to every canvas before shipping a screen or backend.
              </p>
            </div>
          </div>

          <div class="comments-canvas reveal">
            ${DATA.designNotes
              .map(
                (c) => `
              <div class="comment-card" data-inspect="${escHtml(c.layer)}">
                <span class="comment-pin ${escHtml(c.accent)}">${escHtml(c.initials)}</span>
                <p class="comment-quote">${escHtml(c.quote)}</p>
                <div class="comment-author">
                  <strong>${escHtml(c.title)}</strong>
                  <span>${escHtml(c.sub)}</span>
                </div>
                <span class="comment-cursor-badge">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="#0A0A0A" stroke="#fff" stroke-width="1.5">
                    <path d="M5 3l14 7.5-6.2 1.8L10.5 19z"/>
                  </svg>
                  <span class="collab-tag ${escHtml(c.accent)}">${escHtml(c.tagName)}</span>
                </span>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      </section>

      <!-- JOURNAL PREVIEW -->
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="redline-wrap reveal">
                <h2 class="section-title">Thoughts on design and craft</h2>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <p class="section-subtitle">
                Notes from shipping real apps, refining interfaces, and working with AI models.
              </p>
            </div>
            <a href="#/journal" class="btn-light" data-route="journal">All articles</a>
          </div>

          <div class="journal-grid">
            ${homeJournal
              .map(
                (j) => `
              <button type="button" class="journal-card reveal" data-route="journal/${escHtml(j.slug)}">
                <div class="journal-thumb" data-inspect="${escHtml(j.layer)}">
                  <img src="${escHtml(j.image)}" alt="${escHtml(j.title)}" loading="lazy" />
                </div>
                <div class="journal-info-row">
                  <span class="mini-tag">${escHtml(j.tag)}</span>
                  <span>${escHtml(j.date)}</span>
                  <span>${escHtml(j.readTime)}</span>
                </div>
                <h3>${escHtml(j.title)}</h3>
                <p>${escHtml(j.excerpt)}</p>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  /* ---------------- ALL WORKS View ---------------- */
  function renderWork() {
    const counts = {
      All: DATA.projects.length,
      "Web app": DATA.projects.filter((p) => p.tags.includes("Web app")).length,
      "Mobile app": DATA.projects.filter((p) => p.tags.includes("Mobile app")).length,
      "UI/UX": DATA.projects.filter((p) => p.tags.includes("UI/UX")).length,
      AI: DATA.projects.filter((p) => p.tags.includes("AI")).length,
      Graphic: DATA.graphicDesigns.length,
    };

    const categories = Object.keys(counts);
    const isGraphicOnly = activeWorkFilter === "Graphic";
    const filteredProjects =
      activeWorkFilter === "All"
        ? DATA.projects
        : DATA.projects.filter((p) => p.tags.includes(activeWorkFilter));

    return `
      <section class="section" style="padding-top: clamp(32px, 5vw, 60px);">
        <div class="container">
          <div class="redline-wrap in-view" style="margin-bottom: 18px;">
            <h1 class="page-title">All works<span class="page-count">${String(DATA.projects.length).padStart(2, "0")}</span></h1>
            <span class="redline-v" aria-hidden="true"></span>
            <span class="redline-h" aria-hidden="true"></span>
          </div>
          <p class="section-subtitle" style="max-width: 560px; margin-bottom: 36px;">
            Full-stack AI platforms, offline-first Android apps, clean UI/UX systems, and 15 graphic campaign posters.
          </p>

          <div class="filter-bar">
            <div class="filter-pills">
              ${categories
                .map(
                  (c) => `
                <button type="button" class="filter-pill ${activeWorkFilter === c ? "active" : ""}" data-work-filter="${escHtml(c)}">
                  ${escHtml(c)} <span>${counts[c]}</span>
                </button>
              `
                )
                .join("")}
            </div>
            ${
              !isGraphicOnly
                ? `
              <div class="view-toggle" role="tablist" aria-label="View layout">
                <button type="button" class="${workViewMode === "grid" ? "active" : ""}" data-view-mode="grid">Grid</button>
                <button type="button" class="${workViewMode === "list" ? "active" : ""}" data-view-mode="list">List</button>
              </div>
            `
                : ""
            }
          </div>

          ${
            isGraphicOnly
              ? renderGraphicGallery()
              : workViewMode === "grid"
              ? `<div class="works-grid">${filteredProjects.map((p) => renderProjectCard(p)).join("")}</div>`
              : `<div class="works-list">
                  ${filteredProjects
                    .map(
                      (p, i) => `
                    <div class="work-list-row" data-route="work/${escHtml(p.slug)}">
                      <span class="wl-num">${String(i + 1).padStart(2, "0")}</span>
                      <h3>${escHtml(p.title)}</h3>
                      <p>${escHtml(p.tagline)}</p>
                      <span class="wl-tag">${escHtml(p.category)} &middot; ${escHtml(p.year)} &rarr;</span>
                    </div>
                  `
                    )
                    .join("")}
                </div>`
          }

          ${
            activeWorkFilter === "All"
              ? `
            <div style="margin-top: 96px;">
              <div class="section-head">
                <div>
                  <div class="redline-wrap reveal">
                    <h2 class="section-title">Graphic &amp; Brand Lab</h2>
                    <span class="redline-v" aria-hidden="true"></span>
                    <span class="redline-h" aria-hidden="true"></span>
                  </div>
                  <p class="section-subtitle">
                    15 promotional posters, ad concepts, and social creatives — click any poster to inspect full size.
                  </p>
                </div>
              </div>
              ${renderGraphicGallery()}
            </div>
          `
              : ""
          }
        </div>
      </section>
    `;
  }

  function renderGraphicGallery() {
    return `
      <div class="graphic-grid">
        ${DATA.graphicDesigns
          .map(
            (g, i) => `
          <button type="button" class="graphic-card reveal" data-graphic-idx="${i}">
            <div class="graphic-thumb" data-inspect="Poster / ${escHtml(String(i + 1).padStart(2, "0"))}">
              <img src="${escHtml(g.src)}" alt="${escHtml(g.title)}" loading="lazy" />
            </div>
            <h4>${escHtml(g.title)}</h4>
            <p>${escHtml(g.desc)}</p>
          </button>
        `
          )
          .join("")}
      </div>
    `;
  }

  /* ---------------- CASE STUDY View ---------------- */
  function renderCaseStudy(slug) {
    const idx = DATA.projects.findIndex((p) => p.slug === slug);
    const p = DATA.projects[idx >= 0 ? idx : 0];
    const next = DATA.projects[(idx + 1) % DATA.projects.length];
    const containHero = p.slug === "summariq" || p.slug === "cake-shop";

    return `
      <section class="section" style="padding-top: clamp(24px, 4vw, 48px);">
        <div class="container">
          <button type="button" class="back-link" data-route="work">&larr; All works</button>

          <div class="redline-wrap in-view">
            <h1 class="page-title" style="font-size: clamp(50px, 8vw, 108px);">${escHtml(p.title)}</h1>
            <span class="redline-v" aria-hidden="true"></span>
            <span class="redline-h" aria-hidden="true"></span>
          </div>
          <p class="section-subtitle" style="max-width: 620px; font-size: 18px;">${escHtml(p.tagline)}</p>

          <div class="cs-action-row">
            ${p.liveUrl ? `<a href="${escHtml(p.liveUrl)}" target="_blank" rel="noopener noreferrer" class="btn-lime">Open Live App &nearr;</a>` : ""}
            ${p.githubUrl ? `<a href="${escHtml(p.githubUrl)}" target="_blank" rel="noopener noreferrer" class="btn-dark">View GitHub Repo &nearr;</a>` : ""}
            ${p.driveUrl ? `<a href="${escHtml(p.driveUrl)}" target="_blank" rel="noopener noreferrer" class="btn-light">Project File / Deck &nearr;</a>` : ""}
          </div>

          <div class="case-meta-grid">
            <div><small>Client / Type</small><strong>${escHtml(p.client)}</strong></div>
            <div><small>Role</small><strong>${escHtml(p.role)}</strong></div>
            <div><small>Category</small><strong>${escHtml(p.category)}</strong></div>
            <div><small>Year</small><strong>${escHtml(p.year)}</strong></div>
            <div><small>Timeline</small><strong>${escHtml(p.duration)}</strong></div>
          </div>

          <div class="case-hero-frame theme-${escHtml(p.cardTheme)} ${containHero ? "contain-pad" : ""} reveal" data-inspect="${escHtml(p.layer)} / Hero">
            ${p.customCover === "codescan" ? renderCodeScanCover() : `<img src="${escHtml(p.heroImage)}" alt="${escHtml(p.title)} showcase" />`}
          </div>

          <div class="case-split-section reveal">
            <div class="case-kicker">Overview</div>
            <div>
              <h2 class="case-lead">${escHtml(p.overviewLead)}</h2>
              <p class="case-body-p"><strong>The challenge:</strong> ${escHtml(p.challenge)}</p>
              ${
                p.highlights && p.highlights.length
                  ? `<div class="case-highlights-grid">
                      ${p.highlights
                        .map(
                          (h) => `
                        <div class="ch-item">
                          <h4>${escHtml(h.title)}</h4>
                          <p>${escHtml(h.desc)}</p>
                        </div>
                      `
                        )
                        .join("")}
                    </div>`
                  : ""
              }
            </div>
          </div>

          ${
            p.gallery && p.gallery.length
              ? `
            <div class="case-gallery-grid reveal">
              ${p.gallery
                .map(
                  (g, gi) => `
                <div class="case-gallery-item" data-inspect="${escHtml(p.title)} / Screen ${gi + 1}">
                  <img src="${escHtml(g.src)}" alt="${escHtml(g.label)}" loading="lazy" />
                  <span># ${escHtml(g.label)}</span>
                </div>
              `
                )
                .join("")}
            </div>
          `
              : ""
          }

          <div class="case-split-section reveal">
            <div class="case-kicker">The approach</div>
            <div>
              <p class="case-body-p" style="font-size: 18px; color: var(--ink);">${escHtml(p.approach)}</p>
              <div class="case-steps-grid">
                ${p.steps
                  .map(
                    (s) => `
                  <div class="case-step">
                    <h4>${escHtml(s.title)}</h4>
                    <p>${escHtml(s.desc)}</p>
                  </div>
                `
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <div class="case-split-banner reveal">
            <div class="csb-left" style="background:${escHtml(p.splitColor)};">
              <div class="csb-left-stack">
                ${p.stack.map((t) => `<span class="csb-chip"># ${escHtml(t)}</span>`).join("")}
              </div>
            </div>
            <div class="csb-right">${escHtml(p.splitHeadline)}</div>
          </div>

          <div class="case-kicker" style="margin-bottom: 18px;">The result</div>
          <div class="metrics-row reveal">
            ${p.metrics
              .map(
                (m) => `
              <div class="metric-tile ${m.accent ? "accent" : ""}" data-inspect="Metric / ${escHtml(m.value)}">
                <strong>${escHtml(m.value)}</strong>
                <span>${escHtml(m.label)}</span>
              </div>
            `
              )
              .join("")}
          </div>

          <div class="case-quote reveal">
            <p>&ldquo;${escHtml(p.noteQuote)}&rdquo;</p>
            <span>${escHtml(p.noteBy)}</span>
          </div>

          <button type="button" class="next-project-banner reveal" style="width: 100%; text-align: left;" data-route="work/${escHtml(next.slug)}" data-inspect="Next / ${escHtml(next.title)}">
            <div>
              <small>Next project</small>
              <h3>${escHtml(next.title)}</h3>
              <span style="font-size: 13px; color: var(--muted);">${escHtml(next.category)} &middot; ${escHtml(next.year)}</span>
            </div>
            <div class="np-thumb theme-${escHtml(next.cardTheme)}">
              ${next.customCover === "codescan" ? `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#D4FF38;font-family:var(--font-mono);font-size:12px;font-weight:700;">CodeScan</div>` : `<img src="${escHtml(next.heroImage)}" alt="${escHtml(next.title)}" />`}
            </div>
          </button>
        </div>
      </section>
    `;
  }

  /* ---------------- ABOUT View ---------------- */
  function renderAbout() {
    return `
      <section class="section" style="padding-top: clamp(32px, 5vw, 58px);">
        <div class="container">
          <div class="about-hero-grid">
            <div>
              <div class="redline-wrap in-view">
                <h1 class="page-title">About me</h1>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <p class="about-lead-dual">
                I&apos;m Dhaval Soni, a UI/UX designer and developer based in Gujarat, India.
                <span>I turn raw ideas into calm interfaces, solid full-stack apps, and practical AI tools people understand on the first try.</span>
              </p>
              <p class="about-sub-p">
                As a BCA graduate certified by IBM, Cisco, and Canva, I like working close to both pixels and code — whether sketching user flows in Figma, building offline Android trackers in Kotlin, or shipping multilingual Next.js AI products on Vercel.
              </p>
              <div style="display:flex; gap:12px; flex-wrap:wrap;">
                <button type="button" class="btn-dark" id="open-resume-btn">Download resume</button>
                <a href="#/contact" class="btn-light" data-route="contact">Work with me</a>
              </div>
            </div>

            <div class="about-stack-polaroid" data-inspect="About / Portrait">
              <div class="asp-front">
                <img src="assets/dhaval-portrait.jpg" alt="Dhaval Soni" />
                <div class="asp-status-pill">
                  <span class="dot-live"></span>
                  <span>${escHtml(DATA.profile.availability)}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Stats Grid -->
          <div class="stats-grid reveal">
            ${DATA.stats
              .map(
                (s) => `
              <div class="stat-card" data-inspect="${escHtml(s.layer)}">
                <strong>${escHtml(s.value)}</strong>
                <span>${escHtml(s.label)}</span>
              </div>
            `
              )
              .join("")}
          </div>

          <!-- Journey & Certs -->
          <div style="margin-bottom: 92px;">
            <div class="section-head">
              <div class="redline-wrap reveal">
                <h2 class="section-title">Journey &amp; certs</h2>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <span style="font-family:var(--font-mono); font-size:11.5px; color:var(--muted-soft);">BCA &middot; IBM &middot; CISCO &middot; CANVA</span>
            </div>
            <div class="journey-list reveal">
              ${DATA.journey
                .map(
                  (j) => `
                <div class="journey-row">
                  <span class="jr-period">${escHtml(j.period)}</span>
                  <div class="jr-role">
                    <strong>${escHtml(j.title)}</strong>
                    <span>${escHtml(j.org)}</span>
                  </div>
                  <div class="jr-desc">${escHtml(j.desc)}</div>
                </div>
              `
                )
                .join("")}
            </div>
          </div>

          <!-- Workflow Tools -->
          <div style="margin-bottom: 96px;">
            <div class="section-head">
              <div>
                <div class="redline-wrap reveal">
                  <h2 class="section-title">What I use in my workflow</h2>
                  <span class="redline-v" aria-hidden="true"></span>
                  <span class="redline-h" aria-hidden="true"></span>
                </div>
                <p class="section-subtitle">
                  A focused stack built for fast prototyping, reliable engineering, and clean AI delivery.
                </p>
              </div>
            </div>
            <div class="tools-grid reveal">
              ${DATA.tools
                .map(
                  (t) => `
                <div class="tool-card" data-inspect="${escHtml(t.layer)}">
                  <span class="tool-icon">${escHtml(t.mark)}</span>
                  <div>
                    <strong>${escHtml(t.name)}</strong>
                    <span>${escHtml(t.role)}</span>
                  </div>
                </div>
              `
                )
                .join("")}
            </div>
          </div>

          <!-- FAQs -->
          <div>
            <div style="text-align:center; margin-bottom: 42px;">
              <div class="redline-wrap reveal">
                <h2 class="section-title">Questions, answered</h2>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
            </div>
            ${renderFaqList(DATA.faqs)}
          </div>
        </div>
      </section>
    `;
  }

  function renderFaqList(items) {
    return `
      <div class="faq-list reveal">
        ${items
          .map(
            (f, i) => `
          <div class="faq-item ${i === 0 ? "open" : ""}">
            <button type="button" class="faq-trigger" aria-expanded="${i === 0}">
              <span>${escHtml(f.q)}</span>
              <span class="faq-plus">+</span>
            </button>
            <div class="faq-panel"><div><p>${escHtml(f.a)}</p></div></div>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  /* ---------------- JOURNAL View ---------------- */
  function renderJournal() {
    const tags = ["All", "Design", "UI/UX", "Engineering", "Process"];
    const featured = DATA.journal[0];
    const filtered =
      activeJournalFilter === "All"
        ? DATA.journal.slice(1)
        : DATA.journal.filter((j) => j.tag === activeJournalFilter);

    return `
      <section class="section" style="padding-top: clamp(32px, 5vw, 58px);">
        <div class="container">
          <div class="redline-wrap in-view" style="margin-bottom: 16px;">
            <h1 class="page-title">Journal<span class="page-count">${String(DATA.journal.length).padStart(2, "0")}</span></h1>
            <span class="redline-v" aria-hidden="true"></span>
            <span class="redline-h" aria-hidden="true"></span>
          </div>
          <p class="section-subtitle" style="margin-bottom: 36px;">
            Short essays and practical lessons from designing interfaces, coding apps, and shipping AI tools.
          </p>

          ${
            activeJournalFilter === "All"
              ? `
            <div class="journal-hero-card reveal" data-route="journal/${escHtml(featured.slug)}" data-inspect="Featured / Article">
              <img src="${escHtml(featured.image)}" alt="${escHtml(featured.title)}" />
              <div class="journal-hero-scrim"></div>
              <div class="journal-hero-body">
                <span class="badge-lime">Latest &middot; ${escHtml(featured.tag)}</span>
                <h2>${escHtml(featured.title)}</h2>
                <p>${escHtml(featured.excerpt)}</p>
                <span style="font-family:var(--font-mono); font-size:11.5px; opacity:0.75;">${escHtml(featured.date)} &middot; ${escHtml(featured.readTime)}</span>
              </div>
            </div>
          `
              : ""
          }

          <div class="filter-pills" style="margin-bottom: 32px;">
            ${tags
              .map(
                (t) => `
              <button type="button" class="filter-pill ${activeJournalFilter === t ? "active" : ""}" data-journal-filter="${escHtml(t)}">${escHtml(t)}</button>
            `
              )
              .join("")}
          </div>

          <div class="journal-grid two-col">
            ${filtered
              .map(
                (j) => `
              <button type="button" class="journal-card reveal" data-route="journal/${escHtml(j.slug)}">
                <div class="journal-thumb" data-inspect="${escHtml(j.layer)}">
                  <img src="${escHtml(j.image)}" alt="${escHtml(j.title)}" loading="lazy" />
                </div>
                <div class="journal-info-row">
                  <span class="mini-tag">${escHtml(j.tag)}</span>
                  <span>${escHtml(j.date)}</span>
                  <span>${escHtml(j.readTime)}</span>
                </div>
                <h3>${escHtml(j.title)}</h3>
                <p>${escHtml(j.excerpt)}</p>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderArticle(slug) {
    const a = DATA.journal.find((j) => j.slug === slug) || DATA.journal[0];
    const others = DATA.journal.filter((j) => j.slug !== a.slug).slice(0, 3);
    return `
      <section class="section" style="padding-top: clamp(28px, 4vw, 52px);">
        <div class="container">
          <button type="button" class="back-link" data-route="journal">&larr; Journal</button>
          <div class="journal-info-row" style="margin: 0 0 18px;">
            <span class="mini-tag">${escHtml(a.tag)}</span>
            <span>${escHtml(a.date)}</span>
            <span>${escHtml(a.readTime)} read</span>
          </div>
          <div class="redline-wrap in-view" style="max-width: 960px;">
            <h1 class="page-title" style="font-size: clamp(38px, 5.8vw, 76px); line-height: 1.03;">${escHtml(a.title)}</h1>
            <span class="redline-v" aria-hidden="true"></span>
            <span class="redline-h" aria-hidden="true"></span>
          </div>
          <p class="section-subtitle" style="max-width: 680px; margin-bottom: 36px;">${escHtml(a.excerpt)}</p>

          <div style="width:100%; aspect-ratio:16/8.2; overflow:hidden; margin-bottom: 24px;" data-inspect="${escHtml(a.layer)}">
            <img src="${escHtml(a.image)}" alt="${escHtml(a.title)}" style="width:100%; height:100%; object-fit:cover;" />
          </div>

          <article class="article-body">
            ${a.body.slice(0, 2).map((p) => `<p>${escHtml(p)}</p>`).join("")}
            <blockquote class="article-pullquote">${escHtml(a.pullQuote)}</blockquote>
            ${a.body.slice(2).map((p) => `<p>${escHtml(p)}</p>`).join("")}
          </article>

          <div class="section-head" style="margin-top: 28px;">
            <h2 class="section-title" style="font-size: 36px;">Keep reading</h2>
            <a href="#/journal" class="btn-light" data-route="journal">All articles</a>
          </div>
          <div class="journal-grid">
            ${others
              .map(
                (j) => `
              <button type="button" class="journal-card" data-route="journal/${escHtml(j.slug)}">
                <div class="journal-thumb"><img src="${escHtml(j.image)}" alt="${escHtml(j.title)}" loading="lazy" /></div>
                <div class="journal-info-row"><span class="mini-tag">${escHtml(j.tag)}</span><span>${escHtml(j.readTime)}</span></div>
                <h3>${escHtml(j.title)}</h3>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  /* ---------------- CONTACT View ---------------- */
  function renderContact() {
    return `
      <section class="section" style="padding-top: clamp(32px, 5vw, 56px);">
        <div class="container">
          <div class="contact-grid">
            <div>
              <div class="redline-wrap in-view">
                <h1 class="page-title" style="font-size: clamp(54px, 7.6vw, 102px);">Get in<br/>touch</h1>
                <span class="redline-v" aria-hidden="true"></span>
                <span class="redline-h" aria-hidden="true"></span>
              </div>
              <p class="section-subtitle" style="max-width: 430px;">
                Got a project, internship role, or cool idea? Drop a quick brief and I&apos;ll get back to you within 24 hours.
              </p>

              <button type="button" class="contact-email-big copy-email-btn" data-email="${escHtml(DATA.profile.email)}">
                ${escHtml(DATA.profile.email)}
              </button>

              <div class="contact-info-list">
                <div class="contact-info-row">
                  <small>BASED IN</small>
                  <span>${escHtml(DATA.profile.location)}</span>
                </div>
                <div class="contact-info-row">
                  <small>AVAILABILITY</small>
                  <span><span class="dot-live"></span>${escHtml(DATA.profile.availability)}</span>
                </div>
              </div>

              <div class="contact-socials">
                <a href="${escHtml(DATA.profile.socials.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
                <a href="${escHtml(DATA.profile.socials.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>
                <a href="${escHtml(DATA.profile.socials.behance)}" target="_blank" rel="noopener noreferrer">Behance</a>
                <a href="${escHtml(DATA.profile.socials.instagram)}" target="_blank" rel="noopener noreferrer">Instagram</a>
              </div>
            </div>

            <form class="contact-dark-card reveal" id="contact-form" novalidate>
              <div class="form-grid-2">
                <div class="field">
                  <label for="f-name">Name</label>
                  <input id="f-name" name="name" type="text" placeholder="Your name" required />
                </div>
                <div class="field">
                  <label for="f-email">Email</label>
                  <input id="f-email" name="email" type="email" placeholder="you@example.com" required />
                </div>
              </div>
              <div class="form-grid-2">
                <div class="field">
                  <label for="f-org">Company or website</label>
                  <input id="f-org" name="org" type="text" placeholder="Company name or URL" />
                </div>
                <div class="field">
                  <label for="f-service">Service needed</label>
                  <select id="f-service" name="service">
                    <option>UI/UX &amp; Product Design</option>
                    <option>Full-Stack Web App</option>
                    <option>Android App Development</option>
                    <option>AI Integration / Prompt Tool</option>
                    <option>Internship / Collaboration</option>
                  </select>
                </div>
              </div>
              <div class="form-grid-2">
                <div class="field">
                  <label for="f-scope">Scope / Budget</label>
                  <select id="f-scope" name="scope">
                    <option>Internship / Role</option>
                    <option>Quick Design / Landing</option>
                    <option>Full Web or App Build</option>
                    <option>Let&apos;s discuss</option>
                  </select>
                </div>
                <div class="field">
                  <label for="f-time">Timeline</label>
                  <select id="f-time" name="timeline">
                    <option>As soon as possible</option>
                    <option>Within 2–4 weeks</option>
                    <option>1–2 months</option>
                    <option>Flexible</option>
                  </select>
                </div>
              </div>
              <div class="field">
                <label for="f-notes">Project notes</label>
                <textarea id="f-notes" name="notes" placeholder="Tell me about the project, audience and goals..." required></textarea>
              </div>
              <button type="submit" class="btn-lime contact-submit">Send enquiry</button>
              <div class="form-feedback" id="form-feedback" role="status"></div>
            </form>
          </div>

          <div style="display:grid; grid-template-columns: minmax(220px, 340px) minmax(0,1fr); gap: 36px; align-items:start;" class="reveal">
            <div>
              <h2 class="section-title" style="font-size: 36px;">Before you write</h2>
              <p class="section-subtitle">Quick answers to the things people usually ask first.</p>
            </div>
            ${renderFaqList(DATA.faqs.slice(0, 4))}
          </div>
        </div>
      </section>
    `;
  }

  /* ---------------- Interactive Engines for Home View ---------------- */
  function startHeroTypewriter() {
    clearTimeout(typewriterTimer);
    const box = document.getElementById("role-type-box");
    const cursor = document.getElementById("hero-cursor");
    if (!box) return;

    const roles = DATA.profile.roles;
    let roleIdx = 0;

    function positionCursor() {
      if (!cursor || !box) return;
      const bw = box.offsetWidth;
      cursor.style.left = `${bw + 10}px`;
      cursor.style.top = `48%`;
    }

    function runCycle() {
      if (!document.getElementById("role-type-box")) return;
      const text = roles[roleIdx];
      box.classList.remove("selected");
      box.textContent = text;
      positionCursor();

      // Hold readable, then sweep-select with electric lime, then delete & type next!
      typewriterTimer = setTimeout(() => {
        if (!document.getElementById("role-type-box")) return;
        box.classList.add("selected");
        positionCursor();
        typewriterTimer = setTimeout(() => {
          if (!document.getElementById("role-type-box")) return;
          box.classList.remove("selected");
          roleIdx = (roleIdx + 1) % roles.length;
          const nextText = roles[roleIdx];
          let len = 0;
          box.textContent = "";
          positionCursor();
          const typeStep = () => {
            if (!document.getElementById("role-type-box")) return;
            len++;
            box.textContent = nextText.slice(0, len);
            positionCursor();
            if (len < nextText.length) {
              typewriterTimer = setTimeout(typeStep, 52 + Math.random() * 35);
            } else {
              runCycle();
            }
          };
          typewriterTimer = setTimeout(typeStep, 160);
        }, 720);
      }, 2400);
    }

    positionCursor();
    runCycle();
  }

  function startPortraitInteractions() {
    clearInterval(portraitCommentTimer);
    const frame = document.getElementById("hero-resizable");
    const dims = document.getElementById("rf-dims");
    const pcbText = document.getElementById("pcb-text");
    const pCursor = document.getElementById("portrait-cursor");
    if (!frame || !dims) return;

    const syncDims = () => {
      dims.textContent = `${Math.round(frame.offsetWidth)} × ${Math.round(frame.offsetHeight)}`;
    };
    syncDims();

    // Live draggable 8 handles!
    frame.querySelectorAll(".rf-handle").forEach((handle) => {
      handle.addEventListener("pointerdown", (e) => {
        if (window.innerWidth < 780) return;
        e.preventDefault();
        e.stopPropagation();
        const dir = handle.dataset.h;
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = frame.offsetWidth;
        const startH = frame.offsetHeight;
        frame.classList.add("dragging");

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          let nw = startW;
          let nh = startH;
          if (dir.includes("r")) nw = startW + dx;
          if (dir.includes("l")) nw = startW - dx;
          if (dir.includes("b")) nh = startH + dy;
          if (dir.includes("t")) nh = startH - dy;
          nw = Math.max(300, Math.min(580, nw));
          nh = Math.max(360, Math.min(640, nh));
          frame.style.width = `${nw}px`;
          frame.style.height = `${nh}px`;
          syncDims();
        };

        const onUp = () => {
          frame.classList.remove("dragging");
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    });

    // Floating collaborator cursor & comment cycle
    let ci = 0;
    const spots = [
      { left: "54%", top: "48%" },
      { left: "26%", top: "68%" },
      { left: "62%", top: "30%" },
      { left: "40%", top: "60%" },
    ];
    portraitCommentTimer = setInterval(() => {
      if (!document.getElementById("pcb-text")) {
        clearInterval(portraitCommentTimer);
        return;
      }
      ci = (ci + 1) % DATA.profile.portraitComments.length;
      pcbText.textContent = DATA.profile.portraitComments[ci];
      if (pCursor) {
        pCursor.style.left = spots[ci].left;
        pCursor.style.top = spots[ci].top;
      }
    }, 3100);
  }

  /* Wires draw themselves as the page scrolls; the lime dot leads the line */
  function updateWireProgress() {
    const svg = document.getElementById("node-svg");
    if (!svg) return;
    const top = svg.getBoundingClientRect().top;
    const vh = window.innerHeight;
    svg.querySelectorAll(".wire-group").forEach((g) => {
      const path = g.querySelector(".node-wire");
      const tip = g.querySelector(".wire-tip");
      const len = path.getTotalLength();
      const p = Math.min(1, Math.max(0, (vh * 0.75 - (top + Number(g.dataset.y))) / (vh * 0.5)));
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = `${len * (1 - p)}`;
      path.style.opacity = p > 0 ? "1" : "0";
      if (p === 1) path.setAttribute("marker-end", "url(#arrowHead)");
      else path.removeAttribute("marker-end");
      const pt = path.getPointAtLength(len * p);
      tip.setAttribute("cx", pt.x);
      tip.setAttribute("cy", pt.y);
      tip.style.display = p > 0 && p < 1 ? "" : "none";
    });
  }
  window.addEventListener("scroll", updateWireProgress, { passive: true });

  /* Bottom toolbar: hidden at the footer, back as soon as you scroll up */
  let lastScrollY = window.scrollY;
  function updateToolbarVisibility() {
    const bar = document.getElementById("canvas-toolbar");
    const footer = document.getElementById("site-footer");
    if (!bar || !footer) return;
    const y = window.scrollY;
    const atFooter = footer.getBoundingClientRect().top < window.innerHeight * 0.45;
    if (!atFooter || y < lastScrollY - 2) bar.classList.remove("tb-hidden");
    else if (y > lastScrollY + 2) bar.classList.add("tb-hidden");
    lastScrollY = y;
  }
  window.addEventListener("scroll", updateToolbarVisibility, { passive: true });
  window.addEventListener("hashchange", () => document.getElementById("canvas-toolbar")?.classList.remove("tb-hidden"));

  /* ---------------- Process Node Graph SVG Bezier Connectors ---------------- */
  function drawNodeWires() {
    const wrap = document.getElementById("node-graph-wrap");
    const svg = document.getElementById("node-svg");
    if (!wrap || !svg) return;
    if (window.innerWidth < 1100) {
      svg.innerHTML = "";
      return;
    }
    const nodes = Array.from(wrap.querySelectorAll(".process-node"));
    if (nodes.length < 2) return;
    svg.setAttribute("viewBox", `0 0 ${wrap.offsetWidth} ${wrap.offsetHeight}`);

    let html = `
      <defs>
        <marker id="arrowHead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#0A0A0A" />
        </marker>
      </defs>
    `;

    for (let i = 0; i < nodes.length - 1; i++) {
      const box = (n) => ({ left: n.offsetLeft, right: n.offsetLeft + n.offsetWidth, top: n.offsetTop, width: n.offsetWidth, height: n.offsetHeight });
      const a = box(nodes[i]);
      const b = box(nodes[i + 1]);
      const aIsLeft = nodes[i].classList.contains("left");

      const x1 = aIsLeft ? a.right : a.left;
      const y1 = a.top + a.height * 0.52;
      const x2 = aIsLeft ? b.left + b.width * 0.32 : b.left + b.width * 0.68;
      const y2 = b.top - 4;
      const cx1 = aIsLeft ? x1 + (x2 - x1) * 0.92 : x1 + (x2 - x1) * 0.92;
      const cy1 = y1;
      const cx2 = x2;
      const cy2 = y1 + (y2 - y1) * 0.25;

      const d = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
      const labelX = aIsLeft ? x1 + 14 : x1 - 14;
      html += `
        <g class="wire-group" data-y="${y1}">
          <path id="wire-${i}" class="node-wire" d="${d}" />
          <circle cx="${x1}" cy="${y1}" r="5" fill="#FFFFFF" stroke="#0A0A0A" stroke-width="1.8" />
          <text x="${labelX}" y="${y1 - 10}" class="node-onclick-label" text-anchor="${aIsLeft ? "start" : "end"}">On click</text>
          <circle class="wire-tip" r="5" fill="#D4FF38" stroke="#0A0A0A" stroke-width="1.4" />
        </g>
      `;
    }
    svg.innerHTML = html;
    updateWireProgress();

    if (wrap.dataset.wired) return;
    wrap.dataset.wired = "1";
    new ResizeObserver(() => drawNodeWires()).observe(wrap);
    nodes.forEach((node, i) => {
      node.addEventListener("click", () => {
        nodes.forEach((n) => n.classList.remove("active"));
        const nextIdx = (i + 1) % nodes.length;
        nodes[nextIdx].classList.add("active");
        nodes[nextIdx].scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  /* ---------------- Canvas Overview Mode (All 5 Artboards!) ---------------- */
  function buildOverview() {
    const activeBase = currentRoute.split("/")[0] || "home";
    const boards = [
      {
        id: "home",
        label: "Home",
        size: "1440 × 4680",
        body: `
          <div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div>
          <div>
            <p class="ab-mini-title" style="color:#9A9A94;font-size:18px;">Hello, I am</p>
            <p class="ab-mini-title" style="font-size:21px;">Dhaval Soni</p>
            <p class="ab-mini-sub">UI/UX &middot; Android &middot; AI</p>
          </div>
          <div class="ab-mini-thumb-row">
            <div class="ab-mini-thumb" style="background-image:url('assets/dhaval-portrait.jpg');background-position:center 15%;"></div>
            <div class="ab-mini-thumb" style="background:#D4FF38;"></div>
          </div>
        `,
      },
      {
        id: "work",
        label: "All works",
        size: "1440 × 3120",
        body: `
          <div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div>
          <p class="ab-mini-title">All works <span style="font-size:11px;color:#999;">07</span></p>
          <div class="ab-mini-thumb-row">
            <div class="ab-mini-thumb" style="background-image:url('assets/prompt-ai-framer.webp');"></div>
            <div class="ab-mini-thumb" style="background:#1F5A3B;"></div>
            <div class="ab-mini-thumb" style="background-image:url('assets/bill-lense-framer.webp');"></div>
            <div class="ab-mini-thumb" style="background-image:url('assets/crafty-hands-framer.webp');"></div>
          </div>
        `,
      },
      {
        id: "about",
        label: "About me",
        size: "1440 × 2840",
        body: `
          <div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div>
          <p class="ab-mini-title">About me</p>
          <div class="ab-mini-thumb-row" style="align-items:center;">
            <div class="ab-mini-thumb" style="height:82px;background:#fff;border:1px solid #ddd;padding:6px;display:flex;flex-direction:column;justify-content:center;"><strong style="font-size:18px;">26+</strong><span style="font-size:8px;color:#777;">Countries</span></div>
            <div class="ab-mini-thumb" style="height:82px;background-image:url('assets/dhaval-portrait.jpg');background-position:center 15%;transform:rotate(3deg);"></div>
          </div>
        `,
      },
      {
        id: "journal",
        label: "Journal",
        size: "1440 × 2180",
        body: `
          <div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div>
          <p class="ab-mini-title">Journal <span style="font-size:11px;color:#999;">04</span></p>
          <div class="ab-mini-thumb" style="height:90px;background-image:url('assets/journal-1-constraints.jpg');"></div>
        `,
      },
      {
        id: "contact",
        label: "Get in touch",
        size: "1440 × 1620",
        body: `
          <div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div>
          <p class="ab-mini-title" style="font-size:23px;">Get in<br/>touch</p>
          <div class="ab-mini-dark">
            <span style="opacity:0.7;">Project enquiry</span>
            <span class="ab-mini-lime-bar"></span>
          </div>
        `,
      },
    ];

    overviewTrack.innerHTML = boards
      .map(
        (b) => `
      <button type="button" class="artboard-card ${activeBase === b.id ? "active" : ""}" data-overview-go="${b.id}">
        <div class="artboard-label">
          <span># ${escHtml(b.label)}</span>
          <span>${escHtml(b.size)}</span>
        </div>
        <div class="artboard-preview">${b.body}</div>
      </button>
    `
      )
      .join("");

    overviewTrack.querySelectorAll("[data-overview-go]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dest = btn.dataset.overviewGo;
        toggleOverview(false);
        navigate(dest, false);
      });
    });
  }

  function toggleOverview(force) {
    overviewOpen = typeof force === "boolean" ? force : !overviewOpen;
    hideInspector();
    if (overviewOpen) {
      buildOverview();
      overviewLayer.classList.add("open");
      overviewLayer.setAttribute("aria-hidden", "false");
      viewportShell.classList.add("overview-hidden");
      tbZoom.classList.add("active");
      tbZoomLabel.textContent = "42%";
    } else {
      overviewLayer.classList.remove("open");
      overviewLayer.setAttribute("aria-hidden", "true");
      viewportShell.classList.remove("overview-hidden");
      tbZoom.classList.remove("active");
      tbZoomLabel.textContent = "100%";
    }
  }

  /* ---------------- Router & Canvas Pan-Zoom Transitions ---------------- */
  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#\/?/, "").replace(/\/+$/, "");
    return raw || "home";
  }

  function updateToolbar(route) {
    const base = route.split("/")[0] || "home";
    document.querySelectorAll(".tb-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tb === base);
    });
  }

  function buildMiniBoardHtml(base) {
    const map = {
      home: `<div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div><div><p class="ab-mini-title" style="color:#9A9A94;">Hello, I am</p><p class="ab-mini-title">Dhaval Soni</p></div><div class="ab-mini-thumb-row"><div class="ab-mini-thumb" style="height:80px;background-image:url('assets/dhaval-portrait.jpg');background-position:center 15%;"></div><div class="ab-mini-thumb" style="height:80px;background:#D4FF38;"></div></div>`,
      work: `<div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div><p class="ab-mini-title">All works <span style="font-size:12px;color:#999;">07</span></p><div class="ab-mini-thumb-row"><div class="ab-mini-thumb" style="height:75px;background-image:url('assets/prompt-ai-framer.webp');"></div><div class="ab-mini-thumb" style="height:75px;background:#1F5A3B;"></div></div>`,
      about: `<div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div><p class="ab-mini-title">About me</p><div class="ab-mini-thumb-row"><div class="ab-mini-thumb" style="height:85px;background:#fff;border:1px solid #ddd;padding:10px;"><strong style="font-size:22px;">26+</strong><br/><span style="font-size:10px;color:#777;">Countries</span></div><div class="ab-mini-thumb" style="height:85px;background-image:url('assets/dhaval-portrait.jpg');background-position:center 15%;"></div></div>`,
      journal: `<div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div><p class="ab-mini-title">Journal <span style="font-size:12px;color:#999;">04</span></p><div class="ab-mini-thumb" style="height:120px;background-image:url('assets/journal-1-constraints.jpg');"></div>`,
      contact: `<div class="ab-mini-nav"><span>Dhaval.</span><span class="ab-mini-pill"></span></div><p class="ab-mini-title">Get in touch</p><div class="ab-mini-dark" style="padding:16px;"><span style="opacity:0.75;">Project enquiry</span><span class="ab-mini-lime-bar"></span></div>`,
    };
    return map[base] || map.home;
  }

  /* ---------------- ADMIN MONITORING DASHBOARD (#/admin) ---------------- */
  function renderAdmin() {
    if (!adminState.authed) {
      return `
        <div class="admin-login-wrap">
          <form class="admin-login-card" id="admin-login-form">
            <img class="brand-badge" src="assets/dog-icon.png" alt="Dhaval" />
            <h1>Admin Monitor</h1>
            <p>Sign in with your Dhaval Portfolio admin credentials to monitor live visitors, locations, form clicks, and Brevo emails.</p>
            <div class="field">
              <label for="adm-email">Admin Email</label>
              <input id="adm-email" type="email" placeholder="sonidhaval2468@gmail.com" required />
            </div>
            <div class="field">
              <label for="adm-pass">Password</label>
              <input id="adm-pass" type="password" placeholder="Enter password" required />
            </div>
            <button type="submit" class="btn-lime" style="width:100%;margin-top:6px;">Sign In to Monitor</button>
            <div class="admin-err ${adminState.error ? "show" : ""}" id="admin-err">${escHtml(adminState.error)}</div>
            <div style="margin-top:18px;text-align:center;">
              <a href="#/" data-route="home" style="font-size:12.5px;color:#8C8C86;">&larr; Back to Portfolio</a>
            </div>
          </form>
        </div>
      `;
    }

    const visits = adminState.visits || [];
    const enquiries = adminState.enquiries || [];
    const events = adminState.events || [];
    const emails = adminState.emails || [];
    const uniqueSessions = new Set(visits.map((v) => v.sessionId).filter(Boolean)).size;
    const formClicks = events.filter((e) => e.type === "form_click").length;
    const deliveredEmails = emails.filter((m) => m.status === "delivered").length;

    // Country bar chart counts
    const countryMap = {};
    visits.forEach((v) => {
      const c = (v.country || "LOCAL").toUpperCase();
      countryMap[c] = (countryMap[c] || 0) + 1;
    });
    const topCountries = Object.entries(countryMap).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const maxC = topCountries.length ? topCountries[0][1] : 1;

    // Calendar data
    const { y, m } = adminState.calMonth;
    const now = new Date();
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const firstDow = new Date(y, m, 1).getDay();
    const dayCounts = {};
    visits.forEach((v) => {
      const d = new Date(v.at || 0);
      if (d.getFullYear() === y && d.getMonth() === m) {
        dayCounts[d.getDate()] = (dayCounts[d.getDate()] || 0) + 1;
      }
    });
    const selectedDayVisits =
      adminState.selectedDay != null
        ? visits.filter((v) => {
            const d = new Date(v.at || 0);
            return d.getFullYear() === y && d.getMonth() === m && d.getDate() === adminState.selectedDay;
          })
        : [];

    const fmtTs = (ms) => (ms ? new Date(ms).toLocaleString() : "—");
    const locTxt = (r) => [r.city, r.countryName || r.country].filter(Boolean).join(", ") || "Local / Unknown";

    let bodyHtml = "";
    if (adminState.tab === "dashboard") {
      bodyHtml = `
        <div class="admin-stats-grid">
          <div class="admin-stat highlight">
            <small>Total Page Visits</small>
            <strong>${visits.length}</strong>
            <span>Live from Firebase</span>
          </div>
          <div class="admin-stat">
            <small>Unique Visitors</small>
            <strong>${uniqueSessions}</strong>
            <span>Distinct sessions</span>
          </div>
          <div class="admin-stat">
            <small>Form Clicks / Leads</small>
            <strong>${formClicks} / ${enquiries.length}</strong>
            <span>Clicks &amp; submissions</span>
          </div>
          <div class="admin-stat">
            <small>Brevo Emails Sent</small>
            <strong>${deliveredEmails}</strong>
            <span>${emails.length} total logged</span>
          </div>
        </div>

        <div class="admin-panels-row">
          <div class="admin-panel">
            <h3>Visitors by Country</h3>
            <p class="admin-panel-sub">Real-time geographic breakdown from visitor sessions (${topCountries.length} regions)</p>
            ${
              topCountries.length === 0
                ? `<p style="color:#777;font-size:13.5px;">No visits logged yet. Browse the portfolio pages to record live traffic.</p>`
                : `<div class="admin-bar-chart">
                    ${topCountries
                      .map(
                        ([code, count]) => `
                      <div class="admin-bar-col" title="${escHtml(code)}: ${count} visits">
                        <span class="admin-bar-val">${count}</span>
                        <div class="admin-bar-fill" style="height:${Math.max(18, Math.round((count / maxC) * 125))}px;"></div>
                        <span class="admin-bar-lbl">${escHtml(code)}</span>
                      </div>
                    `
                      )
                      .join("")}
                  </div>`
            }
          </div>

          <div class="admin-panel">
            <div class="admin-cal-head">
              <button type="button" class="admin-cal-btn" id="cal-prev">&lsaquo;</button>
              <strong>${months[m]} ${y}</strong>
              <button type="button" class="admin-cal-btn" id="cal-next">&rsaquo;</button>
            </div>
            <div class="admin-cal-grid">
              ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<span class="admin-cal-dow">${d}</span>`).join("")}
              ${Array.from({ length: firstDow }, () => `<span></span>`).join("")}
              ${Array.from({ length: daysInMonth }, (_, idx) => {
                const day = idx + 1;
                const isToday = y === now.getFullYear() && m === now.getMonth() && day === now.getDate();
                const sel = adminState.selectedDay === day;
                const c = dayCounts[day] || 0;
                return `<button type="button" class="admin-cal-day ${isToday ? "today" : ""} ${sel ? "selected" : ""}" data-cal-day="${day}">
                  <span>${day}</span>
                  ${c ? `<span class="admin-cal-dot">${c}</span>` : ""}
                </button>`;
              }).join("")}
            </div>
            ${
              adminState.selectedDay != null
                ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.08);font-size:12.5px;color:#CFCFC8;">
                    <strong>${adminState.selectedDay} ${months[m]}:</strong> ${selectedDayVisits.length} visit(s)
                  </div>`
                : ""
            }
          </div>
        </div>

        <div class="admin-panel">
          <h3>Recent Visitor Activity</h3>
          <p class="admin-panel-sub">Latest routes opened, device types, and locations</p>
          <div class="admin-table-wrap" style="padding:0;border:0;">
            <table class="admin-table">
              <thead><tr><th>Time</th><th>Route</th><th>Location</th><th>Device</th><th>Browser</th></tr></thead>
              <tbody>
                ${
                  visits.length === 0
                    ? `<tr><td colspan="5" style="text-align:center;color:#777;">Waiting for visits...</td></tr>`
                    : visits
                        .slice(0, 8)
                        .map(
                          (v) => `<tr>
                            <td>${escHtml(fmtTs(v.at))}</td>
                            <td><code>#/${escHtml(v.route || "home")}</code></td>
                            <td>${escHtml(locTxt(v))}</td>
                            <td>${escHtml(v.device || "—")}</td>
                            <td>${escHtml(v.browser || "—")}</td>
                          </tr>`
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (adminState.tab === "visitors") {
      bodyHtml = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>Time</th><th>Session</th><th>Page Visited</th><th>Location</th><th>Device</th><th>Screen</th><th>Referrer</th></tr></thead>
            <tbody>
              ${
                visits.length === 0
                  ? `<tr><td colspan="7" style="text-align:center;color:#777;">No visitor records yet.</td></tr>`
                  : visits
                      .map(
                        (v) => `<tr>
                          <td>${escHtml(fmtTs(v.at))}</td>
                          <td><code>${escHtml((v.sessionId || "").slice(0, 10))}</code></td>
                          <td><code>#/${escHtml(v.route || "home")}</code></td>
                          <td>${escHtml(locTxt(v))}</td>
                          <td>${escHtml(v.device || "—")}</td>
                          <td>${escHtml(v.screen || "—")}</td>
                          <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(v.referrer || "direct")}</td>
                        </tr>`
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      `;
    } else if (adminState.tab === "enquiries") {
      bodyHtml = `
        <div class="admin-table-wrap" style="margin-bottom:24px;">
          <table class="admin-table">
            <thead><tr><th>Time</th><th>Name</th><th>Email</th><th>Service</th><th>Location</th><th>Email Status</th><th>Notes</th></tr></thead>
            <tbody>
              ${
                enquiries.length === 0
                  ? `<tr><td colspan="7" style="text-align:center;color:#777;">No contact form enquiries yet.</td></tr>`
                  : enquiries
                      .map(
                        (e) => `<tr>
                          <td>${escHtml(fmtTs(e.at))}</td>
                          <td><strong>${escHtml(e.name)}</strong></td>
                          <td>${escHtml(e.email)}</td>
                          <td>${escHtml(e.service)}</td>
                          <td>${escHtml(locTxt(e))}</td>
                          <td><span class="admin-badge ${e.emailStatus === "delivered" ? "ok" : "warn"}">${escHtml(e.emailStatus || "saved")}</span></td>
                          <td style="max-width:240px;white-space:normal;">${escHtml(e.notes)}</td>
                        </tr>`
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
        <div class="admin-panel">
          <h3>Contact Form Clicks &amp; Interactions (${events.length})</h3>
          <div class="admin-table-wrap" style="padding:0;border:0;margin-top:12px;">
            <table class="admin-table">
              <thead><tr><th>Time</th><th>Event</th><th>Detail</th><th>Location</th><th>Device</th></tr></thead>
              <tbody>
                ${
                  events.length === 0
                    ? `<tr><td colspan="5" style="text-align:center;color:#777;">No form clicks logged yet.</td></tr>`
                    : events
                        .slice(0, 40)
                        .map(
                          (ev) => `<tr>
                            <td>${escHtml(fmtTs(ev.at))}</td>
                            <td><span class="admin-badge ok">${escHtml(ev.type)}</span></td>
                            <td>${escHtml(ev.field || ev.project || ev.detail || "—")}</td>
                            <td>${escHtml(locTxt(ev))}</td>
                            <td>${escHtml(ev.device || "—")}</td>
                          </tr>`
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (adminState.tab === "emails") {
      bodyHtml = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>Time</th><th>Recipient</th><th>Subject</th><th>Kind</th><th>Status</th><th>Detail</th></tr></thead>
            <tbody>
              ${
                emails.length === 0
                  ? `<tr><td colspan="6" style="text-align:center;color:#777;">No Brevo email logs yet.</td></tr>`
                  : emails
                      .map(
                        (m) => `<tr>
                          <td>${escHtml(fmtTs(m.at))}</td>
                          <td>${escHtml(m.to)}</td>
                          <td>${escHtml(m.subject)}</td>
                          <td>${escHtml(m.kind || "auto-reply")}</td>
                          <td><span class="admin-badge ${m.status === "delivered" ? "ok" : m.status === "failed" ? "err" : "warn"}">${escHtml(m.status)}</span></td>
                          <td>${escHtml(m.messageId || m.error || "—")}</td>
                        </tr>`
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      <div class="admin-shell">
        <aside class="admin-sidebar">
          <div class="admin-brand-row">
            <span style="display:inline-flex;align-items:center;gap:9px;font-weight:800;">
              <img class="brand-badge" src="assets/dog-icon.png" alt="Dhaval" /> Monitor
            </span>
            <a href="#/" data-route="home" style="font-size:12px;color:#8C8C86;">Exit &rarr;</a>
          </div>
          ${[
            ["dashboard", "Dashboard"],
            ["visitors", `Visitors (${visits.length})`],
            ["enquiries", `Leads & Clicks (${enquiries.length})`],
            ["emails", `Email Logs (${emails.length})`],
          ]
            .map(
              ([id, label]) => `
            <button type="button" class="admin-nav-btn ${adminState.tab === id ? "active" : ""}" data-admin-tab="${id}">${escHtml(label)}</button>
          `
            )
            .join("")}
          <button type="button" class="admin-nav-btn" id="admin-logout-btn" style="margin-top:auto;color:#FCA5A5;">Log out</button>
        </aside>
        <main class="admin-main">
          <div class="admin-topbar">
            <div>
              <h1>${adminState.tab === "dashboard" ? "Portfolio Monitor" : adminState.tab === "visitors" ? "Live Visitors" : adminState.tab === "enquiries" ? "Enquiries & Form Clicks" : "Brevo Email Logs"}</h1>
              <span style="font-size:12.5px;color:#8C8C86;">Firebase dvdv-7d301 &middot; Live sync active</span>
            </div>
            <button type="button" class="btn-lime btn-sm" data-route="home">View Live Site</button>
          </div>
          ${adminState.error ? `<div class="admin-err show" style="margin-bottom:18px;">${escHtml(adminState.error)}</div>` : ""}
          ${bodyHtml}
        </main>
      </div>
    `;
  }

  function startAdminLiveSync() {
    if (adminState.unsub || !window.DHAVAL_FIREBASE) return;
    adminState.unsub = window.DHAVAL_FIREBASE.subscribeAdminLive({
      onVisits: (rows) => { adminState.visits = rows; if (currentRoute === "admin") renderCurrent("admin"); },
      onEnquiries: (rows) => { adminState.enquiries = rows; if (currentRoute === "admin") renderCurrent("admin"); },
      onEvents: (rows) => { adminState.events = rows; if (currentRoute === "admin") renderCurrent("admin"); },
      onEmails: (rows) => { adminState.emails = rows; if (currentRoute === "admin") renderCurrent("admin"); },
      onError: (col, err) => {
        adminState.error = `Firestore (${col}): ${err?.message || "Permission denied. Update Firestore Rules in Firebase Console."}`;
        if (currentRoute === "admin") renderCurrent("admin");
      },
    });
  }

  function renderCurrent(route) {
    clearTimeout(typewriterTimer);
    clearInterval(portraitCommentTimer);
    hideInspector();

    const isAdminRoute = route === "admin";
    document.body.classList.toggle("admin-mode", isAdminRoute);

    let html = "";
    if (route === "home") html = renderHome();
    else if (route === "work") html = renderWork();
    else if (route.startsWith("work/")) html = renderCaseStudy(route.slice(5));
    else if (route === "about") html = renderAbout();
    else if (route === "journal") html = renderJournal();
    else if (route.startsWith("journal/")) html = renderArticle(route.slice(8));
    else if (route === "contact") html = renderContact();
    else if (route === "admin") html = renderAdmin();
    else html = renderHome();

    appRoot.innerHTML = html;
    updateToolbar(route);
    updateClocks();
    initReveals();

    if (route === "home") {
      startHeroTypewriter();
      startPortraitInteractions();
      setTimeout(drawNodeWires, 60);
      setTimeout(drawNodeWires, 350);
    }
    if (route === "admin" && adminState.authed) {
      startAdminLiveSync();
    }
    bindViewEvents();
  }

  function navigate(route, animate = true) {
    if (transitionBusy) return;
    if (overviewOpen) toggleOverview(false);
    if (route === currentRoute && location.hash === (route === "home" ? "#/" : `#/${route}`)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const prevBase = currentRoute.split("/")[0] || "home";
    const nextBase = route.split("/")[0] || "home";
    const dir = ARTBOARD_ORDER.indexOf(nextBase) >= ARTBOARD_ORDER.indexOf(prevBase) ? 1 : -1;

    currentRoute = route;
    const targetHash = route === "home" ? "#/" : `#/${route}`;
    if (location.hash !== targetHash) history.pushState(null, "", targetHash);

    if (window.DHAVAL_FIREBASE) {
      window.DHAVAL_FIREBASE.trackVisit(route);
    }

    if (!animate || route === "admin" || prevBase === "admin") {
      window.scrollTo({ top: 0 });
      renderCurrent(route);
      return;
    }

    // Authentic dhval.mp4 Side-by-Side Dotted Canvas Pan Transition!
    transitionBusy = true;
    const firstIsPrev = dir >= 0;
    panTrack.innerHTML = firstIsPrev
      ? `<div class="pan-board">${buildMiniBoardHtml(prevBase)}</div><div class="pan-board target">${buildMiniBoardHtml(nextBase)}</div>`
      : `<div class="pan-board target">${buildMiniBoardHtml(nextBase)}</div><div class="pan-board">${buildMiniBoardHtml(prevBase)}</div>`;

    const shiftPx = Math.min(308, window.innerWidth * 0.36);
    panTrack.style.transition = "none";
    panTrack.style.transform = `translate3d(${firstIsPrev ? shiftPx : -shiftPx}px, 0, 0)`;

    viewportShell.classList.add("canvas-exiting");
    panStage.classList.add("active");

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        panTrack.style.transition = "transform 0.56s cubic-bezier(0.22, 1, 0.36, 1)";
        panTrack.style.transform = `translate3d(${firstIsPrev ? -shiftPx : shiftPx}px, 0, 0)`;
      });
    });

    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      renderCurrent(route);
      panStage.classList.remove("active");
      viewportShell.classList.remove("canvas-exiting");
      viewportShell.classList.add("canvas-entering");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          viewportShell.classList.remove("canvas-entering");
          setTimeout(() => { transitionBusy = false; }, 380);
        });
      });
    }, 520);
  }

  /* ---------------- View-Specific Event Binding ---------------- */
  function bindViewEvents() {
    // Work category filter pills
    appRoot.querySelectorAll("[data-work-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeWorkFilter = btn.dataset.workFilter;
        renderCurrent("work");
      });
    });

    // Work Grid / List toggle
    appRoot.querySelectorAll("[data-view-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        workViewMode = btn.dataset.viewMode;
        renderCurrent("work");
      });
    });

    // Journal category filter pills
    appRoot.querySelectorAll("[data-journal-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeJournalFilter = btn.dataset.journalFilter;
        renderCurrent("journal");
      });
    });

    // Graphic poster lightbox
    appRoot.querySelectorAll("[data-graphic-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLightbox(Number(btn.dataset.graphicIdx));
      });
    });

    // FAQ accordion
    appRoot.querySelectorAll(".faq-trigger").forEach((tr) => {
      tr.addEventListener("click", () => {
        const item = tr.closest(".faq-item");
        const isOpen = item.classList.toggle("open");
        tr.setAttribute("aria-expanded", String(isOpen));
      });
    });

    // Copy email buttons inside view
    appRoot.querySelectorAll(".copy-email-btn").forEach((btn) => {
      btn.addEventListener("click", () => copyText(btn.dataset.email, "Email copied!"));
    });

    // Resume modal trigger
    const resumeBtn = document.getElementById("open-resume-btn");
    if (resumeBtn) resumeBtn.addEventListener("click", openResumeModal);

    // Contact form click tracking + Brevo auto-reply + Firebase log
    const form = document.getElementById("contact-form");
    if (form) {
      let clickTracked = false;
      form.addEventListener("focusin", (ev) => {
        if (clickTracked) return;
        clickTracked = true;
        if (window.DHAVAL_FIREBASE) {
          window.DHAVAL_FIREBASE.trackEvent("form_click", { field: ev.target?.name || "contact_form" });
        }
      });

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = form.name.value.trim();
        const email = form.email.value.trim();
        const org = form.org.value.trim();
        const service = form.service.value;
        const scope = form.scope.value;
        const timeline = form.timeline.value;
        const notes = form.notes.value.trim();
        const fb = document.getElementById("form-feedback");
        const submitBtn = form.querySelector(".contact-submit");

        if (!name || !email || !notes) {
          fb.textContent = "Please fill in your name, email, and project notes first.";
          fb.classList.add("show");
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = "Sending...";

        let emailStatus = "pending";
        let emailError = "";
        let messageId = "";
        const geo = window.DHAVAL_FIREBASE ? await window.DHAVAL_FIREBASE.getGeoInfo() : {};
        const locationStr = [geo.city, geo.countryName || geo.country].filter(Boolean).join(", ") || "Unknown";
        const deviceStr = window.DHAVAL_FIREBASE ? window.DHAVAL_FIREBASE.getDeviceType() : "Unknown";

        try {
          const resp = await fetch("/api/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, org, service, scope, timeline, notes, location: locationStr, device: deviceStr }),
          });
          const result = await resp.json().catch(() => ({}));
          if (resp.ok && result.ok) {
            emailStatus = "delivered";
            messageId = result.visitorMessageId || "";
          } else {
            emailStatus = "failed";
            emailError = result.error || `HTTP ${resp.status}`;
          }
        } catch (err) {
          emailStatus = "failed";
          emailError = err?.message || "Serverless API unavailable locally";
        }

        let saved = false;
        if (window.DHAVAL_FIREBASE) {
          try {
            await window.DHAVAL_FIREBASE.saveEnquiry({ name, email, org, service, scope, timeline, notes, emailStatus });
            saved = true;
            await window.DHAVAL_FIREBASE.saveEmailLog({
              to: email,
              subject: "We received your message — Dhaval Soni",
              kind: "auto-reply",
              status: emailStatus,
              messageId,
              error: emailError,
            });
          } catch (fe) {
            console.warn("Firebase save skipped:", fe?.message || fe);
          }
        }

        submitBtn.disabled = false;
        submitBtn.textContent = "Send enquiry";

        if (emailStatus === "delivered") {
          fb.innerHTML = `Message received, <strong>${escHtml(name)}</strong>! A confirmation email has been sent to <strong>${escHtml(email)}</strong> — I will respond shortly.`;
          form.reset();
          showToast("Email sent & saved!");
        } else {
          const subject = encodeURIComponent(`Portfolio Enquiry — ${service} (${name})`);
          const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\nService: ${service}\n\n${notes}`);
          console.warn("Email not sent:", emailError);
          const lead = saved ? `Thanks, <strong>${escHtml(name)}</strong>! Your enquiry has been received.` : `Sorry, <strong>${escHtml(name)}</strong>, your message could not be sent.`;
          fb.innerHTML = `${lead} You can also <a href="mailto:${escHtml(DATA.profile.email)}?subject=${subject}&body=${body}" style="text-decoration:underline;font-weight:700;">email me directly</a>.`;
          if (saved) form.reset();
          showToast(saved ? "Enquiry received!" : "Please email me directly");
        }
        fb.classList.add("show");
      });
    }

    // Admin login & dashboard controls
    const adminLoginForm = document.getElementById("admin-login-form");
    if (adminLoginForm) {
      adminLoginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("adm-email").value.trim();
        const password = document.getElementById("adm-pass").value;
        adminState.error = "";
        try {
          const resp = await fetch("/api/admin-auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data.ok) {
            adminState.authed = true;
            adminState.token = data.token;
            sessionStorage.setItem("dhaval_admin_token", data.token);
            renderCurrent("admin");
            return;
          }
          adminState.error = data.error || "Invalid credentials.";
        } catch {
          adminState.error = "Admin auth API (/api/admin-auth) requires Vercel deployment or vercel dev.";
        }
        renderCurrent("admin");
      });
    }

    appRoot.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adminState.tab = btn.dataset.adminTab;
        renderCurrent("admin");
      });
    });

    const calPrev = document.getElementById("cal-prev");
    const calNext = document.getElementById("cal-next");
    if (calPrev) {
      calPrev.addEventListener("click", () => {
        adminState.selectedDay = null;
        const { y, m } = adminState.calMonth;
        adminState.calMonth = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 };
        renderCurrent("admin");
      });
    }
    if (calNext) {
      calNext.addEventListener("click", () => {
        adminState.selectedDay = null;
        const { y, m } = adminState.calMonth;
        adminState.calMonth = m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 };
        renderCurrent("admin");
      });
    }
    appRoot.querySelectorAll("[data-cal-day]").forEach((b) => {
      b.addEventListener("click", () => {
        const d = Number(b.dataset.calDay);
        adminState.selectedDay = adminState.selectedDay === d ? null : d;
        renderCurrent("admin");
      });
    });

    const logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        adminState.authed = false;
        adminState.token = "";
        sessionStorage.removeItem("dhaval_admin_token");
        if (adminState.unsub) { adminState.unsub(); adminState.unsub = null; }
        renderCurrent("admin");
      });
    }
  }

  /* ---------------- Lightbox for 15 Graphic Designs ---------------- */
  const lightbox = document.getElementById("lightbox");
  function openLightbox(idx) {
    activeLightboxIdx = (idx + DATA.graphicDesigns.length) % DATA.graphicDesigns.length;
    const item = DATA.graphicDesigns[activeLightboxIdx];
    document.getElementById("lightbox-img").src = item.src;
    document.getElementById("lightbox-img").alt = item.title;
    document.getElementById("lightbox-tag").textContent = `Graphic Design · ${String(activeLightboxIdx + 1).padStart(2, "0")} / ${DATA.graphicDesigns.length}`;
    document.getElementById("lightbox-title").textContent = item.title;
    document.getElementById("lightbox-desc").textContent = item.desc;
    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");
  }
  function closeLightbox() {
    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");
  }
  document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
  document.getElementById("lightbox-close-bg").addEventListener("click", closeLightbox);
  document.getElementById("lightbox-prev").addEventListener("click", () => openLightbox(activeLightboxIdx - 1));
  document.getElementById("lightbox-next").addEventListener("click", () => openLightbox(activeLightboxIdx + 1));

  /* ---------------- Printable Resume Modal ---------------- */
  const resumeModal = document.getElementById("resume-modal");
  function openResumeModal() {
    document.getElementById("resume-body").innerHTML = `
      <h2>${escHtml(DATA.profile.name)}</h2>
      <p style="margin:6px 0 0; color:var(--muted);">UI/UX Designer &middot; Full-Stack Web &amp; Android Developer &middot; ${escHtml(DATA.profile.location)} &middot; ${escHtml(DATA.profile.email)}</p>
      <p style="margin:4px 0 0; font-size:12.5px;">LinkedIn: linkedin.com/in/dhaval-soni-93b6a8296 &nbsp;|&nbsp; GitHub: github.com/dhaval119 &nbsp;|&nbsp; Behance: behance.net/sonidhaval &nbsp;|&nbsp; Instagram: @dhaval._.119</p>

      <h4>Summary</h4>
      <p>BCA Graduate focused on turning complex workflows into clean interfaces, practical Android applications, and AI-powered web platforms. Certified by IBM, Cisco, and Canva with published UI/UX work reaching visitors across 26+ countries.</p>

      <h4>Selected Projects</h4>
      <ul>
        ${DATA.projects.map((p) => `<li><strong>${escHtml(p.title)} (${escHtml(p.year)}):</strong> ${escHtml(p.tagline)} <em>[${escHtml(p.stack.join(", "))}]</em></li>`).join("")}
      </ul>

      <h4>Education &amp; Certifications</h4>
      <ul>
        ${DATA.journey.slice(1).map((j) => `<li><strong>${escHtml(j.title)}</strong> — ${escHtml(j.org)}: ${escHtml(j.desc)}</li>`).join("")}
      </ul>

      <h4>Core Toolkit</h4>
      <p>${DATA.tools.map((t) => `${escHtml(t.name)} (${escHtml(t.role)})`).join(" · ")}</p>
    `;
    resumeModal.classList.add("open");
    resumeModal.setAttribute("aria-hidden", "false");
  }
  function closeResumeModal() {
    resumeModal.classList.remove("open");
    resumeModal.setAttribute("aria-hidden", "true");
  }
  document.getElementById("resume-close").addEventListener("click", closeResumeModal);
  document.getElementById("resume-close-bg").addEventListener("click", closeResumeModal);
  document.getElementById("print-resume-btn").addEventListener("click", () => window.print());

  /* ---------------- Global Click Delegation for Routes ---------------- */
  document.addEventListener("click", (e) => {
    const routeEl = e.target.closest("[data-route]");
    if (routeEl && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      navigate(routeEl.dataset.route, true);
      return;
    }
  });

  // Footer copy email & back-to-top & overview
  document.querySelectorAll("#site-footer .copy-email-btn").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.dataset.email, "Email copied!"));
  });
  document.getElementById("back-to-top").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.getElementById("open-overview-footer").addEventListener("click", () => toggleOverview(true));
  tbZoom.addEventListener("click", () => toggleOverview());

  /* ---------------- Keyboard Shortcuts (Matching video tooltips!) ---------------- */
  window.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    if (e.key === "Escape") {
      if (lightbox.classList.contains("open")) { closeLightbox(); return; }
      if (resumeModal.classList.contains("open")) { closeResumeModal(); return; }
      toggleOverview();
      return;
    }
    if (lightbox.classList.contains("open")) {
      if (e.key === "ArrowLeft") openLightbox(activeLightboxIdx - 1);
      if (e.key === "ArrowRight") openLightbox(activeLightboxIdx + 1);
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "h") navigate("home");
    else if (k === "w") navigate("work");
    else if (k === "a") navigate("about");
    else if (k === "j") navigate("journal");
    else if (k === "c") navigate("contact");
    else if (k === "i") inspectToggle.click();
  });

  window.addEventListener("popstate", () => {
    const r = parseHash();
    currentRoute = r;
    renderCurrent(r);
  });

  window.addEventListener("resize", () => {
    if (currentRoute === "home") drawNodeWires();
    hideInspector();
  });

  /* ---------------- Boot! ---------------- */
  initFooterSpotlight();
  updateClocks();
  setInterval(updateClocks, 15000);

  currentRoute = parseHash();
  if (adminState.token) {
    fetch("/api/admin-auth", { headers: { Authorization: `Bearer ${adminState.token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) { adminState.authed = true; if (currentRoute === "admin") renderCurrent("admin"); }
      })
      .catch(() => {});
  }
  viewportShell.classList.add("boot-zoom");
  renderCurrent(currentRoute);
  setTimeout(() => {
    if (window.DHAVAL_FIREBASE) window.DHAVAL_FIREBASE.trackVisit(currentRoute);
  }, 500);
  setTimeout(() => viewportShell.classList.remove("boot-zoom"), 1150);
})();
