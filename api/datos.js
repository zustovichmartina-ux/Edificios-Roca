// API de la app: GET lee (libre con el link), PUT guarda (pide la clave de carga en X-Clave).
// Los datos son un solo JSON (una fila) con número de versión; cada guardado deja la versión
// anterior en edificio_roca_versiones (las últimas 30). Las tablas se crean solas la primera vez.
import { neon } from "@neondatabase/serverless";
import {
  claveCorrecta, ipDe, validarPedido,
  MAX_INTENTOS_CLAVE, MENSAJE_BLOQUEO, VENTANA_INTENTOS_MIN, VERSIONES_A_GUARDAR,
} from "../lib/roca.js";

const SIN_CACHE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

function sql() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  return neon(url);
}

let tablas = null;
function asegurarTablas() {
  tablas ??= (async () => {
    const q = sql();
    await q`create table if not exists edificio_roca (
      id int primary key check (id = 1),
      version int not null,
      datos jsonb not null,
      guardado timestamptz not null default now(),
      por text not null
    )`;
    await q`create table if not exists edificio_roca_versiones (
      id bigserial primary key,
      version int not null,
      datos jsonb not null,
      guardado timestamptz not null,
      por text not null
    )`;
    await q`create table if not exists edificio_roca_intentos (
      ip text primary key,
      cuenta int not null,
      desde timestamptz not null default now()
    )`;
  })().catch((e) => {
    tablas = null;
    throw e;
  });
  return tablas;
}

async function leer() {
  await asegurarTablas();
  const filas = await sql()`select datos, version, guardado from edificio_roca where id = 1`;
  if (!filas.length) return { datos: null, version: 0, guardado: null };
  return { datos: filas[0].datos, version: filas[0].version, guardado: new Date(filas[0].guardado).toISOString() };
}

async function version() {
  await asegurarTablas();
  const filas = await sql()`select version from edificio_roca where id = 1`;
  return filas[0]?.version ?? 0;
}

/** Suma un intento de clave para esa IP (la cuenta vuelve a 1 pasada la ventana) y devuelve cuántos lleva. */
async function registrarIntento(ip) {
  await asegurarTablas();
  const filas = await sql()`insert into edificio_roca_intentos (ip, cuenta) values (${ip}, 1)
    on conflict (ip) do update set
      cuenta = case when edificio_roca_intentos.desde < now() - make_interval(mins => ${VENTANA_INTENTOS_MIN}) then 1 else edificio_roca_intentos.cuenta + 1 end,
      desde = case when edificio_roca_intentos.desde < now() - make_interval(mins => ${VENTANA_INTENTOS_MIN}) then now() else edificio_roca_intentos.desde end
    returning cuenta`;
  return filas[0].cuenta;
}

async function olvidarIntentos(ip) {
  await sql()`delete from edificio_roca_intentos where ip = ${ip}`;
}

/** Guarda si la versión en la base es la que leyó el que guarda (o si fuerza). Devuelve la versión nueva o null si otro guardó antes. */
async function guardar(datos, versionLeida, forzar, por) {
  await asegurarTablas();
  const q = sql();
  const texto = JSON.stringify(datos);
  const [, , filas] = await q.transaction([
    q`select pg_advisory_xact_lock(hashtext('edificio_roca'))`,
    q`insert into edificio_roca_versiones (version, datos, guardado, por)
      select version, datos, guardado, por from edificio_roca where id = 1 and (${forzar} or version = ${versionLeida})`,
    q`insert into edificio_roca (id, version, datos, por) values (1, 1, ${texto}::jsonb, ${por})
      on conflict (id) do update set version = edificio_roca.version + 1, datos = excluded.datos, guardado = now(), por = excluded.por
      where ${forzar} or edificio_roca.version = ${versionLeida}
      returning version`,
    q`delete from edificio_roca_versiones where id not in (select id from edificio_roca_versiones order by id desc limit ${VERSIONES_A_GUARDAR})`,
  ]);
  return filas[0]?.version ?? null;
}

export async function GET(request) {
  try {
    if (new URL(request.url).searchParams.has("soloVersion")) return Response.json({ version: await version() }, { headers: SIN_CACHE });
    return Response.json(await leer(), { headers: SIN_CACHE });
  } catch {
    return Response.json({ error: "No se pudo leer la base de datos" }, { status: 503, headers: SIN_CACHE });
  }
}

export async function PUT(request) {
  const ip = ipDe(request.headers);
  // Cada intento se cuenta antes de mirar la clave. Si la base no responde no se bloquea a nadie.
  const intentos = await registrarIntento(ip).catch(() => 0);
  if (intentos > MAX_INTENTOS_CLAVE) return Response.json({ error: MENSAJE_BLOQUEO }, { status: 429, headers: SIN_CACHE });
  if (!claveCorrecta(request.headers.get("x-clave"), process.env.EDIFICIO_ROCA_CLAVE)) {
    await new Promise((r) => setTimeout(r, 700));
    return Response.json({ error: "La clave de carga no es correcta" }, { status: 401, headers: SIN_CACHE });
  }
  await olvidarIntentos(ip).catch(() => undefined);

  const pedido = validarPedido(await request.text());
  if (typeof pedido === "string") return Response.json({ error: pedido }, { status: 400, headers: SIN_CACHE });
  try {
    const nueva = await guardar(pedido.datos, pedido.version, pedido.forzar, `clave:${ip}`);
    if (nueva === null) return Response.json({ conflicto: true }, { headers: SIN_CACHE });
    return Response.json({ version: nueva }, { headers: SIN_CACHE });
  } catch {
    return Response.json({ error: "No se pudo guardar en la base de datos" }, { status: 503, headers: SIN_CACHE });
  }
}
