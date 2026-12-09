/* Vencimientos (Etapa 4): los que se cargan a mano (societarios, impositivos, municipales) y los
   que salen solos de otros módulos (pólizas del art. 2071, ART, IERIC y seguros de contratistas). */
(function () {
  'use strict';

  var F = window.Formato;

  var TIPOS = [['societario', 'Societario'], ['impositivo', 'Impositivo'], ['municipal', 'Municipal'], ['obra', 'Obra y permisos'], ['otro', 'Otro']];
  function nombreTipo(t) { var x = TIPOS.filter(function (o) { return o[0] === t; })[0]; return x ? x[1] : t; }
  function D() { return window.Datos.estado.datos; }

  var verCumplidos = false;

  function automaticos() {
    var a = [];
    if (window.VencimientosPolizas) window.VencimientosPolizas().forEach(function (v) { v.tipo = 'Póliza 2071'; a.push(v); });
    if (window.VencimientosContratistas) window.VencimientosContratistas().forEach(function (v) { v.tipo = 'Contratista'; a.push(v); });
    return a;
  }

  function cuando(fecha) {
    var dias = F.diasHasta(fecha);
    if (dias < 0) return '<span class="etiqueta roja">venció hace ' + (-dias) + ' días</span>';
    if (dias === 0) return '<span class="etiqueta roja">vence hoy</span>';
    if (dias <= 60) return '<span class="etiqueta pendiente">en ' + dias + ' días</span>';
    return '<span class="etiqueta celeste">en ' + dias + ' días</span>';
  }

  window.VistaVencimientos = function (cont) {
    var d = D();
    var manuales = d.vencimientos.filter(function (v) { return verCumplidos || v.estado !== 'cumplido'; });
    var todos = manuales.map(function (v) { return { v: v, manual: true, fecha: v.fecha }; })
      .concat(automaticos().map(function (v) { return { v: v, manual: false, fecha: v.fecha }; }))
      .sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    var html = '<div class="perfil-cab"><div><h1>Vencimientos</h1><p class="bajada" style="margin:4px 0 0">Obligaciones de la sociedad y de la obra, ordenadas por fecha.</p></div></div>' +
      '<p><label style="display:inline-flex;gap:8px;align-items:center"><input type="checkbox" id="ve-cump"' + (verCumplidos ? ' checked' : '') + '> Ver también los cumplidos</label></p>' +
      '<div class="tarjeta">' + (todos.length ? '<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Qué vence</th><th>Cuándo</th><th></th></tr></thead><tbody>' + todos.map(function (x) {
        var v = x.v;
        var cumplido = x.manual && v.estado === 'cumplido';
        return '<tr' + (cumplido ? ' style="opacity:.55"' : '') + '><td class="corto">' + F.fecha(v.fecha) + '</td><td>' + (x.manual ? nombreTipo(v.tipo) : v.tipo) + '</td><td>' +
          (v.href ? '<a href="' + v.href + '">' + App.escapar(v.descripcion) + '</a>' : App.escapar(v.descripcion)) + (v.observaciones ? '<br><small>' + App.escapar(v.observaciones) + '</small>' : '') +
          '</td><td>' + (cumplido ? '<span class="etiqueta ok">cumplido</span>' : cuando(v.fecha)) + '</td><td class="num" style="white-space:nowrap">' +
          (x.manual ? '<button class="chico secundario" data-cumplir="' + v.id + '">' + (cumplido ? 'Reabrir' : 'Cumplido') + '</button> <button class="chico peligro" data-quitar="' + v.id + '">Quitar</button>' : '<small style="color:var(--suave)">automático</small>') +
          '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="bajada" style="margin:0">No hay vencimientos pendientes.</p>') + '</div>';
    html += '<div class="tarjeta"><h2>Agregar vencimiento</h2><div class="campos">' +
      '<div class="campo"><label for="ve-tipo">Tipo</label><select id="ve-tipo">' + TIPOS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="ve-desc">Qué vence *</label><input id="ve-desc" placeholder="DDJJ de Ganancias, beneficiario final, aviso de inicio de obra"></div>' +
      '<div class="campo"><label for="ve-fecha">Fecha *</label><input id="ve-fecha" placeholder="dd/mm/aaaa"></div>' +
      '<div class="campo"><label for="ve-obs">Observaciones</label><input id="ve-obs"></div>' +
      '</div><div class="ayuda" id="ve-err" style="color:var(--rojo)"></div><p><button id="ve-agregar">Agregar vencimiento</button></p>' +
      '<p class="ayuda">Las fechas de ARCA, ARBA y DPPJ se toman del calendario oficial de cada año: la app no las inventa.</p></div>';
    cont.innerHTML = html;

    document.getElementById('ve-cump').onchange = function (ev) { verCumplidos = ev.target.checked; window.VistaVencimientos(cont); };
    document.getElementById('ve-agregar').onclick = function () {
      var $ = function (x) { return document.getElementById('ve-' + x).value.trim(); };
      var v = { id: 'v' + Date.now().toString(36), tipo: $('tipo'), descripcion: $('desc'), fecha: F.leerFecha($('fecha')), observaciones: $('obs'), estado: 'pendiente' };
      var err = [];
      if (!v.descripcion) err.push('Falta qué vence.');
      if (!v.fecha) err.push('Fecha inválida (dd/mm/aaaa).');
      if (err.length) { document.getElementById('ve-err').innerHTML = err.join('<br>'); return; }
      d.vencimientos.push(v);
      window.Datos.cambio();
      window.VistaVencimientos(cont);
    };
    cont.querySelectorAll('[data-cumplir]').forEach(function (b) {
      b.onclick = function () {
        var v = d.vencimientos.filter(function (x) { return x.id === b.getAttribute('data-cumplir'); })[0];
        v.estado = v.estado === 'cumplido' ? 'pendiente' : 'cumplido';
        window.Datos.cambio();
        window.VistaVencimientos(cont);
      };
    });
    cont.querySelectorAll('[data-quitar]').forEach(function (b) {
      b.onclick = function () {
        App.preguntar('Quitar vencimiento', '<p>¿Lo quito? Si ya se cumplió, conviene marcarlo como cumplido.</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }]).then(function (ok) {
          if (!ok) return;
          d.vencimientos = d.vencimientos.filter(function (x) { return x.id !== b.getAttribute('data-quitar'); });
          window.Datos.cambio();
          window.VistaVencimientos(cont);
        });
      };
    });
  };
})();
