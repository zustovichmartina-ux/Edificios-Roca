/* Proveedores y contratistas. Los controles mensuales de contratistas (R8) van en la Etapa 3. */
(function () {
  'use strict';

  var F = window.Formato;

  var CONDICIONES = [['RI', 'Responsable inscripto'], ['Monotributo', 'Monotributista'], ['Exento', 'Exento']];

  function nombreCondicion(c) {
    var x = CONDICIONES.filter(function (o) { return o[0] === c; })[0];
    return x ? x[1] : c;
  }

  window.VistaProveedores = function (cont) {
    function datos() { return window.Datos.estado.datos; }
    function resumen(p) { return window.ResumenProveedor ? window.ResumenProveedor(p.id) : { saldo: 0, vencido: 0 }; }

    window.ABM(cont, {
      titulo: 'Proveedores',
      bajada: 'Proveedores, contratistas y profesionales. Las compras y los pagos se cargan en Compras y pagos.',
      singular: 'proveedor',
      textoNuevo: 'Nuevo proveedor',
      textoVacio: 'Todavía no hay proveedores cargados.',
      textoAgregado: 'Se agregó el proveedor',
      coleccion: 'proveedores',
      prefijo: 'p',
      campos: [
        { clave: 'nombre', etiqueta: 'Nombre o razón social', tipo: 'texto', requerido: true },
        { clave: 'cuit', etiqueta: 'CUIT', tipo: 'cuit', requerido: true, placeholder: '30-12345678-9' },
        { clave: 'condicionIVA', etiqueta: 'Condición frente al IVA', tipo: 'opciones', requerido: true, opciones: [['', 'Elegir…']].concat(CONDICIONES),
          ayuda: 'Responsable inscripto factura A (da crédito fiscal); monotributista factura C (no da crédito).' },
        { clave: 'rubro', etiqueta: 'Rubro', tipo: 'texto', placeholder: 'ej. Hormigón, Electricidad, Honorarios' },
        { clave: 'diasPago', etiqueta: 'Plazo de pago habitual (días)', tipo: 'numero', min: 0, ayuda: 'Propone el vencimiento al cargar una factura: fecha + estos días.' },
        { clave: 'esContratista', etiqueta: 'Contratista', tipo: 'bool', textoBool: 'Trabaja en la obra con personal (control del art. 30 LCT)' },
        { clave: 'email', etiqueta: 'Email', tipo: 'texto' },
        { clave: 'telefono', etiqueta: 'Teléfono', tipo: 'texto' }
      ],
      nombre: function (p) { return p.nombre; },
      orden: function (a, b) { return String(a.nombre).localeCompare(String(b.nombre), 'es'); },
      columnas: [
        { titulo: 'Nombre', valor: function (p) { return '<b>' + App.escapar(p.nombre) + '</b>' + (p.esContratista ? ' <span class="etiqueta pendiente">contratista</span>' : ''); } },
        { titulo: 'CUIT', valor: function (p) { return F.cuit(p.cuit); } },
        { titulo: 'Condición IVA', valor: function (p) { return nombreCondicion(p.condicionIVA); } },
        { titulo: 'Rubro', valor: function (p) { return App.escapar(p.rubro || ''); } },
        { titulo: 'Saldo a pagar', num: true, valor: function (p) { var r = resumen(p); return r.saldo ? F.importe(r.saldo) : '—'; } },
        { titulo: 'Vencido', num: true, valor: function (p) { var r = resumen(p); return r.vencido ? '<span class="etiqueta pendiente">' + F.importe(r.vencido) + '</span>' : '—'; } }
      ],
      validar: function (p, original) {
        var e = [];
        var otro = datos().proveedores.filter(function (x) { return x !== original && x.cuit === p.cuit; })[0];
        if (otro) e.push('El CUIT ' + F.cuit(p.cuit) + ' ya está cargado para ' + otro.nombre + '.');
        if (p.diasPago !== null && p.diasPago !== undefined && Math.floor(p.diasPago) !== p.diasPago) e.push('El plazo de pago tiene que ser un número entero de días.');
        if (p.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) e.push('El email no parece válido.');
        return e;
      },
      puedeQuitar: function (p) {
        var n = datos().comprobantes.filter(function (c) { return c.proveedorId === p.id; }).length;
        return n ? p.nombre + ' tiene ' + n + ' comprobante(s) cargados. Primero hay que quitarlos.' : null;
      }
    });
  };
})();
