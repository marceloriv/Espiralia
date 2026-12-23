# Correcciones de la auditoría 003

**Objetivo:** corregir los 7 hallazgos de la auditoría 003 en `feature/calidad-de-vida-navegacion-promocion`.

**Diseño:** `docs/designs/2026-12-22-calidad-de-vida-navegacion-promocion-design.md`

**Ejecución:** cada tarea sigue rojo, verde y refactor, y termina en un commit propio. Pruebas solo en `src/tests/`.

## Restricciones

- Sin dependencias nuevas ni cambios en claves o formas guardadas en `localStorage`.
- Controles de 44 px o más, contraste de texto de 4.5:1 y carga inicial de 400 KB gzip como máximo.
- Commits según AGENTS.md §11: Gitmoji, Conventional Commits, español y sin firma de agente.

## Casos a vigilar

- La persona desplaza la página durante el resaltado: el reajuste no debe devolverla al elemento.
- Dos cambios de página seguidos: el primero no debe quitar el atributo que usa el segundo.
- Serie sin repeticiones entre hoy y el término, con y sin repetición en los 7 días anteriores.
- Notas con solo espacios: no se guardan.
- Error de cuota al promover: las notas escritas se conservan en la tira.

## Tarea 1: el salto llega aunque la vista siga creciendo (hallazgo 1)

- Archivos: `src/utils/useTargetLanding.ts`, `src/tests/sessionNavigation.test.tsx`.
- Mientras dure el resaltado, un `ResizeObserver` sobre `containerRef.current` repite `scrollIntoView` con las mismas opciones. Se desconecta al quitar el resaltado o con `wheel` o `touchmove`. Sin `ResizeObserver`, se conserva el comportamiento actual.
- Pruebas: un cambio de tamaño repite el desplazamiento; tras `wheel`, `pointerdown`, `keydown` o 2500 ms, ya no.

## Tarea 2: series por terminar (hallazgo 2)

- Archivos: `src/components/agenda/eventMapping.ts`, `src/tests/AgendaView.test.tsx`.
- En una serie activa sin repetición hacia adelante, `findLandingDate` busca hasta 7 días hacia atrás desde hoy, con tope en el inicio de la serie. Las series futuras no buscan hacia atrás.
- Prueba: serie de los miércoles desde `2026-09-02` hasta `2026-10-17`, con hoy en viernes `2026-10-16`, devuelve `2026-10-14`.

## Tarea 3: notas en la promoción (hallazgo 3)

- Archivos: `src/components/todo/TodoEditModal.tsx`, `src/components/TodoView.module.css`, `src/tests/TodoView.test.tsx`.
- Un `<textarea>` con etiqueta visible "Notas (opcional)" en cada panel. El estado es propio de la tira y se vacía al abrir un panel.
- Pruebas: las notas llegan recortadas al bloque y al evento; con solo espacios no se guarda `notes`; tras un error de cuota siguen escritas.

## Tarea 4: modales sobre las barras (hallazgo 4)

- Archivos: `src/utils/pageTurn.ts`, `src/components/AppLayout.module.css`, `src/index.css` (comentario), `DESIGN.md` §0.7, `src/tests/pageTurn.test.ts`.
- `turnPage` pone `data-page-turn` en `<html>` antes de `startViewTransition` y lo quita al resolverse `finished`, solo si esa transición sigue siendo la vigente. `.contentArea` recibe `view-transition-name: pagina` solo bajo ese atributo.
- Pruebas: atributo presente durante la transición y ausente al terminar; dos transiciones seguidas; `.contentArea` sin nombre permanente.

## Tarea 5: resaltado completo de la fila (hallazgo 5)

- Archivos: `src/components/FoldersView.tsx`, `src/components/FoldersView.module.css`, `src/tests/FoldersView.test.tsx`.
- El `inline-flex` pasa del `<td>` a un contenedor interno. La celda vuelve a ser `table-cell`.

## Tarea 6: atrás y adelante (hallazgo 6)

- Archivo: `src/tests/AppLayout.test.tsx`.
- Prueba: con un salto pendiente a otra vista, cambiar la vista desde el historial lo limpia; si el destino es la vista nueva, lo conserva. El comportamiento ya existe: comprobar que la prueba falla al quitar el efecto y restaurarlo.

## Tarea 7: limpieza (hallazgo 7)

- `.vitest/` en `.gitignore`, y la medida nueva de carga inicial en AGENTS.md §17.1, conservando el historial de la celda.

## Cierre

- Suite, tipos, ESLint, oxlint, Stylelint y build en verde.
- Repetición en Chrome a 375 y 1440 px, en claro y oscuro: saltos a Agenda, modal y fila de enlace.
