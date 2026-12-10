/* =========================================================
   Austral · interfaz del login (formulario)
   ========================================================= */
(function () {
  'use strict';
  const A = (window.Austral = window.Austral || {});

  /* ---------- Mostrar / ocultar contraseña ---------- */
  document.querySelectorAll('[data-ojo]').forEach((b) => {
    const input = document.getElementById(b.dataset.ojo);
    b.addEventListener('click', () => {
      const ver = input.type === 'password';
      input.type = ver ? 'text' : 'password';
      b.classList.toggle('activo', ver);
      b.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
      input.focus();
    });
  });

  /* ---------- Selector de escena: clásica (2D) o 3D ---------- */
  // La elección se guarda en el navegador y vale para ambos portales.
  document.querySelectorAll('.vista [data-escena]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.escena === A.escenaModo));
    b.addEventListener('click', () => {
      if (b.dataset.escena === A.escenaModo) return;
      try { localStorage.setItem('austral-escena', b.dataset.escena); } catch (e) { /* sin almacenamiento: solo esta vez */ }
      const url = new URL(location.href);
      url.searchParams.delete('escena');
      if (b.dataset.escena === '3d') url.searchParams.set('escena', '3d');
      location.replace(url);
    });
  });
  A.marcarEscena = (modo) => document.querySelectorAll('.vista [data-escena]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.escena === modo)));

  /* ---------- El panorama sigue al mouse ---------- */
  // A.puntero va de -1 a 1 (suavizado). La escena clásica inclina el lienzo como un dron que gira;
  // la escena 3D mueve la cámara con él (ver js/3d/base.js).
  A.puntero = { x: 0, y: 0 };
  const conMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lienzo = document.querySelector('.panorama__lienzo');
  if (conMouse && !quieto) {
    let ox = 0, oy = 0, activo = false;
    const mover = () => {
      const p = A.puntero;
      p.x += (ox - p.x) * 0.05;
      p.y += (oy - p.y) * 0.05;
      if (lienzo && !document.body.classList.contains('modo-3d')) {
        lienzo.style.transform = 'perspective(1600px) rotateX(' + (p.y * 2.2).toFixed(3) + 'deg) rotateY(' + (-p.x * 2.6).toFixed(3) + 'deg) ' +
          'translate3d(' + (-p.x * 16).toFixed(2) + 'px,' + (-p.y * 11).toFixed(2) + 'px,0) scale(1.07)';
      }
      activo = Math.abs(ox - p.x) + Math.abs(oy - p.y) > 0.0005;
      if (activo) requestAnimationFrame(mover);
    };
    const despertar = () => { if (!activo) { activo = true; requestAnimationFrame(mover); } };
    window.addEventListener('pointermove', (e) => { ox = (e.clientX / window.innerWidth) * 2 - 1; oy = (e.clientY / window.innerHeight) * 2 - 1; despertar(); }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { ox = oy = 0; despertar(); });
    if (lienzo) lienzo.style.transform = 'scale(1.07)';
  }

  /* ---------- Validación y envío (prototipo) ---------- */
  const form = document.getElementById('form-login');
  if (form) {
    const aviso = form.querySelector('.aviso');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let primero = null;
      form.querySelectorAll('[required]').forEach((inp) => {
        const campo = inp.closest('.campo');
        const vacio = !inp.value.trim();
        campo.classList.toggle('tiene-error', vacio);
        campo.querySelector('.campo__error').textContent = vacio ? inp.dataset.msg : '';
        if (vacio && !primero) primero = inp;
      });
      if (primero) { primero.focus(); return; }
      const boton = form.querySelector('.boton');
      boton.classList.add('cargando');
      boton.disabled = true;
      aviso.hidden = true;
      setTimeout(() => {
        boton.classList.remove('cargando');
        boton.disabled = false;
        aviso.textContent = 'Prototipo de diseño: aquí se conecta la autenticación del sistema actual.';
        aviso.hidden = false;
      }, 1400);
    });
    form.addEventListener('input', (e) => {
      const campo = e.target.closest('.campo');
      if (campo && e.target.value.trim()) {
        campo.classList.remove('tiene-error');
        campo.querySelector('.campo__error').textContent = '';
      }
    });
  }
})();
