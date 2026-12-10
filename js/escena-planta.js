/* =========================================================
   Austral · Escena "La planta" (Sistema de Almacenes)
   Vista aérea de la costa: la bolichera llega a la chata,
   se bombea la pesca a la planta y salen los despachos.
   ========================================================= */
(function () {
  'use strict';
  const A = window.Austral;
  const TAU = A.TAU, clamp = A.clamp;

  const SOL = [0.72, 0.24];                     // reflejo del sol sobre el mar, abajo a la derecha
  const agua = A.crearAgua(document.getElementById('agua'), { sun: SOL, escala: 0.8, deep: [0.01, 0.09, 0.17], mid: [0.04, 0.3, 0.42] });
  const cv = document.getElementById('escena');
  const logo = new Image();                      // logo que va pintado en el techo de la planta
  logo.onload = () => { if (W) pintarFondo(); };
  logo.src = 'assets/logo-austral-blanco.png';
  const ctx = cv.getContext('2d');
  const fondo = document.createElement('canvas');
  const fctx = fondo.getContext('2d');
  const espuma = new A.Espuma(1800);
  const vapor = new A.Espuma(400, 0.9, true);

  let W = 0, H = 0, dpr = 1, L = 120, costaBase = 300, angosto = false;
  let caja, chata, amarre, tubo, ruta, montacargas, fondeadas, chimenea;
  let fases = [], total = 1, tc = 0, tiempo = 0, flujo = 0;
  const barco = { x: 0, y: 0, ang: Math.PI, vel: 0 };
  const gaviotas = Array.from({ length: 4 }, (_, i) => ({
    a: Math.random() * TAU, rad: 0.3 + Math.random() * 0.7, w: (0.25 + Math.random() * 0.3) * (i % 2 ? 1 : -1),
    x: 0, y: 0, ang: 0, alt: 24 + Math.random() * 20, ph: Math.random() * TAU, s: 0.9 + Math.random() * 0.2, g: Math.random() * TAU
  }));

  const costa = (x) => costaBase + Math.sin(x / W * Math.PI * 1.6 + 0.6) * H * 0.03 + Math.sin(x / W * Math.PI * 5.3 + 1.7) * H * 0.007;
  function trazoCosta(c, d) {
    c.beginPath();
    for (let x = -10; x <= W + 10; x += 8) {
      const y = costa(x) + d;
      if (x === -10) c.moveTo(x, y); else c.lineTo(x, y);
    }
  }

  /* ---------- Polilíneas (tubería, rutas) ---------- */
  function polilinea(pts) {
    const seg = [];
    let largo = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      seg.push({ a: pts[i - 1], b: pts[i], d, ini: largo });
      largo += d;
    }
    return { pts, seg, largo };
  }
  function puntoEn(pl, s) {
    s = clamp(s, 0, pl.largo);
    for (const g of pl.seg) {
      if (s <= g.ini + g.d || g === pl.seg[pl.seg.length - 1]) {
        const k = g.d ? (s - g.ini) / g.d : 0;
        return { x: g.a.x + (g.b.x - g.a.x) * k, y: g.a.y + (g.b.y - g.a.y) * k };
      }
    }
    return pl.pts[0];
  }

  /* ---------- Medidas ---------- */
  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    A.dpr = dpr;
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = fondo.width = Math.round(W * dpr);
    cv.height = fondo.height = Math.round(H * dpr);
    agua.medir();
    A.fijarLuz(SOL, W, H);
    A.prepararCapa(W, H);
    angosto = W < 960;

    costaBase = angosto ? H * 0.24 : H * 0.4;
    // el mar solo se calcula por debajo de la orilla más alta (la tierra lo tapa)
    let alta = Infinity;
    for (let x = 0; x <= W; x += 6) alta = Math.min(alta, costa(x));
    agua.tierra(1 - (alta - 8) / H);
    let x0, x1;
    if (angosto) { x0 = W * 0.05; x1 = W * 0.95; }
    else {
      const rt = document.querySelector('.tarjeta').getBoundingClientRect();
      x0 = W * 0.2; x1 = Math.min(W * 0.68, rt.left - 36);
    }
    let minC = Infinity;
    for (let x = x0; x <= x1; x += 4) minC = Math.min(minC, costa(x));
    const y0 = angosto ? 74 : 84;
    caja = { x: x0, y: y0, w: x1 - x0, h: Math.max(90, minC - 40 - y0) };
    L = clamp(Math.min(W, H) * 0.15, 70, 150);

    const X = (f) => caja.x + f * caja.w, Y = (f) => caja.y + f * caja.h;
    const cx = angosto ? W * 0.62 : X(0.74);
    chata = { x: cx, y: costa(cx) + (angosto ? H * 0.07 : H * 0.17), w: L * 0.62, h: L * 0.21 };
    amarre = { x: chata.x - L * 0.04, y: chata.y + chata.h / 2 + L * 0.135 + 3 };
    const bomba = { x: chata.x - chata.w * 0.28, y: chata.y };
    const orilla = { x: bomba.x - L * 0.25, y: costa(bomba.x - L * 0.25) };
    tubo = polilinea([bomba, orilla, { x: X(0.44), y: caja.y + caja.h }, { x: X(0.44), y: Y(0.8) }]);
    tubo.orilla = Math.hypot(orilla.x - bomba.x, orilla.y - bomba.y);
    chimenea = { x: X(0.548), y: Y(0.74) };

    // camiones: entran por la garita, rodean los almacenes, cargan y salen
    const gx = X(0.595);
    ruta = polilinea([
      { x: gx + 4, y: -60 }, { x: gx + 4, y: Y(0.89) }, { x: X(0.97), y: Y(0.89) },
      { x: X(0.97), y: Y(0.73) }, { x: X(0.97), y: Y(0.04) }, { x: gx - 4, y: Y(0.04) }, { x: gx - 4, y: -60 }
    ]);
    ruta.pausa = ruta.seg[0].d + ruta.seg[1].d + ruta.seg[2].d;
    montacargas = [
      { a: { x: X(0.7), y: Y(0.72) }, b: { x: X(0.7), y: Y(0.6) }, ph: 0 },
      { a: { x: X(0.87), y: Y(0.78) }, b: { x: X(0.87), y: Y(0.6) }, ph: 2.1 }
    ];
    fondeadas = [
      { x: chata.x + L * 1.7, y: chata.y + L * 0.9, ang: -2.6, ph: 0 },
      { x: chata.x - L * 1.9, y: Math.max(costa(chata.x - L * 1.9) + L * 0.45, chata.y - L * 0.3), ang: 2.95, ph: 1.7 }
    ];

    fases = [
      { id: 'arribo', n: 'Arribo a planta', d: 12 },
      { id: 'descarga', n: 'Descarga y bombeo de pesca', d: 13 },
      { id: 'produccion', n: 'Producción de harina y aceite', d: 11 },
      { id: 'despacho', n: 'Almacenamiento y despacho', d: 8 }
    ];
    total = fases.reduce((s, f) => s + f.d, 0);

    pintarFondo();
  }

  /* ---------- Fondo estático: tierra, planta, tubería, chata ---------- */
  function pintarFondo() {
    const c = fctx;
    const rnd = A.azar(11);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    A.sinSombra(c);

    // aguas someras turquesa
    for (let d = 70; d >= 0; d -= 5) {
      trazoCosta(c, d);
      c.strokeStyle = 'rgba(80,190,196,' + (1 - d / 70) * 0.07 + ')';
      c.lineWidth = 10;
      c.stroke();
    }

    // tubería submarina
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(tubo.pts[0].x, tubo.pts[0].y); c.lineTo(tubo.pts[1].x, tubo.pts[1].y);
    c.strokeStyle = 'rgba(3,18,34,.4)'; c.lineWidth = 6; c.stroke();
    c.strokeStyle = 'rgba(140,190,205,.18)'; c.lineWidth = 1.5; c.stroke();

    // tierra (desierto costero)
    c.beginPath();
    c.moveTo(-10, -10); c.lineTo(W + 10, -10);
    for (let x = W + 10; x >= -10; x -= 6) c.lineTo(x, costa(x));
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, costaBase + H * 0.04);
    g.addColorStop(0, '#b29b74'); g.addColorStop(1, '#d4c19a');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    for (let k = 0; k < 20; k++) {
      const x = rnd() * W, y = rnd() * costaBase, r = 40 + rnd() * 150;
      const gg = c.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, rnd() < 0.5 ? 'rgba(255,240,210,.16)' : 'rgba(110,85,55,.13)');
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gg;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const granos = Math.min(9000, (W * costaBase) / 120);
    for (let k = 0; k < granos; k++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(90,70,40,.12)' : 'rgba(255,250,235,.12)';
      c.fillRect(rnd() * W, rnd() * (costaBase + H * 0.05), 1.3, 1.3);
    }
    c.restore();
    trazoCosta(c, -4); c.strokeStyle = 'rgba(125,104,72,.45)'; c.lineWidth = 8; c.stroke();

    const b = caja, X = (f) => b.x + f * b.w, Y = (f) => b.y + f * b.h;

    // tubería en tierra
    c.beginPath();
    c.moveTo(tubo.pts[1].x, tubo.pts[1].y);
    for (let i = 2; i < tubo.pts.length; i++) c.lineTo(tubo.pts[i].x, tubo.pts[i].y);
    c.strokeStyle = '#7d878d'; c.lineWidth = 4.5; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.2; c.stroke();

    // vía de acceso hasta la garita
    const gx = X(0.595);
    c.fillStyle = '#5b6268';
    c.fillRect(gx - 13, -10, 26, b.y + 12);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.setLineDash([6, 6]);
    c.beginPath(); c.moveTo(gx, -10); c.lineTo(gx, b.y); c.stroke(); c.setLineDash([]);

    // recinto de la planta (losa de concreto con un murete perimetral)
    const hu = L / 120;                                       // escala de alturas
    c.save();
    A.sombra(c, 10, 5 * hu, 0.4);
    A.rr(c, b.x, b.y, b.w, b.h, 10);
    c.fillStyle = '#5a6268';
    c.fill();
    c.restore();
    c.save();
    A.rr(c, b.x, b.y, b.w, b.h, 10);
    c.clip();
    const gl = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    gl.addColorStop(0, 'rgba(255,255,255,.05)'); gl.addColorStop(1, 'rgba(0,0,0,.08)');
    c.fillStyle = gl; c.fillRect(b.x, b.y, b.w, b.h);
    for (let k = 0; k < b.w * b.h / 45; k++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.06)';
      c.fillRect(b.x + rnd() * b.w, b.y + rnd() * b.h, 1.4, 1.4);
    }
    // manchas de uso y pistas internas
    for (let k = 0; k < 7; k++) {
      const x = b.x + rnd() * b.w, y = b.y + rnd() * b.h, r = 20 + rnd() * 50;
      const gg = c.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, 'rgba(20,20,20,.10)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gg; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    c.fillStyle = '#6a7378';
    c.fillRect(X(0.02), Y(0.855), X(0.985) - X(0.02), Y(0.925) - Y(0.855));
    c.fillRect(X(0.575), b.y, X(0.615) - X(0.575), Y(0.925) - b.y);
    c.fillRect(X(0.952), Y(0.01), X(0.988) - X(0.952), Y(0.925) - Y(0.01));
    c.fillRect(X(0.575), Y(0.01), X(0.988) - X(0.575), Y(0.07) - Y(0.01));
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1; c.setLineDash([5, 6]);
    c.beginPath(); c.moveTo(X(0.03), Y(0.89)); c.lineTo(X(0.98), Y(0.89)); c.stroke();
    c.setLineDash([]);
    c.restore();
    A.rr(c, b.x, b.y, b.w, b.h, 10);
    c.strokeStyle = 'rgba(240,236,226,.65)'; c.lineWidth = 2.2; c.stroke();
    c.fillStyle = '#5b6268'; c.fillRect(gx - 13, b.y - 2, 26, 5);

    // zona de tanques de aceite de pescado (dique de contención)
    A.rr(c, X(0.015), Y(0.06), X(0.235) - X(0.015), Y(0.8) - Y(0.06), 4);
    c.fillStyle = '#5f676e'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 1.2; c.stroke();
    const rt = Math.min(b.w * 0.046, b.h * 0.15);
    const tanques = [[0.07, 0.25], [0.18, 0.25], [0.07, 0.6], [0.18, 0.6]].map(([fx, fy]) => [X(fx), Y(fy)]);

    // edificio de proceso, secadores, chimenea, almacenes y patio de sacos
    const px0 = X(0.26), py0 = Y(0.08), pw = X(0.56) - px0, ph = Y(0.45) - py0;
    const PROCESO = A.caja(px0, py0, px0 + pw, py0 + ph);
    const hProc = 20 * hu, hTanq = 17 * hu, hAlm = 16 * hu, hChim = 46 * hu, hSec = 7 * hu;
    const almacenes = [[X(0.625), Y(0.1), X(0.775) - X(0.625), Y(0.58) - Y(0.1), 'ALM. 1'], [X(0.79), Y(0.1), X(0.94) - X(0.79), Y(0.58) - Y(0.1), 'ALM. 2']];
    const secadores = [[0.55, 0.63], [0.69, 0.77]].map(([a, z]) => [X(0.27), Y(a), X(0.515) - X(0.27), Y(z) - Y(a)]);
    const rChim = Math.max(4, rt * 0.22);

    const vPro = vista(px0 + pw / 2, py0 + ph / 2);
    vS = vPro.S;

    // 1 · sombras de todos los volúmenes sobre el suelo
    c.beginPath();
    A.trazoSombra(c, PROCESO, 0, hProc, vPro.S);
    for (const [x, y, w, h] of almacenes) A.trazoSombra(c, A.caja(x, y, x + w, y + h), 0, hAlm, vista(x + w / 2, y + h / 2).S);
    for (const [x, y, w, h] of secadores) A.trazoSombra(c, A.caja(x + h * 0.3, y + h * 0.1, x + w - h * 0.3, y + h * 0.9), 0, hSec, vista(x + w / 2, y + h / 2).S);
    A.rellenarSombra(c, 0.5, 2.5);
    c.save();
    c.lineCap = 'round';
    if ('filter' in c) c.filter = 'blur(' + 2.5 * dpr + 'px)';
    c.strokeStyle = 'rgba(0,8,22,.5)';
    for (const [x, y] of tanques) { const S = vista(x, y).S; c.lineWidth = rt * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + S[0] * hTanq, y + S[1] * hTanq); c.stroke(); }
    { const S = vista(chimenea.x, chimenea.y).S; c.lineWidth = rChim * 2; c.beginPath(); c.moveTo(chimenea.x, chimenea.y); c.lineTo(chimenea.x + S[0] * hChim, chimenea.y + S[1] * hChim); c.stroke(); }
    c.restore();

    // 2 · secadores rotatorios (cilindros horizontales sobre soportes)
    for (const [x, y, w, h] of secadores) cilindro(c, x, y, w, h, hSec);

    // 3 · tanques de aceite (cilindros verticales con techo cónico)
    for (const [x, y] of tanques) tanque(c, x, y, rt, hTanq);

    // 4 · edificio de proceso: techo azul Austral con el logo pintado
    A.prisma(c, PROCESO, 0, hProc, vPro, { pared: '#c3ccd3', techo: '#0b4790', franja: '#023F84', grosor: 1.4 }, (k) => {
      const gt = k.createLinearGradient(px0, py0, px0 + pw, py0 + ph);
      gt.addColorStop(0, 'rgba(255,255,255,.08)'); gt.addColorStop(1, 'rgba(0,0,0,.14)');
      k.fillStyle = gt; k.fillRect(px0, py0, pw, ph);
      k.strokeStyle = 'rgba(255,255,255,.07)'; k.lineWidth = 1;
      k.beginPath();
      for (let x = px0 + 4; x < px0 + pw; x += 5) { k.moveTo(x, py0); k.lineTo(x, py0 + ph); }
      k.stroke();
      A.trazo(k, PROCESO); A.granular(k, 1, 0.35);
      // logo de Austral pintado sobre el techo
      if (logo.complete && logo.naturalWidth) {
        let lw = pw * 0.8, lh = lw * logo.naturalHeight / logo.naturalWidth;
        if (lh > ph * 0.46) { lh = ph * 0.46; lw = lh * logo.naturalWidth / logo.naturalHeight; }
        k.save();
        k.globalAlpha = 0.93;
        k.drawImage(logo, px0 + (pw - lw) / 2, py0 + ph * 0.44 - lh / 2, lw, lh);
        k.restore();
      } else {
        const fs = Math.max(9, Math.min(pw / 7.5, ph * 0.34));
        k.font = '800 ' + fs + 'px "Figtree", "Segoe UI", sans-serif';
        k.textAlign = 'center'; k.textBaseline = 'middle';
        k.fillStyle = 'rgba(255,255,255,.86)';
        k.fillText('AUSTRAL', px0 + pw / 2, py0 + ph * 0.44);
      }
      // equipos sobre el techo (ventiladores y claraboyas)
      [[0.06, 0.8], [0.84, 0.78], [0.9, 0.1]].forEach(([fx, fy]) => {
        const ex = px0 + pw * fx, ey = py0 + ph * fy, ew = pw * 0.06, eh = ph * 0.12;
        k.fillStyle = 'rgba(0,8,22,.35)'; k.fillRect(ex + vS[0] * 3 * hu, ey + vS[1] * 3 * hu, ew, eh);
        k.fillStyle = '#c3cbd1'; k.fillRect(ex, ey, ew, eh);
        k.fillStyle = 'rgba(255,255,255,.5)'; k.fillRect(ex, ey, ew, eh * 0.25);
      });
      k.fillStyle = 'rgba(190,225,245,.35)';
      for (let i = 0; i < 4; i++) k.fillRect(px0 + pw * (0.16 + i * 0.19), py0 + ph * 0.07, pw * 0.1, ph * 0.06);
    });

    // 5 · chimenea
    cilindroVertical(c, chimenea.x, chimenea.y, rChim, hChim, '#4a5258', (tx, ty) => {
      c.beginPath(); c.arc(tx, ty, rChim, 0, TAU); c.fillStyle = '#5d666c'; c.fill();
      c.beginPath(); c.arc(tx, ty, rChim * 0.62, 0, TAU); c.fillStyle = '#111'; c.fill();
    });
    const vc = vista(chimenea.x, chimenea.y);
    chimenea.tx = chimenea.x + vc.ld[0] * hChim; chimenea.ty = chimenea.y + vc.ld[1] * hChim;

    // 6 · almacenes de harina (techos a dos aguas)
    for (const [x, y, w, h, nombre] of almacenes) almacen(c, x, y, w, h, hAlm, nombre);

    // 7 · patio de sacos de harina sobre parihuelas
    const sx0 = X(0.625), sx1 = X(0.94), sy0 = Y(0.63), sy1 = Y(0.83);
    const cel = clamp(b.w * 0.016, 6, 11), gap = 3, hs = 3.2 * hu;
    const pilas = [];
    for (let y = sy0; y + cel <= sy1; y += cel + gap) {
      for (let x = sx0; x + cel <= sx1; x += cel + gap) { if (rnd() >= 0.16) pilas.push([x, y]); }
    }
    const vp = vista((sx0 + sx1) / 2, (sy0 + sy1) / 2);
    c.beginPath();
    for (const [x, y] of pilas) A.trazoSombra(c, A.caja(x, y, x + cel, y + cel), 0, hs, vp.S);
    A.rellenarSombra(c, 0.45, 1);
    for (const [x, y] of pilas) {
      A.prisma(c, A.caja(x, y, x + cel, y + cel), 0, hs, vp, { pared: '#b9a98a', techo: '#efe7d4', brillo: false }, (k) => {
        k.strokeStyle = 'rgba(120,100,70,.45)'; k.lineWidth = 0.7;
        k.beginPath(); k.moveTo(x + cel / 2, y + 1); k.lineTo(x + cel / 2, y + cel - 1);
        k.moveTo(x + 1, y + cel / 2); k.lineTo(x + cel - 1, y + cel / 2); k.stroke();
      });
    }

    // 8 · chata de descarga (plataforma flotante)
    const CHATA = A.caja(chata.x - chata.w / 2, chata.y - chata.h / 2, chata.x + chata.w / 2, chata.y + chata.h / 2);
    const vch = vista(chata.x, chata.y), hch = 4.5 * hu;
    c.beginPath(); A.trazoSombra(c, CHATA, 0, hch + 6 * hu, vch.S); A.rellenarSombra(c, 0.5, 2);
    A.prisma(c, CHATA, 0, hch, vch, { pared: '#3b4248', base: '#8c2a20', baseAlto: 0.35, techo: '#6c757b' }, (k) => {
      A.trazo(k, CHATA); A.granular(k, 1, 0.6);
      k.strokeStyle = '#f2c230'; k.lineWidth = 1.5;
      A.rr(k, chata.x - chata.w / 2 + 2, chata.y - chata.h / 2 + 2, chata.w - 4, chata.h - 4, 2); k.stroke();
      k.fillStyle = '#d2201a'; k.fillRect(chata.x - chata.w * 0.36, chata.y - chata.h * 0.25, chata.w * 0.16, chata.h * 0.5);
      k.fillStyle = '#1d2329';
      for (let i = -2; i <= 2; i++) { k.beginPath(); k.arc(chata.x + i * chata.w * 0.18, chata.y + chata.h / 2, 2.2, 0, TAU); k.fill(); }
    });
    const CAS = A.caja(chata.x + chata.w * 0.12, chata.y - chata.h * 0.32, chata.x + chata.w * 0.36, chata.y + chata.h * 0.32);
    c.save(); c.translate(vch.ld[0] * hch, vch.ld[1] * hch);
    c.beginPath(); A.trazoSombra(c, CAS, 0, 6 * hu, vch.S); A.rellenarSombra(c, 0.4, 1);
    c.restore();
    A.prisma(c, CAS, hch, hch + 6 * hu, vch, { pared: '#dfe5ea', techo: '#f3f6f8', grosor: 1 });
  }

  const vista = (x, y) => A.vistaLocal(x, y, 0);
  let vS = [0, 0];

  function tanque(c, x, y, r, h) {
    cilindroVertical(c, x, y, r, h, '#c9d0d5', (tx, ty) => {
      const Lz = A.luz;
      const g = c.createRadialGradient(tx + Lz.ux * r * 0.35, ty + Lz.uy * r * 0.35, r * 0.1, tx, ty, r);
      g.addColorStop(0, '#fbfcfd'); g.addColorStop(1, '#a2adb5');
      c.beginPath(); c.arc(tx, ty, r, 0, TAU); c.fillStyle = g; c.fill();
      c.beginPath(); c.arc(tx, ty, r * 0.72, 0, TAU); c.strokeStyle = 'rgba(0,0,0,.1)'; c.lineWidth = 1; c.stroke();
      c.beginPath(); c.arc(tx, ty, r * 0.12, 0, TAU); c.fillStyle = '#8f9aa1'; c.fill();
      c.beginPath(); c.arc(tx, ty, r, 0, TAU); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.stroke();
    });
  }

  // cilindro vertical: costado sombreado según el sol y techo desplazado por la perspectiva
  function cilindroVertical(c, x, y, r, h, color, techo) {
    const v = vista(x, y), Lz = A.luz;
    const tx = x + v.ld[0] * h, ty = y + v.ld[1] * h;
    const g = c.createLinearGradient(x - Lz.ux * r, y - Lz.uy * r, x + Lz.ux * r, y + Lz.uy * r);
    g.addColorStop(0, A.tono(color, 0.42)); g.addColorStop(0.6, A.tono(color, 0.85)); g.addColorStop(1, A.tono(color, 1.1));
    c.save();
    c.lineCap = 'round';
    c.lineWidth = r * 2;
    c.strokeStyle = g;
    c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke();
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = g; c.fill();
    c.restore();
    techo(tx, ty);
  }

  // cilindro horizontal (secador) sobre soportes de altura h
  function cilindro(c, x, y, w, h, alto) {
    const v = vista(x + w / 2, y + h / 2);
    const dx = v.ld[0] * alto, dy = v.ld[1] * alto;
    c.fillStyle = '#3d454b';
    for (const f of [0.15, 0.5, 0.85]) {                       // soportes
      c.beginPath(); c.moveTo(x + w * f, y + h / 2); c.lineTo(x + w * f + dx, y + h / 2 + dy);
      c.strokeStyle = '#3d454b'; c.lineWidth = h * 0.5; c.stroke();
    }
    const Lz = A.luz;
    const g = c.createLinearGradient(0, y + dy - Lz.uy * h * 0.5, 0, y + dy + h + Lz.uy * h * 0.5);
    g.addColorStop(0, Lz.uy > 0 ? '#5f6a71' : '#eef1f3'); g.addColorStop(0.5, '#aeb7bd'); g.addColorStop(1, Lz.uy > 0 ? '#eef1f3' : '#5f6a71');
    A.rr(c, x + dx, y + dy, w, h, h / 2); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(40,50,58,.35)'; c.lineWidth = 1.2;
    c.beginPath();
    for (let k = 1; k < 5; k++) { const xx = x + dx + w * k / 5; c.moveTo(xx, y + dy + 1); c.lineTo(xx, y + dy + h - 1); }
    c.stroke();
  }

  function almacen(c, x, y, w, h, alto, nombre) {
    const v = vista(x + w / 2, y + h / 2), Lz = A.luz;
    A.prisma(c, A.caja(x, y, x + w, y + h), 0, alto, v, { pared: '#c9d0d5', techo: '#d5dbdf', grosor: 1.4 }, (k) => {
      // dos aguas: la mitad que mira al sol más clara
      const luzDer = Lz.ux > 0;
      k.fillStyle = luzDer ? '#b4bcc3' : '#eef1f3'; k.fillRect(x, y, w / 2, h);
      k.fillStyle = luzDer ? '#eef1f3' : '#b4bcc3'; k.fillRect(x + w / 2, y, w / 2, h);
      k.strokeStyle = 'rgba(0,0,0,.07)'; k.lineWidth = 1;
      k.beginPath();
      for (let yy = y + 3; yy < y + h; yy += 3.5) { k.moveTo(x, yy); k.lineTo(x + w, yy); }
      k.stroke();
      k.strokeStyle = 'rgba(255,255,255,.85)'; k.lineWidth = 1.6;
      k.beginPath(); k.moveTo(x + w / 2, y); k.lineTo(x + w / 2, y + h); k.stroke();
      A.trazo(k, A.caja(x, y, x + w, y + h)); A.granular(k, 1, 0.3);
      k.fillStyle = 'rgba(180,215,235,.5)';
      for (let i = 0; i < 3; i++) { k.fillRect(x + w * 0.18, y + h * (0.18 + i * 0.27), w * 0.12, h * 0.08); k.fillRect(x + w * 0.7, y + h * (0.18 + i * 0.27), w * 0.12, h * 0.08); }
      k.save();
      k.translate(x + w * 0.25, y + h * 0.5);
      k.rotate(-Math.PI / 2);
      k.font = '700 ' + clamp(w * 0.13, 8, 11) + 'px "Figtree", "Segoe UI", sans-serif';
      k.textAlign = 'center'; k.textBaseline = 'middle';
      k.fillStyle = 'rgba(30,40,50,.45)';
      k.fillText(nombre, 0, 0);
      k.restore();
    });
    // portón en la pared que se ve
    const ax = x + w * 0.32, bx = x + w * 0.68, yb = y + h;
    c.beginPath();
    c.moveTo(ax, yb); c.lineTo(bx, yb); c.lineTo(bx + v.ld[0] * alto * 0.7, yb + v.ld[1] * alto * 0.7); c.lineTo(ax + v.ld[0] * alto * 0.7, yb + v.ld[1] * alto * 0.7);
    c.closePath();
    c.fillStyle = 'rgba(35,42,48,.85)';
    if (v.ld[1] < 0) c.fill();
  }

  /* ---------- Guion de la bolichera ---------- */
  function faseDe(t) {
    let acc = 0;
    for (let i = 0; i < fases.length; i++) {
      if (t < acc + fases[i].d) return { i, f: fases[i], u: t - acc };
      acc += fases[i].d;
    }
    const i = fases.length - 1;
    return { i, f: fases[i], u: fases[i].d };
  }

  function posBarco(t) {
    const { f, u } = faseDe(t);
    if (f.id === 'arribo') {
      const k = u / f.d, s = 1 - Math.pow(1 - k, 2.2);
      return A.bez({ x: W + L * 1.2, y: H + L * 0.4 }, { x: amarre.x + W * 0.3, y: amarre.y + 4 }, amarre, s);
    }
    if (f.id === 'descarga') return { x: amarre.x, y: amarre.y };
    const p1 = { x: amarre.x - W * 0.22, y: amarre.y + 6 };
    const p2 = { x: amarre.x - W * 0.08, y: H + L * 1.6 };
    if (f.id === 'produccion') { const k = u / f.d; return A.bez(amarre, p1, p2, k * k * (1.6 - 0.6 * k)); }
    return p2;
  }

  /* ---------- Simulación ---------- */
  function actualizar(dt) {
    tiempo += dt;
    tc = (tc + dt) % total;
    const { i, f, u } = faseDe(tc);

    const p = posBarco(tc);
    let dx = 0, dy = 0;
    if (tc + 0.1 < total) { const q = posBarco(tc + 0.1); dx = q.x - p.x; dy = q.y - p.y; }
    const vel = Math.hypot(dx, dy) / 0.1;
    if (vel > 15) barco.ang = A.lerpAng(barco.ang, Math.atan2(dy, dx), 1 - Math.exp(-dt * 4));
    else if (f.id === 'descarga') barco.ang = A.lerpAng(barco.ang, Math.PI, 1 - Math.exp(-dt * 2));
    barco.x = p.x; barco.y = p.y; barco.vel = vel;
    if (barco.y < H + L * 1.5) A.estelaBolichera(espuma, barco.x, barco.y, barco.ang, L, vel, dt);

    // bombeo por la tubería
    const objetivoFlujo = f.id === 'descarga' || (f.id === 'produccion' && u < 4) ? 1 : 0;
    flujo += (objetivoFlujo - flujo) * (1 - Math.exp(-dt * 1.5));

    // vapor de la chimenea (más intenso en producción)
    const tasa = (f.id === 'produccion' || f.id === 'despacho' ? 12 : 5) * dt;
    if (Math.random() < tasa % 1) emitirVapor();
    for (let k = 0; k < Math.floor(tasa); k++) emitirVapor();

    espuma.actualizar(dt);
    vapor.actualizar(dt);

    for (const g of gaviotas) {
      g.a += g.w * dt;
      const tx = chata.x + Math.cos(g.a) * L * (0.7 + g.rad), ty = chata.y + Math.sin(g.a) * L * (0.5 + g.rad * 0.7);
      const k = 1 - Math.exp(-dt * 0.9);
      const nx = g.x + (tx - g.x) * k, ny = g.y + (ty - g.y) * k;
      const vx = (nx - g.x) / dt, vy = (ny - g.y) / dt;
      if (Math.hypot(vx, vy) > 3) g.ang = A.lerpAng(g.ang, Math.atan2(vy, vx), 1 - Math.exp(-dt * 3));
      g.x = nx; g.y = ny; g.ph += dt * 7;
    }

  }

  function emitirVapor() {
    const s = L * 0.05;
    vapor.emitir((chimenea.tx || chimenea.x) + (Math.random() - 0.5) * 3, chimenea.ty || chimenea.y, -6 - Math.random() * 6, -9 - Math.random() * 5,
      5 + Math.random() * 2, s, s * 1.1, 0.2);
  }

  /* ---------- Dibujo ---------- */
  function oleaje() {
    for (let k = 0; k < 3; k++) {
      const ph = (tiempo * 0.2 + k / 3) % 1;
      trazoCosta(ctx, 4 + (1 - ph) * 30);
      ctx.strokeStyle = 'rgba(255,255,255,' + Math.sin(ph * Math.PI) * 0.33 + ')';
      ctx.lineWidth = 1 + ph * 2.2;
      ctx.stroke();
    }
    trazoCosta(ctx, 1.5 + Math.sin(tiempo * 1.2) * 1.2);
    ctx.strokeStyle = 'rgba(255,255,255,.6)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  function dibujarFlujo() {
    if (flujo < 0.02) return;
    const paso = 16, vel = 55;
    for (let s = (tiempo * vel) % paso; s < tubo.largo; s += paso) {
      const p = puntoEn(tubo, s);
      const bajoAgua = s < tubo.orilla;
      ctx.globalAlpha = flujo * (bajoAgua ? 0.7 : 0.95);
      ctx.fillStyle = bajoAgua ? '#cfe6ee' : '#9DBEE6';
      ctx.beginPath(); ctx.arc(p.x, p.y, bajoAgua ? 1.8 : 2.1, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function dibujarManguera() {
    const { f } = faseDe(tc);
    if (f.id !== 'descarga') return;
    const bx = chata.x - chata.w * 0.28, by = chata.y;
    const ex = barco.x - L * 0.12, ey = barco.y;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + ex) / 2 - L * 0.1, (by + ey) / 2 + L * 0.05, ex, ey);
    ctx.strokeStyle = '#1b242b'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
  }

  function camion(x, y, ang, cargado, color) {
    const l = L * 0.2, w = L * 0.056, hu = L / 120;
    const v = A.vistaLocal(x, y, ang);
    const CAJA = A.caja(-l / 2, -w / 2, -l / 2 + l * 0.72, w / 2);
    const CAB = A.caja(l * 0.25, -w / 2, l * 0.5, w / 2);
    const hc = 6 * hu, hk = 7 * hu;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    A.trazoSombra(ctx, CAJA, 0, hk, v.S);
    A.trazoSombra(ctx, CAB, 0, hc, v.S);
    A.rellenarSombra(ctx, 0.45, 0);
    A.prisma(ctx, CAJA, 0, hk, v, { pared: cargado ? '#cfc6ae' : '#2d3a46', techo: cargado ? '#ece4cf' : '#3a4855', grosor: 0.8 }, (k) => {
      if (!cargado) return;
      k.strokeStyle = 'rgba(120,100,70,.5)'; k.lineWidth = 0.8;
      k.beginPath();
      for (let i = 1; i < 5; i++) { const xx = -l / 2 + l * 0.72 * i / 5; k.moveTo(xx, -w / 2); k.lineTo(xx, w / 2); }
      k.stroke();
    });
    A.prisma(ctx, CAB, 0, hc, v, { pared: color, techo: color, grosor: 0.8 }, (k) => {
      k.fillStyle = '#1b2b38'; k.fillRect(l * 0.42, -w / 2 + 1, l * 0.05, w - 2);
    });
    ctx.restore();
  }

  function dibujarCamiones() {
    const vel = L * 0.3, pausa = 3.5;
    const ciclo = ruta.largo / vel + pausa;
    const colores = ['#d2201a', '#f3f6f8', '#0a3a7a'];
    for (let k = 0; k < 3; k++) {
      const s = (tiempo + k * ciclo / 3) % ciclo;
      const tp = ruta.pausa / vel;
      const d = s < tp ? s * vel : s < tp + pausa ? ruta.pausa : (s - pausa) * vel;
      const p = puntoEn(ruta, d), q = puntoEn(ruta, d + 6), q0 = puntoEn(ruta, d - 6);
      const ang = Math.atan2(q.y - q0.y, q.x - q0.x);
      if (p.y < -30) continue;
      camion(p.x, p.y, ang, s > tp + pausa * 0.5, colores[k]);
    }
  }

  function dibujarMontacargas() {
    const hu = L / 120;
    for (const m of montacargas) {
      const k = 0.5 - 0.5 * Math.cos(tiempo * 0.7 + m.ph);
      const x = m.a.x + (m.b.x - m.a.x) * k, y = m.a.y + (m.b.y - m.a.y) * k;
      const s = L * 0.045;
      const cargado = Math.sin(tiempo * 0.7 + m.ph) > 0;
      const v = A.vistaLocal(x, y, 0);
      const CUERPO = A.caja(-s * 0.6, -s * 0.5, s * 0.6, s * 0.9);
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath(); A.trazoSombra(ctx, CUERPO, 0, 5 * hu, v.S); A.rellenarSombra(ctx, 0.45, 0);
      ctx.fillStyle = '#2a3036';
      ctx.fillRect(-s * 0.45, -s * 1.1, s * 0.15, s * 0.6); ctx.fillRect(s * 0.3, -s * 1.1, s * 0.15, s * 0.6);
      if (cargado) {
        const CARGA = A.caja(-s * 0.55, -s * 1.25, s * 0.55, -s * 0.5);
        ctx.beginPath(); A.trazoSombra(ctx, CARGA, 0, 3 * hu, v.S); A.rellenarSombra(ctx, 0.4, 0);
        A.prisma(ctx, CARGA, 0, 3 * hu, v, { pared: '#cbbf9f', techo: '#f0e9d8', brillo: false });
      }
      A.prisma(ctx, CUERPO, 0, 5 * hu, v, { pared: '#d49a1c', techo: '#f2b630', grosor: 0.8 }, (q) => {
        q.fillStyle = '#2a3036'; q.fillRect(-s * 0.35, -s * 0.2, s * 0.7, s * 0.6);
      });
      ctx.restore();
    }
  }

  const aleteo = (g) => clamp(Math.sin(tiempo * 0.5 + g.g) * 1.6, 0, 1);

  function dibujar() {
    agua.pintar(tiempo);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(fondo, 0, 0, W, H);
    oleaje();
    dibujarFlujo();
    espuma.dibujar(ctx);
    // primero todas las sombras (en una capa suave) y luego los cuerpos
    const barcos = fondeadas.map((b) => [b.x, b.y, b.ang + Math.sin(tiempo * 0.35 + b.ph) * 0.05, L * 0.9, tiempo * 0.3 + b.ph]);
    barcos.push([barco.x, barco.y, barco.ang + Math.sin(tiempo * 1.1) * 0.01, L, tiempo]);
    A.iniciarCapa();
    for (const [x, y, a, l, t] of barcos) A.dibujarBolichera(ctx, x, y, a, l, { red: 1, panga: true, t, parte: 'sombra' });
    for (const g of gaviotas) A.dibujarGaviota(ctx, g.x, g.y, g.ang, L * 0.11 * g.s, g.ph, aleteo(g), g.alt, 'sombra');
    A.volcarCapa(ctx);
    barcos.forEach(([x, y, a, l, t], i) => {
      if (i === barcos.length - 1) dibujarManguera();
      A.dibujarBolichera(ctx, x, y, a, l, { red: 1, panga: true, t, parte: 'cuerpo' });
    });
    dibujarCamiones();
    dibujarMontacargas();
    vapor.dibujar(ctx);
    for (const g of gaviotas) A.dibujarGaviota(ctx, g.x, g.y, g.ang, L * 0.11 * g.s, g.ph, aleteo(g), g.alt, 'cuerpo');
  }

  /* ---------- Arranque ---------- */
  function preparar(tInicio, segundos) {
    espuma.vaciar(); vapor.vaciar();
    tc = Math.max(0, tInicio - segundos);
    for (const g of gaviotas) { g.x = chata.x + (Math.random() - 0.5) * L * 2; g.y = chata.y + (Math.random() - 0.5) * L * 2; }
    for (let k = 0; k < segundos * 30; k++) actualizar(1 / 30);
  }

  function iniciar() {
    medir();
    if (A.reducirMovimiento) {
      preparar(fases[0].d + 4, 6);
      dibujar();
      window.addEventListener('resize', () => { medir(); preparar(fases[0].d + 4, 6); dibujar(); });
      return;
    }
    preparar(fases[0].d * 0.5, 5);
    let espera = 0;
    window.addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { medir(); espuma.vaciar(); }, 120);
    });
    A.bucle((dt) => { actualizar(dt); dibujar(); });
  }

  // Para revisión: Austral.escena.avanzar(segundos) adelanta la animación
  A.escena = { barco, avanzar(seg) { for (let k = 0; k < seg * 30; k++) actualizar(1 / 30); dibujar(); } };

  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(iniciar);
})();
