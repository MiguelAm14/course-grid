# Quickstart: Control visual de avance de materias

**Feature**: `003-control-avance-materias` | **Date**: 2026-11-15

Guía para validar la feature de punta a punta. Los detalles están en
[plan.md](./plan.md), [data-model.md](./data-model.md) y
[contracts/](./contracts/).

## Prerrequisitos

- Node.js 20.19+/22.12+/24+, npm 10+.
- Docker Desktop con PostgreSQL 17 (`npm run db:up`).
- Catálogo poblado (un refresco manual del scraper, US-01) y sesión de Google
  configurada (US-02).

## Preparación

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend
npm run build:shared
npm run dev
```

Abre `http://localhost:5173` e inicia sesión con Google.

## Escenario 1 — Retícula visible

1. En la landing (con sesión activa) pulsa **"Mi avance"**.
2. Verifica que se listan las materias del plan con su clave y nombre.

**Esperado**: todas las materias del plan aparecen; ninguna está marcada la
primera vez.

## Escenario 2 — Marcar una materia aprobada

1. Marca una materia con su toggle.
2. Recarga la página (`/progress`).

**Esperado**: la materia sigue marcada; en la base aparece una fila en
`ApprovedSubject`:

```sql
SELECT * FROM "ApprovedSubject";
```

## Escenario 3 — Desmarcar

1. Desmarca la misma materia.
2. Recarga.

**Esperado**: la marca desaparece y la fila en `ApprovedSubject` se elimina.

## Escenario 4 — Persistencia entre sesiones

1. Marca dos materias.
2. Cierra sesión y vuelve a entrar.

**Esperado**: las dos materias siguen marcadas (SC-002).

## Escenario 5 — Idempotencia

Marca una materia ya marcada dos veces seguidas.

**Esperado**: no hay error ni duplicado; sigue habiendo **una sola fila** por
usuario/materia (la clave primaria compuesta lo garantiza).

## Escenario 6 — Aislamiento entre usuarios

1. Abre una ventana privada e inicia sesión con **otra** cuenta de Google.
2. Entra a `/progress`.

**Esperado**: la segunda cuenta ve la retícula **sin** las marcas de la primera y
puede marcar sus propias materias; ninguna operación afecta al otro usuario
(SC-004).

## Escenario 7 — Errores

| Petición | Esperado |
| --- | --- |
| `GET /api/progress/subjects` sin `plan` | `400` |
| `GET /api/progress/subjects?plan=a` sin sesión | `401` |
| `PUT /api/progress/subjects/<uuid-inexistente>/approval` con sesión | `404` |
| `PUT .../approval` con `approved: "sí"` (no booleano) | `400` |

Con `curl` (copia el valor de `cg_session` desde DevTools):

```bash
curl "http://localhost:3000/api/progress/subjects?plan=a" \
  -H "Authorization: Bearer <jwt>"

curl -X PUT "http://localhost:3000/api/progress/subjects/<subjectId>/approval" \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{"approved":true}'
```

## Pruebas automatizadas

```bash
npm run build:shared
npm test --workspace=backend              # unitarias (servicio con Prisma mockeado)
npm run test:e2e --workspace=backend      # e2e con PostgreSQL (aislamiento, idempotencia)
npm test --workspace=frontend             # componente ProgressPage
npm run lint --workspace=frontend
npm run build --workspace=frontend
```

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| La retícula está vacía | El catálogo no tiene materias | Refresca el catálogo (`POST /api/scraper/refresh` con un plan) |
| `401` al marcar | Sesión expirada | Vuelve a iniciar sesión |
| `404` al marcar | `subjectId` ya no existe | Recarga la retícula |
| La marca no persiste | `VITE_API_URL`/cookie mal configurados | Revisa DevTools → Network → `/progress` |
