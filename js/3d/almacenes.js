/* =========================================================
   Austral · Escena 3D "La planta" (Sistema de Almacenes)
   Vista aérea de la costa: planta con su logo en el techo,
   almacenes, muelle y chata; la bolichera llega a descargar,
   salen los camiones y los montacargas mueven los sacos.
   ========================================================= */
import { crearMundo, THREE, TAU, clamp, suave, Estela, texturaEspuma, texturaHumo, bandada, crearTerreno, fbm, mat, sombras, fusionar } from './base.js?v=3';
import { crearBolichera, crearPanga, COLOR } from './barco.js?v=3';

const mundo = crearMundo(document.getElementById('mundo'), {
  elevacion: 34, azimut: 146, exposicion: 0.52, luz: 3.4,
  turbidez: 3.5, rayleigh: 1.3,
  niebla: 0xb9c7cf, nieblaCerca: 1500, nieblaLejos: 14000,
  sombra: { x: 30, z: -60, r: 430 },
  mar: { color: 0x0b3d4a, claro: 0x23818a, viento: 2.6, rugo: 0.9 }
});
document.body.classList.add('modo-3d');
const { escena, camara } = mundo;
const SUELO = 2.6, Y0 = SUELO + 0.3;                       // nivel del terreno y de la losa de la planta
const AZUL = COLOR.austral;
const tmp = new THREE.Color();

const caja = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const cil = (r1, r2, h, m, x, y, z, seg = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(x, y, z); return o; };
const vidrio = mat(0x15222c, 0.15, 0.6), blanco = mat(0xdfe1dd, 0.8), azul = mat(AZUL, 0.55, 0.1);
const metal = mat(0x8e979b, 0.42, 0.6), acero = mat(0x5e676b, 0.6, 0.5), tanqueM = mat(0xe3e6e6, 0.35, 0.35);

/* ---------- Costa, playa, llanura y cerros ---------- */
const zOrilla = (x) => -14 - 10 * Math.sin(x / 120 + 0.5) - 18 * Math.sin(x / 310 + 1.2) + 30 * Math.sin(x / 900 - 0.3);
// distancia (aprox.) a la planta y su carretera, donde el suelo debe quedar llano
const fueraPlanta = (x, z) => Math.min(
  Math.max(-230 - x, x - 260, -320 - z, z + 40, 0),
  x > 200 ? Math.max(Math.abs(z + 102) - 12, 0) : 1e9
);
function altura(x, z) {
  const d = zOrilla(x) - z;
  if (d < 0) return Math.max(-14, d * 0.09);
  let h = d < 37 ? d * 0.07 : SUELO + (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 2.4 * suave(30, 220, fueraPlanta(x, z));
  const m = fbm(x * 0.0007 + 5, z * 0.0007, 5), cr = 1 - Math.abs(fbm(x * 0.0024 + 9, z * 0.0024, 4) * 2 - 1);
  h += suave(1100, 2600, d) * (70 + 300 * m * m + 90 * cr * cr * (0.3 + m));
  return h;
}
escena.add(crearTerreno({
  ancho: 1, fondo: 1, segX: 320, segZ: 200,
  mapa: (u, v) => { const a = 2 * u, w = 0.5 - v; return [2700 * (0.35 * a + 0.65 * a * a * a), 230 - 3600 * (0.22 * w + 0.78 * w ** 2.6)]; },
  altura,
  luz: { dir: mundo.solDir, sol: new THREE.Color(0xfff1dc).multiplyScalar(0.72), cielo: 0xa3b1c2, suelo: 0x7a7268 },
  color(x, z, h, c) {
    const d = zOrilla(x) - z, n = fbm(x * 0.01, z * 0.01, 3);
    if (d < 0) c.setHex(0x8f7d62);
    else if (d < 7) c.setHex(0xa08a69);                                       // arena mojada
    else if (d < 40) c.setHex(0xd6c8ad).lerp(tmp.setHex(0xc4b498), n);       // playa
    else if (h < 25) c.setHex(0xbdae95).lerp(tmp.setHex(0xa3927a), clamp(n * 1.3 - 0.25, 0, 1));
    else c.setHex(0xab9880).lerp(tmp.setHex(0x6c5e50), clamp(h / 520 + (n - 0.5) * 0.8, 0, 1));
  }
}));

// agua somera: más clara junto a la playa
function cinta(puntos, ancho, alfa, color, y) {
  const pos = [], col = [], idx = [];
  puntos.forEach(([x, z], i) => {
    pos.push(x, y, z, x, y, z + ancho);
    col.push(1, 1, 1, alfa, 1, 1, 1, 0);
    if (i) { const b = (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false }));
  m.renderOrder = 1;
  return m;
}
const orilla = [];
for (let x = -2700; x <= 2700; x += 10) orilla.push([x, zOrilla(x) - 2]);
escena.add(cinta(orilla, 90, 0.55, 0x4f9f9c, 0.03));

// rompiente: tres líneas de espuma que suben y bajan por la playa
const texOla = texturaEspuma((u) => Math.exp(-(((u - 0.35) / 0.3) ** 2)), 6000);
const olas = [0, 1, 2].map((k) => {
  const n = 300, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), col = new Float32Array(n * 8).fill(1), idx = [];
  for (let i = 0; i < n - 1; i++) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texOla, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9 }));
  m.renderOrder = 2; m.frustumCulled = false;
  escena.add(m);
  return { k, n, pos, uv, col, g };
});
function pasoOlas(t) {
  for (const o of olas) {
    const ph = (t / 9 + o.k / 3) % 1;
    const off = 3 + 26 * (1 - ph) ** 1.6, ancho = 3 + 7 * ph, a = Math.sin(Math.PI * ph) ** 1.3 * 0.85;
    for (let i = 0; i < o.n; i++) {
      const x = -1500 + (3000 * i) / (o.n - 1), z = zOrilla(x) + off;
      o.pos.set([x, 0.08, z, x, 0.08, z + ancho], i * 6);
      o.uv.set([0, x / 25 + o.k * 0.37, 1, x / 25 + o.k * 0.37], i * 4);
      const f = a * (0.6 + 0.4 * Math.sin(x / 37 + o.k * 2 + t * 0.2));
      o.col[i * 8 + 3] = f; o.col[i * 8 + 7] = f;
    }
    o.g.attributes.position.needsUpdate = o.g.attributes.uv.needsUpdate = o.g.attributes.color.needsUpdate = true;
  }
}

/* ---------- Texturas de techos (lienzo) ---------- */
function lienzo(w, h, fondo, nervio) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = fondo; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 10) { g.fillStyle = nervio; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x + 2, 0, 1, h); }
  for (let i = 0; i < 1400; i++) { g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (Math.random() * 0.05).toFixed(3) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 30, 2 + Math.random() * 20); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { c, g, t };
}

/* ---------- Planta ---------- */
const planta = new THREE.Group();
escena.add(planta);
const piso = lienzo(1024, 560, '#aaa79f', 'rgba(0,0,0,0)');
for (let i = 0; i < 60; i++) {                                                   // manchas y juntas del concreto
  piso.g.fillStyle = 'rgba(60,55,45,' + (Math.random() * 0.08).toFixed(3) + ')';
  piso.g.beginPath(); piso.g.ellipse(Math.random() * 1024, Math.random() * 560, 10 + Math.random() * 60, 6 + Math.random() * 30, Math.random() * 3, 0, TAU); piso.g.fill();
}
piso.g.strokeStyle = 'rgba(0,0,0,.07)';
for (let x = 0; x < 1024; x += 24) { piso.g.beginPath(); piso.g.moveTo(x, 0); piso.g.lineTo(x, 560); piso.g.stroke(); }
for (let y = 0; y < 560; y += 24) { piso.g.beginPath(); piso.g.moveTo(0, y); piso.g.lineTo(1024, y); piso.g.stroke(); }
piso.t.needsUpdate = true;
const losa = caja(430, 0.6, 230, [mat(0xaaa79f, 0.92), mat(0xaaa79f, 0.92), new THREE.MeshStandardMaterial({ map: piso.t, roughness: 0.92 }), mat(0xaaa79f, 0.92), mat(0xaaa79f, 0.92), mat(0xaaa79f, 0.92)], 15, Y0 - 0.3, -185);
planta.add(losa);
// muro perimétrico
const muro = mat(0xd2c9b6, 0.9);
planta.add(caja(430, 2.4, 0.5, muro, 15, Y0 + 1.2, -300), caja(0.5, 2.4, 230, muro, -200, Y0 + 1.2, -185), caja(0.5, 2.4, 190, muro, 230, Y0 + 1.2, -205));
planta.add(caja(190, 2.4, 0.5, muro, -105, Y0 + 1.2, -70), caja(170, 2.4, 0.5, muro, 115, Y0 + 1.2, -70));
// pistas internas y carretera
const asfalto = mat(0x4b4a47, 0.95);
planta.add(caja(420, 0.08, 18, asfalto, 15, Y0 + 0.04, -86));
escena.add(caja(2500, 0.08, 16, asfalto, 1480, SUELO + 0.1, -102));

// nave de proceso con el logo en el techo
const NP = { x: -80, z: -200, w: 92, d: 52, h: 15 };
planta.add(caja(NP.w, NP.h, NP.d, blanco, NP.x, Y0 + NP.h / 2, NP.z));
planta.add(caja(NP.w + 0.12, 1.7, NP.d + 0.12, azul, NP.x, Y0 + NP.h - 1.4, NP.z));
planta.add(caja(NP.w + 0.14, 1.3, NP.d + 0.14, vidrio, NP.x, Y0 + NP.h * 0.42, NP.z));
planta.add(caja(9, 7, 0.3, acero, NP.x + 20, Y0 + 3.5, NP.z + NP.d / 2 + 0.15), caja(9, 7, 0.3, acero, NP.x - 18, Y0 + 3.5, NP.z + NP.d / 2 + 0.15));
const techo = lienzo(1024, 580, '#1f4f8c', 'rgba(255,255,255,.07)');
const logo = new Image();
logo.onload = () => {
  const w = 1024 * 0.74, h = (w * logo.naturalHeight) / logo.naturalWidth;
  techo.g.globalAlpha = 0.95;
  techo.g.drawImage(logo, (1024 - w) / 2, (580 - h) / 2, w, h);
  techo.t.needsUpdate = true;
};
logo.src = 'assets/logo-austral-blanco.png';
const techoNP = new THREE.Mesh(new THREE.PlaneGeometry(NP.w, NP.d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: techo.t, roughness: 0.55, metalness: 0.25 }));
techoNP.position.set(NP.x, Y0 + NP.h + 0.03, NP.z);
planta.add(techoNP);
for (const [dx, dz] of [[-38, -18], [-30, -18], [36, 19], [28, 19]]) planta.add(caja(5, 2, 3.5, mat(0xb9bec0, 0.6, 0.3), NP.x + dx, Y0 + NP.h + 1, NP.z + dz));

// tanques de aceite de pescado con su dique
for (const [x, z] of [[-172, -264], [-148, -264], [-172, -240], [-148, -240]]) {
  planta.add(cil(9, 9, 14, tanqueM, x, Y0 + 7, z, 32));
  planta.add(cil(0.4, 9.1, 1.8, tanqueM, x, Y0 + 14.9, z, 32));
}
const dique = mat(0xbdb7aa, 0.9);
planta.add(caja(52, 1.4, 0.6, dique, -160, Y0 + 0.7, -228), caja(52, 1.4, 0.6, dique, -160, Y0 + 0.7, -277), caja(0.6, 1.4, 49, dique, -186, Y0 + 0.7, -252.5), caja(0.6, 1.4, 49, dique, -134, Y0 + 0.7, -252.5));

// secadores rotatorios
for (const z of [-160, -151, -142]) {
  const s = cil(2.6, 2.6, 32, metal, -80, Y0 + 4.4, z, 24);
  s.rotation.z = Math.PI / 2;
  planta.add(s);
  for (const dx of [-12, 0, 12]) planta.add(caja(1.6, 2.4, 5.4, acero, -80 + dx, Y0 + 1.2, z));
  for (const dx of [-15, 15]) { const a = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.25, 6, 24), acero); a.rotation.y = Math.PI / 2; a.position.set(-80 + dx, Y0 + 4.4, z); planta.add(a); }
}
// ciclones sobre su estructura
planta.add(caja(26, 9, 7, acero, -28, Y0 + 4.5, -152));
for (const x of [-37, -28, -19]) { planta.add(cil(2, 2, 6, metal, x, Y0 + 12, -152)); planta.add(cil(2, 0.5, 4.5, metal, x, Y0 + 6.8, -152)); }
// chimenea a franjas
const CH = { x: -2, z: -196, h: 44 };
for (let i = 0; i < 8; i++) {
  const r0 = 2.1 - (0.5 * i) / 8, r1 = 2.1 - (0.5 * (i + 1)) / 8;
  planta.add(cil(r1, r0, CH.h / 8, mat(i % 2 ? 0xeeeeea : 0xb3322a, 0.6), CH.x, Y0 + (CH.h / 8) * (i + 0.5), CH.z));
}
planta.add(caja(12, 6, 10, blanco, CH.x + 9, Y0 + 3, CH.z + 4));

// almacenes de producto terminado (techo a dos aguas con su nombre)
function almacen(x, z, nombre) {
  const w = 66, d = 72, h = 11, r = 7;
  const forma = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(d / 2, h), new THREE.Vector2(0, h + r), new THREE.Vector2(-d / 2, h)]);
  const geo = new THREE.ExtrudeGeometry(forma, { depth: w, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-w / 2, 0, 0);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat(0xd8d3c6, 0.85)));
  const sl = Math.hypot(d / 2, r), al = Math.atan2(r, d / 2);
  const rot = lienzo(1024, 560, '#c3c9cc', 'rgba(255,255,255,.25)');
  rot.g.fillStyle = '#1b3d73';
  rot.g.font = '800 230px Figtree, DM Sans, Arial, sans-serif';
  rot.g.textAlign = 'center'; rot.g.textBaseline = 'middle';
  rot.g.fillText(nombre, 512, 290);
  rot.t.needsUpdate = true;
  const lisa = lienzo(1024, 560, '#c3c9cc', 'rgba(255,255,255,.25)');
  for (const [lado, tex] of [[1, rot.t], [-1, lisa.t]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.6, sl + 1.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.35 }));
    p.rotation.x = -Math.PI / 2 + lado * al;
    p.position.set(0, h + r / 2 + 0.08, (lado * d) / 4);
    g.add(p);
  }
  for (const dx of [-16, 16]) g.add(caja(11, 8, 0.3, acero, dx, 4, d / 2 + 0.15));
  g.position.set(x, Y0, z);
  planta.add(g);
}
almacen(52, -218, 'ALM. 1');
almacen(128, -218, 'ALM. 2');

// patio de sacos paletizados
const sacos = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 1.5, 1.3), mat(0xece5d3, 0.9), 420);
{
  let n = 0;
  const m4 = new THREE.Matrix4();
  for (let bx = 0; bx < 6; bx++) for (let bz = 0; bz < 2; bz++) {
    const x0 = 25 + bx * 24, z0 = -170 + bz * 30;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
      if (n >= 420 || (bx + bz + i * j) % 11 === 0) continue;
      const alto = 1 + ((bx * 7 + i * 3 + j) % 3 === 0 ? 0.5 : 0);
      m4.makeScale(1, alto, 1).setPosition(x0 + i * 1.75, Y0 + 0.75 * alto, z0 + j * 1.75);
      sacos.setMatrixAt(n++, m4);
    }
  }
  sacos.count = n;
}
planta.add(sacos);
// pozas de recepción de pesca (agua oscura) y cocinas/prensas
const borde = mat(0x9c988e, 0.9), agua = mat(0x1d3a3c, 0.2, 0.1);
for (let i = 0; i < 4; i++) {
  const x = -150 + i * 24;
  planta.add(caja(20, 1.6, 16, borde, x, Y0 + 0.8, -102));
  planta.add(caja(18, 0.2, 14, agua, x, Y0 + 1.5, -102));
}
planta.add(caja(46, 12, 26, mat(0xcfd2cf, 0.8), -168, Y0 + 6, -150));
planta.add(caja(46.1, 1.4, 26.1, azul, -168, Y0 + 11, -150));
planta.add(caja(47, 0.4, 27, mat(0x8f9aa0, 0.5, 0.4), -168, Y0 + 12.2, -150));
for (const z of [-158, -142]) { const k = cil(1.4, 1.4, 22, metal, -168, Y0 + 14.5, z, 14); k.rotation.z = Math.PI / 2; planta.add(k); }
// faja transportadora de los secadores a los almacenes
{
  const a = new THREE.Vector3(-62, Y0 + 7, -146), b = new THREE.Vector3(18, Y0 + 13, -196);
  const d = new THREE.Vector3().subVectors(b, a);
  const f = caja(d.length(), 1.4, 2, mat(0xb9bcbc, 0.6, 0.3), 0, 0, 0);
  f.position.copy(a).addScaledVector(d, 0.5);
  f.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize());
  planta.add(f);
}
// taller, laboratorio y planta de tratamiento de agua
planta.add(caja(30, 7, 16, mat(0xd9d3c4, 0.85), 175, Y0 + 3.5, -270), caja(30.5, 0.4, 16.5, mat(0x7d8b93, 0.5, 0.4), 175, Y0 + 7.2, -270));
planta.add(caja(22, 6, 12, blanco, 200, Y0 + 3, -165));
for (const [x, z] of [[-60, -270], [-36, -270]]) { planta.add(cil(9, 9, 4, mat(0xc9ccc8, 0.7), x, Y0 + 2, z, 32)); planta.add(cil(8.3, 8.3, 0.2, mat(0x3f6b63, 0.25, 0.1), x, Y0 + 4.05, z, 32)); }
// camiones estacionados
for (let i = 0; i < 5; i++) { const c = caja(13, 3.4, 2.6, mat([0x2f5d9a, 0xe9e9e5, 0xb8452b][i % 3], 0.6), 150 + i * 4.5, Y0 + 1.9, -255); c.rotation.y = Math.PI / 2; planta.add(c); }
// oficinas junto a la entrada
planta.add(caja(28, 8, 14, blanco, 188, Y0 + 4, -118), caja(28.1, 1, 14.1, azul, 188, Y0 + 7.2, -118), caja(28.12, 1.2, 14.12, vidrio, 188, Y0 + 4, -118));

/* ---------- Pueblo vecino (casas de un piso, techos planos) ---------- */
{
  const n = 900, casas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  const paleta = [0xc9bfae, 0xd8d3c9, 0xbab0a0, 0xb3a491, 0xc6bfb9, 0xa7adb0, 0xbfa48f, 0xcdc4a8, 0xa3aba2];
  let k = 0;
  for (let i = 0; i < n * 3 && k < n; i++) {
    const x = 290 + Math.random() * 520, z = -430 + Math.random() * 320;
    if (Math.abs(z + 102) < 14 || fbm(x * 0.008, z * 0.008, 2) < 0.36 || (x - 290) / 520 > Math.random() * 1.3) continue;   // calles, manzanas y borde del pueblo
    const w = 6 + Math.random() * 7, d = 6 + Math.random() * 8, h = 3 + Math.random() * (Math.random() < 0.15 ? 6 : 2.5);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.round(Math.random()) * 0.05);
    m4.compose(new THREE.Vector3(Math.round(x / 9) * 9, altura(x, z) + h / 2, Math.round(z / 11) * 11), q, new THREE.Vector3(w, h, d));
    casas.setMatrixAt(k, m4);
    casas.setColorAt(k++, col.setHex(paleta[(Math.random() * paleta.length) | 0]));
  }
  casas.count = k;
  casas.castShadow = casas.receiveShadow = true;
  escena.add(casas);
}

/* ---------- Muelle, tubería y chata ---------- */
const MX = -30;
const muelle = new THREE.Group();
escena.add(muelle);
muelle.add(caja(8, 0.7, 228, mat(0xa3a098, 0.9), MX, 5.0, 38));
{
  const pil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 9, 8), mat(0x7b7a74, 0.8), 60);
  const m4 = new THREE.Matrix4();
  let n = 0;
  for (let z = -20; z <= 150; z += 10) for (const dx of [-3.2, 3.2]) { if (n < 60) { m4.makeTranslation(MX + dx, 0.2, z); pil.setMatrixAt(n++, m4); } }
  pil.count = n;
  escena.add(pil);
  const tubo = cil(0.55, 0.55, 228, mat(0x6d7f8c, 0.5, 0.5), MX + 3, 6.0, 38, 10);
  tubo.rotation.x = Math.PI / 2;
  muelle.add(tubo);
  for (let z = -70; z <= 150; z += 30) muelle.add(caja(7.4, 0.12, 0.12, acero, MX, 5.9, z));
}
const CHATA = { x: MX, z: 177 };
const chata = new THREE.Group();
chata.add(caja(30, 3.2, 14, mat(0x34475b, 0.6, 0.3), 0, 0.4, 0));
chata.add(caja(30.1, 0.4, 14.1, mat(0xd8dcdc, 0.7), 0, 1.9, 0));
chata.add(caja(9, 4, 7, blanco, -6, 4, -1));
chata.add(caja(9.06, 0.8, 7.06, azul, -6, 5.5, -1));
chata.add(cil(0.25, 0.25, 7, acero, 6, 5.5, 2, 8));
for (let x = -12; x <= 12; x += 6) { const f = cil(0.5, 0.5, 1.2, mat(0x1c1f22, 0.9), x, 0.8, 7.2, 10); f.rotation.x = Math.PI / 2; chata.add(f); }
chata.position.set(CHATA.x, 0, CHATA.z);
escena.add(chata);
muelle.add(caja(2, 0.5, 18, mat(0xa3a098, 0.9), MX, 4.0, 161));

/* ---------- Embarcaciones ---------- */
const fondeadas = [[-250, 110, 2.95, 0x14264d], [-175, 215, 2.75, 0x1d2b33], [150, 95, 3.25, 0x0f1e3a], [275, 215, 2.9, 0x1a3350]].map(([x, z, a, c], i) => {
  const b = crearBolichera({ casco: c });
  b.grupo.position.set(x, 0, z);
  b.grupo.rotation.y = a;
  b.espuma.material.opacity = 0.25;
  escena.add(b.grupo);
  return { b, x, z, a, ph: i * 1.7 };
});
const pangas = [[-78, 55, 0.4], [-64, 80, 2.2]].map(([x, z, a]) => { const p = crearPanga(8); p.position.set(x, 0, z); p.rotation.order = 'YXZ'; p.rotation.y = a; escena.add(p); return { p, a, ph: x }; });

const B = crearBolichera();
escena.add(B.grupo);
const estela = new Estela({ textura: texturaEspuma((u) => Math.exp(-(((u - 0.5) / 0.26) ** 2))), ancho: 7, abre: 0.8, vida: 26, alfa: 0.9, largoTex: 26 });
const brazos = new Estela({ textura: texturaEspuma((u) => Math.max(Math.exp(-((u / 0.07) ** 2)), Math.exp(-(((1 - u) / 0.07) ** 2)))), ancho: 6, abre: 3, vida: 13, alfa: 0.5, largoTex: 18 });
escena.add(estela.malla, brazos.malla);

// manguera de descarga entre la chata y la bodega del barco
const ZAMARRE = CHATA.z + 7 + 4.8 + 0.8;
const manguera = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
  new THREE.Vector3(MX - 6, 6.2, CHATA.z + 2.5), new THREE.Vector3(MX - 4, 3.2, CHATA.z + 7.3), new THREE.Vector3(MX - 2, 3.6, ZAMARRE - 2), new THREE.Vector3(MX - 1.8, 3.4, ZAMARRE)
]), 24, 0.35, 8), mat(0x1e2427, 0.7));
manguera.castShadow = true;
escena.add(manguera);

const s = { fase: 'llegada', u: 0, x: 0, z: ZAMARRE, ang: Math.PI, v: 11 };
function reiniciar() { Object.assign(s, { fase: 'llegada', u: 0, x: 330, z: ZAMARRE, ang: Math.PI, v: 11 }); estela.vaciar(); brazos.vaciar(); }
reiniciar();

/* ---------- Camiones y montacargas ---------- */
function crearCamion(color) {
  const g = new THREE.Group();
  g.add(caja(2.6, 3, 2.5, mat(0xeeeeea, 0.5, 0.2), 5.4, 1.9, 0));
  g.add(caja(0.15, 1.1, 2.2, vidrio, 6.73, 2.5, 0));
  g.add(caja(13, 0.5, 2.4, mat(0x2a2d30, 0.8), 0, 0.65, 0));
  g.add(caja(10.4, 3.2, 2.55, mat(color, 0.6, 0.1), -1.6, 2.5, 0));
  g.rotation.order = 'YXZ';
  return sombras(g);
}
function recorrido(pts) {
  const seg = [];
  let L = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az);
    seg.push({ ax, az, bx, bz, l, L0: L }); L += l;
  }
  return {
    L,
    en(d) {
      d = clamp(d, 0, L);
      const sg = seg.find((q) => d <= q.L0 + q.l) || seg[seg.length - 1];
      const f = (d - sg.L0) / sg.l;
      return { x: sg.ax + (sg.bx - sg.ax) * f, z: sg.az + (sg.bz - sg.az) * f, ang: Math.atan2(-(sg.bz - sg.az), sg.bx - sg.ax) };
    }
  };
}
const RUTA = recorrido([[1400, -106], [236, -106], [214, -91], [40, -91], [4, -91], [-6, -85], [4, -80], [214, -80], [238, -98], [1400, -98]]);
const PARADA = (1400 - 236) + Math.hypot(22, 15) + 174;          // distancia hasta el punto de carga (x = 40)
const camiones = [0x2f5d9a, 0xb8452b].map((c, i) => { const g = crearCamion(c); escena.add(g); return { g, d: i ? RUTA.L * 0.55 : PARADA - 60, pausa: 0 }; });
function pasoCamiones(dt) {
  for (const c of camiones) {
    const p0 = RUTA.en(c.d);
    if (c.pausa > 0) c.pausa -= dt;
    else {
      const v = Math.abs(p0.x) > 300 ? 17 : 7;
      const antes = c.d;
      c.d += v * dt;
      if (antes < PARADA && c.d >= PARADA) { c.d = PARADA; c.pausa = 8; }
      if (c.d >= RUTA.L) c.d = 0;
    }
    const p = RUTA.en(c.d);
    c.g.position.set(p.x, Y0, p.z);
    const dA = Math.atan2(Math.sin(p.ang - c.g.rotation.y), Math.cos(p.ang - c.g.rotation.y));
    c.g.rotation.y += clamp(dA, -dt * 2, dt * 2);
  }
}
function crearMontacargas() {
  const g = new THREE.Group();
  g.add(caja(2.3, 1.3, 1.25, mat(0xe8b417, 0.55, 0.1), 0, 0.9, 0));
  g.add(caja(0.9, 0.9, 1.05, mat(0x22272a, 0.7), -0.4, 1.95, 0));
  g.add(caja(0.15, 2.4, 1, acero, 1.25, 1.3, 0));
  const carga = caja(1.3, 1.4, 1.3, mat(0xece5d3, 0.9), 2.05, 0.85, 0);
  g.add(carga);
  g.rotation.order = 'YXZ';
  sombras(g);
  return { g, carga };
}
const montacargas = [[40, -122, 40, -176], [118, -132, 116, -176], [80, -112, 96, -150]].map(([ax, az, bx, bz], i) => {
  const m = crearMontacargas();
  escena.add(m.g);
  return Object.assign(m, { ax, az, bx, bz, f: i * 0.33 });
});
function pasoMontacargas(t) {
  for (const m of montacargas) {
    const l = Math.hypot(m.bx - m.ax, m.bz - m.az), dur = l / 3 + 2.5;
    const q = ((t / (2 * dur) + m.f) % 1) * 2;                       // 0..1 ida (con carga), 1..2 vuelta
    const ida = q < 1, k = suave(0.1, 0.9, ida ? q : q - 1), f = ida ? k : 1 - k;
    m.g.position.set(m.ax + (m.bx - m.ax) * f, Y0, m.az + (m.bz - m.az) * f);
    m.g.rotation.y = Math.atan2(-(m.bz - m.az), m.bx - m.ax);       // de frente a la ida y en reversa a la vuelta
    m.carga.visible = ida;
  }
}

/* ---------- Vapor de la chimenea ---------- */
const humo = texturaHumo();
const vapor = Array.from({ length: 26 }, (_, i) => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: humo, color: 0xf4f4f2, transparent: true, depthWrite: false, opacity: 0 }));
  escena.add(sp);
  return { sp, edad: (i / 26) * 11, rot: Math.random() * TAU };
});
function pasoVapor(dt) {
  for (const v of vapor) {
    v.edad += dt;
    if (v.edad > 11) v.edad -= 11;
    const q = v.edad / 11;
    v.sp.position.set(CH.x - q * 70 - q * q * 40, Y0 + CH.h + 2 + q * 34, CH.z + q * 18);
    v.sp.scale.setScalar(5 + q * 34);
    v.sp.material.opacity = Math.min(1, q * 8) * (1 - q) ** 1.5 * 0.75;
    v.sp.material.rotation = v.rot + q * 0.8;
  }
}

const gaviotas = bandada(mundo, 6, new THREE.Vector3(MX, 0, 120), 70, 30);

// todo lo sólido proyecta y recibe sombra (el terreno y el mar solo la reciben)
escena.traverse((o) => {
  if (o.isMesh && !o.isSprite && o !== mundo.mar && !o.userData.terreno && !(o.material && o.material.transparent)) o.castShadow = o.receiveShadow = true;
});
fusionar(planta); fusionar(muelle); fusionar(chata);

/* ---------- Animación ---------- */
function paso(t, dt) {
  s.u += dt;
  if (s.fase === 'llegada') {
    const d = s.x - MX;
    s.v = clamp(Math.sqrt(2 * 0.5 * Math.max(0, d)), 0.4, 11);
    s.x -= s.v * dt;
    if (s.x <= MX + 0.05) { s.x = MX; s.v = 0; s.fase = 'amarrado'; s.u = 0; }
  } else if (s.fase === 'amarrado') {
    if (s.u > 24) { s.fase = 'salida'; s.u = 0; }
  } else if (s.fase === 'salida') {
    s.v = Math.min(11, s.v + 0.8 * dt);
    const obj = Math.PI + 0.5;
    if (s.u > 5) s.ang += clamp(obj - s.ang, -0.09 * dt, 0.09 * dt);
    s.x += Math.cos(s.ang) * s.v * dt;
    s.z -= Math.sin(s.ang) * s.v * dt;
    if (s.u > 40) reiniciar();
  }
  const g = B.grupo;
  g.position.set(s.x, Math.sin(t * 1.1) * 0.12, s.z);
  g.rotation.y = s.ang;
  g.rotation.x = Math.sin(t * 0.9) * 0.02;
  g.rotation.z = Math.sin(t * 0.7 + 1) * 0.01;
  B.radar.rotation.y = t * 2.4;
  B.espuma.material.opacity = 0.25 + 0.75 * clamp(s.v / 10, 0, 1);
  manguera.visible = s.fase === 'amarrado' && s.u > 2 && s.u < 22;
  const fx = Math.cos(s.ang), fz = -Math.sin(s.ang), k = clamp(s.v / 10, 0, 1);
  estela.seguir(t, s.x - fx * 20, s.z - fz * 20, s.ang, k);
  brazos.seguir(t, s.x + fx * 15, s.z + fz * 15, s.ang, k);
  estela.actualizar(t); brazos.actualizar(t);

  for (const f of fondeadas) {
    f.b.grupo.position.y = Math.sin(t * 0.9 + f.ph) * 0.12;
    f.b.grupo.rotation.y = f.a + Math.sin(t * 0.1 + f.ph) * 0.05;
    f.b.grupo.rotation.x = Math.sin(t * 0.8 + f.ph) * 0.02;
    f.b.radar.rotation.y = t * 1.5 + f.ph;
  }
  for (const p of pangas) { p.p.rotation.y = p.a + Math.sin(t * 0.2 + p.ph) * 0.1; p.p.rotation.x = Math.sin(t * 1.3 + p.ph) * 0.05; }
  pasoOlas(t);
  pasoCamiones(dt);
  pasoMontacargas(t);
  pasoVapor(dt);
  gaviotas.paso(t, dt);
}

/* ---------- Encuadre ---------- */
mundo.alMedir = (W, H) => {
  let fx = 0.5, fy = 0.5;
  if (W < 960) { fy = 0.3; } else {
    const rh = document.querySelector('.hero').getBoundingClientRect();
    const rt = document.querySelector('.tarjeta').getBoundingClientRect();
    fx = ((rh.left + Math.min(rh.width, 540) * 0.3 + rt.left) / 2) / W;
    fy = 0.46;
  }
  const asp = W / H, lejos = (asp < 1.2 ? 1 + (1.2 - asp) * 1.2 : 1) * 1.1;
  camara.fov = 38;
  mundo.colocarCamara(new THREE.Vector3(20 * lejos, 150 * lejos, -110 + 530 * lejos), new THREE.Vector3(0, 0, -120));
  mundo.encuadrar(fx, fy);
};
mundo.medir();

const T0 = 12;
for (let t = 0; t < T0; t += 1 / 30) paso(t, 1 / 30);
window.Austral = Object.assign(window.Austral || {}, { mundo3d: mundo, escena3d: { s, paso } });
mundo.iniciar(paso, T0);
