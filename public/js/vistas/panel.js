/* Panel: conexión con la carpeta de datos, cifras y alertas (R10). */
(function () {
  'use strict';

  var F = window.Formato;

  // Alertas que se pueden calcular con lo que existe en la Etapa 0.
  function alertas(datos) {
    var lista = [];
    if (window.AlertasCobranza) lista = lista.concat(window.AlertasCobranza(datos));
    else if (window.AlertasContratos) lista = lista.concat(window.AlertasContratos(datos));
    if (window.AlertasCompras) lista = lista.concat(window.AlertasCompras(datos));
    if (window.AlertasContratistas) lista = lista.concat(window.AlertasContratistas(datos));
    if (window.AlertasFondeo) lista = lista.concat(window.AlertasFondeo(datos));
    if (window.AlertasPolizas) lista = lista.concat(window.AlertasPolizas(datos));
    var p = datos.parametros;

    var faltan = [];
    if (typeof p.pctTerrenoIVA !== 'number') faltan.push('% de terreno para IVA');
    if (typeof p.alicuotaIIBB !== 'number') faltan.push('alícuota de IIBB');
    if (typeof p.alicuotaSellos !== 'number') faltan.push('alícuota de Sellos');
    if (!datos.proyecto.cuit) faltan.push('CUIT de la sociedad');
    if (faltan.length) {
      lista.push({ nivel: 'ambar', html: 'Parámetros a completar: ' + faltan.join(', ') + '. Sin esos valores la app no calcula. <a href="#/parametros">Ir a Parámetros</a>' });
    }

    if (!datos.indiceCAC.length) {
      lista.push({ nivel: 'info', html: 'No hay índices CAC cargados. Se necesitan para ajustar las cuotas. <a href="#/parametros">Cargar índices</a>' });
    } else {
      var ultimo = datos.indiceCAC.map(function (i) { return i.mes; }).sort().pop();
      lista.push({ nivel: 'info', html: 'Último índice CAC cargado: <b>' + F.periodo(ultimo) + '</b>.' });
    }

    datos.vencimientos.filter(function (v) { return v.estado !== 'cumplido'; })
      .sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })
      .forEach(function (v) {
        var dias = F.diasHasta(v.fecha);
        var nivel = dias < 0 ? 'roja' : dias <= 60 ? 'ambar' : 'info';
        var cuando = dias < 0 ? 'venció hace ' + (-dias) + ' días' : dias === 0 ? 'vence hoy' : 'faltan ' + dias + ' días';
        lista.push({ nivel: nivel, html: '<b>' + F.fecha(v.fecha) + '</b> · ' + App.escapar(v.descripcion) + ' (' + cuando + ')' });
      });

    return lista;
  }

  function avisoCarpeta(cont) {
    var D = window.Datos;
    var e = D.estado;
    var div = document.createElement('div');
    if (e.conectado) return;
    if (e.modo === 'nube' || e.modo === 'servidor') {
      div.className = 'aviso' + (e.errorNube ? ' rojo' : '');
      div.innerHTML = e.errorNube ? '<p><b>No se pudo conectar con la base de datos.</b> ' + App.escapar(e.errorNube) + '</p>' : '<p>Conectando con la base de datos…</p>';
      cont.appendChild(div);
      return;
    }
    if (!D.soportaCarpetas()) {
      div.className = 'aviso rojo';
      div.innerHTML = '<p><b>Este navegador no puede guardar en la carpeta de datos.</b> Abrí la app con Chrome o Edge. ' +
        'Mientras tanto podés trabajar exportando e importando el archivo JSON.</p>' +
        '<p><button id="exp">Exportar JSON</button> <label class="boton secundario" style="display:inline-block">Importar JSON<input type="file" accept=".json" id="imp" hidden></label></p>';
      cont.appendChild(div);
      div.querySelector('#exp').onclick = function () { D.exportarJSON(); };
      div.querySelector('#imp').onchange = function (ev) {
        if (ev.target.files[0]) D.importarJSON(ev.target.files[0]).then(function () { App.dibujar(); App.toast('Datos importados'); }, App.error);
      };
      return;
    }
    div.className = 'aviso';
    if (e.carpeta) {
      div.innerHTML = '<p>La app recuerda la carpeta <b>' + App.escapar(e.nombreCarpeta) + '</b>, pero el navegador pide confirmar el permiso.</p>' +
        '<p><button id="recon">Usar la carpeta ' + App.escapar(e.nombreCarpeta) + '</button> <button class="secundario" id="otra">Elegir otra carpeta</button></p>';
    } else {
      div.innerHTML = '<p><b>Elegí la carpeta de datos</b> para que la app pueda guardar. Es la carpeta <b>datos</b> que está junto a la carpeta <b>app</b> ' +
        '(App Gestion\\datos). Si no tiene el archivo de datos, la app lo crea.</p>' +
        '<p>Solo se hace una vez: después la app la recuerda.</p>' +
        '<p><button id="otra">Elegir carpeta de datos</button></p>';
    }
    cont.appendChild(div);
    var r = div.querySelector('#recon');
    if (r) r.onclick = function () { D.reconectar().then(function () { App.dibujar(); App.toast('Datos cargados'); }, App.error); };
    div.querySelector('#otra').onclick = function () {
      D.elegirCarpeta().then(function (res) {
        App.dibujar();
        App.toast(res === 'creado' ? 'Se creó el archivo de datos' : 'Datos cargados');
      }, App.error);
    };
  }

  function importeCorto(n) {
    var a = Math.abs(n);
    if (a >= 1e6) return '$ ' + F.numero(n / 1e6, a >= 1e8 ? 0 : 1).replace(/,0$/, '') + ' M';
    return F.importe(n);
  }
  function pct(n) { return F.numero(n, 0) + '%'; }

  function tablero(datos) {
    var C = window.Calculos, G = window.Graficos, hoy = F.hoyISO();
    var v = C.resumenVentas(datos, hoy);
    var cb = v.cobranza;
    var dias = typeof datos.parametros.diasAvisoCobro === 'number' ? datos.parametros.diasAvisoCobro : 7;
    var limite = new Date(); limite.setDate(limite.getDate() + dias);
    var limiteISO = F.hoyISO(limite);
    var vig = datos.contratos.filter(function (k) { return !k.anulado; });
    var proximas = datos.cuotas.filter(function (q) {
      return q.estado !== 'cobrada' && vig.some(function (k) { return k.id === q.contratoId; });
    }).sort(function (a, b) { return a.vencimiento < b.vencimiento ? -1 : 1; });
    var porVencer = proximas.filter(function (q) { return q.vencimiento >= hoy && q.vencimiento <= limiteISO; });
    var proveedores = { saldo: 0, vencido: 0 };
    if (window.ResumenProveedor) datos.proveedores.forEach(function (p) { var r = window.ResumenProveedor(p.id); proveedores.saldo += r.saldo; proveedores.vencido += r.vencido; });
    var aEmitir = datos.facturas.filter(function (f) { return f.estado === 'a emitir'; }).length;
    function contrato(id) { return datos.contratos.filter(function (k) { return k.id === id; })[0]; }
    function comprador(id) { return datos.compradores.filter(function (c) { return c.id === id; })[0] || { nombre: '?' }; }
    function unidad(id) { return datos.unidades.filter(function (u) { return u.id === id; })[0] || { codigo: '?' }; }

    var pctVendido = v.valorTotal > 0 ? v.vendido / v.valorTotal * 100 : 0;
    var h = '<div class="tablero">' +
      '<div class="destacada ancho-7"><div class="rotulo">Vendido del edificio</div><div class="grande">' + F.importe(v.vendido) + '</div>' +
      '<div class="sub">' + v.vendidas + ' de ' + v.unidades + ' unidades, sobre un valor total de ' + importeCorto(v.valorTotal) + '</div>' +
      '<div class="chips"><span class="chip">Cobrado <b>' + importeCorto(cb.cobrado) + '</b></span><span class="chip">Falta cobrar <b>' + importeCorto(cb.vencido + cb.aVencer) + '</b></span>' +
      '<span class="chip">Entró con ajuste e IVA <b>' + importeCorto(cb.cobradoReal) + '</b></span></div></div>' +
      '<div class="ancho-5" style="display:grid;grid-template-columns:1fr 1fr;gap:16px">' +
      kpi('Vencido a cobrar', importeCorto(cb.vencido), cb.cuotasVencidas + ' cuota' + (cb.cuotasVencidas === 1 ? '' : 's'), cb.vencido > 0, '#/cobranzas') +
      kpi('Vence en ' + dias + ' días', importeCorto(porVencer.reduce(function (s, q) { return s + q.importeBase; }, 0)), porVencer.length + ' cuota' + (porVencer.length === 1 ? '' : 's'), false, '#/cobranzas') +
      kpi('A pagar a proveedores', importeCorto(proveedores.saldo), proveedores.vencido > 0 ? importeCorto(proveedores.vencido) + ' vencido' : 'Nada vencido', proveedores.vencido > 0, '#/compras') +
      kpi('Facturas a emitir', String(aEmitir), 'En ARCA', false, '#/cobranzas') + '</div>' +
      '<div class="tarjeta ancho-6"><h2>Valor total del edificio</h2>' +
      G.anillo([
        { nombre: 'Vendido', valor: v.vendido, color: G.COLORES.oliva, texto: F.importe(v.vendido), detalle: v.vendidas + ' unidades' },
        { nombre: 'Disponible', valor: v.disponible, color: G.COLORES.celeste, texto: F.importe(v.disponible), detalle: (v.unidades - v.vendidas - v.sinPrecio) + ' unidades a precio de lista' }
      ], { valor: pct(pctVendido), texto: 'vendido' }, { titulo: 'Vendido y disponible' }) +
      (v.sinPrecio ? '<p class="ayuda" style="margin-top:12px">' + v.sinPrecio + ' unidad' + (v.sinPrecio === 1 ? '' : 'es') + ' sin precio de lista no entra' + (v.sinPrecio === 1 ? '' : 'n') + ' en el total.</p>' : '') + '</div>' +
      '<div class="tarjeta ancho-6"><h2>Cobranza de lo vendido</h2>' +
      G.anillo([
        { nombre: 'Cobrado', valor: cb.cobrado, color: G.COLORES.oliva, texto: F.importe(cb.cobrado) },
        { nombre: 'Vencido sin cobrar', valor: cb.vencido, color: G.COLORES.rojo, texto: F.importe(cb.vencido), detalle: cb.cuotasVencidas ? cb.cuotasVencidas + ' cuotas' : '' },
        { nombre: 'A vencer', valor: cb.aVencer, color: G.COLORES.celeste, texto: F.importe(cb.aVencer) }
      ], { valor: pct(cb.pctCobrado), texto: 'cobrado' }, { titulo: 'Cobranza' }) +
      '<p class="ayuda" style="margin-top:12px">A valores de boleto, sin ajuste CAC ni IVA.</p></div>';

    h += '<div class="tarjeta ancho-5"><h2>Próximos cobros</h2>' + (proximas.length ? '<ul class="linea-cuotas">' + proximas.slice(0, 6).map(function (q) {
      var k = contrato(q.contratoId), c = comprador(k.compradorId);
      var vencida = q.vencimiento < hoy;
      return '<li class="' + (vencida ? 'vencida' : '') + '"><span class="marca"></span><span class="que"><a href="#/clientes/' + encodeURIComponent(c.id) + '" style="color:inherit;text-decoration:none">' + App.escapar(c.nombre) + '</a></span>' +
        '<span class="cuanto">' + F.importe(q.importeBase) + '</span><span class="cuando">' + (vencida ? 'Venció el ' : 'Vence el ') + F.fecha(q.vencimiento) + ', unidad ' + App.escapar(unidad(k.unidadId).codigo) + '</span></li>';
    }).join('') + '</ul>' : '<p class="bajada" style="margin:0">No hay cuotas pendientes.</p>') + '</div>';
    return h;
  }

  function kpi(rotulo, valor, pie, alerta, href) {
    return '<a class="kpi' + (alerta ? ' alerta' : '') + '" href="' + href + '" style="text-decoration:none;color:inherit"><span class="rotulo">' + rotulo + '</span><span class="valor">' + valor + '</span><span class="pie">' + pie + '</span></a>';
  }

  window.VistaPanel = function (cont) {
    var datos = window.Datos.estado.datos;
    var hoy = new Date();
    var fecha = hoy.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
    cont.innerHTML = '<h1>Edificio Roca 3170</h1><p class="bajada">' + fecha.charAt(0).toUpperCase() + fecha.slice(1) + '. Así está el proyecto hoy.</p>';
    avisoCarpeta(cont);

    var wrap = document.createElement('div');
    wrap.innerHTML = tablero(datos);
    var t = wrap.firstChild;
    t.insertAdjacentHTML('beforeend', '<div class="tarjeta ancho-7"><h2>Alertas</h2><ul class="alertas">' + alertas(datos).map(function (a) {
      return '<li class="' + a.nivel + '">' + a.html + '</li>';
    }).join('') + '</ul></div>');
    cont.appendChild(t);

    var pend = document.createElement('details');
    pend.className = 'tarjeta';
    pend.innerHTML = '<summary style="cursor:pointer;font-family:var(--titulo);font-weight:650;font-size:17px;color:var(--cafe)">Definiciones pendientes del estudio</summary>' +
      '<p class="bajada" style="margin:12px 0 10px">Hasta que se definan, la app las deja configurables o con aviso.</p><ol>' +
      ['Modalidad de obra: constructora llave en mano, contratistas por rubro o personal propio.',
        'Si las cuotas ajustadas por CAC congelan el precio (criterio de facturación).',
        'Método de prorrateo del terreno para IVA y criterio de costo por unidad para Ganancias.',
        'Códigos de actividad en ARCA y ARBA y alícuotas de IIBB y Sellos (Ley Impositiva 2026).',
        'Categorización MiPyME.',
        'Si habrá ventas antes de la propiedad horizontal y si se ofrece el seguro del art. 2071 CCyC (optativo desde el Decreto 1017/2024).',
        'Si los intereses de financiación van dentro del importe de la cuota o en un renglón aparte.'
      ].map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>';
    cont.appendChild(pend);
  };
})();
