# Data Model: Filtros y preferencias de horario

**Feature**: `004-filtros-preferencias` | **Date**: 2026-11-16

La feature no cambia el esquema: reutiliza `Subject`, `Professor`,
`CourseOffering`, `SubjectSelection`, `ProfessorExclusion` y `User.preferredShift`,
creadas en la migración inicial. Este documento fija las reglas de lectura y
escritura y las invariantes.

## Entidades

### `SubjectSelection` (persistida, sin cambios)

```prisma
model SubjectSelection {
  id        String   @id @default(uuid()) @db.Uuid
  userId    String   @db.Uuid
  subjectId String   @db.Uuid
  createdAt DateTime @default(now())

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  subject Subject @relation(fields: [subjectId], references: [id], onDelete: Cascade)

  @@unique([userId, subjectId])
}
```

La clave única `(userId, subjectId)` garantiza a nivel de base que un usuario no
tenga duplicada una materia en su carrito.

### `ProfessorExclusion` (persistida, sin cambios)

```prisma
model ProfessorExclusion {
  userId      String   @db.Uuid
  subjectId   String   @db.Uuid
  professorId String   @db.Uuid
  createdAt   DateTime @default(now())

  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  subject   Subject   @relation(fields: [subjectId], references: [id], onDelete: Cascade)
  professor Professor @relation(fields: [professorId], references: [id], onDelete: Cascade)

  @@id([userId, subjectId, professorId])
  @@index([subjectId, professorId])
}
```

La clave primaria compuesta `(userId, subjectId, professorId)` impide exclusiones
duplicadas. Una lista vacía significa que todos los profesores son elegibles.

### `User.preferredShift` (columna persistida, sin cambios)

```prisma
enum Shift {
  MORNING
  AFTERNOON
  ANY
}

model User {
  // ...
  preferredShift Shift @default(ANY)
}
```

Preferencia **global** de turno: `ANY` (sin restricción), `MORNING` (solo mañana)
o `AFTERNOON` (solo tarde).

## Lecturas derivadas (no persistidas)

### `SubjectSearchResult` (búsqueda de materias)

| Campo | Origen |
| --- | --- |
| `subjectId` | `Subject.id` |
| `clave` | `Subject.code` |
| `materia` | `Subject.name` |
| `creditos` | `Subject.credits` (puede ser `null`) |
| `profesores[]` | `Professor` de los `CourseOffering` activos de la materia (`professorId`, `nombre`) |

### `PreferencesResponse` (configuración agregada)

| Campo | Origen |
| --- | --- |
| `selectedSubjects[]` | `SubjectSelection` del usuario + proyección de `Subject` |
| `exclusions[]` | `ProfessorExclusion` del usuario agrupada por materia |
| `shift` | `User.preferredShift` |

## Flujo

```text
1. GET /catalog/subjects?plan=a&q=cal
   └─ Subject.findMany({ where: { plan: { code: 'a' },
        OR: [{ code: { contains: 'cal', mode: insensitive } },
             { name: { contains: 'cal', mode: insensitive } }] } })
   └─ por materia, profesores de CourseOffering activos
   └─ proyecta SubjectSearchResult[] ordenado por clave

2. PUT /preferences/subjects/:subjectId          (agregar al carrito)
   ├─ valida que el Subject exista → 404
   ├─ upsert SubjectSelection(userId, subjectId) → idempotente
   └─ 200 { subjectId }

3. DELETE /preferences/subjects/:subjectId       (quitar del carrito)
   ├─ delete SubjectSelection(userId, subjectId) → idempotente
   └─ 204

4. PUT /preferences/subjects/:subjectId/exclusions/:professorId  (excluir)
   ├─ valida Subject y Professor existan → 404
   ├─ upsert ProfessorExclusion(userId, subjectId, professorId) → idempotente
   └─ 200 { subjectId, professorId }

5. DELETE /preferences/subjects/:subjectId/exclusions/:professorId  (habilitar)
   ├─ deleteMany ProfessorExclusion(userId, subjectId, professorId) → idempotente
   └─ 204

6. PUT /preferences/shift { shift: 'MORNING' | 'AFTERNOON' | 'ANY' }
   ├─ valida shift ∈ enum → 400 si no
   ├─ update User.preferredShift
   └─ 200 { shift }

7. GET /preferences
   └─ proyecta selectedSubjects + exclusions + shift del usuario autenticado
```

## Transiciones de estado

```text
sin selección ──PUT subject──▶ seleccionada ──DELETE subject──▶ sin selección
sin exclusión  ──PUT excl────▶ excluido    ──DELETE excl────▶ sin exclusión
turno ANY ──PUT shift────▶ MORNING ──PUT shift────▶ AFTERNOON ──┘ (o ANY)
```

- Todas las transiciones son simétricas e idempotentes: repetir el mismo estado no
  cambia la base.
- No hay estados intermedios ni validación académica.

## Invariantes

1. Un usuario tiene como máximo una fila `SubjectSelection` por materia.
2. Un usuario tiene como máximo una fila `ProfessorExclusion` por
   `(subjectId, professorId)`.
3. El `userId` de toda operación proviene del token verificado, nunca del cliente.
4. Las lecturas de preferencias solo devuelven datos del usuario autenticado.
5. Una selección que referencia una materia inexistente devuelve `404` y no escribe.
6. Una exclusión que referencia una materia o profesor inexistente devuelve `404`.
7. El turno solo acepta `MORNING`, `AFTERNOON` o `ANY`.
8. No se valida que el profesor imparta la materia (FR-008 solo exige existencia).
9. Las preferencias de materias que dejan de tener ofertas activas se conservan.

## Reglas de validación

| Situación | Resultado |
| --- | --- |
| `subjectId`/`professorId` no es un `uuid` válido | `400` (validación del pipe) |
| `subjectId` no existe en selección/exclusión | `404` |
| `professorId` no existe en exclusión | `404` |
| `shift` no es `MORNING`/`AFTERNOON`/`ANY` | `400` |
| `plan` ausente o vacío en la búsqueda | `400` |
| Sin sesión / token inválido / expirado | `401` |

## Relación con historias futuras

- US-05 (motor) lee `GET /preferences` (FR-010) y las tablas de catálogo para
  generar combinaciones; no comparte lógica de escritura con esta feature.
- US-06 (horarios guardados) no usa las preferencias directamente.
