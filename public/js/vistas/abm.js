/* Pantalla genérica de alta, edición y baja de registros de una colección.
   cfg = {
     titulo, bajada, singular ('unidad'), coleccion ('unidades'), prefijo ('u'),
     campos: [{ clave, etiqueta, tipo, requerido, opciones, ayuda, min }],
       tipo: texto | numero | importe | porcentaje | opciones | bool | cuit
     columnas: [{ titulo, valor(reg) -> html, num }],
     orden(a, b), pie(lista) -> html de <tfoot>, previa(cont) -> html antes de la tabla,
     validar(reg, original) -> [errores], puedeQuitar(reg) -> null | motivo
   } */
(function () {
  'use strict';

  var F = window.Formato;

  function nuevoId(prefijo) {
    return prefijo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function mostrar(c, v) {
    if (v === null || v === undefined) return '';
    if (c.tipo === 'numero' || c.tipo === 'porcentaje') return F.numero(v, 2).replace(/,?0+$/, '');
    if (c.tipo === 'importe') return F.numero(v, 2);
    if (c.tipo === 'cuit') return F.cuit(v);
    return v;
  }

  function control(c, v) {
    var id = 'abm-' + c.clave;
    var e = App.escapar;
    if (c.tipo === 'opciones') {
      return '<select id="' + id + '">' + c.opciones.map(function (o) {
        return '<option value="' + e(o[0]) + '"' + (o[0] === (v == null ? '' : v) ? ' selected' : '') + '>' + e(o[1]) + '</option>';
      }).join('') + '</select>';
    }
    if (c.tipo === 'bool') {
      return '<label style="display:flex;gap:8px;align-items:center;color:var(--texto);font-size:14px;margin-top:6px">' +
        '<input type="checkbox" id="' + id + '" style="width:auto"' + (v ? ' checked' : '') + '> ' + e(c.textoBool || 'Sí') + '</label>';
    }
    var num = c.tipo === 'numero' || c.tipo === 'importe' || c.tipo === 'porcentaje';
    return '<input id="' + id + '"' + (num ? ' class="numero" inputmode="decimal"' : '') +
      ' value="' + e(mostrar(c, v)) + '"' + (c.placeholder ? ' placeholder="' + e(c.placeholder) + '"' : '') + '>';
  }

  // Lee un campo del formulario: { valor } o { error }
  function leer(c) {
    var el = document.getElementById('abm-' + c.clave);
    if (c.tipo === 'bool') return { valor: el.checked };
    var t = el.value.trim();
    if (t === '') return c.requerido ? { error: 'Completá ' + c.etiqueta.toLowerCase() + '.' } : { valor: c.tipo === 'opciones' || c.tipo === 'texto' ? '' : null };
    if (c.tipo === 'numero' || c.tipo === 'importe' || c.tipo === 'porcentaje') {
      var n = F.leerNumero(t);
      if (n === null) return { error: c.etiqueta + ': no es un número válido.' };
      if (c.min !== undefined && n < c.min) return { error: c.etiqueta + ': tiene que ser mayor o igual a ' + c.min + '.' };
      if (c.mayorQueCero && n <= 0) return { error: c.etiqueta + ': tiene que ser mayor que cero.' };
      if (c.tipo === 'porcentaje' && (n < 0 || n > 100)) return { error: c.etiqueta + ': tiene que estar entre 0 y 100.' };
      return { valor: n };
    }
    if (c.tipo === 'cuit') {
      if (!F.cuitValido(t)) return { error: 'El CUIT ' + t + ' no es válido (revisá el dígito verificador).' };
      return { valor: F.digitosCUIT(t) };
    }
    return { valor: t };
  }

  window.ABM = function (cont, cfg) {
    var D = window.Datos;
    var editando = null; // null | 'nuevo' | id

    function lista() { return D.estado.datos[cfg.coleccion]; }

    function formulario() {
      var reg = editando === 'nuevo' ? (cfg.nuevo ? cfg.nuevo() : {}) : lista().filter(function (r) { return r.id === editando; })[0];
      var html = '<div class="tarjeta" id="abm-form"><h2>' + (editando === 'nuevo' ? cfg.textoNuevo : 'Editar ' + cfg.singular) + '</h2><div class="campos">';
      cfg.campos.forEach(function (c) {
        html += '<div class="campo"><label for="abm-' + c.clave + '">' + c.etiqueta + (c.requerido ? ' *' : '') + '</label>' +
          control(c, reg[c.clave]) + (c.ayuda ? '<div class="ayuda">' + c.ayuda + '</div>' : '') + '</div>';
      });
      html += '</div><div class="ayuda" id="abm-errores" style="color:var(--rojo);margin-top:12px"></div>' +
        '<div style="display:flex;gap:8px;margin-top:14px"><button id="abm-aceptar">Aceptar</button>' +
        '<button class="secundario" id="abm-cancelar">Cancelar</button></div></div>';
      return html;
    }

    function tabla() {
      var filas = lista().slice();
      if (cfg.orden) filas.sort(cfg.orden);
      if (!filas.length) return '<div class="tarjeta"><p class="bajada" style="margin:0">' + cfg.textoVacio + '</p></div>';
      var html = '<div class="tarjeta" style="max-width:none"><table><thead><tr>' +
        cfg.columnas.map(function (c) { return '<th' + (c.num ? ' class="num"' : '') + '>' + c.titulo + '</th>'; }).join('') +
        '<th></th></tr></thead><tbody>';
      filas.forEach(function (r) {
        html += '<tr>' + cfg.columnas.map(function (c) {
          return '<td' + (c.num ? ' class="num"' : '') + '>' + c.valor(r) + '</td>';
        }).join('') + '<td class="num" style="white-space:nowrap"><button class="chico secundario" data-editar="' + r.id + '">Editar</button> ' +
          '<button class="chico peligro" data-quitar="' + r.id + '">Quitar</button></td></tr>';
      });
      html += '</tbody>' + (cfg.pie ? cfg.pie(filas) : '') + '</table></div>';
      return html;
    }

    function dibujar() {
      cont.innerHTML = '<h1>' + cfg.titulo + '</h1><p class="bajada">' + (cfg.bajada || '') + '</p>' +
        (editando ? formulario() : '<p><button id="abm-nuevo">' + cfg.textoNuevo + '</button></p>') +
        (cfg.previa ? cfg.previa(lista()) : '') + tabla();

      var nuevo = document.getElementById('abm-nuevo');
      if (nuevo) nuevo.onclick = function () { editando = 'nuevo'; dibujar(); enfocar(); };

      if (editando) {
        document.getElementById('abm-cancelar').onclick = function () { editando = null; dibujar(); };
        document.getElementById('abm-aceptar').onclick = aceptar;
        document.getElementById('abm-form').addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); aceptar(); }
          if (ev.key === 'Escape') { editando = null; dibujar(); }
        });
      }

      cont.querySelectorAll('[data-editar]').forEach(function (b) {
        b.onclick = function () { editando = b.getAttribute('data-editar'); dibujar(); enfocar(); };
      });
      cont.querySelectorAll('[data-quitar]').forEach(function (b) {
        b.onclick = function () { quitar(b.getAttribute('data-quitar')); };
      });
    }

    function enfocar() {
      var primero = document.querySelector('#abm-form input, #abm-form select');
      if (primero) primero.focus();
      document.getElementById('abm-form').scrollIntoView({ block: 'nearest' });
    }

    function aceptar() {
      var original = editando === 'nuevo' ? null : lista().filter(function (r) { return r.id === editando; })[0];
      var reg = {}, errores = [];
      cfg.campos.forEach(function (c) {
        var r = leer(c);
        if (r.error) errores.push(r.error); else reg[c.clave] = r.valor;
      });
      if (!errores.length && cfg.validar) errores = cfg.validar(reg, original);
      if (errores.length) {
        document.getElementById('abm-errores').innerHTML = errores.map(App.escapar).join('<br>');
        return;
      }
      if (original) {
        Object.keys(reg).forEach(function (k) { original[k] = reg[k]; });
      } else {
        reg.id = nuevoId(cfg.prefijo);
        lista().push(reg);
      }
      D.cambio();
      editando = null;
      dibujar();
      App.toast(original ? 'Cambios aplicados (falta guardar)' : cfg.textoAgregado + ' (falta guardar)');
    }

    function quitar(id) {
      var reg = lista().filter(function (r) { return r.id === id; })[0];
      var motivo = cfg.puedeQuitar ? cfg.puedeQuitar(reg) : null;
      if (motivo) {
        App.preguntar('No se puede quitar', '<p>' + App.escapar(motivo) + '</p>', [{ texto: 'Cerrar', valor: true }]);
        return;
      }
      App.preguntar('Quitar ' + cfg.singular, '<p>¿Quito <b>' + App.escapar(cfg.nombre(reg)) + '</b>? Queda en el último backup hasta que guardes.</p>',
        [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }])
        .then(function (ok) {
          if (!ok) return;
          D.estado.datos[cfg.coleccion] = lista().filter(function (r) { return r.id !== id; });
          if (editando === id) editando = null;
          D.cambio();
          dibujar();
        });
    }

    dibujar();
  };
})();
