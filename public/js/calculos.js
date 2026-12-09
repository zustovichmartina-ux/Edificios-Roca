/* Cálculos fiscales. Solo cálculo: no toca pantalla ni datos guardados.
   Fuente de las reglas: docs/reglas-negocio.md. Los porcentajes se pasan como
   porcentaje (20 = 20%), igual que se guardan en los parámetros. */
(function (raiz) {
  'use strict';

  function redondear(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function esNumero(n) {
    return typeof n === 'number' && isFinite(n);
  }

  /* R3. Factor de ajuste CAC = índice del mes de ajuste / índice del mes base.
     indices: [{ mes: 'aaaa-mm', valor: número }]
     Devuelve { factor, valorBase, valorMes } o { error } si falta un índice. */
  function factorCAC(indices, mesBase, mesAjuste) {
    var lista = indices || [];
    function buscar(mes) {
      for (var i = 0; i < lista.length; i++) {
        if (lista[i].mes === mes && esNumero(lista[i].valor) && lista[i].valor > 0) return lista[i].valor;
      }
      return null;
    }
    var base = buscar(mesBase);
    var actual = buscar(mesAjuste);
    var faltan = [];
    if (base === null) faltan.push(mesBase);
    if (actual === null) faltan.push(mesAjuste);
    var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    function mmmaa(m) { var p = String(m).split('-'); return p.length === 2 ? MESES[Number(p[1]) - 1] + '-' + p[0].slice(2) : String(m); }
    if (faltan.length) return { error: 'Falta el índice CAC de ' + faltan.map(mmmaa).join(' y '), faltan: faltan };
    return { factor: actual / base, valorBase: base, valorMes: actual };
  }

  /* Mes cuyo índice se usa: el del cobro o el anterior (parámetro mesAjusteCAC). */
  function mesDeAjuste(fechaCobroISO, criterio) {
    var p = fechaCobroISO.split('-').map(Number);
    var a = p[0], m = p[1];
    if (criterio === 'anterior') {
      m -= 1;
      if (m === 0) { m = 12; a -= 1; }
    }
    return a + '-' + String(m).padStart(2, '0');
  }

  /* R3. Cuota ajustada = importe base × factor. */
  function ajustarCuota(importeBase, indices, mesBase, mesAjuste) {
    var f = factorCAC(indices, mesBase, mesAjuste);
    if (f.error) return f;
    var ajustada = redondear(importeBase * f.factor);
    return {
      importeBase: importeBase,
      factor: f.factor,
      valorBase: f.valorBase,
      valorMes: f.valorMes,
      importeAjustado: ajustada,
      ajuste: redondear(ajustada - importeBase)
    };
  }

  /* R2. Composición de la factura de un importe facturable.
     p = {
       importe,          // I: cuota ajustada, anticipo o saldo
       pctTerreno,       // % del precio que corresponde al terreno (no gravado)
       alicuotaIVA,      // 21 por defecto
       ivaIncluido,      // true si el importe ya trae IVA
       intereses         // intereses de financiación, renglón aparte (opcional)
     }
     Devuelve los renglones o { error } si falta un parámetro: nunca calcula con un supuesto. */
  function componerFactura(p) {
    var faltan = [];
    if (!esNumero(p.importe)) faltan.push('importe');
    if (!esNumero(p.pctTerreno)) faltan.push('% de terreno para IVA');
    if (!esNumero(p.alicuotaIVA)) faltan.push('alícuota de IVA');
    if (faltan.length) return { error: 'Falta completar: ' + faltan.join(', '), faltan: faltan };

    var fTerreno = p.pctTerreno / 100;
    var alic = p.alicuotaIVA / 100;
    var avisos = [];

    var terreno = redondear(p.importe * fTerreno);
    var construccion;
    if (p.ivaIncluido) {
      // La parte construcción con IVA se divide por (1 + alícuota)
      construccion = redondear((p.importe - terreno) / (1 + alic));
    } else {
      construccion = redondear(p.importe - terreno);
    }
    var ivaConstruccion = redondear(construccion * alic);

    // Intereses: siguen el tratamiento del precio (21% sobre la parte gravada).
    // PENDIENTE: confirmar si van dentro del importe o como renglón aparte (así está ahora).
    var intereses = esNumero(p.intereses) ? p.intereses : 0;
    var interesesTerreno = 0, interesesGravados = 0, ivaIntereses = 0;
    if (intereses) {
      interesesTerreno = redondear(intereses * fTerreno);
      interesesGravados = redondear(intereses - interesesTerreno);
      ivaIntereses = redondear(interesesGravados * alic);
      avisos.push('Intereses como renglón aparte: criterio pendiente de confirmar.');
    }

    var noGravado = redondear(terreno + interesesTerreno);
    var gravado = redondear(construccion + interesesGravados);
    var iva = redondear(ivaConstruccion + ivaIntereses);
    var total = redondear(noGravado + gravado + iva);

    return {
      terreno: terreno,
      construccion: construccion,
      ivaConstruccion: ivaConstruccion,
      intereses: intereses,
      interesesTerreno: interesesTerreno,
      interesesGravados: interesesGravados,
      ivaIntereses: ivaIntereses,
      noGravado: noGravado,
      gravado: gravado,
      iva: iva,
      total: total,
      avisos: avisos
    };
  }

  /* R2. Letra del comprobante según la condición del comprador: RI -> A; el resto -> B.
     Si es FCE MiPyME (empresa grande y monto sobre el mínimo) se decide aparte. */
  function tipoFactura(condicionIVA) {
    return condicionIVA === 'RI' ? 'A' : 'B';
  }

  /* Estado de una unidad, según su contrato vigente (el último no anulado):
     escriturada > posesión > boleto; sin contrato: reservada (marca manual) o libre. */
  function estadoUnidad(unidad, contratos) {
    var propios = (contratos || []).filter(function (c) { return c.unidadId === unidad.id && !c.anulado; });
    var c = propios[propios.length - 1];
    if (c) {
      if (c.fechaEscritura) return 'escriturada';
      if (c.fechaPosesion) return 'posesión';
      if (c.fechaBoleto) return 'boleto';
    }
    return unidad.reservada ? 'reservada' : 'libre';
  }

  /* R6. Peso de cada unidad para asignar el costo del proyecto.
     criterio: valorRelativo (precio de lista) | superficie (m²) | porcentualPH (% del reglamento).
     Devuelve { pesos: { id: fracción }, total } o { error, faltan: [códigos] }. */
  var CAMPO_PESO = { valorRelativo: 'precioLista', superficie: 'm2', porcentualPH: 'pctPH' };
  function pesosUnidades(unidades, criterio) {
    var campo = CAMPO_PESO[criterio];
    if (!campo) return { error: 'Criterio de costo por unidad no definido', faltan: [] };
    var faltan = [], total = 0;
    (unidades || []).forEach(function (u) {
      var v = u[campo];
      if (!esNumero(v) || v <= 0) faltan.push(u.codigo || u.id);
      else total += v;
    });
    if (!(unidades || []).length) return { error: 'No hay unidades cargadas', faltan: [] };
    if (faltan.length) return { error: 'Faltan datos para el criterio en: ' + faltan.join(', '), faltan: faltan };
    var pesos = {};
    unidades.forEach(function (u) { pesos[u.id] = u[campo] / total; });
    return { pesos: pesos, total: total };
  }

  /* Suma n meses a una fecha ISO conservando el día; si el mes no lo tiene, va al último día.
     Siempre se calcula desde la fecha original (31/01 → 28/02 → 31/03). */
  function sumarMeses(iso, n) {
    var p = iso.split('-').map(Number);
    var total = p[0] * 12 + (p[1] - 1) + n;
    var a = Math.floor(total / 12), m = total % 12 + 1;
    var ultimo = new Date(a, m, 0).getDate();
    var d = Math.min(p[2], ultimo);
    return a + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  /* Plan de cuotas de un contrato, a valores base (sin ajuste CAC: el ajuste se hace al cobrar).
     c = { modalidad: contado | cuotas | financiacion, precio, anticipoPct, cantCuotas,
           fechaBoleto, fechaPrimeraCuota }
     - contado: una sola cuota (nro 0) por el precio, al boleto.
     - cuotas / financiacion: anticipo (nro 0) al boleto y el saldo en cuotas mensuales iguales;
       la diferencia de redondeo va a la última cuota para que el plan sume el precio exacto.
     Los intereses de la financiación propia NO se calculan acá (método pendiente). */
  function generarPlan(c) {
    var faltan = [];
    if (!esNumero(c.precio) || c.precio <= 0) faltan.push('precio');
    if (!c.fechaBoleto) faltan.push('fecha de boleto');
    if (c.modalidad !== 'contado') {
      if (!esNumero(c.anticipoPct) || c.anticipoPct < 0 || c.anticipoPct >= 100) faltan.push('% de anticipo (de 0 a menos de 100)');
      if (!esNumero(c.cantCuotas) || c.cantCuotas < 1 || Math.floor(c.cantCuotas) !== c.cantCuotas) faltan.push('cantidad de cuotas');
      if (!c.fechaPrimeraCuota) faltan.push('fecha de la primera cuota');
    }
    if (faltan.length) return { error: 'Falta completar: ' + faltan.join(', '), faltan: faltan };

    if (c.modalidad === 'contado') {
      return { cuotas: [{ nro: 0, vencimiento: c.fechaBoleto, importeBase: redondear(c.precio) }] };
    }
    var cuotas = [];
    var anticipo = redondear(c.precio * c.anticipoPct / 100);
    if (anticipo > 0) cuotas.push({ nro: 0, vencimiento: c.fechaBoleto, importeBase: anticipo });
    var saldo = redondear(c.precio - anticipo);
    var cuota = redondear(saldo / c.cantCuotas);
    for (var i = 1; i <= c.cantCuotas; i++) {
      var importe = i < c.cantCuotas ? cuota : redondear(saldo - cuota * (c.cantCuotas - 1));
      cuotas.push({ nro: i, vencimiento: sumarMeses(c.fechaPrimeraCuota, i - 1), importeBase: importe });
    }
    return { cuotas: cuotas };
  }

  /* R5. Sellos del boleto: base = precio total del boleto; se reparte entre las partes. */
  function calcularSellos(precio, alicuotaSellos, repartoSociedad) {
    if (!esNumero(precio)) return { error: 'Falta el precio' };
    if (!esNumero(alicuotaSellos)) return { base: precio, error: 'Alícuota de Sellos a completar' };
    var reparto = esNumero(repartoSociedad) ? repartoSociedad : 50;
    var importe = redondear(precio * alicuotaSellos / 100);
    var sociedad = redondear(importe * reparto / 100);
    return { base: precio, importe: importe, aCargoSociedad: sociedad, aCargoComprador: redondear(importe - sociedad) };
  }

  /* R9. El boleto es anterior a la propiedad horizontal si todavía no hay fecha de afectación
     o si se firmó antes de esa fecha. */
  function esAnteriorPH(fechaBoleto, fechaAfectacionPH) {
    if (!fechaAfectacionPH) return true;
    return !!fechaBoleto && fechaBoleto < fechaAfectacionPH;
  }

  function diasEntre(desdeISO, hastaISO) {
    var a = desdeISO.split('-').map(Number), b = hastaISO.split('-').map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }

  /* R7. Imputación de un comprobante de compra.
     c = { letra: A | B | C, neto, iva, noGravado, percepciones }
     - Crédito fiscal IVA: solo con factura A.
     - Costo (obra activada o gasto): neto + no gravado + el IVA que no es crédito.
     - Percepciones sufridas: van a cuenta de impuestos, no al costo. */
  function imputacionCompra(c) {
    var n = function (v) { return esNumero(v) ? v : 0; };
    var credito = c.letra === 'A' ? n(c.iva) : 0;
    var costo = redondear(n(c.neto) + n(c.noGravado) + (c.letra === 'A' ? 0 : n(c.iva)));
    var total = redondear(n(c.neto) + n(c.iva) + n(c.noGravado) + n(c.percepciones));
    return { creditoFiscal: redondear(credito), costo: costo, percepciones: redondear(n(c.percepciones)), total: total };
  }

  /* Lo que cancela un pago: lo pagado más las retenciones practicadas. */
  function canceladoPorPago(p) {
    var n = function (v) { return esNumero(v) ? v : 0; };
    return redondear(n(p.importe) + n(p.retGanancias) + n(p.retIIBB) + n(p.retOtras));
  }

  /* Saldo y vencimientos de una compra.
     comp = { total, vencimientos: [{ fecha, importe }] }
     notasCredito: [{ total }] aplicadas a esta compra; pagos: [{ importe, retGanancias, retIIBB, retOtras }]
     Lo cancelado (notas de crédito + pagos) se aplica a los vencimientos por orden de fecha.
     Estado de cada vencimiento: pagado | vencido | por vencer (dentro de diasAviso) | parcial | pendiente. */
  function estadoCompra(comp, notasCredito, pagos, hoyISO, diasAviso) {
    var nc = redondear((notasCredito || []).reduce(function (s, x) { return s + (esNumero(x.total) ? x.total : 0); }, 0));
    var pagado = redondear((pagos || []).reduce(function (s, p) { return s + canceladoPorPago(p); }, 0));
    var disponible = redondear(nc + pagado);
    var aviso = esNumero(diasAviso) ? diasAviso : 7;
    var vtos = (comp.vencimientos || []).slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }).map(function (v) {
      var aplicado = Math.min(disponible, v.importe);
      disponible = redondear(disponible - aplicado);
      var saldo = redondear(v.importe - aplicado);
      var dias = diasEntre(hoyISO, v.fecha);
      var estado = saldo <= 0 ? 'pagado' : dias < 0 ? 'vencido' : dias <= aviso ? 'por vencer' : aplicado > 0 ? 'parcial' : 'pendiente';
      return { fecha: v.fecha, importe: v.importe, aplicado: redondear(aplicado), saldo: saldo, dias: dias, estado: estado };
    });
    var saldo = redondear(comp.total - nc - pagado);
    var estados = vtos.map(function (v) { return v.estado; });
    var estado = saldo <= 0 ? 'pagado' : estados.indexOf('vencido') >= 0 ? 'vencido' : estados.indexOf('por vencer') >= 0 ? 'por vencer' : (nc + pagado) > 0 ? 'parcial' : 'pendiente';
    var proximo = vtos.filter(function (v) { return v.saldo > 0; })[0] || null;
    return { total: comp.total, notasCredito: nc, pagado: pagado, saldo: saldo, estado: estado, vencimientos: vtos, proximo: proximo, pagadoDeMas: saldo < 0 };
  }

  /* R1–R3. Cobro de una cuota: ajuste CAC, pase a pesos y factura a emitir.
     contrato: { indice, mesBaseIndice, mesAjuste, moneda, ivaIncluido, pctTerrenoIVA, congelaPrecio }
     cuota: { importeBase }
     p: { fecha (ISO), indices, pctTerrenoProyecto, alicuotaIVA, tipoCambio (si USD), intereses }
     Si falta un dato (índice del mes, % de terreno, tipo de cambio) no calcula y lo dice.
     Si el contrato NO congela precio (PENDIENTE #2) el cobro es un anticipo sin factura. */
  function calcularCobro(contrato, cuota, p) {
    var avisos = [];
    var importe = cuota.importeBase, factor = 1, mesAjuste = null, valorBase = null, valorMes = null;
    if (contrato.indice === 'CAC') {
      mesAjuste = mesDeAjuste(p.fecha, contrato.mesAjuste);
      var a = ajustarCuota(cuota.importeBase, p.indices, contrato.mesBaseIndice, mesAjuste);
      if (a.error) return { error: a.error, faltan: a.faltan };
      importe = a.importeAjustado; factor = a.factor; valorBase = a.valorBase; valorMes = a.valorMes;
    }
    var importePesos = importe;
    if (contrato.moneda === 'USD') {
      if (!esNumero(p.tipoCambio) || p.tipoCambio <= 0) return { error: 'Falta el tipo de cambio del día del cobro' };
      importePesos = redondear(importe * p.tipoCambio);
    }
    var base = {
      mesAjuste: mesAjuste, factor: factor, valorBase: valorBase, valorMes: valorMes,
      importeAjustado: importe, ajuste: redondear(importe - cuota.importeBase), importePesos: importePesos
    };
    var pctT = esNumero(contrato.pctTerrenoIVA) ? contrato.pctTerrenoIVA : p.pctTerrenoProyecto;
    // R1: la cuota ya se facturó con la factura de saldo de la posesión. Se cobra el total
    // (con su IVA) y se factura solo la diferencia por ajuste posterior (criterio a verificar).
    if (esNumero(cuota.importeFacturado)) {
      var tot = componerFactura({ importe: importePesos, pctTerreno: pctT, alicuotaIVA: p.alicuotaIVA, ivaIncluido: contrato.ivaIncluido });
      if (tot.error) return { error: tot.error, faltan: tot.faltan };
      var dif = redondear(importePesos - cuota.importeFacturado);
      var fd = componerFactura({ importe: Math.max(dif, 0), pctTerreno: pctT, alicuotaIVA: p.alicuotaIVA, ivaIncluido: contrato.ivaIncluido, intereses: p.intereses });
      avisos.push('La cuota ya está facturada en la factura de saldo de la posesión (' + formatoSimple(cuota.importeFacturado) + '). Se factura solo la diferencia por ajuste posterior: criterio a verificar (R1).');
      if (dif < -0.005) avisos.push('El ajuste quedó por debajo de lo facturado: corresponde una nota de crédito por ' + formatoSimple(-dif) + '.');
      base.factura = dif > 0.005 || fd.intereses ? fd : null;
      base.cobrado = redondear(tot.total + (fd.intereses ? fd.interesesTerreno + fd.interesesGravados + fd.ivaIntereses : 0));
      base.avisos = avisos.concat(base.factura ? fd.avisos : []);
      return base;
    }
    if (contrato.congelaPrecio === false) {
      avisos.push('El contrato no congela precio: se registra como anticipo sin factura; el IVA nace con la posesión o la escritura.');
      base.factura = null;
      base.cobrado = redondear(importePesos + (esNumero(p.intereses) ? p.intereses : 0));
      base.avisos = avisos;
      return base;
    }
    var pct = esNumero(contrato.pctTerrenoIVA) ? contrato.pctTerrenoIVA : p.pctTerrenoProyecto;
    var f = componerFactura({ importe: importePesos, pctTerreno: pct, alicuotaIVA: p.alicuotaIVA, ivaIncluido: contrato.ivaIncluido, intereses: p.intereses });
    if (f.error) return { error: f.error, faltan: f.faltan };
    base.factura = f;
    base.cobrado = f.total;
    base.avisos = avisos.concat(f.avisos);
    return base;
  }

  /* ---------- Etapa 2: devengamiento por impuesto y resultado por unidad ---------- */

  function formatoSimple(n) {
    var p = redondear(Math.abs(n)).toFixed(2).split('.');
    return (n < 0 ? '-' : '') + '$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
  }
  function mesDe(iso) { return iso ? String(iso).slice(0, 7) : ''; }
  function suma(lista, fn) { return redondear((lista || []).reduce(function (s, x) { var v = fn(x); return s + (esNumero(v) ? v : 0); }, 0)); }
  function vigentes(contratos) { return (contratos || []).filter(function (k) { return !k.anulado; }); }
  function pctTerrenoDe(k, p) { return esNumero(k.pctTerrenoIVA) ? k.pctTerrenoIVA : p.pctTerrenoIVA; }

  /* Fecha en que nace el IVA por el saldo (R1): posesión o escritura, lo que ocurra primero. */
  function fechaHechoSaldo(k) {
    var f = [k.fechaPosesion, k.fechaEscritura].filter(Boolean).sort();
    return f[0] || null;
  }

  /* R6: la venta se reconoce con boleto más posesión; si no hay posesión, con la escritura. */
  function fechaReconocimiento(k) { return k.fechaPosesion || k.fechaEscritura || null; }

  /* R4: el plan supera los 12 meses si la última cuota vence después de 12 meses del boleto. */
  function planMayorA12Meses(k, cuotas) {
    var v = (cuotas || []).filter(function (q) { return q.contratoId === k.id; }).map(function (q) { return q.vencimiento; }).sort();
    if (!v.length || !k.fechaBoleto) return false;
    return v[v.length - 1] > sumarMeses(k.fechaBoleto, 12);
  }

  /* Importe sin IVA (para IIBB y Ganancias): si el contrato es IVA incluido, terreno + construcción. */
  function sinIVA(importe, k, p) {
    if (!k.ivaIncluido) return { neto: redondear(importe) };
    var f = componerFactura({ importe: importe, pctTerreno: pctTerrenoDe(k, p), alicuotaIVA: p.alicuotaIVA, ivaIncluido: true });
    if (f.error) return { error: f.error };
    return { neto: redondear(f.terreno + f.construccion) };
  }

  /* R1. Factura de saldo por la posesión o la escritura: todo lo no facturado del precio.
     - Cuota cobrada sin factura (contrato que no congela precio): por lo cobrado en pesos.
     - Cuota pendiente: valor base ajustado por el CAC del mes del hecho (provisorio, ver decisiones.md).
     d = { cuotas, cobros }; p = { indices, pctTerrenoIVA, alicuotaIVA, tipoCambio (USD) }
     Devuelve null si no corresponde, { error } si falta algo, o { fecha, lineas, importe, factura, avisos }. */
  function saldoPosesion(k, d, p) {
    var fecha = fechaHechoSaldo(k);
    if (!fecha || k.anulado) return null;
    var avisos = [], lineas = [];
    var cuotas = (d.cuotas || []).filter(function (q) { return q.contratoId === k.id && !q.facturaSaldoId; });
    var mesAj = mesDeAjuste(fecha, k.mesAjuste);
    for (var i = 0; i < cuotas.length; i++) {
      var q = cuotas[i];
      if (q.estado === 'cobrada') {
        var b = (d.cobros || []).filter(function (x) { return x.id === q.cobroId; })[0];
        var tieneFactura = (d.facturas || []).some(function (f) { return b && f.cobroId === b.id && f.clase !== 'nc'; });
        if (!b || tieneFactura) continue;
        lineas.push({ cuotaId: q.id, nro: q.nro, cobrada: true, importe: b.importePesos });
        continue;
      }
      var imp = q.importeBase;
      if (k.indice === 'CAC') {
        var a = ajustarCuota(q.importeBase, p.indices, k.mesBaseIndice, mesAj);
        if (a.error) return { error: a.error, faltan: a.faltan };
        imp = a.importeAjustado;
      }
      if (k.moneda === 'USD') {
        if (!esNumero(p.tipoCambio) || p.tipoCambio <= 0) return { error: 'Falta el tipo de cambio del día de la posesión' };
        imp = redondear(imp * p.tipoCambio);
      }
      lineas.push({ cuotaId: q.id, nro: q.nro, cobrada: false, importe: imp });
    }
    if (!lineas.length) return null;
    var importe = suma(lineas, function (l) { return l.importe; });
    var f = componerFactura({ importe: importe, pctTerreno: pctTerrenoDe(k, p), alicuotaIVA: p.alicuotaIVA, ivaIncluido: k.ivaIncluido });
    if (f.error) return { error: f.error, faltan: f.faltan };
    if (k.indice === 'CAC' && lineas.some(function (l) { return !l.cobrada; })) {
      avisos.push('Las cuotas pendientes se valúan con el índice CAC de ' + mesAj + ' (mes de la posesión o escritura): criterio a confirmar.');
    }
    return { fecha: fecha, mesIndice: mesAj, lineas: lineas, importe: importe, factura: f, avisos: avisos };
  }

  /* IVA del mes: débito de las facturas de venta (por la fecha del hecho imponible) y crédito
     de las compras con factura A. Las notas de crédito restan. */
  function ivaDelMes(mes, facturas, comprobantes) {
    var fv = (facturas || []).filter(function (f) { return mesDe(f.fecha) === mes; });
    var s = function (f) { return f.clase === 'nc' ? -1 : 1; };
    var debito = {
      cantidad: fv.length,
      noGravado: suma(fv, function (f) { return s(f) * f.noGravado; }),
      gravado: suma(fv, function (f) { return s(f) * f.gravado; }),
      iva: suma(fv, function (f) { return s(f) * f.iva; }),
      total: suma(fv, function (f) { return s(f) * f.total; }),
      aEmitir: fv.filter(function (f) { return f.estado === 'a emitir'; }).length
    };
    var cv = (comprobantes || []).filter(function (c) { return mesDe(c.fecha) === mes; });
    var sc = function (c) { return c.clase === 'nc' ? -1 : 1; };
    var credito = {
      cantidad: cv.length,
      netoA: suma(cv, function (c) { return c.letra === 'A' ? sc(c) * c.neto : 0; }),
      iva: suma(cv, function (c) { return sc(c) * imputacionCompra(c).creditoFiscal; }),
      percepciones: suma(cv, function (c) { return sc(c) * imputacionCompra(c).percepciones; })
    };
    return { mes: mes, debito: debito, credito: credito, saldoMes: redondear(debito.iva - credito.iva) };
  }

  /* Posición de IVA mes a mes con el saldo técnico a favor que se arrastra. */
  function posicionIVA(hastaMes, facturas, comprobantes) {
    var meses = {};
    (facturas || []).forEach(function (f) { if (f.fecha) meses[mesDe(f.fecha)] = true; });
    (comprobantes || []).forEach(function (c) { if (c.fecha) meses[mesDe(c.fecha)] = true; });
    meses[hastaMes] = true;
    var lista = Object.keys(meses).filter(function (m) { return m <= hastaMes; }).sort();
    // completar los meses intermedios sin movimiento
    if (lista.length) {
      var todos = [], m = lista[0];
      while (m <= hastaMes) { todos.push(m); m = sumarMeses(m + '-01', 1).slice(0, 7); }
      lista = todos;
    }
    var aFavor = 0;
    return lista.map(function (mes) {
      var r = ivaDelMes(mes, facturas, comprobantes);
      r.saldoAnterior = aFavor;
      var neto = redondear(r.saldoMes - aFavor);
      r.aPagar = neto > 0 ? neto : 0;
      r.saldoAFavor = neto < 0 ? -neto : 0;
      aFavor = r.saldoAFavor;
      return r;
    });
  }

  /* R4. IIBB del mes. Nace con el boleto, la posesión o la escritura, lo que ocurra primero.
     - Plan a más de 12 meses: tributan las cuotas que vencen en el mes.
     - Si no: el precio total en el mes del hecho imponible.
     - Ajustes CAC cobrados en el mes: se suman a la base (criterio a confirmar).
     Base sin IVA y con terreno. Si falta la alícuota, devuelve la base y "a completar". */
  function iibbDelMes(mes, d, p) {
    var lineas = [], avisos = [], errores = [];
    vigentes(d.contratos).forEach(function (k) {
      var hecho = [k.fechaBoleto, k.fechaPosesion, k.fechaEscritura].filter(Boolean).sort()[0];
      var propias = [];
      if (planMayorA12Meses(k, d.cuotas)) {
        var q = (d.cuotas || []).filter(function (x) { return x.contratoId === k.id && mesDe(x.vencimiento) === mes; });
        if (q.length) propias.push({ concepto: 'Cuotas que vencen en el mes (plan a más de 12 meses)', importe: suma(q, function (x) { return x.importeBase; }) });
      } else if (mesDe(hecho) === mes) {
        propias.push({ concepto: 'Precio total (plan hasta 12 meses)', importe: k.precio });
      }
      var aj = (d.cobros || []).filter(function (b) { return b.contratoId === k.id && mesDe(b.fecha) === mes && b.ajuste; });
      if (aj.length) propias.push({ concepto: 'Ajuste CAC cobrado en el mes', importe: suma(aj, function (b) { return b.ajuste; }), ajuste: true });
      if (!propias.length) return;
      if (k.moneda === 'USD') { avisos.push('Contrato en dólares (' + (k.unidadId || k.id) + '): falta definir el tipo de cambio para la base de IIBB. No se incluyó.'); return; }
      propias.forEach(function (l) {
        var n = sinIVA(l.importe, k, p);
        if (n.error) { errores.push(n.error); return; }
        lineas.push({ contratoId: k.id, unidadId: k.unidadId, concepto: l.concepto, importe: l.importe, base: n.neto, ajuste: !!l.ajuste });
      });
    });
    if (lineas.some(function (l) { return l.ajuste; })) avisos.push('Los ajustes CAC cobrados se suman a la base del mes del cobro: criterio a confirmar.');
    var base = suma(lineas, function (l) { return l.base; });
    var r = { mes: mes, lineas: lineas, base: base, avisos: avisos };
    if (errores.length) r.error = errores[0];
    if (!esNumero(p.alicuotaIIBB)) r.faltaAlicuota = true;
    else r.impuesto = redondear(base * p.alicuotaIIBB / 100);
    return r;
  }

  /* R5. Sellos del mes: boletos firmados, contratos de obra y mutuos, cada uno con su alícuota. */
  function sellosDelMes(mes, d, p) {
    var lineas = [];
    function agregar(tipo, concepto, base, alic, reparto, moneda) {
      var l = { tipo: tipo, concepto: concepto, base: base, moneda: moneda || 'ARS' };
      if (!esNumero(alic)) l.faltaAlicuota = true;
      else {
        l.impuesto = redondear(base * alic / 100);
        l.aCargoSociedad = redondear(l.impuesto * (esNumero(reparto) ? reparto : 100) / 100);
      }
      lineas.push(l);
    }
    (d.contratos || []).forEach(function (k) {
      if (mesDe(k.fechaBoleto) === mes) agregar('boleto', 'Boleto ' + (k.unidadId || '') + (k.anulado ? ' (anulado)' : ''), k.precio, p.alicuotaSellos, p.repartoSellos, k.moneda);
    });
    (d.proveedores || []).forEach(function (pr) {
      var c = pr.legajo && pr.legajo.contratoObra;
      if (c && esNumero(c.monto) && mesDe(c.fecha) === mes) agregar('obra', 'Contrato de obra · ' + pr.nombre, c.monto, p.alicuotaSellosObra, p.repartoSellosObra);
    });
    (d.fondeo || []).forEach(function (m) {
      if (m.tipo === 'prestamo' && mesDe(m.fecha) === mes) agregar('mutuo', 'Mutuo de accionista', m.importe, p.alicuotaSellosMutuo, 100);
    });
    return {
      mes: mes, lineas: lineas,
      faltaAlicuota: lineas.some(function (l) { return l.faltaAlicuota; }),
      enDolares: lineas.some(function (l) { return l.moneda === 'USD'; }),
      aCargoSociedad: suma(lineas, function (l) { return l.moneda === 'USD' ? 0 : l.aCargoSociedad; })
    };
  }

  /* R6. Costo del proyecto y resultado por unidad.
     Costo real = terreno (parámetro) + compras de obra (NC restan). Si los costos no están
     cerrados y hay costo estimado total, se usa el estimado y el resultado queda "a ajustar". */
  function costoProyecto(d, p) {
    var obra = suma((d.comprobantes || []).filter(function (c) { return c.destino !== 'sociedad'; }), function (c) {
      return (c.clase === 'nc' ? -1 : 1) * imputacionCompra(c).costo;
    });
    var terreno = esNumero(p.costoTerreno) ? p.costoTerreno : 0;
    var real = redondear(obra + terreno);
    var usaEstimado = !p.costosCerrados && esNumero(p.costoEstimadoTotal) && p.costoEstimadoTotal > 0;
    return { obra: obra, terreno: terreno, faltaTerreno: !esNumero(p.costoTerreno), real: real, estimado: esNumero(p.costoEstimadoTotal) ? p.costoEstimadoTotal : null, usaEstimado: usaEstimado, base: usaEstimado ? p.costoEstimadoTotal : real };
  }

  function resultadoUnidades(d, p) {
    var pesos = pesosUnidades(d.unidades, p.criterioCostoUnidad);
    if (pesos.error) return { error: pesos.error, faltan: pesos.faltan };
    var costo = costoProyecto(d, p);
    var avisos = [];
    if (costo.faltaTerreno) avisos.push('Costo del terreno a completar en Parámetros: el costo asignado no lo incluye.');
    if (!p.costosCerrados) avisos.push(costo.usaEstimado ? 'Costos sin cerrar: se usa el costo estimado total y el resultado queda para ajustar.' : 'Costos sin cerrar y sin costo estimado: se usa el costo real acumulado y el resultado queda para ajustar.');
    var filas = (d.unidades || []).map(function (u) {
      var ks = vigentes(d.contratos).filter(function (k) { return k.unidadId === u.id; });
      var k = ks[ks.length - 1];
      var fila = { unidadId: u.id, codigo: u.codigo, peso: pesos.pesos[u.id], costoAsignado: redondear(costo.base * pesos.pesos[u.id]), estado: estadoUnidad(u, d.contratos) };
      if (!k) return fila;
      fila.contratoId = k.id;
      fila.fechaReconocimiento = fechaReconocimiento(k);
      if (k.moneda === 'USD') { fila.error = 'Contrato en dólares: falta definir el tipo de cambio'; return fila; }
      var precio = sinIVA(k.precio, k, p);
      if (precio.error) { fila.error = precio.error; return fila; }
      var ajustes = 0;
      (d.cobros || []).filter(function (b) { return b.contratoId === k.id && b.ajuste; }).forEach(function (b) {
        var n = sinIVA(b.ajuste, k, p);
        if (!n.error) ajustes += n.neto;
      });
      fila.precioNeto = precio.neto;
      fila.ajustes = redondear(ajustes);
      fila.ventaNeta = redondear(precio.neto + ajustes);
      fila.resultado = redondear(fila.ventaNeta - fila.costoAsignado);
      fila.reconocida = !!fila.fechaReconocimiento;
      return fila;
    });
    var rec = filas.filter(function (f) { return f.reconocida; });
    return {
      costo: costo, filas: filas, avisos: avisos, aAjustar: !p.costosCerrados,
      totalReconocido: { venta: suma(rec, function (f) { return f.ventaNeta; }), costo: suma(rec, function (f) { return f.costoAsignado; }), resultado: suma(rec, function (f) { return f.resultado; }) }
    };
  }

  /* R8. Control mensual de un contratista. items: [[clave, nombre]]; control: { clave: true } */
  function controlCompleto(items, control) {
    var faltan = items.filter(function (it) { return !(control && control[it[0]]); }).map(function (it) { return it[1]; });
    return { completo: !faltan.length, faltan: faltan };
  }

  /* Socios: capital suscripto, integrado y pendiente por socio; aportes y préstamos. */
  function resumenFondeo(proyecto, movimientos) {
    var socios = proyecto.socios || [];
    var acciones = socios.reduce(function (s, x) { return s + (esNumero(x.acciones) ? x.acciones : 0); }, 0);
    var vn = esNumero(proyecto.valorAccion) ? proyecto.valorAccion : 0;
    var filas = socios.map(function (s) {
      var m = (movimientos || []).filter(function (x) { return x.socioId === s.id; });
      var por = function (t) { return suma(m.filter(function (x) { return x.tipo === t; }), function (x) { return x.importe; }); };
      var prop = acciones ? s.acciones / acciones : 0;
      var suscripto = redondear(s.acciones * vn);
      var integrado = redondear((esNumero(proyecto.capitalIntegradoInicial) ? proyecto.capitalIntegradoInicial : 0) * prop + por('integracion'));
      return {
        socioId: s.id, nombre: s.nombre, acciones: s.acciones, suscripto: suscripto, integrado: integrado,
        pendiente: redondear(suscripto - integrado),
        aportes: redondear(por('aporte') - por('capitalizacion')),
        prestamos: redondear(por('prestamo') - por('devolucion')),
        intereses: por('intereses')
      };
    });
    var tot = {};
    ['suscripto', 'integrado', 'pendiente', 'aportes', 'prestamos', 'intereses'].forEach(function (c) { tot[c] = suma(filas, function (f) { return f[c]; }); });
    return { filas: filas, total: tot };
  }

  /* Cuánto pagó y cuánto le falta a un comprador (o a todo el proyecto), a valores base del
     plan: cobrado + vencido sin cobrar + a vencer = precio. "cobradoReal" suma lo que entró
     con ajuste CAC e IVA. Solo contratos en pesos; los de dólares se cuentan aparte. */
  function estadoCuotas(contratos, d, hoy) {
    var r = { precio: 0, cobrado: 0, vencido: 0, aVencer: 0, cobradoReal: 0, enDolares: 0, cuotasVencidas: 0, proxima: null, contratos: contratos.length };
    contratos.forEach(function (k) {
      if (k.moneda === 'USD') { r.enDolares++; return; }
      r.precio += k.precio || 0;
      (d.cuotas || []).filter(function (q) { return q.contratoId === k.id; }).forEach(function (q) {
        if (q.estado === 'cobrada') r.cobrado += q.importeBase;
        else if (q.vencimiento < hoy) { r.vencido += q.importeBase; r.cuotasVencidas++; }
        else {
          r.aVencer += q.importeBase;
          if (!r.proxima || q.vencimiento < r.proxima.vencimiento) r.proxima = { vencimiento: q.vencimiento, importeBase: q.importeBase, contratoId: k.id, nro: q.nro };
        }
      });
      r.cobradoReal += suma((d.cobros || []).filter(function (b) { return b.contratoId === k.id; }), function (b) { return b.cobrado; });
    });
    ['precio', 'cobrado', 'vencido', 'aVencer', 'cobradoReal'].forEach(function (c) { r[c] = redondear(r[c]); });
    r.pctCobrado = r.precio > 0 ? r.cobrado / r.precio * 100 : 0;
    return r;
  }

  function resumenComprador(compradorId, d, hoy) {
    return estadoCuotas(vigentes(d.contratos).filter(function (k) { return k.compradorId === compradorId; }), d, hoy);
  }

  /* Valor total del proyecto: precio de contrato de lo vendido + precio de lista de lo libre. */
  function resumenVentas(d, hoy) {
    var vig = vigentes(d.contratos);
    var r = { valorTotal: 0, vendido: 0, disponible: 0, unidades: (d.unidades || []).length, vendidas: 0, sinPrecio: 0 };
    (d.unidades || []).forEach(function (u) {
      var ks = vig.filter(function (k) { return k.unidadId === u.id && k.moneda !== 'USD'; });
      if (ks.length) { r.vendidas++; r.vendido += ks[ks.length - 1].precio || 0; }
      else if (esNumero(u.precioLista) && u.precioLista > 0) r.disponible += u.precioLista;
      else r.sinPrecio++;
    });
    r.vendido = redondear(r.vendido); r.disponible = redondear(r.disponible);
    r.valorTotal = redondear(r.vendido + r.disponible);
    r.cobranza = estadoCuotas(vig, d, hoy);
    return r;
  }

  var Calculos = {
    estadoCuotas: estadoCuotas,
    resumenComprador: resumenComprador,
    resumenVentas: resumenVentas,
    mesDe: mesDe,
    fechaHechoSaldo: fechaHechoSaldo,
    fechaReconocimiento: fechaReconocimiento,
    planMayorA12Meses: planMayorA12Meses,
    sinIVA: sinIVA,
    saldoPosesion: saldoPosesion,
    ivaDelMes: ivaDelMes,
    posicionIVA: posicionIVA,
    iibbDelMes: iibbDelMes,
    sellosDelMes: sellosDelMes,
    costoProyecto: costoProyecto,
    resultadoUnidades: resultadoUnidades,
    controlCompleto: controlCompleto,
    resumenFondeo: resumenFondeo,
    calcularCobro: calcularCobro,
    diasEntre: diasEntre,
    imputacionCompra: imputacionCompra,
    canceladoPorPago: canceladoPorPago,
    estadoCompra: estadoCompra,
    sumarMeses: sumarMeses,
    generarPlan: generarPlan,
    calcularSellos: calcularSellos,
    esAnteriorPH: esAnteriorPH,
    estadoUnidad: estadoUnidad,
    pesosUnidades: pesosUnidades,
    redondear: redondear,
    factorCAC: factorCAC,
    mesDeAjuste: mesDeAjuste,
    ajustarCuota: ajustarCuota,
    componerFactura: componerFactura,
    tipoFactura: tipoFactura
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Calculos;
  else raiz.Calculos = Calculos;
})(this);
