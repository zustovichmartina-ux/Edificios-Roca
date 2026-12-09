/* Arranque, menú, barra de estado, guardado y navegación (#/ruta o #/ruta/id). */
(function () {
  'use strict';

  var F = window.Formato;
  var D = window.Datos;

  // Íconos de línea (24×24, trazo del color del texto).
  var ICONOS = {
    panel: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
    clientes: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.6 2.5 3 5.2"/>',
    unidades: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4"/>',
    contratos: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    cobranzas: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M15 15h3"/>',
    impuestos: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    ganancias: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    proveedores: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    compras: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    contratistas: '<path d="M5 17a7 7 0 0 1 14 0M10 10V6.5h4V10M3 17h18M5 20h14"/>',
    fondeo: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    polizas: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    vencimientos: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    reportes: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    parametros: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    compradores: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.8-3.6 3.4-5.5 6.5-5.5 1.4 0 2.7.4 3.8 1.1M18 14v6M15 17h6"/>',
    mas: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
  };
  function icono(nombre) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONOS[nombre] || '') + '</svg>';
  }

  // Módulos del plan (docs/plan.md). vista: función que dibuja; etapa: cuándo se hace; oculto: fuera del menú.
  var MODULOS = [
    { grupo: 'General' },
    { ruta: 'panel', nombre: 'Panel', vista: window.VistaPanel },
    { grupo: 'Ventas' },
    { ruta: 'clientes', nombre: 'Clientes', vista: window.VistaClientes },
    { ruta: 'unidades', nombre: 'Unidades', vista: window.VistaUnidades },
    { ruta: 'contratos', nombre: 'Contratos y cuotas', vista: window.VistaContratos },
    { ruta: 'cobranzas', nombre: 'Cobranzas y facturas', vista: window.VistaCobranzas },
    { ruta: 'compradores', nombre: 'Compradores', vista: window.VistaCompradores, oculto: true },
    { grupo: 'Impuestos' },
    { ruta: 'impuestos', nombre: 'Devengamiento', vista: window.VistaImpuestos, etapa: 2 },
    { ruta: 'ganancias', nombre: 'Resultado por unidad', vista: window.VistaGanancias, etapa: 2 },
    { grupo: 'Compras' },
    { ruta: 'proveedores', nombre: 'Proveedores', vista: window.VistaProveedores },
    { ruta: 'compras', nombre: 'Compras y pagos', vista: window.VistaCompras },
    { ruta: 'contratistas', nombre: 'Contratistas', vista: window.VistaContratistas, etapa: 3 },
    { grupo: 'Sociedad' },
    { ruta: 'fondeo', nombre: 'Socios y fondeo', vista: window.VistaFondeo, etapa: 4 },
    { ruta: 'polizas', nombre: 'Pólizas art. 2071', vista: window.VistaPolizas, etapa: 4 },
    { ruta: 'vencimientos', nombre: 'Vencimientos', vista: window.VistaVencimientos, etapa: 4 },
    { ruta: 'reportes', nombre: 'Reportes', vista: window.VistaReportes, etapa: 5 },
    { ruta: 'parametros', nombre: 'Parámetros', vista: window.VistaParametros }
  ];
  var PESTANAS_MOVIL = ['panel', 'clientes', 'cobranzas', 'compras'];

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Utilidades compartidas por las vistas ---------- */

  function toast(texto) {
    var t = $('toast');
    t.textContent = texto;
    t.classList.add('visible');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.classList.remove('visible'); }, 2600);
  }

  // Diálogo con botones: [{ texto, valor, clase }]. Devuelve una promesa con el valor elegido.
  function preguntar(titulo, html, botones) {
    var dlg = $('dialogo');
    $('dialogo-titulo').textContent = titulo;
    $('dialogo-texto').innerHTML = html;
    var acc = $('dialogo-acciones');
    acc.innerHTML = '';
    return new Promise(function (ok) {
      botones.forEach(function (b) {
        var btn = document.createElement('button');
        btn.textContent = b.texto;
        if (b.clase) btn.className = b.clase;
        btn.onclick = function () { dlg.close(); ok(b.valor); };
        acc.appendChild(btn);
      });
      dlg.oncancel = function () { ok(null); };
      dlg.showModal();
    });
  }

  function error(e) {
    console.error(e);
    if (e && e.name === 'AbortError') return; // el usuario cerró el selector
    preguntar('No se pudo completar', '<p>' + escapar(e && e.message ? e.message : String(e)) + '</p>', [{ texto: 'Cerrar', valor: true }]);
  }

  function escapar(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Pestañas de una pantalla: [[clave, nombre]]. Se enlazan con data-tab.
  function pestanas(lista, activa) {
    return '<div class="pestanas" role="tablist">' + lista.map(function (x) {
      return '<button role="tab" aria-selected="' + (x[0] === activa) + '" class="' + (x[0] === activa ? 'activa' : '') + '" data-tab="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  window.App = { toast: toast, preguntar: preguntar, error: error, escapar: escapar, ir: ir, dibujar: dibujar, pestanas: pestanas, icono: icono };

  /* ---------- Rutas ---------- */

  function partes() {
    var r = (location.hash || '').replace(/^#\/?/, '').split('/');
    var ruta = MODULOS.some(function (m) { return m.ruta === r[0]; }) ? r[0] : 'panel';
    return { ruta: ruta, id: r[1] ? decodeURIComponent(r[1]) : null };
  }

  /* ---------- Menú ---------- */

  function dibujarMenu() {
    var actual = partes().ruta;
    if (actual === 'compradores') actual = 'clientes';
    var html = '<div class="marca"><div class="logo">R</div><div><strong>Roca 3170</strong><span>Gestión del edificio</span></div></div>';
    MODULOS.forEach(function (m) {
      if (m.grupo) { html += '<div class="grupo">' + m.grupo + '</div>'; return; }
      if (m.oculto) return;
      html += '<a href="#/' + m.ruta + '" class="' + (m.ruta === actual ? 'activo' : '') + '"' + (m.ruta === actual ? ' aria-current="page"' : '') + '>' +
        icono(m.ruta) + '<span>' + m.nombre + '</span>' + (!m.vista ? '<small>Etapa ' + m.etapa + '</small>' : '') + '</a>';
    });
    $('menu').innerHTML = html;

    var enPestana = PESTANAS_MOVIL.indexOf(actual) >= 0;
    $('pestanas-movil').innerHTML = PESTANAS_MOVIL.map(function (r) {
      var m = MODULOS.filter(function (x) { return x.ruta === r; })[0];
      var nombre = { cobranzas: 'Cobranzas', compras: 'Compras' }[r] || m.nombre;
      return '<a href="#/' + r + '" class="' + (r === actual ? 'activo' : '') + '">' + icono(r) + nombre + '</a>';
    }).join('') + '<button type="button" id="btn-mas" class="' + (enPestana ? '' : 'activo') + '" aria-label="Más secciones">' + icono('mas') + 'Más</button>';
    $('btn-mas').onclick = function () { document.body.classList.toggle('menu-abierto'); };
  }

  /* ---------- Barra de estado ---------- */

  function dibujarEstado() {
    var e = D.estado;
    var txt;
    if ((e.modo === 'nube' || e.modo === 'servidor') && !e.conectado) {
      txt = '<span class="punto mal"></span>' + (e.errorNube ? '<b>Sin conexión a la base.</b> ' + escapar(e.errorNube) : 'Conectando con la base de datos…');
    } else if (!e.conectado && !D.soportaCarpetas()) {
      txt = '<span class="punto mal"></span>Este navegador no guarda en carpetas: usá Chrome o Edge, o exportá el JSON.';
    } else if (!e.conectado) {
      txt = '<span class="punto mal"></span><b>Sin carpeta de datos.</b> Los cambios no se guardan.';
    } else if (e.sinGuardar) {
      txt = '<span class="punto pend"></span><b>Cambios sin guardar</b> en ' + escapar(e.nombreCarpeta);
      if (e.cambioRemoto) txt += ' · <b>otra persona guardó mientras tanto</b>';
    } else {
      var g = e.datos.meta && e.datos.meta.guardado ? new Date(e.datos.meta.guardado) : null;
      txt = '<span class="punto ok"></span>Guardado' +
        (g ? ' el ' + F.fecha(F.hoyISO(g)) + ' a las ' + String(g.getHours()).padStart(2, '0') + ':' + String(g.getMinutes()).padStart(2, '0') : '') + ' en ' + escapar(e.nombreCarpeta);
    }
    if (e.modo === 'servidor' && e.conectado && !D.tieneClave() && !e.sinGuardar) txt += ' · <b>solo lectura</b> (para cargar datos hace falta la clave)';
    $('estado-datos').innerHTML = txt;
    var btn = $('btn-guardar');
    btn.disabled = !e.conectado || !e.sinGuardar;
    document.title = (e.sinGuardar ? '• ' : '') + 'Gestión Edificio Roca 3170';
  }

  /* ---------- Guardar ---------- */

  function guardar() {
    if (!D.estado.conectado || !D.estado.sinGuardar) return Promise.resolve();
    return D.guardar(false).then(function (r) {
      if (r === 'guardado') { toast('Guardado, con copia en backups'); return; }
      var nube = D.esNube && D.esNube();
      return preguntar('Otra persona guardó cambios',
        '<p>' + (nube ? 'Los datos de la nube cambiaron' : 'El archivo de datos cambió en el disco') + ' después de que lo abriste. Si guardás igual, se pierden los cambios de la otra persona.</p>' +
        '<p>Para no pisar nada: anotá lo que cargaste, recargá y volvé a cargarlo.</p>',
        [
          { texto: 'Cancelar', valor: null, clase: 'secundario' },
          { texto: 'Recargar (pierdo lo mío)', valor: 'recargar', clase: 'secundario' },
          { texto: 'Guardar igual', valor: 'forzar', clase: 'peligro' }
        ]).then(function (v) {
        if (v === 'forzar') return D.guardar(true).then(function () { toast('Guardado'); });
        if (v === 'recargar') return D.recargar().then(function () { dibujar(); toast(nube ? 'Datos recargados de la nube' : 'Datos recargados del disco'); });
      });
    }).catch(function (e) {
      if (e && e.code === 'clave') return pedirClave(e.status === 401 ? 'La clave no es correcta.' : '');
      error(e);
    });
  }

  // Modo servidor: guardar pide la clave de carga una vez; queda recordada en este navegador.
  function pedirClave(aviso) {
    return preguntar('Clave para cargar datos',
      (aviso ? '<p style="color:var(--rojo)">' + escapar(aviso) + '</p>' : '') +
      '<p>Ver la app es libre con el link. Para guardar cambios hace falta la clave que da el estudio.</p>' +
      '<div class="campo"><label for="clave-carga">Clave</label><input id="clave-carga" type="password" autocomplete="current-password"></div>',
      [{ texto: 'Cancelar', valor: null, clase: 'secundario' }, { texto: 'Guardar', valor: 'ok' }]).then(function (v) {
      var c = (document.getElementById('clave-carga') || {}).value || '';
      if (!v || !c.trim()) return;
      D.ponerClave(c.trim());
      return guardar();
    });
  }

  /* ---------- Tablas como fichas en el celular ---------- */
  // Cada celda lleva el título de su columna; el CSS lo muestra a la izquierda en pantallas chicas.
  function etiquetarTablas(raiz) {
    raiz.querySelectorAll('table').forEach(function (t) {
      var ths = t.querySelectorAll('thead th');
      if (!ths.length || t.classList.contains('sin-fichas')) return;
      t.classList.add('fichas');
      var titulos = [];
      ths.forEach(function (th) { var n = +(th.getAttribute('colspan') || 1); for (var i = 0; i < n; i++) titulos.push(th.textContent.trim()); });
      t.querySelectorAll('tbody tr').forEach(function (tr) {
        var i = 0;
        Array.prototype.forEach.call(tr.children, function (td) {
          if (!td.hasAttribute('data-etiqueta')) td.setAttribute('data-etiqueta', titulos[i] || '');
          i += +(td.getAttribute('colspan') || 1);
        });
      });
    });
  }
  var pendiente = false;
  new MutationObserver(function () {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(function () { pendiente = false; etiquetarTablas($('principal')); });
  }).observe($('principal'), { childList: true, subtree: true });

  /* ---------- Navegación ---------- */

  function ir(ruta) { location.hash = '#/' + ruta; }

  function dibujar() {
    document.body.classList.remove('menu-abierto');
    dibujarMenu();
    dibujarEstado();
    var p = partes();
    var m = MODULOS.filter(function (x) { return x.ruta === p.ruta; })[0];
    var cont = $('principal');
    if (m.vista) m.vista(cont, p.id);
    else window.VistaProximamente(cont, m);
    cont.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', dibujar);
  D.alCambiar(dibujarEstado);
  $('btn-guardar').addEventListener('click', guardar);
  $('fondo-menu').addEventListener('click', function () { document.body.classList.remove('menu-abierto'); });
  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); guardar(); }
    if (ev.key === 'Escape') document.body.classList.remove('menu-abierto');
  });
  window.addEventListener('beforeunload', function (ev) {
    if (D.estado.sinGuardar) { ev.preventDefault(); ev.returnValue = ''; }
  });

  D.iniciar().then(dibujar).catch(function (e) { dibujar(); error(e); });
})();
