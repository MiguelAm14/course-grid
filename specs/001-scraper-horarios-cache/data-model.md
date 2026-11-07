# Data Model: Scraper de horarios con caché

**Feature**: `001-scraper-horarios-cache` | **Date**: 2026-11-06

El esquema Prisma existente ya modela todas las entidades. Este documento fija el
mapeo desde el contrato del scraper (`CourseOffering`) a la base, las reglas de
validación y las transiciones de estado que implementa la feature.

## Modelo de origen (contrato compartido)

`packages/shared/src/scraper.ts` — `CourseOffering`:

| Campo | Tipo | Origen |
| --- | --- | --- |
| `materia` | `string` | `.c-materia` |
| `profesor` | `string` | `.c-cat` |
| `clave` | `string` | `.c-clave` |
| `seccion` | `string` | `.c-grupo` |
| `horarios` | `CourseSession[]` | columnas de lunes a viernes |
| `creditos` | `number \| null` | siempre `null` (la fuente no lo expone) |
| `ultimaActualizacion` | ISO string | timestamp del scrape |

`CourseSession`:

| Campo | Tipo | Regla |
| --- | --- | --- |
| `dia` | `'Lunes' \| … \| 'Viernes'` | se mapea al enum `Weekday` |
| `horaInicio` | `HH:MM` | `0 <= startMin < endMin <= 1440` |
| `horaFin` | `HH:MM` | igual que arriba |
| `salon` | `string` | no vacío |

## Mapeo a PostgreSQL

| Origen | Destino | Clave / regla |
| --- | --- | --- |
| `ddlPlan` de la petición | `AcademicPlan.code` | `@unique`; `name` queda `null` en el MVP |
| `materia` | `Subject.name` | — |
| `clave` | `Subject.code` | `@@unique([planId, code])` |
| `creditos` | `Subject.credits` | `Int?`, hoy `null` |
| `profesor` | `Professor.name` | `@unique` global |
| `clave + profesor + sección` | `CourseOffering` | `@@unique([subjectId, professorId, section])` |
| — | `CourseOffering.isActive` | `true` al ver la oferta; `false` al desaparecer |
| — | `CourseOffering.firstSeenAt` / `lastSeenAt` | `firstSeenAt` al crear; `lastSeenAt = now` en cada corrida |
| `dia` | `ClassSession.weekday` | `Lunes→MONDAY`, `Martes→TUESDAY`, `Miércoles→WEDNESDAY`, `Jueves→THURSDAY`, `Viernes→FRIDAY` |
| `horaInicio` | `ClassSession.startMin` | minutos desde medianoche (`09:00 → 540`) |
| `horaFin` | `ClassSession.endMin` | minutos desde medianoche (`10:30 → 630`) |
| `salon` | `ClassSession.classroom` | `@@unique([offeringId, weekday, startMin, endMin, classroom])` |
| corrida | `ScrapeRun` | `RUNNING → SUCCESS \| FAILED` |
| petición | `ScrapeRun.triggeredBy` | `MANUAL` o `SCHEDULED` |

### Constraints que la implementación debe respetar

- `CourseOffering @@unique([subjectId, professorId, section])`.
- `ClassSession @@unique([offeringId, weekday, startMin, endMin, classroom])`.
- `Subject @@unique([planId, code])`; `AcademicPlan.code @unique`;
  `Professor.name @unique`.
- `CHECK` de base: `0 <= startMin < endMin <= 1440`.
- `SavedScheduleItem.offeringId` usa `onDelete: Restrict`: **nunca** se borra una
  oferta; solo se desactiva.

## Reglas de normalización y validación

1. **Horas**: aceptar `H:MM` o `HH:MM`; convertir a minutos; rechazar valores no
   numéricos, `endMin <= startMin` o fuera de `[0, 1440]`.
2. **Días**: solo los cinco días del enum; cualquier otro valor descarta la
   sesión.
3. **Salón**: cadena no vacía (se aplica `trim`).
4. **Sesiones inválidas**: se descartan una por una y se registran en el log. Si
   una oferta queda sin sesiones válidas, la oferta se omite.
5. **Deduplicación de entrada**: agrupar por `clave + profesor + sección`; las
   sesiones repetidas se colapsan por `día + inicio + fin + salón`.
6. **Deduplicación de la corrida**: una oferta de origen que se repite no puede
   producir dos escrituras; el mapa de entrada garantiza una sola.
7. **Créditos**: siempre `null` mientras la fuente no los exponga.

## Transiciones de estado

### `ScrapeRun`

```text
                 ┌──────────────┐
   startRun ────▶│   RUNNING    │
                 └──────┬───────┘
                        │
          persistencia OK
                        ▼
                 ┌──────────────┐
                 │   SUCCESS    │  finishedAt, conteos
                 └──────────────┘

   error / vacío / validación
                        ▼
                 ┌──────────────┐
                 │   FAILED     │  finishedAt, errorMessage
                 └──────────────┘
```

- Solo una corrida `RUNNING` por plan a la vez (lock en proceso).
- Al iniciar una corrida se asegura `AcademicPlan` por `code`, de modo que el
  `ScrapeRun` existe antes de consultar el portal y puede registrar fallos
  tempranos.
- Una corrida `RUNNING` con más de 15 min se marca `FAILED`
  (`STALE_RUN_RECOVERED`) antes de iniciar una nueva.
- El código de error se guarda como prefijo de `errorMessage`
  (`CODIGO: mensaje`); no hay columna dedicada en el esquema.
- La última `SUCCESS` define la vigencia del catálogo.

### `CourseOffering`

```text
   no existe ──upsert──▶ activa (isActive = true, lastSeenAt = now)
                              │
        aparece en un scrape  │  desaparece de un scrape no vacío
                              ▼
                        inactiva (isActive = false)
                              │
        vuelve a aparecer ────┘  (se reactiva y actualiza lastSeenAt)
```

- Una corrida fallida **no** cambia `isActive`.
- Un scrape vacío **no** desactiva ofertas.
- Las ofertas inactivas se conservan para `SavedScheduleItem`.

## Semántica de conteos

| Campo | Definición |
| --- | --- |
| `offeringsFound` | Ofertas válidas devueltas por el parser tras normalizar/deduplicar |
| `offeringsNew` | Ofertas que no existían para el plan antes de la corrida |
| `offeringsUpdated` | Ofertas que ya existían y se actualizaron (incluye reactivaciones) |
| `offeringsDeactivated` | Ofertas activas del plan que no aparecieron en la corrida |

## Invariantes de la feature

1. Un plan tiene como máximo una corrida `RUNNING` en cualquier momento.
2. `lastSuccessAt` es el `startedAt` máximo de las corridas `SUCCESS` del plan.
3. Un plan está vencido si `lastSuccessAt` es `null` o
   `now - lastSuccessAt >= SCRAPER_CACHE_TTL_HOURS`.
4. Ninguna oferta se elimina físicamente en esta feature.
5. Las lecturas del catálogo solo devuelven `isActive = true`.
6. Las horas de la API se formatean como `HH:MM`; en la base son minutos.
