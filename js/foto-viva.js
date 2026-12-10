/* =========================================================
   Austral · Foto viva (WebGL)
   A partir de una foto cenital fija:
   - El mar queda quieto respecto a la cámara (como en un dron fijo):
     color suavizado de la foto + una textura de oleaje que ondula
     y el reflejo del sol original que titila.
   - El barco, recortado con su espuma gracias a una máscara, cruza
     la pantalla de derecha a izquierda. Al llegar al final se
     desvanece y el ciclo vuelve a empezar.
   Máscara: R = casco, G = zona de espuma alrededor del casco.
   Uso: Austral.fotoViva(canvas, { foto, mascara, base, oleaje, foco,
        proa, corte, travesia })
   ========================================================= */
(function () {
  'use strict';
  const A = (window.Austral = window.Austral || {});

  const VERT = `
    attribute vec2 p;
    void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

  const FRAG = `
    precision highp float;
    uniform sampler2D uFoto, uMasc, uBase, uOla;
    uniform vec2 uRes, uImg, uFoco;
    uniform float uT, uGan, uProa, uCorte, uProg, uAlfa;

    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float ruido(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm(vec2 p) { return ruido(p) * 0.6 + ruido(p * 2.1 + 3.7) * 0.3 + ruido(p * 4.3 - 1.3) * 0.1; }
    float luma(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }

    void main() {
      // Encuadre tipo "cover" centrado en el foco
      vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
      float esc = max(uRes.x / uImg.x, uRes.y / uImg.y) * 1.03;
      vec2 vis = uRes / (uImg * esc);
      vec2 centro = clamp(uFoco, vis * 0.5, 1.0 - vis * 0.5);
      vec2 uv = centro + (frag - uRes * 0.5) / (uImg * esc);
      vec2 px = uv * uImg;

      // ---------- Mar (quieto respecto a la cámara)
      vec2 deriva = vec2(uT * 9.0, uT * 2.0);                        // la brisa mueve el oleaje muy poco
      vec2 ondula = (vec2(fbm(px / 140.0 + uT * 0.15), fbm(px / 140.0 - uT * 0.13 + 7.3)) - 0.5) * 12.0;
      vec2 q = px - deriva + ondula;
      float o1 = texture2D(uOla, q / 512.0).r - 0.5;
      float o2 = texture2D(uOla, (px * 0.71 + deriva * 0.4 - ondula) / 512.0 + vec2(0.37, 0.61)).r - 0.5;
      float detalle = (o1 * 0.75 + o2 * 0.55) * uGan;

      vec3 base = texture2D(uBase, uv).rgb;                          // la base no contiene el barco
      float lb = luma(base);
      vec3 agua = base + detalle * (1.0 + 2.5 * smoothstep(0.1, 0.5, lb)) * vec3(0.88, 0.96, 1.0);

      // Reflejo del sol: se toma de la foto (lejos del barco original) y titila
      vec4 m0 = texture2D(uMasc, uv);
      float zonaSol = smoothstep(0.1, 0.3, lb) * (1.0 - smoothstep(0.0, 0.12, m0.g)) * (1.0 - smoothstep(0.24, 0.34, uv.y));
      vec2 agitaSol = vec2(fbm(px / 30.0 + uT * 0.6), fbm(px / 30.0 - uT * 0.5 + 4.1)) - 0.5;
      vec3 sol = texture2D(uFoto, uv + agitaSol * 0.003).rgb;
      sol += vec3(1.0, 0.97, 0.9) * pow(ruido(px / vec2(2.2, 1.6) + uT * vec2(3.0, -2.0)), 8.0) * smoothstep(0.3, 0.75, luma(sol)) * 0.9;
      agua = mix(agua, sol, zonaSol);

      // ---------- Barco con su espuma, desplazándose a la izquierda
      float derecha = (centro.x + vis.x * 0.5) * uImg.x;             // borde derecho visible, en píxeles de la foto
      float D = mix(uProa - derecha - 30.0, uCorte - derecha - 6.0, uProg);
      vec2 uvB = vec2((px.x + D) / uImg.x, uv.y);
      float dentro = step(0.0, uvB.x) * step(uvB.x, 0.999);
      vec4 mb = texture2D(uMasc, uvB);
      float casco = smoothstep(0.15, 0.85, mb.r);
      float zona = smoothstep(0.0, 0.22, mb.g) * (1.0 - casco);

      // La espuma se agita y corre hacia atrás a lo largo del casco
      vec2 pxB = uvB * uImg;
      vec2 agita = vec2(fbm(pxB / 38.0 - vec2(uT * 1.6, 0.0)), fbm(pxB / 38.0 - vec2(uT * 1.6, 0.0) + 5.2)) - 0.5;
      vec3 junto = texture2D(uFoto, uvB + agita * 0.0042 * zona).rgb;
      float claro = smoothstep(0.18, 0.65, luma(junto));
      vec2 qe = pxB - vec2(uT * 95.0, 0.0) + agita * 14.0;
      float e1 = texture2D(uOla, qe / 300.0).r - 0.5;
      float e2 = texture2D(uOla, qe / 170.0 + vec2(0.5, 0.2)).r - 0.5;
      junto += (e1 * 0.7 + e2 * 0.5) * 0.55 * claro * zona * vec3(0.95, 0.98, 1.0);

      // Opacidad del recorte: casco entero; alrededor, sobre todo donde hay espuma blanca
      float espuma = zona * mix(0.45, 1.0, smoothstep(0.08, 0.3, luma(junto)));
      float alfa = max(casco, espuma) * dentro * uAlfa;
      vec3 col = mix(agua, junto, alfa);

      gl_FragColor = vec4(col, 1.0);
    }`;

  function cargar(src) {
    return new Promise((ok, mal) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = mal;
      im.src = src;
    });
  }

  A.fotoViva = async function (canvas, op) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) return false;

    const sh = (tipo, src) => {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const [foto, masc, base, ola] = await Promise.all([cargar(op.foto), cargar(op.mascara), cargar(op.base), cargar(op.oleaje)]);
    const textura = (im, unidad, repetir) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unidad);
      gl.bindTexture(gl.TEXTURE_2D, t);
      const envolver = repetir ? gl.REPEAT : gl.CLAMP_TO_EDGE;   // REPEAT exige 512x512 (potencia de 2)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, envolver);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, envolver);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    };
    textura(foto, 0);
    textura(masc, 1);
    textura(base, 2);
    textura(ola, 3, true);

    const u = (n) => gl.getUniformLocation(prog, n);
    gl.uniform1i(u('uFoto'), 0);
    gl.uniform1i(u('uMasc'), 1);
    gl.uniform1i(u('uBase'), 2);
    gl.uniform1i(u('uOla'), 3);
    gl.uniform1f(u('uGan'), op.ganancia || 0.24);
    gl.uniform2f(u('uImg'), foto.naturalWidth, foto.naturalHeight);
    gl.uniform2f(u('uFoco'), op.foco[0], op.foco[1]);
    gl.uniform1f(u('uProa'), op.proa);      // x de la punta de la proa en la foto
    gl.uniform1f(u('uCorte'), op.corte);    // x donde la foto corta el barco (borde derecho)
    const uRes = u('uRes'), uT = u('uT'), uProg = u('uProg'), uAlfa = u('uAlfa');

    // Ciclo: travesía + desvanecimiento del barco + pausa breve con el mar solo
    const TRAV = op.travesia || 22, CICLO = TRAV + 2.5;
    const suave = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

    const medir = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    const pintar = (t) => {
      const tc = t % CICLO;
      gl.uniform1f(uT, t);
      gl.uniform1f(uProg, Math.min(tc / TRAV, 1));
      gl.uniform1f(uAlfa, 1 - suave(TRAV - 1.6, TRAV + 0.9, tc));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    medir();
    let espera = 0;
    window.addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { medir(); pintar(tiempo); }, 100);
    });

    // Arranca con la proa ya entrando en pantalla
    let tiempo = TRAV * 0.12;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { tiempo = TRAV * 0.35; pintar(tiempo); return true; }

    let antes = 0, activo = true;
    const cuadro = (ms) => {
      if (!activo) return;
      const dt = antes ? Math.min((ms - antes) / 1000, 0.1) : 0;
      antes = ms; tiempo += dt;
      pintar(tiempo);
      requestAnimationFrame(cuadro);
    };
    document.addEventListener('visibilitychange', () => {
      activo = !document.hidden;
      if (activo) { antes = 0; requestAnimationFrame(cuadro); }
    });
    requestAnimationFrame(cuadro);

    // Para revisión: Austral.fotoVivaIr(segundos) pinta un instante concreto
    A.fotoVivaIr = (s) => { tiempo = s; pintar(s); };
    return true;
  };
})();
