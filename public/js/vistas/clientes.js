/* Clientes: lista con el avance de pago de cada uno y perfil con toda su información
   (datos, contratos, cuotas, cobros y facturas) y la torta de cuánto pagó y cuánto falta. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;
  var G = window.Graficos;

  var CONDICION = { RI: 'Responsable inscripto', Monotributo: 'Monotributista', Exento: 'Exento', CF: 'Consumidor final' };
  var MODALIDAD = { contado: 'Contado', cuotas: 'Anticipo + cuotas', financiacion: 'Financiación propia' };

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function esc(s) { return App.escapar(s); }
  function iniciales(nombre) {
    var p = String(nombre || '?').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ ]/g, ' ').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
  }
  function importeCorto(n) {
    var a = Math.abs(n);
    if (a >= 1e6) return '$ ' + F.numero(n / 1e6, a >= 1e8 ? 0 : 1).replace(/,0$/, '') + ' M';
    if (a >= 1e3) return '$ ' + F.numero(n / 1e3, 0) + ' mil';
    return F.importe(n);
  }
  function pct(n) { return F.numero(n, n > 0 && n < 10 ? 1 : 0).replace(/,0$/, '') + '%'; }
  function nombreCuota(q, k) { return q.nro === 0 ? (k.modalidad === 'contado' ? 'Pago único' : 'Anticipo') : 'Cuota ' + q.nro; }
  function contratosDe(id) { return D().contratos.filter(function (k) { return k.compradorId === id; }); }
  function unidadesDe(id) {
    return contratosDe(id).filter(function (k) { return !k.anulado; }).map(function (k) { var u = porId(D().unidades, k.unidadId); return u ? u.codigo : '?'; });
  }

  function segmentos(r) {
    return [
      { nombre: 'Cobrado', valor: r.cobrado, color: G.COLORES.oliva, texto: F.importe(r.cobrado) },
      { nombre: 'Vencido sin cobrar', valor: r.vencido, color: G.COLORES.rojo, texto: F.importe(r.vencido), detalle: r.cuotasVencidas ? r.cuotasVencidas + ' cuota' + (r.cuotasVencidas === 1 ? '' : 's') : '' },
      { nombre: 'A vencer', valor: r.aVencer, color: G.COLORES.celeste, texto: F.importe(r.aVencer) }
    ];
  }

  /* ================= Lista ================= */

  var buscar = '';

  function lista(cont) {
    var d = D(), hoy = F.hoyISO();
    var filas = d.compradores.map(function (c) { return { c: c, r: C.resumenComprador(c.id, d, hoy), u: unidadesDe(c.id) }; })
      .sort(function (a, b) { return b.r.vencido - a.r.vencido || a.c.nombre.localeCompare(b.c.nombre, 'es'); });
    var html = '<div class="perfil-cab"><div><h1>Clientes</h1><p class="bajada" style="margin:4px 0 0">Cuánto pagó y cuánto le falta a cada comprador. Tocá uno para ver su perfil.</p></div>' +
      '<div class="acciones"><a class="boton secundario" href="#/compradores" style="text-decoration:none">Cargar o editar compradores</a></div></div>';
    if (!filas.length) {
      cont.innerHTML = html + '<div class="tarjeta"><p class="bajada" style="margin:0 0 12px">Todavía no hay compradores cargados.</p><a class="boton" href="#/compradores" style="text-decoration:none">Cargar el primero</a></div>';
      return;
    }
    html += '<div class="campo" style="max-width:360px;margin-bottom:16px"><label for="cl-buscar">Buscar</label><input id="cl-buscar" placeholder="Nombre, CUIT o unidad" value="' + esc(buscar) + '"></div>' +
      '<div class="clientes" id="cl-lista"></div>';
    cont.innerHTML = html;

    function pintar() {
      var t = buscar.toLowerCase();
      var vis = filas.filter(function (x) {
        return !t || x.c.nombre.toLowerCase().indexOf(t) >= 0 || String(x.c.cuit || '').indexOf(t.replace(/\D/g, '') || '§') >= 0 ||
          x.u.join(' ').toLowerCase().indexOf(t) >= 0;
      });
      document.getElementById('cl-lista').innerHTML = vis.length ? vis.map(function (x) {
        var r = x.r;
        var sub = x.u.length ? 'Unidad ' + x.u.join(', ') : 'Sin contrato vigente';
        return '<a class="cliente" href="#/clientes/' + encodeURIComponent(x.c.id) + '">' +
          '<div class="avatar">' + esc(iniciales(x.c.nombre)) + '</div>' +
          '<div><div class="nombre">' + esc(x.c.nombre) + '</div><div class="detalle">' + esc(sub) +
          (r.vencido > 0 ? ' · <span class="etiqueta roja">' + importeCorto(r.vencido) + ' vencido</span>' : '') + '</div></div>' +
          (r.precio > 0 ? G.barra([
            { valor: r.cobrado, color: G.COLORES.oliva, tip: 'Cobrado ' + F.importe(r.cobrado) },
            { valor: r.vencido, color: G.COLORES.rojo, tip: 'Vencido ' + F.importe(r.vencido) },
            { valor: r.aVencer, color: G.COLORES.celeste, tip: 'A vencer ' + F.importe(r.aVencer) }], r.precio) +
            '<div class="numeros"><span>Pagó <b>' + pct(r.pctCobrado) + '</b></span><span>Falta <b>' + importeCorto(r.vencido + r.aVencer) + '</b></span></div>' : '') +
          '</a>';
      }).join('') : '<p class="bajada">No hay clientes que coincidan.</p>';
    }
    pintar();
    document.getElementById('cl-buscar').addEventListener('input', function (ev) { buscar = ev.target.value; pintar(); });
  }

  /* ================= Perfil ================= */

  function perfil(cont, id) {
    var d = D(), hoy = F.hoyISO();
    var c = porId(d.compradores, id);
    if (!c) { App.ir('clientes'); return; }
    var r = C.resumenComprador(id, d, hoy);
    var ks = contratosDe(id);
    var tel = String(c.telefono || '').replace(/\D/g, '');

    var html = '<p style="margin:0 0 14px"><a href="#/clientes">← Clientes</a></p>' +
      '<div class="perfil-cab"><div class="avatar">' + esc(iniciales(c.nombre)) + '</div><div><h1>' + esc(c.nombre) + '</h1>' +
      '<div class="bajada" style="margin:2px 0 0">' + esc(CONDICION[c.condicionIVA] || c.condicionIVA || '') + (c.cuit ? ', CUIT ' + F.cuit(c.cuit) : '') + '</div></div>' +
      '<div class="acciones">' +
      (c.email ? '<a class="boton secundario" style="text-decoration:none" href="mailto:' + encodeURIComponent(c.email) + '">Escribir un mail</a>' : '') +
      (tel ? '<a class="boton secundario" style="text-decoration:none" href="tel:' + tel + '">Llamar</a>' : '') +
      (r.proxima || r.cuotasVencidas ? '<a class="boton" style="text-decoration:none" href="#/cobranzas">Ir a cobranzas</a>' : '') +
      '</div></div>';

    // Torta y cifras
    if (r.precio > 0) {
      html += '<div class="tablero">' +
        '<div class="tarjeta ancho-7"><h2>Cuánto pagó y cuánto falta</h2>' +
        G.anillo(segmentos(r), { valor: pct(r.pctCobrado), texto: 'pagado' }, { titulo: 'Avance de pago de ' + c.nombre }) +
        '<p class="ayuda" style="margin-top:14px">A valores del boleto, sin ajuste CAC ni IVA, para que las partes sumen el precio.</p></div>' +
        '<div class="ancho-5" style="display:grid;gap:16px">' +
        '<div class="destacada"><div class="rotulo">Precio total</div><div class="grande">' + F.importe(r.precio) + '</div>' +
        '<div class="sub">' + r.contratos + ' contrato' + (r.contratos === 1 ? '' : 's') + ' vigente' + (r.contratos === 1 ? '' : 's') + '</div>' +
        '<div class="chips"><span class="chip">Cobrado con ajuste e IVA <b>' + F.importe(r.cobradoReal) + '</b></span></div></div>' +
        '<div class="kpi' + (r.vencido > 0 ? ' alerta' : '') + '"><span class="rotulo">Vencido sin cobrar</span><span class="valor">' + F.importe(r.vencido) + '</span>' +
        '<span class="pie">' + (r.cuotasVencidas ? r.cuotasVencidas + ' cuota' + (r.cuotasVencidas === 1 ? '' : 's') + ' atrasada' + (r.cuotasVencidas === 1 ? '' : 's') : 'Está al día') + '</span></div>' +
        '<div class="kpi"><span class="rotulo">Próxima cuota</span><span class="valor">' + (r.proxima ? F.importe(r.proxima.importeBase) : '—') + '</span>' +
        '<span class="pie">' + (r.proxima ? 'Vence el ' + F.fecha(r.proxima.vencimiento) + ', más ajuste CAC' : 'No quedan cuotas por vencer') + '</span></div>' +
        '</div></div>';
    } else if (r.enDolares) {
      html += '<div class="aviso">Sus contratos son en dólares: el avance en pesos se ve en Cobranzas.</div>';
    } else {
      html += '<div class="tarjeta"><p class="bajada" style="margin:0">No tiene contratos vigentes. Se cargan en <a href="#/contratos">Contratos y cuotas</a>.</p></div>';
    }

    // Contratos con su línea de cuotas
    ks.forEach(function (k) {
      var u = porId(d.unidades, k.unidadId) || { codigo: '?' };
      var cuotas = d.cuotas.filter(function (q) { return q.contratoId === k.id; }).sort(function (a, b) { return a.nro - b.nro; });
      var estado = k.anulado ? '<span class="etiqueta roja">anulado</span>' : '<span class="etiqueta celeste">' + C.estadoUnidad(u, [k]) + '</span>';
      html += '<div class="tarjeta"><h2>Unidad ' + esc(u.codigo) + ' ' + estado + '</h2>' +
        '<dl class="datos-lista" style="margin-bottom:14px">' +
        '<dt>Boleto</dt><dd>' + F.fecha(k.fechaBoleto) + '</dd>' +
        '<dt>Precio</dt><dd>' + (k.moneda === 'USD' ? 'US$ ' + F.numero(k.precio, 2) : F.importe(k.precio)) + (k.ivaIncluido ? ', IVA incluido' : ' más IVA') + '</dd>' +
        '<dt>Modalidad</dt><dd>' + (MODALIDAD[k.modalidad] || k.modalidad) + (k.indice === 'CAC' ? ', ajuste CAC base ' + F.periodo(k.mesBaseIndice) : '') + '</dd>' +
        (k.fechaPosesion ? '<dt>Posesión</dt><dd>' + F.fecha(k.fechaPosesion) + '</dd>' : '') +
        (k.fechaEscritura ? '<dt>Escritura</dt><dd>' + F.fecha(k.fechaEscritura) + '</dd>' : '') +
        '</dl>' +
        '<ul class="linea-cuotas">' + cuotas.map(function (q) {
          var b = q.cobroId ? porId(d.cobros, q.cobroId) : null;
          var clase = q.estado === 'cobrada' ? 'cobrada' : q.vencimiento < hoy ? 'vencida' : '';
          var cuando = q.estado === 'cobrada' && b ? 'Cobrada el ' + F.fecha(b.fecha) + ' por ' + F.medioPago(b.medio).toLowerCase() :
            (clase === 'vencida' ? 'Venció el ' : 'Vence el ') + F.fecha(q.vencimiento);
          var cuanto = b ? F.importe(b.cobrado) : (k.moneda === 'USD' ? 'US$ ' + F.numero(q.importeBase, 2) : F.importe(q.importeBase));
          var accion = !k.anulado && q.estado !== 'cobrada' ? ' <a href="#/cobranzas/cobrar-' + encodeURIComponent(q.id) + '">Cobrar</a>' : '';
          return '<li class="' + clase + '"><span class="marca"></span><span class="que">' + nombreCuota(q, k) +
            (clase === 'vencida' ? ' <span class="etiqueta roja">vencida</span>' : '') + '</span><span class="cuanto">' + cuanto + '</span>' +
            '<span class="cuando">' + cuando + accion + '</span></li>';
        }).join('') + '</ul></div>';
    });

    // Facturas y datos
    var facturas = d.facturas.filter(function (f) { return f.compradorId === id; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    html += '<div class="tablero"><div class="tarjeta ancho-7"><h2>Facturas</h2>' + (facturas.length ?
      '<table><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Total</th><th>Comprobante</th></tr></thead><tbody>' + facturas.map(function (f) {
        return '<tr><td>' + F.fecha(f.fecha) + '</td><td>' + (f.clase === 'nc' ? 'Nota de crédito · ' : '') + esc(f.concepto || '') + '</td><td class="num">' +
          F.importe(f.clase === 'nc' ? -f.total : f.total, { parentesis: true }) + '</td><td>' +
          (f.nroComprobante ? f.tipo + ' ' + esc(f.nroComprobante) : '<span class="etiqueta pendiente">a emitir</span>') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="bajada" style="margin:0">Todavía no tiene facturas.</p>') + '</div>' +
      '<div class="tarjeta ancho-5"><h2>Datos</h2><dl class="datos-lista">' +
      '<dt>Condición</dt><dd>' + esc(CONDICION[c.condicionIVA] || c.condicionIVA || '—') + ', factura ' + C.tipoFactura(c.condicionIVA) + (c.empresaGrande ? ' (empresa grande: revisar FCE)' : '') + '</dd>' +
      '<dt>CUIT</dt><dd>' + (c.cuit ? F.cuit(c.cuit) : '—') + '</dd>' +
      '<dt>Email</dt><dd>' + esc(c.email || '—') + '</dd>' +
      '<dt>Teléfono</dt><dd>' + esc(c.telefono || '—') + '</dd>' +
      '<dt>Domicilio</dt><dd>' + esc(c.domicilio || '—') + '</dd></dl>' +
      '<p style="margin:14px 0 0"><a href="#/compradores">Editar datos</a></p></div></div>';

    cont.innerHTML = html;
  }

  window.VistaClientes = function (cont, id) {
    if (id) perfil(cont, id); else lista(cont);
  };
})();
