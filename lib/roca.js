// Edificio Roca 3170 S.A.: lo puro de la API (se prueba sin base). La base está en api/datos.js.
// Se ve con el link, sin usuario. Para guardar hace falta la clave de carga (EDIFICIO_ROCA_CLAVE).
import { createHash, timingSafeEqual } from "node:crypto";

/** Tope del JSON de datos: el proyecto entero entra holgado; más es un error o un abuso. */
export const MAX_BYTES = 4_000_000; // Vercel corta los pedidos de más de 4,5 MB
/** Versiones anteriores que se guardan como backup. */
export const VERSIONES_A_GUARDAR = 30;
/** Intentos de clave por conexión dentro de la ventana. */
export const MAX_INTENTOS_CLAVE = 10;
export const VENTANA_INTENTOS_MIN = 15;
export const MENSAJE_BLOQUEO = "Demasiados intentos con la clave. Probá de nuevo en 15 minutos.";

const resumen = (s) => createHash("sha256").update(s, "utf8").digest();

/** ¿La clave recibida es la configurada? Sin clave configurada, nadie guarda. */
export function claveCorrecta(recibida, configurada) {
  if (!configurada || !recibida) return false;
  return timingSafeEqual(resumen(recibida), resumen(configurada));
}

/** IP de quien pide, para contar los intentos de clave. */
export function ipDe(headers) {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return headers.get("x-real-ip") || "sin-ip";
}

/** Valida el cuerpo del PUT: { datos: objeto de la app, version: número, forzar?: boolean }. Devuelve el error como texto. */
export function validarPedido(texto) {
  if (texto.length > MAX_BYTES) return "Los datos superan el tamaño permitido";
  let b;
  try {
    b = JSON.parse(texto);
  } catch {
    return "Pedido inválido";
  }
  if (!b || typeof b !== "object" || Array.isArray(b)) return "Pedido inválido";
  const { datos, version, forzar } = b;
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return "Faltan los datos";
  for (const k of ["proyecto", "parametros", "unidades", "contratos", "cuotas"]) if (!(k in datos)) return `Los datos no son de la app (falta ${k})`;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) return "Versión inválida";
  return { datos, version, forzar: forzar === true };
}
