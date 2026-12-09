/* Compras y pagos: comprobantes de proveedores (facturas, notas de débito y de crédito),
   sus vencimientos, los pagos con medio de pago y retenciones, la agenda de pagos y la
   cuenta corriente de cada proveedor. Imputación según R7. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  var CLASES = [['factura', 'Factura'], ['nd', 'Nota de débito'], ['nc', 'Nota de crédito']];
  var NOMBRE_CLASE = { factura: 'Factura', nd: 'Nota de débito', nc: 'Nota de crédito' };
  var CLASE_ETIQUETA = { pagado: 'ok', vencido: 'pendiente', 'por vencer': 'pendiente', parcial: 'pendiente', pendiente: 'pendiente' };

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function nuevoId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function proveedor(id) { return porId(D().proveedores, id) || { nombre: '(proveedor quitado)' }; }
  function total(c) { return C.imputacionCompra(c).total; }
  function nombreComp(c) { return (c.clase === 'factura' ? 'FC' : c.clase === 'nd' ? 'ND' : 'NC') + ' ' + c.letra + ' ' + c.numero; }
  function diasAviso() { var v = D().parametros.diasAvisoPago; return typeof v === 'number' ? v : 7; }

  function estado(c) {
    if (c.clase === 'nc') return null;
    var d = D();
    var ncs = d.comprobantes.filter(function (n) { return n.clase === 'nc' && n.asociadoId === c.id; }).map(function (n) { return { total: total(n) }; });
    var pagos = d.pagos.filter(function (p) { return p.comprobanteId === c.id; });
    return C.estadoCompra({ total: total(c), vencimientos: c.vencimientos }, ncs, pagos, F.hoyISO(), diasAviso());
  }

  function etiqueta(e) { return '<span class="etiqueta ' + (CLASE_ETIQUETA[e] || 'ok') + '">' + e + '</span>'; }

  /* ---------- Para otras pantallas ---------- */

  window.ResumenProveedor = function (id) {
    var saldo = 0, vencido = 0;
    D().comprobantes.filter(function (c) { return c.proveedorId === id && c.clase !== 'nc'; }).forEach(function (c) {
      var e = estado(c);
      saldo += Math.max(e.saldo, 0);
      e.vencimientos.forEach(function (v) { if (v.estado === 'vencido') vencido += v.saldo; });
    });
    return { saldo: C.redondear(saldo), vencido: C.redondear(vencido) };
  };

  window.AlertasCompras = function () {
    var vencido = 0, nVencido = 0, porVencer = 0, nPorVencer = 0;
    D().comprobantes.filter(function (c) { return c.clase !== 'nc'; }).forEach(function (c) {
      estado(c).vencimientos.forEach(function (v) {
        if (v.estado === 'vencido') { vencido += v.saldo; nVencido++; }
        if (v.estado === 'por vencer') { porVencer += v.saldo; nPorVencer++; }
      });
    });
    var lista = [];
    if (nVencido) lista.push({ nivel: 'roja', html: 'Pagos a proveedores vencidos: <b>' + nVencido + '</b> por ' + F.importe(C.redondear(vencido)) + '. <a href="#/compras">Ver agenda de pagos</a>' });
    if (nPorVencer) lista.push({ nivel: 'ambar', html: 'Pagos a proveedores que vencen en los próximos ' + diasAviso() + ' días: <b>' + nPorVencer + '</b> por ' + F.importe(C.redondear(porVencer)) + '. <a href="#/compras">Ver agenda de pagos</a>' });
    return lista;
  };

  /* ---------- Controles ---------- */

  function campo(id, etiq, control, ayuda) {
    return '<div class="campo" id="w-' + id + '"><label for="m-' + id + '">' + etiq + '</label>' + control +
      '<div class="ayuda" id="a-' + id + '">' + (ayuda || '') + '</div></div>';
  }
  function input(id, valor, extra) {
    return '<input id="m-' + id + '" value="' + App.escapar(valor == null ? '' : valor) + '"' + (extra || '') + '>';
  }
  function select(id, opciones, valor) {
    return '<select id="m-' + id + '">' + opciones.map(function (o) {
      return '<option value="' + App.escapar(o[0]) + '"' + (String(o[0]) === String(valor == null ? '' : valor) ? ' selected' : '') + '>' + App.escapar(o[1]) + '</option>';
    }).join('') + '</select>';
  }
  function importeTxt(n) { return typeof n === 'number' ? F.numero(n, 2) : ''; }
  function fila(et, v) { return '<tr><th style="width:42%;background:none;color:var(--suave);font-weight:400">' + et + '</th><td>' + v + '</td></tr>'; }

  function pestanas(activa, ir) {
    var t = [['lista', 'Comprobantes'], ['agenda', 'Agenda de pagos'], ['ctacte', 'Cuenta corriente']];
    return App.pestanas(t, activa);
  }
  function enlazarPestanas(cont, ir) {
    cont.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { ir(b.getAttribute('data-tab')); }; });
  }

  /* ================= Lista ================= */

  var filtro = { estado: 'impagos', proveedor: '' };

  function lista(cont, ir) {
    var d = D();
    var html = '<h1>Compras y pagos</h1><p class="bajada">Facturas, notas de débito y de crédito de proveedores, con sus vencimientos y pagos.</p>' + pestanas('lista');
    if (!d.proveedores.length) {
      html += '<div class="aviso"><p>Para cargar compras primero tiene que haber <a href="#/proveedores">proveedores</a> cargados.</p></div>';
    } else {
      html += '<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:14px"><button id="m-nuevo">Nuevo comprobante</button>' +
        '<div class="campo" style="width:180px"><label for="m-festado">Mostrar</label>' + select('festado', [['impagos', 'Con saldo a pagar'], ['vencidos', 'Vencidos'], ['todos', 'Todos']], filtro.estado) + '</div>' +
        '<div class="campo" style="width:240px"><label for="m-fprov">Proveedor</label>' + select('fprov', [['', 'Todos']].concat(d.proveedores.map(function (p) { return [p.id, p.nombre]; })), filtro.proveedor) + '</div></div>';
    }
    var filas = d.comprobantes.filter(function (c) {
      if (filtro.proveedor && c.proveedorId !== filtro.proveedor) return false;
      if (filtro.estado === 'todos') return true;
      if (c.clase === 'nc') return false;
      var e = estado(c);
      return filtro.estado === 'vencidos' ? e.estado === 'vencido' : e.saldo > 0;
    }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });

    if (!filas.length) {
      html += '<div class="tarjeta"><p class="bajada" style="margin:0">No hay comprobantes para mostrar.</p></div>';
    } else {
      var sumTotal = 0, sumSaldo = 0;
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Fecha</th><th>Proveedor</th><th>Comprobante</th><th>Rubro</th><th>Destino</th>' +
        '<th class="num">Total</th><th class="num">Saldo</th><th>Próximo vto.</th><th>Estado</th><th></th></tr></thead><tbody>';
      filas.forEach(function (c) {
        var e = estado(c);
        var signo = c.clase === 'nc' ? -1 : 1;
        sumTotal += signo * total(c);
        if (e) sumSaldo += e.saldo;
        html += '<tr><td>' + F.fecha(c.fecha) + '</td><td>' + App.escapar(proveedor(c.proveedorId).nombre) + '</td><td>' + App.escapar(nombreComp(c)) +
          '</td><td>' + App.escapar(c.rubro || '') + '</td><td>' + (c.destino === 'sociedad' ? 'Sociedad' : 'Obra') + '</td><td class="num">' +
          F.importe(signo * total(c), { parentesis: true }) + '</td><td class="num">' + (e ? F.importe(e.saldo) : '') + '</td><td>' +
          (e && e.proximo ? F.fecha(e.proximo.fecha) : '') + '</td><td>' + (e ? etiqueta(e.estado) : '<span class="etiqueta ok">resta</span>') +
          '</td><td class="num"><button class="chico secundario" data-ver="' + c.id + '">Ver</button></td></tr>';
      });
      html += '</tbody><tfoot><tr><th colspan="5">Total</th><th class="num">' + F.importe(C.redondear(sumTotal), { parentesis: true }) +
        '</th><th class="num">' + F.importe(C.redondear(sumSaldo)) + '</th><th colspan="3"></th></tr></tfoot></table></div>';
    }
    cont.innerHTML = html;
    enlazarPestanas(cont, ir);
    var n = document.getElementById('m-nuevo');
    if (n) {
      n.onclick = function () { ir('form', null); };
      document.getElementById('m-festado').onchange = function (ev) { filtro.estado = ev.target.value; lista(cont, ir); };
      document.getElementById('m-fprov').onchange = function (ev) { filtro.proveedor = ev.target.value; lista(cont, ir); };
    }
    cont.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { ir('detalle', b.getAttribute('data-ver')); }; });
  }

  /* ================= Formulario ================= */

  function formulario(cont, id, ir) {
    var d = D();
    var original = id ? porId(d.comprobantes, id) : null;
    var c = original || { clase: 'factura', letra: 'A', destino: 'obra', fecha: F.hoyISO(), vencimientos: [] };
    var vtos = (c.vencimientos || []).map(function (v) { return { fecha: v.fecha, importe: v.importe }; });
    var vtosAuto = !original; // se proponen solos hasta que se toquen
    var rubros = {};
    d.comprobantes.forEach(function (x) { if (x.rubro) rubros[x.rubro] = true; });
    d.proveedores.forEach(function (x) { if (x.rubro) rubros[x.rubro] = true; });
    var provs = d.proveedores.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); }).map(function (p) { return [p.id, p.nombre]; });

    var html = '<h1>' + (original ? 'Editar comprobante' : 'Nuevo comprobante de compra') + '</h1><p class="bajada">Los campos con * son obligatorios.</p>' +
      '<div class="tarjeta"><h2>Comprobante</h2><div class="campos">' +
      campo('proveedorId', 'Proveedor *', select('proveedorId', [['', 'Elegir…']].concat(provs), c.proveedorId)) +
      campo('clase', 'Tipo *', select('clase', CLASES, c.clase)) +
      campo('letra', 'Letra *', select('letra', [['A', 'A'], ['B', 'B'], ['C', 'C']], c.letra)) +
      campo('numero', 'Número *', input('numero', c.numero, ' placeholder="00003-00001234"')) +
      campo('fecha', 'Fecha *', input('fecha', F.fecha(c.fecha), ' placeholder="dd/mm/aaaa"')) +
      campo('rubro', 'Rubro', input('rubro', c.rubro, ' list="m-rubros"') + '<datalist id="m-rubros">' + Object.keys(rubros).map(function (r) { return '<option value="' + App.escapar(r) + '">'; }).join('') + '</datalist>') +
      campo('destino', 'Destino', select('destino', [['obra', 'Costo de obra (se activa)'], ['sociedad', 'Gasto de la sociedad']], c.destino)) +
      campo('asociadoId', 'Comprobante que ajusta *', '<select id="m-asociadoId"></select>', 'La nota de crédito resta del saldo de ese comprobante.') +
      '</div></div>' +
      '<div class="tarjeta"><h2>Importes</h2><div class="campos">' +
      campo('neto', 'Neto gravado (o total si es B/C) *', input('neto', importeTxt(c.neto), ' class="numero" inputmode="decimal"')) +
      campo('iva', 'IVA', input('iva', importeTxt(c.iva), ' class="numero" inputmode="decimal"'), 'Solo la factura A da crédito fiscal.') +
      campo('noGravado', 'No gravado / exento', input('noGravado', importeTxt(c.noGravado), ' class="numero" inputmode="decimal"')) +
      campo('percepciones', 'Percepciones (IVA, IIBB)', input('percepciones', importeTxt(c.percepciones), ' class="numero" inputmode="decimal"'), 'Van a cuenta de impuestos, no al costo.') +
      '</div><p style="margin:14px 0 0;font-size:15px">Total: <b id="m-total"></b> <span id="m-imput" class="ayuda"></span></p></div>' +
      '<div class="tarjeta" id="w-vtos"><h2>Vencimientos de pago</h2><div id="m-vtos"></div>' +
      '<p><button class="chico secundario" id="m-masvto">+ Agregar vencimiento</button></p><div class="ayuda" id="m-vtosuma"></div></div>' +
      '<div class="tarjeta"><div class="campos">' + campo('observaciones', 'Observaciones', input('observaciones', c.observaciones)) + '</div>' +
      '<div class="ayuda" id="m-errores" style="color:var(--rojo);margin-top:12px"></div>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button id="m-aceptar">Aceptar</button><button class="secundario" id="m-cancelar">Cancelar</button></div></div>';
    cont.innerHTML = html;
    var $ = function (x) { return document.getElementById('m-' + x); };

    function num(x) { var t = $(x).value.trim(); return t ? F.leerNumero(t) : null; }
    function totalForm() {
      return C.imputacionCompra({ letra: $('letra').value, neto: num('neto'), iva: num('iva'), noGravado: num('noGravado'), percepciones: num('percepciones') });
    }

    function opcionesAsociado() {
      var sel = $('asociadoId');
      var actual = sel.value || c.asociadoId || '';
      var lista = d.comprobantes.filter(function (x) { return x.proveedorId === $('proveedorId').value && x.clase !== 'nc' && (!original || x.id !== original.id); });
      sel.innerHTML = '<option value="">Elegir…</option>' + lista.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === actual ? ' selected' : '') + '>' + App.escapar(nombreComp(x) + ' · ' + F.fecha(x.fecha) + ' · ' + F.importe(total(x))) + '</option>';
      }).join('');
    }

    function proponerVtos() {
      if (!vtosAuto) return;
      var t = totalForm().total;
      var fecha = F.leerFecha($('fecha').value.trim());
      var p = porId(d.proveedores, $('proveedorId').value);
      if (!fecha || !(t > 0)) { vtos = []; return; }
      var dias = p && typeof p.diasPago === 'number' ? p.diasPago : 0;
      var f = new Date(Date.UTC.apply(null, [Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(8, 10)) + dias]));
      vtos = [{ fecha: f.toISOString().slice(0, 10), importe: t }];
    }

    function dibujarVtos() {
      var cont2 = $('vtos');
      if (!vtos.length) cont2.innerHTML = '<p class="bajada" style="margin:0 0 10px">Se propone al completar fecha e importes.</p>';
      else cont2.innerHTML = '<table style="max-width:520px;margin-bottom:10px"><thead><tr><th>Vence</th><th class="num">Importe</th><th></th></tr></thead><tbody>' +
        vtos.map(function (v, i) {
          return '<tr><td><input data-vf="' + i + '" value="' + F.fecha(v.fecha) + '" placeholder="dd/mm/aaaa" style="width:130px;padding:5px 7px;border:1px solid var(--borde);border-radius:6px"></td>' +
            '<td class="num"><input data-vi="' + i + '" class="numero" value="' + importeTxt(v.importe) + '" style="width:160px;padding:5px 7px;border:1px solid var(--borde);border-radius:6px;text-align:right"></td>' +
            '<td class="num"><button class="chico peligro" data-vq="' + i + '">Quitar</button></td></tr>';
        }).join('') + '</tbody></table>';
      cont2.querySelectorAll('[data-vf]').forEach(function (el) {
        el.onchange = function () { vtosAuto = false; vtos[+el.getAttribute('data-vf')].fecha = F.leerFecha(el.value.trim()); sumaVtos(); };
      });
      cont2.querySelectorAll('[data-vi]').forEach(function (el) {
        el.onchange = function () { vtosAuto = false; vtos[+el.getAttribute('data-vi')].importe = F.leerNumero(el.value); el.value = importeTxt(vtos[+el.getAttribute('data-vi')].importe); sumaVtos(); };
      });
      cont2.querySelectorAll('[data-vq]').forEach(function (b) {
        b.onclick = function () { vtosAuto = false; vtos.splice(+b.getAttribute('data-vq'), 1); dibujarVtos(); };
      });
      sumaVtos();
    }

    function sumaVtos() {
      var t = totalForm().total;
      var s = C.redondear(vtos.reduce(function (a, v) { return a + (typeof v.importe === 'number' ? v.importe : 0); }, 0));
      var el = $('vtosuma');
      if (!vtos.length) { el.textContent = ''; return; }
      el.innerHTML = 'Suma de vencimientos: <b>' + F.importe(s) + '</b>' + (s !== t ? ' <span style="color:var(--rojo)">· difiere del total en ' + F.importe(C.redondear(t - s)) + '</span>' : ' · coincide con el total');
    }

    function actualizar() {
      var clase = $('clase').value;
      var esNC = clase === 'nc';
      document.getElementById('w-asociadoId').style.display = esNC ? '' : 'none';
      document.getElementById('w-vtos').style.display = esNC ? 'none' : '';
      var imp = totalForm();
      $('total').textContent = F.importe(imp.total);
      $('imput').textContent = $('letra').value === 'A' ? ' · crédito fiscal ' + F.importe(imp.creditoFiscal) + ' · costo ' + F.importe(imp.costo) : ' · sin crédito fiscal · costo ' + F.importe(imp.costo);
      // Aviso letra / condición del proveedor
      var p = porId(d.proveedores, $('proveedorId').value);
      var aviso = '';
      if (p && p.condicionIVA === 'Monotributo' && $('letra').value !== 'C') aviso = 'Un monotributista emite comprobantes C.';
      if (p && p.condicionIVA === 'RI' && $('letra').value === 'C') aviso = 'Un responsable inscripto le factura A a la sociedad.';
      $('letra').parentNode.querySelector('.ayuda').innerHTML = aviso ? '<span style="color:var(--ambar)">' + aviso + '</span>' : '';
      if (!esNC) { proponerVtos(); dibujarVtos(); }
    }

    function aceptar() {
      var e = [];
      var r = {
        proveedorId: $('proveedorId').value, clase: $('clase').value, letra: $('letra').value,
        numero: $('numero').value.trim(), fecha: F.leerFecha($('fecha').value.trim()), rubro: $('rubro').value.trim(),
        destino: $('destino').value, neto: num('neto'), iva: num('iva'), noGravado: num('noGravado'), percepciones: num('percepciones'),
        observaciones: $('observaciones').value.trim()
      };
      if (!r.proveedorId) e.push('Elegí el proveedor.');
      if (!r.numero) e.push('Falta el número del comprobante.');
      if (!r.fecha) e.push($('fecha').value.trim() ? 'Fecha inválida (dd/mm/aaaa).' : 'Falta la fecha.');
      ['neto', 'iva', 'noGravado', 'percepciones'].forEach(function (k) {
        if ($(k).value.trim() && r[k] === null) e.push('Importe inválido en ' + $(k).parentNode.querySelector('label').textContent.replace(' *', '').toLowerCase() + '.');
        if (r[k] !== null && r[k] < 0) e.push('Los importes van en positivo: la nota de crédito resta sola.');
      });
      if (r.neto === null) e.push('Falta el neto.');
      if (r.letra === 'C' && r.iva) e.push('El comprobante C no discrimina IVA: cargá todo en el neto.');
      var t = C.imputacionCompra(r).total;
      if (!(t > 0)) e.push('El total tiene que ser mayor que cero.');
      var dup = d.comprobantes.filter(function (x) {
        return x !== original && x.proveedorId === r.proveedorId && x.clase === r.clase && x.letra === r.letra && x.numero === r.numero;
      })[0];
      if (dup) e.push('Ese comprobante ya está cargado (' + F.fecha(dup.fecha) + ').');
      if (r.clase === 'nc') {
        r.asociadoId = $('asociadoId').value;
        r.vencimientos = [];
        if (!r.asociadoId) e.push('Elegí el comprobante que ajusta la nota de crédito.');
      } else {
        r.asociadoId = null;
        if (!vtos.length) e.push('Falta al menos un vencimiento de pago.');
        vtos.forEach(function (v, i) {
          if (!v.fecha) e.push('Vencimiento ' + (i + 1) + ': fecha inválida.');
          if (!(v.importe > 0)) e.push('Vencimiento ' + (i + 1) + ': el importe tiene que ser mayor que cero.');
        });
        var s = C.redondear(vtos.reduce(function (a, v) { return a + (v.importe || 0); }, 0));
        if (vtos.length && s !== t) e.push('Los vencimientos suman ' + F.importe(s) + ' y el total es ' + F.importe(t) + '.');
        r.vencimientos = vtos.map(function (v) { return { fecha: v.fecha, importe: v.importe }; });
      }
      if (e.length) { $('errores').innerHTML = e.map(App.escapar).join('<br>'); return; }

      var destino = original;
      if (destino) Object.keys(r).forEach(function (k) { destino[k] = r[k]; });
      else { destino = r; destino.id = nuevoId('m'); d.comprobantes.push(destino); }
      window.Datos.cambio();
      App.toast((original ? 'Comprobante actualizado' : 'Comprobante cargado') + ' (falta guardar)');
      ir('detalle', destino.id);
    }

    ['neto', 'iva', 'noGravado', 'percepciones', 'fecha'].forEach(function (x) {
      $(x).addEventListener('input', actualizar);
      $(x).addEventListener('change', function () {
        var n = F.leerNumero($(x).value);
        if (x !== 'fecha' && n !== null) $(x).value = importeTxt(n);
        actualizar();
      });
    });
    ['letra', 'clase'].forEach(function (x) { $(x).addEventListener('change', actualizar); });
    $('proveedorId').addEventListener('change', function () {
      var p = porId(d.proveedores, $('proveedorId').value);
      if (p && !original) {
        if (p.condicionIVA === 'Monotributo') $('letra').value = 'C';
        if (p.condicionIVA === 'RI') $('letra').value = 'A';
        if (!$('rubro').value && p.rubro) $('rubro').value = p.rubro;
      }
      opcionesAsociado();
      actualizar();
    });
    $('masvto').onclick = function () {
      vtosAuto = false;
      var t = totalForm().total;
      var s = vtos.reduce(function (a, v) { return a + (v.importe || 0); }, 0);
      var ultimo = vtos.length ? vtos[vtos.length - 1].fecha : F.leerFecha($('fecha').value.trim());
      vtos.push({ fecha: ultimo ? C.sumarMeses(ultimo, 1) : null, importe: C.redondear(Math.max(t - s, 0)) || null });
      dibujarVtos();
    };
    $('aceptar').onclick = aceptar;
    $('cancelar').onclick = function () { ir(original ? 'detalle' : 'lista', original ? original.id : null); };
    opcionesAsociado();
    actualizar();
    $(original ? 'numero' : 'proveedorId').focus();
  }

  /* ================= Detalle y pagos ================= */

  function detalle(cont, id, ir) {
    var d = D();
    var c = porId(d.comprobantes, id);
    if (!c) { ir('lista'); return; }
    var p = proveedor(c.proveedorId);
    var imp = C.imputacionCompra(c);
    var e = estado(c);
    var pagos = d.pagos.filter(function (x) { return x.comprobanteId === c.id; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    var ncs = d.comprobantes.filter(function (n) { return n.clase === 'nc' && n.asociadoId === c.id; });
    var asociado = c.asociadoId ? porId(d.comprobantes, c.asociadoId) : null;

    var html = '<h1>' + App.escapar(nombreComp(c)) + ' · ' + App.escapar(p.nombre) + '</h1>' +
      '<p class="bajada">' + NOMBRE_CLASE[c.clase] + ' del ' + F.fecha(c.fecha) + (e ? ' · ' + etiqueta(e.estado) : '') + '</p>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="secundario" id="m-volver">← Compras</button><button id="m-editar">Editar</button>' +
      (!pagos.length && !ncs.length ? '<button class="peligro" id="m-quitar">Quitar</button>' : '') + '</p>';

    html += '<div class="tarjeta"><h2>Datos e imputación</h2><table>' +
      fila('Proveedor', App.escapar(p.nombre) + (p.cuit ? ' · ' + F.cuit(p.cuit) : '')) +
      fila('Rubro · destino', App.escapar(c.rubro || '—') + ' · ' + (c.destino === 'sociedad' ? 'gasto de la sociedad' : 'costo de obra (se activa)')) +
      fila('Neto', F.importe(c.neto || 0)) + fila('IVA', F.importe(c.iva || 0)) +
      (c.noGravado ? fila('No gravado / exento', F.importe(c.noGravado)) : '') +
      (c.percepciones ? fila('Percepciones', F.importe(c.percepciones)) : '') +
      fila('<b>Total</b>', '<b>' + F.importe(imp.total) + '</b>') +
      fila('Crédito fiscal IVA', F.importe(imp.creditoFiscal) + (c.letra !== 'A' ? ' (no es factura A)' : '')) +
      fila(c.destino === 'sociedad' ? 'Gasto' : 'Costo de obra', F.importe(imp.costo)) +
      (asociado ? fila('Ajusta a', '<a href="#" data-ir="' + asociado.id + '">' + App.escapar(nombreComp(asociado)) + '</a>') : '') +
      (ncs.length ? fila('Notas de crédito', ncs.map(function (n) { return '<a href="#" data-ir="' + n.id + '">' + App.escapar(nombreComp(n)) + '</a> ' + F.importe(total(n)); }).join('<br>')) : '') +
      (c.observaciones ? fila('Observaciones', App.escapar(c.observaciones)) : '') + '</table></div>';

    if (e) {
      html += '<div class="tarjeta"><h2>Vencimientos</h2><table><thead><tr><th>Vence</th><th class="num">Importe</th><th class="num">Cancelado</th><th class="num">Saldo</th><th>Estado</th></tr></thead><tbody>' +
        e.vencimientos.map(function (v) {
          return '<tr><td>' + F.fecha(v.fecha) + '</td><td class="num">' + F.importe(v.importe) + '</td><td class="num">' + F.importe(v.aplicado) +
            '</td><td class="num">' + F.importe(v.saldo) + '</td><td>' + etiqueta(v.estado) + (v.estado === 'vencido' ? ' hace ' + (-v.dias) + ' días' : v.estado === 'por vencer' ? ' en ' + v.dias + ' días' : '') + '</td></tr>';
        }).join('') + '</tbody><tfoot><tr><th>Total</th><th class="num">' + F.importe(e.total) + '</th><th class="num">' + F.importe(C.redondear(e.pagado + e.notasCredito)) +
        '</th><th class="num">' + F.importe(e.saldo) + '</th><th></th></tr></tfoot></table>' +
        (e.pagadoDeMas ? '<p class="ayuda" style="color:var(--rojo)">Se canceló de más: revisá los pagos.</p>' : '') + '</div>';

      html += '<div class="tarjeta"><h2>Pagos</h2>';
      if (pagos.length) {
        html += '<table><thead><tr><th>Fecha</th><th>Medio</th><th>Referencia</th><th class="num">Pagado</th><th class="num">Ret. Ganancias</th><th class="num">Ret. IIBB</th><th class="num">Otras ret.</th><th class="num">Cancela</th><th></th></tr></thead><tbody>' +
          pagos.map(function (x) {
            return '<tr><td>' + F.fecha(x.fecha) + '</td><td>' + F.medioPago(x.medio) + '</td><td>' + App.escapar(x.referencia || '') + '</td><td class="num">' + F.importe(x.importe) +
              '</td><td class="num">' + F.importe(x.retGanancias || 0) + '</td><td class="num">' + F.importe(x.retIIBB || 0) + '</td><td class="num">' + F.importe(x.retOtras || 0) +
              '</td><td class="num">' + F.importe(C.canceladoPorPago(x)) + '</td><td class="num"><button class="chico peligro" data-qpago="' + x.id + '">Quitar</button></td></tr>';
          }).join('') + '</tbody></table>';
      } else {
        html += '<p class="bajada">Todavía no hay pagos.</p>';
      }
      if (e.saldo > 0) {
        html += '<h2 style="margin-top:18px">Registrar pago</h2><div class="campos">' +
          campo('pfecha', 'Fecha *', input('pfecha', F.fecha(F.hoyISO()), ' placeholder="dd/mm/aaaa"')) +
          campo('pmedio', 'Medio de pago *', select('pmedio', F.MEDIOS_PAGO, 'transferencia')) +
          campo('pref', 'Referencia', input('pref', '', ' placeholder="N° de operación, cheque, banco"')) +
          campo('pimporte', 'Importe pagado *', input('pimporte', importeTxt(e.saldo), ' class="numero" inputmode="decimal"'), 'Lo que sale del banco o la caja.') +
          campo('pganancias', 'Retención Ganancias (RG 830)', input('pganancias', '', ' class="numero" inputmode="decimal"'), 'La escala de la RG 830 todavía no está cargada: se ingresa a mano.') +
          campo('piibb', 'Retención IIBB', input('piibb', '', ' class="numero" inputmode="decimal"'), 'Si ARBA designa agente a la sociedad.') +
          campo('potras', 'Otras retenciones', input('potras', '', ' class="numero" inputmode="decimal"')) +
          '</div><p id="m-pcancela" class="ayuda" style="margin-top:10px"></p><div class="ayuda" id="m-perrores" style="color:var(--rojo)"></div>' +
          '<p><button id="m-pagar">Registrar pago</button></p>';
      }
      html += '</div>';
    }

    cont.innerHTML = html;
    var $ = function (x) { return document.getElementById('m-' + x); };
    $('volver').onclick = function () { ir('lista'); };
    $('editar').onclick = function () { ir('form', c.id); };
    cont.querySelectorAll('[data-ir]').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); ir('detalle', a.getAttribute('data-ir')); }; });
    if ($('quitar')) $('quitar').onclick = function () {
      App.preguntar('Quitar comprobante', '<p>¿Quito <b>' + App.escapar(nombreComp(c)) + '</b> de ' + App.escapar(p.nombre) + '? No tiene pagos. Queda en el último backup hasta que guardes.</p>',
        [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }]).then(function (ok) {
        if (!ok) return;
        d.comprobantes = d.comprobantes.filter(function (x) { return x.id !== c.id; });
        window.Datos.cambio();
        ir('lista');
      });
    };
    cont.querySelectorAll('[data-qpago]').forEach(function (b) {
      b.onclick = function () {
        App.preguntar('Quitar pago', '<p>¿Quito este pago? El saldo del comprobante vuelve a subir.</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }]).then(function (ok) {
          if (!ok) return;
          d.pagos = d.pagos.filter(function (x) { return x.id !== b.getAttribute('data-qpago'); });
          window.Datos.cambio();
          detalle(cont, id, ir);
        });
      };
    });

    if ($('pagar')) {
      var leerPago = function () {
        var n = function (x) { var t = $(x).value.trim(); return t ? F.leerNumero(t) : 0; };
        return { fecha: F.leerFecha($('pfecha').value.trim()), medio: $('pmedio').value, referencia: $('pref').value.trim(),
          importe: n('pimporte'), retGanancias: n('pganancias'), retIIBB: n('piibb'), retOtras: n('potras') };
      };
      var mostrarCancela = function () {
        var x = leerPago();
        var canc = C.canceladoPorPago(x);
        $('pcancela').innerHTML = 'Cancela <b>' + F.importe(canc) + '</b> del saldo de ' + F.importe(e.saldo) + (canc > e.saldo ? ' <span style="color:var(--rojo)">· supera el saldo</span>' : '');
      };
      ['pimporte', 'pganancias', 'piibb', 'potras'].forEach(function (x) { $(x).addEventListener('input', mostrarCancela); });
      mostrarCancela();
      $('pagar').onclick = function () {
        var x = leerPago(), err = [];
        if (!x.fecha) err.push('Fecha del pago inválida (dd/mm/aaaa).');
        ['pimporte', 'pganancias', 'piibb', 'potras'].forEach(function (k) {
          if ($(k).value.trim() && F.leerNumero($(k).value) === null) err.push('Hay un importe inválido.');
        });
        if ([x.importe, x.retGanancias, x.retIIBB, x.retOtras].some(function (v) { return v < 0; })) err.push('Los importes van en positivo.');
        var canc = C.canceladoPorPago(x);
        if (!(canc > 0)) err.push('El pago tiene que cancelar algo.');
        if (canc > e.saldo) err.push('El pago cancela ' + F.importe(canc) + ' y el saldo es ' + F.importe(e.saldo) + '.');
        if (err.length) { $('perrores').innerHTML = err.map(App.escapar).join('<br>'); return; }
        var registrar = function (forzado) {
          x.id = nuevoId('g');
          x.comprobanteId = c.id;
          x.proveedorId = c.proveedorId;
          if (forzado) x.pagadoConDocIncompleta = true;
          d.pagos.push(x);
          window.Datos.cambio();
          App.toast('Pago registrado (falta guardar)');
          detalle(cont, id, ir);
        };
        // R8: contratista con documentación del mes incompleta → pago retenido salvo confirmación
        var control = window.ControlContratista ? window.ControlContratista(c.proveedorId, c.fecha.slice(0, 7)) : null;
        if (control && !control.completo) {
          App.preguntar('Pago retenido', '<p>' + App.escapar(p.nombre) + ' no presentó toda la documentación de ' + F.periodo(c.fecha.slice(0, 7)) + ':</p><ul>' +
            control.faltan.map(function (f) { return '<li>' + App.escapar(f) + '</li>'; }).join('') + '</ul>' +
            '<p>Si pagás igual, la sociedad puede responder solidariamente por las deudas laborales del contratista (art. 30 LCT).</p>',
            [{ texto: 'No pagar', valor: false, clase: 'secundario' }, { texto: 'Ver legajo', valor: 'legajo', clase: 'secundario' }, { texto: 'Pagar igual', valor: true, clase: 'peligro' }])
            .then(function (v) { if (v === 'legajo') App.ir('contratistas/' + c.proveedorId); else if (v) registrar(true); });
          return;
        }
        registrar(false);
      };
    }
  }

  /* ================= Agenda de pagos ================= */

  function agenda(cont, ir) {
    var d = D();
    var filas = [];
    d.comprobantes.filter(function (c) { return c.clase !== 'nc'; }).forEach(function (c) {
      estado(c).vencimientos.forEach(function (v) { if (v.saldo > 0) filas.push({ c: c, v: v }); });
    });
    filas.sort(function (a, b) { return a.v.fecha < b.v.fecha ? -1 : 1; });
    var tot = { vencido: 0, 'por vencer': 0, resto: 0 };
    filas.forEach(function (f) { tot[f.v.estado === 'vencido' || f.v.estado === 'por vencer' ? f.v.estado : 'resto'] += f.v.saldo; });

    var html = '<h1>Compras y pagos</h1><p class="bajada">Agenda de pagos: todos los vencimientos con saldo, del más viejo al más nuevo.</p>' + pestanas('agenda') +
      '<div class="cifras"><div class="cifra"><span>Vencido</span><b style="color:var(--rojo)">' + F.importe(C.redondear(tot.vencido)) + '</b></div>' +
      '<div class="cifra"><span>Vence en ' + diasAviso() + ' días</span><b style="color:var(--ambar)">' + F.importe(C.redondear(tot['por vencer'])) + '</b></div>' +
      '<div class="cifra"><span>Más adelante</span><b>' + F.importe(C.redondear(tot.resto)) + '</b></div></div>';
    if (!filas.length) html += '<div class="tarjeta"><p class="bajada" style="margin:0">No hay pagos pendientes.</p></div>';
    else {
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Vence</th><th>Días</th><th>Proveedor</th><th>Comprobante</th><th class="num">A pagar</th><th>Estado</th><th></th></tr></thead><tbody>' +
        filas.map(function (f) {
          return '<tr><td>' + F.fecha(f.v.fecha) + '</td><td>' + (f.v.dias < 0 ? 'hace ' + (-f.v.dias) : f.v.dias === 0 ? 'hoy' : 'en ' + f.v.dias) + '</td><td>' +
            App.escapar(proveedor(f.c.proveedorId).nombre) + '</td><td>' + App.escapar(nombreComp(f.c)) + '</td><td class="num">' + F.importe(f.v.saldo) +
            '</td><td>' + etiqueta(f.v.estado) + '</td><td class="num"><button class="chico" data-ver="' + f.c.id + '">Pagar</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    cont.innerHTML = html;
    enlazarPestanas(cont, ir);
    cont.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { ir('detalle', b.getAttribute('data-ver')); }; });
  }

  /* ================= Cuenta corriente ================= */

  var ctaProveedor = '';

  function ctacte(cont, ir) {
    var d = D();
    var provs = d.proveedores.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    if (!ctaProveedor && provs.length) ctaProveedor = provs[0].id;
    var html = '<h1>Compras y pagos</h1><p class="bajada">Cuenta corriente: comprobantes y pagos del proveedor, con el saldo a pagar acumulado.</p>' + pestanas('ctacte') +
      '<div class="campo" style="width:300px;margin-bottom:14px"><label for="m-cprov">Proveedor</label>' + select('cprov', provs.map(function (p) { return [p.id, p.nombre]; }), ctaProveedor) + '</div>';
    var movs = [];
    d.comprobantes.filter(function (c) { return c.proveedorId === ctaProveedor; }).forEach(function (c) {
      var t = total(c);
      movs.push({ fecha: c.fecha, orden: 0, concepto: NOMBRE_CLASE[c.clase] + ' ' + c.letra + ' ' + c.numero, id: c.id,
        debe: c.clase === 'nc' ? 0 : t, haber: c.clase === 'nc' ? t : 0 });
    });
    d.pagos.filter(function (x) { return x.proveedorId === ctaProveedor; }).forEach(function (x) {
      var comp = porId(d.comprobantes, x.comprobanteId);
      var ret = C.redondear(C.canceladoPorPago(x) - x.importe);
      movs.push({ fecha: x.fecha, orden: 1, concepto: 'Pago ' + F.medioPago(x.medio).toLowerCase() + (comp ? ' · ' + nombreComp(comp) : '') + (ret ? ' (incluye retenciones ' + F.importe(ret) + ')' : ''),
        id: x.comprobanteId, debe: 0, haber: C.canceladoPorPago(x) });
    });
    movs.sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.orden - b.orden; });
    if (!movs.length) html += '<div class="tarjeta"><p class="bajada" style="margin:0">Sin movimientos.</p></div>';
    else {
      var saldo = 0, td = 0, th = 0;
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Comprobantes</th><th class="num">Pagos y NC</th><th class="num">Saldo a pagar</th></tr></thead><tbody>' +
        movs.map(function (m) {
          saldo = C.redondear(saldo + m.debe - m.haber); td += m.debe; th += m.haber;
          return '<tr><td>' + F.fecha(m.fecha) + '</td><td><a href="#" data-ver="' + m.id + '">' + App.escapar(m.concepto) + '</a></td><td class="num">' + (m.debe ? F.importe(m.debe) : '') +
            '</td><td class="num">' + (m.haber ? F.importe(m.haber) : '') + '</td><td class="num">' + F.importe(saldo, { parentesis: true }) + '</td></tr>';
        }).join('') + '</tbody><tfoot><tr><th colspan="2">Totales</th><th class="num">' + F.importe(C.redondear(td)) + '</th><th class="num">' + F.importe(C.redondear(th)) +
        '</th><th class="num">' + F.importe(saldo, { parentesis: true }) + '</th></tr></tfoot></table></div>';
    }
    cont.innerHTML = html;
    enlazarPestanas(cont, ir);
    var sel = document.getElementById('m-cprov');
    if (sel) sel.onchange = function () { ctaProveedor = sel.value; ctacte(cont, ir); };
    cont.querySelectorAll('[data-ver]').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); ir('detalle', a.getAttribute('data-ver')); }; });
  }

  /* ================= Vista ================= */

  window.VistaCompras = function (cont) {
    function ir(modo, id) {
      if (modo === 'form') formulario(cont, id, ir);
      else if (modo === 'detalle') detalle(cont, id, ir);
      else if (modo === 'agenda') agenda(cont, ir);
      else if (modo === 'ctacte') ctacte(cont, ir);
      else lista(cont, ir);
      cont.scrollTop = 0;
    }
    ir('lista');
  };
})();
