/* =========================================================
   Austral · Mundo 3D compartido (Three.js)
   Cielo físico, sol con sombras, mar con oleaje, estelas,
   gaviotas, relieve y bucle con calidad adaptable.
   Unidades: metros. Eje Y hacia arriba; el mar es el plano y = 0.
   ========================================================= */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export { THREE };
export const TAU = Math.PI * 2;
export const rad = THREE.MathUtils.degToRad;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const suave = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const reducido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Ruido para relieves y texturas ---------- */
function hash2(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
export function ruido(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 5) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * ruido(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

/* ---------- Materiales con caché ---------- */
const mats = new Map();
export function mat(color, rugosidad = 0.7, metal = 0, extra) {
  const k = color + '|' + rugosidad + '|' + metal + '|' + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rugosidad, metalness: metal }, extra || {})));
  return mats.get(k);
}
export function sombras(obj, emite = true, recibe = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = emite; o.receiveShadow = recibe; } });
  return obj;
}

/* Fusiona las piezas fijas de un grupo por material: muchas menos llamadas de dibujo.
   'excluir' son las piezas que se mueven o se ocultan por su cuenta. */
export function fusionar(grupo, excluir = []) {
  grupo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(grupo.matrixWorld).invert();
  const lotes = new Map(), quitar = [];
  grupo.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.material.transparent) return;
    for (let p = o; p && p !== grupo; p = p.parent) if (excluir.includes(p)) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const clave = o.material.uuid + (g.index ? 'i' : 'n') + Object.keys(g.attributes).sort().join();
    if (!lotes.has(clave)) lotes.set(clave, { m: o.material, gs: [], emite: false, recibe: false });
    const l = lotes.get(clave);
    l.gs.push(g); l.emite = l.emite || o.castShadow; l.recibe = l.recibe || o.receiveShadow;
    quitar.push(o);
  });
  quitar.forEach((o) => o.parent.remove(o));
  for (const l of lotes.values()) {
    const malla = new THREE.Mesh(mergeGeometries(l.gs), l.m);
    malla.castShadow = l.emite; malla.receiveShadow = l.recibe;
    grupo.add(malla);
  }
  return grupo;
}

/* ---------- Mar ---------- */
const GLSL_MAR = /* glsl */`
  uniform float uT, uRugo;
  uniform vec4 uOla[8];
  uniform vec3 uClaro;
  varying vec3 vMundo;
  float hA(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rA(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define G(o) (vec2(hA(i + o), hA(i + o + 17.31)) * 2.0 - 1.0)
    float a = dot(G(vec2(0.0)), f), b = dot(G(vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(G(vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), d = dot(G(vec2(1.0)), f - vec2(1.0));
    #undef G
    return 0.5 + 0.7 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  // altura (x) y pendiente (yz) del mar en p (metros). pie = metros por píxel: las olas
  // más pequeñas que el píxel se apagan para que no titile a lo lejos
  vec3 olaMar(vec2 p, float t, float pie) {
    vec3 r = vec3(0.0);
    float d1 = rA(p * 0.009) - 0.5 + (rA(p * 0.023 + 3.3) - 0.5) * 0.6, d2 = rA(p * 0.043 + 7.1) - 0.5;
    for (int i = 0; i < 6; i++) {
      vec4 o = uOla[i];
      float fi = float(i);
      float lam = 6.2832 / o.z;
      float w = 1.0 - smoothstep(lam * 0.08, lam * 0.3, pie);
      float fase = dot(o.xy, p) * o.z - o.w * t + fi * 1.9 + (i < 4 ? d1 * (3.0 + fi) : d2 * (2.0 + fi * 0.5)) * 1.6;
      float s = 0.5 + 0.5 * sin(fase);
      // grupos de olas: la amplitud cambia de un lugar a otro, así no se ven franjas regulares
      float grupo = 0.3 + 1.4 * (0.5 + 0.5 * sin(dot(vec2(-o.y, o.x), p) * o.z * 0.07 + d1 * 9.0 + fi * 2.1));
      float a = 0.07 / o.z * w * grupo * (i == 0 ? 0.22 : i == 1 ? 0.38 : i == 2 ? 0.65 : 1.0);
      r.x += s * s * a;
      r.yz += (s * cos(fase) * a * o.z) * o.xy;
    }
    // rizos de viento que corren sobre las olas
    float wm = 1.0 - smoothstep(0.2, 0.9, pie);
    if (wm > 0.0) {
      vec2 q = p / 2.4 - vec2(t * 0.35, t * 0.2);
      float e = 0.12, c0 = rA(q);
      r.yz += vec2(rA(q + vec2(e, 0.0)) - c0, rA(q + vec2(0.0, e)) - c0) / e * 0.06 * wm;
    }
    return r;
  }
`;

function trenesDeOlas(viento) {
  const v = [];
  let lam = 64;
  for (let i = 0; i < 8; i++) {
    const a = viento + Math.sin(i * 2.3) * 1.25, k = TAU / lam;
    v.push(new THREE.Vector4(Math.cos(a), Math.sin(a), k, Math.sqrt(9.81 * k)));
    lam *= 0.56;
  }
  return v;
}

export function crearMar(op = {}) {
  const geo = new THREE.PlaneGeometry(40000, 40000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: op.color ?? 0x0a3a4c, roughness: op.rugosidad ?? 0.06, metalness: 0 });
  const u = {
    uT: { value: 0 },
    uOla: { value: trenesDeOlas(op.viento ?? 0.7) },
    uRugo: { value: op.rugo ?? 1 },
    uClaro: { value: new THREE.Color(op.claro ?? 0x1f7f8c) }
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_MAR)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float pieMar = max(length(fwidth(vMundo.xz)), 1e-3);
        vec3 ola = olaMar(vMundo.xz, uT, pieMar);
        float manchas = rA(vMundo.xz * 0.008 + uT * 0.01);
        vec2 pendMar = ola.yz * uRugo * (0.5 + 0.9 * manchas);
        diffuseColor.rgb = mix(diffuseColor.rgb, uClaro, clamp(ola.x / 1.1, 0.0, 1.0) * 0.45 + manchas * 0.1);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.3, smoothstep(0.3, 6.0, pieMar));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(normalize(vec3(-pendMar.x, 1.0, -pendMar.y)), 0.0)).xyz);`);
  };
  const mar = new THREE.Mesh(geo, m);
  mar.receiveShadow = true;
  mar.userData.u = u;
  return mar;
}

/* ---------- Texturas de espuma (generadas, sin archivos) ---------- */
// perfil(u): densidad de espuma a lo ancho (u = 0..1); a lo largo se repite
export function texturaEspuma(perfil, n = 7000, tam = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  const g = c.getContext('2d');
  // fondo lechoso: agua batida, más clara que el mar
  for (let x = 0; x < tam; x++) { g.fillStyle = 'rgba(255,255,255,' + (perfil((x + 0.5) / tam) * 0.32).toFixed(3) + ')'; g.fillRect(x, 0, 1, tam); }
  const gota = (x, y, r, a) => {
    g.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    for (const dy of [-tam, 0, tam]) {
      if (y + dy < -r * 3 || y + dy > tam + r * 3) continue;
      g.beginPath(); g.ellipse(x, y + dy, r, r * (1 + Math.random() * 2.5), 0, 0, TAU); g.fill();
    }
  };
  for (let i = 0; i < n; i++) {
    const u = Math.random();
    if (Math.random() > perfil(u)) continue;
    gota(u * tam, Math.random() * tam, 0.8 + Math.random() * Math.random() * 6, 0.12 + Math.random() * 0.45);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function texturaHumo() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = 64 + (Math.random() - 0.5) * 40, y = 64 + (Math.random() - 0.5) * 40, r = 18 + Math.random() * 28;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Estela: cinta de espuma que sigue a un punto y se abre con el tiempo ---------- */
export class Estela {
  constructor({ textura, ancho = 6, abre = 1, vida = 20, alfa = 0.9, max = 180, paso = 0.3, largoTex = 30, color = 0xffffff }) {
    Object.assign(this, { ancho, abre, vida, alfa, max, paso, largoTex });
    this.pts = [];
    const n = max * 2;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.uv = new Float32Array(n * 2);
    this.col = new Float32Array(n * 4).fill(1);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.geo = g;
    this.malla = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      color, map: textura, transparent: true, depthWrite: false, vertexColors: true, roughness: 0.9,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }));
    this.malla.frustumCulled = false;
    this.malla.receiveShadow = true;
    this.malla.renderOrder = 2;
  }
  vaciar() { this.pts.length = 0; this.geo.setDrawRange(0, 0); }
  // (x, z) punto de origen, ang rumbo (adelante = cos, -sin), k intensidad 0..1
  seguir(t, x, z, ang, k) {
    const p = this.pts[this.pts.length - 1];
    const d = p ? Math.hypot(x - p.x, z - p.z) : 0;
    const rx = Math.sin(ang), rz = Math.cos(ang);
    if (!p || t - p.t0 >= this.paso || d > 4) {
      if (p) p.fijo = true;
      this.pts.push({ x, z, rx, rz, t: t, t0: t, k, d: (p ? p.d + d : 0) });
      if (this.pts.length > this.max) this.pts.shift();
    } else {
      // la cabeza acompaña al barco hasta que se suelta el siguiente punto
      const q = this.pts[this.pts.length - 2];
      Object.assign(p, { x, z, rx, rz, t, k, d: q ? q.d + Math.hypot(x - q.x, z - q.z) : 0 });
    }
  }
  actualizar(t) {
    while (this.pts.length && t - this.pts[0].t > this.vida) this.pts.shift();
    const n = this.pts.length;
    for (let i = 0; i < n; i++) {
      const p = this.pts[i], edad = Math.max(0, t - p.t);
      const h = this.ancho / 2 + edad * this.abre;
      const vida = 1 - edad / this.vida;
      const a = this.alfa * p.k * vida * vida * Math.min(1, (i + 0.5) / 2) * Math.min(1, (n - i) / 1.5 + 0.35);
      const j = i * 2;
      this.pos.set([p.x - p.rx * h, 0.06, p.z - p.rz * h, p.x + p.rx * h, 0.06, p.z + p.rz * h], j * 3);
      const v = p.d / this.largoTex;
      this.uv.set([0, v, 1, v], j * 2);
      this.col[j * 4 + 3] = a; this.col[j * 4 + 7] = a;
    }
    const g = this.geo;
    g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = g.attributes.color.needsUpdate = true;
    g.setDrawRange(0, Math.max(0, n - 1) * 6);
  }
}

/* ---------- Gaviota ---------- */
let geoAlaGaviota = null;
function alaGaviota() {
  if (geoAlaGaviota) return geoAlaGaviota;
  const b = [0.91, 0.925, 0.925], n = [0.16, 0.17, 0.18];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0.22, 0, 0, -0.2, 0, 0, -0.15, 0, 0.8,
    0.22, 0, 0, -0.15, 0, 0.8, 0.12, 0, 0.75,
    0.12, 0, 0.75, -0.15, 0, 0.8, -0.55, 0, 1.55,
    -0.15, 0, 0.8, -0.55, 0, 1.55, -0.62, 0, 1.2
  ], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([...b, ...b, ...b, ...b, ...b, ...b, ...b, ...b, ...n, ...n, ...n, ...n], 3));
  g.computeVertexNormals();
  return (geoAlaGaviota = g);
}
export function crearGaviota(escala = 2) {
  const g = new THREE.Group();
  const blanco = mat(0xf2f2ee, 0.75);
  const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), blanco);
  cuerpo.scale.set(1, 0.32, 0.32);
  g.add(cuerpo);
  const geoAla = alaGaviota();
  const matAla = mat(0xffffff, 0.8, 0, { side: THREE.DoubleSide, vertexColors: true });
  const ala = (lado) => {
    const p = new THREE.Mesh(geoAla, matAla);
    p.scale.z = lado;
    g.add(p);
    return p;
  };
  const der = ala(1), izq = ala(-1);
  const cola = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 4), blanco);
  cola.rotation.z = Math.PI / 2; cola.position.x = -0.55; cola.scale.y = 0.6;
  g.add(cola);
  g.scale.setScalar(escala);
  fusionar(g, [der, izq]);
  sombras(g, false, false);
  return {
    grupo: g,
    aletear(f) { der.rotation.x = -f; izq.rotation.x = f; }
  };
}

/* Bandada que planea en círculos sobre un punto */
export function bandada(mundo, n, centro, radio, alto) {
  const aves = Array.from({ length: n }, (_, i) => {
    const a = crearGaviota();
    mundo.escena.add(a.grupo);
    return Object.assign(a, {
      ang: Math.random() * TAU, r: radio * (0.45 + Math.random() * 0.7), w: (0.12 + Math.random() * 0.1) * (i % 2 ? 1 : -1),
      h: alto * (0.7 + Math.random() * 0.6), fase: Math.random() * TAU, g: Math.random() * TAU
    });
  });
  return {
    centro,
    paso(t, dt) {
      for (const a of aves) {
        a.ang += a.w * dt;
        const r = a.r * (1 + 0.15 * Math.sin(t * 0.3 + a.g));
        const x = this.centro.x + Math.cos(a.ang) * r, z = this.centro.z + Math.sin(a.ang) * r;
        a.grupo.position.set(x, a.h + Math.sin(t * 0.5 + a.g) * 3, z);
        // rumbo tangente al círculo e inclinación hacia dentro de la curva
        a.grupo.rotation.set(0, 0, 0);
        a.grupo.rotation.y = -(a.ang + Math.sign(a.w) * Math.PI / 2);
        a.grupo.rotateX(-Math.sign(a.w) * 0.35);
        // aletea a ratos y planea el resto
        const ciclo = (t * 0.25 + a.g) % 1;
        const amp = ciclo < 0.35 ? 0.55 : 0.08;
        a.aletear(Math.sin(t * 9 + a.fase) * amp + 0.1);
      }
    }
  };
}

/* ---------- Relieve con colores por vértice ---------- */
// mapa(u, v) opcional (u, v de -0.5 a 0.5) para concentrar vértices donde hace falta detalle
// luz: { dir, sol, cielo, suelo } hornea el sol y el cielo en los colores (material sin cálculo de luz, muy liviano)
export function crearTerreno({ ancho, fondo, cx = 0, cz = 0, segX = 200, segZ = 120, altura, color, mapa, sombra = false, luz }) {
  const geo = new THREE.PlaneGeometry(ancho, fondo, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const [x, z] = mapa ? mapa(p.getX(i) / ancho, p.getZ(i) / fondo) : [p.getX(i) + cx, p.getZ(i) + cz];
    const h = altura(x, z);
    p.setXYZ(i, x, h, z);
    color(x, z, h, c);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  if (luz) {
    const n = geo.attributes.normal, cs = new THREE.Color(luz.sol).toArray(), cc = new THREE.Color(luz.cielo).toArray(), cg = new THREE.Color(luz.suelo).toArray();
    for (let i = 0; i < p.count; i++) {
      const d = Math.max(0, n.getX(i) * luz.dir.x + n.getY(i) * luz.dir.y + n.getZ(i) * luz.dir.z), h = 0.5 + 0.5 * n.getY(i);
      for (let k = 0; k < 3; k++) col[i * 3 + k] *= cs[k] * d + cg[k] + (cc[k] - cg[k]) * h;
    }
  }
  const m = new THREE.Mesh(geo, luz ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  m.receiveShadow = sombra;
  m.userData.terreno = true;
  return m;
}

/* ---------- Mundo: renderizador, cielo, sol, niebla y bucle ---------- */
export function crearMundo(canvas, op = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = op.exposicion ?? 0.6;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;           // las sombras se recalculan cada tres cuadros
  let pr = Math.min(window.devicePixelRatio || 1, op.maxPr ?? 1.25);
  renderer.setPixelRatio(pr);

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(op.fov ?? 38, 1, 2, 22000);

  // sol: azimut medido desde +Z (hacia la cámara) girando hacia +X (derecha)
  const solDir = new THREE.Vector3().setFromSphericalCoords(1, rad(90 - (op.elevacion ?? 30)), rad(op.azimut ?? 160));

  const cielo = new Sky();
  cielo.scale.setScalar(16000);
  const cu = cielo.material.uniforms;
  cu.turbidity.value = op.turbidez ?? 5;
  cu.rayleigh.value = op.rayleigh ?? 1.4;
  cu.mieCoefficient.value = op.mie ?? 0.005;
  cu.mieDirectionalG.value = 0.82;
  cu.sunPosition.value.copy(solDir);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(cielo);
  escena.environment = pmrem.fromScene(env).texture;
  escena.environmentIntensity = op.ambiente ?? 1;
  escena.add(cielo);
  if (op.niebla) escena.fog = new THREE.Fog(op.niebla, op.nieblaCerca ?? 600, op.nieblaLejos ?? 7000);

  const centro = new THREE.Vector3(op.sombra?.x ?? 0, 0, op.sombra?.z ?? 0);
  const sol = new THREE.DirectionalLight(op.colorSol ?? 0xfff1dc, op.luz ?? 3);
  sol.position.copy(solDir).multiplyScalar(1600).add(centro);
  sol.target.position.copy(centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(op.mapa ?? 2048, op.mapa ?? 2048);
  sol.shadow.autoUpdate = true;
  const r = op.sombra?.r ?? 300, sc = sol.shadow.camera;
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 200; sc.far = 3200;
  sol.shadow.bias = -0.0003;
  sol.shadow.normalBias = 0.4;
  escena.add(sol, sol.target);

  const mar = crearMar(op.mar);
  escena.add(mar);

  const derecha = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0);
  const mundo = {
    THREE, renderer, escena, camara, sol, solDir, mar, W: 1, H: 1,
    alMedir: null,
    medir() {
      const W = window.innerWidth, H = window.innerHeight;
      mundo.W = W; mundo.H = H;
      renderer.setSize(W, H, false);
      camara.aspect = W / H;
      if (mundo.alMedir) mundo.alMedir(W, H);
      camara.updateProjectionMatrix();
    },
    // posición de reposo de la cámara; el mouse la desplaza un poco alrededor del objetivo
    colocarCamara(pos, objetivo) {
      mundo.base = { pos: pos.clone(), obj: objetivo.clone() };
      camara.position.copy(pos);
      camara.lookAt(objetivo);
    },
    // centra el punto de interés en (fx, fy) de la pantalla desplazando el encuadre (como un lente con descentramiento)
    encuadrar(fx, fy) {
      const W = mundo.W, H = mundo.H;
      camara.setViewOffset(W, H, W * (0.5 - fx), H * (0.5 - fy), W, H);
    },
    iniciar(paso, t0 = 0) {
      let antes = performance.now(), media = 16, cuadros = 0, t = t0;
      const cuadro = (ahora) => {
        requestAnimationFrame(cuadro);
        const dtr = Math.min(0.1, (ahora - antes) / 1000);
        antes = ahora;
        const dt = reducido ? 0 : dtr;
        t += dt;
        mar.userData.u.uT.value = t;
        paso(t, dt);
        const pt = window.Austral && window.Austral.puntero;
        if (pt && mundo.base) {                                  // paralaje: la cámara gira un poco alrededor del objetivo
          const b = mundo.base, d = b.pos.distanceTo(b.obj);
          derecha.subVectors(b.obj, b.pos).cross(arriba).normalize();
          camara.position.copy(b.pos).addScaledVector(derecha, pt.x * d * 0.045).addScaledVector(arriba, -pt.y * d * 0.03);
          camara.lookAt(b.obj);
        }
        // calidad adaptable: si el equipo no llega a ~50 cuadros por segundo, baja la resolución
        // (solo con la pestaña visible: en segundo plano el navegador frena la animación a propósito).
        // Se ajusta ANTES de dibujar: cambiar el tamaño vacía el lienzo, y si se hiciera después
        // del dibujo se vería un cuadro en blanco (el destello).
        media += (dtr * 1000 - media) * 0.06;
        if (document.visibilityState !== 'visible' || dtr > 0.09) cuadros = 0;
        if (++cuadros > 45 && media > 20 && pr > 0.55) {
          pr = Math.max(0.55, pr * 0.82);
          renderer.setPixelRatio(pr);
          mundo.medir();
          cuadros = 0;
          media = 16;                                             // vuelve a medir con la nueva resolución
        }
        if (pendiente) { mundo.medir(); pendiente = false; }    // cambio de tamaño de la ventana, también antes de dibujar
        if (cuadros % 3 === 0) renderer.shadowMap.needsUpdate = true;
        renderer.render(escena, camara);
      };
      requestAnimationFrame(cuadro);
    }
  };
  // el cambio de tamaño se aplica en el siguiente cuadro, justo antes de dibujar, para no dejar el lienzo vacío
  let pendiente = false;
  window.addEventListener('resize', () => { pendiente = true; });
  return mundo;
}
