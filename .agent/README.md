# `.agent` — Espacio de trabajo del agente

Archivos que el agente usa para trabajar en el proyecto: especificaciones,
planes y notas. La fuente de verdad sigue siendo GitHub; estos archivos son
una copia de trabajo sincronizada.

## Especificaciones de User Stories

| Spec | Historia | Épica | Issue | Estado | Subtareas |
| --- | --- | --- | --- | --- | --- |
| [US-01](./us-01-scraper-horarios.md) | Scraper de horarios con sistema de caché | Épica 1 | [#4](https://github.com/MiguelAm14/course-grid/issues/4) | In progress | 6 |
| [US-02](./us-02-autenticacion-google.md) | Autenticación segura con Google OAuth | Épica 1 | [#5](https://github.com/MiguelAm14/course-grid/issues/5) | Ready | 10 |
| [US-03](./us-03-control-avance-materias.md) | Control visual de avance de materias | Épica 2 | [#7](https://github.com/MiguelAm14/course-grid/issues/7) | Backlog | 2 |
| [US-04](./us-04-filtros-preferencias.md) | Configuración de filtros (Profesores y Horarios) | Épica 2 | [#8](https://github.com/MiguelAm14/course-grid/issues/8) | Backlog | 2 |
| [US-05](./us-05-algoritmo-sin-empalmes.md) | Algoritmo de generación sin empalmes | Épica 2 | [#9](https://github.com/MiguelAm14/course-grid/issues/9) | Backlog | 2 |
| [US-06](./us-06-horarios-favoritos.md) | Guardado de horarios favoritos | Épica 3 | [#11](https://github.com/MiguelAm14/course-grid/issues/11) | Backlog | 2 |

## Épicas

| Épica | Issue | Historias incluidas |
| --- | --- | --- |
| Épica 1: Extracción de Datos y Autenticación | [#3](https://github.com/MiguelAm14/course-grid/issues/3) | US-01, US-02 |
| Épica 2: Preferencias y Motor de Generación de Horarios | [#6](https://github.com/MiguelAm14/course-grid/issues/6) | US-03, US-04, US-05 |
| Épica 3: Gestión de Horarios | [#10](https://github.com/MiguelAm14/course-grid/issues/10) | US-06 |

Project: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)

## Infraestructura de datos

La base de datos es un prerequisito transversal, no una historia de usuario.
Su diseño, convenciones y comandos viven en
[`docs/database.md`](../docs/database.md) y su implementación en
`apps/backend/prisma/`. Cualquier cambio de esquema debe registrarse con una
migración versionada y reflejarse en ese documento.

## Convenciones

- **Un archivo por historia de usuario**, nombrado `us-NN-slug.md`.
- Cada spec conserva el contenido de la US (historia, criterios de aceptación,
  estructura de datos y dependencias) tal como está en el issue.
- **Cada tarea técnica es una subtarea de la US**, con un ID estable
  `US-NN.M` que se puede referenciar en commits, ramas, PRs y comentarios.
- El estado de la US replica las columnas del project: `Backlog`, `Ready`,
  `In progress`, `In review`, `Done`.
- Las subtareas se marcan `[x]` solo cuando están verificadas en el repo.
- Si una subtarea se materializa como sub-issue de GitHub, su título debe
  empezar con el ID, por ejemplo `[US-01.1] Script de scraping en NestJS`.

## Sincronización

Última sincronización con GitHub: **2026-10-25**. Si cambia el contenido de un
issue en GitHub, la spec correspondiente debe actualizarse (y viceversa).
