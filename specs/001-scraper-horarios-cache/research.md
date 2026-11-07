# Research: Scraper de horarios con caché

**Feature**: `001-scraper-horarios-cache` | **Date**: 2026-11-06

Decisiones técnicas para completar US-01 sin cambiar el esquema de base de datos.
Cada decisión incluye la alternativa evaluada y el motivo del descarte.

## R1. Metadato de caché y TTL

- **Decision**: la vigencia del catálogo se deriva de la corrida más reciente con
  `ScrapeStatus.SUCCESS` para el plan (`ScrapeRun.startedAt`). El TTL por defecto
  es **24 h** y se configura con `SCRAPER_CACHE_TTL_HOURS`. Un plan está vencido si
  nunca tuvo éxito o si `now - lastSuccessAt >= TTL`.
- **Rationale**: `ScrapeRun` ya existe, es auditable y evita una tabla de estado
  adicional. No hace falta un campo `lastScrapedAt` en `AcademicPlan`.
- **Alternatives considered**:
  - Campo `lastScrapedAt` en `AcademicPlan`: duplica información y se
    desincroniza si una corrida falla.
  - Caché en memoria: se pierde al reiniciar y no es compartida.

## R2. Refresco automático cada 24 h

- **Decision**: `@nestjs/schedule` con `@Cron(CronExpression.EVERY_HOUR)`. El job
  consulta los planes conocidos (`AcademicPlan`), filtra los vencidos y ejecuta el
  refresco con `triggeredBy = SCHEDULED`. Se desactiva con
  `SCRAPER_REFRESH_ENABLED=false`.
- **Rationale**: es el mecanismo oficial de Nest, testeable con relojes falsos y
  sin infraestructura extra. Revisar cada hora acota el error del TTL a ≤ 1 h.
- **Alternatives considered**:
  - `setInterval` en `onModuleInit`: sin integración con el ciclo de vida ni con
    los tests; difícil de apagar en e2e.
  - Cron del sistema operativo / GitHub Actions: agrega infraestructura y no
    conoce los planes de la base.
  - Refresco perezoso al leer el catálogo: haría lentas las lecturas.
- **Bootstrap**: si aún no hay planes persistidos, el job no hace nada y registra
  un `debug`. El primer refresco manual crea el plan.

## R3. Concurrencia y recuperación de corridas huérfanas

- **Decision**: un `Set<string>` en `ScraperRefreshService` con los códigos de
  plan en curso. Si llega otro refresco para el mismo plan, se responde
  `409 Conflict` sin iniciar trabajo. Al arrancar una corrida se marcan como
  `FAILED` las corridas `RUNNING` del plan con más de 15 min
  (`SCRAPER_STALE_RUN_MINUTES`).
- **Rationale**: el MVP corre una sola instancia; un lock en proceso es suficiente
  y no requiere tabla de locks. La limpieza evita que un crash deje el plan
  bloqueado para siempre.
- **Alternatives considered**:
  - `pg_advisory_lock`: correcto para múltiples instancias, pero agrega SQL crudo
    y complejidad no justificada hoy.
  - Lock con constraint único parcial: Prisma no expresa índices parciales; la
    migración manual no se justifica.

## R4. Transacción de persistencia y conteos

- **Decision**: una transacción interactiva de Prisma por plan
  (`timeout: 30_000`, `maxWait: 5_000`) que:
  1. asegura el `AcademicPlan` por `code` (se crea al iniciar la corrida para
     poder registrar `ScrapeRun.planId`, y el upsert dentro de la transacción es
     idempotente);
  2. hace upsert de `Subject` por `(planId, code)` y de `Professor` por `name`;
  3. hace upsert de `CourseOffering` por `(subjectId, professorId, section)`
     actualizando `isActive = true` y `lastSeenAt = now`;
  4. reemplaza las `ClassSession` de cada oferta;
  5. desactiva las ofertas del plan que no aparecieron en la corrida.
- **Rationale**: todo o nada; un fallo a mitad no deja el catálogo parcialmente
  actualizado. Los conteos se calculan comparando existencia previa:
  `offeringsNew` = oferta nueva, `offeringsUpdated` = oferta existente,
  `offeringsDeactivated` = updateMany de ausentes.
- **Alternatives considered**:
  - Upserts sueltos sin transacción: deja estados parciales ante error.
  - `createMany` + `deleteMany`: pierde IDs de ofertas referenciadas por horarios
    guardados y rompe `SavedScheduleItem`.

## R5. Reemplazo de sesiones

- **Decision**: dentro de la transacción, `deleteMany` de las sesiones de la
  oferta y `createMany` con las sesiones normalizadas de la corrida.
- **Rationale**: el conjunto de sesiones es pequeño (≤ 5 por oferta) y el
  reemplazo total elimina casos de aulas/horas cambiadas sin lógica de diff.
- **Alternatives considered**:
  - Diff por sesión: más código y más casos borde, sin beneficio medible.
  - `upsert` por la clave única de sesión: deja sesiones viejas si cambia el aula.

## R6. Protección contra un scrape vacío

- **Decision**: si el parser devuelve **cero ofertas**, la corrida se marca
  `FAILED` con `EMPTY_RESULT` y **no** se desactiva ninguna oferta existente.
- **Rationale**: un cambio de HTML o una caída del portal no debe vaciar el
  catálogo del que dependen los horarios guardados.
- **Alternatives considered**:
  - Tratar cero ofertas como éxito: desactivaría todo el plan y rompería la app.
  - Desactivar solo cuando hay ≥ 1 oferta pero menos que la corrida anterior:
    también es riesgoso; se prefiere conservar y alertar.

## R7. Reintentos y clasificación de errores

- **Decision**: helper `withRetry` con 3 intentos por defecto
  (`SCRAPER_RETRY_ATTEMPTS`), backoff exponencial 300 ms → 900 ms con jitter
  acotado. Reintenta timeouts, errores de red, HTTP 429 y 5xx. No reintenta 4xx ni
  errores de parseo/validación. Los errores se clasifican en `ScrapeError`:
  `PORTAL_UNAVAILABLE`, `EMPTY_RESULT`, `PARSE_FAILED`, `PERSISTENCE_FAILED`,
  `ALREADY_RUNNING`, `STALE_RUN_RECOVERED`, `INTERNAL_ERROR`.
- **Rationale**: el portal institucional es inestable; reintentar sin dependencias
  nuevas mantiene el transporte simple y testeable.
- **Alternatives considered**:
  - `axios-retry`: dependencia extra para una política que cabe en ~40 líneas.
  - Reintentar cualquier error: repetiría 400/404 y multiplicaría la carga.

## R8. Normalización de horas, días y deduplicación

- **Decision**: función pura en `catalog-mapper.ts`:
  - `HH:MM` → minutos desde medianoche;
  - `Lunes…Viernes` → `Weekday.MONDAY…FRIDAY`;
  - validación `0 <= startMin < endMin <= 1440` y salón no vacío;
  - descarte de sesiones inválidas con log y conteo;
  - deduplicación de ofertas por `clave + profesor + sección` y de sesiones por
    `día + inicio + fin + salón`.
- **Rationale**: el parser ya agrupa por `clave + sección`, pero el contrato de la
  base exige la identidad completa. La validación evita violar el `CHECK` de la
  base y mantiene el motor de horarios libre de datos corruptos.
- **Alternatives considered**:
  - Persistir y confiar en que la base rechace: perdería la corrida entera por una
    fila mala.
  - Rechazar la oferta completa si una sesión es inválida: se pierden clases
    válidas; se descarta solo la sesión y, si la oferta queda sin sesiones, se
    omite.

## R9. Protección del refresco manual

- **Decision**: `ScraperAdminGuard` compara un bearer token
  (`Authorization: Bearer <token>`) con `SCRAPER_ADMIN_TOKEN` usando
  `crypto.timingSafeEqual`. Si la variable no está configurada, responde `503`
  (fail closed). Sin token o con token inválido, `401`.
- **Rationale**: protege el endpoint antes de que exista US-02.9 sin arrastrar
  toda la infraestructura de JWT/Passport. El guard se reemplaza por
  `JwtAuthGuard` cuando aterrice la autenticación.
- **Alternatives considered**:
  - Dejar el endpoint abierto: viola FR-005 y expone el portal.
  - Implementar JWT ahora: duplica el alcance de US-02 y mezcla features.

## R10. Contrato de lectura del catálogo

- **Decision**:
  - `GET /api/catalog/plans` → planes con conteos y último éxito;
  - `GET /api/catalog/offerings?plan=<code>` → ofertas **activas** del plan, con
    materia, clave, créditos, profesor, sección y sesiones en `HH:MM`, ordenadas
    por `clave`, `sección` y día;
  - sin paginación en el MVP (≈40 ofertas por plan).
- **Rationale**: es la forma que necesitan US-03, US-04 y US-05 sin acoplarse a
  Prisma. El formato `HH:MM` es el que ya usa el contrato compartido.
- **Alternatives considered**:
  - Devolver el modelo Prisma: filtra la base al frontend y rompe el principio II.
  - Paginar desde el inicio: complejidad sin volumen que la justifique.

## R11. Estrategia de pruebas

- **Decision**:
  - **Unitarias** (`npm test`, sin base): mapper, `withRetry`, `ScrapeRunService`
    y `CatalogPersistenceService` con Prisma mockeado, guard, scheduler y
    `CatalogService`.
  - **e2e** (`npm run test:e2e`, con PostgreSQL): persistencia real, idempotencia,
    soft delete, scrape vacío, auth del refresh, 409 y estado de corridas.
  - El cliente del portal se sustituye por un doble en e2e; nunca se llama al
    sitio real en CI.
- **Rationale**: separa pruebas rápidas de las que requieren base y evita que un
  fallo de red externo rompa el pipeline.
- **Alternatives considered**:
  - Todo con base real: tests unitarios lentos y frágiles.
  - Todo mockeado: no se valida el SQL transaccional ni los constraints.

## R12. Logging y observabilidad

- **Decision**: `Logger` de Nest con contexto `Scraper`; se registra `runId`,
  `plan`, `triggeredBy`, duración, conteos y código de error. `ScrapeRun` es la
  bitácora durable y la fuente del endpoint de estado. Sin métricas ni tracing.
- **Rationale**: suficiente para diagnosticar el MVP y consistente con
  "observabilidad simple" de la constitución.
- **Alternatives considered**: OpenTelemetry/Pino: infraestructura que el MVP no
  necesita.

## R13. Sin migración de esquema

- **Decision**: no se modifica `schema.prisma`. Se confirma que
  `AcademicPlan`, `Subject`, `Professor`, `CourseOffering`, `ClassSession` y
  `ScrapeRun` (con `ScrapeStatus`, `ScrapeTrigger`, conteos y `errorMessage`)
  cubren todos los requisitos.
- **Rationale**: el esquema se diseñó en US-01.2 justamente para esta fase; una
  migración vacía solo agrega ruido.
- **Alternatives considered**: agregar índices extra: los existentes
  (`[planId, status, startedAt]`, `[subjectId, isActive]`, `[professorId]`) son
  suficientes para el volumen del MVP.

## R14. Compatibilidad del endpoint existente

- **Decision**: se conserva el nombre del campo `ddlPlan` en
  `POST /api/scraper/refresh` y se agrega `force?: boolean`. La respuesta cambia
  de `CourseOffering[]` a `ScrapeRunSummary`; los consumidores actuales solo lo
  usan manualmente, así que el cambio es aceptable y se documenta.
- **Rationale**: evitar un rename innecesario del contrato con el portal y
  mantener el cliente de pruebas existente.
- **Alternatives considered**: renombrar a `plan`: rompe el contrato sin aportar
  valor; se puede aliasar en el DTO si más adelante se necesita.

## R15. Persistencia del código de error sin migración

- **Decision**: `ScrapeRun` no tiene columna `errorCode`. El código se serializa
  como prefijo legible en `errorMessage` (`EMPTY_RESULT: El portal no devolvió…`)
  y se parsea al construir la respuesta de estado.
- **Rationale**: evita una migración por un dato derivable y mantiene el mensaje
  legible en la base y en los logs. El contrato HTTP sigue exponiendo
  `errorCode` por separado.
- **Alternatives considered**:
  - Agregar una columna `errorCode`: más limpio para filtrar por código, pero
    innecesario para el MVP; puede hacerse en US-03 si aparece esa necesidad.
  - Guardar JSON en `errorMessage`: menos legible en consultas manuales.
