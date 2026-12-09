/* Unidades del edificio: código, tipo, superficie, precio de lista y estado. */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  var TIPOS = [['oficina', 'Oficina'], ['local', 'Local'], ['cochera', 'Cochera'], ['baulera', 'Baulera']];
  var NOMBRE_CRITERIO = { valorRelativo: 'valor relativo de venta', superficie: 'superficie', porcentualPH: 'porcentual del reglamento de PH' };
  var CLASE_ESTADO = { libre: 'ok', reservada: 'pendiente', boleto: 'pendiente', 'posesión': 'pendiente', escriturada: 'ok' };

  function nombreTipo(t) {
    var x = TIPOS.filter(function (o) { return o[0] === t; })[0];
    return x ? x[1] : t;
  }

  window.VistaUnidades = function (cont) {
    function datos() { return window.Datos.estado.datos; } // siempre los datos actuales
    var pesos = null;

    window.ABM(cont, {
      titulo: 'Unidades',
      bajada: 'Oficinas, locales, cocheras y bauleras del edificio. El estado sale de los contratos.',
      singular: 'unidad',
      textoNuevo: 'Nueva unidad',
      textoVacio: 'Todavía no hay unidades cargadas.',
      textoAgregado: 'Se agregó la unidad',
      coleccion: 'unidades',
      prefijo: 'u',
      campos: [
        { clave: 'codigo', etiqueta: 'Código', tipo: 'texto', requerido: true, placeholder: 'ej. 8B', ayuda: 'Como figura en los planos y en el boleto.' },
        { clave: 'tipo', etiqueta: 'Tipo', tipo: 'opciones', requerido: true, opciones: [['', 'Elegir…']].concat(TIPOS) },
        { clave: 'piso', etiqueta: 'Piso', tipo: 'texto', placeholder: 'ej. 8 o PB' },
        { clave: 'm2', etiqueta: 'Superficie (m²)', tipo: 'numero', requerido: true, mayorQueCero: true },
        { clave: 'precioLista', etiqueta: 'Precio de lista ($)', tipo: 'importe', requerido: true, mayorQueCero: true, ayuda: 'Neto de IVA. Se usa para repartir el costo por valor relativo.' },
        { clave: 'pctPH', etiqueta: 'Porcentual del reglamento de PH', tipo: 'porcentaje', ayuda: 'Cuando exista el reglamento de propiedad horizontal.' },
        { clave: 'reservada', etiqueta: 'Reserva', tipo: 'bool', textoBool: 'Reservada (todavía sin boleto)' }
      ],
      nombre: function (u) { return 'la unidad ' + u.codigo; },
      orden: function (a, b) { return String(a.codigo).localeCompare(String(b.codigo), 'es', { numeric: true }); },
      previa: function (lista) {
        var criterio = datos().parametros.criterioCostoUnidad;
        var r = lista.length ? C.pesosUnidades(lista, criterio) : null;
        pesos = r && r.pesos ? r.pesos : null;
        if (r && r.error) {
          return '<div class="aviso"><p>Reparto del costo por <b>' + NOMBRE_CRITERIO[criterio] + '</b>: ' + App.escapar(r.error) +
            '. Se puede cambiar el criterio en <a href="#/parametros">Parámetros</a>.</p></div>';
        }
        return '';
      },
      columnas: [
        { titulo: 'Código', valor: function (u) { return '<b>' + App.escapar(u.codigo) + '</b>'; } },
        { titulo: 'Tipo', valor: function (u) { return nombreTipo(u.tipo); } },
        { titulo: 'Piso', valor: function (u) { return App.escapar(u.piso || ''); } },
        { titulo: 'm²', num: true, valor: function (u) { return F.numero(u.m2, 2); } },
        { titulo: 'Precio de lista', num: true, valor: function (u) { return F.importe(u.precioLista); } },
        { titulo: '% del costo', num: true, valor: function (u) { return pesos ? F.numero(pesos[u.id] * 100, 2) + '%' : '—'; } },
        { titulo: 'Estado', valor: function (u) {
          var e = C.estadoUnidad(u, datos().contratos);
          return '<span class="etiqueta ' + CLASE_ESTADO[e] + '">' + e + '</span>';
        } }
      ],
      pie: function (lista) {
        var m2 = 0, precio = 0;
        lista.forEach(function (u) { m2 += u.m2 || 0; precio += u.precioLista || 0; });
        return '<tfoot><tr><th colspan="3">Total (' + lista.length + ' unidades)</th><th class="num">' + F.numero(m2, 2) +
          '</th><th class="num">' + F.importe(precio) + '</th><th class="num">' + (pesos ? '100%' : '') + '</th><th></th><th></th></tr></tfoot>';
      },
      validar: function (u, original) {
        var repetida = datos().unidades.some(function (x) {
          return x !== original && String(x.codigo).trim().toLowerCase() === u.codigo.toLowerCase();
        });
        return repetida ? ['Ya hay una unidad con el código ' + u.codigo + '.'] : [];
      },
      puedeQuitar: function (u) {
        var n = datos().contratos.filter(function (c) { return c.unidadId === u.id; }).length;
        return n ? 'La unidad ' + u.codigo + ' tiene ' + n + ' contrato(s). Primero hay que anular o quitar el contrato.' : null;
      }
    });
  };
})();
