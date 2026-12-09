/* Exportación a Excel (.xlsx) sin librerías, con el formato del estudio:
   importes en formato Contabilidad (negativos entre paréntesis), fechas dd/mm/aaaa,
   totales con fórmula y libro en cálculo automático.
   hojas: [{ nombre, columnas: [{ titulo, tipo: texto|importe|fecha|numero|porcentaje, ancho }],
             filas: [[...]], total: true (suma las columnas de importe) }] */
(function (raiz) {
  'use strict';

  var TABLA_CRC = (function () {
    var t = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // ZIP sin compresión (método "store"): alcanza para que Excel lo abra.
  function zip(archivos) {
    var enc = new TextEncoder(), partes = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    archivos.forEach(function (a) {
      var nombre = enc.encode(a.nombre), datos = enc.encode(a.texto), crc = crc32(datos);
      var local = [].concat(u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(datos.length), u32(datos.length), u16(nombre.length), u16(0));
      partes.push(new Uint8Array(local), nombre, datos);
      central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(datos.length), u32(datos.length),
        u16(nombre.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset))), nombre);
      offset += local.length + nombre.length + datos.length;
    });
    var tamCentral = central.reduce(function (s, x) { return s + x.length; }, 0);
    var fin = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(archivos.length), u16(archivos.length), u32(tamCentral), u32(offset), u16(0)));
    return new Blob(partes.concat(central, [fin]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function columna(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function serialFecha(iso) {
    var p = String(iso).split('-').map(Number);
    return (Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(1899, 11, 30)) / 86400000;
  }

  // Estilos: 0 normal · 1 encabezado · 2 importe · 3 fecha · 4 importe total · 5 texto total · 6 porcentaje · 7 número
  var ESTILO = { texto: 0, importe: 2, fecha: 3, porcentaje: 6, numero: 7 };
  var ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="_-&quot;$&quot;\\ * #,##0.00_-;\\(&quot;$&quot;\\ * #,##0.00\\);_-&quot;$&quot;\\ * &quot;-&quot;??_-;_-@_-"/>' +
    '<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
    '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEFE6DC"/></patternFill></fill></fills>' +
    '<borders count="2"><border/><border><top style="thin"/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="8">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
    '<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '</cellXfs></styleSheet>';

  function celda(ref, valor, tipo) {
    if (valor === null || valor === undefined || valor === '') return '';
    var s = ESTILO[tipo] || 0;
    if (tipo === 'fecha') return '<c r="' + ref + '" s="3"><v>' + serialFecha(valor) + '</v></c>';
    if (tipo === 'porcentaje') return '<c r="' + ref + '" s="6"><v>' + (Number(valor) / 100) + '</v></c>';
    if (typeof valor === 'number') return '<c r="' + ref + '" s="' + s + '"><v>' + valor + '</v></c>';
    return '<c r="' + ref + '" t="inlineStr" s="' + s + '"><is><t xml:space="preserve">' + esc(valor) + '</t></is></c>';
  }

  function hojaXML(h) {
    var cols = '<cols>' + h.columnas.map(function (c, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.ancho || (c.tipo === 'texto' ? 28 : 16)) + '" customWidth="1"/>';
    }).join('') + '</cols>';
    var filas = '<row r="1">' + h.columnas.map(function (c, i) {
      return '<c r="' + columna(i) + '1" t="inlineStr" s="1"><is><t>' + esc(c.titulo) + '</t></is></c>';
    }).join('') + '</row>';
    h.filas.forEach(function (f, j) {
      var r = j + 2;
      filas += '<row r="' + r + '">' + f.map(function (v, i) { return celda(columna(i) + r, v, h.columnas[i].tipo); }).join('') + '</row>';
    });
    if (h.total && h.filas.length) {
      var rt = h.filas.length + 2;
      filas += '<row r="' + rt + '">' + h.columnas.map(function (c, i) {
        var ref = columna(i) + rt;
        if (i === 0) return '<c r="' + ref + '" t="inlineStr" s="5"><is><t>Total</t></is></c>';
        if (c.tipo === 'importe') return '<c r="' + ref + '" s="4"><f>SUM(' + columna(i) + '2:' + columna(i) + (rt - 1) + ')</f></c>';
        return '<c r="' + ref + '" s="5"/>';
      }).join('') + '</row>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      cols + '<sheetData>' + filas + '</sheetData></worksheet>';
  }

  function nombreHoja(n, i) { return (String(n || 'Hoja ' + (i + 1)).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31)) || 'Hoja ' + (i + 1); }

  function libro(hojas) {
    var archivos = [
      { nombre: '[Content_Types].xml', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        hojas.map(function (h, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { nombre: '_rels/.rels', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nombre: 'xl/workbook.xml', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        hojas.map(function (h, i) { return '<sheet name="' + esc(nombreHoja(h.nombre, i)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') +
        '</sheets><calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1"/></workbook>' },
      { nombre: 'xl/_rels/workbook.xml.rels', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        hojas.map(function (h, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (hojas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nombre: 'xl/styles.xml', texto: ESTILOS }
    ];
    hojas.forEach(function (h, i) { archivos.push({ nombre: 'xl/worksheets/sheet' + (i + 1) + '.xml', texto: hojaXML(h) }); });
    return zip(archivos);
  }

  function descargar(nombreArchivo, hojas) {
    var p = window.Datos.bajar(nombreArchivo, libro(hojas));
    if (window.App && App.error) p.catch(App.error);
    return p;
  }

  raiz.Excel = { libro: libro, descargar: descargar, _crc32: crc32 };
})(this);
