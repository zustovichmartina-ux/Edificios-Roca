/* Gráficos sin librerías: anillo de partes de un total y barra de avance.
   Colores validados (dataviz, modo claro sobre blanco): verde = cobrado / vendido,
   celeste = lo que falta / disponible, rojo = vencido (estado, siempre con texto). */
(function () {
  'use strict';

  var COLORES = { oliva: '#1f7a50', celeste: '#4a9bc9', rojo: '#c8432f', pista: '#e6ede9' };

  function esc(s) { return window.App ? App.escapar(s) : String(s); }

  /* segmentos: [{ nombre, valor, color, texto (cifra formateada), detalle }]
     centro: { valor, texto }. Devuelve HTML: anillo + leyenda con las cifras (la leyenda
     funciona como tabla: el color nunca es la única forma de leer el dato). */
  function anillo(segmentos, centro, opciones) {
    opciones = opciones || {};
    var total = segmentos.reduce(function (s, x) { return s + Math.max(0, x.valor || 0); }, 0);
    var visibles = segmentos.filter(function (x) { return x.valor > 0; }).length;
    var R = 15.915, ancho = opciones.ancho || 3.4, hueco = visibles > 1 ? 0.9 : 0;
    var acum = 0;
    var arcos = total > 0 ? segmentos.map(function (x) {
      if (!(x.valor > 0)) return '';
      var largo = x.valor / total * 100;
      var visible = Math.max(largo - hueco, 0.01);
      var pct = Math.round(x.valor / total * 1000) / 10;
      var tip = x.nombre + ': ' + (x.texto || x.valor) + ' (' + String(pct).replace('.', ',') + '%)';
      var arco = '<circle class="segmento" cx="18" cy="18" r="' + R + '" fill="none" stroke="' + x.color + '" stroke-width="' + ancho +
        '" stroke-dasharray="' + visible.toFixed(3) + ' ' + (100 - visible).toFixed(3) + '" stroke-dashoffset="' + (-acum - hueco / 2).toFixed(3) + '" data-tip="' + esc(tip) + '"></circle>';
      acum += largo;
      return arco;
    }).join('') : '';
    var svg = '<svg viewBox="0 0 36 36" role="img" aria-label="' + esc(opciones.titulo || '') + '">' +
      '<circle cx="18" cy="18" r="' + R + '" fill="none" stroke="' + COLORES.pista + '" stroke-width="' + ancho + '"></circle>' + arcos + '</svg>';
    var leyenda = '<ul class="leyenda">' + segmentos.map(function (x) {
      var pct = total > 0 ? Math.round(x.valor / total * 1000) / 10 : 0;
      return '<li><i style="background:' + x.color + '"></i><span>' + esc(x.nombre) + ' · ' + String(pct).replace('.', ',') + '%</span><b>' + esc(x.texto || '') + '</b>' +
        (x.detalle ? '<small>' + esc(x.detalle) + '</small>' : '') + '</li>';
    }).join('') + '</ul>';
    return '<div class="anillo-caja"><div class="anillo">' + svg + '<div class="centro"><b>' + esc(centro.valor) + '</b><span>' + esc(centro.texto || '') + '</span></div></div>' + leyenda + '</div>';
  }

  /* Barra de avance en partes: [{ valor, color, tip }] sobre un total. */
  function barra(partes, total) {
    if (!(total > 0)) return '<div class="barra-avance"></div>';
    return '<div class="barra-avance">' + partes.filter(function (p) { return p.valor > 0; }).map(function (p) {
      return '<i style="width:' + (p.valor / total * 100).toFixed(2) + '%;background:' + p.color + '"' + (p.tip ? ' data-tip="' + esc(p.tip) + '"' : '') + '></i>';
    }).join('') + '</div>';
  }

  // Un solo globito para todos los gráficos: sigue al mouse sobre cualquier [data-tip].
  var tip = null;
  document.addEventListener('mousemove', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-tip]');
    if (!tip) { tip = document.createElement('div'); tip.className = 'tooltip'; document.body.appendChild(tip); }
    if (!el) { tip.style.display = 'none'; return; }
    tip.textContent = el.getAttribute('data-tip');
    tip.style.display = 'block';
    var x = Math.min(ev.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px';
    tip.style.top = (ev.clientY + 16) + 'px';
  });

  window.Graficos = { anillo: anillo, barra: barra, COLORES: COLORES };
})();
