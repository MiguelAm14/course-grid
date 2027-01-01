# Constitución de Course Grid

## Core Principles

### I. TypeScript estricto y contratos compartidos

- Todo el código de la aplicación se escribe en **TypeScript estricto** (`strict: true`). No se permiten `any` implícitos ni supresiones de tipos sin justificación en el mismo cambio.
- Los contratos de la API (interfaces, DTOs, enums y tipos de Request/Response) viven en **`packages/shared`** y son la única fuente de verdad entre backend y frontend.
- Está prohibido duplicar tipos de contrato en `apps/backend` o `apps/frontend`. Si un contrato cambia, se actualiza primero en `packages/shared` y se compila antes de tocar los consumidores.
- Los nombres de modelos, campos, tipos y código se escriben en **inglés**; los valores almacenados y visibles para el usuario pueden estar en **español** (incluyendo acentos y `ñ`).

### II. Límites claros del monorepo

- `apps/backend` (NestJS) y `apps/frontend` (React + Vite) **no se importan entre sí**. Se comunican exclusivamente por HTTP usando los contratos de `packages/shared`.
- La lógica de negocio (scraper, motor de horarios, autenticación) vive en el backend. El frontend no replica reglas de negocio ni accede a la base de datos.
- El acceso a datos está encapsulado en el backend (Prisma). Ningún otro workspace conoce el esquema de persistencia.
- Cada workspace debe poder compilar, lintar y testear de forma independiente.

### III. Alcance por specs y simplicidad (YAGNI)

- El alcance lo definen las specs aprobadas en `specs/`. El MVP son las seis historias US-01…US-06; cualquier funcionalidad que no esté en una spec aprobada se considera **out of scope**.
- Una fase posterior al MVP solo se abre si se cumplen dos condiciones: (a) una **decisión explícita del responsable del producto** y (b) una **spec propia** en `specs/NNN-*/`, registrada en `specs/README.md`, que declare su alcance y lo que queda fuera. Si falta cualquiera de las dos, no se implementa.
- Las reglas de negocio que ninguna spec aprobada especifica (límite de créditos, validación de prerrequisitos, cadenas de materias) **no se implementan** en ninguna fase. La retícula de avance es puramente visual.
- Si una fase se declara limitada a un workspace (por ejemplo, "solo frontend"), sus cambios se quedan en ese workspace. Cualquier cambio en otro workspace (backend, contratos de `packages/shared`, esquema de datos) debe estar previsto en la spec y justificarse en el *Complexity Tracking* del plan.
- Se prefieren soluciones simples, reversibles y con la menor cantidad de dependencias posible. Toda complejidad adicional debe justificarse en el plan técnico.
- Prohibido agregar capas, abstracciones o patrones "por si acaso". Si no resuelve un requisito actual, no entra.

### IV. Datos versionados y trazables

- Todo cambio en `apps/backend/prisma/schema.prisma` requiere una **migración versionada** en `apps/backend/prisma/migrations/`. No se modifica la base de datos "a mano".
- No se editan migraciones ya aplicadas salvo que se requiera SQL manual que Prisma no puede expresar (por ejemplo, constraints `CHECK`); el motivo se documenta en la migración.
- El mismo cambio que altera el esquema debe actualizar **`docs/database.md`**.
- El catálogo usa **soft delete** (`CourseOffering.isActive` + `lastSeenAt`): las ofertas que desaparecen del portal no se borran, y los horarios guardados pueden seguir consultándolas con advertencia.
- Los horarios se normalizan a minutos desde medianoche (`startMin`, `endMin`) y se validan con las restricciones de la base de datos. La API mantiene las etiquetas de día en español y la persistencia las mapea al enum en inglés.

### V. Verificación antes de cerrar

- Una tarea se marca como completada **solo cuando está verificada en el repositorio**, no cuando el código "parece listo".
- Antes de cerrar un cambio se ejecutan, en los workspaces afectados: `lint`, tests (`vitest`) y `build`.
- En cambios de base de datos se ejecutan además `prisma format`, `prisma validate`, `prisma generate` y la migración, y `db:status` debe quedar limpio.
- La integración continua (`.github/workflows/ci.yml`) debe quedar en verde. Un PR no se mergea con checks rojos.
- Los tests deben cubrir el comportamiento descrito en los requisitos funcionales de la spec, especialmente el motor de empalmes y el contrato del scraper.

## Restricciones técnicas

- **Runtime**: Node.js 20.19+, 22.12+ o 24+ (requisito de Prisma 7); npm 10+.
- **Base de datos**: PostgreSQL 17 vía Docker Compose; Prisma ORM 7 con `@prisma/adapter-pg`. El proyecto está fijado a Prisma 7: no se instala `prisma@latest`.
- **Backend**: NestJS 12. **Frontend**: React 19 + Vite 8. **Testing**: Vitest.
- **Autenticación**: Google OAuth 2.0 con JWT para la comunicación con el backend. No se almacenan contraseñas ni se implementa registro manual. El modo invitado (spec 011) usa una sesión anónima con el mismo JWT, sin contraseña, sin registro y sin datos personales; no es otro proveedor de identidad.
- **Formato**: Prettier (`singleQuote`, `trailingComma: all`) y ESLint en cada workspace. El código generado por Prisma está excluido del lint.

## Flujo de desarrollo y calidad

- **Trunk-based development**: ramas cortas creadas desde `main`, PRs pequeños y frecuentes. Los cambios grandes se dividen en tareas técnicas manejables.
- **Conventional Commits** en español o inglés, con alcance cuando aplique: `feat(scraper): ...`, `fix(auth): ...`, `docs(db): ...`, `chore(ci): ...`, `test(engine): ...`.
- **Spec-driven development**: la fuente de verdad de cada feature es `specs/NNN-*/spec.md`. Los IDs `US-NN.M` se conservan para trazabilidad con los issues, ramas, commits y el GitHub Project.
- Todo PR debe referenciar la spec o el issue correspondiente y mantener la trazabilidad en `specs/README.md`.
- La documentación transversal (base de datos, scraper) vive en `docs/`. Los README de cada workspace describen solo su propio funcionamiento.

## Governance

- Esta constitución **prevalece** sobre cualquier otra práctica o preferencia. Si una decisión de implementación la contradice, se rechaza o se enmienda la constitución primero.
- La verificación de cumplimiento es obligatoria en `/speckit-plan` (sección *Constitution Check*) y en `/speckit-analyze`. Cualquier violación debe justificarse en *Complexity Tracking* o resolverse antes de implementar.
- En una fase posterior al MVP, el *Constitution Check* verifica además que la spec esté registrada en `specs/README.md` y que todo cambio fuera del workspace declarado esté previsto en la spec (Principio III).
- Las enmiendas requieren un PR que explique el motivo, actualice la versión y registre la fecha. El versionado sigue SemVer: **MAJOR** para cambios incompatibles de principios, **MINOR** para nuevos principios o secciones, **PATCH** para aclaraciones.
- Toda revisión de código debe verificar el cumplimiento de los cinco principios. La complejidad agregada sin justificación es motivo de rechazo.
- La guía operativa del día a día vive en `README.md`, `docs/database.md` y `docs/web-scraper.md`.

**Version**: 1.1.1 | **Ratified**: 2026-11-06 | **Last Amended**: 2026-12-31
