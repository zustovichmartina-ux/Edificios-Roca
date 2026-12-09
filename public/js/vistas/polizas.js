/* Pólizas del art. 2071 CCyC (R9, Etapa 4). El seguro es optativo (Decreto 1017/2024): solo se
   controlan los contratos que lo pactaron. Avisa vencimiento y suma asegurada menor a lo cobrado. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  function D() { return window.Datos.estado.datos; }
  function porId(lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; }
  function cobrado(d, k) { return C.redondear(d.cobros.filter(function (b) { return b.contratoId === k.id; }).reduce(function (s, b) { return s + (b.cobrado || 0); }, 0)); }

  window.AlertasPolizas = function (datos) {
    var lista = [];
    datos.contratos.filter(function (k) { return !k.anulado && k.seguroPactado && k.poliza2071; }).forEach(function (k) {
      var suma = k.poliza2071.sumaAsegurada, c = cobrado(datos, k);
      if (typeof suma === 'number' && c > suma) {
        var u = porId(datos.unidades, k.unidadId) || { codigo: '?' };
        lista.push({ nivel: 'roja', html: 'Póliza del art. 2071 de la unidad ' + App.escapar(u.codigo) + ': lo cobrado (' + F.importe(c) + ') supera la suma asegurada (' + F.importe(suma) + '). <a href="#/polizas">Ver pólizas</a>' });
      }
    });
    return lista;
  };

  window.VencimientosPolizas = function () {
    var d = D();
    return d.contratos.filter(function (k) { return !k.anulado && k.seguroPactado && k.poliza2071 && k.poliza2071.vigenciaHasta; }).map(function (k) {
      var u = porId(d.unidades, k.unidadId) || { codigo: '?' };
      return { descripcion: 'Póliza art. 2071 de la unidad ' + u.codigo + (k.poliza2071.compania ? ' (' + k.poliza2071.compania + ')' : ''), fecha: k.poliza2071.vigenciaHasta, href: '#/polizas' };
    });
  };

  window.VistaPolizas = function (cont) {
    var d = D();
    var vig = d.contratos.filter(function (k) { return !k.anulado; });
    var antes = vig.filter(function (k) { return C.esAnteriorPH(k.fechaBoleto, d.proyecto.fechaAfectacionPH); });
    var con = antes.filter(function (k) { return k.seguroPactado; });
    var html = '<div class="perfil-cab"><div><h1>Pólizas art. 2071</h1><p class="bajada" style="margin:4px 0 0">Ventas anteriores a la propiedad horizontal. Desde el Decreto 1017/2024 el seguro es optativo: se controla solo donde se pactó.</p></div></div>' +
      '<div class="tablero"><div class="kpi ancho-4"><span class="rotulo">Boletos antes de la PH</span><span class="valor">' + antes.length + '</span><span class="pie">' + (d.proyecto.fechaAfectacionPH ? 'Afectación ' + F.fecha(d.proyecto.fechaAfectacionPH) : 'Todavía sin afectación a PH') + '</span></div>' +
      '<div class="kpi ancho-4"><span class="rotulo">Con seguro pactado</span><span class="valor">' + con.length + '</span><span class="pie">Definición pendiente 6</span></div>' +
      '<div class="kpi ancho-4"><span class="rotulo">Sin seguro</span><span class="valor">' + (antes.length - con.length) + '</span><span class="pie">No hay alertas ni bloqueos</span></div></div>';
    html += '<div class="tarjeta"><h2>Contratos con seguro</h2>' + (con.length ? '<table><thead><tr><th>Unidad</th><th>Comprador</th><th>Compañía y póliza</th><th>Vigencia</th><th class="num">Suma asegurada</th><th class="num">Cobrado</th><th>Estado</th></tr></thead><tbody>' +
      con.map(function (k) {
        var p = k.poliza2071 || {}, c = cobrado(d, k);
        var u = porId(d.unidades, k.unidadId) || { codigo: '?' }, comp = porId(d.compradores, k.compradorId) || { nombre: '?' };
        var dias = p.vigenciaHasta ? F.diasHasta(p.vigenciaHasta) : null;
        var estado = !p.vigenciaHasta ? '<span class="etiqueta pendiente">faltan datos</span>' : dias < 0 ? '<span class="etiqueta roja">vencida</span>' :
          (typeof p.sumaAsegurada === 'number' && c > p.sumaAsegurada) ? '<span class="etiqueta roja">suma insuficiente</span>' : dias <= 30 ? '<span class="etiqueta pendiente">vence en ' + dias + ' días</span>' : '<span class="etiqueta ok">vigente</span>';
        return '<tr><td><b>' + App.escapar(u.codigo) + '</b></td><td><a href="#/clientes/' + encodeURIComponent(comp.id || '') + '">' + App.escapar(comp.nombre) + '</a></td><td>' + App.escapar(p.compania || '—') + (p.numero ? ' · ' + App.escapar(p.numero) : '') +
          '</td><td>' + (p.vigenciaDesde ? F.fecha(p.vigenciaDesde) + ' a ' : '') + (p.vigenciaHasta ? F.fecha(p.vigenciaHasta) : '—') + '</td><td class="num">' + (typeof p.sumaAsegurada === 'number' ? F.importe(p.sumaAsegurada) : '—') +
          '</td><td class="num">' + F.importe(c) + '</td><td>' + estado + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="bajada" style="margin:0">Ningún contrato tiene el seguro pactado. Se marca en cada contrato, en <a href="#/contratos">Contratos y cuotas</a>.</p>') +
      '<p class="ayuda">Los datos de la póliza se cargan y editan en el contrato.</p></div>';
    cont.innerHTML = html;
  };
})();
