import assert from "node:assert/strict";
import { test } from "node:test";
import { claveCorrecta, ipDe, MAX_BYTES, validarPedido } from "./roca.js";

const datos = { proyecto: {}, parametros: {}, unidades: [], contratos: [], cuotas: [] };

test("la clave tiene que coincidir y estar configurada", () => {
  assert.ok(claveCorrecta("roca-2026", "roca-2026"));
  assert.ok(!claveCorrecta("roca-2025", "roca-2026"));
  assert.ok(!claveCorrecta("", "roca-2026"));
  assert.ok(!claveCorrecta(null, "roca-2026"));
  assert.ok(!claveCorrecta("cualquiera", undefined));
  assert.ok(!claveCorrecta("", ""));
});

test("el pedido de guardar se valida", () => {
  assert.deepEqual(validarPedido(JSON.stringify({ datos, version: 3 })), { datos, version: 3, forzar: false });
  assert.equal(validarPedido(JSON.stringify({ datos, version: 0, forzar: true })).forzar, true);
  assert.equal(validarPedido("no es json"), "Pedido inválido");
  assert.equal(validarPedido("[]"), "Pedido inválido");
  assert.equal(validarPedido(JSON.stringify({ version: 1 })), "Faltan los datos");
  assert.match(validarPedido(JSON.stringify({ datos: { proyecto: {} }, version: 1 })), /no son de la app/);
  assert.equal(validarPedido(JSON.stringify({ datos, version: -1 })), "Versión inválida");
  assert.equal(validarPedido(JSON.stringify({ datos, version: 1.5 })), "Versión inválida");
  assert.equal(validarPedido("x".repeat(MAX_BYTES + 1)), "Los datos superan el tamaño permitido");
});

test("la IP sale del primer x-forwarded-for", () => {
  assert.equal(ipDe(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })), "1.2.3.4");
  assert.equal(ipDe(new Headers({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
  assert.equal(ipDe(new Headers()), "sin-ip");
});
