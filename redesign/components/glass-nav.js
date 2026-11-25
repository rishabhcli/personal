/*
  <glass-nav> — the floating liquid-glass pill that holds the site's sections.

  Usage (a classic script, so it also works when a page is opened from disk):

    <script src="components/glass-nav.js" defer></script>
    <glass-nav label="Primary">
      <a href="home.html#notes">Build notes</a>
      <a href="about.html" aria-current="page">About</a>
      <a href="resume.html">Résumé</a>
      <a href="mailto:hello@rishabhb.dev">Email</a>
    </glass-nav>

  Mark any dark area of the page with data-tone="dark" (a dark screenshot, for example), and the glass turns
  dark with light text while it floats over that area.

  How it behaves:
  - It is a long pill, 48 px tall with fully round ends, centered 12 px from the top.
  - The glass is one layer. In Chromium browsers a single SVG filter blurs the backdrop and bends it at the
    rim with a displacement map made for the pill's own size; other browsers get the same layer as a CSS blur.
  - At the very top of the page the glass, rim, and shadow fade out, so the section names sit on the page.
  - Scrolling down slides the pill away; scrolling up brings it back as glass.
  - Every change is a transform, opacity, or color transition, and scroll work runs at most once per frame.
  The links stay ordinary light-DOM anchors, so they keep working, and stay accessible, without JavaScript.
*/
(() => {
  if (customElements.get("glass-nav")) return;

  const CSS = `
glass-nav { position: fixed; z-index: 60; top: 12px; left: 0; right: 0; margin-inline: auto; width: max-content; max-width: calc(100vw - 16px); display: block;
  --gn-height: 48px; --gn-pad: 26px; --gn-gap: 30px;
  --gn-ink: #1f1b15; --gn-tint: rgb(255 253 248 / 0.4); --gn-focus: #7a5c22;
  --gn-font: "Literata", "Iowan Old Style", Palatino, Georgia, serif;
  --gn-ease: cubic-bezier(.22, 1, .36, 1);
  transform: translate3d(0, 0, 0); transition: transform .5s var(--gn-ease); will-change: transform; }
glass-nav.gn-dark { --gn-ink: #f4efe4; --gn-tint: rgb(24 21 17 / 0.42); --gn-focus: #d4b36c; }
glass-nav.gn-hidden { transform: translate3d(0, calc(-100% - 20px), 0); transition-duration: .42s; }
glass-nav:not(:defined) { display: flex; gap: 28px; justify-content: center; padding: 14px 0; }
glass-nav .gn { position: relative; height: var(--gn-height); border-radius: 999px; }
glass-nav .gn-shadow, glass-nav .gn-glass, glass-nav .gn-rim { position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  transition: opacity .45s ease, background-color .35s ease; }
glass-nav .gn-shadow { box-shadow: 0 1px 2px rgb(31 27 21 / 0.06), 0 10px 26px -14px rgb(31 27 21 / 0.4); }
glass-nav .gn-glass { background-color: var(--gn-tint);
  -webkit-backdrop-filter: blur(8px) saturate(1.6); backdrop-filter: blur(8px) saturate(1.6); }
glass-nav.gn-refract .gn-glass { -webkit-backdrop-filter: var(--gn-filter); backdrop-filter: var(--gn-filter); }
glass-nav .gn-rim { width: 100%; height: 100%; overflow: visible; }
glass-nav.gn-top .gn-shadow, glass-nav.gn-top .gn-glass, glass-nav.gn-top .gn-rim { opacity: 0; }
glass-nav.gn-hidden .gn-shadow, glass-nav.gn-hidden .gn-glass, glass-nav.gn-hidden .gn-rim { transition: opacity 0s linear .5s, background-color 0s; }
glass-nav .gn-row { position: relative; z-index: 2; height: 100%; display: flex; align-items: center; justify-content: space-between;
  gap: var(--gn-gap); padding: 0 var(--gn-pad); }
glass-nav .gn-row > a { position: relative; display: inline-flex; align-items: center; min-height: 44px; white-space: nowrap;
  font: 500 17px/1 var(--gn-font); letter-spacing: -0.003em; color: var(--gn-ink); text-decoration: none;
  background-image: linear-gradient(currentColor, currentColor); background-size: 0% 1px; background-position: 100% calc(50% + 0.72em); background-repeat: no-repeat;
  transition: background-size .5s var(--gn-ease), color .35s ease; }
glass-nav .gn-row > a:hover, glass-nav .gn-row > a:focus-visible, glass-nav .gn-row > a[aria-current="page"] { background-size: 100% 1px; background-position: 0 calc(50% + 0.72em); }
glass-nav .gn-row > a:focus-visible { outline: 1px solid var(--gn-focus); outline-offset: 4px; border-radius: 3px; }
@media (max-width: 600px) {
  glass-nav { --gn-pad: 20px; --gn-gap: 18px; }
  glass-nav .gn-row > a { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  glass-nav, glass-nav .gn-shadow, glass-nav .gn-glass, glass-nav .gn-rim, glass-nav .gn-row > a { transition: none; }
}`;

  let uid = 0;

  // Displacement map for a stadium (a pill with round ends): neutral grey in the middle, and the edge normal
  // encoded inside a thin bezel. Used with a negative scale, the rim magnifies what sits behind it toward the
  // center the way the edge of a convex lens does, and no sample ever falls outside the pill.
  function displacementMap(w, h, bezel) {
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d"); const img = ctx.createImageData(W, H); const d = img.data;
    const r = H / 2, hw = W / 2;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const px = x + 0.5 - hw, py = y + 0.5 - r;
        const qx = Math.max(Math.abs(px) - (hw - r), 0);           // distance past the straight section
        const len = Math.hypot(qx, py);
        const sd = len - r;                                        // negative inside the pill
        let nx = 0, ny = 0;
        if (sd < 0 && sd > -bezel && len > 0) {
          nx = (qx / len) * (Math.sign(px) || 1); ny = py / len;
          const t = 1 + sd / bezel; const m = t * t * (3 - 2 * t);  // smoothstep, strongest at the rim
          nx *= m; ny *= m;
        }
        const i = (y * W + x) * 4;
        d[i] = 128 + nx * 127; d[i + 1] = 128 + ny * 127; d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  // The rim: a hairline around the pill, brightest along the upper-left and lower-right, where light catches glass.
  function rimSVG(w, h, id) {
    const r = h / 2;
    const path = `M${r} 0.6 H${w - r} A${r - 0.6} ${r - 0.6} 0 0 1 ${w - r} ${h - 0.6} H${r} A${r - 0.6} ${r - 0.6} 0 0 1 ${r} 0.6 Z`;
    return `<svg class="gn-rim" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <defs><linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.25"/>
        <stop offset="0.65" stop-color="#fff" stop-opacity="0.2"/><stop offset="1" stop-color="#fff" stop-opacity="0.8"/>
      </linearGradient></defs>
      <path d="${path}" fill="none" stroke="rgb(31 27 21 / 0.10)" stroke-width="1"/>
      <path d="${path}" fill="none" stroke="url(#${id}-rim)" stroke-width="1.1" transform="translate(0 0.4)"/>
    </svg>`;
  }

  // Refraction through backdrop-filter: url() is a Chromium feature. Other engines keep the CSS blur.
  const canRefract = !!(navigator.userAgentData && navigator.userAgentData.brands &&
    navigator.userAgentData.brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)));

  class GlassNav extends HTMLElement {
    connectedCallback() {
      if (this.built) return;
      this.built = true;
      if (!document.getElementById("glass-nav-style")) {
        const st = document.createElement("style"); st.id = "glass-nav-style"; st.textContent = CSS; document.head.append(st);
      }
      this.id ||= `glass-nav-${++uid}`;
      const links = [...this.querySelectorAll(":scope > a")];
      this.setAttribute("role", "navigation");
      this.setAttribute("aria-label", this.getAttribute("label") || "Primary");
      this.innerHTML = `
        <div class="gn">
          <div class="gn-shadow"></div>
          <div class="gn-glass"></div>
          <div class="gn-rimwrap"></div>
          <div class="gn-row"></div>
        </div>`;
      this.pill = this.querySelector(".gn");
      this.querySelector(".gn-row").append(...links);

      if (canRefract) {
        this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        this.svg.setAttribute("width", "0"); this.svg.setAttribute("height", "0"); this.svg.setAttribute("aria-hidden", "true");
        this.svg.style.position = "absolute";
        this.svg.innerHTML = `<filter id="${this.id}-glass" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.4" edgeMode="duplicate" result="soft"/>
          <feImage result="map" preserveAspectRatio="none"/>
          <feDisplacementMap in="soft" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="bent"/>
          <feColorMatrix in="bent" type="saturate" values="1.5"/>
        </filter>`;
        document.body.append(this.svg);
      }

      const layout = () => {
        const box = this.pill.getBoundingClientRect();
        const w = Math.round(box.width), h = Math.round(box.height);
        if (!w || !h) return;
        this.querySelector(".gn-rimwrap").innerHTML = rimSVG(w, h, this.id);
        if (this.svg) {
          const fe = this.svg.querySelector("feImage"), dm = this.svg.querySelector("feDisplacementMap");
          fe.setAttribute("href", displacementMap(w, h, Math.round(h * 0.26)));
          fe.setAttribute("x", "0"); fe.setAttribute("y", "0"); fe.setAttribute("width", String(w)); fe.setAttribute("height", String(h));
          // A negative scale samples toward the center, like convex glass, so every sample stays inside the pill.
          dm.setAttribute("scale", String(-Math.round(h * 0.34)));
          this.style.setProperty("--gn-filter", `url(#${this.id}-glass)`);
          this.classList.add("gn-refract");
        }
      };
      new ResizeObserver(layout).observe(this.pill);
      if (document.fonts) document.fonts.ready.then(layout);

      // Tone: dark glass with light text while the pill's resting line crosses an area marked data-tone="dark".
      const tone = () => {
        const darks = document.querySelectorAll('[data-tone="dark"]');
        if (!darks.length) return;
        const pr = this.pill.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(this).top) + this.pill.offsetHeight / 2;
        let dark = false;
        for (const el of darks) {
          const r = el.getBoundingClientRect();
          if (r.top <= line && r.bottom >= line && r.left < pr.right && r.right > pr.left) { dark = true; break; }
        }
        this.classList.toggle("gn-dark", dark);
      };

      // Scroll: blend in at the top, slide away going down, come back going up. One update per frame.
      const TOP = 8, STEP = 6;
      let lastY = Math.max(0, scrollY), ticking = false;
      const apply = () => {
        ticking = false;
        const y = Math.max(0, scrollY);
        tone();
        const atTop = y <= TOP;
        this.classList.toggle("gn-top", atTop);
        if (atTop) { this.classList.remove("gn-hidden"); lastY = y; return; }
        const dy = y - lastY;
        if (Math.abs(dy) < STEP) return;
        this.classList.toggle("gn-hidden", dy > 0 && !this.contains(document.activeElement));
        lastY = y;
      };
      const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(apply); } };
      addEventListener("scroll", schedule, { passive: true });
      addEventListener("resize", schedule, { passive: true });
      this.addEventListener("focusin", () => this.classList.remove("gn-hidden"));
      this.classList.toggle("gn-top", Math.max(0, scrollY) <= TOP);
      tone();
    }
    disconnectedCallback() { this.svg?.remove(); }
  }
  customElements.define("glass-nav", GlassNav);
})();
