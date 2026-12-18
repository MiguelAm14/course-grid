# Tipos compartidos: cambios en `@course-grid/shared`

**Feature**: [spec.md](../spec.md) | **Plan**: [plan.md](../plan.md)

Esta fase agrega **un solo tipo** al paquete compartido. Todos los demás contratos
se consumen sin cambios.

## Nuevo: `RenameScheduleRequest`

Archivo: `packages/shared/src/saved-schedules.ts` (junto a `SaveScheduleRequest`).

```ts
/** Cuerpo de `PATCH /api/saved-schedules/:id`. */
export interface RenameScheduleRequest {
  name: string;
}
```

- Respuesta: `SavedScheduleResponse` (sin cambios).
- Reglas: [openapi.yaml](./openapi.yaml) y [data-model.md](../data-model.md).
- Orden de trabajo (Principio I): agregar el tipo, ejecutar `npm run build:shared`
  y después tocar el backend y el frontend.

## Contratos existentes que usa la fase (sin cambios)

| Contrato | Uso nuevo en la interfaz |
| --- | --- |
| `CatalogPlanSummary.lastSuccessAt` | Inicio: «Oferta del portal actualizada…» (FR-012). |
| `SubjectSearchResponse` / `SubjectSearchResult` (`creditos`, `profesores`) | Buscador y sugerencias de Materias; total de profesores por materia. |
| `ProgressResponse` / `ProgressSubject` (`approved`, `creditos`) | Conteos, créditos, ocultar aprobadas, paso 1 de Inicio. |
| `PreferencesResponse` (`selectedSubjects`, `exclusions`, `shift`) | Contador de Materias, «Profesores: N de M», paso 2 de Inicio. |
| `ScheduleGenerationResponse` (`total`, `returned`, `truncated`, `emptyReason`) | «Opción N de M», tira de miniaturas, estados vacíos. |
| `ScheduleCombination` / `ScheduleSection` (`horarios`) | Calendario, barras, datos clave, nombre automático. |
| `SavedScheduleResponse` / `SavedScheduleSection` (`isActive`) | Guardados, contador, marca «Guardado», alerta de Inicio y de tarjetas. |
| `CourseSession` (`dia`, `horaInicio`, `horaFin`, `salon`) | Conversión a minutos y días en `lib/schedule-view.ts`. |
