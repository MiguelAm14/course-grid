---
id: US-04
titulo: Configuración de filtros (Profesores y Horarios)
epica: "Épica 2: Preferencias y Motor de Generación de Horarios"
epica_issue: 6
issue: 8
estado: Backlog
url: https://github.com/MiguelAm14/course-grid/issues/8
sincronizado: 2026-10-25
---

# US-04 · Configuración de filtros (Profesores y Horarios)

## Historia de usuario

> **Como** alumno, **quiero** elegir las materias que deseo cursar e indicar mis
> preferencias de profesores u horarios para acotar los resultados del sistema.

## Criterios de aceptación

- [ ] El usuario debe poder buscar y agregar materias a su "carrito" del próximo semestre
- [ ] Por cada materia, debe existir la opción de seleccionar/descartar profesores específicos
- [ ] Debe existir un selector general para indicar preferencia de turno (ej. solo mañanas, solo tardes)

## Subtareas técnicas

- [ ] **US-04.1** Manejar el estado del formulario complejo en React (puedes usar React Hook Form o Zustand)
- [ ] **US-04.2** Definir interfaces estrictas en TS para el payload que se enviará al backend con los filtros
