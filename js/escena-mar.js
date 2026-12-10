/* =========================================================
   Austral · Escena "El mar" (Portal de Proveedores)
   Una bolichera llega al cardumen de anchoveta, cala la red
   de cerco alrededor, la cierra y pone rumbo a planta.
   ========================================================= */
(function () {
  'use strict';
  const A = window.Austral;
  const TAU = A.TAU, clamp = A.clamp;

  const SOL = [0.84, 0.86];                     // punto donde el sol se refleja en el agua
  const agua = A.crearAgua(document.getElementById('agua'), { sun: SOL });
  const cv = document.getElementById('escena');
  const ctx = cv.getContext('2d');
  const espuma = new A.Espuma(2600);
  const ondas = new A.Ondas();

  let W = 0, H = 0, dpr = 1, Cx = 0, Cy = 0, R = 100, L = 120, V = 40;
  let fases = [], total = 1, tc = 0, tiempo = 0;
  const TH0 = Math.PI / 2;                       // la red empieza en el punto inferior del cerco

  const barco = { x: 0, y: 0, ang: Math.PI, vel: 0, red: 1, panga: true };
  const panga = { x: 0, y: 0, ang: 0.35, visible: false };
  const cardumen = { x: 0, y: 0, r: 0, alfa: 0, agit: 0 };
  const red = { desde: 0, hasta: 0, radio: 0, alfa: 0 };
  const peces = Array.from({ length: 170 }, () => ({
    r: Math.sqrt(Math.random()), a: Math.random() * TAU, w: 0.25 + Math.random() * 0.35,
    f: Math.random() * TAU, s: 0.7 + Math.random() * 0.6
  }));
  const gaviotas = Array.from({ length: 5 }, (_, i) => ({
    a: Math.random() * TAU, rad: 0.4 + Math.random() * 0.8, w: (0.25 + Math.random() * 0.3) * (i % 2 ? 1 : -1),
    x: 0, y: 0, ang: 0, alt: 24 + Math.random() * 22, ph: Math.random() * TAU, s: 0.9 + Math.random() * 0.25, g: Math.random() * TAU
  }));

  /* ---------- Medidas y guion ---------- */
  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    A.dpr = dpr;
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    agua.medir();
    A.fijarLuz(SOL, W, H);
    A.prepararCapa(W, H);

    if (W < 960) {
      Cx = W * 0.5; Cy = H * 0.19;
      R = clamp(Math.min(W * 0.28, H * 0.12), 60, 130);
    } else {
      const rh = document.querySelector('.hero').getBoundingClientRect();
      const rt = document.querySelector('.tarjeta').getBoundingClientRect();
      const x0 = rh.left + Math.min(rh.width, 540) * 0.7, x1 = rt.left;
      Cx = (x0 + x1) / 2; Cy = H * 0.46;
      R = clamp(Math.min((x1 - x0) * 0.48, H * 0.25), 110, 240);
    }
    L = clamp(R * 0.78, 70, 165);
    V = TAU * R / 15;
    fases = [
      { id: 'entrada', n: 'Navegando al cardumen', d: (W + L * 1.5 - Cx) / V },
      { id: 'cerco', n: 'Calando la red de cerco', d: (TAU * R + L * 0.75) / V },
      { id: 'cierre', n: 'Cerrando el cerco', d: 7 },
      { id: 'salida', n: 'Rumbo a planta', d: 10 },
      { id: 'calma', n: 'Rumbo a planta', d: 2.5 }
    ];
    total = fases.reduce((s, f) => s + f.d, 0);
    TH_FIN = TH0 + TAU + (L * 0.75) / R;     // la proa queda por delante de la panga
  }

  function faseDe(t) {
    let acc = 0;
    for (let i = 0; i < fases.length; i++) {
      if (t < acc + fases[i].d) return { i, f: fases[i], u: t - acc };
      acc += fases[i].d;
    }
    const i = fases.length - 1;
    return { i, f: fases[i], u: fases[i].d };
  }

  let TH_FIN = TH0 + TAU;
  function posBarco(t) {
    const { f, u } = faseDe(t);
    switch (f.id) {
      case 'entrada': {
        const k = u / f.d;
        return { x: W + L * 1.5 - V * u, y: Cy + R + Math.pow(1 - k, 2) * R * 0.55 };
      }
      case 'cerco': {
        const th = TH0 + V * u / R;
        return { x: Cx + R * Math.cos(th), y: Cy + R * Math.sin(th) };
      }
      case 'cierre': {
        const rr = R * (1 - 0.28 * A.suave(u / f.d));
        return { x: Cx + rr * Math.cos(TH_FIN), y: Cy + rr * Math.sin(TH_FIN) };
      }
      default: {
        const rr = R * 0.72;
        const p0 = { x: Cx + rr * Math.cos(TH_FIN), y: Cy + rr * Math.sin(TH_FIN) };
        const p1 = { x: p0.x - R * 0.55, y: p0.y - R * 0.95 };   // sube para no cruzar el titular
        const p2 = { x: -L * 2.5, y: Cy - H * 0.8 };
        const dd = fases[3].d;
        const k = clamp((f.id === 'salida' ? u : dd + u) / dd, 0, 1);
        return A.bez(p0, p1, p2, k * k * (1.6 - 0.6 * k));
      }
    }
  }

  /* ---------- Simulación ---------- */
  function actualizar(dt) {
    tiempo += dt;
    tc = (tc + dt) % total;
    const { i, f, u } = faseDe(tc);

    // embarcación
    const p = posBarco(tc);
    let dx = 0, dy = 0;
    if (tc + 0.1 < total) { const q = posBarco(tc + 0.1); dx = q.x - p.x; dy = q.y - p.y; }
    const vel = Math.hypot(dx, dy) / 0.1;
    if (vel > 20) barco.ang = A.lerpAng(barco.ang, Math.atan2(dy, dx), 1 - Math.exp(-dt * 4));
    barco.x = p.x; barco.y = p.y; barco.vel = vel;

    // red, panga y cardumen según la fase
    const sx = Cx + Math.sin(tiempo * 0.13) * R * 0.12;
    const sy = Cy + Math.cos(tiempo * 0.11) * R * 0.1;
    switch (f.id) {
      case 'entrada':
        red.alfa = 0; barco.red = 1; barco.panga = true; panga.visible = false;
        cardumen.alfa = Math.min(1, u / 3); cardumen.r = R * 0.48; cardumen.agit = 0;
        cardumen.x = sx; cardumen.y = sy;
        break;
      case 'cerco': {
        const k = u / f.d;
        red.desde = TH0; red.hasta = TH0 + V * u / R - (L * 0.5) / R; red.radio = R; red.alfa = 1;
        barco.red = 1 - k * 0.9; barco.panga = false;
        panga.visible = true; panga.x = Cx + Math.cos(TH0) * (R + L * 0.08); panga.y = Cy + Math.sin(TH0) * (R + L * 0.08);
        cardumen.alfa = 1; cardumen.r = R * (0.48 - 0.06 * k); cardumen.agit = 0.2 + 0.3 * k;
        cardumen.x = sx; cardumen.y = sy;
        break;
      }
      case 'cierre': {
        const k = u / f.d;
        const rr = R * (1 - 0.28 * A.suave(k));
        red.desde = TH0; red.hasta = TH0 + TAU; red.radio = rr; red.alfa = 1;
        barco.red = 0.1 + 0.1 * k; barco.panga = false;
        panga.visible = true; panga.x = Cx + Math.cos(TH0) * (rr + L * 0.08); panga.y = Cy + Math.sin(TH0) * (rr + L * 0.08);
        cardumen.alfa = 1; cardumen.r = rr * 0.58; cardumen.agit = 1;
        cardumen.x += (Cx - cardumen.x) * (1 - Math.exp(-dt)); cardumen.y += (Cy - cardumen.y) * (1 - Math.exp(-dt));
        salpicar(dt, 7);
        break;
      }
      case 'salida': {
        const k = clamp(u / 3.5, 0, 1);
        red.radio = R * 0.72 * (1 - 0.45 * A.suave(k)); red.alfa = 1 - k;
        barco.red = 0.2 + 0.8 * A.suave(k);
        cardumen.alfa = 1 - k; cardumen.r = red.radio * 0.58;
        if (u < 2.5) {
          const m = A.suave(u / 2.5);
          const ex = barco.x - Math.cos(barco.ang) * L * 0.38, ey = barco.y - Math.sin(barco.ang) * L * 0.38;
          const ox = Cx + Math.cos(TH0) * (red.radio + L * 0.08), oy = Cy + Math.sin(TH0) * (red.radio + L * 0.08);
          panga.x = ox + (ex - ox) * m; panga.y = oy + (ey - oy) * m;
          panga.ang = A.lerpAng(0.35, barco.ang, m);
          panga.visible = true; barco.panga = false;
        } else { panga.visible = false; barco.panga = true; panga.ang = 0.35; }
        if (k < 1) salpicar(dt, 4 * (1 - k));
        break;
      }
      default:
        red.alfa = 0; cardumen.alfa = 0; panga.visible = false; barco.panga = true;
    }

    // estela
    if (barco.x > -L * 2 && barco.x < W + L * 2 && barco.y > -L * 2 && barco.y < H + L * 2) {
      A.estelaBolichera(espuma, barco.x, barco.y, barco.ang, L, vel, dt);
    }
    espuma.actualizar(dt);
    ondas.actualizar(dt);

    // gaviotas: siguen a la embarcación y sobrevuelan el cerco al cerrarlo
    const obj = f.id === 'cierre' ? { x: Cx, y: Cy } : barco;
    for (const g of gaviotas) {
      g.a += g.w * dt;
      const tx = obj.x + Math.cos(g.a) * L * (0.6 + g.rad);
      const ty = obj.y + Math.sin(g.a) * L * (0.5 + g.rad * 0.8);
      const k = 1 - Math.exp(-dt * 0.9);
      const nx = g.x + (tx - g.x) * k, ny = g.y + (ty - g.y) * k;
      const vx = (nx - g.x) / dt, vy = (ny - g.y) / dt;
      if (Math.hypot(vx, vy) > 3) g.ang = A.lerpAng(g.ang, Math.atan2(vy, vx), 1 - Math.exp(-dt * 3));
      g.x = nx; g.y = ny;
      g.ph += dt * 7;
    }

  }

  function salpicar(dt, tasa) {
    let n = tasa * dt;
    while (n > 0) {
      if (Math.random() < n) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * cardumen.r * 0.85;
        const x = cardumen.x + Math.cos(a) * r, y = cardumen.y + Math.sin(a) * r;
        ondas.agregar(x, y, 8 + Math.random() * 12, 1 + Math.random() * 0.6);
        for (let j = 0; j < 3; j++) espuma.emitir(x, y, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.6, 2, 6, 0.6);
      }
      n -= 1;
    }
  }

  /* ---------- Dibujo ---------- */
  function dibujarCardumen() {
    const a = cardumen.alfa;
    if (a <= 0.01) return;
    // nube oscura e irregular: así se ve un cardumen de anchoveta desde el aire
    const t = tiempo, ag = cardumen.agit;
    const rot = t * 0.12;                                 // orientación del cardumen
    const elong = 1.45 - 0.4 * ag;                        // se compacta dentro de la red
    const cr = Math.cos(rot), sr = Math.sin(rot);
    for (let k = 0; k < 4; k++) {
      const ox = Math.cos(t * 0.21 + k * 1.9) * cardumen.r * 0.35 * elong;
      const oy = Math.sin(t * 0.17 + k * 2.3) * cardumen.r * 0.22;
      const x = cardumen.x + ox * cr - oy * sr, y = cardumen.y + ox * sr + oy * cr;
      const rg = cardumen.r * (0.85 + 0.15 * Math.sin(t * 0.3 + k));
      const g = ctx.createRadialGradient(x, y, 0, x, y, rg);
      g.addColorStop(0, 'rgba(1,8,18,' + 0.32 * a + ')');
      g.addColorStop(0.55, 'rgba(1,8,18,' + 0.16 * a + ')');
      g.addColorStop(1, 'rgba(1,10,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rg, y - rg, rg * 2, rg * 2);
    }

    // anchovetas: cuerpo fusiforme plateado con cola en horquilla
    const base = clamp(L * 0.075, 8, 13);
    const lomo = new Path2D(), brillo = new Path2D();
    for (const p of peces) {
      const ang = p.a + t * p.w * (0.3 + 0.9 * ag) * (1.15 - p.r * 0.5);
      const rad = cardumen.r * p.r * (1 + 0.1 * Math.sin(t * 1.3 + p.f));
      const lx = Math.cos(ang) * rad * elong + Math.sin(t * 0.9 + p.f * 3) * 4;
      const ly = Math.sin(ang) * rad * (0.8 - 0.1 * ag) + Math.cos(t * 0.7 + p.f * 5) * 4;
      const x = cardumen.x + lx * cr - ly * sr, y = cardumen.y + lx * sr + ly * cr;
      const h = (ag > 0.5 ? ang + Math.PI / 2 : rot + Math.PI) + 0.35 * Math.sin(t * 2 + p.f);
      const destella = Math.sin(t * (1.8 + ag * 2) + p.f * 7) > 0.94 - ag * 0.05;
      pez(destella ? brillo : lomo, x, y, h, base * p.s, Math.sin(t * 9 + p.f * 4) * 0.12);
    }
    ctx.fillStyle = 'rgba(120,150,168,' + 0.5 * a + ')';
    ctx.fill(lomo);
    ctx.fillStyle = 'rgba(235,245,252,' + 0.9 * a + ')';
    ctx.fill(brillo);
  }

  // Silueta de un pez (proa hacia h) añadida a un Path2D
  function pez(path, x, y, h, l, cola) {
    const c = Math.cos(h), s = Math.sin(h);
    const P = (px, py) => [x + px * l * c - py * l * s, y + px * l * s + py * l * c];
    const ta = cola;                                   // aleteo de la cola
    let q;
    q = P(0.5, 0); path.moveTo(q[0], q[1]);
    let c1 = P(0.2, -0.17), e1 = P(-0.22, -0.05);
    path.quadraticCurveTo(c1[0], c1[1], e1[0], e1[1]);
    q = P(-0.5, -0.17 + ta); path.lineTo(q[0], q[1]);
    q = P(-0.38, ta * 0.5); path.lineTo(q[0], q[1]);
    q = P(-0.5, 0.17 + ta); path.lineTo(q[0], q[1]);
    e1 = P(-0.22, 0.05); path.lineTo(e1[0], e1[1]);
    c1 = P(0.2, 0.17); q = P(0.5, 0);
    path.quadraticCurveTo(c1[0], c1[1], q[0], q[1]);
    path.closePath();
  }

  function dibujarRed() {
    if (red.alfa <= 0.01 || red.hasta <= red.desde) return;
    const r = red.radio;
    ctx.save();
    ctx.globalAlpha = red.alfa;
    ctx.beginPath(); ctx.arc(Cx, Cy, r - 5, red.desde, red.hasta);
    ctx.strokeStyle = 'rgba(2,12,26,.28)'; ctx.lineWidth = 9; ctx.stroke();
    ctx.beginPath(); ctx.arc(Cx, Cy, r, red.desde, red.hasta);
    ctx.strokeStyle = 'rgba(255,214,150,.45)'; ctx.lineWidth = 1; ctx.stroke();
    const n = Math.max(2, Math.floor((red.hasta - red.desde) * r / 9));
    const rc = Math.max(1.8, L * 0.014);
    ctx.fillStyle = A.colores.corcho;
    for (let k = 0; k <= n; k++) {
      const th = red.desde + (red.hasta - red.desde) * k / n;
      const j = Math.sin(tiempo * 2.2 + k * 0.9) * 0.9;
      ctx.beginPath();
      ctx.arc(Cx + Math.cos(th) * (r + j), Cy + Math.sin(th) * (r + j), rc, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function dibujar() {
    agua.pintar(tiempo);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    dibujarCardumen();
    ondas.dibujar(ctx);
    dibujarRed();
    espuma.dibujar(ctx);
    // primero todas las sombras (en una capa suave) y luego los cuerpos
    const angPanga = panga.ang + Math.sin(tiempo * 1.7) * 0.04, angBarco = barco.ang + Math.sin(tiempo * 1.3) * 0.012;
    const ob = { red: barco.red, panga: barco.panga, t: tiempo };
    A.iniciarCapa();
    for (const g of gaviotas) A.dibujarGaviota(ctx, g.x, g.y, g.ang, L * 0.11 * g.s, g.ph, aleteo(g), g.alt, 'sombra');
    if (panga.visible) A.dibujarPanga(ctx, panga.x, panga.y, angPanga, L * 0.2, { parte: 'sombra' });
    A.dibujarBolichera(ctx, barco.x, barco.y, angBarco, L, Object.assign({ parte: 'sombra' }, ob));
    A.volcarCapa(ctx);
    if (panga.visible) A.dibujarPanga(ctx, panga.x, panga.y, angPanga, L * 0.2, { parte: 'cuerpo' });
    A.dibujarBolichera(ctx, barco.x, barco.y, angBarco, L, Object.assign({ parte: 'cuerpo' }, ob));
    for (const g of gaviotas) A.dibujarGaviota(ctx, g.x, g.y, g.ang, L * 0.11 * g.s, g.ph, aleteo(g), g.alt, 'cuerpo');
  }

  const aleteo = (g) => clamp(Math.sin(tiempo * 0.5 + g.g) * 1.6, 0, 1);   // alterna aleteo y planeo

  /* ---------- Arranque ---------- */
  function preparar(tInicio, segundos) {
    espuma.vaciar();
    tc = Math.max(0, tInicio - segundos);
    const p = posBarco(tc);
    for (const g of gaviotas) { g.x = p.x + (Math.random() - 0.5) * L * 2; g.y = p.y + (Math.random() - 0.5) * L * 2; }
    barco.ang = Math.PI;
    for (let k = 0; k < segundos * 30; k++) actualizar(1 / 30);
  }

  function iniciar() {
    medir();
    if (A.reducirMovimiento) {
      preparar(fases[0].d + fases[1].d * 0.72, 6);
      dibujar();
      window.addEventListener('resize', () => { medir(); preparar(fases[0].d + fases[1].d * 0.72, 6); dibujar(); });
      return;
    }
    preparar(fases[0].d * 0.45, 4);
    let espera = 0;
    window.addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { const prop = tc / total; medir(); tc = prop * total; espuma.vaciar(); }, 120);
    });
    A.bucle((dt) => { actualizar(dt); dibujar(); });
  }

  // Para revisión: Austral.escena.avanzar(segundos) adelanta la animación
  A.escena = { barco, avanzar(seg) { for (let k = 0; k < seg * 30; k++) actualizar(1 / 30); dibujar(); } };

  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(iniciar);
})();
