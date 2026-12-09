# Edificio Roca 3170 S.A. — app de gestión (versión online)

Proyecto propio, separado de estudio-web. Cliente del Estudio Contable H Trujillo & Asoc.

- `public/`: la app (HTML, CSS y JS sin build). Es la misma app que se usa en la PC; acá
  `index.html` lleva `<meta name="roca-api" content="/api/datos">`, que la pone en modo servidor.
- `api/datos.js`: GET lee los datos (libre con el link); PUT guarda y pide la clave de carga.
- `lib/roca.js`: validaciones y clave (se prueban con `npm test`).

## Variables en Vercel

- `DATABASE_URL`: la carga sola la base Neon conectada al proyecto (Storage).
- `EDIFICIO_ROCA_CLAVE`: clave de carga (Sensitive, Production).

Las tablas (`edificio_roca`, `edificio_roca_versiones`, `edificio_roca_intentos`) se crean
solas la primera vez. Se guardan las últimas 30 versiones como respaldo.

## Actualizar la app

Copiar los cambios de `App Gestion/app` a `public/` sin pisar `index.html` (o volver a
agregarle las líneas `roca-api`, `robots` y `favicon.svg`), y subir a GitHub:
Vercel publica solo con cada cambio en `main`.
