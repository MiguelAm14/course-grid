# Especificaciones — Course Grid

Fuente de verdad de las features del MVP en formato **Spec-Driven Development**
(Spec Kit). Cada carpeta contiene la especificación funcional de una historia de
usuario; el plan técnico y las tareas se generan por feature con los comandos de
Spec Kit.

- **Constitución del proyecto**: [`../.specify/memory/constitution.md`](../.specify/memory/constitution.md)
- **Verificación de la integración**: `specify integration status`

## Índice de specs

| Spec | Historia | Issue | Épica | Estado | Spec |
| --- | --- | --- | --- | --- | --- |
| US-01 | Scraper de horarios con caché | [#4](https://github.com/MiguelAm14/course-grid/issues/4) | 1 | Done | [001-scraper-horarios-cache](./001-scraper-horarios-cache/spec.md) |
| US-02 | Autenticación con Google OAuth | [#5](https://github.com/MiguelAm14/course-grid/issues/5) | 1 | Done | [002-autenticacion-google](./002-autenticacion-google/spec.md) |
| US-03 | Control visual de avance de materias | [#7](https://github.com/MiguelAm14/course-grid/issues/7) | 2 | Done | [003-control-avance-materias](./003-control-avance-materias/spec.md) |
| US-04 | Filtros y preferencias de horario | [#8](https://github.com/MiguelAm14/course-grid/issues/8) | 2 | Done | [004-filtros-preferencias](./004-filtros-preferencias/spec.md) |
| US-05 | Algoritmo de generación sin empalmes | [#9](https://github.com/MiguelAm14/course-grid/issues/9) | 2 | Done | [005-algoritmo-sin-empalmes](./005-algoritmo-sin-empalmes/spec.md) |
| US-06 | Guardado de horarios favoritos | [#11](https://github.com/MiguelAm14/course-grid/issues/11) | 3 | Done | [006-horarios-favoritos](./006-horarios-favoritos/spec.md) |
| UX-01 | Refinamiento de la experiencia de usuario (post-MVP) | [#52](https://github.com/MiguelAm14/course-grid/issues/52) | 4 | Done | [007-refinamiento-ux](./007-refinamiento-ux/spec.md) |
| FO-01 | Filtros de opciones de horario (post-MVP) | [#83](https://github.com/MiguelAm14/course-grid/issues/83) | 5 | Done | [008-filtros-horarios](./008-filtros-horarios/spec.md) |
| DE-01 | Despliegue en la nube con plan gratuito (post-MVP) | — | — | Approved | [009-despliegue-nube](./009-despliegue-nube/spec.md) |
| CA-01 | Elegir carrera (post-MVP) | — | — | In progress | [010-elegir-carrera](./010-elegir-carrera/spec.md) |
| GU-01 | Modo invitado (post-MVP) | — | — | In progress | [011-modo-invitado](./011-modo-invitado/spec.md) |

## Épicas

| Épica | Issue | Historias incluidas |
| --- | --- | --- |
| Épica 1 — Extracción de Datos y Autenticación | [#3](https://github.com/MiguelAm14/course-grid/issues/3) | US-01, US-02 |
| Épica 2 — Preferencias y Motor de Generación de Horarios | [#6](https://github.com/MiguelAm14/course-grid/issues/6) | US-03, US-04, US-05 |
| Épica 3 — Gestión de Horarios | [#10](https://github.com/MiguelAm14/course-grid/issues/10) | US-06 |
| Épica 4 — Refinamiento de la experiencia de usuario | [#52](https://github.com/MiguelAm14/course-grid/issues/52) | UX-01 (historias UX-1…UX-6: [#53](https://github.com/MiguelAm14/course-grid/issues/53)–[#58](https://github.com/MiguelAm14/course-grid/issues/58)) |
| Épica 5 — Filtros de opciones de horario | [#83](https://github.com/MiguelAm14/course-grid/issues/83) | FO-01 (historias 1–6 de la spec 008; PRs #75–#82) |

Project: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)

## Infraestructura de datos

La base de datos es un prerequisito transversal, no una historia de usuario. Su
diseño, convenciones y comandos viven en [`../docs/database.md`](../docs/database.md)
y su implementación en `apps/backend/prisma/`. Cualquier cambio de esquema debe
registrarse con una migración versionada y reflejarse en ese documento.

## Convenciones

- **Una carpeta por feature**: `specs/NNN-slug/spec.md`, con numeración secuencial
  de tres dígitos.
- Cada spec conserva el ID heredado (`US-NN`) y enlaza su issue de GitHub como
  trazabilidad.
- **Cada tarea técnica es una subtarea de la historia**, con un ID estable
  `US-NN.M` que se puede referenciar en commits, ramas, PRs y comentarios. La
  tabla de subtareas heredadas se mantiene al final de cada spec hasta que
  `/speckit-tasks` genere el desglose definitivo.
- El estado de la spec replica las columnas del project: `Draft` (Backlog),
  `Ready`, `In Progress`, `In Review`, `Done`.
- Las subtareas se marcan completadas solo cuando están verificadas en el repo.
- Si una subtarea se materializa como sub-issue de GitHub, su título debe empezar
  con el ID, por ejemplo `[US-01.1] Script de scraping en NestJS`.

## Flujo de trabajo

Los comandos se ejecutan en el chat de Claude Code, no en la terminal:

```text
/speckit-constitution   # una vez por proyecto (ya generada)
/speckit-specify        # nueva feature → specs/NNN-slug/spec.md
/speckit-clarify        # opcional: resolver ambigüedades
/speckit-plan           # plan técnico de la feature
/speckit-tasks          # desglose de tareas
/speckit-analyze        # opcional: consistencia entre artefactos
/speckit-implement      # implementación
/speckit-converge       # detectar trabajo restante
```

El directorio activo se guarda en `.specify/feature.json`. Para trabajar una
spec existente, apunta ese archivo a su carpeta antes de ejecutar el plan.

## Sincronización

Última migración desde `.agent`: **2026-11-06**. El contenido de los issues de
GitHub sigue siendo la referencia externa; si un issue cambia, la spec
correspondiente debe actualizarse (y viceversa).
