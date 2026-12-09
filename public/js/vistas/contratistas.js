/* Contratistas (R8, Etapa 3): legajo (IERIC, ART con no repetición, seguros, contrato de obra) y
   control mensual de documentación. Si falta un ítem del mes del certificado, el pago queda
   retenido y Compras pide confirmación para pagar igual. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  // Art. 30 LCT y Ley 22.250 (docs/estructura-negocio.md, 6.2)
  var ITEMS = [['f931', 'F.931 con acuse y VEP pagado'], ['nomina', 'Nómina del personal en obra'], ['recibos', 'Recibos de sueldo firmados'],
    ['fondoCese', 'Depósitos del Fondo de Cese'], ['art', 'ART al día con no repetición'], ['ieric', 'IERIC al día']];
  var ITEMS_MONOTRIBUTO = [['seguroAP', 'Seguro de accidentes personales con no repetición']];

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function itemsDe(p) { return p.condicionIVA === 'Monotributo' ? ITEMS_MONOTRIBUTO : ITEMS; }
  function mesAnterior(iso) { return C.sumarMeses(iso.slice(0, 7) + '-01', -1).slice(0, 7); }
  function contratistas() { return D().proveedores.filter(function (p) { return p.esContratista; }).sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); }); }

  window.ControlContratista = function (proveedorId, mes) {
    var p = porId(D().proveedores, proveedorId);
    if (!p || !p.esContratista) return null;
    return C.controlCompleto(itemsDe(p), (p.controles || {})[mes]);
  };

  function vencimientosLegajo(p) {
    var l = p.legajo || {}, v = [];
    if (l.art && l.art.vencimiento) v.push(['ART', l.art.vencimiento]);
    if (l.ieric && l.ieric.vencimiento) v.push(['IERIC', l.ieric.vencimiento]);
    if (l.seguroVida && l.seguroVida.vencimiento) v.push(['Seguro de vida', l.seguroVida.vencimiento]);
    if (l.seguroAP && l.seguroAP.vencimiento) v.push(['Seguro de accidentes personales', l.seguroAP.vencimiento]);
    return v;
  }
  window.VencimientosContratistas = function () {
    var out = [];
    contratistas().forEach(function (p) { vencimientosLegajo(p).forEach(function (v) { out.push({ descripcion: v[0] + ' de ' + p.nombre, fecha: v[1], href: '#/contratistas/' + p.id }); }); });
    return out;
  };

  window.AlertasContratistas = function (datos) {
    var lista = [], hoy = F.hoyISO(), mes = mesAnterior(hoy);
    contratistas().forEach(function (p) {
      var activo = datos.comprobantes.some(function (c) { return c.proveedorId === p.id && c.fecha >= C.sumarMeses(hoy, -3); });
      if (activo) {
        var r = window.ControlContratista(p.id, mes);
        if (r && !r.completo) lista.push({ nivel: 'ambar', html: App.escapar(p.nombre) + ': falta documentación de ' + F.periodo(mes) + ' (' + r.faltan.length + ' ítem' + (r.faltan.length === 1 ? '' : 's') + '). <a href="#/contratistas/' + p.id + '">Ver legajo</a>' });
      }
      vencimientosLegajo(p).forEach(function (v) {
        var dias = F.diasHasta(v[1]);
        if (dias <= 30) lista.push({ nivel: dias < 0 ? 'roja' : 'ambar', html: v[0] + ' de ' + App.escapar(p.nombre) + (dias < 0 ? ' vencido el ' : ' vence el ') + F.fecha(v[1]) + '.' });
      });
    });
    return lista;
  };

  /* ================= Lista ================= */

  function lista(cont) {
    var hoy = F.hoyISO(), mes = mesAnterior(hoy);
    var cs = contratistas();
    var html = '<div class="perfil-cab"><div><h1>Contratistas</h1><p class="bajada" style="margin:4px 0 0">Legajo y documentación mensual de cada contratista. Si falta algo del mes, el pago del certificado queda retenido.</p></div>' +
      '<div class="acciones"><a class="boton secundario" href="#/proveedores">Marcar un proveedor como contratista</a></div></div>';
    if (D().parametros && !cs.length) {
      cont.innerHTML = html + '<div class="tarjeta"><p class="bajada" style="margin:0">Todavía no hay contratistas. En Proveedores, editá uno y tildá "Es contratista". La modalidad de obra es la definición pendiente 1.</p></div>';
      return;
    }
    html += '<div class="clientes">' + cs.map(function (p) {
      var r = window.ControlContratista(p.id, mes);
      var hechos = itemsDe(p).length - r.faltan.length;
      var vs = vencimientosLegajo(p).filter(function (v) { return F.diasHasta(v[1]) <= 30; });
      return '<a class="cliente" href="#/contratistas/' + encodeURIComponent(p.id) + '"><div class="avatar">' + App.escapar(p.nombre.slice(0, 2).toUpperCase()) + '</div>' +
        '<div><div class="nombre">' + App.escapar(p.nombre) + '</div><div class="detalle">' + App.escapar(p.rubro || 'Sin rubro') + (vs.length ? ' · <span class="etiqueta roja">' + vs.map(function (v) { return v[0]; }).join(', ') + ' por vencer</span>' : '') + '</div></div>' +
        window.Graficos.barra([{ valor: hechos, color: window.Graficos.COLORES.oliva, tip: hechos + ' presentados' }], itemsDe(p).length) +
        '<div class="numeros"><span>Documentación de ' + F.periodo(mes) + '</span><span><b>' + hechos + ' de ' + itemsDe(p).length + '</b>' + (r.completo ? ' <span class="etiqueta ok">completa</span>' : '') + '</span></div></a>';
    }).join('') + '</div>';
    cont.innerHTML = html;
  }

  /* ================= Legajo ================= */

  function legajo(cont, id) {
    var d = D();
    var p = porId(d.proveedores, id);
    if (!p) { App.ir('contratistas'); return; }
    p.legajo = p.legajo || {};
    p.controles = p.controles || {};
    var l = p.legajo, its = itemsDe(p), hoy = F.hoyISO();
    var meses = [];
    for (var i = 0; i < 6; i++) meses.push(C.sumarMeses(hoy.slice(0, 7) + '-01', -i).slice(0, 7));
    function val(o, k) { return o && o[k] != null ? o[k] : ''; }
    function inp(id, v, extra) { return '<input id="lg-' + id + '" value="' + App.escapar(v) + '"' + (extra || '') + '>'; }
    function campo(id, et, ctl, ayuda) { return '<div class="campo"><label for="lg-' + id + '">' + et + '</label>' + ctl + (ayuda ? '<div class="ayuda">' + ayuda + '</div>' : '') + '</div>'; }
    var mono = p.condicionIVA === 'Monotributo';
    var sellos = l.contratoObra && typeof l.contratoObra.monto === 'number' ? C.sellosDelMes(C.mesDe(l.contratoObra.fecha), { proveedores: [p], contratos: [], fondeo: [] }, d.parametros).lineas[0] : null;

    var html = '<p style="margin:0 0 14px"><a href="#/contratistas">← Contratistas</a></p>' +
      '<div class="perfil-cab"><div class="avatar">' + App.escapar(p.nombre.slice(0, 2).toUpperCase()) + '</div><div><h1>' + App.escapar(p.nombre) + '</h1>' +
      '<div class="bajada" style="margin:2px 0 0">' + App.escapar(p.rubro || '') + (p.cuit ? ', CUIT ' + F.cuit(p.cuit) : '') + (mono ? ', monotributista' : '') + '</div></div></div>' +
      (mono ? '<div class="aviso">Monotributista: no puede tener ART, solo seguro de accidentes personales. Su factura C no da crédito fiscal. Conviene limitarlo a trabajos puntuales.</div>' : '');

    html += '<div class="tarjeta"><h2>Documentación mensual</h2><div style="overflow-x:auto"><table class="sin-fichas"><thead><tr><th>Ítem</th>' + meses.map(function (m) { return '<th class="num" style="text-align:center">' + F.periodo(m) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      its.map(function (it) {
        return '<tr><td>' + it[1] + '</td>' + meses.map(function (m) {
          var ok = (p.controles[m] || {})[it[0]];
          return '<td style="text-align:center"><input type="checkbox" data-mes="' + m + '" data-item="' + it[0] + '"' + (ok ? ' checked' : '') + ' aria-label="' + it[1] + ' ' + F.periodo(m) + '" style="width:20px;height:20px;accent-color:var(--oliva)"></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody><tfoot><tr><th>Estado</th>' + meses.map(function (m) {
        var r = C.controlCompleto(its, p.controles[m]);
        return '<th style="text-align:center">' + (r.completo ? '<span class="etiqueta ok">completa</span>' : '<span class="etiqueta pendiente">faltan ' + r.faltan.length + '</span>') + '</th>';
      }).join('') + '</tr></tfoot></table></div>' +
      '<p class="ayuda">Se tilda lo que el contratista presentó. El mes es el del certificado o la factura: si está incompleto, el pago pide confirmación.</p></div>';

    html += '<div class="tarjeta"><h2>Legajo</h2><div class="campos">' +
      (mono ? campo('apCompania', 'Seguro de accidentes personales: compañía', inp('apCompania', val(l.seguroAP, 'compania'))) +
        campo('apVto', 'Vencimiento', inp('apVto', F.fecha(val(l.seguroAP, 'vencimiento')), ' placeholder="dd/mm/aaaa"')) :
        campo('artCompania', 'ART: compañía', inp('artCompania', val(l.art, 'compania'))) +
        campo('artVto', 'ART: vencimiento', inp('artVto', F.fecha(val(l.art, 'vencimiento')), ' placeholder="dd/mm/aaaa"')) +
        campo('artNoRep', 'Cláusula de no repetición', '<select id="lg-artNoRep"><option value="no">No presentada</option><option value="si"' + (l.art && l.art.noRepeticion ? ' selected' : '') + '>Presentada a favor de la sociedad</option></select>') +
        campo('iericNro', 'IERIC: número', inp('iericNro', val(l.ieric, 'numero'))) +
        campo('iericVto', 'IERIC: vencimiento', inp('iericVto', F.fecha(val(l.ieric, 'vencimiento')), ' placeholder="dd/mm/aaaa"')) +
        campo('vidaCompania', 'Seguro de vida obligatorio: compañía', inp('vidaCompania', val(l.seguroVida, 'compania'))) +
        campo('vidaVto', 'Seguro de vida: vencimiento', inp('vidaVto', F.fecha(val(l.seguroVida, 'vencimiento')), ' placeholder="dd/mm/aaaa"'))) +
      campo('coFecha', 'Contrato de obra: fecha', inp('coFecha', F.fecha(val(l.contratoObra, 'fecha')), ' placeholder="dd/mm/aaaa"')) +
      campo('coMonto', 'Contrato de obra: monto', inp('coMonto', l.contratoObra && l.contratoObra.monto != null ? F.numero(l.contratoObra.monto, 2) : '', ' class="numero" inputmode="decimal"'),
        sellos ? (sellos.faltaAlicuota ? 'Paga Sellos: alícuota a completar en Parámetros.' : 'Sellos: ' + F.importe(sellos.impuesto) + ', a cargo de la sociedad ' + F.importe(sellos.aCargoSociedad) + '.') : 'El contrato de obra paga Sellos.') +
      campo('coDesc', 'Contrato de obra: alcance', inp('coDesc', val(l.contratoObra, 'descripcion'))) +
      '</div><div class="ayuda" id="lg-err" style="color:var(--rojo);margin-top:10px"></div><p style="margin-top:14px"><button id="lg-guardar">Guardar legajo</button></p></div>';

    var comps = d.comprobantes.filter(function (c) { return c.proveedorId === id && c.clase !== 'nc'; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    html += '<div class="tarjeta"><h2>Certificados y facturas</h2>' + (comps.length ? '<table><thead><tr><th>Fecha</th><th>Comprobante</th><th class="num">Total</th><th>Documentación del mes</th><th>Pago</th></tr></thead><tbody>' + comps.map(function (c) {
      var r = window.ControlContratista(id, C.mesDe(c.fecha));
      var pagos = d.pagos.filter(function (x) { return x.comprobanteId === c.id; });
      var forzado = pagos.some(function (x) { return x.pagadoConDocIncompleta; });
      return '<tr><td>' + F.fecha(c.fecha) + '</td><td><a href="#/compras">' + c.letra + ' ' + App.escapar(c.numero || '') + '</a></td><td class="num">' + F.importe(C.imputacionCompra(c).total) + '</td><td>' +
        (r.completo ? '<span class="etiqueta ok">completa</span>' : '<span class="etiqueta pendiente">retenido: faltan ' + r.faltan.length + '</span>') + '</td><td>' +
        (pagos.length ? (forzado ? '<span class="etiqueta roja">pagado sin documentación</span>' : 'con ' + pagos.length + ' pago' + (pagos.length === 1 ? '' : 's')) : 'sin pagos') + '</td></tr>';
    }).join('') + '</tbody></table>' : '<p class="bajada" style="margin:0">Todavía no hay comprobantes de este contratista. Se cargan en <a href="#/compras">Compras y pagos</a>.</p>') + '</div>';

    cont.innerHTML = html;
    cont.querySelectorAll('[data-mes]').forEach(function (el) {
      el.onchange = function () {
        var m = el.getAttribute('data-mes');
        p.controles[m] = p.controles[m] || {};
        p.controles[m][el.getAttribute('data-item')] = el.checked;
        window.Datos.cambio();
        legajo(cont, id);
      };
    });
    document.getElementById('lg-guardar').onclick = function () {
      var $ = function (x) { var e = document.getElementById('lg-' + x); return e ? e.value.trim() : ''; };
      var err = [];
      function fecha(x, nombre) { var t = $(x); if (!t) return null; var f = F.leerFecha(t); if (!f) err.push(nombre + ': fecha inválida (dd/mm/aaaa).'); return f; }
      var nuevo = {};
      if (mono) nuevo.seguroAP = { compania: $('apCompania'), vencimiento: fecha('apVto', 'Seguro de accidentes personales'), noRepeticion: true };
      else {
        nuevo.art = { compania: $('artCompania'), vencimiento: fecha('artVto', 'ART'), noRepeticion: $('artNoRep') === 'si' };
        nuevo.ieric = { numero: $('iericNro'), vencimiento: fecha('iericVto', 'IERIC') };
        nuevo.seguroVida = { compania: $('vidaCompania'), vencimiento: fecha('vidaVto', 'Seguro de vida') };
      }
      var monto = $('coMonto') ? F.leerNumero($('coMonto')) : null;
      if ($('coMonto') && monto === null) err.push('Monto del contrato de obra inválido.');
      nuevo.contratoObra = { fecha: fecha('coFecha', 'Contrato de obra'), monto: monto, descripcion: $('coDesc') };
      if (nuevo.contratoObra.monto != null && !nuevo.contratoObra.fecha) err.push('Falta la fecha del contrato de obra (define el mes de Sellos).');
      if (err.length) { document.getElementById('lg-err').innerHTML = err.map(App.escapar).join('<br>'); return; }
      p.legajo = nuevo;
      window.Datos.cambio();
      App.toast('Legajo actualizado (falta guardar)');
      legajo(cont, id);
    };
  }

  window.VistaContratistas = function (cont, id) { if (id) legajo(cont, id); else lista(cont); };
})();
