/* Cobranzas y facturas de venta: cuotas a cobrar con avisos a clientes, cobros con medio de
   pago (ajuste CAC y factura a emitir según R1–R3), facturas de venta con su número de ARCA y
   cuenta corriente de cada deudor. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function nuevoId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function diasAviso() { var v = D().parametros.diasAvisoCobro; return typeof v === 'number' ? v : 7; }
  function contrato(id) { return porId(D().contratos, id); }
  function comprador(id) { return porId(D().compradores, id) || { nombre: '(comprador quitado)' }; }
  function unidad(id) { return porId(D().unidades, id) || { codigo: '(unidad quitada)' }; }
  function nombreCuota(q, k) { return q.nro === 0 ? (k && k.modalidad === 'contado' ? 'Pago único' : 'Anticipo') : 'Cuota ' + q.nro; }
  function dinero(n, moneda) { return moneda === 'USD' ? 'US$ ' + F.numero(n, 2) : F.importe(n); }
  function fila(et, v) { return '<tr><th style="width:42%;background:none;color:var(--suave);font-weight:400">' + et + '</th><td>' + v + '</td></tr>'; }

  // Cuotas no cobradas de contratos vigentes, con días al vencimiento
  function cuotasPendientes() {
    var d = D(), hoy = F.hoyISO();
    return d.cuotas.filter(function (q) {
      var k = contrato(q.contratoId);
      return k && !k.anulado && q.estado !== 'cobrada';
    }).map(function (q) {
      var dias = C.diasEntre(hoy, q.vencimiento);
      return { q: q, k: contrato(q.contratoId), dias: dias, estado: dias < 0 ? 'vencida' : dias <= diasAviso() ? 'por vencer' : 'pendiente' };
    }).sort(function (a, b) { return a.q.vencimiento < b.q.vencimiento ? -1 : 1; });
  }

  /* ---------- Para el panel ---------- */

  window.AlertasCobranza = function (datos) {
    var lista = window.AlertasContratos ? window.AlertasContratos(datos) : [];
    var por = cuotasPendientes().filter(function (x) { return x.estado === 'por vencer'; });
    if (por.length) {
      var sin = por.filter(function (x) { return !(x.q.avisos || []).length; }).length;
      lista.push({ nivel: 'ambar', html: por.length + ' cuota' + (por.length === 1 ? '' : 's') + ' de clientes vence' + (por.length === 1 ? '' : 'n') + ' en los próximos ' + diasAviso() + ' días' +
        (sin ? ' (' + sin + ' sin aviso al cliente)' : '') + '. <a href="#/cobranzas">Ver cuotas a cobrar</a>' });
    }
    var conSaldo = datos.contratos.filter(function (k) { return !k.anulado && C.fechaHechoSaldo(k) && datos.cuotas.some(function (q) { return q.contratoId === k.id && !q.facturaSaldoId && q.estado !== 'cobrada'; }); }).length;
    if (conSaldo) lista.push({ nivel: 'roja', html: conSaldo + ' contrato' + (conSaldo === 1 ? '' : 's') + ' con posesión o escritura y saldo sin facturar: el IVA ya nació. <a href="#/cobranzas/posesion">Generar factura de saldo</a>' });
    var aEmitir = datos.facturas.filter(function (f) { return f.estado === 'a emitir'; }).length;
    if (aEmitir) lista.push({ nivel: 'ambar', html: aEmitir + ' factura' + (aEmitir === 1 ? '' : 's') + ' de venta a emitir en ARCA. <a href="#/cobranzas">Ver facturas</a>' });
    return lista;
  };

  /* ---------- Pestañas ---------- */

  function pestanas(activa) {
    return '<h1>Cobranzas y facturas</h1>' + App.pestanas([['cuotas', 'Cuotas a cobrar'], ['cobros', 'Cobros'], ['facturas', 'Facturas de venta'], ['posesion', 'Posesión y saldo'], ['ctacte', 'Cuenta corriente']], activa);
  }
  function enlazar(cont, ir) {
    cont.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { ir(b.getAttribute('data-tab')); }; });
  }

  /* ================= Cuotas a cobrar y avisos ================= */

  var verTodas = false;

  function textoAviso(x) {
    var comp = comprador(x.k.compradorId), u = unidad(x.k.unidadId);
    var vencida = x.dias < 0;
    var t = 'Estimado/a ' + comp.nombre + ':\n\n' +
      (vencida ? 'Le recordamos que el ' + F.fecha(x.q.vencimiento) + ' venció la ' + nombreCuota(x.q, x.k).toLowerCase() + ' del boleto de la unidad ' + u.codigo + ' de Edificio Roca 3170, y figura impaga.'
        : 'Le recordamos que el ' + F.fecha(x.q.vencimiento) + ' vence la ' + nombreCuota(x.q, x.k).toLowerCase() + ' del boleto de la unidad ' + u.codigo + ' de Edificio Roca 3170.') +
      '\n\nImporte base: ' + dinero(x.q.importeBase, x.k.moneda) + '.' +
      (x.k.indice === 'CAC' ? ' El importe final se ajusta por el índice CAC según el boleto' : '') +
      (x.k.ivaIncluido ? '.' : (x.k.indice === 'CAC' ? ' y' : '') + ' se le suma el IVA que corresponda.') +
      '\n\nAnte cualquier consulta, quedamos a disposición.\n\nSaludos cordiales,\nEdificio Roca 3170 S.A.';
    return { asunto: (vencida ? 'Cuota vencida' : 'Vencimiento de cuota') + ' · Unidad ' + u.codigo + ' · Edificio Roca 3170', cuerpo: t, email: comp.email || '' };
  }

  function cuotas(cont, ir) {
    var todas = cuotasPendientes();
    var filas = verTodas ? todas : todas.filter(function (x) { return x.estado !== 'pendiente'; });
    var tot = { vencida: 0, 'por vencer': 0, pendiente: 0 };
    todas.forEach(function (x) { if (x.k.moneda !== 'USD') tot[x.estado] += x.q.importeBase; });
    var html = pestanas('cuotas') +
      '<p class="bajada">Cuotas sin cobrar de los contratos vigentes, a valores base (sin ajuste ni IVA).</p>' +
      '<div class="cifras"><div class="cifra"><span>Vencido</span><b style="color:var(--rojo)">' + F.importe(C.redondear(tot.vencida)) + '</b></div>' +
      '<div class="cifra"><span>Vence en ' + diasAviso() + ' días</span><b style="color:var(--ambar)">' + F.importe(C.redondear(tot['por vencer'])) + '</b></div>' +
      '<div class="cifra"><span>Más adelante</span><b>' + F.importe(C.redondear(tot.pendiente)) + '</b></div></div>' +
      '<p><label style="display:inline-flex;gap:8px;align-items:center"><input type="checkbox" id="c-todas"' + (verTodas ? ' checked' : '') + '> Ver también las que vencen más adelante</label></p>';
    if (!filas.length) html += '<div class="tarjeta"><p class="bajada" style="margin:0">No hay cuotas vencidas ni por vencer en los próximos ' + diasAviso() + ' días.</p></div>';
    else {
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Vence</th><th>Días</th><th>Unidad</th><th>Comprador</th><th>Cuota</th><th class="num">Importe base</th><th>Último aviso</th><th>Estado</th><th></th></tr></thead><tbody>' +
        filas.map(function (x) {
          var av = x.q.avisos || [];
          return '<tr><td class="corto">' + F.fecha(x.q.vencimiento) + '</td><td class="corto">' + (x.dias < 0 ? 'hace ' + (-x.dias) : x.dias === 0 ? 'hoy' : 'en ' + x.dias) + '</td><td>' +
            App.escapar(unidad(x.k.unidadId).codigo) + '</td><td>' + App.escapar(comprador(x.k.compradorId).nombre) + '</td><td>' + nombreCuota(x.q, x.k) +
            '</td><td class="num">' + dinero(x.q.importeBase, x.k.moneda) + '</td><td>' + (av.length ? F.fecha(av[av.length - 1]) : '—') + '</td><td class="corto"><span class="etiqueta pendiente">' + x.estado +
            '</span></td><td class="num" style="white-space:nowrap"><button class="chico secundario" data-aviso="' + x.q.id + '">Aviso</button> <button class="chico" data-cobrar="' + x.q.id + '">Cobrar</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    cont.innerHTML = html;
    enlazar(cont, ir);
    document.getElementById('c-todas').onchange = function (ev) { verTodas = ev.target.checked; cuotas(cont, ir); };
    cont.querySelectorAll('[data-cobrar]').forEach(function (b) { b.onclick = function () { ir('cobrar', b.getAttribute('data-cobrar')); }; });
    cont.querySelectorAll('[data-aviso]').forEach(function (b) {
      b.onclick = function () {
        var x = todas.filter(function (y) { return y.q.id === b.getAttribute('data-aviso'); })[0];
        var a = textoAviso(x);
        App.preguntar('Aviso a ' + comprador(x.k.compradorId).nombre,
          '<p class="ayuda">Revisalo antes de mandarlo. ' + (a.email ? 'Se abre en tu programa de correo, para ' + App.escapar(a.email) + '.' : 'El comprador no tiene email cargado: copiá el texto y mandalo por el medio que uses.') + '</p>' +
          '<textarea id="c-texto" style="width:100%;height:220px;font:inherit;padding:8px;border:1px solid var(--borde);border-radius:6px">' + App.escapar(a.cuerpo) + '</textarea>',
          [{ texto: 'Cancelar', valor: null, clase: 'secundario' }, { texto: 'Copiar texto', valor: 'copiar', clase: 'secundario' }].concat(a.email ? [{ texto: window.Datos.esNube() ? 'Copiar para mail' : 'Abrir correo', valor: 'mail' }] : []))
          .then(function (v) {
            if (!v) return;
            var texto = document.getElementById('c-texto').value;
            if (v === 'copiar') {
              try { navigator.clipboard.writeText(texto).catch(function () { /* sin permiso */ }); } catch (e) { /* sin portapapeles */ }
              App.toast('Texto copiado');
            } else if (window.Datos.esNube()) {
              // Publicada no se puede abrir el programa de correo: se copia el texto.
              try { navigator.clipboard.writeText(texto).catch(function () { /* sin permiso */ }); } catch (e) { /* sin portapapeles */ }
              App.toast('Texto copiado: pegalo en un mail a ' + a.email);
            } else {
              window.location.href = 'mailto:' + encodeURIComponent(a.email) + '?subject=' + encodeURIComponent(a.asunto) + '&body=' + encodeURIComponent(texto);
            }
            x.q.avisos = (x.q.avisos || []).concat([F.hoyISO()]);
            window.Datos.cambio();
            cuotas(cont, ir);
          });
      };
    });
  }

  /* ================= Cobrar una cuota ================= */

  function cobrar(cont, cuotaId, ir) {
    var d = D(), p = d.parametros;
    var q = porId(d.cuotas, cuotaId);
    if (!q) { ir('cuotas'); return; }
    var k = contrato(q.contratoId);
    var comp = comprador(k.compradorId);
    var usd = k.moneda === 'USD';

    var html = '<h1>Cobrar ' + nombreCuota(q, k).toLowerCase() + ' · ' + App.escapar(unidad(k.unidadId).codigo) + '</h1>' +
      '<p class="bajada">' + App.escapar(comp.nombre) + ' · vence el ' + F.fecha(q.vencimiento) + ' · importe base ' + dinero(q.importeBase, k.moneda) + '</p>' +
      '<div class="tarjeta"><h2>Cobro</h2><div class="campos">' +
      '<div class="campo"><label for="c-fecha">Fecha del cobro *</label><input id="c-fecha" value="' + F.fecha(F.hoyISO()) + '" placeholder="dd/mm/aaaa"></div>' +
      '<div class="campo"><label for="c-medio">Medio de cobro *</label><select id="c-medio">' + F.MEDIOS_PAGO.map(function (m) { return '<option value="' + m[0] + '">' + m[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="c-ref">Referencia</label><input id="c-ref" placeholder="N° de operación, cheque, banco"></div>' +
      (usd ? '<div class="campo"><label for="c-tc">Tipo de cambio del día *</label><input id="c-tc" class="numero" inputmode="decimal"><div class="ayuda">Se factura en pesos al tipo de cambio del día.</div></div>' : '') +
      (k.modalidad === 'financiacion' ? '<div class="campo"><label for="c-int">Intereses de financiación</label><input id="c-int" class="numero" inputmode="decimal"><div class="ayuda">Se cargan a mano: el método de cálculo está pendiente.</div></div>' : '') +
      '</div></div><div class="tarjeta" id="c-calculo"></div>' +
      '<div class="ayuda" id="c-errores" style="color:var(--rojo);margin-bottom:10px"></div>' +
      '<p style="display:flex;gap:8px"><button id="c-registrar">Registrar cobro</button><button class="secundario" id="c-cancelar">Cancelar</button></p>';
    cont.innerHTML = html;
    var $ = function (x) { return document.getElementById('c-' + x); };

    function calcular() {
      var fecha = F.leerFecha($('fecha').value.trim());
      if (!fecha) return { error: 'Fecha del cobro inválida (dd/mm/aaaa)' };
      var r = C.calcularCobro(k, q, {
        fecha: fecha, indices: d.indiceCAC, pctTerrenoProyecto: p.pctTerrenoIVA, alicuotaIVA: p.alicuotaIVA,
        tipoCambio: usd ? F.leerNumero($('tc').value) : null,
        intereses: $('int') ? F.leerNumero($('int').value) : null
      });
      r.fecha = fecha;
      return r;
    }

    function mostrar() {
      var r = calcular();
      var el = $('calculo');
      if (r.error) {
        el.innerHTML = '<h2>Cálculo</h2><p style="color:var(--rojo)">No se puede calcular: ' + App.escapar(r.error) + '.</p>' +
          (r.faltan && /CAC/.test(r.error) ? '<p>Cargá el índice en <a href="#/parametros">Parámetros</a>.</p>' : '') +
          (r.faltan && /terreno|alícuota/.test(r.error) ? '<p>Completalo en <a href="#/parametros">Parámetros</a>.</p>' : '');
        $('registrar').disabled = true;
        return;
      }
      $('registrar').disabled = false;
      var h = '<h2>Cálculo</h2><table>';
      if (k.indice === 'CAC') {
        h += fila('Índice CAC', F.periodo(r.mesAjuste) + ': ' + F.numero(r.valorMes, 2) + ' / base ' + F.periodo(k.mesBaseIndice) + ': ' + F.numero(r.valorBase, 2) + ' = ' + F.numero(r.factor, 4)) +
          fila('Cuota ajustada', dinero(r.importeAjustado, k.moneda) + ' (ajuste ' + dinero(r.ajuste, k.moneda) + ')');
      }
      if (usd) h += fila('En pesos', F.importe(r.importePesos));
      if (r.factura) {
        var f = r.factura;
        h += fila('Factura ' + C.tipoFactura(comp.condicionIVA) + (comp.empresaGrande ? ' (revisar si corresponde FCE)' : ''), '') +
          fila('Parte terreno (no gravada)', F.importe(f.terreno)) +
          fila('Parte construcción (gravada)', F.importe(f.construccion)) +
          (f.intereses ? fila('Intereses: no gravado / gravado', F.importe(f.interesesTerreno) + ' / ' + F.importe(f.interesesGravados)) : '') +
          fila('IVA ' + F.porcentaje(p.alicuotaIVA), F.importe(f.iva));
      } else {
        h += fila('Factura', 'No se emite ahora (anticipo sin factura)');
      }
      h += fila('<b>Total a cobrar</b>', '<b>' + F.importe(r.cobrado) + '</b>') + '</table>' +
        (r.avisos.length ? '<p class="ayuda" style="color:var(--ambar);margin-top:10px">' + r.avisos.map(App.escapar).join('<br>') + '</p>' : '');
      el.innerHTML = h;
    }

    ['fecha', 'tc', 'int'].forEach(function (x) { if ($(x)) $(x).addEventListener('input', mostrar); });
    $('cancelar').onclick = function () { ir('cuotas'); };
    $('registrar').onclick = function () {
      var r = calcular();
      if (r.error) { $('errores').textContent = r.error; return; }
      if (r.fecha < k.fechaBoleto) { $('errores').textContent = 'El cobro no puede ser anterior al boleto (' + F.fecha(k.fechaBoleto) + ').'; return; }
      var cobro = {
        id: nuevoId('b'), contratoId: k.id, cuotaId: q.id, compradorId: k.compradorId, fecha: r.fecha,
        medio: $('medio').value, referencia: $('ref').value.trim(),
        indiceMes: r.mesAjuste, indiceValor: r.valorMes, indiceBase: r.valorBase, factor: r.factor,
        importeBase: q.importeBase, importeAjustado: r.importeAjustado, ajuste: r.ajuste,
        tipoCambio: usd ? F.leerNumero($('tc').value) : null, importePesos: r.importePesos,
        intereses: r.factura ? r.factura.intereses : null, cobrado: r.cobrado
      };
      d.cobros.push(cobro);
      q.estado = 'cobrada';
      q.cobroId = cobro.id;
      if (r.factura) {
        var f = r.factura;
        d.facturas.push({
          id: nuevoId('f'), cobroId: cobro.id, contratoId: k.id, compradorId: k.compradorId, tipo: C.tipoFactura(comp.condicionIVA),
          fecha: r.fecha, concepto: (typeof q.importeFacturado === 'number' ? 'Ajuste posterior a la posesión · ' : '') + nombreCuota(q, k) + ' · unidad ' + unidad(k.unidadId).codigo,
          terreno: f.terreno, construccion: f.construccion, interesesTerreno: f.interesesTerreno, interesesGravados: f.interesesGravados,
          noGravado: f.noGravado, gravado: f.gravado, iva: f.iva, total: f.total, estado: 'a emitir', nroComprobante: null
        });
      }
      window.Datos.cambio();
      App.toast('Cobro registrado' + (r.factura ? ', con su factura a emitir' : '') + ' (falta guardar)');
      ir('cobros');
    };
    mostrar();
  }

  /* ================= Cobros ================= */

  function cobros(cont, ir) {
    var d = D();
    var filas = d.cobros.slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    var html = pestanas('cobros') + '<p class="bajada">Cobros registrados, con el medio de cobro y lo que generaron.</p>';
    if (!filas.length) html += '<div class="tarjeta"><p class="bajada" style="margin:0">Todavía no hay cobros. Se registran desde Cuotas a cobrar.</p></div>';
    else {
      var tot = 0;
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Fecha</th><th>Unidad</th><th>Comprador</th><th>Cuota</th><th>Medio</th><th>Referencia</th><th class="num">Base</th><th class="num">Ajuste CAC</th><th class="num">Cobrado</th><th>Factura</th><th></th></tr></thead><tbody>' +
        filas.map(function (b) {
          var k = contrato(b.contratoId) || {};
          var q = porId(d.cuotas, b.cuotaId) || { nro: '?' };
          var f = d.facturas.filter(function (x) { return x.cobroId === b.id; })[0];
          tot += b.cobrado;
          return '<tr><td>' + F.fecha(b.fecha) + '</td><td>' + App.escapar(unidad(k.unidadId).codigo) + '</td><td>' + App.escapar(comprador(b.compradorId).nombre) + '</td><td>' +
            nombreCuota(q, k) + '</td><td>' + F.medioPago(b.medio) + '</td><td>' + App.escapar(b.referencia || '') + '</td><td class="num">' + dinero(b.importeBase, k.moneda) +
            '</td><td class="num">' + dinero(b.ajuste || 0, k.moneda) + '</td><td class="num">' + F.importe(b.cobrado) + '</td><td>' +
            (f ? f.tipo + ' · ' + (f.nroComprobante ? App.escapar(f.nroComprobante) : '<span class="etiqueta pendiente">a emitir</span>') : 'sin factura') +
            '</td><td class="num"><button class="chico peligro" data-quitar="' + b.id + '">Quitar</button></td></tr>';
        }).join('') + '</tbody><tfoot><tr><th colspan="8">Total cobrado</th><th class="num">' + F.importe(C.redondear(tot)) + '</th><th colspan="2"></th></tr></tfoot></table></div>';
    }
    cont.innerHTML = html;
    enlazar(cont, ir);
    cont.querySelectorAll('[data-quitar]').forEach(function (btn) {
      btn.onclick = function () {
        var b = porId(d.cobros, btn.getAttribute('data-quitar'));
        var f = d.facturas.filter(function (x) { return x.cobroId === b.id; })[0];
        if (f && f.estado === 'emitida' && !f.ncId) {
          App.preguntar('No se puede quitar', '<p>La factura de este cobro ya está emitida (' + App.escapar(f.nroComprobante) + '). Para anularla, generá la nota de crédito desde Facturas de venta y después quitá el cobro.</p>', [{ texto: 'Cerrar', valor: true }]);
          return;
        }
        App.preguntar('Quitar cobro', '<p>¿Quito este cobro? La cuota vuelve a quedar pendiente' + (f ? ' y se quita su factura a emitir' : '') + '.</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }]).then(function (ok) {
          if (!ok) return;
          var q = porId(d.cuotas, b.cuotaId);
          if (q) { q.estado = 'pendiente'; delete q.cobroId; }
          d.cobros = d.cobros.filter(function (x) { return x.id !== b.id; });
          d.facturas = d.facturas.filter(function (x) { return x.cobroId !== b.id || x.estado === 'emitida' || x.clase === 'nc'; });
          d.facturas.forEach(function (x) { if (x.cobroId === b.id) x.cobroQuitado = true; });
          window.Datos.cambio();
          cobros(cont, ir);
        });
      };
    });
  }

  /* ================= Facturas de venta ================= */

  var soloAEmitir = true;

  function facturas(cont, ir) {
    var d = D();
    var filas = d.facturas.filter(function (f) { return !soloAEmitir || f.estado === 'a emitir'; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    var html = pestanas('facturas') +
      '<p class="bajada">Facturas que genera cada cobro. Se emiten en ARCA y acá se carga el número del comprobante.</p>' +
      '<p><label style="display:inline-flex;gap:8px;align-items:center"><input type="checkbox" id="c-solo"' + (soloAEmitir ? ' checked' : '') + '> Solo las que faltan emitir</label></p>';
    if (!filas.length) html += '<div class="tarjeta"><p class="bajada" style="margin:0">' + (soloAEmitir ? 'No hay facturas a emitir.' : 'Todavía no hay facturas.') + '</p></div>';
    else {
      var t = { ng: 0, g: 0, iva: 0, total: 0 };
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Comprador</th><th>Concepto</th><th class="num">No gravado</th><th class="num">Gravado</th><th class="num">IVA</th><th class="num">Total</th><th>Comprobante</th><th></th></tr></thead><tbody>' +
        filas.map(function (f) {
          var sg = f.clase === 'nc' ? -1 : 1;
          t.ng += sg * f.noGravado; t.g += sg * f.gravado; t.iva += sg * f.iva; t.total += sg * f.total;
          var comp = comprador(f.compradorId);
          return '<tr><td>' + F.fecha(f.fecha) + '</td><td>' + (f.clase === 'nc' ? 'NC ' : '') + f.tipo + '</td><td>' + App.escapar(comp.nombre) + (comp.cuit ? '<br><small>' + F.cuit(comp.cuit) + '</small>' : '') + '</td><td>' + App.escapar(f.concepto || '') +
            '</td><td class="num">' + F.importe(f.noGravado) + '</td><td class="num">' + F.importe(f.gravado) + '</td><td class="num">' + F.importe(f.iva) + '</td><td class="num">' + F.importe(f.total) +
            '</td><td>' + (f.nroComprobante ? App.escapar(f.nroComprobante) + '<br><small>' + F.fecha(f.fechaEmision) + '</small>' : '<span class="etiqueta pendiente">a emitir</span>') +
            '</td><td class="num" style="white-space:nowrap"><button class="chico ' + (f.nroComprobante ? 'secundario' : '') + '" data-nro="' + f.id + '">' + (f.nroComprobante ? 'Cambiar' : 'Cargar número') + '</button>' +
            (f.estado === 'emitida' && f.clase !== 'nc' && !f.ncId ? ' <button class="chico peligro" data-nc="' + f.id + '">Nota de crédito</button>' : '') + (f.ncId ? ' <span class="etiqueta roja">anulada</span>' : '') + '</td></tr>';
        }).join('') + '</tbody><tfoot><tr><th colspan="4">Totales</th><th class="num">' + F.importe(C.redondear(t.ng)) + '</th><th class="num">' + F.importe(C.redondear(t.g)) +
        '</th><th class="num">' + F.importe(C.redondear(t.iva)) + '</th><th class="num">' + F.importe(C.redondear(t.total)) + '</th><th colspan="2"></th></tr></tfoot></table></div>';
    }
    cont.innerHTML = html;
    enlazar(cont, ir);
    document.getElementById('c-solo').onchange = function (ev) { soloAEmitir = ev.target.checked; facturas(cont, ir); };
    cont.querySelectorAll('[data-nc]').forEach(function (b) {
      b.onclick = function () {
        var f = porId(d.facturas, b.getAttribute('data-nc'));
        App.preguntar('Nota de crédito', '<p>Se genera una nota de crédito ' + f.tipo + ' por el total de la factura ' + App.escapar(f.nroComprobante) + ' (' + F.importe(f.total) + '), para emitir en ARCA. Las notas de crédito restan en el IVA del mes.</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Generar nota de crédito', valor: true, clase: 'peligro' }]).then(function (ok) {
          if (!ok) return;
          var nc = {};
          Object.keys(f).forEach(function (x) { nc[x] = f[x]; });
          nc.id = nuevoId('f'); nc.clase = 'nc'; nc.facturaId = f.id; nc.fecha = F.hoyISO(); nc.estado = 'a emitir'; nc.nroComprobante = null; nc.fechaEmision = null;
          nc.concepto = 'Anula ' + f.nroComprobante + ' · ' + (f.concepto || '');
          f.ncId = nc.id;
          d.facturas.push(nc);
          window.Datos.cambio();
          soloAEmitir = true;
          facturas(cont, ir);
        });
      };
    });
    cont.querySelectorAll('[data-nro]').forEach(function (b) {
      b.onclick = function () {
        var f = porId(d.facturas, b.getAttribute('data-nro'));
        App.preguntar('Factura ' + f.tipo + ' emitida en ARCA',
          '<div class="campos" style="grid-template-columns:1fr"><div class="campo"><label for="c-nro">Número de comprobante</label><input id="c-nro" placeholder="00002-00000015" value="' + App.escapar(f.nroComprobante || '') + '"></div>' +
          '<div class="campo"><label for="c-femi">Fecha de emisión</label><input id="c-femi" placeholder="dd/mm/aaaa" value="' + F.fecha(f.fechaEmision || F.hoyISO()) + '"></div></div>' +
          '<p class="ayuda">Total a facturar: ' + F.importe(f.total) + ' (no gravado ' + F.importe(f.noGravado) + ', gravado ' + F.importe(f.gravado) + ', IVA ' + F.importe(f.iva) + ').</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }].concat(f.nroComprobante ? [{ texto: 'Volver a "a emitir"', valor: 'borrar', clase: 'peligro' }] : []).concat([{ texto: 'Guardar', valor: true }]))
          .then(function (ok) {
            if (!ok) return;
            if (ok === 'borrar') { f.nroComprobante = null; f.fechaEmision = null; f.estado = 'a emitir'; }
            else {
              var nro = document.getElementById('c-nro').value.trim();
              var fe = F.leerFecha(document.getElementById('c-femi').value.trim());
              if (!nro || !fe) { App.toast('Faltan el número o la fecha: no se guardó'); return; }
              f.nroComprobante = nro; f.fechaEmision = fe; f.estado = 'emitida';
            }
            window.Datos.cambio();
            facturas(cont, ir);
          });
      };
    });
  }

  /* ================= Posesión y factura de saldo (R1) ================= */

  var tcPosesion = {};

  function posesion(cont, ir) {
    var d = D(), p = d.parametros;
    var html = pestanas('posesion') + '<p class="bajada">Con la posesión o la escritura, lo que ocurra primero, nace el IVA por todo el saldo de precio no facturado, aunque no esté cobrado (R1). La fecha se carga en el contrato.</p>';
    var casos = d.contratos.filter(function (k) { return !k.anulado && C.fechaHechoSaldo(k); });
    var hay = false;
    casos.forEach(function (k) {
      var r = C.saldoPosesion(k, d, { indices: d.indiceCAC, pctTerrenoIVA: p.pctTerrenoIVA, alicuotaIVA: p.alicuotaIVA, tipoCambio: tcPosesion[k.id] });
      var yaFacturada = d.facturas.filter(function (f) { return f.origen === 'saldo' && f.contratoId === k.id && f.clase !== 'nc'; })[0];
      if (!r && !yaFacturada) return;
      hay = true;
      var comp = comprador(k.compradorId);
      html += '<div class="tarjeta"><h2>Unidad ' + App.escapar(unidad(k.unidadId).codigo) + ', ' + App.escapar(comp.nombre) + '</h2>' +
        '<p class="ayuda" style="margin-top:-8px">' + (k.fechaPosesion ? 'Posesión ' + F.fecha(k.fechaPosesion) : '') + (k.fechaPosesion && k.fechaEscritura ? ', ' : '') + (k.fechaEscritura ? 'escritura ' + F.fecha(k.fechaEscritura) : '') + '</p>';
      if (yaFacturada) html += '<p><span class="etiqueta ok">factura de saldo generada</span> el ' + F.fecha(yaFacturada.fecha) + ' por ' + F.importe(yaFacturada.total) + (yaFacturada.nroComprobante ? ', ' + App.escapar(yaFacturada.nroComprobante) : ', a emitir') + '</p>';
      if (!r) { html += '</div>'; return; }
      if (k.moneda === 'USD') html += '<div class="campo" style="max-width:240px;margin-bottom:12px"><label for="tc-' + k.id + '">Tipo de cambio del día del hecho</label><input id="tc-' + k.id + '" data-tc="' + k.id + '" class="numero" value="' + (tcPosesion[k.id] ? F.numero(tcPosesion[k.id], 2) : '') + '"></div>';
      if (r.error) {
        html += '<p style="color:var(--rojo)">No se puede calcular: ' + App.escapar(r.error) + '.' + (/CAC|terreno/.test(r.error) ? ' Completalo en <a href="#/parametros">Parámetros</a>.' : '') + '</p></div>';
        return;
      }
      var f = r.factura;
      html += '<table><thead><tr><th>Cuota</th><th>Situación</th><th class="num">Importe</th></tr></thead><tbody>' + r.lineas.map(function (l) {
        return '<tr><td>' + (l.nro === 0 ? 'Anticipo' : 'Cuota ' + l.nro) + '</td><td>' + (l.cobrada ? 'cobrada como anticipo sin factura' : 'pendiente, ajustada a ' + F.periodo(r.mesIndice)) + '</td><td class="num">' + F.importe(l.importe) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th colspan="2">Saldo a facturar</th><th class="num">' + F.importe(r.importe) + '</th></tr></tfoot></table>' +
        '<p style="margin-top:12px">Factura ' + C.tipoFactura(comp.condicionIVA) + ' del ' + F.fecha(r.fecha) + ': terreno ' + F.importe(f.terreno) + ', construcción ' + F.importe(f.construccion) + ', IVA ' + F.importe(f.iva) + ', <b>total ' + F.importe(f.total) + '</b>.</p>' +
        r.avisos.map(function (a) { return '<p class="ayuda" style="color:var(--ambar)">' + App.escapar(a) + '</p>'; }).join('') +
        '<p><button data-saldo="' + k.id + '">Generar factura de saldo</button></p></div>';
    });
    if (!hay) html += '<div class="tarjeta"><p class="bajada" style="margin:0">No hay contratos con posesión o escritura y saldo sin facturar.</p></div>';
    cont.innerHTML = html;
    enlazar(cont, ir);
    cont.querySelectorAll('[data-tc]').forEach(function (el) {
      el.onchange = function () { tcPosesion[el.getAttribute('data-tc')] = F.leerNumero(el.value); posesion(cont, ir); };
    });
    cont.querySelectorAll('[data-saldo]').forEach(function (b) {
      b.onclick = function () {
        var k = contrato(b.getAttribute('data-saldo'));
        var r = C.saldoPosesion(k, d, { indices: d.indiceCAC, pctTerrenoIVA: p.pctTerrenoIVA, alicuotaIVA: p.alicuotaIVA, tipoCambio: tcPosesion[k.id] });
        if (!r || r.error) return;
        var comp = comprador(k.compradorId), f = r.factura;
        var porPosesion = k.fechaPosesion && (!k.fechaEscritura || k.fechaPosesion <= k.fechaEscritura);
        var fac = {
          id: nuevoId('f'), origen: 'saldo', contratoId: k.id, compradorId: k.compradorId, tipo: C.tipoFactura(comp.condicionIVA), fecha: r.fecha,
          concepto: 'Saldo de precio por ' + (porPosesion ? 'posesión' : 'escritura') + ' · unidad ' + unidad(k.unidadId).codigo,
          cuotaIds: r.lineas.map(function (l) { return l.cuotaId; }),
          terreno: f.terreno, construccion: f.construccion, interesesTerreno: 0, interesesGravados: 0, noGravado: f.noGravado, gravado: f.gravado, iva: f.iva, total: f.total,
          estado: 'a emitir', nroComprobante: null
        };
        d.facturas.push(fac);
        r.lineas.forEach(function (l) {
          var q = porId(d.cuotas, l.cuotaId);
          q.facturaSaldoId = fac.id;
          if (!l.cobrada) q.importeFacturado = l.importe;
        });
        window.Datos.cambio();
        App.toast('Factura de saldo generada (falta guardar)');
        posesion(cont, ir);
      };
    });
  }

  /* ================= Cuenta corriente de deudores ================= */

  var ctaComprador = '';

  function ctacte(cont, ir) {
    var d = D();
    var comps = d.compradores.filter(function (c) { return d.contratos.some(function (k) { return k.compradorId === c.id; }); })
      .sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    if ((!ctaComprador || !comps.some(function (c) { return c.id === ctaComprador; })) && comps.length) ctaComprador = comps[0].id;
    var html = pestanas('ctacte') +
      '<p class="bajada">Cuenta corriente del deudor a valores base: las cuotas suman al vencer y los cobros restan. "Cobrado" muestra lo que entró con ajuste e IVA.</p>';
    if (!comps.length) { cont.innerHTML = html + '<div class="tarjeta"><p class="bajada" style="margin:0">No hay compradores con contratos.</p></div>'; enlazar(cont, ir); return; }
    html += '<div class="campo" style="width:300px;margin-bottom:14px"><label for="c-ccomp">Comprador</label><select id="c-ccomp">' +
      comps.map(function (c) { return '<option value="' + c.id + '"' + (c.id === ctaComprador ? ' selected' : '') + '>' + App.escapar(c.nombre) + '</option>'; }).join('') + '</select></div>';

    var hoy = F.hoyISO();
    var movs = [], aVencer = 0;
    d.contratos.filter(function (k) { return k.compradorId === ctaComprador; }).forEach(function (k) {
      var u = unidad(k.unidadId).codigo;
      d.cuotas.filter(function (q) { return q.contratoId === k.id; }).forEach(function (q) {
        if (k.anulado && q.estado !== 'cobrada') return;
        if (q.vencimiento <= hoy || q.estado === 'cobrada') movs.push({ fecha: q.vencimiento, orden: 0, concepto: nombreCuota(q, k) + ' · ' + u, debe: q.importeBase, haber: 0, moneda: k.moneda });
        else aVencer += q.importeBase;
      });
      d.cobros.filter(function (b) { return b.contratoId === k.id; }).forEach(function (b) {
        var q = porId(d.cuotas, b.cuotaId) || { nro: '?' };
        movs.push({ fecha: b.fecha, orden: 1, concepto: 'Cobro ' + F.medioPago(b.medio).toLowerCase() + ' · ' + nombreCuota(q, k) + ' · ' + u, debe: 0, haber: b.importeBase, cobrado: b.cobrado, moneda: k.moneda });
      });
    });
    movs.sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.orden - b.orden; });
    var saldo = 0, cobrado = 0;
    html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Cuotas vencidas</th><th class="num">Cobros</th><th class="num">Saldo vencido</th><th class="num">Cobrado (con ajuste e IVA)</th></tr></thead><tbody>' +
      (movs.length ? movs.map(function (m) {
        saldo = C.redondear(saldo + m.debe - m.haber);
        if (m.cobrado) cobrado += m.cobrado;
        return '<tr><td>' + F.fecha(m.fecha) + '</td><td>' + App.escapar(m.concepto) + '</td><td class="num">' + (m.debe ? dinero(m.debe, m.moneda) : '') + '</td><td class="num">' +
          (m.haber ? dinero(m.haber, m.moneda) : '') + '</td><td class="num">' + F.importe(saldo, { parentesis: true }) + '</td><td class="num">' + (m.cobrado ? F.importe(m.cobrado) : '') + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="bajada">Sin movimientos todavía.</td></tr>') +
      '</tbody><tfoot><tr><th colspan="4">Saldo vencido sin cobrar</th><th class="num">' + F.importe(saldo, { parentesis: true }) + '</th><th class="num">' + F.importe(C.redondear(cobrado)) + '</th></tr>' +
      '<tr><th colspan="4">Cuotas a vencer (valores base)</th><th class="num">' + F.importe(C.redondear(aVencer)) + '</th><th></th></tr></tfoot></table></div>';
    cont.innerHTML = html;
    enlazar(cont, ir);
    document.getElementById('c-ccomp').onchange = function (ev) { ctaComprador = ev.target.value; ctacte(cont, ir); };
  }

  /* ================= Vista ================= */

  window.VistaCobranzas = function (cont, param) {
    function ir(modo, id) {
      if (modo === 'cobrar') cobrar(cont, id, ir);
      else if (modo === 'cobros') cobros(cont, ir);
      else if (modo === 'facturas') facturas(cont, ir);
      else if (modo === 'ctacte') ctacte(cont, ir);
      else if (modo === 'posesion') posesion(cont, ir);
      else cuotas(cont, ir);
      cont.scrollTop = 0;
    }
    if (param && param.indexOf('cobrar-') === 0) ir('cobrar', param.slice(7));
    else if (param === 'posesion' || param === 'facturas') ir(param);
    else ir('cuotas');
  };
})();
