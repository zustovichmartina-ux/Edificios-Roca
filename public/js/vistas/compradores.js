/* Compradores: datos fiscales para la factura (letra A/B y FCE MiPyME). */
(function () {
  'use strict';

  var F = window.Formato;
  var C = window.Calculos;

  var CONDICIONES = [['RI', 'Responsable inscripto'], ['Monotributo', 'Monotributista'], ['Exento', 'Exento'], ['CF', 'Consumidor final']];

  function nombreCondicion(c) {
    var x = CONDICIONES.filter(function (o) { return o[0] === c; })[0];
    return x ? x[1] : c;
  }

  window.VistaCompradores = function (cont) {
    function datos() { return window.Datos.estado.datos; } // siempre los datos actuales

    window.ABM(cont, {
      titulo: 'Compradores',
      bajada: 'La condición frente al IVA define la letra de la factura: responsable inscripto → A; el resto → B.',
      singular: 'comprador',
      textoNuevo: 'Nuevo comprador',
      textoVacio: 'Todavía no hay compradores cargados.',
      textoAgregado: 'Se agregó el comprador',
      coleccion: 'compradores',
      prefijo: 'c',
      campos: [
        { clave: 'nombre', etiqueta: 'Nombre o razón social', tipo: 'texto', requerido: true },
        { clave: 'condicionIVA', etiqueta: 'Condición frente al IVA', tipo: 'opciones', requerido: true, opciones: [['', 'Elegir…']].concat(CONDICIONES) },
        { clave: 'cuit', etiqueta: 'CUIT / CUIL', tipo: 'cuit', placeholder: '30-12345678-9', ayuda: 'Obligatorio salvo consumidor final. A un consumidor final hay que identificarlo si la factura supera el tope vigente.' },
        { clave: 'empresaGrande', etiqueta: 'Factura de Crédito Electrónica', tipo: 'bool', textoBool: 'Registrada como empresa grande (FCE MiPyME, Ley 27.440)' },
        { clave: 'domicilio', etiqueta: 'Domicilio', tipo: 'texto' },
        { clave: 'email', etiqueta: 'Email', tipo: 'texto' },
        { clave: 'telefono', etiqueta: 'Teléfono', tipo: 'texto' }
      ],
      nombre: function (c) { return c.nombre; },
      orden: function (a, b) { return String(a.nombre).localeCompare(String(b.nombre), 'es'); },
      columnas: [
        { titulo: 'Nombre', valor: function (c) { return '<b>' + App.escapar(c.nombre) + '</b>'; } },
        { titulo: 'CUIT', valor: function (c) { return c.cuit ? F.cuit(c.cuit) : '—'; } },
        { titulo: 'Condición IVA', valor: function (c) { return nombreCondicion(c.condicionIVA); } },
        { titulo: 'Factura', valor: function (c) {
          return C.tipoFactura(c.condicionIVA) + (c.empresaGrande ? ' <span class="etiqueta pendiente" title="FCE si el monto supera el mínimo vigente">FCE</span>' : '');
        } },
        { titulo: 'Contacto', valor: function (c) { return App.escapar([c.email, c.telefono].filter(Boolean).join(' · ')); } },
        { titulo: 'Contratos', num: true, valor: function (c) { return datos().contratos.filter(function (k) { return k.compradorId === c.id; }).length; } }
      ],
      validar: function (c, original) {
        var errores = [];
        if (c.condicionIVA !== 'CF' && !c.cuit) errores.push('Falta el CUIT: solo se puede omitir para un consumidor final.');
        if (c.empresaGrande && (c.condicionIVA === 'CF' || c.condicionIVA === 'Monotributo')) {
          errores.push('Un ' + nombreCondicion(c.condicionIVA).toLowerCase() + ' no puede estar registrado como empresa grande.');
        }
        if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) errores.push('El email no parece válido.');
        if (c.cuit) {
          var otro = datos().compradores.filter(function (x) { return x !== original && x.cuit === c.cuit; })[0];
          if (otro) errores.push('El CUIT ' + F.cuit(c.cuit) + ' ya está cargado para ' + otro.nombre + '.');
        }
        return errores;
      },
      puedeQuitar: function (c) {
        var n = datos().contratos.filter(function (k) { return k.compradorId === c.id; }).length;
        return n ? c.nombre + ' tiene ' + n + ' contrato(s). Primero hay que anular o quitar el contrato.' : null;
      }
    });
  };
})();
