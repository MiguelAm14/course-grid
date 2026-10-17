---
id: US-05
titulo: Algoritmo de generación sin empalmes
epica: "Épica 2: Preferencias y Motor de Generación de Horarios"
epica_issue: 6
issue: 9
estado: Backlog
url: https://github.com/MiguelAm14/course-grid/issues/9
sincronizado: 2026-10-17
---

# US-05 · Algoritmo de generación sin empalmes

## Historia de usuario

> **Como** alumno, **quiero** que el sistema me devuelva múltiples opciones de
> horarios válidos basados en mis selecciones para elegir la combinación que más
> me convenga.

## Criterios de aceptación

- [ ] El sistema solo debe devolver combinaciones donde ninguna clase se cruce en día y hora
- [ ] El sistema debe aplicar los filtros de profesores y turnos configurados por el usuario
- [ ] Si no hay combinaciones posibles, la interfaz debe mostrar un mensaje claro explicando que las condiciones son demasiado estrictas

## Subtareas técnicas

- [ ] **US-05.1** Desarrollar la lógica del algoritmo de combinatoria en NestJS (este es el núcleo del proyecto)
- [ ] **US-05.2** Normalizar el formato de horas extraído del scraper a un formato matemático (ej. bloques de 30 minutos o matrices) para facilitar la validación de empalmes
