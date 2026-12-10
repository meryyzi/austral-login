/* =========================================================
   Austral · Escena 3D "El mar" (Portal de Proveedores)
   La bolichera llega al cardumen, cala la red de cerco con
   la panga, cierra el cerco y pone rumbo a planta.
   ========================================================= */
import { crearMundo, THREE, TAU, clamp, suave, Estela, texturaEspuma, texturaHumo, bandada, crearTerreno, fbm } from './base.js?v=3';
import { crearBolichera, crearPanga, COLOR } from './barco.js?v=3';

const mundo = crearMundo(document.getElementById('mundo'), {
  elevacion: 27, azimut: 162, exposicion: 0.5, luz: 3.4,
  turbidez: 3.5, rayleigh: 1.3,
  niebla: 0xb4c6d2, nieblaCerca: 1600, nieblaLejos: 15000,
  sombra: { x: 0, z: 0, r: 240 },
  mar: { color: 0x0b3a4a, claro: 0x1d7a86, viento: 2.5, rugo: 1 }
});
document.body.classList.add('modo-3d');
const { escena, camara } = mundo;
const C = new THREE.Vector3(0, 0, 0);          // centro del cardumen

/* ---------- Costa desértica al fondo ---------- */
const zCosta = (x) => -4300 + Math.sin(x / 1700 + 0.4) * 380 + Math.sin(x / 600 + 2) * 90;
const tmp = new THREE.Color();
escena.add(crearTerreno({
  ancho: 20000, fondo: 7000, cx: 0, cz: -5700, segX: 420, segZ: 150,
  luz: { dir: mundo.solDir, sol: new THREE.Color(0xfff1dc).multiplyScalar(0.72), cielo: 0xa3b1c2, suelo: 0x7a7268 },
  altura(x, z) {
    const d = zCosta(x) - z;
    if (d < 0) return d * 0.05;
    const m = fbm(x * 0.00045 + 3, z * 0.00045, 5), det = fbm(x * 0.004, z * 0.004, 4);
    const cresta = 1 - Math.abs(fbm(x * 0.0021 + 9, z * 0.0021, 4) * 2 - 1);      // quebradas y filos
    return suave(0, 700, d) * (50 + 420 * m * m + 70 * det + 110 * cresta * cresta * (0.3 + m)) + Math.min(d * 0.05, 8);
  },
  color(x, z, h, c) {
    const d = zCosta(x) - z, n = fbm(x * 0.002, z * 0.002, 3);
    const cresta = 1 - Math.abs(fbm(x * 0.0021 + 9, z * 0.0021, 4) * 2 - 1);
    if (d < 50) c.setHex(0xd2c3a6);
    else c.setHex(0xb3a088).lerp(tmp.setHex(0x6c5e50), clamp(h / 450 + (n - 0.5) * 0.9 + (0.6 - cresta) * 0.2, 0, 1));
  }
}));

/* ---------- Embarcaciones y estelas ---------- */
const B = crearBolichera();
escena.add(B.grupo);
const pangaAgua = crearPanga(8.5);
pangaAgua.rotation.order = 'YXZ';
escena.add(pangaAgua);

const estela = new Estela({ textura: texturaEspuma((u) => Math.exp(-(((u - 0.5) / 0.26) ** 2))), ancho: 7, abre: 0.8, vida: 28, alfa: 0.9, largoTex: 26 });
const brazos = new Estela({ textura: texturaEspuma((u) => Math.max(Math.exp(-((u / 0.07) ** 2)), Math.exp(-(((1 - u) / 0.07) ** 2)))), ancho: 6, abre: 3.2, vida: 14, alfa: 0.55, largoTex: 18 });
const estelaPanga = new Estela({ textura: texturaEspuma((u) => Math.exp(-(((u - 0.5) / 0.3) ** 2))), ancho: 2.5, abre: 0.4, vida: 8, alfa: 0.6, largoTex: 10 });
escena.add(estela.malla, brazos.malla, estelaPanga.malla);

/* ---------- Red de cerco: línea de corchos y paño bajo el agua ---------- */
const N = 320;
const corchos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshStandardMaterial({ color: COLOR.corcho, roughness: 0.6, transparent: true }), N);
corchos.castShadow = true;
corchos.frustumCulled = false;
escena.add(corchos);
const m4 = new THREE.Matrix4(), cero = new THREE.Matrix4().makeScale(0, 0, 0);

/* ---------- Cardumen de anchoveta ---------- */
function texturaCardumen(claro) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < (claro ? 500 : 4200); i++) {
    const r = 118 * Math.sqrt(Math.random()) * (0.6 + 0.4 * Math.random()), a = Math.random() * TAU;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.85;
    g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2 + (Math.random() - 0.5) * 0.6);
    g.fillStyle = claro ? 'rgba(255,255,255,' + (0.4 + Math.random() * 0.6) + ')' : 'rgba(0,0,0,' + (0.12 + 0.3 * (1 - r / 118)) + ')';
    g.beginPath(); g.ellipse(0, 0, claro ? 0.8 : 1.2, claro ? 2 : 3, 0, 0, TAU); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const geoCard = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const cardumen = new THREE.Mesh(geoCard, new THREE.MeshBasicMaterial({ map: texturaCardumen(false), color: 0x3a2a18, transparent: true, depthWrite: false, opacity: 0 }));
const brillo = new THREE.Mesh(geoCard, new THREE.MeshBasicMaterial({ map: texturaCardumen(true), color: 0xc8d8e0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
cardumen.position.y = 0.04; brillo.position.y = 0.05;
cardumen.renderOrder = brillo.renderOrder = 1;
escena.add(cardumen, brillo);

// salpicaduras de peces cuando se cierra el cerco
const humo = texturaHumo();
const salpicas = Array.from({ length: 36 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: humo, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  escena.add(s);
  return { s, vida: 0, dur: 1 };
});

const gaviotas = bandada(mundo, 7, new THREE.Vector3().copy(C), 45, 24);

/* ---------- Guion ---------- */
const R = 60, TH0 = Math.PI / 2, EXTRA = 0.62, VE = 12, VC = 10, DENT = 330, ANG_SAL = Math.PI * 1.12;
const s = { fase: 'entrada', u: 0, x: 0, z: 0, ang: Math.PI, v: VE, th: TH0, red: 1, e: 0, alfaRed: 1, panga: 0 };
const anillo = { x: C.x, z: C.z, r: R };

function reiniciar() {
  Object.assign(s, { fase: 'entrada', u: 0, x: C.x + DENT, z: C.z + R, ang: Math.PI, v: VE, th: TH0, red: 1, e: 0, alfaRed: 1, panga: 0 });
  B.panga.visible = true;
  pangaAgua.visible = false;
  estela.vaciar(); brazos.vaciar(); estelaPanga.vaciar();
}
reiniciar();

const enCirculo = (th) => [C.x + Math.cos(th) * R, C.z + Math.sin(th) * R];

function paso(t, dt) {
  s.u += dt;
  if (s.fase === 'entrada') {
    s.x -= VE * dt;
    if (s.x <= C.x) { s.fase = 'cerco'; s.u = 0; s.th = TH0 + (C.x - s.x) / R; }
  }
  if (s.fase === 'cerco') {
    s.v = VC;
    s.th += (VC * dt) / R;
    [s.x, s.z] = enCirculo(s.th);
    s.ang = -s.th - Math.PI / 2;
    s.red = 1 - 0.68 * clamp((s.th - TH0) / (TAU + EXTRA), 0, 1);
    if (B.panga.visible && s.th > TH0 + 0.35) {                // se suelta la panga con el extremo de la red
      B.panga.visible = false; pangaAgua.visible = true;
      s.pangaX = C.x; s.pangaZ = C.z + R + 2;
    }
    if (s.th >= TH0 + TAU + EXTRA) { s.fase = 'cierre'; s.u = 0; }
  } else if (s.fase === 'cierre') {
    s.v = VC * Math.max(0, 1 - s.u / 3);
    s.th += (s.v * dt) / R;
    [s.x, s.z] = enCirculo(s.th);
    s.ang = -s.th - Math.PI / 2;
    s.e = suave(1.5, 11, s.u);                                   // jareta: el cerco se va cerrando
    s.red = 0.32 + 0.58 * suave(2, 13, s.u);
    if (s.u > 13) { s.fase = 'salida'; s.u = 0; B.panga.visible = true; pangaAgua.visible = false; }
  } else if (s.fase === 'salida') {
    s.v = Math.min(13, s.v + 1.1 * dt);
    let d = ANG_SAL - s.ang;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    s.ang += clamp(d, -0.14 * dt, 0.14 * dt);
    s.x += Math.cos(s.ang) * s.v * dt;
    s.z -= Math.sin(s.ang) * s.v * dt;
    s.alfaRed = 1 - suave(0, 5, s.u);
    if (s.u > 24) { s.fase = 'calma'; s.u = 0; }
  } else if (s.fase === 'calma') {
    if (s.u > 2.5) reiniciar();
  }

  // barco: balanceo, escora en la curva y radar
  const g = B.grupo, giro = s.fase === 'cerco' ? 0.05 : 0;
  g.position.set(s.x, Math.sin(t * 1.1) * 0.15, s.z);
  g.rotation.y = s.ang;
  g.rotation.x = Math.sin(t * 0.9) * 0.025 - giro;
  g.rotation.z = Math.sin(t * 0.7 + 1) * 0.012;
  B.red.scale.y = s.red;
  B.radar.rotation.y = t * 2.4;
  B.espuma.material.opacity = 0.25 + 0.75 * clamp(s.v / 10, 0, 1);

  const fx = Math.cos(s.ang), fz = -Math.sin(s.ang), k = clamp(s.v / 10, 0, 1);
  estela.seguir(t, s.x - fx * 20, s.z - fz * 20, s.ang, k);
  brazos.seguir(t, s.x + fx * 15, s.z + fz * 15, s.ang, k);
  estela.actualizar(t); brazos.actualizar(t);

  // anillo de la red: se cierra hacia el costado del barco
  const r = R * (1 - 0.55 * s.e);
  anillo.r = r;
  anillo.x = s.fase === 'cierre' || s.fase === 'salida' ? s.x0 + (C.x - s.x0) * (r / R) : C.x;
  anillo.z = s.fase === 'cierre' || s.fase === 'salida' ? s.z0 + (C.z - s.z0) * (r / R) : C.z;
  if (s.fase === 'cerco' || s.fase === 'entrada') { s.x0 = s.x; s.z0 = s.z; }

  // corchos calados hasta la popa del barco
  const tope = s.fase === 'entrada' ? -1 : s.fase === 'cerco' ? s.th - 22 / R : TH0 + TAU;
  const visibles = s.fase !== 'calma' && s.alfaRed > 0.01;
  corchos.visible = visibles;
  if (visibles) {
    corchos.material.opacity = s.alfaRed;
    const ag = 0.4 + 1.2 * s.e;
    for (let i = 0; i < N; i++) {
      const fi = TH0 + (TAU * i) / N;
      if (fi > tope) { corchos.setMatrixAt(i, cero); continue; }
      const rr = r + Math.sin(fi * 9 + t * 0.8) * ag + Math.sin(fi * 23 - t * 1.3) * ag * 0.5;
      m4.makeTranslation(anillo.x + Math.cos(fi) * rr, 0.12 + Math.sin(t * 2 + i) * 0.05, anillo.z + Math.sin(fi) * rr);
      corchos.setMatrixAt(i, m4);
    }
    corchos.instanceMatrix.needsUpdate = true;
  }

  // panga en el agua sujetando el extremo de la red
  if (pangaAgua.visible) {
    let px = anillo.x + Math.cos(TH0) * (r + 3), pz = anillo.z + Math.sin(TH0) * (r + 3), pa = Math.PI;
    if (s.fase === 'cierre' && s.u > 9) {                        // se acerca a la popa para subir a bordo
      const q = suave(9, 13, s.u);
      px += (s.x - fx * 18 - px) * q; pz += (s.z - fz * 18 - pz) * q; pa += (s.ang - pa) * q;
    }
    pangaAgua.position.set(px, Math.sin(t * 1.6) * 0.1, pz);
    pangaAgua.rotation.y = pa;
    pangaAgua.rotation.x = Math.sin(t * 1.7) * 0.05;
  }

  // cardumen: visible mientras se acerca y se agita al cerrarse el cerco
  const alfaC = (s.fase === 'calma' ? 0 : s.fase === 'salida' ? 1 - suave(0, 6, s.u) : 1);
  const rc = s.fase === 'cierre' || s.fase === 'salida' ? r * 0.62 : R * 0.7;
  cardumen.position.set(anillo.x + Math.sin(t * 0.13) * 4, 0.04, anillo.z + Math.cos(t * 0.11) * 4);
  cardumen.scale.set(rc * 2, 1, rc * 2 * 0.9);
  cardumen.rotation.y = t * 0.05;
  cardumen.material.opacity = 0.75 * alfaC;
  brillo.position.copy(cardumen.position); brillo.position.y = 0.05;
  brillo.scale.copy(cardumen.scale);
  brillo.rotation.y = -t * 0.08;
  brillo.material.opacity = alfaC * (0.12 + 0.35 * s.e) * (0.6 + 0.4 * Math.sin(t * 7));

  for (const p of salpicas) {
    p.vida += dt;
    if (p.vida >= p.dur && s.e > 0.15 && s.fase === 'cierre' && Math.random() < s.e * 0.12) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * rc * 0.9;
      p.s.position.set(anillo.x + Math.cos(a) * d, 0.4, anillo.z + Math.sin(a) * d);
      p.vida = 0; p.dur = 0.5 + Math.random() * 0.5; p.tam = 1.5 + Math.random() * 2.5;
    }
    const q = p.vida / p.dur;
    p.s.material.opacity = q < 1 ? (1 - q) * 0.85 : 0;
    if (q < 1) p.s.scale.setScalar(p.tam * (0.4 + q));
  }

  gaviotas.centro.x += (anillo.x - gaviotas.centro.x) * dt * 0.3;
  gaviotas.centro.z += (anillo.z - gaviotas.centro.z) * dt * 0.3;
  gaviotas.paso(t, dt);
}

/* ---------- Encuadre: el cerco queda entre el titular y la tarjeta ---------- */
mundo.alMedir = (W, H) => {
  let fx = 0.5, fy = 0.5;
  if (W < 960) { fy = 0.25; } else {
    const rh = document.querySelector('.hero').getBoundingClientRect();
    const rt = document.querySelector('.tarjeta').getBoundingClientRect();
    fx = ((rh.left + Math.min(rh.width, 540) * 0.7 + rt.left) / 2) / W;
  }
  const asp = W / H, lejos = asp < 1.2 ? 1 + (1.2 - asp) * 2 : 1;          // en pantallas angostas la cámara sube para que quepa el cerco
  camara.fov = 38;
  mundo.colocarCamara(new THREE.Vector3(C.x + 30 * lejos, 70 * lejos, C.z + 255 * lejos), new THREE.Vector3(C.x, 0, C.z - 6));
  mundo.encuadrar(fx, fy);
};
mundo.medir();

// arranca con el barco ya llegando al cardumen
const T0 = 22;
for (let t = 0; t < T0; t += 1 / 30) paso(t, 1 / 30);
window.Austral = Object.assign(window.Austral || {}, { mundo3d: mundo, escena3d: { s, paso } });
mundo.iniciar(paso, T0);
