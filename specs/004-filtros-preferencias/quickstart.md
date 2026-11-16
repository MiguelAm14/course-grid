# Quickstart: Filtros y preferencias de horario

**Feature**: `004-filtros-preferencias` | **Date**: 2026-11-16

Guía para validar la feature de punta a punta. Los detalles están en
[plan.md](./plan.md), [data-model.md](./data-model.md) y
[contracts/](./contracts/).

## Prerrequisitos

- Node.js 20.19+/22.12+/24+, npm 10+.
- Docker Desktop con PostgreSQL 17 (`npm run db:up`).
- Catálogo poblado (US-01) y sesión de Google configurada (US-02).

## Preparación

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend
npm run build:shared
npm run dev
```

Abre `http://localhost:5173`, inicia sesión con Google y pulsa **"Preferencias"**.

## Escenario 1 — Buscar materias

1. En la página de preferencias escribe parte de una clave o nombre en el buscador.
2. Verifica que aparecen las materias coincidentes del plan con su clave, nombre y
   profesores.

**Esperado**: resultados filtrados por clave/nombre, sin distinguir mayúsculas.

## Escenario 2 — Agregar materias al carrito

1. Busca una materia y pulsa **Agregar**.
2. Recarga `/preferences`.

**Esperado**: la materia queda en el carrito; en la base hay una fila en
`SubjectSelection`.

## Escenario 3 — Quitar materias del carrito

1. Quita una materia del carrito.
2. Recarga.

**Esperado**: la materia desaparece y la fila en `SubjectSelection` se elimina.

## Escenario 4 — Persistencia entre sesiones

1. Agrega dos materias y excluye un profesor de una de ellas.
2. Cierra sesión y vuelve a entrar.

**Esperado**: la selección y las exclusiones se conservan (SC-002).

## Escenario 5 — Idempotencia

Agrega dos veces la misma materia (o excluye dos veces al mismo profesor).

**Esperado**: no hay error ni duplicado; sigue habiendo **una sola fila** por
usuario/materia (o por usuario/materia/profesor).

## Escenario 6 — Aislamiento entre usuarios

1. Abre una ventana privada e inicia sesión con **otra** cuenta de Google.
2. Entra a `/preferences`.

**Esperado**: la segunda cuenta ve su propio carrito vacío y no puede leer ni
modificar las preferencias de la primera (SC-004).

## Escenario 7 — Preferencia de turno

1. Elige **"Solo mañana"** y guarda.
2. Recarga.

**Esperado**: la preferencia persiste (`User.preferredShift = MORNING`) y queda
disponible para US-05 vía `GET /api/preferences`.

## Escenario 8 — Errores

| Petición | Esperado |
| --- | --- |
| `GET /api/preferences` sin sesión | `401` |
| `PUT /api/preferences/subjects/<uuid-inexistente>` con sesión | `404` |
| `PUT .../exclusions/<uuid-profesor-inexistente>` con sesión | `404` |
| `PUT /api/preferences/shift` con `shift: "noche"` | `400` |
| `GET /api/catalog/subjects` sin `plan` | `400` |

Con `curl` (copia el valor de `cg_session` desde DevTools):

```bash
curl "http://localhost:3000/api/catalog/subjects?plan=a&q=cal" \
  -H "Authorization: Bearer <jwt>"

curl "http://localhost:3000/api/preferences" \
  -H "Authorization: Bearer <jwt>"

curl -X PUT "http://localhost:3000/api/preferences/subjects/<subjectId>" \
  -H "Authorization: Bearer <jwt>"

curl -X PUT "http://localhost:3000/api/preferences/shift" \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{"shift":"MORNING"}'
```

## Pruebas automatizadas

```bash
npm run build:shared
npm test --workspace=backend              # unitarias (servicio con Prisma mockeado)
npm run test:e2e --workspace=backend      # e2e con PostgreSQL (aislamiento, idempotencia)
npm test --workspace=frontend             # componente PreferencesPage
npm run lint --workspace=frontend
npm run build --workspace=frontend
```

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| La búsqueda no devuelve resultados | El catálogo no tiene materias | Refresca el catálogo (`POST /api/scraper/refresh`) |
| `401` al agregar | Sesión expirada | Vuelve a iniciar sesión |
| `404` al agregar/excluir | `subjectId`/`professorId` ya no existe | Recarga la página |
| El turno no persiste | `VITE_API_URL`/cookie mal configurados | Revisa DevTools → Network → `/preferences` |
