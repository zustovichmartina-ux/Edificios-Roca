/* Reportes (Etapa 5): estado de cuenta del comprador, resumen del proyecto y posición de IVA.
   Se abren en una ventana aparte con el membrete del estudio, listos para imprimir o guardar en PDF. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function esc(s) { return App.escapar(s); }
  function imp(n) { return F.importe(n, { parentesis: true }); }

  var ESTILO = '@page{size:A4;margin:16mm 14mm}' +
    'body{font-family:"Instrument Sans","Segoe UI",Arial,sans-serif;color:#1f2421;font-size:10.5pt;margin:0}' +
    '.membrete{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1b4332;padding-bottom:8px;margin-bottom:18px}' +
    '.membrete b{font-size:13pt;color:#1b4332}.membrete small{color:#5a3825}' +
    'h1{font-size:16pt;color:#1b4332;margin:0 0 2px}h2{font-size:11.5pt;color:#5a3825;margin:18px 0 6px}' +
    '.sub{color:#626a65;margin:0 0 14px}' +
    'table{width:100%;border-collapse:collapse;margin-bottom:8px;font-variant-numeric:tabular-nums}' +
    'th,td{padding:5px 6px;border-bottom:1px solid #dfe6e2;text-align:left}th{font-size:9pt;color:#626a65;border-bottom:1px solid #9fb3a8}' +
    '.num{text-align:right;white-space:nowrap}tfoot th{color:#1f2421;font-size:10pt;border-top:1px solid #1b4332;border-bottom:none}' +
    '.cifras{display:flex;gap:10px;margin:8px 0 6px}.cifras div{flex:1;border:1px solid #dfe6e2;border-radius:8px;padding:8px 10px}' +
    '.cifras span{display:block;font-size:8.5pt;color:#626a65}.cifras b{font-size:12pt;color:#5a3825}' +
    '.nota{font-size:8.5pt;color:#626a65;margin-top:14px}' +
    '.pie{margin-top:26px;font-size:8pt;color:#626a65;border-top:1px solid #dfe6e2;padding-top:6px}' +
    '@media screen{body{max-width:800px;margin:24px auto;padding:0 16px}}';

  function abrir(titulo, cuerpo) {
    var d = D(), pr = d.proyecto;
    var html = '<!DOCTYPE html><html lang="es-AR"><head><meta charset="utf-8"><title>' + esc(titulo) + '</title><style>' + ESTILO + '</style></head><body>' +
      '<div class="membrete"><div><b>Estudio Contable H Trujillo &amp; Asoc.</b><br><small>Mar del Plata</small></div>' +
      '<div style="text-align:right"><b style="font-size:10.5pt;color:#1f2421">' + esc(pr.razonSocial) + '</b><br><small>' + (pr.cuit ? 'CUIT ' + F.cuit(pr.cuit) : esc(pr.domicilio)) + '</small></div></div>' +
      cuerpo + '<div class="pie">Emitido el ' + F.fecha(F.hoyISO()) + '. Importes en pesos; negativos entre paréntesis.</div>' +
      '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>';
    // Publicada, la página no puede abrir ventanas ni imprimir: se descarga el reporte
    // como .html y, al abrirlo, sale el diálogo para imprimir o guardar en PDF.
    if (window.Datos.esNube()) {
      window.Datos.bajar(titulo.replace(/[^\wÁÉÍÓÚÑáéíóúñü .-]+/g, ' ').trim() + '.html', html).then(function (r) {
        if (r) App.toast('Abrí el archivo descargado para imprimirlo o guardarlo en PDF');
      }, App.error);
      return;
    }
    var w = window.open('', '_blank');
    if (!w) { App.toast('El navegador bloqueó la ventana: permití las ventanas emergentes'); return; }
    w.document.write(html);
    w.document.close();
  }

  function estadoCuenta(compradorId) {
    var d = D(), hoy = F.hoyISO();
    var c = porId(d.compradores, compradorId);
    var r = C.resumenComprador(compradorId, d, hoy);
    var h = '<h1>Estado de cuenta</h1><p class="sub">' + esc(c.nombre) + (c.cuit ? ', CUIT ' + F.cuit(c.cuit) : '') + ', al ' + F.fecha(hoy) + '</p>' +
      '<div class="cifras"><div><span>Precio</span><b>' + imp(r.precio) + '</b></div><div><span>Pagado</span><b>' + imp(r.cobrado) + '</b></div>' +
      '<div><span>Vencido sin pagar</span><b>' + imp(r.vencido) + '</b></div><div><span>A vencer</span><b>' + imp(r.aVencer) + '</b></div></div>';
    d.contratos.filter(function (k) { return k.compradorId === compradorId && !k.anulado; }).forEach(function (k) {
      var u = porId(d.unidades, k.unidadId) || { codigo: '?' };
      h += '<h2>Unidad ' + esc(u.codigo) + ', boleto del ' + F.fecha(k.fechaBoleto) + '</h2><table><thead><tr><th>Cuota</th><th>Vencimiento</th><th>Estado</th><th class="num">Importe base</th><th class="num">Pagado (con ajuste e IVA)</th></tr></thead><tbody>' +
        d.cuotas.filter(function (q) { return q.contratoId === k.id; }).sort(function (a, b) { return a.nro - b.nro; }).map(function (q) {
          var b = q.cobroId ? porId(d.cobros, q.cobroId) : null;
          var est = q.estado === 'cobrada' ? 'Pagada el ' + (b ? F.fecha(b.fecha) : '') : q.vencimiento < hoy ? 'Vencida' : 'A vencer';
          return '<tr><td>' + (q.nro === 0 ? 'Anticipo' : 'Cuota ' + q.nro) + '</td><td>' + F.fecha(q.vencimiento) + '</td><td>' + est + '</td><td class="num">' + imp(q.importeBase) + '</td><td class="num">' + (b ? imp(b.cobrado) : '') + '</td></tr>';
        }).join('') + '</tbody></table>';
    });
    h += '<p class="nota">Las cuotas pendientes se informan a valor base del boleto: al pagarse se ajustan por el índice CAC y se les suma el IVA que corresponda.</p>';
    abrir('Estado de cuenta ' + c.nombre, h);
  }

  function resumenProyecto() {
    var d = D(), hoy = F.hoyISO();
    var v = C.resumenVentas(d, hoy), cb = v.cobranza;
    var fo = C.resumenFondeo(d.proyecto, d.fondeo).total;
    var costo = C.costoProyecto(d, d.parametros);
    var h = '<h1>Resumen del proyecto</h1><p class="sub">Al ' + F.fecha(hoy) + '</p>' +
      '<h2>Ventas</h2><div class="cifras"><div><span>Valor total del edificio</span><b>' + imp(v.valorTotal) + '</b></div><div><span>Vendido</span><b>' + imp(v.vendido) + '</b></div><div><span>Disponible</span><b>' + imp(v.disponible) + '</b></div><div><span>Unidades vendidas</span><b>' + v.vendidas + ' de ' + v.unidades + '</b></div></div>' +
      '<h2>Cobranza de lo vendido (valores de boleto)</h2><div class="cifras"><div><span>Cobrado</span><b>' + imp(cb.cobrado) + '</b></div><div><span>Vencido sin cobrar</span><b>' + imp(cb.vencido) + '</b></div><div><span>A vencer</span><b>' + imp(cb.aVencer) + '</b></div><div><span>Ingresado con ajuste e IVA</span><b>' + imp(cb.cobradoReal) + '</b></div></div>' +
      '<h2>Unidades</h2><table><thead><tr><th>Unidad</th><th>Estado</th><th>Comprador</th><th class="num">Precio</th></tr></thead><tbody>' +
      d.unidades.map(function (u) {
        var ks = d.contratos.filter(function (k) { return k.unidadId === u.id && !k.anulado; }); var k = ks[ks.length - 1];
        var comp = k ? porId(d.compradores, k.compradorId) : null;
        return '<tr><td>' + esc(u.codigo) + '</td><td>' + C.estadoUnidad(u, d.contratos) + '</td><td>' + (comp ? esc(comp.nombre) : '') + '</td><td class="num">' + (k ? (k.moneda === 'USD' ? 'US$ ' + F.numero(k.precio, 2) : imp(k.precio)) : (u.precioLista ? imp(u.precioLista) + ' (lista)' : '')) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<h2>Costos y fondeo</h2><table><tbody>' +
      '<tr><td>Compras de obra (sin IVA crédito)</td><td class="num">' + imp(costo.obra) + '</td></tr>' +
      '<tr><td>Terreno</td><td class="num">' + (costo.faltaTerreno ? 'a completar' : imp(costo.terreno)) + '</td></tr>' +
      '<tr><td>Capital integrado</td><td class="num">' + imp(fo.integrado) + '</td></tr>' +
      '<tr><td>Capital a integrar (antes del 16/10/2027)</td><td class="num">' + imp(fo.pendiente) + '</td></tr>' +
      '<tr><td>Aportes irrevocables sin capitalizar</td><td class="num">' + imp(fo.aportes) + '</td></tr>' +
      '<tr><td>Préstamos de accionistas</td><td class="num">' + imp(fo.prestamos) + '</td></tr></tbody></table>';
    abrir('Resumen del proyecto', h);
  }

  function posicionIVA(mes) {
    var d = D();
    var pos = C.posicionIVA(mes, d.facturas, d.comprobantes);
    var h = '<h1>Posición de IVA</h1><p class="sub">Hasta ' + F.periodo(mes) + '. Saldo técnico, sin retenciones ni percepciones.</p>' +
      '<table><thead><tr><th>Mes</th><th class="num">Débito fiscal</th><th class="num">Crédito fiscal</th><th class="num">Saldo anterior a favor</th><th class="num">A pagar</th><th class="num">Saldo a favor</th></tr></thead><tbody>' +
      pos.map(function (x) { return '<tr><td>' + F.periodo(x.mes) + '</td><td class="num">' + imp(x.debito.iva) + '</td><td class="num">' + imp(x.credito.iva) + '</td><td class="num">' + imp(x.saldoAnterior) + '</td><td class="num">' + imp(x.aPagar) + '</td><td class="num">' + imp(x.saldoAFavor) + '</td></tr>'; }).join('') +
      '</tbody></table><p class="nota">Débito de las facturas de venta por la fecha del hecho imponible; crédito solo de facturas A. Las notas de crédito restan.</p>';
    abrir('Posición de IVA ' + F.periodo(mes), h);
  }

  window.VistaReportes = function (cont) {
    var d = D();
    var comps = d.compradores.filter(function (c) { return d.contratos.some(function (k) { return k.compradorId === c.id && !k.anulado; }); }).sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    cont.innerHTML = '<div class="perfil-cab"><div><h1>Reportes</h1><p class="bajada" style="margin:4px 0 0">Se abren con el membrete del estudio, listos para imprimir o guardar como PDF.</p></div></div>' +
      '<div class="tablero">' +
      '<div class="tarjeta ancho-4"><h2>Estado de cuenta</h2><p class="bajada">Cuotas pagadas, vencidas y a vencer de un comprador.</p>' +
      (comps.length ? '<div class="campo" style="margin-bottom:14px"><label for="re-comp">Comprador</label><select id="re-comp">' + comps.map(function (c) { return '<option value="' + c.id + '">' + esc(c.nombre) + '</option>'; }).join('') + '</select></div><button id="re-cuenta">Abrir estado de cuenta</button>'
        : '<p class="ayuda">No hay compradores con contrato.</p>') + '</div>' +
      '<div class="tarjeta ancho-4"><h2>Resumen del proyecto</h2><p class="bajada">Ventas, cobranza, unidades, costos y fondeo de los socios.</p><button id="re-resumen">Abrir resumen</button></div>' +
      '<div class="tarjeta ancho-4"><h2>Posición de IVA</h2><p class="bajada">Débito, crédito y saldo a favor mes a mes.</p>' +
      '<div class="campo" style="margin-bottom:14px"><label for="re-mes">Hasta el mes</label><input type="month" id="re-mes" value="' + F.hoyISO().slice(0, 7) + '"></div><button id="re-iva">Abrir posición</button></div></div>' +
      '<p class="ayuda">Para PDF: en la ventana de impresión elegí "Guardar como PDF". El Excel del devengamiento y del resultado por unidad se baja desde cada pantalla.</p>';
    if (document.getElementById('re-cuenta')) document.getElementById('re-cuenta').onclick = function () { estadoCuenta(document.getElementById('re-comp').value); };
    document.getElementById('re-resumen').onclick = resumenProyecto;
    document.getElementById('re-iva').onclick = function () { var m = document.getElementById('re-mes').value; if (m) posicionIVA(m); };
  };
})();
