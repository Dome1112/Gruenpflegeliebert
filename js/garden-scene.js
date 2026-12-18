/* Grünpflege Liebert · Hero-Szene
   Ein Gärtner kommt von links, schneidet den Kugelbusch mit der Heckenschere,
   sammelt das Schnittgut auf und geht nach rechts ab. Danach treibt der Busch neu aus.
   Loop: 14,4 s. Arme und Beine per inverser Kinematik (Füße rutschen nicht, Hände greifen die Griffe).
   Barrierefreiheit: Pause-Knopf [data-garden-toggle] (WCAG 2.2.2). Die Szene startet immer links mit dem Auftritt
   des Gärtners, auch bei prefers-reduced-motion (Wunsch des Kunden): kleine Figur, kein Zoom, keine Parallaxe;
   außerhalb des Sichtbereichs und im Hintergrund-Tab wird nicht gerechnet. */
(() => {
  "use strict";
  const svg = document.querySelector("[data-garden]");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const r1 = (v) => Math.round(v * 10) / 10;

  /* ---------- Maße (viewBox 1100 × 440) ---------- */
  const LOOP = 14.4, GY = 404, BX = 550, BY = 334, BR = 72, G = 1100;
  const THIGH = 48, SHIN = 46, ANKLE = 6, TORSO = 58, UPPER = 37, FORE = 36, TOOL = 105;
  const STRIDE = 40, STANCE = 0.6, CYCLE = (2 * STRIDE) / STANCE;
  const HIP_STAND = 98, HIP_LOW = 44;

  /* Zeitplan in Sekunden: von links kommen, linke Flanke und Scheitel schneiden,
     Schnittgut links und rechts vom Busch aufsammeln, nach rechts abgehen. */
  const TL = {
    inEnd: 2.6, raiseEnd: 3.3, trimEnd: 6.6, stowEnd: 7.05,
    pick1: [7.05, 7.62, 7.74, 8.3], move: [8.3, 9.15],
    pick2: [9.15, 9.72, 9.84, 10.4], out: [10.4, 13.25], regrow: 13.0,
  };
  const X_IN = -70, X_PICK2 = 574, X_OUT = 1180;
  let X_TRIM = 450, X_TRIM2 = 430; // Standplätze an der Flanke und für den Scheitel, werden unten aus der Haltung errechnet
  const TH0 = 154, TH1 = 78; // Schnittbahn: von der oberen Flanke (154°) über den Scheitel bis knapp dahinter (78°)

  /* ---------- Mathe ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
  const inOut = (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  const outBack = (k) => { k = clamp(k); const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const D2R = Math.PI / 180;
  const P = (x, y) => ({ x, y });
  const add = (a, b) => P(a.x + b.x, a.y + b.y);
  const sub = (a, b) => P(a.x - b.x, a.y - b.y);
  const mul = (a, s) => P(a.x * s, a.y * s);
  const len = (a) => Math.hypot(a.x, a.y);
  const norm = (a) => { const l = len(a) || 1; return P(a.x / l, a.y / l); };
  const lerpP = (a, b, k) => P(lerp(a.x, b.x, k), lerp(a.y, b.y, k));
  const rot = (p, deg) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return P(p.x * c - p.y * s, p.x * s + p.y * c); };
  let seed = 11;
  const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * (seed - 1)) / 2147483646; };

  /* Zwei-Glied-IK: Wurzel a, Ziel b, Längen l1/l2, side ±1 = Knick-Richtung */
  const ik = (a, b, l1, l2, side) => {
    const dv = sub(b, a);
    const d = clamp(len(dv), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
    const base = Math.atan2(dv.y, dv.x);
    const ang = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const j = P(a.x + l1 * Math.cos(base + side * ang), a.y + l1 * Math.sin(base + side * ang));
    const e = add(j, mul(norm(sub(b, j)), l2));
    return { j, e };
  };

  /* Weg mit Anfahren/Abbremsen (Trapez-Geschwindigkeit) */
  const travel = (t, t0, t1, x0, x1, ra, rb) => {
    const D = t1 - t0, tau = clamp(t - t0, 0, D), dist = x1 - x0;
    const V = dist / (D - ra / 2 - rb / 2);
    let s, v;
    if (tau < ra) { s = (V * tau * tau) / (2 * ra); v = (V * tau) / ra; }
    else if (tau <= D - rb) { s = (V * ra) / 2 + V * (tau - ra); v = V; }
    else { const r = D - tau; s = dist - (V * r * r) / (2 * rb); v = (V * r) / rb; }
    return { x: x0 + s, v: t < t0 || t > t1 ? 0 : v };
  };

  /* Bücken: runter, kurz halten, hoch */
  const pickCurve = (t, p) => (t < p[0] || t > p[3] ? 0 : t < p[1] ? inOut(seg(t, p[0], p[1])) : t < p[2] ? 1 : 1 - inOut(seg(t, p[2], p[3])));

  /* ---------- Schnittbahn der Heckenschere ----------
     Fünf ruhige Züge von unten nach oben (so schneidet man eine Kugel), dazwischen kurz absetzen.
     Die Klinge zeigt immer in Zugrichtung (im Uhrzeigersinn), sie kippt also nie um. */
  /* [Start, Ende, Winkel von, Winkel bis]. Nach dem zweiten Zug macht er einen Schritt
     (STEP): Standplätze werden so gesucht, dass die Arme bequem vor dem Körper bleiben. */
  const STROKES = [[3.3, 3.8, 154, 134], [3.95, 4.45, 134, 114], [4.9, 5.4, 114, 101], [5.52, 6.02, 101, 89], [6.12, 6.55, 89, 78]];
  const STEP = [4.45, 4.9]; // zwischen Flanke und Scheitel ein Schritt, damit die Arme bequem vor dem Körper bleiben
  const xWork = (t) => travel(t, STEP[0], STEP[1], X_TRIM, X_TRIM2, 0.2, 0.2);
  const strokeAt = (t) => {
    let th = STROKES[0][2], k = 0, active = false;
    for (const [a, b, th0, th1] of STROKES) {
      if (t >= b) th = th1;
      else if (t > a) { k = (t - a) / (b - a); th = lerp(th0, th1, inOut(k)); active = true; break; }
      else break;
    }
    return { th, k, active };
  };
  const thetaC = (t) => (t <= TL.raiseEnd ? TH0 : strokeAt(t).th);
  /* Berührpunkt auf der Kugel; zwischen den Zügen hebt die Klinge ein paar Pixel ab */
  const liftAt = (t) => { const s = strokeAt(t); return s.active ? 5 * (1 - Math.sin(Math.PI * s.k)) : 5; };
  const tipAt = (t) => { const th = thetaC(t) * D2R, r = BR + 3 + liftAt(t); return P(BX + r * Math.cos(th), BY - r * Math.sin(th)); };
  const cutTimeFor = (deg) => {
    let a = TL.raiseEnd, b = TL.trimEnd;
    for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (thetaC(m) > deg) a = m; else b = m; }
    return (a + b) / 2 + 0.04;
  };

  /* ---------- DOM ---------- */
  const layerSprigs = svg.querySelector("#sprigs");
  const layerHand = svg.querySelector("#hand-twigs");
  const gGard = svg.querySelector("#gardener");
  const gShadow = svg.querySelector("#gardener-shadow");
  const layerBits = svg.querySelector("#bits");
  if (!layerSprigs || !layerHand || !gGard) return;

  /* Leistung: Alles, was sich bewegt, kommt in eine eigene SVG-Ebene über der ruhenden Szene.
     Sonst zeichnet der Browser jedes Bild das komplette Laub neu (rund 770 000 Zeichen Pfaddaten),
     und die Animation hängt. Die ruhende Ebene wird so nur einmal gemalt. */
  const fx = document.createElementNS(NS, "svg");
  fx.setAttribute("class", "scene__fx");
  fx.setAttribute("aria-hidden", "true");
  fx.setAttribute("viewBox", svg.getAttribute("viewBox"));
  fx.setAttribute("preserveAspectRatio", svg.getAttribute("preserveAspectRatio"));
  svg.after(fx);
  /* Wolken bekommen je eine eigene kleine Ebene und treiben per CSS-Animation (site.css, .scene__cloud).
     Die läuft im Compositor, ganz ohne JavaScript und ohne Neumalen. */
  for (const id of ["cloud-a", "cloud-b"]) {
    const n = svg.querySelector("#" + id);
    if (!n) continue;
    const layer = document.createElementNS(NS, "svg");
    layer.setAttribute("class", "scene__cloud scene__cloud--" + id.slice(-1));
    layer.setAttribute("aria-hidden", "true");
    layer.setAttribute("viewBox", svg.getAttribute("viewBox"));
    layer.setAttribute("preserveAspectRatio", svg.getAttribute("preserveAspectRatio"));
    layer.appendChild(n);
    svg.after(layer);
  }
  for (const id of ["sprigs", "gardener-shadow", "gardener", "hand-twigs", "bits"]) {
    const n = svg.querySelector("#" + id);
    if (n) fx.appendChild(n);
  }

  /* Leistung: Die bewegten Teile werden nicht als SVG angezeigt, sondern pro Bild in ein Canvas
     gezeichnet. Das SVG oben bleibt unsichtbar als Modell (render() schreibt dort wie bisher die
     Attribute hinein). Chrome muss so pro Bild weder SVG-Stil noch -Layout noch -Malerei rechnen:
     auf schwachen Geräten (4× gedrosselte CPU) von rund 24 auf 60 Bilder pro Sekunde. */
  fx.setAttribute("class", "scene__model");
  const trimmerDef = svg.querySelector("#trimmer");
  if (trimmerDef) trimmerDef.setAttribute("data-sprite", "1");
  const cv = document.createElement("canvas");
  cv.className = "scene__fx";
  cv.setAttribute("aria-hidden", "true");
  fx.after(cv);
  let ctx = cv.getContext("2d");
  let cvW = 0, cvH = 0, dpr = 1;
  const fitCanvas = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    cvW = r.width; cvH = r.height;
    cv.width = Math.max(1, Math.round(cvW * dpr)); cv.height = Math.max(1, Math.round(cvH * dpr));
  };
  fitCanvas();
  if ("ResizeObserver" in window) new ResizeObserver(() => { fitCanvas(); paint(); }).observe(cv);

  const cache = new WeakMap();
  const memo = (n, key, src, make) => {
    let c = cache.get(n); if (!c) { c = {}; cache.set(n, c); }
    if (c[key + "#"] !== src) { c[key + "#"] = src; c[key] = make(src); }
    return c[key];
  };
  const parseTf = (s) => {
    const ops = []; const re = /(translate|rotate|scale)\(([^)]*)\)/g; let m;
    while ((m = re.exec(s))) ops.push([m[1], m[2].trim().split(/[\s,]+/).map(Number)]);
    return ops;
  };
  const applyTf = (ops) => {
    for (const [op, a] of ops) {
      if (op === "translate") ctx.translate(a[0], a[1] || 0);
      else if (op === "scale") ctx.scale(a[0], a.length > 1 ? a[1] : a[0]);
      else if (a.length === 3) { ctx.translate(a[1], a[2]); ctx.rotate(a[0] * D2R); ctx.translate(-a[1], -a[2]); }
      else ctx.rotate(a[0] * D2R);
    }
  };
  const num = (n, k, d = 0) => { const v = n.getAttribute(k); return v === null ? d : parseFloat(v); };
  /* Verläufe aus den <defs> der Szene (objectBoundingBox wie in SVG) */
  const gradOf = (id) => {
    const g = svg.querySelector("#" + id);
    if (!g) return null;
    return { radial: g.tagName === "radialGradient", x1: num(g, "x1", 0), y1: num(g, "y1", 0), x2: num(g, "x2", 1), y2: num(g, "y2", 0),
      stops: [...g.querySelectorAll("stop")].map((s) => [num(s, "offset", 0), s.getAttribute("stop-color") || "#000", num(s, "stop-opacity", 1)]) };
  };
  const rgba = (hex, a) => { const h = hex.replace("#", ""); const f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    return `rgba(${parseInt(f.slice(0, 2), 16)},${parseInt(f.slice(2, 4), 16)},${parseInt(f.slice(4, 6), 16)},${a})`; };
  const grads = {};
  const paintOf = (v, box) => {
    const m = /^url\(#([^)]+)\)$/.exec(v || "");
    if (!m) return v;
    const g = grads[m[1]] || (grads[m[1]] = gradOf(m[1]));
    if (!g) return "#000";
    let cg;
    if (g.radial) cg = ctx.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, 0.5);
    else cg = ctx.createLinearGradient(box.x + g.x1 * box.w, box.y + g.y1 * box.h, box.x + g.x2 * box.w, box.y + g.y2 * box.h);
    for (const [o, c, a] of g.stops) cg.addColorStop(o, rgba(c, a));
    return cg;
  };
  const pathBox = (d) => { const v = (d.match(/-?\d*\.?\d+/g) || []).map(Number); const xs = [], ys = [];
    for (let i = 0; i + 1 < v.length; i += 2) { xs.push(v[i]); ys.push(v[i + 1]); }
    const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x || 1, h: Math.max(...ys) - y || 1 }; };

  /* Feste Baugruppen (Zweige, Rumpf, Kopf, Heckenschere) werden einmal als kleines Bild vorgezeichnet
     und pro Frame nur noch verschoben und gedreht: ein drawImage statt bis zu acht Formen. */
  const boundsOf = (n, b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }) => {
    const add2 = (x, y, r) => { b.x0 = Math.min(b.x0, x - r); b.y0 = Math.min(b.y0, y - r); b.x1 = Math.max(b.x1, x + r); b.y1 = Math.max(b.y1, y + r); };
    const sw = num(n, "stroke-width", 0) / 2 + 1;
    const tag = n.tagName;
    if (tag === "g") for (const c of n.children) boundsOf(c, b);
    else if (tag === "circle") add2(num(n, "cx"), num(n, "cy"), num(n, "r") + sw);
    else if (tag === "ellipse") add2(num(n, "cx"), num(n, "cy"), Math.max(num(n, "rx"), num(n, "ry")) + sw);
    else if (tag === "rect") { add2(num(n, "x"), num(n, "y"), sw); add2(num(n, "x") + num(n, "width"), num(n, "y") + num(n, "height"), sw); }
    else if (tag === "line") { add2(num(n, "x1"), num(n, "y1"), sw + 4); add2(num(n, "x2"), num(n, "y2"), sw + 4); }
    else if (tag === "path") { const v = ((n.getAttribute("d") || "").match(/-?\d*\.?\d+/g) || []).map(Number); for (let i = 0; i + 1 < v.length; i += 2) add2(v[i], v[i + 1], sw); }
    return b;
  };
  let spriteScale = 2;
  const spriteOf = (n, st) => memo(n, "sprite", spriteScale, (k) => {
    const b = boundsOf(n), w = b.x1 - b.x0, h = b.y1 - b.y0;
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k));
    const keep = ctx; ctx = c.getContext("2d");
    ctx.setTransform(k, 0, 0, k, -b.x0 * k, -b.y0 * k);
    for (const ch of n.children) drawNode(ch, st, 1);
    ctx = keep;
    return { c, x: b.x0, y: b.y0, w, h };
  });
  const INH = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "fill-opacity", "stroke-dasharray"];
  const drawNode = (n, st, alpha) => {
    if (n.getAttribute("visibility") === "hidden") return;
    const op = n.getAttribute("opacity");
    const a = alpha * (op === null ? 1 : parseFloat(op));
    if (a <= 0.001) return;
    let s = st;
    for (const k of INH) { const v = n.getAttribute(k); if (v !== null) { if (s === st) s = Object.assign({}, st); s[k] = v; } }
    const tfs = n.getAttribute("transform");
    const tag = n.tagName;
    ctx.save();
    if (tfs) applyTf(memo(n, "tf", tfs, parseTf));
    if (tag === "g") {
      if (n.hasAttribute("data-sprite")) { const sp = spriteOf(n, s); ctx.globalAlpha = a; ctx.drawImage(sp.c, sp.x, sp.y, sp.w, sp.h); }
      else for (const c of n.children) drawNode(c, s, a);
      ctx.restore(); return;
    }
    if (tag === "use") {
      const ref = svg.querySelector(n.getAttribute("href"));
      if (ref) drawNode(ref, s, a);
      ctx.restore(); return;
    }
    let path = null, box = null, ellipse = null;
    if (tag === "path") { const d = n.getAttribute("d") || ""; path = memo(n, "p", d, (x) => new Path2D(x)); box = memo(n, "b", d, pathBox); }
    else if (tag === "circle" || tag === "ellipse") {
      const cx = num(n, "cx"), cy = num(n, "cy"), rx = tag === "circle" ? num(n, "r") : num(n, "rx"), ry = tag === "circle" ? rx : num(n, "ry");
      ellipse = { cx, cy, rx, ry }; box = { x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry };
      path = new Path2D(); path.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
    } else if (tag === "rect") {
      const x = num(n, "x"), y = num(n, "y"), w = num(n, "width"), h = num(n, "height"), r = Math.min(num(n, "rx"), w / 2, h / 2);
      box = { x, y, w, h }; path = new Path2D();
      if (path.roundRect) path.roundRect(x, y, w, h, r); else path.rect(x, y, w, h);
    } else if (tag === "line") {
      path = new Path2D(); path.moveTo(num(n, "x1"), num(n, "y1")); path.lineTo(num(n, "x2"), num(n, "y2"));
    } else { ctx.restore(); return; }

    const fill = s.fill === undefined ? "#000" : s.fill;
    if (fill !== "none" && tag !== "line") {
      ctx.globalAlpha = a * (s["fill-opacity"] !== undefined ? parseFloat(s["fill-opacity"]) : 1);
      const radial = /^url\(/.test(fill) && (grads[fill.slice(5, -1)] || (grads[fill.slice(5, -1)] = gradOf(fill.slice(5, -1)))) && grads[fill.slice(5, -1)].radial;
      if (radial && box) {
        /* radialer Verlauf im Rahmen der Form, wie objectBoundingBox in SVG */
        ctx.save(); ctx.translate(box.x, box.y); ctx.scale(box.w, box.h);
        ctx.fillStyle = paintOf(fill, box);
        if (ellipse) { ctx.beginPath(); ctx.ellipse(0.5, 0.5, 0.5, 0.5, 0, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(0, 0, 1, 1);
        ctx.restore();
      } else { ctx.fillStyle = paintOf(fill, box || { x: 0, y: 0, w: 1, h: 1 }); ctx.fill(path); }
    }
    const stroke = s.stroke;
    if (stroke && stroke !== "none") {
      ctx.globalAlpha = a * (s["stroke-opacity"] !== undefined ? parseFloat(s["stroke-opacity"]) : 1);
      ctx.strokeStyle = paintOf(stroke, box || { x: 0, y: 0, w: 1, h: 1 });
      ctx.lineWidth = s["stroke-width"] !== undefined ? parseFloat(s["stroke-width"]) : 1;
      ctx.lineCap = s["stroke-linecap"] || "butt";
      ctx.lineJoin = s["stroke-linejoin"] || "miter";
      ctx.setLineDash(s["stroke-dasharray"] ? s["stroke-dasharray"].split(/[\s,]+/).map(Number) : []);
      ctx.stroke(path);
    }
    ctx.restore();
  };
  function paint() {
    if (!cvW || !cvH) return;
    const vb = memo(fx, "vb", fx.getAttribute("viewBox") || "0 0 1 1", (v) => v.split(/[\s,]+/).map(Number));
    const sc = Math.max(cvW / vb[2], cvH / vb[3]); // preserveAspectRatio xMidYMid slice
    spriteScale = Math.min(6, Math.ceil(dpr * sc * 1.5 * 4) / 4);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ((cvW - vb[2] * sc) / 2 - vb[0] * sc), dpr * ((cvH - vb[3] * sc) / 2 - vb[1] * sc));
    for (const c of fx.children) drawNode(c, {}, 1);
  }

  /* Triebe (wachsen nach oben/außen, werden geschnitten, fallen, werden aufgesammelt) */
  /* 28 Äste gleichmäßig über die linke Rundung bis knapp über den Scheitel (160° … 82°), dort wo er schneidet; je Abschnitt mit Zufall
     versetzt, manche sitzen etwas weiter vorn auf der Kugel statt am Rand. So wirkt der Busch
     überall gleich ungeschnitten, ohne Klumpen und kahle Stellen. */
  const sprigAngles = Array.from({ length: 28 }, (_, i) => 160 - (i + 0.15 + 0.7 * ((i * 0.618) % 1)) * (78 / 28));
  const drawSprig = (parent, size) => {
    const g = el("g", { class: "sprig", "data-sprite": 1 }, parent);
    const L = 20 * size, b = rnd(-4, 4);
    el("path", { d: `M0 0 Q${r1(b)} ${r1(-L * 0.5)} ${r1(b * 0.6)} ${r1(-L)}`, fill: "none", stroke: "#86B07F", "stroke-width": 1.5, "stroke-linecap": "round" }, g);
    [0.34, 0.48, 0.62, 0.76, 0.9, 1].forEach((f, i) => {
      const y = -L * f, x = b * f * (1.2 - f), side = i % 2 ? 1 : -1;
      const a = i === 5 ? 0 : side * 48;
      el("ellipse", { cx: r1(x), cy: r1(y - 4), rx: 2.2, ry: 4.5, fill: i % 2 ? "#C2DEB1" : "#93C08E", transform: `rotate(${a} ${r1(x)} ${r1(y)})` }, g);
    });
    return g;
  };
  const sprigs = sprigAngles.map((deg, i) => {
    const d = deg + rnd(-2, 2), inset = 5 + 16 * rnd() ** 2;
    const a = P(BX + (BR - inset) * Math.cos(d * D2R), BY - (BR - inset) * Math.sin(d * D2R));
    const grow = lerp(d, 90, 0.32) + rnd(-10, 10);
    const left = d > 92;
    const s = {
      node: drawSprig(layerSprigs, rnd(0.65, 1.25)),
      a, rot0: 90 - grow, left,
      cut: cutTimeFor(Math.min(d, TH0)),
      landX: left ? rnd(486, 524) : rnd(606, 644),
      landRot: left ? rnd(-104, -76) : rnd(76, 104),
      vy0: rnd(-120, -60),
      grab: left ? TL.pick1[1] : TL.pick2[1],
      bdx: rnd(-6, 7), bdy: rnd(-4, 3), brot: rnd(150, 212),
      regrowAt: TL.regrow + i * 0.028,
    };
    const drop = GY - 3 - a.y;
    s.tl = (-s.vy0 + Math.sqrt(s.vy0 * s.vy0 + 2 * G * drop)) / G;
    return s;
  });

  /* Blattschnipsel beim Schneiden */
  const bits = Array.from({ length: 28 }, (_, i) => ({
    node: el("ellipse", { rx: 2.3, ry: 1.2, fill: i % 2 ? "#A6D49A" : "#CDE8BF", opacity: 0 }, layerBits),
    /* nur während der Züge */
    birth: ((s) => s[0] + (s[1] - s[0]) * (0.12 + 0.76 * ((Math.floor(i / 5) + 0.5) / 6)))(STROKES[i % 5]),
    vx: rnd(-50, 80), vy: rnd(-110, -40), spin: rnd(-600, 600), jx: rnd(-6, 6), jy: rnd(-6, 6),
  }));

  /* Gärtner: Teile in Zeichenreihenfolge.
     Gliedmaßen sind feste Knochen (Linien), die nur verschoben und gedreht werden. Früher wurde
     die Pfadform (d) pro Frame geändert; Chrome zeichnete solche Pfade bei Zeitsprüngen manchmal
     verspätet, dann standen Beine und Arme getrennt vom Körper. Transforms sind robust. */
  const limb = (color, width, parent, lens) => {
    const bones = lens.map((L) => {
      const g = el("g", {}, parent);
      el("line", { x1: 0, y1: 0, x2: L, y2: 0, stroke: color, "stroke-width": width, "stroke-linecap": "round" }, g);
      el("line", { x1: 1, y1: -width * 0.16, x2: L - 1, y2: -width * 0.16, stroke: "#fff", "stroke-opacity": 0.16, "stroke-width": width * 0.3, "stroke-linecap": "round" }, g);
      return g;
    });
    return (pts) => bones.forEach((g, i) => tf(g, pts[i], Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x) / D2R));
  };
  const toolBack = el("use", { href: "#trimmer" }, gGard);
  const farArm = limb("#B3A27E", 11, gGard, [UPPER, FORE]);
  const farGlove = el("circle", { r: 5.4, fill: "#A9C49B" }, gGard);
  const farLeg = limb("#6B7760", 15, gGard, [THIGH, SHIN]);
  const farBoot = el("path", { d: "M-8 -5 L7 -5 Q17 -4 18 2 L18 6 L-9 6 Q-11 6 -10 0 Z", fill: "#564F45" }, gGard);
  const nearLeg = limb("#7E8B6E", 15, gGard, [THIGH, SHIN]);
  const nearBoot = el("path", { d: "M-8 -5 L7 -5 Q17 -4 18 2 L18 6 L-9 6 Q-11 6 -10 0 Z", fill: "#4A443B" }, gGard);
  const torso = el("g", { "data-sprite": 1 }, gGard);
  el("path", { d: "M-12 5 C-15 -18 -17 -42 -14 -55 Q-7 -64 4 -63 Q14 -61 15 -49 C16 -33 15 -14 14 5 Z", fill: "url(#g-jacket)" }, torso);
  el("path", { d: "M-12 1 L14 1 L14 6 L-12 6 Z", fill: "#A8976F" }, torso);
  el("path", { d: "M2 -44 L12 -44 L12 -30 L2 -30 Z", fill: "none", stroke: "#A5946E", "stroke-width": 1.2, "stroke-opacity": 0.6 }, torso);
  const neck = el("line", { x1: 0, y1: 0, x2: 0, y2: -9, stroke: "#E9BE9C", "stroke-width": 8, "stroke-linecap": "round" }, gGard);
  const head = el("g", { "data-sprite": 1 }, gGard);
  el("circle", { r: 11.5, fill: "#F3CDB0" }, head);
  el("path", { d: "M-11 2 Q-13 8 -7 11 L-4 4 Z", fill: "#A9877A" }, head);
  el("ellipse", { cx: -1.5, cy: 1.5, rx: 2.4, ry: 3, fill: "#E6B497" }, head);
  el("path", { d: "M-12.2 -0.5 A12.2 12.2 0 0 1 12 -2.6 L20.5 -1.4 Q21 1.4 17 1.6 L-12.2 1.2 Z", fill: "#7FA77E" }, head);
  el("path", { d: "M-9 -6 Q-2 -12 6 -9", fill: "none", stroke: "#fff", "stroke-opacity": 0.14, "stroke-width": 2.2, "stroke-linecap": "round" }, head);
  const toolFront = el("use", { href: "#trimmer" }, gGard);
  const nearArm = limb("#CDBC97", 11, gGard, [UPPER, FORE]);
  const nearGlove = el("circle", { r: 5.6, fill: "#BBD2AD" }, gGard);

  /* ---------- Werkzeug zuerst, Körper folgt ----------
     So hält man eine Heckenschere: die hintere Hand (rechts, zum Betrachter) am Schaltergriff,
     die vordere Hand oben auf dem Bügelgriff. Ellbogen angewinkelt, Hände zwischen Hüfte und Brust,
     nie über der Schulter und nie ganz gestreckt. Die Bewegung kommt aus Knien und Hüfte.
     Die Klinge liegt an der Kugel an; wo sie anliegt (Klingenwurzel bis Spitze), wählt die
     Haltungssuche mit, damit die Griffe bequem vor dem Körper bleiben. */
  const grips = (pose) => ({ n: add(pose.R, rot(P(1, -12), pose.ang)), f: add(pose.R, rot(P(29.5, -18), pose.ang)) });
  /* Werkzeuglage aus Berührpunkt: c = Abstand vom hinteren Griff zum Berührpunkt auf der Klinge,
     q = Kippung gegen die Tangente (positiv = Spitze hebt sich, Hände tiefer). So hält man die
     Schere oben am Scheitel mit gesenkten Händen und schräg gestellter Klinge, wie ein Mensch. */
  const toolFrom = (tt, c, q = 0) => {
    const a = 90 - thetaC(tt) - q;
    const dir = P(Math.cos(a * D2R), Math.sin(a * D2R));
    return { R: sub(tipAt(tt), mul(dir, c)), ang: a, dir };
  };
  /* Schulterpunkt für Stand am Platz (keine Schritte) */
  const shoulderFor = (x, lean, crouch) => {
    const legMax = THIGH + SHIN - 0.6, sN = lerp(11, 14, crouch), sF = lerp(-9, 2, crouch);
    let hipH = Math.min(HIP_STAND, ANKLE + Math.sqrt(legMax * legMax - sN * sN), ANKLE + Math.sqrt(legMax * legMax - sF * sF));
    hipH = lerp(hipH, HIP_LOW, crouch);
    return P(x + TORSO * Math.sin(lean * D2R), GY - hipH - TORSO * Math.cos(lean * D2R));
  };
  const comfort = (tt, x, lean, crouch, c, q) => {
    const tool = toolFrom(tt, c, q), S = shoulderFor(x, lean, crouch), gr = grips(tool);
    let cost = 0.02 * (lean - 12) ** 2 + 40 * crouch * crouch + 0.002 * (c - 62) ** 2 + 0.01 * q * q; // lieber aus der Hüfte beugen als tief hocken
    for (const h of [gr.n, gr.f]) {
      const d = len(sub(h, S));
      cost += 0.25 * (d - 48) ** 2 + 30 * Math.max(0, d - 62) ** 2 + 8 * Math.max(0, 32 - d) ** 2;
      cost += 3 * Math.max(0, S.y - 6 - h.y) ** 2;      // Hände höchstens knapp über Schulterhöhe
      cost += 2 * Math.max(0, S.x + 10 - h.x) ** 2;     // vor dem Körper, nicht dahinter
    }
    /* Schere darf nicht in die Kugel eintauchen */
    for (let s = 0; s <= 104; s += 13) {
      const p = add(tool.R, mul(tool.dir, s)), dd = len(sub(p, P(BX, BY)));
      cost += 6 * Math.max(0, BR + 2 - dd) ** 2;
    }
    return cost;
  };
  /* Standplätze: Für jeden Abschnitt (Flanke, Scheitel) wird der Platz gesucht, an dem die
     Hände über den ganzen Zug bequem vor dem Körper bleiben. */
  const bestAt = (tt, x) => {
    let b = Infinity;
    for (let lean = 0; lean <= 36; lean += 4) for (let crouch = 0; crouch <= 0.8; crouch += 0.1)
      for (let c = 45; c <= 100; c += 5) for (let q = -10; q <= 30; q += 8)
        b = Math.min(b, comfort(tt, x, lean, crouch, c, q));
    return b;
  };
  const spotFor = (strokes) => {
    let best = Infinity, bx = 450;
    for (let x = 380; x <= 470; x += 6) {
      let s = 0;
      for (const [a, b] of strokes) for (let k = 0; k <= 1; k += 0.5) s += bestAt(lerp(a, b, k), x);
      if (s < best) { best = s; bx = x; }
    }
    return bx;
  };
  const SOLVE = new URLSearchParams(location.search).get("pose") === "neu"; // Prüfhilfe: Haltung neu rechnen (dauert ~1,5 s), Ergebnis in der Konsole
  if (SOLVE) X_TRIM = spotFor(STROKES.slice(0, 2)); else X_TRIM = 404;
  if (SOLVE) X_TRIM2 = spotFor(STROKES.slice(2)); else X_TRIM2 = 422;
  /* Einmal vorab über die Schneidezeit gerechnet: jeder Schritt sucht nur nahe am vorigen
     und zahlt für Sprünge, danach geglättet. So bewegt sich der Körper ruhig und stetig. */
  const BODY_DT = 0.02;
  const KEYS = ["lean", "crouch", "c", "q"];
  /* Vorab gerechnete Haltung (lean, crouch, c, q je 0,02 s). Neu rechnen mit ?pose=neu. */
  const BODY = [8.5,0.7,45,-10,8.8,0.7,45,-10,9,0.7,45,-10,9.3,0.69,45,-10,9.6,0.68,45,-10,9.9,0.68,45,-10,10.3,0.66,45.1,-10,10.6,0.65,45.5,-9.9,10.9,0.63,46,-9.8,11.2,0.61,46.7,-9.7,11.5,0.58,47.5,-9.6,11.8,0.56,48.5,-9.5,12,0.52,49.5,-9.4,12.2,0.49,50.7,-9.3,12.3,0.46,51.8,-9.1,12.4,0.43,53,-9,12.4,0.4,54.1,-8.9,12.5,0.36,55.3,-8.8,12.5,0.33,56.4,-8.7,12.5,0.3,57.5,-8.6,12.5,0.28,58.3,-8.5,12.5,0.25,58.8,-8.5,12.5,0.23,59.3,-8.5,12.5,0.22,59.7,-8.5,12.5,0.2,59.9,-8.5,12.5,0.19,60,-8.5,12.5,0.18,60,-8.5,12.5,0.18,60,-8.5,12.5,0.17,60,-8.6,12.6,0.16,60,-8.6,12.7,0.16,60,-8.7,12.8,0.16,60,-8.7,12.9,0.16,60.1,-8.8,13,0.16,60.3,-8.8,13.1,0.16,60.6,-8.9,13.2,0.16,60.9,-9,13.4,0.16,61.4,-9,13.5,0.15,62,-9,13.6,0.14,62.8,-9,13.7,0.14,63.8,-8.8,13.8,0.13,65.1,-8.5,13.9,0.12,66.5,-8,14,0.1,68.1,-7.5,14,0.09,69.8,-6.8,14,0.08,71.7,-6,13.9,0.07,73.5,-5.2,13.9,0.06,75.2,-4.3,13.8,0.04,77,-3.4,13.8,0.03,78.6,-2.4,13.7,0.02,80.1,-1.4,13.7,0.02,81.5,-0.4,13.6,0.01,82.6,0.6,13.5,0,83.5,1.5,13.5,0,84.2,2.3,13.4,0,84.8,3,13.4,0,85.2,3.6,13.3,0,85.4,4.1,13.1,0,85.4,4.5,13.1,0,85.3,4.9,13,0,85,5.2,13,0,84.7,5.6,12.9,0,84.2,5.9,12.8,0,83.7,6.2,12.8,0,83,6.4,12.7,0,82.2,6.8,12.6,0,81.2,7.1,12.5,0,80.2,7.4,12.3,0,79.2,7.8,12.1,0,78.1,8.1,11.9,0,77,8.5,11.8,0,75.8,8.9,11.6,0,74.7,9.2,11.3,0,73.6,9.6,11.1,0,72.7,9.8,10.9,0,71.9,10.1,10.7,0,71.2,10.4,10.4,0,70.6,10.5,10.2,0,70.2,10.5,10,0,69.9,10.5,9.8,0,69.8,10.5,9.8,0,69.7,10.4,9.8,0,69.7,10.4,9.8,0,69.8,10.3,9.8,0,70.2,10.2,9.8,0,70.6,10.1,9.8,0,71.2,10.1,9.9,0,71.8,10.1,10,0,72.5,10.1,10,0,73.4,10.2,9.9,0,74.5,10.4,9.8,0,75.9,10.6,9.6,0,77.3,10.9,9.4,0,78.8,11.3,9.2,0,80.3,11.8,9,0,81.7,12.3,8.8,0,83.2,12.9,8.5,0,84.6,13.5,8.3,0,85.8,14.2,8.1,0,87,14.8,7.8,0,88.2,15.4,7.6,0,89.2,16,7.4,0,90,16.6,7.3,0,90.6,17.1,7.2,0,90.9,17.6,7.2,0,91.2,18,7.2,0,91.3,18.3,7.2,0,91.4,18.6,7.2,0,91.5,18.8,7.3,0,91.5,18.9,7.4,0,91.5,18.9,7.4,0,91.6,18.8,7.3,0,91.7,18.6,7.2,0,91.8,18.3,7,0,92,18,6.8,0,92.1,17.6,6.5,0,92.3,17.2,6.2,0,92.7,16.8,5.8,0,93,16.4,5.5,0,93.3,16,5.1,0,93.7,15.6,4.8,0,94.2,15.3,4.3,0,94.7,15,3.8,0,95.4,14.9,3.4,0,95.9,14.9,3.2,0,96.5,15,3,0,97,15.3,2.9,0,97.5,15.6,2.9,0,98.1,16.1,3,0,98.5,16.7,3.2,0,98.8,17.3,3.5,0,99.1,18,3.8,0,99.4,18.7,4.1,0,99.7,19.4,4.4,0,99.9,20,4.7,0,100,20.6,5.1,0,100,21.1,5.4,0,100,21.5,5.7,0,100,21.8,5.9,0,100,21.9,6,0,100,21.9,6,0,100,21.7,5.9,0,100,21.4,5.6,0,100,20.9,5.3,0,100,20.3,5.1,0,100,19.7,4.8,0,100,18.9,4.5,0,100,18.1,4.4,0,100,17.3,4.4,0,100,16.5,4.5,0,100,15.9,4.7,0,100,15.4,5,0,100,15.1,5.3,0,100,15,5.8,0,100,15.1,6.3,0,100,15.3,7,0,100,15.7,7.7,0,100,16.3,8.3,0,100,17.1,9,0,100,17.9,9.7,0,100,18.7,10.2,0,100,19.6,10.6,0,100,20.4,10.9,0,100,21.2,11.1,0,100,21.8,11.3,0,100,22.4,11.5,0,100,22.9];
  const bodyTable = !SOLVE ? Array.from({ length: BODY.length / 4 }, (_, i) => ({ lean: BODY[4 * i], crouch: BODY[4 * i + 1], c: BODY[4 * i + 2], q: BODY[4 * i + 3] })) : (() => {
    const xAt = (tt) => xWork(tt).x;
    let cur = { lean: 12, crouch: 0, c: 62, q: 0 }, best = Infinity;
    for (let lean = 0; lean <= 40; lean += 2) for (let crouch = 0; crouch <= 0.9; crouch += 0.05)
      for (let c = 45; c <= 100; c += 2.5) for (let q = -10; q <= 30; q += 4) {
        const v = comfort(TL.raiseEnd, xAt(TL.raiseEnd), lean, crouch, c, q);
        if (v < best) { best = v; cur = { lean, crouch, c, q }; }
      }
    const raw = [];
    const n = Math.ceil((TL.trimEnd - TL.raiseEnd) / BODY_DT);
    for (let i = 0; i <= n; i++) {
      const tt = TL.raiseEnd + i * BODY_DT, x = xAt(tt);
      let pick = cur; best = Infinity;
      for (let dl = -1.5; dl <= 1.5; dl += 0.75) for (let dc = -0.04; dc <= 0.04; dc += 0.02)
        for (let dk = -3; dk <= 3; dk += 1.5) for (let dq = -1.5; dq <= 1.5; dq += 0.75) {
          const lean = clamp(cur.lean + dl, 0, 40), crouch = clamp(cur.crouch + dc, 0, 0.9);
          const c = clamp(cur.c + dk, 45, 100), q = clamp(cur.q + dq, -10, 30);
          const v = comfort(tt, x, lean, crouch, c, q) + 0.4 * dl * dl + 400 * dc * dc + 0.05 * dk * dk + 0.3 * dq * dq;
          if (v < best) { best = v; pick = { lean, crouch, c, q }; }
        }
      raw.push((cur = pick));
    }
    return raw.map((_, i) => {
      const o = { lean: 0, crouch: 0, c: 0, q: 0 };
      for (let j = -6; j <= 6; j++) { const r = raw[clamp(i + j, 0, raw.length - 1)]; for (const k of KEYS) o[k] += r[k] / 13; }
      return o;
    });
  })();
  const bodyFor = (tt) => {
    const f = (clamp(tt, TL.raiseEnd, TL.trimEnd) - TL.raiseEnd) / BODY_DT;
    const i = Math.min(bodyTable.length - 2, Math.floor(f)), k = f - i;
    const a = bodyTable[i], b = bodyTable[i + 1], o = {};
    for (const key of KEYS) o[key] = lerp(a[key], b[key], k);
    return o;
  };
  const toolAt = (tt) => { const b = bodyFor(tt); return toolFrom(tt, b.c, b.q); };
  if (SOLVE) console.info("Standplätze", X_TRIM, X_TRIM2, "BODY", bodyTable.map((o) => [o.lean.toFixed(1), o.crouch.toFixed(2), o.c.toFixed(1), o.q.toFixed(1)].join(",")).join(","));

  /* ---------- Pose des Gärtners zum Zeitpunkt t ---------- */
  function gardenerAt(t) {
    let x = X_TRIM, v = 0, crouch = 0, lean = 5, look = 0;
    let tool = "carry", toolK = 0, lt = t; // lt = Zeit im Schneide-Ablauf
    let hand = "hang", pickX = 0, pickK = 0, holding = false;

    if (t < TL.inEnd) { ({ x, v } = travel(t, 0, TL.inEnd, X_IN, X_TRIM, 0, 0.5)); }
    else if (t < TL.raiseEnd) { tool = "raise"; toolK = smooth(seg(t, TL.inEnd, TL.raiseEnd)); }
    else if (t < TL.trimEnd) { tool = "work"; ({ x, v } = xWork(t)); }
    else if (t < TL.stowEnd) { tool = "stow"; toolK = seg(t, TL.trimEnd, TL.stowEnd); x = X_TRIM2; lt = TL.trimEnd; }
    else {
      tool = "back";
      if (t < TL.pick1[3]) { x = X_TRIM2; pickK = pickCurve(t, TL.pick1); pickX = X_TRIM2 + 54; hand = "pick"; holding = t >= TL.pick1[1]; }
      else if (t < TL.move[1]) { ({ x, v } = travel(t, TL.move[0], TL.move[1], X_TRIM2, X_PICK2, 0.3, 0.35)); holding = true; }
      else if (t < TL.pick2[3]) { x = X_PICK2; pickK = pickCurve(t, TL.pick2); pickX = 625; hand = "pick"; holding = true; }
      else if (t < TL.out[1]) { ({ x, v } = travel(t, TL.out[0], TL.out[1], X_PICK2, X_OUT, 0.4, 0)); holding = true; }
      else { x = X_OUT; holding = true; }
    }

    /* Haltung beim Schneiden kommt aus der vorab gerechneten Tabelle (bodyFor) */
    let lookTool = 0;
    if (tool === "raise") { const b = bodyFor(TL.raiseEnd); lean = lerp(5, b.lean, toolK); crouch = lerp(0, b.crouch, toolK); lookTool = toolK; }
    else if (tool === "work") {
      const b = bodyFor(lt), st = strokeAt(lt);
      /* bei jedem Zug geht der Oberkörper leicht mit, wie beim Schieben */
      const push = st.active ? Math.sin(Math.PI * st.k) : 0;
      lean = b.lean + 2.2 * push; crouch = clamp(b.crouch + 0.03 * push, 0, 0.95); lookTool = 1;
    }
    else if (tool === "stow") { const b = bodyFor(TL.trimEnd), k = smooth(toolK); lean = lerp(b.lean, 5, k); crouch = lerp(b.crouch, 0, k); lookTool = 1 - k; }
    if (pickK > 0) { crouch = pickK; lean = 5 + 47 * pickK; look = 22 * pickK; }
    /* Atmen: kaum sichtbar, aber die Figur steht nie ganz starr */
    lean += 0.7 * Math.sin((t / LOOP) * Math.PI * 2 * 4);

    /* Gang */
    const w = clamp(Math.abs(v) / 110);
    if (w > 0) lean += 3 * w;
    const phase = (((x - X_IN) / CYCLE) % 1 + 1) % 1;
    const foot = (off) => {
      const p = (phase + off) % 1;
      let rel, lift = 0, ang = 0;
      if (p < STANCE) rel = STRIDE - (2 * STRIDE * p) / STANCE;
      else { const q = (p - STANCE) / (1 - STANCE); rel = -STRIDE + 2 * STRIDE * smooth(q); lift = 12 * Math.sin(Math.PI * q); ang = -14 * Math.sin(Math.PI * q) + (q > 0.85 ? 6 : 0); }
      return { rel, lift, ang };
    };
    const fN = foot(0), fF = foot(0.5);
    /* In der Hocke rücken die Füße zusammen: beide Knie gehen gemeinsam nach vorn wie bei einer echten
       Kniebeuge von der Seite. Vorher spreizten sie bis 41 px auseinander. */
    const standN = lerp(11, 14, crouch), standF = lerp(-9, 2, crouch);
    const nRel = lerp(standN, fN.rel, w), fRel = lerp(standF, fF.rel, w);
    const nLift = fN.lift * w, fLift = fF.lift * w;
    const legMax = THIGH + SHIN - 0.6;
    let hipH = Math.min(HIP_STAND, ANKLE + Math.sqrt(legMax * legMax - nRel * nRel), ANKLE + Math.sqrt(legMax * legMax - fRel * fRel));
    hipH = lerp(hipH, HIP_LOW, crouch);
    const H = P(x, GY - hipH);
    const u = P(Math.sin(lean * D2R), -Math.cos(lean * D2R)); // Rumpf nach oben
    const f = P(Math.cos(lean * D2R), Math.sin(lean * D2R)); // Rumpf nach vorn
    const S = add(H, mul(u, TORSO));
    const C = add(S, add(mul(f, 13), mul(u, -20)));
    /* Blick geht zur Klinge, wie man es beim Schneiden tut */
    if (lookTool > 0) {
      const hp = add(S, add(mul(u, 19), mul(f, 3))), Q = tipAt(clamp(lt, TL.raiseEnd, TL.trimEnd));
      const want = clamp(Math.atan2(Q.y - hp.y, Q.x - hp.x) / D2R - lean * 0.45, -28, 38);
      look = lerp(look, want, smooth(lookTool));
    }

    /* Armschwung */
    const swing = Math.sin(phase * Math.PI * 2) * 20 * w;
    const hang = (deg, fwd) => add(S, rot(P(fwd, 70), -deg));
    let nearHand = hang(swing * (holding ? 0.5 : 0.4), holding ? 9 : 4);
    let farHand = hang(-swing, 2);

    /* Heckenschere */
    /* Klinge liegt an der Kugel an und wird in ruhigen Zügen geführt (toolAt) */
    const workPose = (tt) => toolAt(tt);
    const carryPose = () => ({ R: hang(swing * 0.35, 6), ang: 18 + swing * 0.2 });
    const backPose = () => ({ R: add(S, add(mul(f, -11), mul(u, -6))), ang: 108 + lean });
    let front = null, back = null;
    if (tool === "carry") { front = carryPose(); nearHand = grips(front).n; }
    else if (tool === "raise") {
      const a = carryPose(), b = workPose(TL.raiseEnd);
      front = { R: lerpP(a.R, b.R, toolK), ang: lerp(a.ang, b.ang, toolK) };
      const gr = grips(front); nearHand = gr.n; farHand = lerpP(farHand, gr.f, toolK);
    } else if (tool === "work") {
      front = workPose(lt);
      const gr = grips(front); nearHand = gr.n; farHand = gr.f;
    } else if (tool === "stow") {
      const a = workPose(TL.trimEnd), mid = { R: add(S, P(10, 14)), ang: 92 };
      if (toolK < 0.55) {
        const k = smooth(toolK / 0.55);
        front = { R: lerpP(a.R, mid.R, k), ang: lerp(a.ang, mid.ang, k) };
        const gr = grips(front); nearHand = gr.n; farHand = gr.f;
      } else {
        const k = smooth((toolK - 0.55) / 0.45), b = backPose();
        back = { R: lerpP(mid.R, b.R, k), ang: lerp(mid.ang, b.ang, k) };
        const gr = grips(mid);
        nearHand = lerpP(gr.n, nearHand, k); farHand = lerpP(gr.f, farHand, k);
      }
    } else back = backPose();

    if (hand === "pick") nearHand = lerpP(nearHand, P(pickX, GY - 10), smooth(pickK * 1.25));

    /* Beine */
    const ankleN = P(x + nRel, GY - ANKLE - nLift), ankleF = P(x + fRel, GY - ANKLE - fLift);
    const legN = ik(H, ankleN, THIGH, SHIN, -1), legF = ik(H, ankleF, THIGH, SHIN, -1);
    const armN = ik(S, nearHand, UPPER, FORE, 1), armF = ik(S, farHand, UPPER, FORE, 1);

    const opacity = smooth(seg(x, -40, 70)) * (1 - smooth(seg(x, 1000, 1110)));
    return { x, H, S, u, f, lean, look, crouch, legN, legF, armN, armF, front, back, fN, fF, w, opacity, nearHandPos: armN.e, sway: swing * 0.4 };
  }

  /* ---------- Zeichnen ---------- */
  /* Attribute nur schreiben, wenn sich der Wert ändert: spart Chrome Stil- und Malarbeit */
  const setA = (n, k, v) => { v = String(v); const key = "_" + k; if (n[key] !== v) { n[key] = v; n.setAttribute(k, v); } };
  const tf = (n, p, deg, s = 1) => setA(n, "transform", `translate(${r1(p.x)} ${r1(p.y)}) rotate(${r1(deg)})${s !== 1 ? ` scale(${Math.round(s * 1000) / 1000})` : ""}`);

  /* Wolken treiben sanft hin und her. Periode = Loop, also nahtlos. (Die Bäume stehen still:
     sie liegen in der ruhenden Ebene, ein Wiegen würde dort das ganze Laub neu malen.) */
  function render(t) {

    const g = gardenerAt(t);
    setA(gGard, "opacity", r1(g.opacity * 100) / 100);
    farLeg([g.H, g.legF.j, g.legF.e]);
    nearLeg([g.H, g.legN.j, g.legN.e]);
    tf(farBoot, g.legF.e, g.fF.ang * g.w);
    tf(nearBoot, g.legN.e, g.fN.ang * g.w);
    farArm([g.S, g.armF.j, g.armF.e]);
    nearArm([g.S, g.armN.j, g.armN.e]);
    tf(farGlove, g.armF.e, 0);
    tf(nearGlove, g.armN.e, 0);
    tf(torso, g.H, g.lean);
    tf(neck, g.S, g.lean);
    tf(head, add(g.S, add(mul(g.u, 19), mul(g.f, 3))), g.lean * 0.45 + g.look);
    setA(toolFront, "visibility", g.front ? "visible" : "hidden");
    setA(toolBack, "visibility", g.back ? "visible" : "hidden");
    if (g.front) tf(toolFront, g.front.R, g.front.ang);
    if (g.back) tf(toolBack, g.back.R, g.back.ang);
    if (gShadow) {
      setA(gShadow, "cx", r1(g.x + 4 + 14 * g.crouch));
      setA(gShadow, "rx", r1(30 + 10 * g.crouch));
      setA(gShadow, "opacity", r1(g.opacity * 100) / 100);
    }

    /* Triebe und Schnittgut */
    for (const s of sprigs) {
      let x, y, r, sc = 1, layer = layerSprigs, o = 1;
      if (t >= s.regrowAt) { x = s.a.x; y = s.a.y; r = s.rot0; sc = Math.max(0.001, outBack(seg(t, s.regrowAt, s.regrowAt + 0.55))); }
      else if (t < s.cut) { x = s.a.x; y = s.a.y; r = s.rot0; }
      else {
        const tt = t - s.cut;
        if (tt < s.tl) { x = lerp(s.a.x, s.landX, tt / s.tl); y = s.a.y + s.vy0 * tt + 0.5 * G * tt * tt; r = lerp(s.rot0, s.landRot, smooth(tt / s.tl)); }
        else {
          x = s.landX; y = GY - 3 - 5 * Math.sin(Math.PI * seg(tt - s.tl, 0, 0.2)); r = s.landRot;
          if (t >= s.grab) {
            const k = smooth(seg(t, s.grab, s.grab + 0.28)), hp = g.nearHandPos;
            x = lerp(x, hp.x + s.bdx, k); y = lerp(y, hp.y + s.bdy, k); r = lerp(r, s.brot + g.sway, k);
            layer = layerHand; o = g.opacity;
          }
        }
      }
      if (s.node.parentNode !== layer) layer.appendChild(s.node);
      tf(s.node, P(x, y), r, sc);
      setA(s.node, "opacity", r1(o * 100) / 100);
    }

    /* Blattschnipsel */
    for (const b of bits) {
      const age = t - b.birth;
      if (age < 0 || age > 0.8) { setA(b.node, "opacity", 0); continue; }
      const tw = tipAt(b.birth);
      const p0 = add(tw, P(b.jx, b.jy));
      const p = P(p0.x + b.vx * age, p0.y + b.vy * age + 0.5 * 700 * age * age);
      tf(b.node, p, b.spin * age);
      setA(b.node, "opacity", r1((1 - age / 0.8) * 100) / 100);
    }
    paint();
  }

  /* ---------- Uhr, Pause, Sichtbarkeit ---------- */
  const btn = document.querySelector("[data-garden-toggle]");
  const label = btn && btn.querySelector("[data-garden-label]");
  let playing = true, visible = true, raf = 0, last = 0, clock = 0;

  const frame = (now) => {
    raf = 0;
    if (!playing || !visible) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    clock = (clock + dt) % LOOP;
    render(clock);
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf && playing && visible) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  const sync = () => {
    if (!btn) return;
    if (label) label.textContent = playing ? "Animation anhalten" : "Animation abspielen";
    btn.dataset.state = playing ? "playing" : "paused";
    const hero = svg.closest(".hero");
    if (hero) hero.dataset.motion = playing ? "on" : "paused";
  };

  if (btn) btn.addEventListener("click", () => {
    playing = !playing;
    if (playing) start(); else stop();
    sync();
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; if (visible) start(); else stop(); }).observe(svg);
  }

  svg.classList.add("is-live");
  /* Prüfhilfe: ?szene=5.2 friert die Szene bei 5,2 s ein, ?szene=play spielt auch bei reduzierter Bewegung */
  const probe = new URLSearchParams(location.search).get("szene");
  const probeVb = new URLSearchParams(location.search).get("vb"); // Prüfhilfe: Ausschnitt, z. B. ?vb=420,240,300,120
  if (probeVb && /^[\d.,-]+$/.test(probeVb)) for (const s of svg.parentNode.querySelectorAll("svg")) s.setAttribute("viewBox", probeVb.split(",").join(" "));
  if (probe === "play") playing = true;
  else if (probe !== null && !Number.isNaN(parseFloat(probe))) { playing = false; clock = parseFloat(probe) % LOOP; }
  if (probe !== null) window.gardenProbe = { render, gardenerAt, spots: [X_TRIM, X_TRIM2], bodyFor };
  render(clock);
  sync();
  start();
})();
