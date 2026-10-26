---
id: US-03
titulo: Control visual de avance de materias
epica: "Épica 2: Preferencias y Motor de Generación de Horarios"
epica_issue: 6
issue: 7
estado: Backlog
url: https://github.com/MiguelAm14/course-grid/issues/7
sincronizado: 2026-10-25
---

# US-03 · Control visual de avance de materias

## Historia de usuario

> **Como** alumno, **quiero** marcar qué materias ya he acreditado para llevar mi
> propio control visual al momento de planear mi próximo semestre.

## Criterios de aceptación

- [ ] El usuario debe poder visualizar una lista o retícula genérica de materias
- [ ] El usuario debe poder hacer check en las materias aprobadas
- [ ] Las materias seleccionadas deben guardarse y persistir en la sesión del usuario

## Subtareas técnicas

- [ ] **US-03.1** Crear los componentes de interfaz en React con TypeScript para renderizar el listado
- [ ] **US-03.2** Desarrollar un endpoint en NestJS para actualizar el arreglo de materias aprobadas en el documento/registro del usuario
