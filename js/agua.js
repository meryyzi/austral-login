/* =========================================================
   Austral · mar visto desde un dron (shader WebGL)
   - Oleaje físico: varios trenes de olas que avanzan con la
     velocidad de aguas profundas y un picado fino encima.
   - Luz: color del agua profunda, luz que atraviesa las crestas,
     reflejo del cielo (Fresnel) y el sol reflejado en las ondas,
     con su camino de destellos.
   - La cámara está sobre el centro de la pantalla: por eso el
     reflejo del sol cae en un punto concreto (uSun).
   Si el navegador no tiene WebGL, queda un degradado CSS.
   ========================================================= */
(function () {
  'use strict';
  const A = (window.Austral = window.Austral || {});

  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FRAG = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uTime, uEsc, uBrillo, uTierra;
    uniform vec2 uSun;
    uniform vec3 uDeep, uMid, uLight;

    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    // ruido de gradiente con interpolación quíntica (sin aristas de cuadrícula)
    vec2 grad(vec2 i) { return vec2(hash(i), hash(i + 17.31)) * 2.0 - 1.0; }
    float ruido(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      float a = dot(grad(i), f), b = dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
      float c = dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), d = dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
      return 0.5 + 0.7 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }
    const mat2 GIRO = mat2(0.8, -0.6, 0.6, 0.8);

    // Olas: altura y pendiente calculadas a la vez (x = altura, yz = pendiente).
    // uOla[i] = (dirección x, dirección y, número de onda, frecuencia), precalculado en JS
    uniform vec4 uOla[7];
    vec3 olas(vec2 p, float t) {
      // deformación compartida que rompe la regularidad de los trenes de olas
      float def1 = ruido(GIRO * p * 3.1 / uEsc) - 0.5;
      float def2 = ruido(GIRO * p * 9.7 / uEsc + 4.3) - 0.5;
      vec3 r = vec3(0.0);
      for (int i = 0; i < 7; i++) {
        vec4 o = uOla[i];
        float fi = float(i);
        float fase = dot(o.xy, p) * o.z - o.w * t + fi * 1.9
                   + (fi < 3.5 ? def1 * (4.0 + fi) : def2 * (2.0 + fi * 0.6)) * 1.6;
        float s = 0.5 + 0.5 * sin(fase);
        float a = 0.065 / o.z;
        r.x += s * s * a;                              // crestas agudas, valles anchos
        r.yz += (s * cos(fase) * a * o.z) * o.xy;
      }
      return r;
    }
    // picado fino que corre con el viento
    float picado(vec2 p, float t) {
      float kc = 6.2832 / (0.022 * uEsc);
      vec2 q = GIRO * p * kc;
      return (ruido(q + vec2(t * 1.1, t * 0.7)) - 0.5) * (0.12 / kc)
           + (ruido(GIRO * q * 1.9 - vec2(t * 1.6, -t * 0.9)) - 0.5) * (0.05 / kc);
    }

    void main() {
      vec2 sp = gl_FragCoord.xy / uRes;
      // bajo la tierra (escena de la planta) no hace falta calcular el mar
      if (sp.y > uTierra) { gl_FragColor = vec4(uDeep, 1.0); return; }
      float asp = uRes.x / uRes.y;
      vec2 p = gl_FragCoord.xy / uRes.y;
      float t = uTime;

      // manchas de viento: zonas más rizadas y otras más lisas
      float manchas = ruido(p * 1.3 + vec2(t * 0.012, -t * 0.008)) * 0.65 + ruido(GIRO * p * 3.7 - t * 0.02) * 0.35;
      float rugos = 0.55 + 0.9 * manchas;

      float e = 0.0012 * uEsc;
      vec3 o = olas(p, t);
      float c0 = picado(p, t);
      vec2 pend = o.yz + vec2(picado(p + vec2(e, 0.0), t) - c0, picado(p + vec2(0.0, e), t) - c0) / e;
      float h = o.x + c0;
      vec3 N = normalize(vec3(-pend * rugos, 1.0));

      // cámara sobre el centro y sol cuyo reflejo cae en uSun
      vec3 cam = vec3(0.5 * asp, 0.5, 1.15);
      vec3 P = vec3(p, 0.0);
      vec3 V = normalize(cam - P);
      vec3 L = normalize(vec3(uSun * vec2(asp, 1.0) - cam.xy, cam.z));

      // agua: color profundo + luz que atraviesa las crestas + cara iluminada de cada ola
      float luzOla = dot(N, L);
      float cresta = clamp(h / (0.006 * uEsc), 0.0, 1.0);
      vec3 cuerpo = mix(uDeep, uMid, clamp(0.18 + manchas * 0.25 + sp.y * 0.18, 0.0, 1.0));
      cuerpo *= 0.55 + 0.9 * clamp((luzOla - L.z) * 4.0 + 0.45, 0.0, 1.6);
      cuerpo += uLight * 0.12 * pow(cresta, 2.0) * smoothstep(0.4, 0.9, luzOla);

      // reflejo del cielo
      vec3 R = reflect(-V, N);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
      vec3 cielo = mix(vec3(0.62, 0.78, 0.9), vec3(0.16, 0.36, 0.62), clamp(R.z, 0.0, 1.0));
      vec3 col = mix(cuerpo, cielo, clamp(F * 1.4, 0.0, 1.0));

      // el sol en el agua: halo amplio, resplandor y destellos
      float s = max(dot(R, L), 0.0);
      vec3 sol = vec3(1.0, 0.95, 0.84);
      col += sol * pow(s, 14.0) * 0.07 * uBrillo;
      col += sol * pow(s, 160.0) * 0.55 * uBrillo;
      float chispa = pow(s, 2200.0) * (0.5 + ruido(gl_FragCoord.xy * 0.7 + t * 9.0));
      col += sol * chispa * 12.0 * uBrillo;

      // tono y viñeta
      col = 1.0 - exp(-col * 1.35);
      float v = distance(sp, vec2(0.5));
      col *= 1.0 - 0.45 * v * v;
      gl_FragColor = vec4(col, 1.0);
    }`;

  A.crearAgua = function (canvas, opciones) {
    const cfg = Object.assign({
      deep: [0.008, 0.07, 0.15],
      mid: [0.03, 0.24, 0.38],
      light: [0.55, 0.9, 0.92],
      sun: [0.86, 0.92],
      escala: 1,          // tamaño de las olas (1 = mar visto desde unos 150 m)
      brillo: 1,
      res: 0.62
    }, opciones || {});

    let gl = null;
    try { gl = canvas.getContext('webgl', { antialias: false, alpha: false }) || canvas.getContext('experimental-webgl'); } catch (e) { gl = null; }
    const nulo = { ok: false, medir() {}, pintar() {}, tierra() {} };
    if (!gl) return nulo;

    const compilar = (tipo, src) => {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const vs = compilar(gl.VERTEX_SHADER, VERT), fs = compilar(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return nulo;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return nulo; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = {};
    ['uRes', 'uTime', 'uSun', 'uEsc', 'uBrillo', 'uTierra', 'uDeep', 'uMid', 'uLight'].forEach((n) => { u[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1f(u.uTierra, 2);
    gl.uniform3fv(u.uDeep, cfg.deep);
    gl.uniform3fv(u.uMid, cfg.mid);
    gl.uniform3fv(u.uLight, cfg.light);
    gl.uniform2fv(u.uSun, cfg.sun);
    gl.uniform1f(u.uBrillo, cfg.brillo);

    let antes = 0, media = 0, cuadros = 0;
    return (A.aguaActiva = {
      ok: true,
      medir() {
        const r = Math.min(window.devicePixelRatio || 1, 1.5) * cfg.res;
        canvas.width = Math.max(1, Math.round(canvas.clientWidth * r));
        canvas.height = Math.max(1, Math.round(canvas.clientHeight * r));
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(u.uRes, canvas.width, canvas.height);
        // en pantallas estrechas (móvil) el alto es grande: olas proporcionalmente más pequeñas
        const asp = canvas.clientWidth / Math.max(1, canvas.clientHeight);
        const esc = cfg.escala * (asp < 1 ? Math.max(0.55, asp) : 1);
        gl.uniform1f(u.uEsc, esc);
        // trenes de olas: dirección, número de onda y frecuencia (aguas profundas)
        const olas = [];
        let lam = 0.24 * esc;
        for (let i = 0; i < 7; i++) {
          const ang = 3.75 + Math.sin(i * 2.3) * 0.6, k = 6.2832 / lam;
          olas.push(Math.cos(ang), Math.sin(ang), k, Math.sqrt(0.035 * k));
          lam *= 0.66;
        }
        gl.uniform4fv(gl.getUniformLocation(prog, 'uOla'), olas);
      },
      // la planta tapa la parte de arriba: y (0 = abajo, 1 = arriba) desde la que no se dibuja el mar
      tierra(y) { gl.uniform1f(u.uTierra, y); },
      pintar(t) {
        // si el equipo no llega a ~40 cuadros por segundo, se baja la resolución del agua
        const ahora = performance.now();
        if (antes && ahora - antes < 250) {
          media = media ? media * 0.95 + (ahora - antes) * 0.05 : ahora - antes;
          if (++cuadros > 60 && media > 19 && cfg.res > 0.4) { cfg.res *= 0.8; cuadros = 0; media = 0; this.medir(); }
        }
        antes = ahora;
        gl.uniform1f(u.uTime, t);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    });
  };
})();
