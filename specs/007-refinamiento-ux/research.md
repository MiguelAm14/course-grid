# Research: Refinamiento de la experiencia de usuario

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-17

Cada sección registra una decisión técnica con su razón y las alternativas
descartadas. No quedan puntos `NEEDS CLARIFICATION`.

## R1. Estilos y design tokens

- **Decision**: CSS plano con variables CSS (custom properties) como tokens.
  `styles/tokens.css` define colores, tipografía, espaciado y radios para ambos
  temas mediante `:root[data-theme='light']` y `:root[data-theme='dark']`. Cada
  componente tiene su propio archivo `.css` con clases con prefijo del
  componente (`cg-calendar__bar`). Se reemplazan `App.css` e `index.css`.
- **Rationale**: no agrega dependencias (Principio III), Vite ya importa CSS, y
  las variables permiten cambiar de tema sin volver a renderizar. Los prefijos
  evitan colisiones sin necesitar CSS Modules ni configurar Vitest para ellos.
- **Alternatives considered**: CSS Modules (sin dependencia, pero obliga a
  configurar `css.modules` en Vitest y no aporta frente a prefijos en una app
  pequeña); Tailwind o una librería de componentes (dependencias grandes y
  estética genérica, contraria a la dirección visual elegida); CSS-in-JS (costo
  en tiempo de ejecución y dependencia).

## R2. Tipografía

- **Decision**: Libre Franklin autoalojada con `@fontsource-variable/libre-franklin`,
  importada una vez en `main.tsx`; familia CSS `"Libre Franklin Variable"`, con
  respaldo `system-ui, sans-serif`. Verificar el nombre exacto del paquete al
  instalarlo.
- **Rationale**: autoalojar evita enviar la IP del alumno a un tercero en cada
  visita y funciona sin red externa; la variante variable cubre todos los pesos
  (400–800) con un solo archivo por subconjunto de caracteres.
- **Alternatives considered**: `<link>` a Google Fonts (cero dependencias, pero
  petición a un tercero con datos del usuario y dependencia de red); fuentes del
  sistema (cero costo, pero pierde la identidad visual aprobada).

## R3. Modo claro y oscuro

- **Decision**: atributo `data-theme` en `<html>`. Un script en línea muy corto en
  `index.html` lo fija antes del primer pintado a partir de `localStorage`
  (`cg-theme`: `light` | `dark`) o, si no hay elección guardada, de
  `prefers-color-scheme`. `ThemeProvider` expone el tema y `toggleTheme()`, y
  escucha cambios del sistema mientras no haya elección manual.
- **Rationale**: evita el destello de tema incorrecto al cargar (FR-004) y la
  preferencia queda solo en el dispositivo, como decide la spec.
- **Alternatives considered**: solo `@media (prefers-color-scheme)` (no permite
  conmutador manual); guardar la preferencia en el servidor (requiere cambio de
  backend y migración, fuera de alcance).

## R4. Color estable por materia

- **Decision**: paleta de 9 marcatextos con variante por tema. La asignación
  `subjectId → índice de color` se guarda en el dispositivo (`localStorage`,
  `cg-subject-colors`). Cuando hay que colorear un conjunto de materias, cada una
  conserva su color guardado si ninguna otra materia del conjunto lo usa; si no
  tiene color o hay choque, toma el primer color libre y se guarda. Con más de 9
  materias se reutilizan colores en orden (caso límite de la spec).
- **Rationale**: cumple FR-005: el color no depende de la posición y no cambia al
  agregar o quitar otras materias, sin choques hasta 9 materias. Es función pura
  (más el almacenamiento) y se prueba en aislamiento.
- **Alternatives considered**: hash del `subjectId` módulo 9 (estable en todos los
  dispositivos, pero con 6 materias la probabilidad de que dos compartan color es
  ~89%); color por posición en la lista (cambia al quitar materias, que es
  justamente el defecto detectado en la crítica); guardar el color en el
  servidor (cambio de esquema, fuera de alcance). Contrapartida aceptada: en otro
  dispositivo los colores pueden diferir; dentro de un dispositivo son estables.

## R5. Datos compartidos entre pantallas

- **Decision**: un `StudentDataProvider` (React context + `useReducer`) con la
  información que más de una pantalla necesita: plan por defecto, preferencias,
  avance y horarios guardados. Expone `refresh(recurso)` y actualizaciones
  optimistas. Las pantallas siguen cargando lo que solo ellas usan (por ejemplo,
  las combinaciones en Horarios).
- **Rationale**: los contadores de las pestañas (FR-003), el estado de los pasos
  de Inicio (FR-009/010) y la marca «Guardado» en Horarios necesitan los mismos
  datos; centralizarlos evita peticiones repetidas sin agregar dependencias.
- **Alternatives considered**: TanStack Query o SWR (resuelven caché e invalidación,
  pero son dependencias nuevas para cuatro recursos); que cada pantalla cargue
  todo (peticiones duplicadas y contadores desincronizados).

## R6. Lógica de presentación de horarios

- **Decision**: funciones puras en `lib/schedule-view.ts` que, a partir de una
  combinación o de un horario guardado, calculan: barras (una por materia por
  tramo de días consecutivos con la misma hora de inicio y fin), días visibles
  (sábado solo si hay clases), rango de horas, huecos por día, entrada más
  temprana, salida más tarde, horas libres semanales y nombre automático. Las
  horas `HH:MM` del contrato se convierten a minutos solo dentro de este módulo.
- **Rationale**: son cálculos de presentación sobre datos que ya entrega el
  servidor y no alteran qué combinaciones existen ni su orden (Principio II,
  FR-041). Al ser puras, se cubren con pruebas unitarias rápidas.
- **Alternatives considered**: calcularlo en el backend (cambio de contrato
  innecesario para una necesidad visual); hacerlo dentro de los componentes
  (difícil de probar y de reutilizar en miniaturas, Guardados e Inicio).

## R7. Buscador de materias accesible

- **Decision**: componente propio `SubjectCombobox` que sigue el patrón *combobox*
  de WAI-ARIA APG (`input role="combobox"`, `aria-expanded`, `aria-controls`,
  `aria-activedescendant`, `ul role="listbox"`, `li role="option"`, sin botones
  dentro de las opciones). Filtra en el cliente el catálogo del plan (ya se carga
  completo hoy) y excluye las materias aprobadas.
- **Rationale**: respuesta instantánea al escribir sin una petición por tecla
  (FR-017), cero dependencias y control total del marcado accesible que la crítica
  señaló.
- **Alternatives considered**: `<datalist>` (no permite mostrar créditos ni estados
  como «En tu selección»); Downshift o React Aria (correctas, pero dependencias
  para un solo componente); pedir al servidor en cada tecla (latencia y carga
  innecesarias).

## R8. Deshacer al guardar y al eliminar

- **Decision**: `ToastProvider` con región `aria-live="polite"` y ventana de
  deshacer de 6 s (SC-007 pide al menos 5).
  - **Guardar**: se guarda de inmediato. Deshacer elimina el horario recién creado.
  - **Eliminar**: se oculta al instante de la lista y el `DELETE` se envía al
    cerrarse el aviso. Si el alumno sale de la página antes, el `DELETE` pendiente
    se envía en `pagehide` con `fetch(..., { keepalive: true })`. Deshacer cancela
    el envío y el horario conserva su id y fecha.
- **Rationale**: no requiere cambios de servidor y en eliminar preserva la
  identidad del horario; si algo falla, el peor caso es que el horario no se
  elimine, que es el fallo más seguro.
- **Alternatives considered**: eliminar de inmediato y deshacer volviendo a guardar
  (cambia id y fecha, y puede chocar con la detección de duplicados); diálogo de
  confirmación (fricción en cada eliminación, peor que deshacer).

## R9. Marcar avance en lote

- **Decision**: la acción en lote llama a la operación de aprobación existente para
  cada materia visible no aprobada, con concurrencia limitada (4 a la vez),
  actualización optimista y reporte de las que fallen (que se revierten).
- **Rationale**: sin cambios de servidor; con una lista filtrada típica (<15
  materias) termina en menos de un segundo.
- **Alternatives considered**: endpoint de aprobación en lote (cambio de backend
  no previsto en la spec); llamadas secuenciales (lento con listas largas).

## R10. Renombrar horarios guardados (excepción de backend)

- **Decision**: `PATCH /api/saved-schedules/:id` con cuerpo `{ name }`, que
  devuelve `SavedScheduleResponse`. Nuevo contrato `RenameScheduleRequest` en
  `packages/shared`. Valida igual que guardar (texto, recortado, no vacío), filtra
  por `userId` y responde 404 si el horario no existe o es de otro alumno
  (FR-035). Usa la columna `name` existente: **sin migración**.
- **Rationale**: es la opción B elegida en la clarificación. `PATCH` expresa una
  modificación parcial de un recurso existente y sigue el estilo del módulo.
- **Alternatives considered**: `PUT` (semántica de reemplazo total, no aplica);
  guardar una copia y borrar la original (descartada en la clarificación).

## R11. Navegación y rutas

- **Decision**: una ruta raíz `SessionRoot` en `/` con las pantallas como rutas
  hijas. A un visitante anónimo le muestra `LoginPage` en `/` y lo redirige ahí
  desde cualquier otra ruta, guardando la ruta pedida (`cg-return-to`). Al alumno
  autenticado le monta `StudentDataProvider` y `AppLayout` (barra superior y
  pestañas con `NavLink` y `aria-current="page"`), con Inicio como ruta índice.
  Un 401 durante el uso pasa la sesión a anónima mediante
  `setUnauthorizedHandler` de `lib/api.ts`. Se conservan las rutas actuales
  (`/progress`, `/preferences`, `/schedules`, `/saved-schedules`, `/profile`).
  Horarios acepta `?saved=<id>` para mostrar un horario guardado («Ver horario»).
- **Rationale**: elimina los `<a href>` que recargan la app, conserva enlaces
  existentes y mantiene una sola fuente de la navegación.
- **Alternatives considered**: renombrar rutas al español (rompe enlaces sin
  beneficio para el alumno, que no ve la URL); navegación duplicada por página.

## R12. Diseño adaptable

- **Decision**: punto de quiebre a 640 px. Por debajo: pestañas con desplazamiento
  horizontal, acción principal en una barra fija inferior, calendario de un día a
  la vez con selector de día, y tira de miniaturas como carrusel horizontal.
  Mínimo soportado: 360 px (FR-036).
- **Rationale**: es el caso medido en el lienzo (celular de 390 px).
- **Alternatives considered**: solo desplazamiento horizontal del calendario
  (funciona, pero se lee mal en celular).

## R13. Verificación de accesibilidad

- **Decision**: pruebas con Testing Library sobre roles y nombres accesibles
  (navegación, combobox, toasts, estados `aria-pressed` y `aria-current`), más una
  auditoría con Lighthouse o axe DevTools en ambos temas, documentada en
  [quickstart.md](./quickstart.md), para contraste y objetivos táctiles (SC-006).
- **Rationale**: jsdom no calcula estilos ni contraste reales, así que una
  dependencia de auditoría automática en los tests daría falsa seguridad.
- **Alternatives considered**: `vitest-axe` o `jest-axe` en jsdom (no evalúan
  contraste; dependencia con poco retorno); Playwright con axe (valioso, pero el
  proyecto no tiene pruebas de navegador y montarlas excede esta fase).
