/* Datos de la app: estado en memoria, guardado en una carpeta de Z: y backups.
   Publicada en claude.ai (modo nube), guarda en la base compartida de la página.
   Usa la API de archivos de Chrome/Edge: se elige la carpeta "datos" una vez, la app
   recuerda el permiso y lee/escribe roca-datos.json ahí. Cada guardado deja una copia
   con fecha en datos/backups/. */
(function (raiz) {
  'use strict';

  var ARCHIVO = 'roca-datos.json';
  var CARPETA_BACKUPS = 'backups';
  var VERSION = 1;

  function datosIniciales() {
    return {
      version: VERSION,
      proyecto: {
        razonSocial: 'Edificio Roca 3170 S.A.',
        cuit: '',
        domicilio: 'Roca 3170, Mar del Plata (PBA)',
        matriculaDPPJ: '170475 · Legajo 305117',
        cierreEjercicio: '30/09',
        fechaAfectacionPH: null,
        valorAccion: 1000,
        capitalIntegradoInicial: 7500000,  // 25% integrado en la constitución
        socios: [
          { id: 's1', nombre: 'Adam Maximiliano Prenski', acciones: 29700 },
          { id: 's2', nombre: 'Ezequiel Omar Poledo', acciones: 300 }
        ]
      },
      parametros: {
        pctTerrenoIVA: null,          // % (20 = 20%). PENDIENTE #3
        metodoTerreno: '',            // valuacion | costo | tasacion. PENDIENTE #3
        respaldoTerreno: '',
        alicuotaIVA: 21,
        alicuotaIIBB: null,           // PENDIENTE #4
        fuenteIIBB: '',
        alicuotaSellos: null,         // PENDIENTE #4
        fuenteSellos: '',
        repartoSellos: 50,            // % a cargo de la sociedad
        criterioCostoUnidad: 'valorRelativo', // valorRelativo | superficie | porcentualPH. PENDIENTE #3
        mesAjusteCAC: 'cobro',        // cobro | anterior
        congelaPrecio: true,          // default de contratos. PENDIENTE #2
        diasAvisoPago: 7,             // avisar pagos que vencen dentro de estos días
        diasAvisoCobro: 7,            // avisar cuotas que vencen dentro de estos días
        alicuotaSellosObra: null,     // contratos de obra con contratistas. PENDIENTE #4
        repartoSellosObra: 50,
        alicuotaSellosMutuo: null,    // mutuos y préstamos de accionistas. PENDIENTE #4
        costoTerreno: null,           // costo del terreno activado (Ganancias, R6)
        costoEstimadoTotal: null,     // presupuesto total del proyecto mientras no cierren los costos
        costosCerrados: false
      },
      indiceCAC: [],
      unidades: [],
      compradores: [],
      contratos: [],
      cuotas: [],
      cobros: [],
      facturas: [],
      proveedores: [],
      comprobantes: [],               // compras: facturas, notas de débito y de crédito de proveedores
      pagos: [],                      // pagos a proveedores, cada uno contra un comprobante
      fondeo: [],
      vencimientos: [
        { id: 'v1', tipo: 'societario', descripcion: 'Integración del saldo de capital (el pendiente está en Socios y fondeo)', fecha: '2027-10-16', estado: 'pendiente' },
        { id: 'v2', tipo: 'societario', descripcion: 'Estados contables y asamblea ordinaria del ejercicio al 30/09/2026', fecha: '2027-01-31', estado: 'pendiente' }
      ],
      meta: { guardado: null }
    };
  }

  // Completa campos que falten (datos de una versión anterior) sin pisar lo cargado.
  function completar(datos) {
    var base = datosIniciales();
    Object.keys(base).forEach(function (k) {
      if (datos[k] === undefined) datos[k] = base[k];
      else if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
        Object.keys(base[k]).forEach(function (j) {
          if (datos[k][j] === undefined) datos[k][j] = base[k][j];
        });
      }
    });
    return datos;
  }

  /* ---------- Recordar la carpeta entre sesiones (IndexedDB) ---------- */

  function abrirBD() {
    return new Promise(function (ok, mal) {
      var pedido = indexedDB.open('app-roca', 1);
      pedido.onupgradeneeded = function () { pedido.result.createObjectStore('handles'); };
      pedido.onsuccess = function () { ok(pedido.result); };
      pedido.onerror = function () { mal(pedido.error); };
    });
  }

  function guardarHandle(handle) {
    return abrirBD().then(function (bd) {
      return new Promise(function (ok, mal) {
        var tx = bd.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(handle, 'carpeta');
        tx.oncomplete = function () { ok(); };
        tx.onerror = function () { mal(tx.error); };
      });
    });
  }

  function leerHandle() {
    return abrirBD().then(function (bd) {
      return new Promise(function (ok) {
        var tx = bd.transaction('handles', 'readonly');
        var p = tx.objectStore('handles').get('carpeta');
        p.onsuccess = function () { ok(p.result || null); };
        p.onerror = function () { ok(null); };
      });
    }).catch(function () { return null; });
  }

  /* ---------- Modo nube (app publicada en claude.ai) ----------
     Todo el proyecto es un JSON; la base admite documentos de hasta 256 KB, así que se
     guarda partido en trozos. Orden de escritura: trozos → versión → cabecera, para que
     nadie lea una versión a medio grabar. Las últimas versiones quedan como backup. */
  var TROZO = 60000, VERSIONES_A_GUARDAR = 30;
  var nube = { db: null, usuario: '', marca: null, baja: null };

  function esPublicada() {
    return typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && location.hostname !== 'localhost';
  }

  // window.claude aparece al rato de cargar la página: se espera hasta 5 s.
  function esperarClaude() {
    return new Promise(function (ok) {
      var t0 = Date.now();
      (function mirar() {
        if (window.claude && typeof window.claude.use === 'function') return ok(window.claude);
        if (Date.now() - t0 > 5000) return ok(null);
        setTimeout(mirar, 100);
      })();
    });
  }

  function conTiempo(promesa, ms, texto) {
    return Promise.race([promesa, new Promise(function (_, mal) {
      setTimeout(function () { mal(new Error(texto)); }, ms);
    })]);
  }

  function leerNube() {
    var db = nube.db;
    return db.doc('proyecto/actual').get().then(function (cab) {
      if (!cab.exists) return null;
      var c = cab.data();
      var pedidos = [];
      for (var i = 0; i < c.partes; i++) pedidos.push(db.doc('partes/' + c.marca + '_' + i).get());
      return Promise.all(pedidos).then(function (partes) {
        var texto = partes.map(function (p) {
          if (!p.exists) throw new Error('Falta una parte de los datos guardados (' + c.marca + '). Avisá al estudio antes de guardar.');
          return p.data().t;
        }).join('');
        return { datos: completar(JSON.parse(texto)), marca: c.marca };
      });
    });
  }

  function conectarNube() {
    return conTiempo(leerNube(), 15000, 'La base de datos no responde. Revisá la conexión y recargá la página.').then(function (r) {
      estado.conectado = true;
      estado.errorNube = '';
      estado.cambioRemoto = false;
      if (r) {
        estado.datos = r.datos;
        nube.marca = r.marca;
        estado.sinGuardar = false;
        avisar();
        return 'leido';
      }
      // Base vacía: arranca con los datos iniciales y queda para guardar.
      estado.datos = datosIniciales();
      nube.marca = null;
      return escribirNube().then(function () { return 'creado'; });
    });
  }

  function iniciarNube(claude) {
    estado.modo = 'nube';
    estado.nombreCarpeta = 'la nube';
    return Promise.all([claude.use('db'), claude.use('user')]).then(function (r) {
      nube.db = r[0];
      if (!nube.db) {
        estado.errorNube = 'No se pudo abrir la base de datos. Entrá con tu cuenta de Claude y recargá la página.';
        avisar();
        return 'sinNube';
      }
      var pedirId = r[1] ? r[1].id() : Promise.resolve(null);
      return pedirId.then(function (id) { nube.usuario = id || ''; }).then(conectarNube).then(function (res) {
        escucharCabecera();
        return res === 'creado' ? 'creado' : 'conectado';
      });
    }).catch(function (e) {
      estado.errorNube = (e && e.message) || 'No se pudo leer la base de datos.';
      avisar();
      return 'sinNube';
    });
  }

  // Avisa en vivo si otra persona guardó. Si acá no hay cambios, recarga sola.
  function escucharCabecera() {
    if (nube.baja) return;
    nube.baja = nube.db.doc('proyecto/actual').onSnapshot(function (cab) {
      if (!cab.exists || cab.metadata.hasPendingWrites) return;
      var marca = cab.data().marca;
      if (!marca || marca === nube.marca) return;
      if (!estado.sinGuardar) {
        conectarNube().then(function () { if (window.App && App.dibujar) { App.dibujar(); App.toast('Se cargaron los cambios que guardó otra persona'); } });
      } else {
        estado.cambioRemoto = true;
        avisar();
      }
    }, function () { nube.baja = null; });
  }

  function escribirNube() {
    var db = nube.db;
    var marca = marcaBackup() + '-' + Math.random().toString(36).slice(2, 6);
    estado.datos.meta.guardado = new Date().toISOString();
    var texto = JSON.stringify(estado.datos);
    var partes = [];
    for (var i = 0; i < texto.length; i += TROZO) partes.push(texto.slice(i, i + TROZO));
    if (!partes.length) partes.push('');
    var cabecera = { marca: marca, partes: partes.length, guardado: estado.datos.meta.guardado, por: nube.usuario, bytes: texto.length };
    var cadena = Promise.resolve();
    partes.forEach(function (t, i) {
      cadena = cadena.then(function () { return db.doc('partes/' + marca + '_' + i).set({ t: t }); });
    });
    return cadena.then(function () {
      return db.doc('versiones/' + marca).set(cabecera);
    }).then(function () {
      return db.doc('proyecto/actual').set(cabecera);
    }).then(function () {
      nube.marca = marca;
      estado.sinGuardar = false;
      estado.cambioRemoto = false;
      avisar();
      podarVersiones(); // sin esperar: si falla, no afecta lo guardado
    });
  }

  function podarVersiones() {
    var db = nube.db;
    return db.collection('versiones').orderBy('guardado', 'desc').get().then(function (q) {
      var viejas = q.docs.slice(VERSIONES_A_GUARDAR);
      var cadena = Promise.resolve();
      viejas.forEach(function (v) {
        var c = v.data();
        cadena = cadena.then(function () {
          var bajas = [];
          for (var i = 0; i < c.partes; i++) bajas.push(db.doc('partes/' + c.marca + '_' + i).delete());
          return Promise.all(bajas).then(function () { return db.doc('versiones/' + c.marca).delete(); });
        });
      });
      return cadena;
    }).catch(function () { /* se reintenta en el próximo guardado */ });
  }

  function guardarNube(forzar) {
    var db = nube.db;
    var cab = db.doc('proyecto/actual');
    return cab.acquire({ holder: nube.usuario || 'anonimo', ttlMs: 30000 }).then(function (l) {
      if (!l.acquired) throw new Error('Otra persona está guardando en este momento. Probá de nuevo en unos segundos.');
      return cab.get();
    }).then(function (actual) {
      var marca = actual.exists ? actual.data().marca : null;
      if (marca && marca !== nube.marca && !forzar) return 'conflicto';
      return escribirNube().then(function () { return 'guardado'; });
    }).catch(function (e) {
      if (e && e.code === 'invalid_argument') throw new Error('Tu acceso a la app es solo de lectura: pedile a quien la comparte que te dé permiso de edición.');
      if (e && e.code === 'quota_exceeded') throw new Error('La base de datos llegó a su límite: ' + e.message);
      throw e;
    });
  }

  /* ---------- Modo servidor (sitio propio en Vercel) ----------
     Los datos viven en la base de datos del sitio. Ver es libre con el link; guardar pide la clave,
     que se recuerda en este navegador. La versión evita pisar lo que guardó otra persona. */
  var API = '/api/edificio-roca';
  var serv = { version: null, timer: null };

  // En su sitio propio, index.html dice dónde está la API (<meta name="roca-api">).
  function esServidor() {
    var m = typeof document !== 'undefined' && document.querySelector('meta[name="roca-api"]');
    if (m && m.content) { API = m.content; return true; }
    return typeof location !== 'undefined' && /^\/edificio-roca(\/|$)/.test(location.pathname);
  }
  function claveGuardada() { try { return localStorage.getItem('roca-clave') || ''; } catch (e) { return ''; } }
  function ponerClave(c) { try { if (c) localStorage.setItem('roca-clave', c); else localStorage.removeItem('roca-clave'); } catch (e) { /* sin almacenamiento */ } }

  function pedir(metodo, cuerpo, query) {
    var op = { method: metodo, headers: { 'Content-Type': 'application/json' }, cache: 'no-store' };
    if (cuerpo) { op.body = JSON.stringify(cuerpo); op.headers['X-Clave'] = claveGuardada(); }
    return fetch(API + (query || ''), op).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok) return j;
        var e = new Error(j.error || 'El servidor respondió ' + r.status);
        e.status = r.status;
        if (r.status === 401) e.code = 'clave';
        throw e;
      });
    });
  }

  function conectarServidor() {
    return pedir('GET').then(function (j) {
      estado.conectado = true;
      estado.errorNube = '';
      estado.cambioRemoto = false;
      estado.sinGuardar = false;
      estado.datos = j.datos ? completar(j.datos) : datosIniciales();
      serv.version = j.datos ? j.version : 0;
      avisar();
      return j.datos ? 'leido' : 'vacio';
    });
  }

  function iniciarServidor() {
    estado.modo = 'servidor';
    estado.nombreCarpeta = 'el servidor';
    return conectarServidor().then(function (r) {
      // Cada minuto mira si otra persona guardó; si acá no hay cambios, recarga sola.
      serv.timer = setInterval(function () {
        pedir('GET', null, '?soloVersion=1').then(function (j) {
          if (j.version === serv.version) return;
          if (!estado.sinGuardar) conectarServidor().then(function () { if (window.App && App.dibujar) { App.dibujar(); App.toast('Se cargaron los cambios que guardó otra persona'); } });
          else { estado.cambioRemoto = true; avisar(); }
        }).catch(function () { /* sin conexión: se reintenta al minuto */ });
      }, 60000);
      return r;
    }).catch(function (e) {
      estado.errorNube = (e && e.message) || 'No se pudo leer el servidor.';
      avisar();
      return 'sinServidor';
    });
  }

  function guardarServidor(forzar) {
    if (!claveGuardada()) { var e = new Error('Para guardar hace falta la clave de carga.'); e.code = 'clave'; return Promise.reject(e); }
    estado.datos.meta.guardado = new Date().toISOString();
    return pedir('PUT', { datos: estado.datos, version: serv.version, forzar: !!forzar }).then(function (j) {
      if (j.conflicto) return 'conflicto';
      serv.version = j.version;
      estado.sinGuardar = false;
      estado.cambioRemoto = false;
      avisar();
      return 'guardado';
    }).catch(function (e) {
      if (e.code === 'clave') ponerClave('');
      throw e;
    });
  }

  /* ---------- Estado ---------- */

  var estado = {
    datos: datosIniciales(),
    carpeta: null,          // handle de la carpeta de datos
    nombreCarpeta: '',
    modificadoDisco: null,  // lastModified del archivo cuando lo leímos o escribimos
    sinGuardar: false,
    conectado: false,
    modo: 'carpeta',        // 'carpeta' (app local) o 'nube' (app publicada)
    errorNube: '',
    cambioRemoto: false     // otra persona guardó (nube o servidor) después de que leímos
  };
  var oyentes = [];

  function avisar() { oyentes.forEach(function (fn) { fn(estado); }); }

  function soportaCarpetas() {
    if (estado.modo === 'nube' || estado.modo === 'servidor') return true;
    return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
  }

  function leerArchivo(carpeta) {
    return carpeta.getFileHandle(ARCHIVO).then(function (h) {
      return h.getFile();
    }).then(function (archivo) {
      return archivo.text().then(function (texto) {
        return { datos: completar(JSON.parse(texto)), modificado: archivo.lastModified };
      });
    });
  }

  // Lee la carpeta; si no hay archivo de datos, lo crea con los datos iniciales.
  function conectar(carpeta) {
    estado.carpeta = carpeta;
    estado.nombreCarpeta = carpeta.name;
    return leerArchivo(carpeta).then(function (r) {
      estado.datos = r.datos;
      estado.modificadoDisco = r.modificado;
      estado.sinGuardar = false;
      estado.conectado = true;
      avisar();
      return 'leido';
    }, function (e) {
      if (e && e.name === 'NotFoundError') {
        estado.datos = datosIniciales();
        estado.conectado = true;
        return escribir(false).then(function () { return 'creado'; });
      }
      throw e;
    });
  }

  function elegirCarpeta() {
    return window.showDirectoryPicker({ id: 'datos-roca', mode: 'readwrite' }).then(function (carpeta) {
      return guardarHandle(carpeta).then(function () { return conectar(carpeta); });
    });
  }

  // Al abrir la app: si ya hay carpeta recordada y permiso, la lee sola.
  // Devuelve 'conectado', 'pedirPermiso' (hace falta un clic) o 'sinCarpeta'.
  function iniciar() {
    if (esServidor()) return iniciarServidor();
    if (esPublicada()) {
      return esperarClaude().then(function (claude) {
        if (claude) return iniciarNube(claude);
        if (!soportaCarpetas()) { avisar(); return 'sinSoporte'; }
        return iniciarCarpeta();
      });
    }
    return iniciarCarpeta();
  }

  function iniciarCarpeta() {
    if (!soportaCarpetas()) { avisar(); return Promise.resolve('sinSoporte'); }
    return leerHandle().then(function (carpeta) {
      if (!carpeta) { avisar(); return 'sinCarpeta'; }
      estado.nombreCarpeta = carpeta.name;
      return carpeta.queryPermission({ mode: 'readwrite' }).then(function (permiso) {
        if (permiso === 'granted') return conectar(carpeta).then(function () { return 'conectado'; });
        estado.carpeta = carpeta;
        avisar();
        return 'pedirPermiso';
      });
    });
  }

  // Requiere un clic del usuario.
  function reconectar() {
    var carpeta = estado.carpeta;
    if (!carpeta) return elegirCarpeta();
    return carpeta.requestPermission({ mode: 'readwrite' }).then(function (permiso) {
      if (permiso !== 'granted') throw new Error('No se dio permiso para usar la carpeta de datos.');
      return conectar(carpeta);
    });
  }

  function marcaBackup() {
    var d = new Date();
    function dos(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) + '_' + dos(d.getHours()) + dos(d.getMinutes()) + dos(d.getSeconds());
  }

  function escribir(conBackup) {
    var carpeta = estado.carpeta;
    estado.datos.meta.guardado = new Date().toISOString();
    var texto = JSON.stringify(estado.datos, null, 2);
    return carpeta.getFileHandle(ARCHIVO, { create: true }).then(function (h) {
      return h.createWritable().then(function (w) {
        return w.write(texto).then(function () { return w.close(); });
      }).then(function () { return h.getFile(); });
    }).then(function (archivo) {
      estado.modificadoDisco = archivo.lastModified;
      estado.sinGuardar = false;
      if (!conBackup) return;
      return carpeta.getDirectoryHandle(CARPETA_BACKUPS, { create: true }).then(function (dir) {
        return dir.getFileHandle('roca-datos_' + marcaBackup() + '.json', { create: true });
      }).then(function (h) {
        return h.createWritable().then(function (w) {
          return w.write(texto).then(function () { return w.close(); });
        });
      });
    }).then(function () { avisar(); });
  }

  /* Guarda. Si el archivo cambió en el disco desde que lo leímos (otra persona guardó),
     devuelve 'conflicto' sin escribir, salvo que se pase forzar = true. */
  function guardar(forzar) {
    if (estado.modo === 'servidor') {
      if (!estado.conectado) return Promise.reject(new Error(estado.errorNube || 'El servidor no está conectado.'));
      return guardarServidor(forzar);
    }
    if (estado.modo === 'nube') {
      if (!estado.conectado) return Promise.reject(new Error(estado.errorNube || 'La base de datos no está conectada.'));
      return guardarNube(forzar);
    }
    if (!estado.conectado) return Promise.reject(new Error('No hay carpeta de datos conectada.'));
    return estado.carpeta.getFileHandle(ARCHIVO, { create: true }).then(function (h) {
      return h.getFile();
    }).then(function (archivo) {
      var cambio = estado.modificadoDisco !== null && archivo.lastModified !== estado.modificadoDisco && archivo.size > 0;
      if (cambio && !forzar) return 'conflicto';
      return escribir(true).then(function () { return 'guardado'; });
    });
  }

  // Descarta lo cargado en memoria y vuelve a leer del disco.
  function recargar() {
    if (estado.modo === 'servidor') return conectarServidor();
    if (estado.modo === 'nube') return conectarNube();
    return conectar(estado.carpeta);
  }

  // Marca un cambio hecho en pantalla.
  function cambio() {
    estado.sinGuardar = true;
    avisar();
  }

  /* Descarga un archivo. Publicada, la página no puede descargar sola: lo pide con la
     capacidad "downloads" y el navegador muestra una confirmación. */
  function bajar(nombre, datos) {
    if (window.claude && typeof window.claude.use === 'function' && esPublicada()) {
      return window.claude.use('downloads').then(function (dl) {
        if (!dl) throw new Error('Desde acá no se pueden descargar archivos. Abrí la app en el navegador de una computadora.');
        return dl.save({ filename: nombre, data: datos });
      }).catch(function (e) {
        if (e && e.code === 'declined') return null;
        if (e && e.code === 'host_unavailable') throw new Error('Esta app de Claude no puede guardar archivos. Abrí la app en el navegador o en una computadora.');
        if (e && e.code === 'rate_limited') throw new Error('Ya hay una descarga esperando confirmación.');
        throw e instanceof Error ? e : new Error((e && e.message) || 'No se pudo descargar el archivo.');
      });
    }
    var blob = datos instanceof Blob ? datos : new Blob([datos]);
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return Promise.resolve('saved');
  }

  /* Alternativa sin carpeta (navegadores sin la API): exportar e importar el JSON. */
  function exportarJSON() {
    return bajar('roca-datos_' + marcaBackup() + '.json', JSON.stringify(estado.datos, null, 2)).then(function (r) {
      if (!r || estado.modo === 'nube') return;
      estado.sinGuardar = false;
      avisar();
    });
  }

  function importarJSON(archivo) {
    return archivo.text().then(function (texto) {
      estado.datos = completar(JSON.parse(texto));
      estado.sinGuardar = estado.conectado; // conectado: falta grabarlo en la carpeta
      avisar();
    });
  }

  raiz.Datos = {
    estado: estado,
    alCambiar: function (fn) { oyentes.push(fn); },
    soportaCarpetas: soportaCarpetas,
    iniciar: iniciar,
    conectar: conectar,
    elegirCarpeta: elegirCarpeta,
    reconectar: reconectar,
    guardar: guardar,
    recargar: recargar,
    cambio: cambio,
    exportarJSON: exportarJSON,
    importarJSON: importarJSON,
    datosIniciales: datosIniciales,
    bajar: bajar,
    esNube: function () { return estado.modo === 'nube'; },
    esServidor: function () { return estado.modo === 'servidor'; },
    tieneClave: function () { return !!claveGuardada(); },
    ponerClave: ponerClave
  };
})(this);
