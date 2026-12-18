# Quickstart: validar el refinamiento de UX

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

Guía para comprobar de punta a punta que la fase cumple la spec. Los contratos
están en [contracts/](./contracts/) y las reglas de vista en
[data-model.md](./data-model.md).

## Requisitos previos

```bash
cp apps/backend/.env.example apps/backend/.env   # si aún no existe
npm install
npm run db:up
npm run db:migrate --workspace=backend           # no hay migraciones nuevas en esta fase
npm run dev
```

- Una cuenta de Google para iniciar sesión.
- Catálogo cargado: si el plan no tiene oferta, ejecutar el refresco del scraper
  con una cuenta de `SCRAPER_ADMIN_EMAILS` (ver [docs/web-scraper.md](../../docs/web-scraper.md)).
- Para probar en celular: herramientas de desarrollo del navegador a 360 × 800 y
  390 × 844.

## Verificación automática

```bash
npm run build:shared
npm test --workspace=backend
npm run test:e2e --workspace=backend             # incluye renombrar (PATCH)
npm run lint:check --workspace=backend
npm run build --workspace=backend
npm run lint --workspace=frontend
npm test --workspace=frontend
npm run build --workspace=frontend
```

Resultado esperado: todo en verde, igual que en CI.

## Escenarios manuales

Cada escenario cita las historias y requisitos que valida. Probar en modo claro y
en modo oscuro.

### 1. Alumno nuevo (US2, US4)

1. Iniciar sesión con una cuenta sin datos.
2. Inicio muestra los 4 pasos; «Mi avance» es el paso actual; los demás están
   pendientes y la fecha de actualización de la oferta es visible (FR-009, FR-012).
3. Recorrer las cuatro pestañas: la URL cambia sin recargar la página y la
   pestaña actual se distingue (FR-001, FR-002).
4. El conmutador de tema cambia el modo; recargar la página conserva la elección
   y no hay destello del otro tema (FR-004).

### 2. Mi avance (US5)

1. Filtrar «Pendientes» y escribir parte de un nombre; los conteos de los filtros
   cambian (FR-014).
2. «Marcar visibles como aprobadas»: se marcan todas las visibles y aparece
   «Cambios guardados» (FR-007, FR-015).
3. Recargar: el avance se conserva. Las aprobadas muestran icono además de color
   (FR-016).
4. Con la red desconectada en las herramientas de desarrollo, marcar una materia:
   se revierte y el error explica qué no se guardó (FR-007).

### 3. Materias (US3)

1. Con el buscador vacío aparecen sugerencias de pendientes; agregar una con un
   clic (FR-019, SC-003).
2. Escribir en el buscador: los resultados aparecen sin botón y sin materias
   aprobadas, y se informa cuántas se ocultaron (FR-017, FR-018).
3. Solo con teclado: ↓/↑ recorre, Enter agrega, Esc cierra (FR-017, FR-037).
4. Excluir un profesor dentro de una materia: el contador «N de M» cambia
   (FR-020). Cambiar turno con el control segmentado (FR-021).
5. El contador de la pestaña Materias coincide con la selección (FR-003).
6. Quitar una materia y volver a agregarla: las demás conservan su color
   (FR-005).
7. «Ver horarios» lleva a Horarios (FR-022).

### 4. Horarios (US1)

1. El calendario muestra una barra por materia por tramo de días consecutivos;
   sábado solo aparece si hay clases; los huecos dicen «Hora libre» (FR-023,
   FR-024).
2. El encabezado dice «Opción 1 de M» con entrada, salida y horas libres (FR-025).
3. La tira de miniaturas etiqueta cada opción con hora de salida y horas libres;
   ←/→ cambian de opción, igual que los botones (FR-026, FR-027).
4. Pasar el cursor, tocar o enfocar con Tab una materia: se resalta en el
   calendario y en la lista, con profesor, grupo, días, horario y salón (FR-028).
5. Guardar: el botón pasa a «Guardado», aparece el aviso con nombre automático y
   «Deshacer»; la miniatura queda marcada; el contador de Guardados sube (FR-029,
   FR-008, FR-003).
6. «Deshacer» dentro de 5 s: el horario desaparece de Guardados (SC-007).
7. Elegir materias sin combinación posible: el estado vacío explica la causa y
   ofrece una acción.

### 5. Guardados (US6)

1. Cada tarjeta muestra mini calendario, nombre, entrada, salida, horas libres y
   fecha (FR-031).
2. Renombrar: el nombre cambia y la fecha no; un nombre solo de espacios se
   rechaza con un mensaje (FR-034).
3. Eliminar y «Deshacer»: el horario vuelve con su misma fecha. Eliminar y salir
   de la página antes de 6 s: al volver, ya no está (FR-033, SC-007).
4. «Ver horario» abre el calendario completo (FR-033).
5. Grupo inactivo: en la base de datos, poner `isActive = false` en una oferta de
   un horario guardado. La tarjeta nombra la materia y el grupo y ofrece «Buscar
   otra opción»; Inicio muestra la alerta arriba (FR-032, FR-011).

### 6. Aislamiento del renombrado (FR-035)

Con la sesión del alumno A, enviar `PATCH /api/saved-schedules/<id de B>` con
`{"name":"x"}`: responde 404, igual que con un id inexistente. El e2e lo cubre;
esta prueba manual es opcional.

### 7. Celular, teclado y accesibilidad (FR-036…FR-040, SC-005, SC-006, SC-008)

1. A 360 px no hay desplazamiento horizontal de página; las pestañas se desplazan
   de lado; la acción principal queda fija abajo; el calendario muestra un día a
   la vez con selector (FR-036, SC-008).
2. Recorrer cada pantalla solo con Tab, Shift+Tab, Enter, Espacio, Esc y flechas:
   todo se alcanza y el foco siempre es visible (FR-037, SC-005).
3. Lighthouse o axe DevTools en cada pantalla, en ambos temas: sin fallos de
   contraste, nombres accesibles ni tamaño de objetivos (FR-038, SC-006).
4. Con lector de pantalla (NVDA o Narrador): «Cambios guardados», los avisos de
   guardar y eliminar y los errores se anuncian (FR-039).
5. Con «reducir movimiento» activado en el sistema, no hay animaciones de
   transición (FR-040).

### 8. Límites (FR-041)

Comparar con la versión anterior las combinaciones de una misma selección: son las
mismas, en el mismo orden. `git diff main -- apps/backend/src/schedules
apps/backend/prisma` no muestra cambios.
