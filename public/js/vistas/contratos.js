/* Contratos (boletos de compraventa) y su plan de cuotas.
   El plan se genera a valores base; el ajuste CAC y la factura se calculan al cobrar (R1–R3).
   Sellos del boleto (R5) y seguro del art. 2071, optativo (R9). */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  var MODALIDADES = [['contado', 'Contado'], ['cuotas', 'Anticipo + cuotas'], ['financiacion', 'Financiación propia (con interés)']];
  // Campos que definen el plan: si el contrato tiene cobros, no se pueden cambiar.
  var CAMPOS_PLAN = ['precio', 'moneda', 'ivaIncluido', 'modalidad', 'anticipoPct', 'cantCuotas', 'fechaBoleto', 'fechaPrimeraCuota'];

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function cuotasDe(id) {
    return D().cuotas.filter(function (q) { return q.contratoId === id; }).sort(function (a, b) { return a.nro - b.nro; });
  }
  function tieneCobros(id) { return (D().cobros || []).some(function (c) { return c.contratoId === id; }); }
  function nuevoId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function dinero(n, moneda) {
    if (typeof n !== 'number') return '';
    return moneda === 'USD' ? 'US$ ' + F.numero(n, 2) : F.importe(n);
  }

  function estadoCuota(q) {
    if (q.estado === 'cobrada') return 'cobrada';
    return q.vencimiento < F.hoyISO() ? 'vencida' : 'pendiente';
  }

  function estadoContrato(c) {
    if (c.anulado) return 'anulado';
    if (c.fechaEscritura) return 'escriturado';
    if (c.fechaPosesion) return 'con posesión';
    return 'boleto';
  }

  function nombreModalidad(c) {
    if (c.modalidad === 'contado') return 'Contado';
    var n = c.cantCuotas + ' cuota' + (c.cantCuotas === 1 ? '' : 's');
    if (c.modalidad === 'financiacion') return 'Financiación: ' + (c.anticipoPct ? F.porcentaje(c.anticipoPct) + ' + ' : '') + n;
    return (c.anticipoPct ? F.porcentaje(c.anticipoPct) + ' + ' : '') + n;
  }

  function etiquetaUnidad(id) {
    var u = porId(D().unidades, id);
    return u ? u.codigo : '(unidad quitada)';
  }
  function etiquetaComprador(id) {
    var c = porId(D().compradores, id);
    return c ? c.nombre : '(comprador quitado)';
  }

  /* ================= Lista ================= */

  function lista(cont, ir) {
    var d = D();
    var html = '<h1>Contratos y cuotas</h1><p class="bajada">Boletos de compraventa y su plan de cuotas a valores base. El ajuste por CAC y la factura se calculan al cobrar.</p>';
    if (!d.unidades.length || !d.compradores.length) {
      html += '<div class="aviso"><p>Para cargar un contrato primero tiene que haber ' +
        (!d.unidades.length ? '<a href="#/unidades">unidades</a>' : '') + (!d.unidades.length && !d.compradores.length ? ' y ' : '') +
        (!d.compradores.length ? '<a href="#/compradores">compradores</a>' : '') + ' cargados.</p></div>';
    } else {
      html += '<p><button id="k-nuevo">Nuevo contrato</button></p>';
    }
    var filas = d.contratos.slice().sort(function (a, b) { return a.fechaBoleto < b.fechaBoleto ? 1 : -1; });
    if (!filas.length) {
      html += '<div class="tarjeta"><p class="bajada" style="margin:0">Todavía no hay contratos cargados.</p></div>';
    } else {
      html += '<div class="tarjeta" style="max-width:none"><table><thead><tr><th>Unidad</th><th>Comprador</th><th>Boleto</th>' +
        '<th class="num">Precio</th><th>Modalidad</th><th class="num">Cuotas cobradas</th><th class="num">Vencidas</th><th>Estado</th><th></th></tr></thead><tbody>';
      filas.forEach(function (c) {
        var qs = cuotasDe(c.id);
        var cobradas = qs.filter(function (q) { return q.estado === 'cobrada'; }).length;
        var vencidas = c.anulado ? 0 : qs.filter(function (q) { return estadoCuota(q) === 'vencida'; }).length;
        var est = estadoContrato(c);
        html += '<tr' + (c.anulado ? ' style="opacity:.55"' : '') + '><td><b>' + App.escapar(etiquetaUnidad(c.unidadId)) + '</b></td><td>' +
          App.escapar(etiquetaComprador(c.compradorId)) + '</td><td>' + F.fecha(c.fechaBoleto) + '</td><td class="num">' + dinero(c.precio, c.moneda) +
          '</td><td>' + nombreModalidad(c) + '</td><td class="num">' + cobradas + ' de ' + qs.length + '</td><td class="num">' +
          (vencidas ? '<span class="etiqueta pendiente">' + vencidas + '</span>' : '0') + '</td><td><span class="etiqueta ' +
          (est === 'anulado' ? 'pendiente' : 'ok') + '">' + est + '</span></td><td class="num"><button class="chico secundario" data-ver="' + c.id + '">Ver</button></td></tr>';
      });
      html += '</tbody></table></div>';
    }
    cont.innerHTML = html;
    var n = document.getElementById('k-nuevo');
    if (n) n.onclick = function () { ir('form', null); };
    cont.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { ir('detalle', b.getAttribute('data-ver')); }; });
  }

  /* ================= Formulario ================= */

  function campo(id, etiqueta, control, ayuda) {
    return '<div class="campo" id="w-' + id + '"><label for="k-' + id + '">' + etiqueta + '</label>' + control +
      (ayuda ? '<div class="ayuda">' + ayuda + '</div>' : '') + '</div>';
  }
  function input(id, valor, extra) {
    return '<input id="k-' + id + '" value="' + App.escapar(valor == null ? '' : valor) + '"' + (extra || '') + '>';
  }
  function select(id, opciones, valor) {
    return '<select id="k-' + id + '">' + opciones.map(function (o) {
      return '<option value="' + App.escapar(o[0]) + '"' + (String(o[0]) === String(valor) ? ' selected' : '') + '>' + App.escapar(o[1]) + '</option>';
    }).join('') + '</select>';
  }
  function num(v) { return typeof v === 'number' ? F.numero(v, 2).replace(/,?0+$/, '') : ''; }

  function formulario(cont, id, ir) {
    var d = D();
    var p = d.parametros;
    var original = id ? porId(d.contratos, id) : null;
    var c = original || {
      moneda: 'ARS', ivaIncluido: false, congelaPrecio: p.congelaPrecio !== false, modalidad: 'cuotas',
      indice: 'CAC', mesAjuste: p.mesAjusteCAC || 'cobro', seguroPactado: false, poliza2071: {}
    };
    var bloqueado = original && tieneCobros(original.id);
    var dis = bloqueado ? ' disabled' : '';
    var pol = c.poliza2071 || {};

    // Unidades libres + la del contrato que se edita
    var ocupadas = d.contratos.filter(function (k) { return !k.anulado && (!original || k.id !== original.id); }).map(function (k) { return k.unidadId; });
    var unidades = d.unidades.filter(function (u) { return ocupadas.indexOf(u.id) < 0; })
      .sort(function (a, b) { return String(a.codigo).localeCompare(String(b.codigo), 'es', { numeric: true }); })
      .map(function (u) { return [u.id, u.codigo + ' · ' + F.importe(u.precioLista)]; });
    var compradores = d.compradores.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); })
      .map(function (k) { return [k.id, k.nombre]; });

    var pctProyecto = typeof p.pctTerrenoIVA === 'number' ? F.porcentaje(p.pctTerrenoIVA) : 'a completar';

    var html = '<h1>' + (original ? 'Editar contrato' : 'Nuevo contrato') + '</h1><p class="bajada">Los campos con * son obligatorios.</p>';
    if (bloqueado) html += '<div class="aviso"><p>Este contrato ya tiene cobros: el precio, la modalidad y el plan de cuotas no se pueden cambiar.</p></div>';

    html += '<div class="tarjeta"><h2>Partes y precio</h2><div class="campos">' +
      campo('unidadId', 'Unidad *', select('unidadId', [['', 'Elegir…']].concat(unidades), c.unidadId), 'Solo aparecen las unidades sin contrato vigente.') +
      campo('compradorId', 'Comprador *', select('compradorId', [['', 'Elegir…']].concat(compradores), c.compradorId)) +
      campo('fechaBoleto', 'Fecha del boleto *', input('fechaBoleto', F.fecha(c.fechaBoleto), ' placeholder="dd/mm/aaaa"' + dis)) +
      campo('precio', 'Precio *', input('precio', c.precio != null ? F.numero(c.precio, 2) : '', ' class="numero" inputmode="decimal"' + dis)) +
      campo('moneda', 'Moneda', select('moneda', [['ARS', 'Pesos'], ['USD', 'Dólares']], c.moneda).replace('<select', '<select' + dis),
        'En dólares se factura en pesos al tipo de cambio del día del cobro.') +
      campo('ivaIncluido', 'IVA', select('ivaIncluido', [['false', 'Precio más IVA'], ['true', 'IVA incluido']], String(!!c.ivaIncluido)).replace('<select', '<select' + dis)) +
      campo('pctTerrenoIVA', '% de terreno para IVA', input('pctTerrenoIVA', num(c.pctTerrenoIVA), ' class="numero" inputmode="decimal" placeholder="El del proyecto: ' + pctProyecto + '"'),
        'Vacío: usa el del proyecto (' + pctProyecto + ').') +
      campo('congelaPrecio', 'Cada cobro congela precio <span class="etiqueta pendiente">Pendiente #2</span>',
        select('congelaPrecio', [['true', 'Sí: se factura cada cobro'], ['false', 'No: IVA en la posesión o escritura']], String(c.congelaPrecio !== false))) +
      '</div></div>';

    html += '<div class="tarjeta"><h2>Forma de pago</h2><div class="campos">' +
      campo('modalidad', 'Modalidad *', select('modalidad', MODALIDADES, c.modalidad).replace('<select', '<select' + dis)) +
      campo('anticipoPct', '% de anticipo', input('anticipoPct', num(c.anticipoPct), ' class="numero" inputmode="decimal" placeholder="0"' + dis), 'Se paga con el boleto.') +
      campo('cantCuotas', 'Cantidad de cuotas *', input('cantCuotas', c.cantCuotas, ' class="numero" inputmode="numeric"' + dis)) +
      campo('fechaPrimeraCuota', 'Vencimiento de la primera cuota *', input('fechaPrimeraCuota', F.fecha(c.fechaPrimeraCuota), ' placeholder="dd/mm/aaaa"' + dis), 'Las siguientes vencen el mismo día de cada mes.') +
      campo('tasaInteres', 'Tasa de interés anual (%)', input('tasaInteres', num(c.tasaInteres), ' class="numero" inputmode="decimal"'),
        'Se guarda, pero el cálculo de intereses todavía no está definido (método y si van dentro de la cuota).') +
      '</div><div id="k-previa" class="ayuda" style="margin-top:14px;font-size:13px"></div></div>';

    html += '<div class="tarjeta"><h2>Ajuste por índice</h2><div class="campos">' +
      campo('indice', 'Índice', select('indice', [['CAC', 'CAC'], ['ninguno', 'Sin ajuste']], c.indice)) +
      campo('mesBaseIndice', 'Mes base del índice *', '<input id="k-mesBaseIndice" type="month" value="' + App.escapar(c.mesBaseIndice || '') + '">',
        'El índice de este mes es el 100% del contrato.') +
      campo('mesAjuste', 'Índice para ajustar cada cobro', select('mesAjuste', [['cobro', 'El del mes del cobro'], ['anterior', 'El del mes anterior']], c.mesAjuste)) +
      '</div></div>';

    html += '<div class="tarjeta"><h2>Posesión y escritura</h2><div class="campos">' +
      campo('fechaPosesion', 'Fecha de posesión', input('fechaPosesion', F.fecha(c.fechaPosesion), ' placeholder="dd/mm/aaaa"'),
        'Con la posesión nace el IVA por todo el saldo de precio no facturado.') +
      campo('fechaEscritura', 'Fecha de escritura', input('fechaEscritura', F.fecha(c.fechaEscritura), ' placeholder="dd/mm/aaaa"')) +
      '</div></div>';

    html += '<div class="tarjeta"><h2>Seguro del art. 2071 CCyC</h2><p class="bajada" style="margin-bottom:12px">Optativo desde el Decreto 1017/2024: se carga solo si las partes lo pactaron.</p><div class="campos">' +
      campo('seguroPactado', 'Seguro', select('seguroPactado', [['false', 'No se pactó'], ['true', 'Se pactó']], String(!!c.seguroPactado))) +
      campo('polCompania', 'Compañía *', input('polCompania', pol.compania)) +
      campo('polNumero', 'Número de póliza', input('polNumero', pol.numero)) +
      campo('polSuma', 'Suma asegurada', input('polSuma', pol.sumaAsegurada != null ? F.numero(pol.sumaAsegurada, 2) : '', ' class="numero" inputmode="decimal"')) +
      campo('polDesde', 'Vigencia desde', input('polDesde', F.fecha(pol.vigenciaDesde), ' placeholder="dd/mm/aaaa"')) +
      campo('polHasta', 'Vigencia hasta *', input('polHasta', F.fecha(pol.vigenciaHasta), ' placeholder="dd/mm/aaaa"')) +
      '</div></div>';

    html += '<div class="tarjeta"><div class="campos">' + campo('observaciones', 'Observaciones', input('observaciones', c.observaciones)) + '</div>' +
      '<div class="ayuda" id="k-errores" style="color:var(--rojo);margin-top:12px"></div>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button id="k-aceptar">Aceptar</button><button class="secundario" id="k-cancelar">Cancelar</button></div></div>';

    cont.innerHTML = html;
    var $ = function (x) { return document.getElementById('k-' + x); };

    function visibles() {
      var mod = $('modalidad').value;
      var cuotas = mod !== 'contado';
      ['anticipoPct', 'cantCuotas', 'fechaPrimeraCuota'].forEach(function (x) { document.getElementById('w-' + x).style.display = cuotas ? '' : 'none'; });
      document.getElementById('w-tasaInteres').style.display = mod === 'financiacion' ? '' : 'none';
      var cac = $('indice').value === 'CAC';
      ['mesBaseIndice', 'mesAjuste'].forEach(function (x) { document.getElementById('w-' + x).style.display = cac ? '' : 'none'; });
      var seg = $('seguroPactado').value === 'true';
      ['polCompania', 'polNumero', 'polSuma', 'polDesde', 'polHasta'].forEach(function (x) { document.getElementById('w-' + x).style.display = seg ? '' : 'none'; });
      previa();
    }

    function previa() {
      var r = leer(true);
      var el = $('previa');
      var plan = C.generarPlan(r.c);
      if (plan.error) { el.textContent = 'Plan: ' + plan.error.toLowerCase() + '.'; return; }
      var qs = plan.cuotas;
      var cero = qs[0].nro === 0 ? qs[0] : null;
      var resto = qs.filter(function (q) { return q.nro > 0; });
      var txt = 'Plan: ';
      if (r.c.modalidad === 'contado') txt += 'pago único de ' + dinero(qs[0].importeBase, r.c.moneda) + ' el ' + F.fecha(qs[0].vencimiento) + '.';
      else {
        if (cero) txt += 'anticipo de ' + dinero(cero.importeBase, r.c.moneda) + ' el ' + F.fecha(cero.vencimiento) + ' y ';
        txt += resto.length + ' cuota' + (resto.length === 1 ? '' : 's') + ' de ' + dinero(resto[0].importeBase, r.c.moneda) +
          ', del ' + F.fecha(resto[0].vencimiento) + ' al ' + F.fecha(resto[resto.length - 1].vencimiento) + '.';
        if (resto[resto.length - 1].importeBase !== resto[0].importeBase) txt += ' La última es de ' + dinero(resto[resto.length - 1].importeBase, r.c.moneda) + ' por redondeo.';
      }
      el.innerHTML = '<b>' + App.escapar(txt) + '</b>';
    }

    // Lee el formulario. silencioso: para la vista previa (no junta errores de formato).
    function leer(silencioso) {
      var e = [];
      function fecha(x, nombre, req) {
        var t = $(x).value.trim();
        if (!t) { if (req) e.push('Falta ' + nombre + '.'); return null; }
        var iso = F.leerFecha(t);
        if (!iso) e.push(nombre.charAt(0).toUpperCase() + nombre.slice(1) + ': fecha inválida (dd/mm/aaaa).');
        return iso;
      }
      function numero(x, nombre, req) {
        var t = $(x).value.trim();
        if (!t) { if (req) e.push('Falta ' + nombre + '.'); return null; }
        var n = F.leerNumero(t);
        if (n === null) e.push(nombre.charAt(0).toUpperCase() + nombre.slice(1) + ': no es un número válido.');
        return n;
      }
      var r = {
        unidadId: $('unidadId').value, compradorId: $('compradorId').value,
        fechaBoleto: fecha('fechaBoleto', 'la fecha del boleto', true),
        precio: numero('precio', 'el precio', true),
        moneda: $('moneda').value, ivaIncluido: $('ivaIncluido').value === 'true',
        pctTerrenoIVA: numero('pctTerrenoIVA', 'el % de terreno', false),
        congelaPrecio: $('congelaPrecio').value === 'true',
        modalidad: $('modalidad').value,
        indice: $('indice').value,
        mesBaseIndice: $('mesBaseIndice').value || null,
        mesAjuste: $('mesAjuste').value,
        fechaPosesion: fecha('fechaPosesion', 'la fecha de posesión', false),
        fechaEscritura: fecha('fechaEscritura', 'la fecha de escritura', false),
        seguroPactado: $('seguroPactado').value === 'true',
        observaciones: $('observaciones').value.trim()
      };
      if (r.modalidad !== 'contado') {
        r.anticipoPct = numero('anticipoPct', 'el % de anticipo', false);
        if (r.anticipoPct === null) r.anticipoPct = 0;
        r.cantCuotas = numero('cantCuotas', 'la cantidad de cuotas', true);
        r.fechaPrimeraCuota = fecha('fechaPrimeraCuota', 'el vencimiento de la primera cuota', true);
      } else {
        r.anticipoPct = null; r.cantCuotas = null; r.fechaPrimeraCuota = null;
      }
      r.tasaInteres = r.modalidad === 'financiacion' ? numero('tasaInteres', 'la tasa de interés', false) : null;
      if (r.indice !== 'CAC') r.mesBaseIndice = null;
      r.poliza2071 = r.seguroPactado ? {
        compania: $('polCompania').value.trim(), numero: $('polNumero').value.trim(),
        sumaAsegurada: numero('polSuma', 'la suma asegurada', false),
        vigenciaDesde: fecha('polDesde', 'el inicio de vigencia', false),
        vigenciaHasta: fecha('polHasta', 'el fin de vigencia', true)
      } : null;
      return { c: r, errores: silencioso ? [] : e };
    }

    function validar(r) {
      var e = r.errores, c = r.c;
      if (!c.compradorId) e.unshift('Elegí el comprador.');
      if (!c.unidadId) e.unshift('Elegí la unidad.');
      if (c.precio !== null && c.precio <= 0) e.push('El precio tiene que ser mayor que cero.');
      if (c.pctTerrenoIVA !== null && (c.pctTerrenoIVA < 0 || c.pctTerrenoIVA >= 100)) e.push('El % de terreno tiene que estar entre 0 y menos de 100.');
      if (c.modalidad !== 'contado') {
        if (c.anticipoPct !== null && (c.anticipoPct < 0 || c.anticipoPct >= 100)) e.push('El % de anticipo tiene que estar entre 0 y menos de 100 (100% es contado).');
        if (c.cantCuotas !== null && (c.cantCuotas < 1 || Math.floor(c.cantCuotas) !== c.cantCuotas)) e.push('La cantidad de cuotas tiene que ser un número entero mayor que cero.');
        if (c.fechaPrimeraCuota && c.fechaBoleto && c.fechaPrimeraCuota < c.fechaBoleto) e.push('La primera cuota no puede vencer antes del boleto.');
      }
      if (c.tasaInteres !== null && c.tasaInteres < 0) e.push('La tasa de interés no puede ser negativa.');
      if (c.indice === 'CAC' && !c.mesBaseIndice) e.push('Falta el mes base del índice CAC.');
      if (c.fechaPosesion && c.fechaBoleto && c.fechaPosesion < c.fechaBoleto) e.push('La posesión no puede ser anterior al boleto.');
      if (c.fechaEscritura && c.fechaBoleto && c.fechaEscritura < c.fechaBoleto) e.push('La escritura no puede ser anterior al boleto.');
      if (c.seguroPactado) {
        if (!c.poliza2071.compania) e.push('Falta la compañía de la póliza.');
        if (c.poliza2071.vigenciaDesde && c.poliza2071.vigenciaHasta && c.poliza2071.vigenciaHasta < c.poliza2071.vigenciaDesde) e.push('La vigencia de la póliza termina antes de empezar.');
      }
      return e;
    }

    function aceptar() {
      var r = leer(false);
      // Con cobros, los campos del plan quedan como estaban
      if (bloqueado) CAMPOS_PLAN.forEach(function (k) { r.c[k] = original[k]; });
      var errores = validar(r);
      if (errores.length) { $('errores').innerHTML = errores.map(App.escapar).join('<br>'); return; }
      var c = r.c;
      c.anteriorPH = C.esAnteriorPH(c.fechaBoleto, d.proyecto.fechaAfectacionPH);

      var regenerar = !bloqueado && (!original || CAMPOS_PLAN.some(function (k) { return original[k] !== c[k]; }));
      var plan = regenerar ? C.generarPlan(c) : null;
      if (plan && plan.error) { $('errores').textContent = plan.error; return; }

      var destino = original;
      if (destino) Object.keys(c).forEach(function (k) { destino[k] = c[k]; });
      else { destino = c; destino.id = nuevoId('k'); destino.anulado = false; d.contratos.push(destino); }

      if (plan) {
        d.cuotas = d.cuotas.filter(function (q) { return q.contratoId !== destino.id; });
        plan.cuotas.forEach(function (q) {
          d.cuotas.push({ id: nuevoId('q'), contratoId: destino.id, nro: q.nro, vencimiento: q.vencimiento, importeBase: q.importeBase, estado: 'pendiente' });
        });
      }
      window.Datos.cambio();
      App.toast((original ? 'Contrato actualizado' : 'Contrato cargado') + (plan ? ', con su plan de cuotas' : '') + ' (falta guardar)');
      ir('detalle', destino.id);
    }

    ['modalidad', 'indice', 'seguroPactado'].forEach(function (x) { $(x).addEventListener('change', visibles); });
    ['precio', 'anticipoPct', 'cantCuotas', 'fechaBoleto', 'fechaPrimeraCuota', 'moneda'].forEach(function (x) { $(x).addEventListener('input', previa); $(x).addEventListener('change', previa); });
    $('unidadId').addEventListener('change', function () {
      // Sugerir el precio de lista de la unidad si el precio está vacío
      var u = porId(d.unidades, $('unidadId').value);
      if (u && !$('precio').value && !bloqueado) { $('precio').value = F.numero(u.precioLista, 2); previa(); }
    });
    $('aceptar').onclick = aceptar;
    $('cancelar').onclick = function () { ir(original ? 'detalle' : 'lista', original ? original.id : null); };
    visibles();
    $(original ? 'compradorId' : 'unidadId').focus();
  }

  /* ================= Detalle ================= */

  function fila(etiqueta, valor) {
    return '<tr><th style="width:42%;background:none;color:var(--suave);font-weight:400">' + etiqueta + '</th><td>' + valor + '</td></tr>';
  }

  function detalle(cont, id, ir) {
    var d = D();
    var c = porId(d.contratos, id);
    if (!c) { ir('lista'); return; }
    var p = d.parametros;
    var comp = porId(d.compradores, c.compradorId);
    var qs = cuotasDe(c.id);
    var pct = typeof c.pctTerrenoIVA === 'number' ? F.porcentaje(c.pctTerrenoIVA) + ' (del contrato)'
      : typeof p.pctTerrenoIVA === 'number' ? F.porcentaje(p.pctTerrenoIVA) + ' (del proyecto)' : '<span class="etiqueta pendiente">a completar</span>';
    var anteriorPH = C.esAnteriorPH(c.fechaBoleto, d.proyecto.fechaAfectacionPH);

    var html = '<h1>Contrato ' + App.escapar(etiquetaUnidad(c.unidadId)) + ' · ' + App.escapar(etiquetaComprador(c.compradorId)) + '</h1>' +
      '<p class="bajada">Estado: <b>' + estadoContrato(c) + '</b>' + (c.anulado ? ' el ' + F.fecha(c.fechaAnulacion) : '') + '</p>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="secundario" id="k-volver">← Contratos</button>' +
      (!c.anulado ? '<button id="k-editar">Editar</button><button class="peligro" id="k-anular">Anular</button>' : '') +
      (!tieneCobros(c.id) ? '<button class="peligro" id="k-quitar">Quitar</button>' : '') + '</p>';

    if (c.modalidad === 'financiacion') {
      html += '<div class="aviso"><p>Financiación propia: los intereses todavía no se calculan. Falta definir el método y si van dentro de la cuota o en un renglón aparte.</p></div>';
    }

    html += '<div class="tarjeta"><h2>Datos del boleto</h2><table>' +
      fila('Comprador', App.escapar(comp ? comp.nombre : '') + (comp ? ' · ' + (comp.cuit ? F.cuit(comp.cuit) + ' · ' : '') + 'Factura ' + C.tipoFactura(comp.condicionIVA) : '')) +
      fila('Fecha del boleto', F.fecha(c.fechaBoleto)) +
      fila('Precio', dinero(c.precio, c.moneda) + (c.ivaIncluido ? ' IVA incluido' : ' más IVA')) +
      fila('% de terreno para IVA', pct) +
      fila('Cada cobro congela precio', (c.congelaPrecio ? 'Sí: se factura cada cobro' : 'No: IVA en la posesión o escritura') + ' <span class="etiqueta pendiente">Pendiente #2</span>') +
      fila('Modalidad', nombreModalidad(c) + (c.tasaInteres != null ? ' · tasa ' + F.porcentaje(c.tasaInteres) + ' anual' : '')) +
      fila('Ajuste', c.indice === 'CAC' ? 'CAC, mes base ' + F.periodo(c.mesBaseIndice) + ' · índice del ' + (c.mesAjuste === 'anterior' ? 'mes anterior al cobro' : 'mes del cobro') : 'Sin ajuste') +
      fila('Posesión', c.fechaPosesion ? F.fecha(c.fechaPosesion) : '—') +
      fila('Escritura', c.fechaEscritura ? F.fecha(c.fechaEscritura) : '—') +
      (c.observaciones ? fila('Observaciones', App.escapar(c.observaciones)) : '') +
      '</table></div>';

    // Sellos (R5)
    var s = C.calcularSellos(c.precio, p.alicuotaSellos, p.repartoSellos);
    html += '<div class="tarjeta"><h2>Impuesto de Sellos del boleto</h2><table>' +
      fila('Base (precio total del boleto)', dinero(s.base, c.moneda) + (c.moneda === 'USD' ? ' <span class="etiqueta pendiente">valuar en pesos a la fecha de firma</span>' : '')) +
      (s.error ? fila('Impuesto', '<span class="etiqueta pendiente">' + App.escapar(s.error) + '</span> <a href="#/parametros">Parámetros</a>')
        : fila('Impuesto (' + F.porcentaje(p.alicuotaSellos) + ')', dinero(s.importe, c.moneda)) +
          fila('A cargo de la sociedad (' + F.porcentaje(p.repartoSellos) + ')', dinero(s.aCargoSociedad, c.moneda)) +
          fila('A cargo del comprador', dinero(s.aCargoComprador, c.moneda))) +
      '</table></div>';

    // Seguro 2071 (R9)
    if (anteriorPH || c.seguroPactado) {
      var pol = c.poliza2071 || {};
      var vence = pol.vigenciaHasta ? F.diasHasta(pol.vigenciaHasta) : null;
      html += '<div class="tarjeta"><h2>Seguro del art. 2071 CCyC</h2><table>' +
        fila('Boleto anterior a la propiedad horizontal', anteriorPH ? 'Sí' : 'No') +
        fila('Seguro', c.seguroPactado ? 'Pactado' : 'No se pactó (optativo, Decreto 1017/2024)') +
        (c.seguroPactado ? fila('Póliza', App.escapar([pol.compania, pol.numero].filter(Boolean).join(' · '))) +
          fila('Suma asegurada', pol.sumaAsegurada != null ? dinero(pol.sumaAsegurada, c.moneda) : '—') +
          fila('Vigencia', (pol.vigenciaDesde ? F.fecha(pol.vigenciaDesde) : '…') + ' al ' + F.fecha(pol.vigenciaHasta) +
            (vence !== null && vence < 0 ? ' <span class="etiqueta pendiente">vencida</span>' : vence !== null && vence <= 30 ? ' <span class="etiqueta pendiente">vence en ' + vence + ' días</span>' : '')) : '') +
        '</table></div>';
    }

    // Plan de cuotas
    var total = 0;
    html += '<div class="tarjeta"><h2>Plan de cuotas (valores base)</h2><table><thead><tr><th>Cuota</th><th>Vencimiento</th><th class="num">Importe base</th><th>Estado</th></tr></thead><tbody>';
    qs.forEach(function (q) {
      total += q.importeBase;
      var e = c.anulado && q.estado !== 'cobrada' ? 'anulada' : estadoCuota(q);
      html += '<tr><td>' + (q.nro === 0 ? (c.modalidad === 'contado' ? 'Pago único' : 'Anticipo') : q.nro) + '</td><td>' + F.fecha(q.vencimiento) +
        '</td><td class="num">' + dinero(q.importeBase, c.moneda) + '</td><td><span class="etiqueta ' + (e === 'cobrada' ? 'ok' : 'pendiente') + '">' + e + '</span></td></tr>';
    });
    html += '</tbody><tfoot><tr><th colspan="2">Total</th><th class="num">' + dinero(C.redondear(total), c.moneda) + '</th><th></th></tr></tfoot></table>' +
      (c.indice === 'CAC' ? '<p class="ayuda" style="margin-top:10px">Cada cuota se ajusta al cobrar: importe base × índice CAC del mes de ajuste / índice de ' + F.periodo(c.mesBaseIndice) + '.</p>' : '') +
      '</div>';

    cont.innerHTML = html;
    var $ = function (x) { return document.getElementById('k-' + x); };
    $('volver').onclick = function () { ir('lista'); };
    if ($('editar')) $('editar').onclick = function () { ir('form', c.id); };
    if ($('anular')) $('anular').onclick = function () {
      App.preguntar('Anular contrato', '<p>¿Anulo el contrato de la unidad <b>' + App.escapar(etiquetaUnidad(c.unidadId)) +
        '</b>? La unidad vuelve a quedar libre. Las cuotas no cobradas quedan anuladas; lo cobrado se conserva.</p>',
        [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Anular', valor: true, clase: 'peligro' }]).then(function (ok) {
        if (!ok) return;
        c.anulado = true;
        c.fechaAnulacion = F.hoyISO();
        window.Datos.cambio();
        detalle(cont, id, ir);
      });
    };
    if ($('quitar')) $('quitar').onclick = function () {
      App.preguntar('Quitar contrato', '<p>¿Quito el contrato y su plan de cuotas? No tiene cobros. Queda en el último backup hasta que guardes.</p>' +
        '<p>Si el boleto se firmó y después se rescindió, conviene <b>Anular</b> para que quede el registro.</p>',
        [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }]).then(function (ok) {
        if (!ok) return;
        d.contratos = d.contratos.filter(function (k) { return k.id !== c.id; });
        d.cuotas = d.cuotas.filter(function (q) { return q.contratoId !== c.id; });
        window.Datos.cambio();
        ir('lista');
      });
    };
  }

  /* ================= Vista ================= */

  window.VistaContratos = function (cont) {
    function ir(modo, id) {
      if (modo === 'form') formulario(cont, id, ir);
      else if (modo === 'detalle') detalle(cont, id, ir);
      else lista(cont, ir);
      cont.scrollTop = 0;
    }
    ir('lista');
  };

  // Para el panel: cuotas vencidas de contratos vigentes y pólizas por vencer
  window.AlertasContratos = function (datos) {
    var hoy = F.hoyISO();
    var vigentes = datos.contratos.filter(function (c) { return !c.anulado; });
    var ids = vigentes.map(function (c) { return c.id; });
    var vencidas = datos.cuotas.filter(function (q) { return ids.indexOf(q.contratoId) >= 0 && q.estado !== 'cobrada' && q.vencimiento < hoy; });
    var lista = [];
    if (vencidas.length) {
      var contratos = {};
      vencidas.forEach(function (q) { contratos[q.contratoId] = true; });
      lista.push({ nivel: 'roja', html: vencidas.length + ' cuota' + (vencidas.length === 1 ? '' : 's') + ' vencida' + (vencidas.length === 1 ? '' : 's') +
        ' sin cobrar en ' + Object.keys(contratos).length + ' contrato(s). <a href="#/contratos">Ver contratos</a>' });
    }
    vigentes.forEach(function (c) {
      if (!c.seguroPactado || !c.poliza2071 || !c.poliza2071.vigenciaHasta) return;
      var dias = F.diasHasta(c.poliza2071.vigenciaHasta);
      if (dias <= 30) {
        lista.push({ nivel: dias < 0 ? 'roja' : 'ambar', html: 'Póliza del art. 2071 de la unidad ' + App.escapar(etiquetaUnidad(c.unidadId)) +
          (dias < 0 ? ' vencida el ' : ' vence el ') + F.fecha(c.poliza2071.vigenciaHasta) + '.' });
      }
    });
    return lista;
  };
})();
