# Quickstart: Guardado de horarios favoritos

**Feature**: `006-horarios-favoritos` | **Date**: 2026-11-29

Guía para validar la feature de punta a punta. Los detalles están en
[plan.md](./plan.md), [data-model.md](./data-model.md) y
[contracts/](./contracts/).

## Prerrequisitos

- Node.js 20.19+/22.12+/24+, npm 10+.
- Docker Desktop con PostgreSQL 17 (`npm run db:up`).
- Catálogo poblado (US-01), sesión (US-02), preferencias (US-04) y generación (US-05).

## Preparación

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend
npm run build:shared
npm run dev
```

Abre `http://localhost:5173`, inicia sesión, genera horarios en **"Horarios"** y
guarda los que quieras; luego entra a **"Mis Horarios"**.

## Escenario 1 — Guardar una combinación

1. En una combinación generada pulsa **"Guardar"** y dale un nombre.
2. Recarga la aplicación.

**Esperado**: el horario queda guardado y aparece en **"Mis Horarios"** con sus
materias y sesiones.

## Escenario 2 — Duplicado

1. Vuelve a guardar la misma combinación.

**Esperado**: el sistema lo informa y no crea un segundo horario igual.

## Escenario 3 — Listar "Mis Horarios"

1. Guarda dos combinaciones distintas.
2. Abre **"Mis Horarios"**.

**Esperado**: ambas aparecen con sus secciones; si no hay guardados, se ve un estado
vacío con la acción para generar horarios.

## Escenario 4 — Eliminar

1. Elimina un horario guardado.
2. Recarga.

**Esperado**: desaparece de la lista y el resto permanece intacto.

## Escenario 5 — Aislamiento

1. Abre una ventana privada con otra cuenta.
2. Intenta ver o eliminar horarios de la primera cuenta.

**Esperado**: la segunda cuenta no ve ni puede eliminar horarios ajenos (`404`).

## Escenario 6 — Oferta inactiva

1. Guarda un horario.
2. Refresca el catálogo para que una de sus ofertas quede inactiva.
3. Abre **"Mis Horarios"**.

**Esperado**: el horario se muestra con una advertencia en la sección inactiva, sin
romper la vista.

## Escenario 7 — Errores

| Petición | Esperado |
| --- | --- |
| `POST /api/saved-schedules` sin sesión | `401` |
| `POST` con `name` vacío o `offeringIds` vacío | `400` |
| `POST` con un `offeringId` inexistente | `404` |
| `POST` de una combinación ya guardada | `409` |
| `DELETE /api/saved-schedules/<uuid-ajeno>` | `404` |

Con `curl` (copia el valor de `cg_session` desde DevTools):

```bash
curl -X POST "http://localhost:3000/api/saved-schedules" \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Opción A","offeringIds":["<uuid>","<uuid>"]}'

curl "http://localhost:3000/api/saved-schedules" \
  -H "Authorization: Bearer <jwt>"

curl -X DELETE "http://localhost:3000/api/saved-schedules/<id>" \
  -H "Authorization: Bearer <jwt>"
```

## Pruebas automatizadas

```bash
npm run build:shared
npm test --workspace=backend              # unitarias del servicio/controlador
npm run test:e2e --workspace=backend      # e2e con PostgreSQL (CRUD, duplicados, aislamiento)
npm test --workspace=frontend             # componentes SchedulesPage y SavedSchedulesPage
npm run lint --workspace=frontend
npm run build --workspace=frontend
```

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| `409` al guardar | Ya guardaste esa combinación | Usa otra o elimina la anterior |
| `404` al guardar | Alguna oferta ya no existe | Vuelve a generar los horarios |
| `404` al eliminar | El horario no es tuyo o ya se borró | Recarga "Mis Horarios" |
| `401` al guardar | Sesión expirada | Vuelve a iniciar sesión |
