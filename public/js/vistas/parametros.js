/* Parámetros: datos de la sociedad, parámetros fiscales editables e índices CAC.
   Ningún valor fiscal está escrito en el código: lo que falta queda "a completar". */
(function () {
  'use strict';

  var F = window.Formato;

  // tipo: texto | numero | porcentaje | fecha | opciones
  var SECCIONES = [
    {
      titulo: 'Sociedad', objeto: 'proyecto', campos: [
        { clave: 'razonSocial', etiqueta: 'Razón social', tipo: 'texto' },
        { clave: 'cuit', etiqueta: 'CUIT', tipo: 'texto', requerido: true, ayuda: 'Formato 30-12345678-9' },
        { clave: 'domicilio', etiqueta: 'Sede', tipo: 'texto' },
        { clave: 'matriculaDPPJ', etiqueta: 'Matrícula DPPJ', tipo: 'texto' },
        { clave: 'cierreEjercicio', etiqueta: 'Cierre de ejercicio', tipo: 'texto' },
        { clave: 'fechaAfectacionPH', etiqueta: 'Fecha de afectación a propiedad horizontal', tipo: 'fecha', ayuda: 'Vacía hasta que se inscriba el reglamento. Los boletos anteriores necesitan póliza del art. 2071.' }
      ]
    },
    {
      titulo: 'IVA y terreno', objeto: 'parametros', campos: [
        { clave: 'pctTerrenoIVA', etiqueta: '% del precio que es terreno (no gravado)', tipo: 'porcentaje', requerido: true, pendiente: 3, ayuda: 'Se fija en el boleto y se aplica igual a todas las unidades. Cada contrato puede tener el suyo.' },
        { clave: 'metodoTerreno', etiqueta: 'Método del % de terreno', tipo: 'opciones', pendiente: 3, opciones: [['', 'A definir'], ['valuacion', 'Valuación fiscal (ARBA)'], ['costo', 'Costo del terreno / costo total'], ['tasacion', 'Tasación']] },
        { clave: 'respaldoTerreno', etiqueta: 'Respaldo del % de terreno', tipo: 'texto', ayuda: 'Escritura, tasación o valuación que lo sostiene.' },
        { clave: 'alicuotaIVA', etiqueta: 'Alícuota de IVA', tipo: 'porcentaje', requerido: true, ayuda: '21% para oficinas, locales y cocheras.' },
        { clave: 'congelaPrecio', etiqueta: 'Las cuotas congelan precio (valor por defecto de los contratos)', tipo: 'opciones', pendiente: 2, opciones: [['si', 'Sí: se factura cada cobro'], ['no', 'No: IVA en la posesión o escritura']] }
      ]
    },
    {
      titulo: 'Ingresos Brutos y Sellos (PBA)', objeto: 'parametros', campos: [
        { clave: 'alicuotaIIBB', etiqueta: 'Alícuota de IIBB', tipo: 'porcentaje', requerido: true, pendiente: 4 },
        { clave: 'fuenteIIBB', etiqueta: 'Fuente de la alícuota de IIBB', tipo: 'texto', ayuda: 'Ley Impositiva, artículo y código de actividad.' },
        { clave: 'alicuotaSellos', etiqueta: 'Alícuota de Sellos', tipo: 'porcentaje', requerido: true, pendiente: 4 },
        { clave: 'fuenteSellos', etiqueta: 'Fuente de la alícuota de Sellos', tipo: 'texto' },
        { clave: 'repartoSellos', etiqueta: 'Sellos del boleto a cargo de la sociedad', tipo: 'porcentaje', ayuda: 'Lo habitual es 50% y el resto el comprador.' },
        { clave: 'alicuotaSellosObra', etiqueta: 'Alícuota de Sellos de contratos de obra', tipo: 'porcentaje', requerido: true, pendiente: 4 },
        { clave: 'repartoSellosObra', etiqueta: 'Sellos de contratos de obra a cargo de la sociedad', tipo: 'porcentaje' },
        { clave: 'alicuotaSellosMutuo', etiqueta: 'Alícuota de Sellos de mutuos de accionistas', tipo: 'porcentaje', requerido: true, pendiente: 4 }
      ]
    },
    {
      titulo: 'Avisos', objeto: 'parametros', campos: [
        { clave: 'diasAvisoPago', etiqueta: 'Avisar pagos que vencen dentro de (días)', tipo: 'numero', ayuda: 'El panel muestra los pagos a proveedores vencidos y los que vencen dentro de estos días.' },
        { clave: 'diasAvisoCobro', etiqueta: 'Avisar cuotas que vencen dentro de (días)', tipo: 'numero', ayuda: 'Cuotas de clientes que el panel muestra para cobrar o avisar.' }
      ]
    },
    {
      titulo: 'Ganancias', objeto: 'parametros', campos: [
        { clave: 'criterioCostoUnidad', etiqueta: 'Criterio de costo por unidad', tipo: 'opciones', pendiente: 3, opciones: [['valorRelativo', 'Valor relativo de venta'], ['superficie', 'Superficie (m²)'], ['porcentualPH', 'Porcentual del reglamento de PH']] },
        { clave: 'costoTerreno', etiqueta: 'Costo del terreno', tipo: 'numero', requerido: true, ayuda: 'Se suma a las compras de obra para el costo del proyecto.' },
        { clave: 'costoEstimadoTotal', etiqueta: 'Costo total estimado del proyecto', tipo: 'numero', ayuda: 'Mientras los costos no cierren, se reparte este importe y el resultado queda para ajustar.' },
        { clave: 'costosCerrados', etiqueta: 'Los costos del proyecto están cerrados', tipo: 'opciones', bool: true, opciones: [['no', 'No: usar el costo estimado'], ['si', 'Sí: usar el costo real']] }
      ]
    }
  ];

  function valorMostrado(campo, v) {
    if (v === null || v === undefined) return '';
    if (campo.tipo === 'porcentaje' || campo.tipo === 'numero') return F.numero(v, 2).replace(/,?0+$/, ''); // 20,50 -> 20,5 · 21,00 -> 21
    if (campo.tipo === 'fecha') return F.fecha(v);
    if (campo.tipo === 'opciones' && typeof v === 'boolean') return v ? 'si' : 'no';
    return v;
  }

  function control(campo, v) {
    var id = 'f-' + campo.clave;
    var vacio = v === null || v === undefined || v === '';
    var clase = campo.requerido && vacio ? ' class="a-completar' : ' class="';
    if (campo.tipo === 'porcentaje' || campo.tipo === 'numero') clase += ' numero';
    clase += '"';
    if (campo.tipo === 'opciones') {
      var actual = valorMostrado(campo, v);
      return '<select id="' + id + '">' + campo.opciones.map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === actual ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>';
    }
    var ph = campo.requerido ? 'a completar' : (campo.tipo === 'fecha' ? 'dd/mm/aaaa' : '');
    return '<input id="' + id + '"' + clase + ' value="' + App.escapar(valorMostrado(campo, v)) + '" placeholder="' + ph + '"' +
      (campo.tipo === 'porcentaje' ? ' inputmode="decimal"' : '') + '>';
  }

  // Lee el control y devuelve { ok, valor } o { ok: false, mensaje }
  function leer(campo, el) {
    var t = el.value.trim();
    if (campo.tipo === 'porcentaje' || campo.tipo === 'numero') {
      if (t === '') return { ok: true, valor: null };
      var n = F.leerNumero(t);
      if (n === null) return { ok: false, mensaje: 'No es un número válido.' };
      if (campo.tipo === 'porcentaje' && (n < 0 || n > 100)) return { ok: false, mensaje: 'Tiene que estar entre 0 y 100.' };
      return { ok: true, valor: n };
    }
    if (campo.tipo === 'fecha') {
      if (t === '') return { ok: true, valor: null };
      var iso = F.leerFecha(t);
      return iso ? { ok: true, valor: iso } : { ok: false, mensaje: 'Fecha inválida: usá dd/mm/aaaa.' };
    }
    if (campo.tipo === 'opciones' && (campo.clave === 'congelaPrecio' || campo.bool)) return { ok: true, valor: t === 'si' };
    return { ok: true, valor: t };
  }

  function seccionCampos(datos, s) {
    var html = '<div class="tarjeta"><h2>' + s.titulo + '</h2><div class="campos">';
    s.campos.forEach(function (c) {
      var v = datos[s.objeto][c.clave];
      html += '<div class="campo"><label for="f-' + c.clave + '">' + c.etiqueta +
        (c.pendiente ? ' <span class="etiqueta pendiente" title="Definición pendiente del estudio">Pendiente #' + c.pendiente + '</span>' : '') +
        '</label>' + control(c, v) + '<div class="ayuda" id="a-' + c.clave + '">' + (c.ayuda || '') + '</div></div>';
    });
    return html + '</div></div>';
  }

  function seccionCAC(datos) {
    var p = datos.parametros;
    var filas = datos.indiceCAC.slice().sort(function (a, b) { return a.mes < b.mes ? 1 : -1; });
    var html = '<div class="tarjeta"><h2>Índices CAC</h2>' +
      '<div class="campos" style="margin-bottom:14px"><div class="campo"><label for="f-mesAjusteCAC">Índice que se usa para ajustar cada cobro</label>' +
      '<select id="f-mesAjusteCAC"><option value="cobro"' + (p.mesAjusteCAC === 'cobro' ? ' selected' : '') + '>El del mes del cobro</option>' +
      '<option value="anterior"' + (p.mesAjusteCAC === 'anterior' ? ' selected' : '') + '>El del mes anterior al cobro</option></select></div></div>';
    if (filas.length) {
      html += '<table class="tabla-cac"><thead><tr><th>Mes</th><th class="num">Índice</th><th class="num">Variación</th><th></th></tr></thead><tbody>';
      filas.forEach(function (f, i) {
        var previo = filas[i + 1];
        var vari = previo ? F.numero((f.valor / previo.valor - 1) * 100, 2) + '%' : '';
        html += '<tr><td>' + F.periodo(f.mes) + '</td><td class="num">' + F.numero(f.valor, 2) + '</td><td class="num">' + vari +
          '</td><td class="num"><button class="chico peligro" data-borrar="' + f.mes + '">Quitar</button></td></tr>';
      });
      html += '</tbody></table>';
    } else {
      html += '<p class="bajada">Todavía no hay índices cargados.</p>';
    }
    html += '<div class="alta"><div class="campo"><label for="cac-mes">Mes</label><input id="cac-mes" type="month"></div>' +
      '<div class="campo"><label for="cac-valor">Índice</label><input id="cac-valor" class="numero" inputmode="decimal" placeholder="ej. 12.345,6"></div>' +
      '<button id="cac-agregar">Agregar índice</button></div>' +
      '<div class="ayuda" id="cac-aviso" style="margin-top:6px;color:var(--rojo)"></div></div>';
    return html;
  }

  // Solo en la app publicada (nube o servidor): bajar una copia de los datos o traer los de la app local.
  function seccionCopia() {
    var D = window.Datos;
    if (!D.esNube() && !D.esServidor()) return '';
    var donde = D.esServidor() ? 'en el servidor' : 'en la nube';
    return '<div class="tarjeta"><h2>Copia de los datos</h2>' +
      '<p class="bajada">La app guarda ' + donde + ' y conserva las últimas 30 versiones. Podés bajar una copia en JSON, o traer el archivo <b>roca-datos.json</b> de la app local para seguir con esos datos acá.</p>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="secundario" id="cp-exportar">Bajar copia (JSON)</button>' +
      '<label class="boton secundario" style="display:inline-block">Importar JSON<input type="file" accept=".json,application/json" id="cp-importar" hidden></label></p>' +
      '<p class="ayuda">Importar reemplaza todo lo que hay en la app. No queda grabado hasta que toques Guardar.</p></div>';
  }

  window.VistaParametros = function (cont) {
    var D = window.Datos;
    var datos = D.estado.datos;

    cont.innerHTML = '<h1>Parámetros</h1>' +
      '<p class="bajada">Los valores fiscales se cargan acá y nunca en el código. Lo que falta queda <b>a completar</b> y la app no calcula con un supuesto.</p>' +
      SECCIONES.map(function (s) { return seccionCampos(datos, s); }).join('') + seccionCAC(datos) + seccionCopia();

    // Campos: se guardan en memoria al salir del campo; se graban en disco con Guardar.
    SECCIONES.forEach(function (s) {
      s.campos.forEach(function (c) {
        var el = document.getElementById('f-' + c.clave);
        el.addEventListener('change', function () {
          var r = leer(c, el);
          var ayuda = document.getElementById('a-' + c.clave);
          if (!r.ok) {
            ayuda.textContent = r.mensaje;
            ayuda.style.color = 'var(--rojo)';
            return;
          }
          ayuda.textContent = c.ayuda || '';
          ayuda.style.color = '';
          datos[s.objeto][c.clave] = r.valor;
          if (c.tipo !== 'opciones') {
            el.value = valorMostrado(c, r.valor);
            el.classList.toggle('a-completar', !!c.requerido && (r.valor === null || r.valor === ''));
          }
          D.cambio();
        });
      });
    });

    document.getElementById('f-mesAjusteCAC').addEventListener('change', function (ev) {
      datos.parametros.mesAjusteCAC = ev.target.value;
      D.cambio();
    });

    document.getElementById('cac-agregar').addEventListener('click', function () {
      var mes = document.getElementById('cac-mes').value;
      var valor = F.leerNumero(document.getElementById('cac-valor').value);
      var aviso = document.getElementById('cac-aviso');
      if (!/^\d{4}-\d{2}$/.test(mes)) { aviso.textContent = 'Elegí el mes.'; return; }
      if (valor === null || valor <= 0) { aviso.textContent = 'El índice tiene que ser un número mayor que cero.'; return; }
      var existe = datos.indiceCAC.filter(function (i) { return i.mes === mes; })[0];
      var seguir = existe
        ? App.preguntar('Ya hay un índice para ' + F.periodo(mes), '<p>Está cargado ' + F.numero(existe.valor, 2) + '. ¿Lo reemplazo por ' + F.numero(valor, 2) + '?</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Reemplazar', valor: true }])
        : Promise.resolve(true);
      seguir.then(function (ok) {
        if (!ok) return;
        if (existe) existe.valor = valor;
        else datos.indiceCAC.push({ mes: mes, valor: valor });
        D.cambio();
        window.VistaParametros(cont);
        App.toast('Índice de ' + F.periodo(mes) + ' cargado');
      });
    });

    var exp = document.getElementById('cp-exportar');
    if (exp) {
      exp.onclick = function () { D.exportarJSON().catch(App.error); };
      document.getElementById('cp-importar').onchange = function (ev) {
        var archivo = ev.target.files[0];
        ev.target.value = '';
        if (!archivo) return;
        App.preguntar('Importar datos', '<p>Se reemplaza todo lo cargado en la app por el contenido de <b>' + App.escapar(archivo.name) + '</b>. Lo actual sigue en las versiones guardadas.</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Importar', valor: true, clase: 'peligro' }]).then(function (ok) {
          if (!ok) return;
          D.importarJSON(archivo).then(function () { App.dibujar(); App.toast('Datos importados: tocá Guardar para grabarlos'); }, function () { App.error(new Error('El archivo no es un JSON de datos válido.')); });
        });
      };
    }

    cont.querySelectorAll('[data-borrar]').forEach(function (b) {
      b.addEventListener('click', function () {
        var mes = b.getAttribute('data-borrar');
        App.preguntar('Quitar índice', '<p>¿Quito el índice CAC de ' + F.periodo(mes) + '?</p>',
          [{ texto: 'Cancelar', valor: false, clase: 'secundario' }, { texto: 'Quitar', valor: true, clase: 'peligro' }])
          .then(function (ok) {
            if (!ok) return;
            datos.indiceCAC = datos.indiceCAC.filter(function (i) { return i.mes !== mes; });
            D.cambio();
            window.VistaParametros(cont);
          });
      });
    });
  };
})();
