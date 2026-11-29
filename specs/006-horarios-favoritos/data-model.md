# Data Model: Guardado de horarios favoritos

**Feature**: `006-horarios-favoritos` | **Date**: 2026-11-29

La feature no cambia el esquema: escribe en `SavedSchedule` y `SavedScheduleItem` y
lee `CourseOffering`, `ClassSession`, `Subject` y `Professor`.

## Entidades persistidas (sin cambios)

### `SavedSchedule`

```prisma
model SavedSchedule {
  id        String   @id @default(uuid()) @db.Uuid
  userId    String   @db.Uuid
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  user  User                @relation(fields: [userId], references: [id], onDelete: Cascade)
  items SavedScheduleItem[]

  @@index([userId, createdAt])
}
```

Un horario guardado pertenece a un único usuario.

### `SavedScheduleItem`

```prisma
model SavedScheduleItem {
  savedScheduleId String @db.Uuid
  offeringId      String @db.Uuid

  savedSchedule SavedSchedule  @relation(fields: [savedScheduleId], references: [id], onDelete: Cascade)
  offering      CourseOffering @relation(fields: [offeringId], references: [id], onDelete: Restrict)

  @@id([savedScheduleId, offeringId])
  @@index([offeringId])
}
```

La clave primaria compuesta impide repetir una oferta dentro del mismo horario. La
FK `onDelete: Restrict` conserva la oferta referenciada (soft delete del catálogo).

## Entidad derivada (lectura, no persistida)

### `SavedScheduleSection`

| Campo | Origen |
| --- | --- |
| `offeringId` | `CourseOffering.id` |
| `subjectId` | `Subject.id` |
| `clave` | `Subject.code` |
| `materia` | `Subject.name` |
| `seccion` | `CourseOffering.section` |
| `profesor` | `Professor.name` |
| `horarios[]` | `ClassSession` formateada (`dia`, `horaInicio`, `horaFin`, `salon`) |
| `isActive` | `CourseOffering.isActive` |

### `SavedScheduleResponse`

| Campo | Significado |
| --- | --- |
| `id` | `SavedSchedule.id` |
| `name` | `SavedSchedule.name` |
| `createdAt` | ISO 8601 |
| `sections[]` | `SavedScheduleSection` reconstruidas desde el catálogo |

## Flujo

```text
1. POST /saved-schedules  { name, offeringIds }
   ├─ name no vacío → 400 si no
   ├─ offeringIds no vacío → 400 si no
   ├─ todas las ofertas existen → 404 si falta alguna
   ├─ si ya existe un horario del usuario con el MISMO conjunto → 409
   └─ transacción: crea SavedSchedule + SavedScheduleItem[] → 201

2. GET /saved-schedules
   └─ horarios del usuario, ordenados por createdAt desc
   └─ reconstruye sections con isActive = CourseOffering.isActive

3. DELETE /saved-schedules/:id
   ├─ deleteMany({ id, userId }) → 404 si no existe/propio
   └─ 204 (items en cascada)
```

## Duplicados

Dos horarios son duplicados si el conjunto de `offeringId` es idéntico (el orden no
importa). La comparación usa los `offeringId` ordenados de los horarios existentes
del usuario.

## Invariantes

1. Un horario guardado pertenece a un único usuario.
2. Un horario guardado no repite la misma oferta (clave compuesta).
3. Las ofertas referenciadas se conservan aunque queden inactivas (`onDelete: Restrict`).
4. El `userId` de toda operación proviene del token verificado, nunca del cliente.
5. Ver/eliminar un horario ajeno devuelve `404`.
6. Guardar el mismo conjunto de ofertas para el mismo usuario devuelve `409`.
7. Las secciones se reconstruyen desde el catálogo actual; `isActive` refleja su estado.

## Validación

| Situación | Resultado |
| --- | --- |
| Sin sesión / token inválido | `401` |
| `name` vacío o `offeringIds` vacío | `400` |
| Algún `offeringId` no existe | `404` |
| Combinación ya guardada | `409` |
| Horario inexistente o ajeno | `404` |
| `id` no UUID | `400` (validación del pipe) |

## Relación con historias futuras

- US-06 es la última historia del MVP; `SavedSchedule` no se consume en ninguna otra
  feature.
