/* =========================================================
   Austral · utilidades y dibujos compartidos por ambas escenas
   (bolichera, panga, gaviotas, espuma y ondas)
   Todo se dibuja con volumen: una cámara de dron sobre el centro
   de la pantalla (los objetos altos se inclinan hacia fuera) y un
   sol que es el mismo que se refleja en el agua (sombras coherentes).
   ========================================================= */
(function () {
  'use strict';
  const A = (window.Austral = window.Austral || {});
  const TAU = Math.PI * 2;

  A.TAU = TAU;
  A.dpr = 1;
  A.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  A.suave = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  A.bez = (p0, p1, p2, s) => {
    const a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
    return { x: a * p0.x + b * p1.x + c * p2.x, y: a * p0.y + b * p1.y + c * p2.y };
  };
  A.normAng = (a) => ((a % TAU) + TAU + Math.PI) % TAU - Math.PI;
  A.lerpAng = (a, b, t) => A.normAng(a + A.normAng(b - a) * t);
  A.azar = function (semilla) {           // aleatorio con semilla (mulberry32)
    let s = semilla >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  A.rr = function (c, x, y, w, h, r) {     // rectángulo redondeado
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };
  A.sombra = function (c, blur, dist, alfa) {
    const d = A.dpr, L = A.luz;
    c.shadowColor = 'rgba(0, 8, 20, ' + (alfa == null ? 0.5 : alfa) + ')';
    c.shadowBlur = blur * d;
    c.shadowOffsetX = L.sx * dist * d;
    c.shadowOffsetY = L.sy * dist * d;
  };
  A.sinSombra = function (c) { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0; };

  /* ---------- Luz y cámara ----------
     luz.ux/uy: dirección hacia el sol (en pantalla) · luz.sx/sy: hacia donde caen las sombras
     luz.k: largo de la sombra por cada píxel de altura · cam: dron sobre el centro de la pantalla */
  A.luz = { ux: 0.85, uy: -0.53, sx: -0.85, sy: 0.53, k: 0.6 };
  A.cam = { x: 0, y: 0, h: 1000, tx: 0, ty: -0.22 };
  A.fijarLuz = function (sol, W, H) {
    const cx = W / 2, cy = H / 2, alto = 1.15 * H;
    const vx = sol[0] * W - cx, vy = (1 - sol[1]) * H - cy;
    const d = Math.hypot(vx, vy) || 1;
    A.luz = { ux: vx / d, uy: vy / d, sx: -vx / d, sy: -vy / d, k: 2.1 };   // sol de tarde: sombras largas
    // el dron está algo inclinado: los techos se desplazan en vertical, hacia el mismo lado que las sombras,
    // así se ven las paredes iluminadas y la sombra asoma de costado; encima, una perspectiva suave
    A.cam = { x: cx, y: cy, h: alto * 1.3, tx: 0, ty: vy > 0 ? -0.36 : 0.36 };
    // resplandor cálido donde está el sol
    let brillo = document.querySelector('.resplandor');
    if (!brillo) {
      brillo = document.createElement('div');
      brillo.className = 'resplandor';
      brillo.setAttribute('aria-hidden', 'true');
      const esc = document.getElementById('escena');
      if (esc) esc.after(brillo);
    }
    brillo.style.setProperty('--sol-x', (sol[0] * 100).toFixed(1) + '%');
    brillo.style.setProperty('--sol-y', ((1 - sol[1]) * 100).toFixed(1) + '%');
  };
  // vectores de luz y cámara para un objeto en (x, y) girado ang, en sus coordenadas locales
  A.vistaLocal = function (x, y, ang) {
    const cs = Math.cos(ang), sn = Math.sin(ang), L = A.luz;
    const loc = (vx, vy) => [vx * cs + vy * sn, -vx * sn + vy * cs];
    return {
      S: loc(L.sx * L.k, L.sy * L.k),                               // sombra por unidad de altura
      ld: loc((x - A.cam.x) / A.cam.h + A.cam.tx, (y - A.cam.y) / A.cam.h + A.cam.ty),   // inclinación por unidad de altura
      sol: loc(L.ux, L.uy)
    };
  };

  /* ---------- Colores y polígonos ---------- */
  const cacheRgb = new Map();
  const rgb = (h) => {
    if (typeof h !== 'string') return h;
    let v = cacheRgb.get(h);
    if (!v) { v = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; cacheRgb.set(h, v); }
    return v;
  };
  // f < 1 oscurece; f > 1 aclara hacia blanco
  A.tono = function (hex, f, alfa) {
    const c = rgb(hex);
    const r = f <= 1 ? c.map((v) => v * f) : c.map((v) => v + (255 - v) * Math.min(f - 1, 1));
    const s = r.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(',');
    return alfa == null ? 'rgb(' + s + ')' : 'rgba(' + s + ',' + alfa + ')';
  };
  const area = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return a / 2;
  };
  A.area = area;
  function subtrazo(c, pts, dx, dy, invertir) {
    const n = pts.length;
    for (let j = 0; j < n; j++) {
      const p = pts[invertir ? n - 1 - j : j];
      if (j) c.lineTo(p[0] + dx, p[1] + dy); else c.moveTo(p[0] + dx, p[1] + dy);
    }
    c.closePath();
  }
  A.subtrazo = subtrazo;
  A.trazo = function (c, pts, dx, dy) { c.beginPath(); subtrazo(c, pts, dx || 0, dy || 0, false); };
  // transforma una planta: escala, giro y traslado
  A.transformar = function (pts, x, y, ang, sx, sy) {
    const cs = Math.cos(ang), sn = Math.sin(ang);
    sy = sy == null ? sx : sy;
    return pts.map(([px, py]) => [x + px * sx * cs - py * sy * sn, y + px * sx * sn + py * sy * cs]);
  };
  // Sombra que proyecta un volumen (planta pts entre alturas a y b) sobre su plano base
  A.trazoSombra = function (c, pts, a, b, S) {
    const pos = area(pts) > 0;
    subtrazo(c, pts, S[0] * a, S[1] * a, !pos);
    subtrazo(c, pts, S[0] * b, S[1] * b, !pos);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const quad = [[p[0] + S[0] * a, p[1] + S[1] * a], [q[0] + S[0] * a, q[1] + S[1] * a], [q[0] + S[0] * b, q[1] + S[1] * b], [p[0] + S[0] * b, p[1] + S[1] * b]];
      subtrazo(c, quad, 0, 0, area(quad) < 0);
    }
  };
  // Rellena una sombra con borde suave (penumbra)
  A.rellenarSombra = function (c, alfa, suav) {
    c.save();
    c.fillStyle = 'rgba(0, 8, 22, ' + alfa + ')';
    if ('filter' in c && suav > 0) c.filter = 'blur(' + (suav * A.dpr).toFixed(1) + 'px)';
    else if (suav > 0) { c.shadowColor = c.fillStyle; c.shadowBlur = suav * 2 * A.dpr; }
    c.fill('nonzero');
    c.restore();
  };
  /* ---------- Capa de sombras sobre el agua ----------
     En vez de difuminar cada sombra con un filtro (caro), todas las sombras de los objetos que
     se mueven se dibujan nítidas en un lienzo a un tercio de resolución; al ampliarlo se suavizan
     solas, y se vuelca de una vez antes de dibujar los cuerpos. */
  const capa = { cv: document.createElement('canvas'), c: null, f: 1 / 3, activa: false, W: 0, H: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
  capa.c = capa.cv.getContext('2d');
  A.prepararCapa = function (W, H) {
    capa.W = W; capa.H = H;
    capa.cv.width = Math.max(1, Math.ceil(W * capa.f));
    capa.cv.height = Math.max(1, Math.ceil(H * capa.f));
  };
  A.iniciarCapa = function () {
    capa.c.setTransform(1, 0, 0, 1, 0, 0);
    if (capa.x1 > capa.x0) capa.c.clearRect(capa.x0, capa.y0, capa.x1 - capa.x0, capa.y1 - capa.y0);
    capa.x0 = capa.y0 = Infinity; capa.x1 = capa.y1 = -Infinity;    // zona usada (para volcar solo esa)
    capa.activa = capa.W > 0;
  };
  A.volcarCapa = function (c) {
    capa.activa = false;
    if (!capa.W) return;
    capa.x0 = Math.max(0, Math.floor(capa.x0) - 2); capa.y0 = Math.max(0, Math.floor(capa.y0) - 2);
    capa.x1 = Math.min(capa.cv.width, Math.ceil(capa.x1) + 2); capa.y1 = Math.min(capa.cv.height, Math.ceil(capa.y1) + 2);
    if (capa.x1 <= capa.x0 || capa.y1 <= capa.y0) return;
    const w = capa.x1 - capa.x0, h = capa.y1 - capa.y0;
    c.save();
    c.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
    c.imageSmoothingEnabled = true;
    c.drawImage(capa.cv, capa.x0, capa.y0, w, h, capa.x0 / capa.f, capa.y0 / capa.f, w / capa.f, h / capa.f);
    c.restore();
  };
  // Sombra sobre el agua (Path2D en las coordenadas actuales de c): a la capa si está abierta
  A.sombraSuelo = function (c, ruta, alfa, suav) {
    if (capa.activa) {
      const m = c.getTransform();
      const k = capa.f / A.dpr;
      capa.c.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
      const r = (Math.hypot(m.a, m.b) * 0.9 + 40 * A.dpr) * k;          // alcance aproximado de la sombra
      capa.x0 = Math.min(capa.x0, m.e * k - r); capa.x1 = Math.max(capa.x1, m.e * k + r);
      capa.y0 = Math.min(capa.y0, m.f * k - r); capa.y1 = Math.max(capa.y1, m.f * k + r);
      capa.c.fillStyle = 'rgba(0, 8, 22, ' + alfa + ')';
      capa.c.fill(ruta, 'nonzero');
      return;
    }
    c.save();
    c.fillStyle = 'rgba(0, 8, 22, ' + alfa + ')';
    if ('filter' in c && suav > 0) c.filter = 'blur(' + (suav * A.dpr).toFixed(1) + 'px)';
    c.fill(ruta, 'nonzero');
    c.restore();
  };

  /* Volumen visto desde la cámara: dibuja las paredes que se ven y el techo.
     pts: planta · h0/h1: alturas base y techo · v: {ld, sol} · col: {pared, techo}
     techo(c): opcional, dibuja detalles del techo (ya desplazado) */
  A.prisma = function (c, pts, h0, h1, v, col, techo) {
    const n = pts.length, pos = area(pts) > 0, ld = v.ld, sol = v.sol;
    const ax = ld[0] * h0, ay = ld[1] * h0, bx = ld[0] * h1, by = ld[1] * h1;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      let nx = q[1] - p[1], ny = -(q[0] - p[0]);
      const m = Math.hypot(nx, ny) || 1;
      nx /= m; ny /= m;
      if (!pos) { nx = -nx; ny = -ny; }
      if (nx * (bx - ax) + ny * (by - ay) >= -1e-9) continue;     // pared de espaldas a la cámara
      const lam = nx * sol[0] + ny * sol[1];
      c.beginPath();
      c.moveTo(p[0] + ax, p[1] + ay); c.lineTo(q[0] + ax, q[1] + ay);
      c.lineTo(q[0] + bx, q[1] + by); c.lineTo(p[0] + bx, p[1] + by);
      c.closePath();
      c.fillStyle = A.tono(col.pared, 0.5 + 0.42 * lam + (lam > 0.4 ? 0.12 : 0));
      c.fill();
      if (col.franja) {                                            // franja de color en lo alto de la pared
        const f0 = 0.66, f1 = 0.9;
        c.beginPath();
        c.moveTo(p[0] + ax + (bx - ax) * f0, p[1] + ay + (by - ay) * f0); c.lineTo(q[0] + ax + (bx - ax) * f0, q[1] + ay + (by - ay) * f0);
        c.lineTo(q[0] + ax + (bx - ax) * f1, q[1] + ay + (by - ay) * f1); c.lineTo(p[0] + ax + (bx - ax) * f1, p[1] + ay + (by - ay) * f1);
        c.closePath();
        c.fillStyle = A.tono(col.franja, 0.6 + 0.4 * lam);
        c.fill();
      }
      if (col.base) {                                              // franja al pie de la pared (línea de flotación)
        const f = col.baseAlto || 0.2;
        c.beginPath();
        c.moveTo(p[0] + ax, p[1] + ay); c.lineTo(q[0] + ax, q[1] + ay);
        c.lineTo(q[0] + ax + (bx - ax) * f, q[1] + ay + (by - ay) * f); c.lineTo(p[0] + ax + (bx - ax) * f, p[1] + ay + (by - ay) * f);
        c.closePath();
        c.fillStyle = A.tono(col.base, 0.55 + 0.4 * lam);
        c.fill();
      }
    }
    A.trazo(c, pts, bx, by);
    c.fillStyle = col.techo;
    c.fill();
    if (techo) { c.save(); c.translate(bx, by); techo(c); c.restore(); }
    // arista iluminada del techo
    if (col.brillo !== false) {
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n];
        let nx = q[1] - p[1], ny = -(q[0] - p[0]);
        const m = Math.hypot(nx, ny) || 1;
        if (!pos) { nx = -nx; ny = -ny; }
        if ((nx * sol[0] + ny * sol[1]) / m > 0.25) { c.moveTo(p[0] + bx, p[1] + by); c.lineTo(q[0] + bx, q[1] + by); }
      }
      c.strokeStyle = 'rgba(255,250,235,.55)';
      c.lineWidth = col.grosor || 0.006;
      c.stroke();
    }
  };

  // Textura de desgaste (óxido, suciedad) para cubiertas y techos
  const grano = document.createElement('canvas');
  grano.width = grano.height = 96;
  (function () {
    const g = grano.getContext('2d'), rnd = A.azar(3);
    for (let k = 0; k < 900; k++) {
      g.fillStyle = rnd() < 0.55 ? 'rgba(40,30,20,' + rnd() * 0.22 + ')' : 'rgba(255,255,255,' + rnd() * 0.16 + ')';
      const s = 0.6 + rnd() * 1.8;
      g.fillRect(rnd() * 96, rnd() * 96, s, s);
    }
  })();
  const patrones = new WeakMap();
  // rellena el trazo actual con el grano, a escala de píxel aunque el contexto esté escalado
  A.granular = function (c, escala, alfa) {
    let pat = patrones.get(c);
    if (!pat) { pat = c.createPattern(grano, 'repeat'); patrones.set(c, pat); }
    if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(1 / escala));
    c.save();
    c.globalAlpha *= alfa == null ? 1 : alfa;
    c.fillStyle = pat;
    c.fill();
    c.restore();
  };

  A.colores = {
    casco: '#14233d',          // casco azul muy oscuro, como la flota real
    fondo: '#9c2a22',          // pintura de obra viva en la línea de flotación
    regala: '#e9eef2',         // borda blanca
    cubierta: '#7f8d96',
    castillo: '#b8c5cc',
    puente: '#f1f4f6',
    red: '#1c2a31',
    corcho: '#f5a623',
    panga: '#e8742a'
  };
  const C = A.colores;

  /* ---------- Plantas (siluetas) en unidades de eslora ---------- */
  function muestrear(segs, pasos) {
    const pts = [];
    for (const s of segs) {
      if (s.length === 2) { pts.push(s[1]); continue; }
      for (let i = 1; i <= pasos; i++) {
        const t = i / pasos, u = 1 - t;
        if (s.length === 4) pts.push([u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0],
          u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]);
        else pts.push([u * u * s[0][0] + 2 * u * t * s[1][0] + t * t * s[2][0], u * u * s[0][1] + 2 * u * t * s[1][1] + t * t * s[2][1]]);
      }
    }
    return pts;
  }
  A.muestrear = muestrear;
  const CASCO = muestrear([
    [[0.5, 0], [0.45, -0.09], [0.32, -0.135], [0.16, -0.135]],
    [[0.16, -0.135], [-0.44, -0.13]],
    [[-0.44, -0.13], [-0.5, -0.13], [-0.5, -0.09]],
    [[-0.5, -0.09], [-0.5, 0.09]],
    [[-0.5, 0.09], [-0.5, 0.13], [-0.44, 0.13]],
    [[-0.44, 0.13], [0.16, 0.135]],
    [[0.16, 0.135], [0.32, 0.135], [0.45, 0.09], [0.5, 0]]
  ], 8);
  const escalar = (pts, sx, sy, dx) => pts.map(([x, y]) => [x * sx + (dx || 0), y * sy]);
  const CUBIERTA = escalar(CASCO, 0.94, 0.8, -0.004);
  const CASTILLO = muestrear([
    [[0.445, 0], [0.38, -0.085], [0.29, -0.09]],
    [[0.29, -0.09], [0.29, 0.09]],
    [[0.29, 0.09], [0.38, 0.085], [0.445, 0]]
  ], 6);
  const caja = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  A.caja = caja;
  const PUENTE = caja(0.03, -0.078, 0.26, 0.078);
  const TIMONEL = caja(0.1, -0.05, 0.2, 0.05);
  const MASTIL = caja(0.012, -0.034, 0.04, -0.006);
  const PANGA = [[0.5, 0], [0.38, -0.17], [0.2, -0.235], [-0.1, -0.24], [-0.5, -0.22], [-0.5, 0.22], [-0.1, 0.24], [0.2, 0.235], [0.38, 0.17]];

  // alturas (en esloras)
  const H_CASCO = 0.06, H_CASTILLO = 0.088, H_PUENTE = 0.16, H_TIMONEL = 0.21, H_MASTIL = 0.31, H_RED = 0.1;

  /* ---------- Bolichera (embarcación de cerco) ----------
     x, y: centro · ang: rumbo (proa) · L: eslora en px
     o.red: 0..1 red sobre cubierta · o.panga: lleva la panga en popa · o.t: tiempo */
  A.dibujarBolichera = function (c, x, y, ang, L, o) {
    o = o || {};
    const red = o.red == null ? 1 : o.red;
    const t = o.t || 0;
    const v = A.vistaLocal(x, y, ang);
    const S = v.S, ld = v.ld;
    const pl = (h) => [ld[0] * h, ld[1] * h];                    // desplazamiento de un plano a altura h
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.scale(L, L);

    // red (pila sobre la popa): planta según la cantidad
    const x0 = -0.47, x1 = -0.47 + 0.42 * (0.35 + 0.65 * red), wR = 0.088 * (0.55 + 0.45 * red);
    const RED = [[x0 + 0.03, -wR], [x1 - 0.03, -wR], [x1, -wR + 0.03], [x1, wR - 0.03], [x1 - 0.03, wR], [x0 + 0.03, wR], [x0, wR - 0.03], [x0, -wR + 0.03]];
    const hRed = H_CASCO + (H_RED - H_CASCO) * (0.4 + 0.6 * red);

    // 1 · sombra sobre el agua (casco + superestructura + mástil)
    //     o.parte: 'sombra' solo la sombra · 'cuerpo' solo el barco · sin indicar, todo
    if (o.parte !== 'cuerpo') {
      const ag = new Path2D();                                   // agua desplazada y oscurecida junto al casco
      subtrazo(ag, escalar(CASCO, 1.05, 1.18), 0, 0, false);
      A.sombraSuelo(c, ag, 0.22, L * 0.02);
      const ps = new Path2D();
      A.trazoSombra(ps, CASCO, 0, H_CASCO, S);
      A.trazoSombra(ps, PUENTE, H_CASCO, H_PUENTE, S);
      A.trazoSombra(ps, TIMONEL, H_PUENTE, H_TIMONEL, S);
      A.trazoSombra(ps, MASTIL, H_TIMONEL, H_MASTIL, S);
      if (red > 0.02) A.trazoSombra(ps, RED, H_CASCO, hRed, S);
      A.sombraSuelo(c, ps, 0.6, L * 0.012);
      if (o.parte === 'sombra') { c.restore(); return; }
    }

    // 2 · casco: costados visibles (azul con franja roja en la flotación) y regala blanca arriba
    A.prisma(c, CASCO, 0, H_CASCO, v, { pared: C.casco, base: C.fondo, baseAlto: 0.22, techo: C.regala, grosor: 0.005 });

    // 3 · cubierta con planchas y sombra de la borda
    const [dx, dy] = pl(H_CASCO);
    c.save();
    c.translate(dx, dy);
    A.trazo(c, CUBIERTA);
    const gc = c.createLinearGradient(0, -0.12, 0, 0.12);
    gc.addColorStop(0, A.tono(C.cubierta, 1.06)); gc.addColorStop(1, A.tono(C.cubierta, 0.9));
    c.fillStyle = gc;
    c.fill();
    A.granular(c, L, 0.9);
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(30,40,48,.16)'; c.lineWidth = 0.003;
    c.beginPath();
    for (let k = -0.46; k < 0.46; k += 0.035) { c.moveTo(k, -0.12); c.lineTo(k, 0.12); }
    c.stroke();
    c.beginPath();                                              // sombra de la borda sobre la cubierta
    c.rect(-1, -1, 2, 2);
    subtrazo(c, CUBIERTA, S[0] * 0.03, S[1] * 0.03, false);
    c.fillStyle = 'rgba(0,10,20,.35)';
    c.fill('evenodd');
    // sombras de la superestructura y la red sobre la cubierta
    c.beginPath();
    A.trazoSombra(c, PUENTE, 0, H_PUENTE - H_CASCO, S);
    A.trazoSombra(c, TIMONEL, H_PUENTE - H_CASCO, H_TIMONEL - H_CASCO, S);
    A.trazoSombra(c, MASTIL, H_TIMONEL - H_CASCO, H_MASTIL - H_CASCO, S);
    A.trazoSombra(c, CASTILLO, 0, H_CASTILLO - H_CASCO, S);
    if (red > 0.02) A.trazoSombra(c, RED, 0, hRed - H_CASCO, S);
    A.rellenarSombra(c, 0.4, 0);
    c.restore();
    c.restore();

    // 4 · castillo de proa con su winche
    A.prisma(c, CASTILLO, H_CASCO, H_CASTILLO, v, { pared: '#9aa8b0', techo: C.castillo }, (k) => {
      k.fillStyle = '#2b3a44'; k.fillRect(0.33, -0.026, 0.032, 0.052);
      k.fillStyle = 'rgba(255,255,255,.35)'; k.fillRect(0.33, -0.026, 0.032, 0.008);
    });

    // 5 · red apilada con corchos
    if (red > 0.02) {
      A.prisma(c, RED, H_CASCO, hRed, v, { pared: '#121c22', techo: C.red, brillo: false }, (k) => {
        A.trazo(k, RED);
        const gr = k.createLinearGradient(0, -wR, 0, wR);
        gr.addColorStop(0, 'rgba(120,150,160,.28)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
        k.fillStyle = gr; k.fill();
        k.save(); k.clip();
        k.strokeStyle = 'rgba(130,160,170,.3)'; k.lineWidth = 0.004;
        k.beginPath();
        for (let i = x0 - 0.05; i < x1; i += 0.016) { k.moveTo(i, -wR); k.lineTo(i + 0.05, wR); }
        k.stroke();
        k.restore();
        k.fillStyle = C.corcho;
        for (let i = x0 + 0.025; i < x1 - 0.015; i += 0.02) {
          k.beginPath(); k.arc(i, -wR + 0.012, 0.0075, 0, TAU); k.fill();
          k.beginPath(); k.arc(i, wR - 0.012, 0.0075, 0, TAU); k.fill();
        }
      });
    }

    // 6 · panga sobre la popa
    if (o.panga) pangaLocal(c, -0.38, 0, 0, 0.2, red > 0.02 ? hRed : H_CASCO, v);

    // 7 · puente de mando: paredes blancas con ventanas y techo con franja azul
    A.prisma(c, PUENTE, H_CASCO, H_PUENTE, v, { pared: '#dfe5ea', techo: C.puente, franja: '#023F84' });
    ventanas(c, PUENTE, H_CASCO, H_PUENTE, v);
    const [px, py] = pl(H_PUENTE);
    c.save();
    c.translate(px, py);
    // balsas salvavidas (cilindros blancos) y un par de antenas
    for (const yy of [-0.058, 0.058]) {
      c.fillStyle = 'rgba(0,10,20,.25)'; A.rr(c, 0.205 + S[0] * 0.012, yy - 0.011 + S[1] * 0.012, 0.04, 0.022, 0.011); c.fill();
      const gb = c.createLinearGradient(0, yy - 0.011, 0, yy + 0.011);
      gb.addColorStop(0, '#ffffff'); gb.addColorStop(1, '#b9c3ca');
      c.fillStyle = gb; A.rr(c, 0.205, yy - 0.011, 0.04, 0.022, 0.011); c.fill();
    }
    c.beginPath();                                               // sombra de la timonera sobre el techo
    A.trazoSombra(c, TIMONEL, 0, H_TIMONEL - H_PUENTE, S);
    A.trazoSombra(c, MASTIL, H_TIMONEL - H_PUENTE, H_MASTIL - H_PUENTE, S);
    A.rellenarSombra(c, 0.32, 0);
    c.restore();
    A.prisma(c, TIMONEL, H_PUENTE, H_TIMONEL, v, { pared: '#d8dfe4', techo: '#f6f8f9' });
    ventanas(c, TIMONEL, H_PUENTE, H_TIMONEL, v);

    // 8 · mástil con radar giratorio
    A.prisma(c, MASTIL, H_TIMONEL, H_MASTIL, v, { pared: '#c7cfd5', techo: '#e6eaed', grosor: 0.003 });
    const [rx, ry] = pl(H_MASTIL);
    const radar = (k, ox, oy, colr) => {
      k.save(); k.translate(0.026 + ox, -0.02 + oy); k.rotate(t * 2.2);
      k.fillStyle = colr; k.fillRect(-0.05, -0.006, 0.1, 0.012); k.restore();
    };
    radar(c, px + S[0] * (H_MASTIL - H_PUENTE) * 0.9, py + S[1] * (H_MASTIL - H_PUENTE) * 0.9, 'rgba(0,10,20,.25)');
    radar(c, rx, ry, '#1f2b34');

    // 9 · pluma con power block (y su sombra sobre la cubierta)
    const base = [0.02, -0.02, H_TIMONEL], punta = [-0.2, -0.115, H_CASCO + 0.13];
    const proy = (p) => [p[0] + ld[0] * p[2], p[1] + ld[1] * p[2]];
    const somb = (p) => [p[0] + dx + S[0] * (p[2] - H_CASCO), p[1] + dy + S[1] * (p[2] - H_CASCO)];
    c.lineCap = 'round';
    let a = somb(base), b = somb(punta);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
    c.strokeStyle = 'rgba(0,10,20,.28)'; c.lineWidth = 0.014; c.stroke();
    a = proy(base); b = proy(punta);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
    c.strokeStyle = '#33434d'; c.lineWidth = 0.014; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.004; c.stroke();
    c.beginPath(); c.arc(b[0], b[1], 0.02, 0, TAU); c.fillStyle = '#f2c230'; c.fill();
    c.beginPath(); c.arc(b[0] + 0.005, b[1] - 0.005, 0.008, 0, TAU); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill();

    c.restore();
  };

  // Ventanas oscuras (con reflejo del cielo) en las paredes visibles de una caja
  function ventanas(c, pts, h0, h1, v) {
    const n = pts.length, pos = area(pts) > 0, ld = v.ld;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      let nx = q[1] - p[1], ny = -(q[0] - p[0]);
      if (!pos) { nx = -nx; ny = -ny; }
      if (nx * ld[0] + ny * ld[1] >= -1e-9) continue;
      const ha = h0 + (h1 - h0) * 0.5, hb = h0 + (h1 - h0) * 0.85;
      const e = 0.12;
      const P = (s, h) => [p[0] + (q[0] - p[0]) * s + ld[0] * h, p[1] + (q[1] - p[1]) * s + ld[1] * h];
      const pa = P(e, ha), pb = P(1 - e, ha), pc = P(1 - e, hb), pd = P(e, hb);
      c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.lineTo(pc[0], pc[1]); c.lineTo(pd[0], pd[1]); c.closePath();
      c.fillStyle = '#1a3550';
      c.fill();
      c.strokeStyle = 'rgba(160,205,235,.45)'; c.lineWidth = 0.003;
      c.beginPath(); c.moveTo(pd[0], pd[1]); c.lineTo(pc[0], pc[1]); c.stroke();
    }
  }
  A.ventanas = ventanas;

  /* ---------- Panga (bote auxiliar que sostiene el extremo de la red) ---------- */
  // dentro de otro sistema local: centro (x, y), giro ang, eslora l, plano base a altura h0
  function pangaLocal(c, x, y, ang, l, h0, v, alfa, parte) {
    const pts = A.transformar(PANGA, x, y, ang, l);
    const hp = l * 0.22;
    const bx = v.ld[0] * h0, by = v.ld[1] * h0;
    if (parte !== 'cuerpo') {
      const ps = new Path2D();
      A.trazoSombra(ps, pts.map(([px, py]) => [px + bx, py + by]), 0, hp, v.S);
      if (h0 > 0) { c.save(); c.fillStyle = 'rgba(0,8,22,.38)'; c.fill(ps); c.restore(); }   // sobre la cubierta
      else A.sombraSuelo(c, ps, 0.45 * (alfa == null ? 1 : alfa), 1);
      if (parte === 'sombra') return;
    }
    c.save();
    if (alfa != null) c.globalAlpha *= alfa;
    A.prisma(c, pts, h0, h0 + hp, v, { pared: '#c85a1c', techo: C.panga, grosor: l * 0.02 }, (k) => {
      A.trazo(k, A.transformar(PANGA, x, y, ang, l * 0.82, l * 0.72));
      k.fillStyle = '#f3efe8'; k.fill();
      A.trazo(k, A.transformar(caja(-0.48, -0.08, -0.34, 0.08), x, y, ang, l)); k.fillStyle = '#2a3540'; k.fill();
      A.trazo(k, A.transformar(caja(-0.05, -0.2, 0.01, 0.2), x, y, ang, l)); k.fillStyle = C.panga; k.fill();
    });
    c.restore();
  }
  A.dibujarPanga = function (c, x, y, ang, L, o) {
    o = o || {};
    const v = A.vistaLocal(x, y, 0);
    c.save();
    c.translate(x, y);
    if (o.sombra !== false && o.parte !== 'cuerpo') {
      const ag = new Path2D();
      subtrazo(ag, A.transformar(PANGA, 0, 0, ang, L * 1.08, L * 1.2), 0, 0, false);
      A.sombraSuelo(c, ag, 0.2, L * 0.06);
    }
    pangaLocal(c, 0, 0, ang, L, 0, v, o.alfa, o.parte);
    c.restore();
  };

  /* ---------- Gaviota (cuerpo o sombra sobre el agua) ---------- */
  A.dibujarGaviota = function (c, x, y, ang, s, fase, amp, alt, parte) {
    const forma = () => {
      const k = (1 + Math.cos(fase)) / 2;
      const span = s * (1 - 0.3 * amp * (1 - k));
      const sw = s * 0.14 * amp * Math.sin(fase);
      c.beginPath();
      c.moveTo(s * 0.12, -s * 0.04);
      c.bezierCurveTo(s * 0.24, -span * 0.35, s * 0.1, -span * 0.75, -s * 0.12 + sw, -span);
      c.bezierCurveTo(-s * 0.1, -span * 0.7, -s * 0.3, -span * 0.35, -s * 0.14, -s * 0.05);
      c.lineTo(-s * 0.4, -s * 0.06);
      c.lineTo(-s * 0.4, s * 0.06);
      c.lineTo(-s * 0.14, s * 0.05);
      c.bezierCurveTo(-s * 0.3, span * 0.35, -s * 0.1, span * 0.7, -s * 0.12 + sw, span);
      c.bezierCurveTo(s * 0.1, span * 0.75, s * 0.24, span * 0.35, s * 0.12, s * 0.04);
      c.closePath();
    };
    const L = A.luz;
    if (parte !== 'cuerpo') {
      c.save();
      c.translate(x + L.sx * L.k * alt * 1.6, y + L.sy * L.k * alt * 1.6);
      c.rotate(ang);
      const k = (1 + Math.cos(fase)) / 2, span = s * (1 - 0.3 * amp * (1 - k));
      const ps = new Path2D();                                   // silueta simplificada de la sombra
      ps.moveTo(s * 0.12, 0); ps.lineTo(-s * 0.12, -span); ps.lineTo(-s * 0.22, -span * 0.9); ps.lineTo(-s * 0.4, 0);
      ps.lineTo(-s * 0.22, span * 0.9); ps.lineTo(-s * 0.12, span); ps.closePath();
      A.sombraSuelo(c, ps, 0.3, 1.5);
      c.restore();
    }
    if (parte !== 'sombra') {
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      forma();
      c.fillStyle = '#f4f7f9';
      c.fill();
      c.clip();
      c.fillStyle = '#39424a';
      c.fillRect(-s * 0.5, -s * 1.1, s * 0.7, s * 0.24);
      c.fillRect(-s * 0.5, s * 0.86, s * 0.7, s * 0.24);
      c.restore();
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      c.beginPath();
      c.ellipse(0, 0, s * 0.25, s * 0.065, 0, 0, TAU);
      c.fillStyle = '#ffffff';
      c.fill();
      c.fillStyle = '#f2b630';
      c.fillRect(s * 0.21, -s * 0.016, s * 0.07, s * 0.032);
      c.restore();
    }
  };

  /* ---------- Partículas de espuma (estela, vapor) ---------- */
  // Varias manchas de espuma irregulares (burbujas y jirones), no círculos lisos
  const sprites = [];
  (function () {
    const rnd = A.azar(7);
    for (let n = 0; n < 6; n++) {
      const sp = document.createElement('canvas');
      sp.width = sp.height = 64;
      const sc = sp.getContext('2d');
      const g = sc.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,.5)');
      g.addColorStop(0.5, 'rgba(255,255,255,.2)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      sc.fillStyle = g;
      sc.fillRect(0, 0, 64, 64);
      for (let k = 0; k < 70; k++) {
        const a = rnd() * TAU, r = Math.pow(rnd(), 0.7) * 26;
        const x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r, s = 1 + rnd() * 5 * (1 - r / 32);
        sc.fillStyle = 'rgba(255,255,255,' + Math.max(0, (0.25 + rnd() * 0.6) * (1 - r / 30)) + ')';
        sc.beginPath(); sc.arc(x, y, s, 0, TAU); sc.fill();
      }
      sprites.push(sp);
    }
  })();
  const liso = document.createElement('canvas');
  liso.width = liso.height = 64;
  (function () {
    const sc = liso.getContext('2d');
    const g = sc.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    sc.fillStyle = g;
    sc.fillRect(0, 0, 64, 64);
  })();

  A.Espuma = class {
    constructor(max, friccion, suave) {
      this.max = max || 2400;
      this.friccion = friccion == null ? 0.35 : friccion;   // velocidad restante tras 1 s
      this.suave = !!suave;                                  // vapor: manchas lisas
      this.p = [];
    }
    emitir(x, y, vx, vy, vida, tam, crec, alfa) {
      if (this.p.length >= this.max) return;
      this.p.push({ x, y, vx, vy, v: vida, vm: vida, t: tam, c: crec, a: alfa, s: (Math.random() * sprites.length) | 0, r: Math.random() * TAU });
    }
    actualizar(dt) {
      const p = this.p;
      const k = Math.pow(this.friccion, dt);
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        q.v -= dt;
        if (q.v <= 0) { p[i] = p[p.length - 1]; p.pop(); continue; }
        q.x += q.vx * dt; q.y += q.vy * dt;
        q.vx *= k; q.vy *= k;
        q.t += q.c * dt;
      }
    }
    dibujar(c) {
      for (const q of this.p) {
        const f = q.v / q.vm;
        const ent = Math.min(1, (q.vm - q.v) * 5);
        if (this.suave) {
          c.globalAlpha = q.a * f * Math.sqrt(f) * ent;
          c.drawImage(liso, q.x - q.t, q.y - q.t, q.t * 2, q.t * 2);
          continue;
        }
        c.globalAlpha = Math.min(1, q.a * 1.8) * f * Math.sqrt(f) * ent;
        const cs = Math.cos(q.r), sn = Math.sin(q.r);
        c.setTransform(cs * A.dpr, sn * A.dpr, -sn * A.dpr, cs * A.dpr, q.x * A.dpr, q.y * A.dpr);
        c.drawImage(sprites[q.s], -q.t, -q.t, q.t * 2, q.t * 2);
      }
      c.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
      c.globalAlpha = 1;
    }
    vaciar() { this.p.length = 0; }
  };

  // Estela de una bolichera en movimiento
  A.estelaBolichera = function (esp, x, y, ang, L, vel, dt) {
    if (vel < 12) return;
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const aMundo = (lx, ly) => [x + (lx * cs - ly * sn) * L, y + (lx * sn + ly * cs) * L];
    const k = Math.min(vel / 60, 1.6);
    const n = (tasa) => { const r = tasa * k * dt; let m = Math.floor(r); if (Math.random() < r - m) m++; return m; };
    const px = -sn, py = cs;
    for (const lado of [-1, 1]) {
      for (let i = n(40); i > 0; i--) {
        const [wx, wy] = aMundo(-0.5, lado * 0.1);
        const lat = lado * (5 + Math.random() * 9) * k * (L / 120);
        esp.emitir(wx, wy, px * lat - cs * vel * 0.05, py * lat - sn * vel * 0.05, 3 + Math.random() * 2.5, L * 0.022, L * 0.05, 0.3);
      }
      for (let i = n(28); i > 0; i--) {
        const [wx, wy] = aMundo(0.4, lado * 0.075);
        const lat = lado * (12 + Math.random() * 12) * k * (L / 120);
        esp.emitir(wx, wy, px * lat, py * lat, 0.9 + Math.random() * 0.8, L * 0.014, L * 0.045, 0.42);
      }
      for (let i = n(10); i > 0; i--) {
        const [wx, wy] = aMundo(0.05 - Math.random() * 0.4, lado * 0.135);
        const lat = lado * (6 + Math.random() * 6) * k;
        esp.emitir(wx, wy, px * lat, py * lat, 0.8 + Math.random() * 0.6, L * 0.012, L * 0.03, 0.3);
      }
    }
    for (let i = n(32); i > 0; i--) {
      const [wx, wy] = aMundo(-0.52, (Math.random() - 0.5) * 0.09);
      esp.emitir(wx, wy, -cs * vel * 0.15 + (Math.random() - 0.5) * 6, -sn * vel * 0.15 + (Math.random() - 0.5) * 6,
        4 + Math.random() * 3, L * 0.035, L * 0.06, 0.26);
    }
  };

  /* ---------- Ondas (salpicaduras de peces) ---------- */
  A.Ondas = class {
    constructor() { this.o = []; }
    agregar(x, y, rmax, vida) { this.o.push({ x, y, r: 0, rm: rmax, v: vida, vm: vida }); }
    actualizar(dt) {
      for (let i = this.o.length - 1; i >= 0; i--) {
        const q = this.o[i];
        q.v -= dt;
        if (q.v <= 0) { this.o.splice(i, 1); continue; }
        q.r = q.rm * (1 - q.v / q.vm);
      }
    }
    dibujar(c) {
      c.lineWidth = 1.2;
      for (const q of this.o) {
        const f = q.v / q.vm;
        c.strokeStyle = 'rgba(255,255,255,' + (0.55 * f) + ')';
        c.beginPath();
        c.arc(q.x, q.y, q.r, 0, TAU);
        c.stroke();
      }
    }
  };

  /* ---------- Bucle de animación con pausa en pestañas ocultas ---------- */
  A.bucle = function (paso) {
    let ultimo = 0, id = 0;
    const cuadro = (ahora) => {
      const dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 1 / 60;
      ultimo = ahora;
      paso(dt);
      id = requestAnimationFrame(cuadro);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(id); ultimo = 0; }
      else id = requestAnimationFrame(cuadro);
    });
    id = requestAnimationFrame(cuadro);
  };

  A.reducirMovimiento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
})();
