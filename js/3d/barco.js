/* =========================================================
   Austral · Embarcaciones en 3D: bolichera (cerquera) y panga
   Ejes locales: +X proa, +Y arriba, +Z estribor. Metros.
   ========================================================= */
import { THREE, mat, sombras, ruido, texturaEspuma, fusionar } from './base.js?v=3';

export const COLOR = {
  casco: 0x14264d,      // azul marino
  fondo: 0x8a2a22,      // franja roja de flotación
  regala: 0xe8ebec,
  blanco: 0xeef0f0,
  austral: 0x1d4f9a,
  cubierta: 0x5b6a6c,
  vidrio: 0x0b1620,
  red: 0x1e2a2b,
  corcho: 0xf2b21b,
  panga: 0xe0661f
};

/* ---------- Casco por secciones (planta afinada a proa, popa de espejo, arrufo) ---------- */
export function casco({ L, B, D, arrufo = 1, borda = 1, colores, n = 36 }) {
  const ancho = (s) => s < 0.2 ? (B / 2) * (1 - 0.16 * ((0.2 - s) / 1.2) ** 2) : (B / 2) * (1 - ((s - 0.2) / 0.8) ** 2);
  const flot = (s) => ancho(s) * (0.86 - 0.12 * Math.max(0, s));
  const yCub = (s) => D + arrufo * Math.max(0, (s + 0.2) / 1.2) ** 2;
  const filas = (s) => {
    const yc = yCub(s), w = ancho(s), wl = flot(s);
    const b = (y) => (y <= yc ? wl + (w - wl) * Math.max(0, y) / yc : w);
    const yb = yc + borda;
    return [[-0.7, wl * 0.97, 0], [0.35, b(0.35), 0], [0.35, b(0.35), 1], [yb - 0.28, b(yb - 0.28), 1], [yb - 0.28, b(yb - 0.28), 2], [yb, b(yb), 2]];
  };
  const cols = [colores[0], colores[1], colores[2]].map((h) => new THREE.Color(h));
  const pos = [], col = [], idx = [];
  const R = 6;
  for (const lado of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = -1 + (2 * i) / n;
      for (const [y, w, c] of filas(s)) {
        pos.push((s * L) / 2, y, lado * w);
        col.push(cols[c].r, cols[c].g, cols[c].b);
      }
    }
    for (let i = 0; i < n; i++) {
      for (const r of [0, 2, 4]) {
        const a = base + i * R + r, b = a + R, c = a + 1, d = b + 1;
        if (lado > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
    }
  }
  // espejo de popa (une ambos costados en i = 0)
  const sb = 0, pb = (n + 1) * R;
  for (const r of [0, 2, 4]) idx.push(sb + r, pb + r, sb + r + 1, pb + r, pb + r + 1, sb + r + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const costados = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }));

  // cubierta
  const pc = [], ic = [];
  for (let i = 0; i <= n; i++) {
    const s = -1 + (2 * i) / n, w = ancho(s) - 0.05, y = yCub(s);
    pc.push((s * L) / 2, y, w, (s * L) / 2, y, -w);
    if (i < n) { const a = i * 2; ic.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const gc = new THREE.BufferGeometry();
  gc.setAttribute('position', new THREE.Float32BufferAttribute(pc, 3));
  gc.setIndex(ic);
  gc.computeVertexNormals();
  const cubierta = new THREE.Mesh(gc, colores[3] != null ? mat(colores[3], 0.85, 0.1) : mat(COLOR.cubierta, 0.85, 0.1));

  const grupo = new THREE.Group();
  grupo.add(costados, cubierta);
  return { grupo, yCub: (x) => yCub((2 * x) / L), ancho: (x) => ancho((2 * x) / L), flot: (x) => flot((2 * x) / L) };
}

/* Espuma pegada al casco en la flotación (bigote de proa), más ancha a proa */
let texEspCasco = null;
export function espumaCasco(c, L, n = 30) {
  texEspCasco = texEspCasco || texturaEspuma((u) => Math.exp(-u * 2.6), 5000);
  const pos = [], uv = [], col = [], idx = [];
  const anillo = [];
  for (let i = 0; i <= n; i++) anillo.push(-L / 2 + (L * i) / n);
  const pts = [...anillo.map((x) => [x, 1]), ...anillo.slice().reverse().map((x) => [x, -1])];
  let v = 0, prev = null;
  pts.forEach(([x, lado], j) => {
    const w = c.flot(x), s = (2 * x) / L;
    const dw = (c.flot(x + 0.5) - c.flot(x - 0.5));                    // pendiente para la normal hacia fuera
    let nx = -dw * lado, nz = lado;
    const m = Math.hypot(nx, nz); nx /= m; nz /= m;
    if (s > 0.97) { nx = 1; nz = 0; }
    const z = lado * w * 0.98, ancho = 0.5 + 2.6 * Math.max(0, s) ** 2 + (s < -0.9 ? 1.2 : 0);
    if (prev) v += Math.hypot(x - prev[0], z - prev[1]) / 12;
    prev = [x, z];
    pos.push(x, 0.12, z, x + nx * ancho, 0.12, z + nz * ancho);
    uv.push(0, v, 1, v);
    const a = 0.35 + 0.65 * Math.max(0, s) ** 1.5;
    col.push(1, 1, 1, a, 1, 1, 1, a);
    if (j < pts.length - 1) { const b = j * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texEspCasco, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, side: THREE.DoubleSide, opacity: 0 }));
  m.receiveShadow = true;
  m.renderOrder = 2;
  return m;
}

const caja = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const cilindro = (r, h, m, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
// cilindro entre dos puntos
function barra(a, b, r, m) {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = cilindro(r, d.length(), m, 8);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
}

/* ---------- Panga ---------- */
export function crearPanga(L = 9) {
  const k = L / 9;
  const c = casco({ L, B: 3.3 * k, D: 0.95 * k, arrufo: 0.3 * k, borda: 0.12, colores: [COLOR.panga, COLOR.panga, 0xf4efe6, 0xf0ebe2], n: 20 });
  const g = c.grupo;
  g.add(caja(1.2 * k, 0.7 * k, 1.4 * k, mat(0x2b3640, 0.6), -2.6 * k, c.yCub(-2.6 * k) + 0.35 * k, 0));
  g.add(caja(0.35 * k, 0.12, 3 * k, mat(COLOR.panga, 0.7), 0.6 * k, c.yCub(0.6 * k) + 0.4 * k, 0));
  return fusionar(sombras(g));
}

/* ---------- Bolichera ---------- */
export function crearBolichera(op = {}) {
  const L = 44, B = 9.6;
  const c = casco({ L, B, D: 2.0, arrufo: 1.3, borda: 1.0, colores: [COLOR.fondo, op.casco ?? COLOR.casco, COLOR.regala] });
  const g = c.grupo;
  const yc = c.yCub;
  const blanco = mat(COLOR.blanco, 0.6, 0.05), azul = mat(COLOR.austral, 0.5, 0.1), vidrio = mat(COLOR.vidrio, 0.12, 0.6);
  const gris = mat(0x9aa3a6, 0.6, 0.4), negro = mat(0x1d2124, 0.7, 0.2);

  // caseta y puente
  const x0 = 9, y0 = yc(x0);
  g.add(caja(11, 2.6, 7.2, blanco, x0, y0 + 1.3, 0));
  g.add(caja(11.06, 0.45, 7.26, azul, x0, y0 + 2.25, 0));
  g.add(caja(1.2, 0.9, 7.26, vidrio, x0 + 4.9, y0 + 1.5, 0));      // ventanas de la caseta (al frente)
  const y1 = y0 + 2.6;
  g.add(caja(7, 2.3, 8.2, blanco, x0 + 1, y1 + 1.15, 0));
  g.add(caja(7.06, 0.7, 8.26, vidrio, x0 + 1, y1 + 1.45, 0));
  g.add(caja(7.5, 0.16, 8.7, blanco, x0 + 1, y1 + 2.38, 0));
  const y2 = y1 + 2.46;
  // mástil del radar
  g.add(caja(0.25, 2.4, 0.25, gris, x0 + 0.5, y2 + 1.2, 0));
  const radar = caja(0.35, 0.14, 2.8, mat(0xf2f2f2, 0.5), x0 + 0.5, y2 + 2.5, 0);
  g.add(radar);
  g.add(barra(new THREE.Vector3(x0 + 2.2, y2, 2.5), new THREE.Vector3(x0 + 2.2, y2 + 3.2, 2.5), 0.05, gris));
  g.add(barra(new THREE.Vector3(x0 + 2.2, y2, -2.5), new THREE.Vector3(x0 + 2.2, y2 + 2.6, -2.5), 0.05, gris));
  // balsas salvavidas
  for (const z of [3, -3]) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.1, 4, 8), blanco); b.rotation.z = Math.PI / 2; b.position.set(x0 - 3.6, y1 + 0.42, z); g.add(b); }
  // chimeneas de escape
  for (const z of [2.7, -2.7]) { g.add(caja(1.1, 2.6, 0.9, blanco, x0 - 4.8, y1 + 1.3, z)); g.add(caja(1.12, 0.4, 0.92, negro, x0 - 4.8, y1 + 2.6, z)); }
  // escotillas de bodega
  for (const x of [-1.5, 1.8]) g.add(caja(2.2, 0.35, 2.6, azul, x, yc(x) + 0.18, 0));
  // molinete a proa
  g.add(caja(1.2, 0.7, 2.2, negro, 17.5, yc(17.5) + 0.35, 0));

  // mástil y pluma con la pasteca hidráulica (power block) sobre la red
  const xm = 2.6, ym = yc(xm);
  g.add(barra(new THREE.Vector3(xm, ym, 0), new THREE.Vector3(xm, ym + 13, 0), 0.28, gris));
  g.add(barra(new THREE.Vector3(xm, ym + 10, -2.2), new THREE.Vector3(xm, ym + 10, 2.2), 0.12, gris));
  const punta = new THREE.Vector3(-12, ym + 10.5, 0.6);
  g.add(barra(new THREE.Vector3(xm - 0.3, ym + 2.5, 0), punta, 0.24, mat(0xd9dcdc, 0.55, 0.3)));
  g.add(barra(new THREE.Vector3(xm, ym + 12.6, 0), punta, 0.04, negro));
  const bloque = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.32, 8, 16), negro);
  bloque.position.copy(punta).add(new THREE.Vector3(0, -0.9, 0));
  bloque.rotation.y = Math.PI / 2;
  g.add(bloque);

  // red apilada a popa (relieve irregular) con la línea de corchos
  const red = new THREE.Group();
  const geoRed = new THREE.BoxGeometry(15, 1.8, 7.4, 26, 3, 12);
  const p = geoRed.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const borde = Math.max(Math.abs(x) / 7.5, Math.abs(z) / 3.7);
    let ny = y + 0.9;
    if (y > 0) ny = 1.8 * (1 - 0.55 * borde ** 6) + (ruido(x * 0.7, z * 0.7) - 0.5) * 0.7;
    p.setXYZ(i, x * (1 - 0.06 * (ny / 1.8)), ny, z * (1 - 0.08 * (ny / 1.8)));
  }
  geoRed.computeVertexNormals();
  red.add(new THREE.Mesh(geoRed, mat(COLOR.red, 1, 0)));
  const corchos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 6, 4), mat(COLOR.corcho, 0.7), 46);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 46; i++) {
    const x = -7 + (14 * i) / 45;
    m4.makeTranslation(x, 1.55 + (ruido(x, 3) - 0.5) * 0.5, 3.1 + (ruido(x * 2, 1) - 0.5) * 0.5);
    corchos.setMatrixAt(i, m4);
  }
  red.add(corchos);
  red.position.set(-12.5, yc(-12.5), 0);
  g.add(red);

  // panga sobre la red
  const panga = crearPanga(8.5);
  panga.position.set(-16.5, yc(-16.5) + 1.6, -0.3);
  panga.rotation.z = 0.06;
  g.add(panga);

  sombras(g);
  fusionar(g, [radar, red, panga]);
  fusionar(red);
  const espuma = espumaCasco(c, L);
  g.add(espuma);
  g.rotation.order = 'YXZ';
  return { grupo: g, red, panga, radar, espuma, L, B };
}
