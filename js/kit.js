/* UI-Kit · Verhalten (ohne Abhängigkeiten, CSP-tauglich: als externe Datei laden)
   <script src="js/kit.js" defer></script>
   Module: Navigation · Consent · Zwei-Klick-Embeds · Concept-Store-Rack · Theme-Schalter (nur Kit-Vorschau) */
(() => {
  "use strict";

  /* ---------- Mobile Navigation ---------- */
  document.querySelectorAll("[data-nav-toggle]").forEach((btn) => {
    const nav = document.getElementById(btn.getAttribute("aria-controls"));
    if (!nav) return;
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      btn.setAttribute("aria-expanded", String(open));
      nav.dataset.open = String(open);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.dataset.open === "true") {
        btn.setAttribute("aria-expanded", "false");
        nav.dataset.open = "false";
        btn.focus();
      }
    });
  });

  /* ---------- Consent (§ 25 TDDDG) ----------
     Kategorien frei definierbar. Skripte, die Einwilligung brauchen:
     <script type="text/plain" data-consent="statistik" data-src="/js/analytics.js"></script>
     Gespeichert wird nur die Entscheidung (technisch notwendig) – 6 Monate gültig. */
  const KEY = "consent.v1";
  const MAX_AGE = 1000 * 60 * 60 * 24 * 182;
  const banner = document.querySelector("[data-consent]");

  const read = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      return v && Date.now() - v.ts < MAX_AGE ? v : null;
    } catch { return null; }
  };
  const activate = (choice) => {
    document.querySelectorAll('script[type="text/plain"][data-consent]').forEach((s) => {
      if (!choice.cats[s.dataset.consent]) return;
      const n = document.createElement("script");
      if (s.dataset.src) n.src = s.dataset.src; else n.textContent = s.textContent;
      s.replaceWith(n);
    });
    document.dispatchEvent(new CustomEvent("consent:change", { detail: choice }));
  };
  const save = (cats) => {
    const choice = { ts: Date.now(), cats };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch {}
    activate(choice);
    close();
  };
  let lastFocus = null;
  const open = () => {
    if (!banner) return;
    lastFocus = document.activeElement;
    const current = read();
    banner.querySelectorAll("input[data-cat]").forEach((i) => { i.checked = !!(current && current.cats[i.dataset.cat]); });
    banner.hidden = false;
    banner.querySelector("h2, [tabindex='-1']")?.focus();
  };
  const close = () => {
    if (!banner) return;
    banner.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };

  if (banner) {
    const cats = () => [...banner.querySelectorAll("input[data-cat]")];
    banner.querySelector("[data-consent-accept]")?.addEventListener("click", () =>
      save(Object.fromEntries(cats().map((i) => [i.dataset.cat, true]))));
    banner.querySelector("[data-consent-reject]")?.addEventListener("click", () =>
      save(Object.fromEntries(cats().map((i) => [i.dataset.cat, false]))));
    banner.querySelector("[data-consent-save]")?.addEventListener("click", () =>
      save(Object.fromEntries(cats().map((i) => [i.dataset.cat, i.checked]))));
    banner.addEventListener("keydown", (e) => { if (e.key === "Escape" && read()) close(); });
    const existing = read();
    if (existing) activate(existing); else open();
  }
  document.querySelectorAll("[data-consent-open]").forEach((b) => b.addEventListener("click", open));

  /* ---------- Zwei-Klick-Embeds ----------
     <div class="embed-consent" data-embed-src="https://www.youtube-nocookie.com/embed/ID" data-embed-title="Video: …"> … <button data-embed-load>…</button></div> */
  document.querySelectorAll("[data-embed-src]").forEach((box) => {
    box.querySelector("[data-embed-load]")?.addEventListener("click", () => {
      const f = document.createElement("iframe");
      f.src = box.dataset.embedSrc;
      f.title = box.dataset.embedTitle || "Eingebetteter Inhalt";
      f.loading = "lazy";
      f.allow = "fullscreen";
      f.referrerPolicy = "strict-origin-when-cross-origin";
      box.replaceChildren(f);
      f.focus();
    });
  });

  /* ---------- Concept-Store-Rack ---------- */
  document.querySelectorAll("[data-rack]").forEach((rack) => {
    const items = [...rack.querySelectorAll("[data-product]")];
    const detail = document.getElementById(rack.dataset.rack);
    if (!detail) return;
    const show = (btn) => {
      items.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      const p = btn.dataset;
      const img = detail.querySelector("[data-d-img]");
      if (img && p.img) { img.src = p.img; img.alt = p.alt || ""; }
      const set = (sel, v) => { const el = detail.querySelector(sel); if (el) el.textContent = v || ""; };
      set("[data-d-name]", p.name); set("[data-d-price]", p.price); set("[data-d-text]", p.text);
      if (p.color) detail.style.setProperty("--c", p.color);
    };
    items.forEach((b) => b.addEventListener("click", () => show(b)));
  });

  /* ---------- Theme-Schalter (nur Kit-Vorschau) ---------- */
  document.querySelectorAll("[data-theme-set]").forEach((btn, _, all) => {
    btn.addEventListener("click", () => {
      document.documentElement.dataset.theme = btn.dataset.themeSet;
      all.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    });
  });
})();

/* ---------- Bewegung: Tilt + magnetische Buttons (nur Maus, nicht bei reduzierter Bewegung) ---------- */
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(pointer: fine)").matches) return;
  document.querySelectorAll("[data-tilt]").forEach((el) => {
    const max = parseFloat(el.dataset.tilt) || 6;
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add("is-tilting");
      el.style.setProperty("--ry", `${(x - 0.5) * max}deg`);
      el.style.setProperty("--rx", `${(0.5 - y) * max}deg`);
      el.style.setProperty("--mx", `${x * 100}%`);
      el.style.setProperty("--my", `${y * 100}%`);
      el.style.setProperty("--glare", "1");
    });
    el.addEventListener("pointerleave", () => {
      el.classList.remove("is-tilting");
      ["--rx", "--ry"].forEach((p) => el.style.setProperty(p, "0deg"));
      el.style.setProperty("--glare", "0");
    });
  });
  document.querySelectorAll("[data-magnetic]").forEach((el) => {
    const s = parseFloat(el.dataset.magnetic) || 0.25;
    el.style.transition = "transform 260ms cubic-bezier(0.16,1,0.3,1)";
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--tx", `${(e.clientX - r.left - r.width / 2) * s}px`);
      el.style.setProperty("--ty", `${(e.clientY - r.top - r.height / 2) * s}px`);
    });
    el.addEventListener("pointerleave", () => { el.style.setProperty("--tx", "0px"); el.style.setProperty("--ty", "0px"); });
  });
})();

/* ---------- Preisrechner, Kartenfächer (Touch), flüssige Kante ---------- */
(() => {
  // Preisrechner: <div data-price-calc data-base="0" data-per="0.5" data-currency="EUR"> mit
  // <input type="range" data-calc-input> und <output data-calc-total>, <output data-calc-amount>
  const fmt = (v, cur) => new Intl.NumberFormat("de-DE", { style: "currency", currency: cur, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v);
  document.querySelectorAll("[data-price-calc]").forEach((box) => {
    const input = box.querySelector("[data-calc-input]");
    const total = box.querySelector("[data-calc-total]");
    const amount = box.querySelector("[data-calc-amount]");
    const base = parseFloat(box.dataset.base) || 0, per = parseFloat(box.dataset.per) || 0, cur = box.dataset.currency || "EUR";
    const update = () => {
      const n = Number(input.value);
      if (amount) amount.textContent = n.toLocaleString("de-DE");
      if (total) total.textContent = fmt(base + n * per, cur);
      input.setAttribute("aria-valuetext", `${n.toLocaleString("de-DE")} – ${fmt(base + n * per, cur)}`);
    };
    input.addEventListener("input", update);
    update();
  });

  // Kartenfächer: auf Touch-Geräten per Tippen öffnen
  document.querySelectorAll("[data-fan]").forEach((fan) => {
    fan.addEventListener("click", () => fan.classList.toggle("is-open"));
  });

  // Flüssige Kante: Formular füllt nach dem Absenden die ganze Fläche (Demo ohne Versand)
  document.querySelectorAll("[data-liquid]").forEach((box) => {
    const form = box.querySelector("form[data-liquid-demo]");
    if (!form) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      box.classList.add("is-flooded");
      const msg = box.querySelector("[data-liquid-done]");
      if (msg) { msg.hidden = false; msg.focus(); }
    });
  });
})();

/* ---------- Einblenden: Abschnitte kommen unscharf herein und setzen sich ---------- */
(() => {
  const els = document.querySelectorAll("[data-reveal]");
  if (!els.length || matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("js-reveal");
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -12% 0px" });
  els.forEach((el) => io.observe(el));
})();
