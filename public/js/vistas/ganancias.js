/* Resultado por unidad en Ganancias (R6): venta neta de IVA con ajustes, costo asignado por el
   criterio elegido y resultado. Se reconoce con boleto + posesión, o con la escritura. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;
  var G = window.Graficos;
  var CRITERIO = { valorRelativo: 'valor relativo de venta', superficie: 'superficie', porcentualPH: 'porcentual del reglamento de PH' };

  function D() { return window.Datos.estado.datos; }

  window.VistaGanancias = function (cont) {
    var d = D(), p = d.parametros;
    var r = C.resultadoUnidades(d, p);
    var html = '<div class="perfil-cab"><div><h1>Resultado por unidad</h1><p class="bajada" style="margin:4px 0 0">Impuesto a las Ganancias: precio sin IVA menos el costo que le toca a cada unidad.</p></div>' +
      '<div class="acciones"><button class="secundario" id="g-excel"' + (r.error ? ' disabled' : '') + '>Exportar a Excel</button></div></div>';
    if (r.error) {
      cont.innerHTML = html + '<div class="aviso">No se puede repartir el costo: ' + App.escapar(r.error) + '. El criterio es <b>' + (CRITERIO[p.criterioCostoUnidad] || 'a definir') +
        '</b> (definición pendiente 3): completá el dato en cada <a href="#/unidades">unidad</a> o cambiá el criterio en <a href="#/parametros">Parámetros</a>.</div>';
      return;
    }
    var k = r.costo, t = r.totalReconocido;
    html += '<div class="tablero">' +
      '<div class="destacada ancho-6"><div class="rotulo">Resultado de las ventas reconocidas</div><div class="grande">' + F.importe(t.resultado, { parentesis: true }) + '</div>' +
      '<div class="sub">Venta ' + F.importe(t.venta) + ' menos costo ' + F.importe(t.costo) + '</div>' +
      '<div class="chips">' + (r.aAjustar ? '<span class="chip">Con costo ' + (k.usaEstimado ? 'estimado' : 'parcial') + ': <b>a ajustar</b></span>' : '<span class="chip">Costos cerrados</span>') + '</div></div>' +
      '<div class="tarjeta ancho-6"><h2>Costo del proyecto</h2>' +
      G.anillo([
        { nombre: 'Terreno', valor: k.terreno, color: G.COLORES.celeste, texto: k.faltaTerreno ? 'a completar' : F.importe(k.terreno) },
        { nombre: 'Obra y compras', valor: k.obra, color: G.COLORES.oliva, texto: F.importe(k.obra) }
      ], { valor: '$ ' + F.numero(k.real / 1e6, 0) + ' M', texto: 'costo real' }, { titulo: 'Costo del proyecto' }) +
      (k.estimado !== null ? '<p class="ayuda" style="margin-top:12px">Costo total estimado: ' + F.importe(k.estimado) + (k.usaEstimado ? ' (es el que se reparte).' : '.') + '</p>' : '') + '</div></div>';
    r.avisos.forEach(function (a) { html += '<div class="aviso">' + App.escapar(a) + '</div>'; });
    html += '<div class="tarjeta"><h2>Unidades</h2><table><thead><tr><th>Unidad</th><th>Estado</th><th>Se reconoce</th><th class="num">Peso</th><th class="num">Venta sin IVA</th><th class="num">Ajustes CAC</th><th class="num">Costo asignado</th><th class="num">Resultado</th></tr></thead><tbody>' +
      r.filas.map(function (f) {
        return '<tr><td><b>' + App.escapar(f.codigo) + '</b></td><td>' + f.estado + '</td><td>' + (f.fechaReconocimiento ? F.fecha(f.fechaReconocimiento) : (f.contratoId ? '<span class="etiqueta pendiente">sin posesión</span>' : '—')) +
          '</td><td class="num">' + F.porcentaje(f.peso * 100, 2) + '</td><td class="num">' + (f.error ? '<span class="etiqueta pendiente">' + App.escapar(f.error) + '</span>' : f.precioNeto != null ? F.importe(f.precioNeto) : '—') +
          '</td><td class="num">' + (f.ajustes ? F.importe(f.ajustes) : '—') + '</td><td class="num">' + F.importe(f.costoAsignado) + '</td><td class="num">' +
          (f.resultado != null ? (f.reconocida ? '<b>' + F.importe(f.resultado, { parentesis: true }) + '</b>' : '<span style="color:var(--suave)">' + F.importe(f.resultado, { parentesis: true }) + '</span>') : '—') + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th colspan="4">Reconocidas</th><th class="num" colspan="2">' + F.importe(t.venta) + '</th><th class="num">' + F.importe(t.costo) + '</th><th class="num">' + F.importe(t.resultado, { parentesis: true }) + '</th></tr></tfoot></table>' +
      '<p class="ayuda">Criterio de costo: ' + (CRITERIO[p.criterioCostoUnidad] || 'a definir') + ' (pendiente 3). Los resultados en gris son de unidades vendidas sin posesión ni escritura: todavía no se reconocen.</p></div>';
    cont.innerHTML = html;
    document.getElementById('g-excel').onclick = function () {
      var bajada = window.Excel.descargar('Resultado por unidad ' + F.fecha(F.hoyISO()).replace(/\//g, '-') + '.xlsx', [{
        nombre: 'Resultado por unidad',
        columnas: [{ titulo: 'Unidad', tipo: 'texto', ancho: 10 }, { titulo: 'Estado', tipo: 'texto', ancho: 12 }, { titulo: 'Se reconoce', tipo: 'fecha', ancho: 12 }, { titulo: 'Peso', tipo: 'porcentaje', ancho: 9 },
          { titulo: 'Venta sin IVA', tipo: 'importe' }, { titulo: 'Ajustes CAC', tipo: 'importe' }, { titulo: 'Costo asignado', tipo: 'importe' }, { titulo: 'Resultado', tipo: 'importe' }],
        filas: r.filas.map(function (f) { return [f.codigo, f.estado, f.fechaReconocimiento, f.peso * 100, f.precioNeto, f.ajustes, f.costoAsignado, f.reconocida ? f.resultado : null]; })
      }]);
      bajada.then(function (r) { if (r) App.toast('Excel descargado'); }, function () { /* el error ya se mostró */ });
    };
  };
})();
