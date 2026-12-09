/* Devengamiento por impuesto (Etapa 2): IVA, IIBB y Sellos de un mes, con la posición de IVA
   que arrastra el saldo a favor, y exportación a Excel. Ningún valor fiscal está fijo: si falta
   una alícuota se muestra la base y "a completar". */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function mesActual() { return F.hoyISO().slice(0, 7); }
  function unidad(id) { return (porId(D().unidades, id) || { codigo: id || '?' }).codigo; }
  function comprador(id) { return (porId(D().compradores, id) || { nombre: '?' }).nombre; }
  function proveedor(id) { return (porId(D().proveedores, id) || { nombre: '?' }).nombre; }
  function fila(et, v, fuerte) { return '<tr><td>' + (fuerte ? '<b>' + et + '</b>' : et) + '</td><td class="num">' + (fuerte ? '<b>' + v + '</b>' : v) + '</td></tr>'; }
  function aCompletar() { return '<span class="etiqueta pendiente">alícuota a completar</span>'; }
  function signo(x) { return x.clase === 'nc' ? -1 : 1; }

  var mes = null, tab = 'iva';

  function iva(cont) {
    var d = D();
    var pos = C.posicionIVA(mes, d.facturas, d.comprobantes);
    var r = pos[pos.length - 1];
    var ventas = d.facturas.filter(function (f) { return C.mesDe(f.fecha) === mes; });
    var compras = d.comprobantes.filter(function (c) { return C.mesDe(c.fecha) === mes; });
    var h = '<div class="tablero">' +
      '<div class="kpi ancho-3"><span class="rotulo">Débito fiscal</span><span class="valor">' + F.importe(r.debito.iva) + '</span><span class="pie">' + r.debito.cantidad + ' factura' + (r.debito.cantidad === 1 ? '' : 's') + ' de venta</span></div>' +
      '<div class="kpi ancho-3"><span class="rotulo">Crédito fiscal</span><span class="valor">' + F.importe(r.credito.iva) + '</span><span class="pie">Solo facturas A</span></div>' +
      '<div class="kpi ancho-3"><span class="rotulo">Saldo a favor anterior</span><span class="valor">' + F.importe(r.saldoAnterior) + '</span><span class="pie">Arrastrado de meses previos</span></div>' +
      '<div class="kpi ancho-3' + (r.aPagar > 0 ? ' alerta' : '') + '"><span class="rotulo">' + (r.aPagar > 0 ? 'A pagar' : 'Saldo a favor') + '</span><span class="valor">' + F.importe(r.aPagar > 0 ? r.aPagar : r.saldoAFavor) + '</span><span class="pie">Saldo técnico del mes</span></div></div>';
    if (r.debito.aEmitir) h += '<div class="aviso">' + r.debito.aEmitir + ' factura' + (r.debito.aEmitir === 1 ? '' : 's') + ' del mes todavía no se emitió en ARCA. <a href="#/cobranzas">Ver facturas</a></div>';
    h += '<div class="tarjeta"><h2>Ventas del mes</h2>' + (ventas.length ? '<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Comprador</th><th>Concepto</th><th class="num">No gravado</th><th class="num">Gravado</th><th class="num">IVA</th><th class="num">Total</th></tr></thead><tbody>' +
      ventas.map(function (f) {
        var s = signo(f);
        return '<tr><td>' + F.fecha(f.fecha) + '</td><td>' + (f.clase === 'nc' ? 'NC ' : '') + f.tipo + '</td><td>' + App.escapar(comprador(f.compradorId)) + '</td><td>' + App.escapar(f.concepto || '') + '</td>' +
          '<td class="num">' + F.importe(s * f.noGravado, { parentesis: true }) + '</td><td class="num">' + F.importe(s * f.gravado, { parentesis: true }) + '</td><td class="num">' + F.importe(s * f.iva, { parentesis: true }) + '</td><td class="num">' + F.importe(s * f.total, { parentesis: true }) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th colspan="4">Total</th><th class="num">' + F.importe(r.debito.noGravado, { parentesis: true }) + '</th><th class="num">' + F.importe(r.debito.gravado, { parentesis: true }) +
      '</th><th class="num">' + F.importe(r.debito.iva, { parentesis: true }) + '</th><th class="num">' + F.importe(r.debito.total, { parentesis: true }) + '</th></tr></tfoot></table>' : '<p class="bajada" style="margin:0">Sin facturas de venta en el mes.</p>') + '</div>';
    h += '<div class="tarjeta"><h2>Compras del mes</h2>' + (compras.length ? '<table><thead><tr><th>Fecha</th><th>Comprobante</th><th>Proveedor</th><th class="num">Neto</th><th class="num">IVA</th><th class="num">Crédito fiscal</th><th class="num">Percepciones</th></tr></thead><tbody>' +
      compras.map(function (c) {
        var s = signo(c), imp = C.imputacionCompra(c);
        return '<tr><td>' + F.fecha(c.fecha) + '</td><td>' + (c.clase === 'nc' ? 'NC' : c.clase === 'nd' ? 'ND' : 'FC') + ' ' + c.letra + ' ' + App.escapar(c.numero || '') + '</td><td>' + App.escapar(proveedor(c.proveedorId)) +
          '</td><td class="num">' + F.importe(s * (c.neto || 0), { parentesis: true }) + '</td><td class="num">' + F.importe(s * (c.iva || 0), { parentesis: true }) + '</td><td class="num">' + F.importe(s * imp.creditoFiscal, { parentesis: true }) +
          '</td><td class="num">' + F.importe(s * imp.percepciones, { parentesis: true }) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th colspan="5">Total</th><th class="num">' + F.importe(r.credito.iva, { parentesis: true }) + '</th><th class="num">' + F.importe(r.credito.percepciones, { parentesis: true }) + '</th></tr></tfoot></table>' +
      '<p class="ayuda">Las percepciones sufridas van a cuenta del impuesto: no suman al crédito fiscal ni al costo.</p>' : '<p class="bajada" style="margin:0">Sin compras en el mes.</p>') + '</div>';
    h += '<div class="tarjeta"><h2>Posición mes a mes</h2><table><thead><tr><th>Mes</th><th class="num">Débito</th><th class="num">Crédito</th><th class="num">Saldo anterior a favor</th><th class="num">A pagar</th><th class="num">Saldo a favor</th></tr></thead><tbody>' +
      pos.slice().reverse().slice(0, 12).map(function (x) {
        return '<tr><td>' + F.periodo(x.mes) + '</td><td class="num">' + F.importe(x.debito.iva) + '</td><td class="num">' + F.importe(x.credito.iva) + '</td><td class="num">' + F.importe(x.saldoAnterior) +
          '</td><td class="num">' + F.importe(x.aPagar) + '</td><td class="num">' + F.importe(x.saldoAFavor) + '</td></tr>';
      }).join('') + '</tbody></table><p class="ayuda">Saldo técnico: no incluye retenciones, percepciones ni el saldo de libre disponibilidad. La declaración jurada se presenta en ARCA.</p></div>';
    cont.insertAdjacentHTML('beforeend', h);
  }

  function iibb(cont) {
    var d = D(), p = d.parametros;
    var r = C.iibbDelMes(mes, d, p);
    var h = '<div class="tablero"><div class="kpi ancho-4"><span class="rotulo">Base imponible</span><span class="valor">' + F.importe(r.base) + '</span><span class="pie">Precio con terreno y sin IVA</span></div>' +
      '<div class="kpi ancho-4"><span class="rotulo">Alícuota</span><span class="valor">' + (r.faltaAlicuota ? '—' : F.porcentaje(p.alicuotaIIBB)) + '</span><span class="pie">' + (r.faltaAlicuota ? aCompletar() : App.escapar(p.fuenteIIBB || 'Sin fuente cargada')) + '</span></div>' +
      '<div class="kpi ancho-4"><span class="rotulo">Impuesto determinado</span><span class="valor">' + (r.faltaAlicuota ? '—' : F.importe(r.impuesto)) + '</span><span class="pie">Antes de retenciones y percepciones</span></div></div>';
    if (r.faltaAlicuota) h += '<div class="aviso">Falta la alícuota de IIBB (definición pendiente 4). Se muestra la base; el impuesto se calcula cuando la cargues en <a href="#/parametros">Parámetros</a>.</div>';
    if (r.error) h += '<div class="aviso rojo">No se pudo separar el IVA de algún contrato: ' + App.escapar(r.error) + '.</div>';
    r.avisos.forEach(function (a) { h += '<div class="aviso">' + App.escapar(a) + '</div>'; });
    h += '<div class="tarjeta"><h2>Composición de la base</h2>' + (r.lineas.length ? '<table><thead><tr><th>Unidad</th><th>Concepto</th><th class="num">Importe</th><th class="num">Base sin IVA</th></tr></thead><tbody>' +
      r.lineas.map(function (l) { return '<tr><td>' + App.escapar(unidad(l.unidadId)) + '</td><td>' + App.escapar(l.concepto) + '</td><td class="num">' + F.importe(l.importe) + '</td><td class="num">' + F.importe(l.base) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><th colspan="3">Base del mes</th><th class="num">' + F.importe(r.base) + '</th></tr></tfoot></table>' : '<p class="bajada" style="margin:0">Sin hechos imponibles en el mes.</p>') +
      '<p class="ayuda">Regla R4: nace con el boleto, la posesión o la escritura, lo primero. Si el plan supera los 12 meses tributan las cuotas que vencen en el mes; si no, el precio total en el mes del boleto (a verificar con el Código Fiscal).</p></div>';
    cont.insertAdjacentHTML('beforeend', h);
  }

  function sellos(cont) {
    var d = D();
    var r = C.sellosDelMes(mes, d, d.parametros);
    var h = '<div class="tablero"><div class="kpi ancho-6"><span class="rotulo">A cargo de la sociedad</span><span class="valor">' + F.importe(r.aCargoSociedad) + '</span><span class="pie">' + (r.faltaAlicuota ? 'Hay alícuotas a completar' : 'Instrumentos firmados en el mes') + '</span></div>' +
      '<div class="kpi ancho-6"><span class="rotulo">Instrumentos</span><span class="valor">' + r.lineas.length + '</span><span class="pie">Boletos, contratos de obra y mutuos</span></div></div>';
    if (r.faltaAlicuota) h += '<div class="aviso">Hay alícuotas de Sellos sin cargar (definición pendiente 4). Completalas en <a href="#/parametros">Parámetros</a>.</div>';
    if (r.enDolares) h += '<div class="aviso">Hay boletos en dólares: se valúan a la fecha de firma (a verificar). No suman al total.</div>';
    h += '<div class="tarjeta"><h2>Instrumentos del mes</h2>' + (r.lineas.length ? '<table><thead><tr><th>Instrumento</th><th class="num">Base</th><th class="num">Impuesto</th><th class="num">A cargo de la sociedad</th></tr></thead><tbody>' +
      r.lineas.map(function (l) {
        var concepto = l.tipo === 'boleto' ? l.concepto.replace(/^Boleto (\S+)/, function (m, u) { return 'Boleto unidad ' + unidad(u); }) : l.concepto;
        return '<tr><td>' + App.escapar(concepto) + '</td><td class="num">' + (l.moneda === 'USD' ? 'US$ ' + F.numero(l.base, 2) : F.importe(l.base)) + '</td><td class="num">' +
          (l.faltaAlicuota ? aCompletar() : F.importe(l.impuesto)) + '</td><td class="num">' + (l.faltaAlicuota ? '—' : F.importe(l.aCargoSociedad)) + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="bajada" style="margin:0">No se firmaron instrumentos en el mes.</p>') +
      '<p class="ayuda">Regla R5: el boleto paga al firmarse sobre el precio total; lo pagado se computa en la escritura. La cesión de boleto, los contratos de obra y los mutuos también pagan.</p></div>';
    cont.insertAdjacentHTML('beforeend', h);
  }

  function exportar() {
    var d = D(), p = d.parametros;
    var ventas = d.facturas.filter(function (f) { return C.mesDe(f.fecha) === mes; });
    var compras = d.comprobantes.filter(function (c) { return C.mesDe(c.fecha) === mes; });
    var ib = C.iibbDelMes(mes, d, p), se = C.sellosDelMes(mes, d, p);
    var pos = C.posicionIVA(mes, d.facturas, d.comprobantes);
    var T = 'texto', I = 'importe', FE = 'fecha';
    var bajada = window.Excel.descargar('Devengamiento ' + F.periodo(mes) + '.xlsx', [
      { nombre: 'IVA ventas', total: true, columnas: [{ titulo: 'Fecha', tipo: FE, ancho: 12 }, { titulo: 'Tipo', tipo: T, ancho: 8 }, { titulo: 'Comprobante', tipo: T, ancho: 18 }, { titulo: 'Comprador', tipo: T }, { titulo: 'No gravado', tipo: I }, { titulo: 'Gravado', tipo: I }, { titulo: 'IVA', tipo: I }, { titulo: 'Total', tipo: I }],
        filas: ventas.map(function (f) { var s = signo(f); return [f.fecha, (f.clase === 'nc' ? 'NC ' : '') + f.tipo, f.nroComprobante || 'a emitir', comprador(f.compradorId), s * f.noGravado, s * f.gravado, s * f.iva, s * f.total]; }) },
      { nombre: 'IVA compras', total: true, columnas: [{ titulo: 'Fecha', tipo: FE, ancho: 12 }, { titulo: 'Comprobante', tipo: T, ancho: 22 }, { titulo: 'Proveedor', tipo: T }, { titulo: 'Neto', tipo: I }, { titulo: 'IVA', tipo: I }, { titulo: 'Crédito fiscal', tipo: I }, { titulo: 'Percepciones', tipo: I }],
        filas: compras.map(function (c) { var s = signo(c), imp = C.imputacionCompra(c); return [c.fecha, (c.clase === 'nc' ? 'NC' : c.clase === 'nd' ? 'ND' : 'FC') + ' ' + c.letra + ' ' + (c.numero || ''), proveedor(c.proveedorId), s * (c.neto || 0), s * (c.iva || 0), s * imp.creditoFiscal, s * imp.percepciones]; }) },
      { nombre: 'Posición IVA', columnas: [{ titulo: 'Mes', tipo: T, ancho: 10 }, { titulo: 'Débito', tipo: I }, { titulo: 'Crédito', tipo: I }, { titulo: 'Saldo anterior a favor', tipo: I, ancho: 22 }, { titulo: 'A pagar', tipo: I }, { titulo: 'Saldo a favor', tipo: I }],
        filas: pos.map(function (x) { return [F.periodo(x.mes), x.debito.iva, x.credito.iva, x.saldoAnterior, x.aPagar, x.saldoAFavor]; }) },
      { nombre: 'IIBB', total: true, columnas: [{ titulo: 'Unidad', tipo: T, ancho: 10 }, { titulo: 'Concepto', tipo: T, ancho: 46 }, { titulo: 'Importe', tipo: I }, { titulo: 'Base sin IVA', tipo: I }],
        filas: ib.lineas.map(function (l) { return [unidad(l.unidadId), l.concepto, l.importe, l.base]; }) },
      { nombre: 'Sellos', total: true, columnas: [{ titulo: 'Instrumento', tipo: T, ancho: 40 }, { titulo: 'Base', tipo: I }, { titulo: 'Impuesto', tipo: I }, { titulo: 'A cargo de la sociedad', tipo: I, ancho: 22 }],
        filas: se.lineas.map(function (l) { return [l.concepto, l.base, l.faltaAlicuota ? null : l.impuesto, l.faltaAlicuota ? null : l.aCargoSociedad]; }) }
    ]);
    bajada.then(function (r) { if (r) App.toast('Excel descargado'); }, function () { /* el error ya se mostró */ });
  }

  window.VistaImpuestos = function (cont) {
    if (!mes) mes = mesActual();
    function dibujar() {
      cont.innerHTML = '<div class="perfil-cab"><div><h1>Devengamiento</h1><p class="bajada" style="margin:4px 0 0">Lo que cada hecho del mes genera en IVA, Ingresos Brutos y Sellos.</p></div>' +
        '<div class="acciones"><div class="campo" style="width:170px"><label for="i-mes">Mes</label><input type="month" id="i-mes" value="' + mes + '"></div>' +
        '<button class="secundario" id="i-excel" style="align-self:flex-end">Exportar a Excel</button></div></div>' +
        App.pestanas([['iva', 'IVA'], ['iibb', 'Ingresos Brutos'], ['sellos', 'Sellos']], tab);
      ({ iva: iva, iibb: iibb, sellos: sellos })[tab](cont);
      cont.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-tab'); dibujar(); }; });
      document.getElementById('i-mes').onchange = function (ev) { if (ev.target.value) { mes = ev.target.value; dibujar(); } };
      document.getElementById('i-excel').onclick = exportar;
    }
    dibujar();
  };
})();
