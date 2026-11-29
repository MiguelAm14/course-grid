# Quickstart: Algoritmo de generación sin empalmes

**Feature**: `005-algoritmo-sin-empalmes` | **Date**: 2026-11-29

Guía para validar la feature de punta a punta. Los detalles están en
[plan.md](./plan.md), [data-model.md](./data-model.md) y
[contracts/](./contracts/).

## Prerrequisitos

- Node.js 20.19+/22.12+/24+, npm 10+.
- Docker Desktop con PostgreSQL 17 (`npm run db:up`).
- Catálogo poblado con sesiones (US-01) y preferencias configuradas (US-04).

## Preparación

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend
npm run build:shared
npm run dev
```

Abre `http://localhost:5173`, inicia sesión, agrega materias en **"Preferencias"**
y pulsa **"Horarios"**.

## Escenario 1 — Generar combinaciones

1. Con materias seleccionadas, pulsa **"Generar horarios"**.
2. Verifica que aparecen una o más combinaciones.

**Esperado**: cada combinación tiene una sección por materia y ninguna sesión se
empalma en día/hora.

## Escenario 2 — Sin empalmes

1. Revisa las sesiones de cualquier combinación.
2. Verifica que no hay dos clases en el mismo día con rangos que se cruzan.

**Esperado**: `SC-001` — 0 empalmes.

## Escenario 3 — Filtros (exclusiones y turno)

1. En **"Preferencias"**, excluye un profesor y elige **"Solo mañana"**.
2. Regresa a **"Horarios"** y genera de nuevo.

**Esperado**: ninguna combinación contiene al profesor excluido ni secciones que
empiecen a partir del mediodía (`SC-002`).

## Escenario 4 — Determinismo

Genera dos veces con la misma selección y filtros.

**Esperado**: el conjunto y orden de combinaciones es idéntico (`SC-005`).

## Escenario 5 — Selección vacía

Quita todas las materias del carrito e intenta generar.

**Esperado**: `400` con un mensaje que pide seleccionar al menos una materia.

## Escenario 6 — Condiciones imposibles

Configura materias cuyas únicas secciones se empalman (o excluye a todos los
profesores de una materia) y genera.

**Esperado**: `200` con `combinations: []` y un `emptyReason` claro y accionable.

## Escenario 7 — Límite

Con una selección que produce muchas combinaciones, solicita con `limit` bajo.

**Esperado**: `returned <= limit`, `total` informa el total y `truncated = true`
cuando hay más.

## Escenario 8 — Errores

| Petición | Esperado |
| --- | --- |
| `POST /api/schedules/generate` sin sesión | `401` |
| `POST /api/schedules/generate` con `limit: 0` | `400` |

Con `curl` (copia el valor de `cg_session` desde DevTools):

```bash
curl -X POST "http://localhost:3000/api/schedules/generate" \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{"limit":10}'
```

## Pruebas automatizadas

```bash
npm run build:shared
npm test --workspace=backend              # unitarias del motor y servicio
npm run test:e2e --workspace=backend      # e2e con PostgreSQL (combinaciones/filtros/vacío)
npm test --workspace=frontend             # componente SchedulesPage
npm run lint --workspace=frontend
npm run build --workspace=frontend
```

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| `400` al generar | Sin materias seleccionadas | Agrega materias en **"Preferencias"** |
| Resultado vacío | Filtros demasiado estrictos | Quita exclusiones o cambia el turno |
| No aparecen secciones | Catálogo sin sesiones | Refresca el catálogo (`POST /api/scraper/refresh`) |
| `401` al generar | Sesión expirada | Vuelve a iniciar sesión |
