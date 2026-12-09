/* Formatos del estudio: importes $ 1.234.567,89 · fechas dd/mm/aaaa · períodos mmm-aa.
   Internamente: fechas ISO aaaa-mm-dd, meses aaaa-mm, importes como número. */
(function (raiz) {
  'use strict';

  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function esNumero(n) {
    return typeof n === 'number' && isFinite(n);
  }

  // 1234567.891 -> "1.234.567,89"
  function numero(n, decimales) {
    if (!esNumero(n)) return '';
    var d = decimales === undefined ? 2 : decimales;
    var negativo = n < 0;
    var partes = Math.abs(n).toFixed(d).split('.');
    var entero = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var texto = d > 0 ? entero + ',' + partes[1] : entero;
    return (negativo ? '-' : '') + texto;
  }

  // Importe con signo $. opciones.parentesis: negativos entre paréntesis (reportes contables).
  function importe(n, opciones) {
    if (!esNumero(n)) return '';
    var o = opciones || {};
    if (n < 0 && o.parentesis) return '($ ' + numero(-n) + ')';
    if (n < 0) return '-$ ' + numero(-n);
    return '$ ' + numero(n);
  }

  function porcentaje(n, decimales) {
    if (!esNumero(n)) return '';
    var d = decimales === undefined ? 2 : decimales;
    var texto = numero(n, d).replace(/,?0+$/, '');
    return texto + '%';
  }

  // "1.234.567,89" / "$ 1.234,5" / "1234.5" -> número; vacío o inválido -> null
  function leerNumero(texto) {
    if (esNumero(texto)) return texto;
    if (texto === null || texto === undefined) return null;
    var t = String(texto).replace(/[$\s%]/g, '');
    if (t === '') return null;
    var negativo = /^\(.*\)$/.test(t) || t.charAt(0) === '-';
    t = t.replace(/[()\-]/g, '');
    if (t.indexOf(',') >= 0) {
      t = t.replace(/\./g, '').replace(',', '.');
    } else if ((t.match(/\./g) || []).length > 1 || /^\d{1,3}\.\d{3}$/.test(t)) {
      // Sin coma: "1.234.567" o "620.000" son miles (formato argentino); "1234.5" es decimal
      t = t.replace(/\./g, '');
    }
    var n = Number(t);
    if (!isFinite(n)) return null;
    return negativo ? -n : n;
  }

  // "2026-12-04" -> "04/12/2026"
  function fecha(iso) {
    if (!iso) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  // "04/12/2026" -> "2026-12-04"; inválida -> null
  function leerFecha(texto) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(texto || '').trim());
    if (!m) return null;
    var d = Number(m[1]), mes = Number(m[2]), a = Number(m[3]);
    var f = new Date(a, mes - 1, d);
    if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return null;
    return a + '-' + String(mes).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  // "2026-01" -> "ene-26"
  function periodo(mes) {
    var m = /^(\d{4})-(\d{2})$/.exec(mes || '');
    if (!m) return '';
    return MESES[Number(m[2]) - 1] + '-' + m[1].slice(2);
  }

  // Date -> "2026-12-04" (hora local)
  function hoyISO(d) {
    var f = d || new Date();
    return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
  }

  // Días entre hoy y una fecha ISO (negativo si ya pasó)
  function diasHasta(iso, desde) {
    if (!iso) return null;
    var p = iso.split('-').map(Number);
    var objetivo = new Date(p[0], p[1] - 1, p[2]);
    var base = desde || new Date();
    var hoy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    return Math.round((objetivo - hoy) / 86400000);
  }

  // Solo los dígitos de un CUIT/CUIL
  function digitosCUIT(texto) {
    return String(texto || '').replace(/\D/g, '');
  }

  // Dígito verificador (módulo 11) de ARCA
  function cuitValido(texto) {
    var d = digitosCUIT(texto);
    if (d.length !== 11) return false;
    var pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    var suma = 0;
    for (var i = 0; i < 10; i++) suma += Number(d.charAt(i)) * pesos[i];
    var resto = 11 - (suma % 11);
    var verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
    return verificador === Number(d.charAt(10));
  }

  // "30123456789" -> "30-12345678-9"
  function cuit(texto) {
    var d = digitosCUIT(texto);
    if (d.length !== 11) return String(texto || '');
    return d.slice(0, 2) + '-' + d.slice(2, 10) + '-' + d.slice(10);
  }

  // Medios de pago y de cobro (compras y ventas)
  var MEDIOS_PAGO = [
    ['transferencia', 'Transferencia'], ['echeq', 'Echeq'], ['cheque', 'Cheque'],
    ['efectivo', 'Efectivo'], ['deposito', 'Depósito'], ['tarjeta', 'Tarjeta'], ['otro', 'Otro']
  ];
  function medioPago(clave) {
    var x = MEDIOS_PAGO.filter(function (m) { return m[0] === clave; })[0];
    return x ? x[1] : (clave || '');
  }

  var Formato = {
    MEDIOS_PAGO: MEDIOS_PAGO,
    medioPago: medioPago,
    digitosCUIT: digitosCUIT,
    cuitValido: cuitValido,
    cuit: cuit,
    numero: numero,
    importe: importe,
    porcentaje: porcentaje,
    leerNumero: leerNumero,
    fecha: fecha,
    leerFecha: leerFecha,
    periodo: periodo,
    hoyISO: hoyISO,
    diasHasta: diasHasta
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Formato;
  else raiz.Formato = Formato;
})(this);
