/* Socios y fondeo (Etapa 4): integración del capital por socio, aumentos, aportes irrevocables,
   préstamos de accionistas (mutuos) y sus devoluciones. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;
  var G = window.Graficos;

  var TIPOS = [['integracion', 'Integración de capital'], ['aporte', 'Aporte irrevocable'], ['capitalizacion', 'Capitalización de aportes'],
    ['prestamo', 'Préstamo del accionista (mutuo)'], ['devolucion', 'Devolución de préstamo'], ['intereses', 'Intereses del préstamo']];
  function nombreTipo(t) { var x = TIPOS.filter(function (o) { return o[0] === t; })[0]; return x ? x[1] : t; }

  function D() { return window.Datos.estado.datos; }
  function nuevoId() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  window.AlertasFondeo = function (datos) {
    var r = C.resumenFondeo(datos.proyecto, datos.fondeo);
    var lista = [];
    if (r.total.aportes > 0) lista.push({ nivel: 'info', html: 'Aportes irrevocables sin capitalizar por ' + F.importe(r.total.aportes) + ': la DPPJ exige capitalizarlos en plazo; si no, pasan a pasivo. <a href="#/fondeo">Ver fondeo</a>' });
    return lista;
  };

  window.VistaFondeo = function (cont) {
    var d = D(), pr = d.proyecto;
    var r = C.resumenFondeo(pr, d.fondeo);
    var t = r.total;
    var html = '<div class="perfil-cab"><div><h1>Socios y fondeo</h1><p class="bajada" style="margin:4px 0 0">Lo que pusieron los accionistas: capital, aportes y préstamos.</p></div></div>' +
      '<div class="tablero"><div class="destacada ancho-6"><div class="rotulo">Capital a integrar</div><div class="grande">' + F.importe(t.pendiente) + '</div>' +
      '<div class="sub">De ' + F.importe(t.suscripto) + ' suscripto. Plazo: 16/10/2027.</div>' +
      '<div class="chips"><span class="chip">Integrado <b>' + F.importe(t.integrado) + '</b></span></div></div>' +
      '<div class="tarjeta ancho-6"><h2>Integración del capital</h2>' +
      G.anillo([
        { nombre: 'Integrado', valor: t.integrado, color: G.COLORES.oliva, texto: F.importe(t.integrado) },
        { nombre: 'A integrar', valor: Math.max(t.pendiente, 0), color: G.COLORES.celeste, texto: F.importe(t.pendiente) }
      ], { valor: (t.suscripto ? F.numero(t.integrado / t.suscripto * 100, 0) : 0) + '%', texto: 'integrado' }, { titulo: 'Integración del capital' }) + '</div></div>';

    html += '<div class="tarjeta"><h2>Por socio</h2><table><thead><tr><th>Socio</th><th class="num">Acciones</th><th class="num">Suscripto</th><th class="num">Integrado</th><th class="num">A integrar</th><th class="num">Aportes sin capitalizar</th><th class="num">Préstamos</th></tr></thead><tbody>' +
      r.filas.map(function (f) {
        return '<tr><td><b>' + App.escapar(f.nombre) + '</b></td><td class="num">' + F.numero(f.acciones, 0) + '</td><td class="num">' + F.importe(f.suscripto) + '</td><td class="num">' + F.importe(f.integrado) +
          '</td><td class="num">' + F.importe(f.pendiente) + '</td><td class="num">' + F.importe(f.aportes) + '</td><td class="num">' + F.importe(f.prestamos) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th>Total</th><th></th><th class="num">' + F.importe(t.suscripto) + '</th><th class="num">' + F.importe(t.integrado) + '</th><th class="num">' + F.importe(t.pendiente) +
      '</th><th class="num">' + F.importe(t.aportes) + '</th><th class="num">' + F.importe(t.prestamos) + '</th></tr></tfoot></table>' +
      '<p class="ayuda">Integración inicial: ' + F.importe(pr.capitalIntegradoInicial || 0) + ' (25% en la constitución), repartida por tenencia.</p></div>';

    html += '<div class="tarjeta"><h2>Registrar movimiento</h2><div class="campos">' +
      '<div class="campo"><label for="fo-socio">Socio *</label><select id="fo-socio">' + (pr.socios || []).map(function (s) { return '<option value="' + s.id + '">' + App.escapar(s.nombre) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="fo-tipo">Movimiento *</label><select id="fo-tipo">' + TIPOS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="fo-fecha">Fecha *</label><input id="fo-fecha" value="' + F.fecha(F.hoyISO()) + '" placeholder="dd/mm/aaaa"></div>' +
      '<div class="campo"><label for="fo-importe">Importe *</label><input id="fo-importe" class="numero" inputmode="decimal"></div>' +
      '<div class="campo"><label for="fo-medio">Medio</label><select id="fo-medio">' + F.MEDIOS_PAGO.map(function (m) { return '<option value="' + m[0] + '">' + m[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="fo-tasa">Tasa anual (préstamos, %)</label><input id="fo-tasa" class="numero" inputmode="decimal"></div>' +
      '<div class="campo"><label for="fo-obs">Observaciones</label><input id="fo-obs" placeholder="Acta, escritura, banco"></div>' +
      '</div><p class="ayuda" id="fo-ayuda"></p><div class="ayuda" id="fo-err" style="color:var(--rojo)"></div><p><button id="fo-agregar">Registrar</button></p></div>';

    var movs = d.fondeo.slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    html += '<div class="tarjeta"><h2>Movimientos</h2>' + (movs.length ? '<table><thead><tr><th>Fecha</th><th>Socio</th><th>Movimiento</th><th>Medio</th><th class="num">Importe</th><th></th></tr></thead><tbody>' + movs.map(function (m) {
      var s = (pr.socios || []).filter(function (x) { return x.id === m.socioId; })[0] || { nombre: '?' };
      return '<tr><td>' + F.fecha(m.fecha) + '</td><td>' + App.escapar(s.nombre) + '</td><td>' + nombreTipo(m.tipo) + (m.tasa ? ' (' + F.porcentaje(m.tasa) + ' anual)' : '') + (m.observaciones ? '<br><small>' + App.escapar(m.observaciones) + '</small>' : '') +
        '</td><td>' + F.medioPago(m.medio) + '</td><td class="num">' + F.importe(m.importe) + '</td><td class="num"><button class="chico peligro" data-quitar="' + m.id + '">Quitar</button></td></tr>';
    }).join('') + '</tbody></table>' : '<p class="bajada" style="margin:0">Todavía no hay movimientos.</p>') + '</div>';
    cont.innerHTML = html;

    var $ = function (x) { return document.getElementById('fo-' + x); };
    var AYUDA = {
      prestamo: 'El mutuo paga Sellos (alícuota en Parámetros) y sus intereses llevan retención de Ganancias. Los intereses de vinculadas tienen tope de deducción.',
      intereses: 'Llevan retención de Ganancias al pagarse o acreditarse.',
      aporte: 'La DPPJ exige capitalizarlo en el plazo previsto; si no, se reclasifica como pasivo.',
      devolucion: 'Ojo: si la sociedad le entrega fondos al accionista sin préstamo previo, la ley presume dividendos.'
    };
    function ayuda() { $('ayuda').textContent = AYUDA[$('tipo').value] || ''; }
    $('tipo').onchange = ayuda; ayuda();
    $('agregar').onclick = function () {
      var m = { id: nuevoId(), socioId: $('socio').value, tipo: $('tipo').value, fecha: F.leerFecha($('fecha').value.trim()), importe: F.leerNumero($('importe').value),
        medio: $('medio').value, tasa: $('tasa').value.trim() ? F.leerNumero($('tasa').value) : null, observaciones: $('obs').value.trim() };
      var err = [];
      if (!m.fecha) err.push('Fecha inválida (dd/mm/aaaa).');
      if (!(m.importe > 0)) err.push('El importe tiene que ser mayor que cero.');
      if (m.tipo === 'integracion') {
        var f = r.filas.filter(function (x) { return x.socioId === m.socioId; })[0];
        if (f && m.importe > f.pendiente + 0.005) err.push('Supera lo que le falta integrar a este socio (' + F.importe(f.pendiente) + ').');
      }
      if (err.length) { $('err').innerHTML = err.map(App.escapar).join('<br>'); return; }
      d.fondeo.push(m);
      window.Datos.cambio();
      App.toast('Movimiento registrado (falta guardar)');
      window.VistaFondeo(cont);
    };
    cont.querySelectorAll('[data-quitar]').forEach(function (b) {
      b.onclick = function () {
        App.preguntar('Quitar movimiento', '<p>¿Quito este movimiento? Queda en el último backup hasta que guardes.</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }]).then(function (ok) {
          if (!ok) return;
          d.fondeo = d.fondeo.filter(function (x) { return x.id !== b.getAttribute('data-quitar'); });
          window.Datos.cambio();
          window.VistaFondeo(cont);
        });
      };
    });
  };
})();
