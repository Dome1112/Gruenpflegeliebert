/* Grünpflege Liebert · Laub der Hero-Szene
   Legt über die weichen Grundformen (Kugeln, Hecken, Kronen) feines Pastell-Laub: kleine,
   spitze Blätter in fünf Tönen nach Lichteinfall (von links oben) und am Rand kurze Triebe,
   damit die Silhouette wie echter Buchs leicht unruhig wird. Pro Form nur ein Pfad je Farbton,
   die Szene bleibt leicht. Zufall mit festem Startwert: jedes Laden sieht gleich aus. */
(() => {
  "use strict";
  const svg = document.querySelector("[data-garden]");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const TONES = ["#7FB083", "#93C08E", "#AACF9D", "#C2DEB1", "#DDEDCC"];
  const TWIG = "#86B07F";
  const LIGHT = { x: -0.55, y: -0.68, z: 0.5 };
  const f1 = (v) => Math.round(v * 10) / 10;

  let s = 1;
  const rnd = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + ((s - 1) / 2147483646) * (b - a); };

  /* Ein spitzes Blatt als Pfadstück: Mitte (x,y), Winkel a, halbe Länge l, Breite w */
  const leaf = (x, y, a, l, w) => {
    const c = Math.cos(a), n = Math.sin(a);
    const x1 = x + c * l, y1 = y + n * l, x2 = x - c * l, y2 = y - n * l;
    const px = -n * w, py = c * w;
    return `M${f1(x2)} ${f1(y2)}Q${f1(x + px)} ${f1(y + py)} ${f1(x1)} ${f1(y1)}Q${f1(x - px)} ${f1(y - py)} ${f1(x2)} ${f1(y2)}Z`;
  };

  const flush = (group, buckets, twigs) => {
    const frag = document.createDocumentFragment();
    if (twigs) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", twigs);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", TWIG);
      p.setAttribute("stroke-width", "1");
      p.setAttribute("stroke-linecap", "round");
      frag.appendChild(p);
    }
    buckets.forEach((d, i) => {
      if (!d) return;
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", TONES[i]);
      frag.appendChild(p);
    });
    /* vor die weiße Glanzkante, sonst ans Ende (über die Grundform) */
    const hl = [...group.children].find((c) => c.getAttribute("stroke") === "#fff" || c.getAttribute("fill") === "#fff");
    group.insertBefore(frag, hl || null);
  };

  const tone = (nx, ny) => {
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const d = Math.max(0, nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z);
    return Math.max(0, Math.min(4, Math.floor(d * 4.6 + rnd(-0.7, 0.7))));
  };

  /* Kugel: Laub auf der Fläche + kurze Triebe rundum */
  const ball = (group, cx, cy, r, seed, rim = 1) => {
    if (!group) return;
    s = seed;
    const buckets = ["", "", "", "", ""];
    let twigs = "";
    const k = Math.max(0.55, Math.min(1, r / 72));
    const n = Math.round(r * r * 0.26); // dicht wie Buchs: kaum Lücken zur Grundform
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), d = Math.sqrt(rnd()) * (r - 2);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      buckets[tone((x - cx) / r, (y - cy) / r)] += leaf(x, y, rnd(0, Math.PI), 2.2 * k * rnd(0.8, 1.2), 1.25 * k);
    }
    /* Rand: Triebe zeigen nach außen, unten weniger (dort liegt der Schatten) */
    const m = Math.round(r * 1.5 * rim);
    for (let i = 0; i < m; i++) {
      const a = rnd(0, Math.PI * 2);
      if (Math.sin(a) > 0.55 && rnd() < 0.7) continue;
      const bx = cx + Math.cos(a) * (r - 3), by = cy + Math.sin(a) * (r - 3);
      const len = rnd(3, 8) * k, aa = a + rnd(-0.35, 0.35);
      const ex = bx + Math.cos(aa) * len, ey = by + Math.sin(aa) * len;
      twigs += `M${f1(bx)} ${f1(by)}L${f1(ex)} ${f1(ey)}`;
      const t = tone(Math.cos(a) * 0.95, Math.sin(a) * 0.95);
      buckets[t] += leaf(ex, ey, aa + rnd(-0.6, 0.6), 2.8 * k, 1.6 * k);
      buckets[Math.min(4, t + 1)] += leaf(bx + Math.cos(aa) * len * 0.5, by + Math.sin(aa) * len * 0.5, aa + 1.2, 2.4 * k, 1.3 * k);
    }
    flush(group, buckets, twigs);
  };

  /* Hecke: Laub auf der Fläche, oben eine leicht wellige Kante aus Trieben */
  const hedge = (group, x0, y0, w, h, seed) => {
    if (!group) return;
    s = seed;
    const buckets = ["", "", "", "", ""];
    let twigs = "";
    const n = Math.round(w * h * 0.2);
    for (let i = 0; i < n; i++) {
      const x = rnd(x0 + 4, x0 + w - 4), y = rnd(y0 + 4, y0 + h - 3);
      const ny = (y - y0) / h, nx = (x - x0) / w;
      const d = 1 - ny * 0.85 + (0.5 - nx) * 0.25;
      buckets[Math.max(0, Math.min(4, Math.floor(d * 4.2 + rnd(-0.8, 0.8))))] += leaf(x, y, rnd(0, Math.PI), rnd(1.9, 2.7), 1.2);
    }
    for (let x = x0 + 10; x < x0 + w - 10; x += rnd(3, 6)) {
      const len = rnd(2, 6), a = -Math.PI / 2 + rnd(-0.5, 0.5);
      const ex = x + Math.cos(a) * len, ey = y0 + 2 + Math.sin(a) * len;
      twigs += `M${f1(x)} ${f1(y0 + 3)}L${f1(ex)} ${f1(ey)}`;
      buckets[rnd() < 0.5 ? 4 : 3] += leaf(ex, ey, a + rnd(-0.7, 0.7), 2.6, 1.5);
    }
    for (let y = y0 + 12; y < y0 + h - 8; y += rnd(4, 7)) {
      for (const [xe, dir] of [[x0 + 2, Math.PI], [x0 + w - 2, 0]]) {
        const a = dir + rnd(-0.5, 0.5), len = rnd(2, 5);
        buckets[dir ? 1 : 3] += leaf(xe + Math.cos(a) * len, y + Math.sin(a) * len, a + rnd(-0.6, 0.6), 2.5, 1.4);
      }
    }
    flush(group, buckets, twigs);
  };

  const $ = (id) => svg.querySelector(id);

  /* Rasen: feine Grasbüschel (je drei Halme) in der Rasenellipse, hinten und an den
     Pflanzenfüßen dichter, vorn zum Auslaufen hin seltener und blasser */
  const lawn = (group, seed) => {
    if (!group) return;
    s = seed;
    const CX = 550, CY = 408, RX = 520, RY = 40;
    const strokes = ["", "", ""];
    const feet = [[104, 388], [290, 392], [842, 392], [966, 400], [152, 400], [558, 404], [1034, 388], [760, 402], [1082, 400]];
    const tuft = (x, y, h, b) => {
      for (let j = -1; j <= 1; j++) {
        const a = -Math.PI / 2 + j * 0.32 + rnd(-0.15, 0.15), l = h * rnd(0.7, 1.1);
        strokes[b] += `M${f1(x + j * 0.8)} ${f1(y)}Q${f1(x + j * 0.8 + Math.cos(a) * l * 0.3)} ${f1(y - l * 0.6)} ${f1(x + j * 0.8 + Math.cos(a) * l)} ${f1(y + Math.sin(a) * l)}`;
      }
    };
    for (let i = 0; i < 520; i++) {
      const a = rnd(0, Math.PI * 2), d = Math.sqrt(rnd());
      const x = CX + Math.cos(a) * d * RX, y = CY + Math.sin(a) * d * RY;
      const edge = d; // 0 Mitte, 1 Rand
      if (rnd() < edge * 0.75) continue;
      const back = y < CY ? 1 : 0.6;
      tuft(x, y, rnd(3, 5.5) * back, y < CY - 10 ? 0 : rnd() < 0.5 ? 1 : 2);
    }
    for (const [fx, fy] of feet) for (let i = 0; i < 16; i++) tuft(fx + rnd(-34, 34), fy + rnd(-2, 4), rnd(3.5, 6.5), rnd() < 0.5 ? 0 : 1);
    const cols = ["#8DBB87", "#A6CC98", "#BEDDAE"];
    const frag = document.createDocumentFragment();
    strokes.forEach((d, i) => {
      if (!d) return;
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", cols[i]);
      p.setAttribute("stroke-width", "0.9");
      p.setAttribute("stroke-linecap", "round");
      frag.appendChild(p);
    });
    group.appendChild(frag);
  };
  lawn($("#v-lawn"), 53);
  ball($("#v-bush"), 550, 334, 72, 41);
  ball($("#v-smallball"), 146, 372, 30, 7);
  ball($("#v-topi-1"), 964, 378, 25, 13);
  ball($("#v-topi-2"), 964, 331, 20, 17);
  ball($("#v-topi-3"), 964, 294, 15, 19);
  ball($("#v-ball-r1"), 748, 376, 26, 43);
  ball($("#v-ball-r2"), 798, 386, 17, 47);
  ball($("#v-ball-r3"), 1080, 377, 22, 53);
  ball($("#tree-a"), 97, 266, 56, 23, 1.3);
  ball($("#tree-b"), 1033, 280, 46, 29, 1.3);
  hedge($("#v-hedge-a"), 168, 300, 226, 92, 31);
  hedge($("#v-hedge-b"), 736, 306, 196, 86, 37);
})();
