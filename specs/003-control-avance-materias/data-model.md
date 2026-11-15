# Data Model: Control visual de avance de materias

**Feature**: `003-control-avance-materias` | **Date**: 2026-11-15

La feature no cambia el esquema: reutiliza `Subject`, `User` y `ApprovedSubject`,
creadas en la migración inicial. Este documento fija las reglas de lectura y
escritura y las invariantes.

## Entidades

### `ApprovedSubject` (persistida, sin cambios)

```prisma
model ApprovedSubject {
  userId     String   @db.Uuid
  subjectId  String   @db.Uuid
  approvedAt DateTime @default(now())

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  subject Subject @relation(fields: [subjectId], references: [id], onDelete: Cascade)

  @@id([userId, subjectId])
}
```

| Campo | Tipo | Regla |
| --- | --- | --- |
| `userId` | `uuid` | Identidad del usuario (del JWT). |
| `subjectId` | `uuid` | Materia del catálogo marcada como aprobada. |
| `approvedAt` | `timestamptz` | Momento en que se marcó (informativo). |

La clave primaria compuesta `(userId, subjectId)` garantiza a nivel de base que un
usuario no tenga duplicada una materia aprobada.

### Lectura (derivada, no persistida)

`ProgressSubject` es la proyección que devuelve `GET /progress/subjects`:

| Campo | Origen |
| --- | --- |
| `subjectId` | `Subject.id` |
| `clave` | `Subject.code` |
| `materia` | `Subject.name` |
| `creditos` | `Subject.credits` (puede ser `null`) |
| `approved` | `true` si existe `ApprovedSubject(userId, subjectId)` |

## Flujo

```text
1. GET /progress/subjects?plan=a
   └─ Subject.findMany({ where: { plan: { code: 'a' } } })
   └─ ApprovedSubject.findMany({ where: { userId: <jwt.sub> } })
   └─ proyecta ProgressSubject[] con approved = subjectId ∈ aprobados

2. PUT /progress/subjects/:subjectId/approval  { approved: true }
   ├─ valida que el Subject exista → 404
   ├─ upsert ApprovedSubject(userId, subjectId)   → idempotente
   └─ { subjectId, approved: true }

3. PUT /progress/subjects/:subjectId/approval  { approved: false }
   ├─ valida que el Subject exista → 404
   ├─ deleteMany ApprovedSubject(userId, subjectId) → idempotente
   └─ { subjectId, approved: false }
```

## Transiciones de estado

```text
   sin registro ──approved:true──▶ aprobada (ApprovedSubject creada)
        ▲                              │
        │                              │ approved:false
        └──────────────────────────────┘
```

- La operación es simétrica e idempotente: repetir el mismo estado no cambia la
  base.
- No hay estados intermedios ni validación académica.

## Invariantes

1. Un usuario tiene como máximo una fila `ApprovedSubject` por materia.
2. El `userId` de toda operación proviene del token verificado, nunca del cliente.
3. Las lecturas solo devuelven materias existentes del plan solicitado.
4. Marcar/desmarcar una materia inexistente devuelve `404`.
5. El avance es por usuario: ningún endpoint acepta un `userId` en la petición.
6. No se valida prerrequisitos, créditos ni cadenas (FR-007).
7. Los `ApprovedSubject` de materias que ya no están en el plan se conservan.

## Reglas de validación

| Situación | Resultado |
| --- | --- |
| `subjectId` no es un `uuid` válido | `400` (validación del pipe) |
| `subjectId` no existe en la base | `404` |
| `approved` no es booleano | `400` (validación del DTO) |
| Sin sesión / token inválido / expirado | `401` |
| `plan` ausente o vacío en la lectura | `400` |
| Plan inexistente en la lectura | `200` con `subjects: []` (retícula vacía) |

## Relación con historias futuras

- US-04 podrá usar `ApprovedSubject` para marcar visualmente lo aprobado al
  filtrar, pero no comparte lógica con esta feature.
- US-05 (motor) **no** usa el avance: la retícula es puramente informativa.
