# Continuidad de Navegación, Aterrizaje desde Búsqueda y Promoción de Tareas

*   **Author:** marceloriv
*   **Status:** Draft
*   **Date:** 2026-12-22

--------------------------------------------------------------------------------

## Overview

Espiralia concentra en cliente (`localStorage` + IndexedDB) la gestión de tareas (`/todo`), bloques semanales (`/planner`), eventos (`/agenda`), cuaderno (`/notes`) y archivo (`/folders`). Hoy cada cambio de vista reinicia el contexto local de trabajo, `GlobalSearchModal` (`Ctrl+K`) navega solo por ruta sin localizar el ítem ni cederle el foco, y convertir una tarea en bloque o evento obliga a copiarla manualmente en otra pantalla.

Este documento especifica dos capacidades de calidad de vida (`§1–§5` de `Technical Plan`) apoyadas en los guardrails de `§0` y sujetas a `Non-Functional Requirements`:

1. **Continuidad de navegación y aterrizaje desde `Ctrl+K`:** Persistencia en memoria por sesión dentro del shell autenticado, transporte de salto desacoplado del enrutador, revelación temporal de elementos ocultos sin borrar filtros activos y supresión selectiva del retorno de foco al disparador.
2. **Promoción integrada de tareas en edición:** Tira colapsable hacia Planner y Agenda con valores por defecto en hora local, aviso ante el límite de título en Agenda, guardado condicional de cambios del borrador, prevención de duplicados por apertura y enlace directo al elemento creado.

## The Problem

1. **Pérdida de contexto entre vistas y tras `refrescarContenido()`:** `AppLayout` remonta las vistas hijas mediante `key={contenidoVersion}` tras crear tareas/eventos (`QuickActionModal`), crear notas o restaurar bóveda, y cada navegación lateral monta la ruta desde cero. Se descartan así tanto contenedores/cursores de vista (`selectedAreaId`, `weekOffset`, `selectedDate`, `activeTomo`, `activeNoteId`, `userSelectedFolderId`) como filtros secundarios (`filterStatus`, `priorityFilter`, `filter`, `activeTab`).
2. **Búsqueda global sin aterrizaje ni foco accesible:** `GlobalSearchModal` descarta `item.id` y `item.type` al invocar `onNavigate(item.targetView)`, mientras `AppLayout` y `useDialogFocus` devuelven el foco al disparador tras cerrar el diálogo. Como consecuencia, si el elemento destino está filtrado, en otra fecha/semana/tomo/carpeta o corresponde a un bloque mensual heredado, queda fuera de vista y sin foco al aterrizar.
3. **Promoción manual de tareas hacia Planner o Agenda:** Las filas de tarea (`.todoItem` en `TodoTaskList`) carecen de acciones de promoción directa desde `/todo`, lo que obliga a cambiar de vista y reescribir título, prioridad/categoría y fecha manualmente. Añadir controles `>= 44x44px` por fila incrementaría la altura o el salto de línea en anchos móviles (`375px`), rompiendo `Densidad: Comfortable` de [DESIGN.md](../../DESIGN.md).

## Goals

*   **Persistencia en memoria por sesión:** Conservar filtros secundarios y contenedores o cursores activos en `/todo`, `/planner`, `/agenda`, `/notes` y `/folders` mientras dure la sesión del perfil (`dashboard` e `integrations` no guardan filtros), reiniciando ese estado al bloquear, cambiar o eliminar el perfil.
*   **Aterrizaje desde búsqueda y enlaces de promoción:** Al elegir un resultado en `GlobalSearchModal` (`Ctrl+K`) o un enlace de salto directo tras promover:
    *   Cerrar el diálogo origen sin devolver el foco al disparador ni capturar el velo abierto en transiciones.
    *   Omitir la transición de ruta al navegar a la vista actual y cerrar diálogos locales en saltos sobre la misma vista.
    *   Limpiar saltos pendientes en la navegación manual (barra lateral, menú móvil o historial del navegador) si el destino aún estaba cargando.
    *   Omitir el aterrizaje si el elemento destino ya no existe y limpiar el salto sin mover el foco.
    *   Alinear el contenedor o cursor necesario (área, semana, fecha, tomo, nota o carpeta) y revelar elementos ocultos temporalmente sin sobrescribir filtros secundarios ni búsquedas locales.
    *   Desplazar la vista hacia el elemento respetando la preferencia de movimiento reducido, aplicar un resaltado temporal acorde a las reglas de materialidad y enfocar el elemento destino.
*   **Foco único por elemento:**
    *   En `/todo`, exponer un único objetivo enfocable por tarea dentro de la lista principal (nunca en la tarjeta `"PRIORIDADES CLAVE"`), saliendo de la vista por área cuando corresponda.
    *   En `/folders`, diferenciar las filas de vínculo de las tarjetas de `bookmarkGrid`, habilitando el foco en tarjetas huérfanas.
*   **Compatibilidad con bloques mensuales heredados:** Abrir el modal de edición cuando `Ctrl+K` apunte a un bloque `period: 'mensual'` ausente de la grilla semanal de `/planner`.
*   **Promoción integrada al editar tareas:**
    *   Incorporar `"Llevar a Planner"` y `"Agendar en Agenda"` en una tira colapsable accesible que valide fechas de calendario antes de guardar cambios del borrador y maneje errores por almacenamiento lleno.
    *   Prevenir duplicados por apertura, respetar el límite de título en Agenda y ofrecer un enlace directo hacia el elemento creado.
*   **Compatibilidad y compuertas de calidad:** Mantener operativos los tests de vistas aisladas sin `<Router>` y satisfacer las compuertas de build, tipos, linting, cobertura y presupuesto definidas en `§0` y `Non-Functional Requirements`.

## Non-Goals

*   Edición inline por doble clic en `/todo`, `/planner` o `/agenda`.
*   Persistencia de filtros en `sessionStorage` entre recargas completas de pestaña (`F5`).
*   Reemplazo de `confirmar.ts` por borrado inmediato con deshacer en toast (`sileo`).
*   Construcción de una grilla mensual nueva para bloques `period: 'mensual'` en `/planner`.
*   Modificaciones al formato de respaldos `.json`/`.vault`, al flujo de PIN en `/login`, a `/dashboard` o a `VaultModal`.

## Open Questions

*   Ninguna.

## Critical User Journeys (CUJs)

### CUJ 1: Continuidad de filtros entre vistas y aislamiento de perfil

*   **Given:** Una persona autenticada en el perfil A entra en `/todo`, filtra por estado `en_progreso` y área `Estudios` (o en `/planner` avanza a otra semana con prioridad `alta`).
*   **When:** Navega por la barra lateral hacia `/notes` y regresa a `/todo` (o dispara un refresco al crear una nota desde la barra superior `"+ Nueva Nota"`). Después bloquea el perfil o cambia al perfil B.
*   **Then:** Al regresar a `/todo` dentro de la misma sesión del perfil A, se restauran el área y filtro activos; al bloquear o cambiar al perfil B, la nueva sesión descarta el estado en memoria del perfil A y el perfil B arranca con filtros por defecto.

### CUJ 2: Salto desde `GlobalSearchModal` (`Ctrl+K`) con foco único y revelación temporal

*   **Given:** En `/todo` está activo el filtro `completadas` o un filtro de área que oculta una tarea pendiente `T-1`, o en `/agenda` está seleccionada una fecha distinta a la de un evento recurrente `E-1`, o en `/planner` existe un bloque heredado `period: 'mensual'`.
*   **When:** La persona abre `Ctrl+K` y selecciona `T-1` (o `E-1`, nota, meta, vínculo o bloque mensual) mediante `Enter` o clic.
*   **Then:** El buscador suprime el retorno de foco hacia su botón disparador, cierra antes de navegar y la vista destino:
    1. Cierra modales locales previos y alinea el contenedor necesario (lista completa, fecha, semana, tomo o carpeta).
    2. Revela temporalmente el elemento sin borrar el filtro de estado, prioridad, categoría o pestaña activa.
    3. Enfoca un único nodo destino (o abre su modal de edición si es un bloque mensual ausente de la grilla semanal), desplaza la vista hacia el elemento cuando el destino se renderiza en la vista (suavemente o de forma directa según `prefers-reduced-motion`) y muestra un resaltado temporal. Si `T-1` ya no existe al aterrizar, el salto se limpia sin mover el foco.

### CUJ 3: Promoción de tarea a Planner o Agenda desde `TodoEditModal` y salto directo

*   **Given:** La persona edita una tarea en `TodoEditModal`, ajusta el borrador (por ejemplo título de `135` caracteres o fecha límite) y pulsa `"Llevar a Planner"` o `"Agendar en Agenda"`.
*   **When:** Revisa los campos prellenados en la tira colapsable (con aviso de truncado a `120` caracteres en Agenda si aplica), pulsa `Escape` si desea solo replegar la tira, o confirma la creación. Tras confirmar, pulsa `"Ver en Planner"` o `"Ver en Agenda"`.
*   **Then:**
    1. Al confirmar, se validan los campos, se guarda el borrador en `localStorage` si tuvo cambios válidos y se crea el bloque semanal o evento en fecha local.
    2. El botón del destino pasa a `"Ver en Planner"` / `"Ver en Agenda"`, evitando duplicados en la misma apertura; al pulsarlo, el modal cierra suprimiendo el retorno de foco antes de navegar hacia el nuevo elemento.

## Technical Plan (Architecture)

### 0. Guardrails e Inventario del Repositorio

#### Contratos de Materialidad, UI y CI

| Contrato / Archivo | Regla de Diseño / Accesibilidad | Verificación Automatizada Actual |
| :--- | :--- | :--- |
| [DESIGN.md](../../DESIGN.md) y [src/index.css](../../src/index.css) | Materialidad: sin `#FFFFFF` en lienzos ni tarjetas ([DESIGN.md](../../DESIGN.md) `§1.3`/`§6`; `--color-surface-bright` resuelve a `#FFFFFF` en claro y se evita como fondo directo).<br>Espaciado: `Densidad: Comfortable`.<br>Foco base: `:focus` (`scroll-margin-top: 80px; scroll-margin-bottom: 60px;`), `:focus-visible` (`2px solid var(--color-focus)`).<br>Viewport: `html { scroll-padding-top: 72px; }` en escritorio; `64px` arriba y `72px` abajo en móvil (`<= 768px`). | [designDocsSync.test.ts](../../src/tests/designDocsSync.test.ts) (tokens y `MOTION 1`)<br>[designConsistency.test.ts](../../src/tests/designConsistency.test.ts) (`--color-focus`, diálogos, `--color-primary-hover`)<br>[antislopTokens.test.ts](../../src/tests/antislopTokens.test.ts) (`--shadow-*`, `--focus-ring`, `prefers-reduced-motion`)<br>[textTokensContrast.test.ts](../../src/tests/textTokensContrast.test.ts) (contraste y tema oscuro)<br>Sin test dedicado: `#FFFFFF` en tarjetas, densidad y `scroll-padding-*`. |
| [papelBudget.test.ts](../../src/tests/papelBudget.test.ts) | Presupuesto estático por `*View.tsx`: máximo `1` `<Pliego>`, `4` tarjetas de `<Papel>` (etiquetas sin `forma="pieza"`) y `3` `<Papel forma="pieza">` (`7` etiquetas `<Papel>` totales). | Regex estática sobre etiquetas literales JSX en cada `*View.tsx` (subcomponentes y `.map()` no multiplican el conteo). |
| [antislopMotion.test.ts](../../src/tests/antislopMotion.test.ts) | Sin `animation: infinite`, sin `border-left >= 3px solid` decorativo ni `backdrop-filter` fuera de barras/modales. | Audita `src/components/**/*.module.css` con allowlists (`Esqueleto.module.css`, `PlannerBlockCard.module.css`, `hairline`, selectores de estado/categoría y barras/velos). No inspecciona `src/index.css`. |
| [ui-a11y-focus.test.tsx](../../src/tests/ui-a11y-focus.test.tsx) y [ui-a11y-touch.test.tsx](../../src/tests/ui-a11y-touch.test.tsx) | WCAG 2.2 AA (foco visible 2.4.7) + objetivos táctiles `>= 44px` (WCAG 2.5.5 / HIG / Material, sobre el mínimo `24px` de WCAG 2.2 AA 2.5.8). | Verifica `:focus`/`:focus-visible` (`outline` o `box-shadow`) frente a `outline: none` en `src/components/**/*.module.css`, `--tap-min: 44px` en `button` y `select`, y `.settingsButton`, `.quickActionButton`, `.btnCancelDate`. No inspecciona `src/index.css` para foco. |
| [.github/workflows/ci.yml](../../.github/workflows/ci.yml), [eslint.config.js](../../eslint.config.js) y [vite.config.ts](../../vite.config.ts) | Compuerta de build, tipos, cobertura (`>= 80%` líneas y ramas) y análisis estático sin warnings. | `PRESUPUESTO_KB: 400` (`<= 400 KB` gzip solo en JS/CSS de `dist/index.html`, excluyendo chunks lazy)<br>`vitest run --coverage`, `tsc -b` y `oxlint --deny-warnings`<br>`stylelint "src/**/*.css" --max-warnings=0`<br>`eslint . --max-warnings=0` (`react-hooks/refs`, `exhaustive-deps`, `@eslint-react/dom-no-flush-sync`). |

#### Modelos y Vistas del Repositorio

*   **Primitivos de superficie (`Papel`, `Pliego`):**
    *   `Papel` (`src/components/common/Papel.tsx`, tintes en `src/components/common/tintes.ts`) acepta `as: 'div' | 'section' | 'article' | 'aside' | 'span'` y `forma: 'tarjeta' | 'pieza'`, pasando `...rest` a `.sombra` (rotada `-0.3deg`, sin `clip-path`).
    *   El nodo interior `.papel[data-forma='tarjeta']` pinta `background-color`, capas (`cuadrícula`, `--tono-fuerte` y `var(--fibra)` a `16px 16px, auto, 240px 240px`) y `clip-path: polygon(...)`. Añadir `data-focus-id` a un `<Papel>` existente no altera [papelBudget.test.ts](../../src/tests/papelBudget.test.ts).
*   **Tipos compartidos (`src/types/index.ts`):** Exporta `Priority`, `EventCategory` (`'trabajo' | 'personal' | 'urgente' | 'estudio' | 'universidad'`), `PlannerPeriod` (`'semanal' | 'mensual'`), `DayOfWeek` (`0..6`), `ViewType` y las entidades consultadas o creadas aquí:
    *   `TodoItem`: `{ id, profileId, title, areaId, priority, status, dueDate?, ... }`
    *   `AgendaEvent`: `{ id, profileId, title, date, startTime?, endTime?, category?, notes?, recurrence?, ... }` (`EventRecurrence`: `{ daysOfWeek: number[]; until?: string }`)
    *   `PlannerBlock`: `{ id, profileId, period, timeSlot, title, priority, notes?, completed, dayOfWeek?, weekKey?, ... }`
    *   `Area` (`{ id, name, ... }`), `Goal` (`{ id, ... }`), `Note` (`{ id, folderId?, isReflection?, ... }`), `Folder` (`{ id, ... }`) y `LinkItem` (`{ id, folderId, ... }`).
    *   En componentes residen hoy `FilterStatus` (`'todas' | 'pendientes' | 'en_progreso' | 'completadas'` en `TodoSections.tsx`), `CategoryFilter` (`EventCategory | 'todas'` en `eventMapping.ts`) y `TabType` (`'all' | 'reflections' | 'quick'` en `NotesView.tsx`).
*   **`/todo` (`src/components/TodoView.tsx`, `src/components/todo/TodoSections.tsx`, `src/components/todo/AreaIntegratedWorkspace.tsx`, `src/components/todo/TodoEditModal.tsx`):**
    *   `TodoTopPriorities` renderiza hasta `3` tareas (`criticalTodos(todos, 3)`); `TodoTaskList` muestra la lista principal cuando `selectedAreaId === 'todas'` y `AreaIntegratedWorkspace` la sustituye cuando `selectedAreaId !== 'todas'`.
    *   `TodoSidebar` ("Agenda Asociada") lista `upcomingEvents` (`upcomingOccurrences(events, todayStr)`); `loadData()` recarga síncronamente `todos`, `areas` y `events`.
    *   Estado actual a adaptar: `handleSaveTodoEdit` retorna `void`; `TodoView` mantiene `editingDueDateId` para edición rápida de fecha; `src/components/TodoView.module.css` usa `overflow: hidden` en `.modalCard` (`max-width: 440px`), `.todoItem` y `.detailedTasksSection`; `TodoEditModal` mantiene `.modalHeader` fuera del `<form>` que envuelve sus campos y acciones.
*   **`/planner` (`src/components/PlannerView.tsx`, `src/components/planner/PlannerBlockCard.tsx`, `src/components/planner/PlannerBlockModal.tsx`, `src/components/habits/HabitModal.tsx`, `src/components/planner/PlannerSections.tsx`, `src/components/planner/GoalsDrawer.tsx`, `src/components/planner/GoalCard.tsx`):**
    *   La grilla semanal dibuja solo bloques `period: 'semanal'`; los bloques heredados `period: 'mensual'` siguen en `localStorage` y `SearchService` (`src/services/searchService.ts`).
    *   `PlannerSidebar` contiene el selector de energía y `<GoalsDrawer>`, que posee `goals` en estado propio y llama `useDialogFocus(isModalOpen)` en el cuerpo principal (el diálogo renderiza `{isModalOpen && (...)}`, igual que `HabitModal` en `PlannerView` mantiene su `useDialogFocus(isOpen)` montado).
    *   Estado actual a adaptar: `PlannerView` filtra `weekBlocks` llamando `blockWeekKey(b)` sin `hoy` y guarda `editingBlock` pasando `blockWeekKey(editingBlock)` sin distinguir `'mensual'`; `PlannerBlockCard` (`<div>`) y `GoalCard` (`<article>`) carecen de `tabIndex`.
*   **`/agenda` (`src/components/AgendaView.tsx`, `src/components/agenda/eventMapping.ts`, `src/components/agenda/eventForm.ts`):**
    *   `AgendaView` calcula `resolvedProfileId = profile?.id ?? propProfileId ?? ''` (desde `AgendaViewProps`) y renderiza `<AgendaBoard key={resolvedProfileId} />` (subcomponente interno en `AgendaView.tsx`), con `<FullCalendar>` (`dayMaxEvents={2}` sobre `events={visible.map(toCalendarEvent)}`), `"Ir a fecha"` (`gotoValue`), `dayEvents` (`visible.filter(ev => occursOn(ev, selectedDate))`) y `IcsService.exportToIcs(visible)`.
    *   `tieneRepeticiones` (`eventMapping.ts`) recorre `7` días (`0..6`) y `categoryOf(ev)` normaliza a `'personal'`.
    *   Estado actual a adaptar: `AgendaBoard` inicializa `selectedDate` y `emptyEventForm` con `new Date()`, los ítems `<li>` de `dayEvents` carecen de `tabIndex` y `.eventItem` (`src/components/AgendaView.module.css`) usa `overflow: hidden`.
*   **`/notes` (`src/components/NotesView.tsx`, `src/components/notes/BujoCard.tsx`):** `getNoteTomo(note): string` devuelve `'02'` (`'tomo-02' | '02'`), `'03'` (`'tomo-03' | '03'`) o `'01'` por defecto (`activeTomo: string`). `TabType` filtra por `note.isReflection` junto al estado local `searchQuery`; `Pliego` muestra `activeNoteId` (`isEditingPliego`) y `BujoCard` cada `<article tabIndex={0}>` con `.cardActive` (`outline: 2px solid var(--color-focus); outline-offset: 2px;`), sin aceptar hoy `data-focus-id` en `BujoCardProps`.
*   **`/folders` (`src/components/FoldersView.tsx`):**
    *   `displayFolders` proyecta `folders` conservando sus IDs y `activeFolder` resuelve `userSelectedFolderId` con fallback a `displayFolders[0]`.
    *   `folderItems` mezcla `'note' | 'link' | 'file'` (`link.folderId === activeFolder.id`) mientras `filesStatus` (`'loading' | 'ready' | 'error'`) refleja IndexedDB.
    *   Debajo permanece montado `bookmarkGrid` con `<Papel as="article">` sin `tabIndex`, y `.ledgerTable` usa `border-collapse: collapse` dentro de `.ledgerTableWrapper` (`overflow-x: auto; overflow-y: hidden`).
*   **Shell y rutas (`src/App.tsx`, `src/routes/index.tsx`, `src/routes/ProtectedRoute.tsx`, `src/components/AppLayout.tsx`, `src/components/search/GlobalSearchModal.tsx`):**
    *   `ProtectedRoute` renderiza `<AppLayout>` alrededor de `<Outlet />` y envuelve únicamente `onViewChange` con `turnPage()` (`flushSync(() => startTransition(update))`, justificado en `src/utils/pageTurn.ts`).
    *   `src/routes/index.tsx` envuelve también en `turnPage()` las props `onNavigate` de `DashboardView` / `TodoView` y `onNavigateHome` de `NotFoundView` sobre rutas `React.lazy` en `<Suspense>`.
    *   `AppLayout` mantiene `isMoreOpen` (menú móvil `"Más"`, `role="menu"` sin `aria-modal`) y `searchTriggerRef`; `'dashboard'` e `'integrations'` no persisten filtros.
    *   `GlobalSearchModal` consume `GroupedSearchResults` (`SearchResultItem[]`) de `SearchService` (`src/services/searchService.ts`, `SearchResultType`: `'todo' | 'event' | 'note' | 'goal' | 'planner' | 'link'`).
*   **Persistencia y utilidades (`src/services/storage.ts`, `sileo`, hooks y fechas):**
    *   `StorageService.saveTodo`, `savePlanner` y `saveEvent` retornan `boolean` (`false` ante `QuotaExceededError`); `QuickActionModal`, `"+ Nueva Nota"` en `AppLayout` y `VaultModal` (`onProfileRestored`) invocan `refrescarContenido()` (`key={contenidoVersion}`); `confirmar.ts` usa `sileo` (`10 s`).
    *   `useDialogFocus` usa `useEffect` pasivo capturando `opener` por `useState`; `useEscapeKey` sincroniza su ref en `useEffect`; `useHoy()` entrega el `Date` local actual y `src/utils/localDate.ts` exporta `addDaysToDateStr`, `toLocalDateStr` e `isoWeekKey`.

### 1. Arquitectura de Módulos y Límites (DAG)

Se preservan límites acíclicos claros para los módulos introducidos: `src/types/index.ts` no importa módulos internos (`FilterStatus`, `CategoryFilter` y `TabType` se trasladan allí y se re-exportan en sus componentes origen por retrocompatibilidad), `src/utils/` (`sessionNavigation.ts`, `useTargetLanding.ts`) no importa `components/` ni `react-router-dom`, y `todoPromotion.ts` vive en `src/components/todo/` porque reutiliza `src/components/agenda/eventForm.ts`. Asimismo, `SessionNavProvider` se aísla en `src/utils/SessionNavProvider.tsx` para cumplir `react-refresh/only-export-components` (`eslint-plugin-react-refresh`), y todas las vistas permanecen libres de `react-router-dom`:

```text
ProtectedRoute (key={activeProfile.id})
  └─ SessionNavProvider (src/utils/SessionNavProvider.tsx; consume contexto de sessionNavigation.ts)
       └─ AppLayout (cierra isMoreOpen y bloquea si hay [aria-modal="true"]; limpia pendingJump en nav/popstate)
            ├─ GlobalSearchModal ──(runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => onClose())) + setPendingJump)──┐
            └─ <React.Fragment key={contenidoVersion}>                                                                         │
                 └─ <Suspense> -> *View (Todo, Planner, Agenda, Notes, Folders) <──────────────────────────────────────────────┘
                                     ├─ useSessionFilter (fallback estable useState + initialStateRef en useEffect)
                                     ├─ useTargetLanding -> runWithSuppressedDialogFocusRestore + [data-focus-id]
                                     └─ TodoEditModal (en TodoView; tira colapsable fuera del <form>)
                                          ├─ todoPromotion.ts (en src/components/todo/) -> onSave(updated, { keepOpen: true }) + savePlanner/saveEvent
                                          └─ "Ver en Planner/Agenda" -> runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => onClose())) + onNavigateToTarget
```

### 2. Shell Context en Memoria (`src/utils/SessionNavProvider.tsx` y `src/utils/sessionNavigation.ts`)

*   **Ciclo de vida del proveedor:** `SessionNavProvider` (`src/utils/SessionNavProvider.tsx`) se monta en `ProtectedRoute.tsx` con `key={activeProfile.id}` envolviendo a `AppLayout`, mientras `src/utils/sessionNavigation.ts` aloja el contexto y los hooks. Al bloquear (`activeProfile === null`), cambiar de perfil o desmontar la sesión, React destruye el contexto y reinicia el estado en memoria sin usar `sessionStorage` ni `localStorage`.
*   **Reset en restauración de bóveda y estabilidad de callbacks:** En `AppLayout` (`onProfileRestored`), `sessionNav?.resetFilters()` reinicia `filters` a `{}` y `pendingJump` a `null` antes de invocar `refrescarContenido()`. `SessionNavProvider` memoiza `setViewFilter`, `setPendingJump`, `clearPendingJump` y `resetFilters` mediante `useCallback(..., [])` (usando actualizaciones funcionales de `useState`), cumpliendo `react-hooks/exhaustive-deps` en consumidores como `AppLayout`, `useTargetLanding` y vistas que pasen el setter a efectos/callbacks.
*   **API de hooks y estabilidad referencial:**
    *   `useSessionNavigation()` devuelve `null` sin Provider, o `{ pendingJump, setPendingJump, clearPendingJump, resetFilters }` (con `nonce` incremental asignado por `setPendingJump`).
    *   `useSessionFilter<K extends keyof SessionViewFilters>(view: K, initialState: () => NonNullable<SessionViewFilters[K]>)` mantiene `const [fallbackState, setFallbackState] = useState(initialState)` para estabilidad referencial y retorna `sessionNav ? (filters[view] ?? fallbackState) : fallbackState`.
    *   En escritura, extrae `const setViewFilter = sessionNav?.setViewFilter;` y memoiza `setFilter` con `useCallback(..., [setViewFilter, view])`, evitando recrearlo cuando cambian `filters` o `pendingJump`.
    *   Si `setViewFilter` no existe, `setFilter` delega en `setFallbackState(nextOrUpdater)`; si existe, le pasa el thunk `() => initialStateRef.current()` en lugar del objeto ref para evitar aliasing de `.current` bajo React Compiler.
    *   `initialStateRef` se sincroniza dentro de `useEffect` (`react-hooks/refs`), de modo que `SessionNavProvider` resuelve `const base = prev[view] ?? getFallback()` en primera visita sin leer refs durante el render.
    *   Los IDs restaurados (`selectedAreaId`, `selectedFolderId`, `activeNoteId`) se reconcilian en render contra las colecciones actuales (en `TodoView`, `effectiveSelectedAreaId` antes de `areaFilteredTodos`), evitando efectos que compitan con `onBeforeLand` / `pinnedTarget`.
*   **Filtros alojados por vista (`SessionViewFilters`, acotados a `5` claves fijas):**
    *   `todo`: `{ selectedAreaId: string; filterStatus: FilterStatus }`
    *   `planner`: `{ weekOffset: number; priorityFilter: 'todas' | Priority }`
    *   `agenda`: `{ filter: CategoryFilter; selectedDate: string }`
    *   `notes`: `{ activeTomo: string; activeTab: TabType; activeNoteId: string | null }` (sin persistir `searchQuery`)
    *   `folders`: `{ selectedFolderId: string | null }` (respalda `userSelectedFolderId`)

### 3. Supresión Selectiva de Retorno de Foco (`useDialogFocus` + `AppLayout` + `pageTurn`)

*   **Helper de flush síncrono (`src/utils/pageTurn.ts`):** Exportar `flushViewUpdate(fn: () => void): void` junto a `turnPage`, centralizando en un único archivo el `flushSync(fn)` justificado bajo `@eslint-react/dom-no-flush-sync` para cerrar diálogos antes de `turnPage()` o aplicar `onBeforeLand`.
*   **Mecanismo único en `src/utils/useDialogFocus.ts` (`useLayoutEffect`):**
    *   Cambiar el `useEffect` interno de `useDialogFocus` a **`useLayoutEffect`** sin modificar su firma pública `useDialogFocus(active = true)` ni diferir la supresión a timers asíncronos.
    *   Exportar `runWithSuppressedDialogFocusRestore(fn: () => void)` guardando y restaurando el estado previo en `try/finally` (`const prev = suppressed; suppressed = true; try { fn(); } finally { suppressed = prev; }`) para tolerar llamadas anidadas. Gracias a `useLayoutEffect`, cuando `fn()` ejecuta `flushViewUpdate(...)` para cerrar o desmontar un diálogo en navegador real, su función de limpieza corre síncronamente dentro del bloque protegido y omite `previous.focus()` sin afectar otros diálogos. Al cerrarse un modal por `Escape`, botón de cierre o clic en el velo, esa limpieza corre fuera del wrapper y devuelve el foco al elemento disparador.
*   **Guardia y limpieza en `AppLayout.tsx` (bajo `SessionNavProvider`):**
    *   El listener global (`handleKeyDown`) incluye `[isSearchOpen]` en las dependencias de su `useEffect` para evitar referencias obsoletas en el closure.
    *   Al inicio de `handleKeyDown`, retorna si `!isSearchOpen && document.querySelector('[aria-modal="true"]') !== null`, bloqueando tanto `Ctrl+K` como `/` sobre otros modales abiertos.
    *   Tanto el atajo como el botón disparador de búsqueda cierran el menú `"Más"` (`setIsMoreOpen(false)`) antes de abrir `GlobalSearchModal`, actualizando `aria-expanded` en su botón sin bloquear el cierre con `Escape`.
    *   Se elimina `searchTriggerRef` (sin foco forzado en `onNavigate` ni `onClose`): la restauración al cancelar recae únicamente en `useDialogFocus`.
    *   En la navegación manual por barra lateral o menú móvil, `AppLayout` invoca `sessionNav?.clearPendingJump()` antes de `onViewChange(view)`.
    *   Al montarse bajo `SessionNavProvider`, `AppLayout` sincroniza `prevViewRef` en `useEffect([currentView, pendingJump, clearPendingJump])`: si `prevViewRef.current !== currentView` (historial `popstate` o enlaces internos), actualiza la ref y limpia `pendingJump` cuando apunta a otra vista (`pendingJump.targetView !== currentView`).
    *   En `onNavigate` pasado a `GlobalSearchModal`, omite `onViewChange(view)` cuando `view === currentView`.
*   **Secuencia canónica de cierre síncrono y navegación:**
    *   En `GlobalSearchModal` (al elegir resultado): primero registra `sessionNav?.setPendingJump(...)`, luego ejecuta `runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => onClose()))` y finalmente invoca `onNavigate(item.targetView)`.
    *   En `TodoEditModal` (al pulsar `"Ver en Planner"` / `"Ver en Agenda"` cuando `onNavigateToTarget` existe): primero ejecuta `runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => onClose()))` y después invoca `onNavigateToTarget(...)` (pues `onNavigateToTarget` en `TodoView` registra `pendingJump` y navega inmediatamente mediante `onNavigate`, que dispara `turnPage()`).
    *   En ambos flujos, `flushViewUpdate` desmonta el diálogo síncronamente antes de `turnPage()` para no capturar el velo abierto, mientras `runWithSuppressedDialogFocusRestore` suprime el retorno de foco al disparador.

### 4. Transporte `pendingJump`, `pinnedTarget` y Hook de Aterrizaje (`useTargetLanding`)

*   **Estructura `PendingJump`:** `{ targetView: ViewType; entityType: NavigationTargetType; entityId: string; nonce: number }`, donde `nonce` permite disparar aterrizajes repetidos en una vista ya montada.
*   **Firma y contrato de `useTargetLanding`:**
    *   Recibe `{ view, entityTypes, ready, exists, onBeforeLand, containerRef }` (`containerRef` enlazado a la raíz de `TodoView`, `PlannerView`, `AgendaBoard`, `NotesView` o `FoldersView`; `ready` en `true` en lecturas síncronas o `filesStatus !== 'loading'` en `FoldersView`).
    *   Devuelve `{ pinnedTarget, isPinned, clearPinnedTarget, landNonce }` (`pinnedTarget: { entityType: NavigationTargetType; entityId: string } | null`).
    *   Sincroniza `entityTypesRef.current`, `existsRef.current` y `onBeforeLandRef.current` en un `useEffect` sin array de dependencias (patrón `src/utils/useEscapeKey.ts`) declarado **antes** del efecto de Fase 1.
    *   **Fase 1 (`useEffect` sobre `[pendingJump, ready, view, clearPendingJump]` -> `queueMicrotask` cancelable):**
        *   Si `pendingJump?.targetView === view` y `ready === true`, valida `entityTypesRef.current.includes(pendingJump.entityType) && existsRef.current(pendingJump)`.
        *   Si el ítem no existe, limpia `pendingJump` y `pinnedTarget` sin mover el foco.
        *   Si existe, ejecuta `runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => { onBeforeLandRef.current(pendingJump); setPendingLanding(...); setPinnedTarget(...); setLandNonce(n => n + 1); }))` y llama a `clearPendingJump()`.
    *   **Fase 2 (`useEffect` sobre `[pendingLanding, clearHighlight, containerRef]` -> `requestAnimationFrame` cancelable) y limpieza independiente:**
        *   Busca el nodo destino recorriendo `containerRef.current.querySelectorAll('[data-focus-id]')` con comparación exacta `getAttribute('data-focus-id') === targetKey`, evitando interpolar IDs importados en un selector CSS (`SyntaxError`).
        *   Limpia `pendingLanding = null` sin cancelar temporizadores en la limpieza de Fase 2.
        *   Si `el === null` (modal `PlannerBlockModal` abierto para bloque `mensual`), finaliza sin desplazamiento porque `useDialogFocus` ya enfoca el modal.
        *   Si `el !== null`, ejecuta `clearHighlight()`, desplaza con `typeof el.scrollIntoView === 'function'` (`{ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }`), activa `[data-landing-highlight='true']` y enfoca con `el.focus({ preventScroll: true })`.
        *   Una ref independiente (`highlightCleanupRef`) administra el temporizador de `2500 ms` y los listeners `{ once: true }` (`pointerdown` / `keydown`), encapsulada en `clearHighlight = useCallback(() => { highlightCleanupRef.current?.(); highlightCleanupRef.current = null; }, [])` y registrada al desmontar en `useEffect(() => clearHighlight, [clearHighlight])`.
*   **Interacción con `turnPage()` y carga diferida:**
    *   Cuando el destino depende de un chunk `React.lazy` o de IndexedDB (`filesStatus === 'loading'`), el modal origen cierra sin restaurar foco, dejando el foco transitoriamente en `document.body` (pulsar `Tab` reingresa por el enlace de salto de `AppLayout`).
    *   Al resolverse `turnPage()` y completarse la carga de la vista, el `requestAnimationFrame` de Fase 2 desplaza la vista y enfoca el elemento destino.
*   **Regla de limpieza de `pinnedTarget`:** **`clearPinnedTarget()` se invoca únicamente dentro de handlers de usuario**, nunca dentro de un `useEffect` reactivo:
    *   **`/todo`:** en `TodoAreaTabs` y cambios de filtro de estado.
    *   **`/planner`:** en cambios de semana y filtro de prioridad.
    *   **`/agenda`:** en `setFilter`, `selectDay`, `handleGoToDate` y en `handleEventClick` solo si el evento pulsado difiere del elemento fijado (`!isPinned('event', evId)`), evitando ocultar el evento fijado al abrirlo en `EventFormPanel`.
    *   **`/notes`:** en cambios de `activeTomo`, `activeTab` y `searchQuery`.
    *   **`/folders`:** al seleccionar carpeta.
*   **Reglas de alineación y foco único por vista:**
    *   **`/todo` (`TodoView` + `TodoTaskList`):**
        *   Reconcilia `effectiveSelectedAreaId` antes de filtrar `areaFilteredTodos`.
        *   En `onBeforeLand`, cierra `editingTodo`, `isAreaModalOpen` y `setEditingDueDateId(null)`, alineando `selectedAreaId` a `'todas'` si estaba en `AreaIntegratedWorkspace`.
        *   Mantiene `filterStatus`, revela con `matchesFilter(t) || isPinned('todo', t.id)` y enfoca `data-focus-id="todo:${todo.id}"` (`tabIndex={-1}`, nunca en `TodoTopPriorities`).
    *   **`/planner` (`PlannerView` + `PlannerBlockCard` + `GoalsDrawer` + `HabitModal`):**
        *   `blockWeekKey(b, hoy)` (`src/services/storage.ts`) valida semana ISO (`1..53` e ida y vuelta) con respaldo a `isoWeekKey(hoy)` si falta o está corrupto. `PlannerView` pasa `hoy` en `weekBlocks`, `onBeforeLand`, `handleToggleBlock` y al editar bloques `'semanal'` (conservando `editingBlock.weekKey` al editar `'mensual'`).
        *   `exists` consulta `blocks` para `'planner'` y lee `StorageService.getGoals(profileId)` para `'goal'` (ya que `GoalsDrawer` posee el estado `goals`).
        *   En `onBeforeLand`, cierra `HabitModal` y reinicia `setIsModalOpen(false)` + `setEditingBlock(undefined)` antes de bifurcar según `entityType`.
        *   Propaga `landNonce` hacia `<PlannerSidebar>` -> `<GoalsDrawer>` como señal derivada en render para reiniciar `isModalOpen = false` sin `useEffect`.
        *   Extrae el contenido de los diálogos de `GoalsDrawer` y `HabitModal` (`HabitModalContent`) a subcomponentes montados solo cuando están abiertos, para que `useDialogFocus` se monte al abrir, capture el `opener` real con `useState` y gestione foco y restauración en `useLayoutEffect`.
        *   `HabitModalContent` permanece sin `key` dinámica y conserva su patrón actual de sincronización de `origen` en render (`estadoDerivadoDePropiedades.test.tsx`).
        *   Si es `'planner'`: para `'mensual'` abre `PlannerBlockModal` en edición; para `'semanal'` alinea `weekOffset` (`isoWeekOffset(hoy, blockWeekKey(block, hoy))`), revela con `isPinned('planner', b.id)` sin borrar `priorityFilter` y enfoca `data-focus-id="planner:${block.id}"` en `PlannerBlockCard` (`<div tabIndex={-1}>`).
        *   Si es `'goal'`, enfoca `data-focus-id="goal:${goal.id}"` en `<GoalCard tabIndex={-1}>`.
    *   **`/agenda` (`AgendaView` / `AgendaBoard`):**
        *   Obtiene `selectedDate` desde `useSessionFilter('agenda', () => ({ filter: 'todas', selectedDate: toLocalDateStr(hoy) }))` (con `useHoy()` como fecha por defecto) e inicializa `gotoValue` y `emptyEventForm(selectedDate)` con ese valor activo.
        *   Sincroniza `<FullCalendar>` vía `useEffect([selectedDate, landNonce])` con guarda `prevLandNonceRef` (fuera de `flushViewUpdate`), de modo que `gotoDate` corra solo cuando `landNonce` se incremente tras aterrizar y nunca en montaje ni en selección manual.
        *   Mantiene `visible` filtrado solo por categoría para `IcsService.exportToIcs(visible)`, deriva `calendarEvents` (`visible` más `isPinned('event', ev.id)`) para `<FullCalendar>` y filtra `dayEvents` desde `calendarEvents` con `occursOn(ev, selectedDate) || (isPinned('event', ev.id) && selectedDate === (parseLocalDate(ev.date) ? ev.date : todayStr))` (asegurando presencia en `dayEvents` aun ante `ev.date` corrupta).
        *   En `onBeforeLand`, resuelve `targetDate = findLandingDate(ev, selectedDate, todayStr)` (`src/components/agenda/eventMapping.ts`), actualiza `selectedDate` y `setGotoValue(targetDate)`, sincroniza el formulario con `setForm(f => (f.editingId ? emptyEventForm(targetDate) : { ...f, date: targetDate }))` para alinear `"Nuevo evento para ..."` con la fecha activa, y enfoca `data-focus-id="event:${ev.id}"` (`<li tabIndex={-1}>`).
        *   Validación previa en `occursOn` y `findLandingDate` (`src/components/agenda/eventMapping.ts`) mediante `parseLocalDate`: ambos descartan `ev.recurrence?.until` inválida para evitar divergencias por comparación ASCII; además, `findLandingDate` sustituye `ev.date` inválida por `todayStr` (`validEvDate`).
        *   Ramas de `findLandingDate` (todas devuelven `validEvDate` como respaldo final):
            *   Sin recurrencia (`!ev.recurrence`): retorna `validEvDate`.
            *   Ocurrencia en fecha activa (`occursOn(ev, selectedDate)`): conserva `selectedDate`.
            *   Serie expirada (`validUntil && todayStr > validUntil`): explora hacia atrás hasta `7` días desde `validUntil` (con tope `>= validEvDate`), o retorna `validEvDate`.
            *   Serie activa hoy (`todayStr >= validEvDate && (!validUntil || todayStr <= validUntil)`): explora `7` días adelante desde `todayStr` (`<= validUntil`); si no encuentra, explora hacia atrás hasta `7` días (`>= validEvDate`), o retorna `validEvDate`.
            *   Serie futura (`validEvDate > todayStr`): explora `7` días adelante desde `validEvDate` (`<= validUntil` cuando existe), o retorna `validEvDate`.
    *   **`/notes` (`NotesView.tsx` + `src/components/notes/BujoCard.tsx`):**
        *   En `onBeforeLand`, cierra el modal de nota si estaba abierto, fija `activeTomo = getNoteTomo(note)`, `activeNoteId = note.id`, `isEditingPliego = false` y sincroniza `setPliegoDraftTitle(note.title)` + `setPliegoDraftContent(note.content)` (igual que `handleSelectActiveNote`), evitando que `"Guardar Pliego"` sobrescriba el título destino con un borrador previo.
        *   Conserva `activeTab` revelando `isPinned('note', n.id)` por encima de `activeTab` y `searchQuery`.
        *   Añade `'data-focus-id'?: string` a `BujoCardProps` reenviado a `<Papel>`, y enfoca `[data-focus-id="note:${note.id}"]`.
    *   **`/folders` (`FoldersView`):**
        *   Tras esperar `ready: filesStatus !== 'loading'` y cerrar modales locales, valida existencia en `links` y determina si es huérfano (`!folders.some(f => f.id === link.folderId)`).
        *   Si la carpeta existe, asigna `userSelectedFolderId = link.folderId`; si es huérfano, conserva `userSelectedFolderId`.
        *   La tabla asigna `data-focus-id="link:${item.id}"` (`<tr tabIndex={-1}>`) solo cuando `item.type === 'link'`, mientras `bookmarkGrid` usa `data-focus-id="link-card:${link.id}"` si la carpeta existe (evitando colisión con `link:${item.id}` durante la búsqueda sobre `[data-focus-id]`) o `data-focus-id="link:${link.id}"` (`tabIndex={-1}`) si es huérfano.

#### Desplazamiento, Resaltado y Foco en `src/index.css` (`WCAG 2.4.7 / 2.4.11 / 1.4.11`)

*   Ampliar `html { scroll-padding-top: 72px; }` en [src/index.css](../../src/index.css) agregando `scroll-padding-bottom: 72px;` para escritorio y dar holgura inferior equivalente (en móvil `<= 768px` ya existe esa holgura para la barra fija inferior).
*   Reglas de resaltado y foco en [src/index.css](../../src/index.css), con especificidad superior a `(0, 1, 0)` en CSS Modules, color `var(--color-focus)` (`#8e1ea2` claro / `#E4A8DF` oscuro) y sin `animation: infinite` ni `border-left >= 3px solid` (las comprobaciones de contraste figuran en `Non-Functional Requirements`):

| Objetivo / Selector Base | Resaltado (`[data-landing-highlight='true']`) | Foco (`:focus-visible`) |
| :--- | :--- | :--- |
| Contenedores estándar (`[data-focus-id]:not(tr):not([data-forma])`) | `background-color: var(--color-primary-light); outline: 2px solid var(--color-focus); outline-offset: -2px;` | `outline-offset: -2px;` (evita recorte bajo `overflow: hidden` en `.todoItem` y `.eventItem` al expirar el resaltado) |
| Tarjetas `<Papel>` (`[data-focus-id][data-forma]`) | `outline: 2px solid var(--color-focus); outline-offset: 2px;` + `> [data-tinte]` con `background-color: var(--color-primary-light); background-image: radial-gradient(var(--color-grid-bujo) 0.65px, transparent 0.65px), var(--fibra); background-size: 16px 16px, 240px 240px;` | Regla base de `:focus-visible` (sin suprimir `--tono-fuerte` fuera del aterrizaje) |
| Filas de tabla (`[data-focus-id]:is(tr)`) | En `> td`: `background-color: var(--color-primary-light);` y `box-shadow: inset 0 2px 0 var(--color-focus), inset 0 -2px 0 var(--color-focus);` (bordes izquierdo/derecho en `:first-child`, `:last-child` y `:only-child` repitiendo superior e inferior) | En `tr:focus-visible`: `outline: none;` (compatible con `border-collapse: collapse`); en `> td`: mismo perímetro `box-shadow: inset` sin relleno `background-color` |

*   El resaltado permanece `2500 ms` (o hasta desmontar / primer `pointerdown` / `keydown`) y provee señal visual al enfocar nodos `tabIndex={-1}` cuando el navegador no activa `:focus-visible` tras una interacción por puntero.

### 5. Promoción Integrada en `TodoEditModal` y Manejo de `Escape`

*   **Tira colapsable fuera del `<form>` (`activePromotion: null | 'planner' | 'agenda'`):**
    *   Se ubica debajo del `<form onSubmit={handleSubmit}>` dentro de `.modalCard`, sin anidar `<form>` ni disparar `"Guardar cambios"` con `Enter`.
    *   Renderiza `"Llevar a Planner"` y `"Agendar en Agenda"` (`type="button"`) con `aria-expanded={activePromotion === destino}` y `aria-controls={panelId}` mientras el destino no haya sido promovido.
    *   Una vez creado el elemento (`promotedPlannerId` / `promotedAgendaId`), el botón cambia a `"Ver en Planner"` / `"Ver en Agenda"` y omite `aria-expanded` y `aria-controls`.
    *   Un único helper de repliegue de la tira limpia cualquier error `role="alert"` previo tanto al alternar `activePromotion` como al pulsar `Escape`.
    *   `TodoEditModal` acepta `profileId?: string` (opcional con respaldo `todo.profileId` para compatibilidad en tests aislados) e invoca incondicionalmente `const defaultHoy = useHoy()` antes de derivar `const effectiveHoy = hoy ?? defaultHoy` (cumpliendo `react-hooks/rules-of-hooks`).
    *   Regla compartida de fecha para Planner y Agenda: al abrir una tira (`activePromotion`), inicializa su campo `date` desde `parseLocalDate(draftDueDate) ? draftDueDate : toLocalDateStr(effectiveHoy)`, y ambos constructores exigen fecha de calendario válida mediante `parseLocalDate(date)`. En Agenda, además inicializa la categoría no editada con `mapAreaNameToEventCategory` sobre `draftAreaId`.
    *   Planner lee `title` (`draftTitle.trim()`) y `priority` (`draftPriority`) en vivo del borrador, junto con estado propio de la tira (`timeSlot`, `date`, `notes`).
    *   Agenda deriva `agendaTitle = agendaTitleEdited ? manualAgendaTitle : draftTitle.trim().slice(0, 120)` permitiendo edición manual en la tira tras modificarlo.
    *   El aviso de truncado (`MAX_TITLE_LENGTH = 120`) se muestra solo mientras `draftTitle.trim().length > 120 && (!agendaTitleEdited || agendaTitle.length === MAX_TITLE_LENGTH)`.
    *   En `src/components/TodoView.module.css`, `.modalCard` cambia a `max-height: 90dvh; overflow-y: auto` y las filas de acciones y horarios usan `flex-wrap: wrap` (compatible con anchos internos `~295px` en móvil `375px`), preservando `:focus-visible` y objetivos táctiles `>= 44px`.
*   **Jerarquía de `Escape`:** Un único `useEscapeKey` en `TodoEditModal`: si `activePromotion !== null`, invoca el helper de repliegue (limpiando alertas de la tira) y devuelve el foco al botón disparador; si `activePromotion === null`, invoca `onClose()`.
*   **Helpers de fecha en `src/utils/localDate.ts` y orden de validación/guardado:** En `src/utils/localDate.ts` se añaden `parseLocalDate` (valida mes/día reales en hora local sin UTC) e `isoWeekOffset` (diferencia calendario de semanas ISO). Al confirmar la tira:
    1. **Validación previa:** Valida `draftTitle.trim()` (`'El título es obligatorio'`) y el constructor destino en `src/components/todo/todoPromotion.ts` (`buildPlannerBlockFromTodo` o `buildAgendaEventFromTodo` bajo la regla compartida de fecha). Todo `{ ok: false, error }` muestra mensaje inline con `role="alert"` dentro de la tira y aborta sin guardar tarea ni destino.
    2. **Guardado condicional del borrador:**
        *   Compara `{ title: draftTitle.trim(), areaId: draftAreaId, priority: draftPriority, dueDate: draftDueDate || undefined }` contra `{ title: todo.title, areaId: todo.areaId, priority: todo.priority, dueDate: todo.dueDate || undefined }` para evitar escrituras ante `""` heredado.
        *   Solo si hubo cambios, llama a `onSave(updatedDraft, { keepOpen: true })`; `handleSaveTodoEdit` en `TodoView` pasa a devolver `boolean`, actualiza `setEditingTodo(updated)` y `loadData()` sin emitir `"Tarea actualizada"`.
        *   En `"Guardar cambios"`, si `onSave(...) === false`, muestra `role="alert"` y mantiene el modal abierto.
    3. **Persistencia del destino:** Guarda vía `StorageService.savePlanner` o `StorageService.saveEvent` con IDs únicos (`crypto.randomUUID()` / `Date.now()` + sufijo aleatorio `crypto.getRandomValues`). Nota no atómica: si `onSave(..., { keepOpen: true })` guarda el borrador y luego falla el destino por cuota, la tarea editada queda guardada sin marcar promoción realizada.
*   **Mapeo de campos (`src/components/todo/todoPromotion.ts`):**
    *   **Planner (`PlannerBlock`):** `timeSlot` editable (`'mañana' | 'tarde' | 'noche' | 'meta'`, valor por defecto `'mañana'`), `date` (fecha de la tira bajo la regla compartida), `notes` (`notes.trim() || undefined`), `title: draftTitle.trim()`, `priority: draftPriority`, `period: 'semanal'`, `completed: false`, `dayOfWeek` y `weekKey` locales derivados de `parseLocalDate(date)`.
    *   **Agenda (`AgendaEvent`):** Reutiliza `defaultEndTime` de `src/utils/localDate.ts` junto con `MAX_TITLE_LENGTH` (`120`) y `validateEventForm` de `src/components/agenda/eventForm.ts` (evitando importar `components/` desde `utils/` al alojar `todoPromotion.ts` en `src/components/todo/`):
        *   Fija `title = agendaTitle` y valida `date` (bajo la regla compartida) antes de `validateEventForm`.
        *   En horarios: si solo se indica `startTime`, autocompleta `endTime = defaultEndTime(startTime)`; si solo se indica `endTime`, `validateEventForm` rechaza; si ambos están vacíos, asigna `allDay: true`.
        *   Normaliza `notes: notes.trim() || undefined` y mapea `category` vía `mapAreaNameToEventCategory` (NFD sin diacríticos y minúsculas: `'trabajo'`, `'estudio'|'estudios' -> 'estudio'`, `'universidad'`, `'personal'`, `'urgente'`, otro -> `'personal'`).
*   **Confirmación, error de cuota y salto:**
    *   Si `onSave(...) === false`, `savePlanner` devuelve `false` o `saveEvent` devuelve `false` (`QuotaExceededError`), la tira permanece abierta con aviso `role="alert"` permitiendo reintentar.
    *   En éxito: repliega la tira, guarda `promotedPlannerId` / `promotedAgendaId` con bloqueo contra doble envío, emite un único `sileo.success` y llama a `onPromoted?.()` (`loadData()`).
    *   Tras promover, el botón del destino cambia a `"Ver en Planner"` / `"Ver en Agenda"`, omite `aria-expanded` y `aria-controls` y queda deshabilitado si `onNavigateToTarget` es `undefined` (condición `Boolean(onNavigate && sessionNav)` en `TodoView`).
    *   Foco al confirmar: mueve el foco vía `requestAnimationFrame` al botón de salto (o a `"Cancelar"` si está deshabilitado), guardando el ID de frame en una ref que cancela al desmontar y verificando `isConnected` antes de `.focus()`.
    *   Salto directo: al pulsar `"Ver en Planner"` / `"Ver en Agenda"`, aplica la secuencia canónica de cierre síncrono de §3 antes de invocar `onNavigateToTarget(...)`.

## Non-Functional Requirements

*   **Seguridad y Privacidad (OWASP A01 / A07):** Sin `sessionStorage` ni nuevas claves en `localStorage`; montar `SessionNavProvider` con `key={activeProfile.id}` en `ProtectedRoute` aísla y descarta en memoria los filtros y `pendingJump` de cada sesión al bloquear con PIN o cambiar de perfil, mientras `StorageService` mantiene el aislamiento persistente por `profileId`.
*   **Rendimiento, Límites Acotados y Compuerta de Bundle:** Cero nuevas dependencias npm en runtime; estado de navegación limitado a `5` claves fijas en `SessionViewFilters` y exploración temporal acotada a `7` días en `findLandingDate`; impacto inicial en `dist/index.html` sujeto a `PRESUPUESTO_KB: 400` (`<= 400 KB` gzip en [.github/workflows/ci.yml](../../.github/workflows/ci.yml)).
*   **Accesibilidad y Materialidad ([DESIGN.md](../../DESIGN.md) + WCAG 2.2 AA / 2.5.5):**
    *   **Controles y materialidad:** Botones y campos nuevos `>= 44x44px`, layout `flex-wrap: wrap`, atributos `aria-expanded` / `aria-controls` en la tira colapsable y sin blanco puro `#FFFFFF` en fondos nuevos de lienzos ni tarjetas.
    *   **Contraste y movimiento:** Soporte de `prefers-reduced-motion`, señal visual con `var(--color-focus)` en `[data-focus-id]` y cobertura automatizada de `--color-focus` oscuro (`#E4A8DF >= 3:1`) sobre superficies base oscuras y tintes `--papel-*` en [textTokensContrast.test.ts](../../src/tests/textTokensContrast.test.ts).
    *   **Verificación manual previa al merge:** Comprobar el contraste de `--color-focus` sobre `--color-primary-light` en ambos temas (`#8e1ea2` claro y `#E4A8DF` oscuro) y auditar las reglas añadidas a `src/index.css` frente a las restricciones de `outline`, `animation` y `border-left` que `antislopMotion.test.ts` y `ui-a11y-focus.test.tsx` verifican solo en `src/components/**/*.module.css`.
*   **Compatibilidad hacia atrás:** Cero cambios al esquema `.json` / `.vault`, `StorageService` (firmas previas siguen funcionando con `hoy = new Date()` opcional en `blockWeekKey`), `useDialogFocus(active)` o `confirmar.ts`.

## Risks & Mitigations

| Riesgo / Modo de Fallo | Impacto | Mitigación Concreta |
| :--- | :--- | :--- |
| **Fuga de sesión al bloquear con PIN o cambiar de perfil (OWASP A01/A07)** | Filtros activos o `pendingJump` del perfil A visibles en el perfil B o tras bloquear. | Montar `SessionNavProvider` con `key={activeProfile.id}` en `ProtectedRoute` para destruir y reiniciar la instancia en memoria; `onProfileRestored` invoca `resetFilters()`. |
| **Foco transitorio durante carga `React.lazy` / IndexedDB** | Al cerrar el modal origen mientras carga `<RouteLoadingFallback />` o `filesStatus === 'loading'`, el foco queda transitoriamente en `document.body` (fuera de `#root`; pulsar `Tab` reingresa por el enlace de salto). | `useTargetLanding` espera a `ready === true` (`filesStatus !== 'loading'` en `/folders`) antes de enfocar el destino. |
| **Salto obsoleto abandonado al navegar manualmente** | Un `pendingJump` no consumido dispararía un salto inesperado si el usuario cambia de ruta mientras cargaba el destino. | `AppLayout` limpia `pendingJump` en navegación manual o ante `prevViewRef.current !== currentView`. |
| **Captura de `turnPage()` con velo abierto** | Si `onClose()` queda en un batch pendiente al llamar a `turnPage()`, `startViewTransition` captura el modal aún montado. | `GlobalSearchModal` y `TodoEditModal` ejecutan la secuencia canónica de cierre síncrono de §3 antes de navegar. |
| **Snapshot previo al scroll o transición en misma vista** | `turnPage()` toma snapshot antes del scroll posterior al montaje y animaría saltos dentro de la vista actual. | `AppLayout` omite `onViewChange(view)` en la misma vista (`ProtectedRoute` no llama `turnPage()`); Fase 2 aplica desplazamiento y resaltado tras el montaje. |
| **Modales abiertos en la misma vista** | Diálogos locales (`aria-modal`, `isMoreOpen`, `HabitModal`, modal de `GoalsDrawer`) bloquearían el elemento aterrizado en la misma vista. | `AppLayout` cierra `isMoreOpen` e ignora `Ctrl+K` / `/` con `[aria-modal="true"]`; cada vista cierra sus modales en `onBeforeLand`, y `GoalsDrawer` / `HabitModalContent` (sin `key` dinámica) montan al abrir. |
| **Edición inline o borrador desfasado al aterrizar** | Un input de fecha abierto en `/todo`, un formulario editado en `/agenda` o un `pliegoDraftTitle` previo en `/notes` desincronizarían o sobrescribirían el destino. | `onBeforeLand` limpia `editingDueDateId` en `/todo`, actualiza `form` en `/agenda` y sincroniza `isEditingPliego` / `pliegoDraftTitle` / `pliegoDraftContent` en `/notes`. |
| **Temporización de `useDialogFocus` y `gotoDate` ante `flushSync`** | Un `useEffect` pasivo en `useDialogFocus` correría después del `try/finally` en navegador real; `gotoDate` dentro de `flushSync` chocaría con FullCalendar. | `useDialogFocus` migra a `useLayoutEffect` ejecutando la limpieza dentro de `runWithSuppressedDialogFocusRestore`; `AgendaBoard` llama a `gotoDate` vía `useEffect([selectedDate, landNonce])` tras el commit. |
| **Colisiones CSS de resaltado y `:focus-visible`** | `--tono-fuerte` / `.sombra` de `<Papel>`, `overflow: hidden` en `.todoItem`/`.eventItem` y `:focus-visible` en `<tr>` recortarían o suprimirían el indicador de foco al expirar el resaltado. | `src/index.css` usa `:not(tr):not([data-forma])` (`outline-offset: -2px` en resaltado y `:focus-visible`), `> [data-tinte]` (`background-size`) en `<Papel>`, y `outline: none` en `tr:focus-visible` con perímetro completo `box-shadow: inset` sobre `> td`. |
| **Violaciones de hooks o `react-refresh` (`eslint`)** | `react-hooks/refs`, `exhaustive-deps` y `react-refresh/only-export-components` fallan `eslint . --max-warnings=0` al leer `.current` en render/limpieza o exportar hooks junto a componentes. | Separar `SessionNavProvider.tsx` de `sessionNavigation.ts`, encapsular limpieza en `clearHighlight`, referenciar `landNonce` en `gotoDate`, memoizar `setFilter` con `[setViewFilter, view]` y sincronizar refs en `useEffect` previos. |
| **`setState` en efecto o uso de `flushSync` (`oxlint` / `@eslint-react`)** | `oxlint --deny-warnings` y `@eslint-react/dom-no-flush-sync` rechazan actualizaciones síncronas dentro de efectos y llamadas directas a `flushSync`. | Desacoplar Fase 1 (`queueMicrotask`) y Fase 2 (`requestAnimationFrame`) en `useTargetLanding`, y centralizar `flushViewUpdate` en `src/utils/pageTurn.ts`. |
| **Elemento destino eliminado antes del aterrizaje** | `pendingJump` apunta a un ID inexistente tras borrado previo o enlace obsoleto. | Fase 1 valida `existsRef.current(pendingJump)`; si falta, limpia `pendingJump` y `pinnedTarget` sin mover foco. |
| **`weekKey` corrupto o respaldo restaurado** | Un `weekKey` inválido produce `NaN` en Planner, o quedan filtros activos tras importar un respaldo en `VaultModal`. | `blockWeekKey` e `isoWeekOffset` validan semana ISO `1..53` e ida y vuelta (`isoWeekKey(hoy)` / respaldo `0`); `onProfileRestored` llama a `resetFilters()`. |
| **`localStorage` lleno (`QuotaExceededError`) al promover** | Pérdida de cambios del borrador o inconsistencia parcial tras guardar la tarea antes de fallar el destino. | Validar destino antes de guardar borrador; si `onSave(...) === false` o `savePlanner`/`saveEvent` retorna `false`, mantener modal y tira abiertos con `role="alert"` permitiendo reintentos (si falla solo el destino, la tarea ya editada permanece guardada). |
| **Acoplamiento de vistas al router o inversión hacia `components/`** | Introducir `react-router-dom` en vistas o importar `components/` desde `utils/` rompería tests aislados y los límites entre capas. | Mantener `SessionNavProvider.tsx`, `sessionNavigation.ts` y `useTargetLanding.ts` en `src/utils/` y `todoPromotion.ts` en `src/components/todo/` sin importar `react-router-dom`. |
| **Exceso de presupuesto de bundle (`dist/index.html`)** | Superar `400 KB` gzip en la entrada inicial al ampliar `SessionNavProvider` y `AppLayout`. | Cero nuevas dependencias npm; acotar el nuevo código en `SessionNavProvider.tsx`, `sessionNavigation.ts` y `AppLayout.tsx` sujeto a `PRESUPUESTO_KB: 400`. |

## Alternatives Considered

### Alternative A: Persistencia de filtros en `sessionStorage` por vista

*   **Pros:** Conserva el último filtro activo incluso tras recargar la pestaña (`F5`) y sobrevive a desmontajes completos en navegación completa.
*   **Cons:** Exige particionar claves por `profileId`, limpiarlas manualmente en `handleLockProfile`, `StorageService.deleteProfile` y restauración en `VaultModal` para cumplir OWASP A01/A07, además de obligar a limpiar `sessionStorage` en `src/tests/setup.ts` para evitar contaminación entre pruebas unitarias que reutilizan el mismo `profileId`.
*   **Reason for Rejection:** El estado dentro de un Context montado con `key={activeProfile.id}` bajo `ProtectedRoute` elimina la retención de filtros y `pendingJump` entre perfiles y simplifica la limpieza al bloquear, cambiar o restaurar perfil sin tocar `StorageService` ni `setup.ts`.

### Alternative B: Edición inline de título por doble clic en `/todo` y `/planner`

*   **Pros:** Permite corregir erratas en un título sin abrir `TodoEditModal` ni `PlannerBlockModal` y sin añadir botones nuevos en cada fila.
*   **Cons:** Duplica los botones de edición ya existentes (cuyo modal enfoca automáticamente el campo título), colisiona con `useEscapeKey` global en `window`, genera una condición de carrera entre `onBlur` y el clic en eliminar (`confirmar.ts`), dispara reglas `jsx-a11y/no-static-element-interactions` sobre texto estático y causa salto vertical dentro de `PlannerBlockCard` por la regla global `min-height: var(--tap-min)` (`44px`) en `src/index.css`.
*   **Reason for Rejection:** El coste de accesibilidad, manejo de eventos y regresiones visuales supera el beneficio frente al flujo existente con modales enfocados.

### Alternative C: Transporte del salto `Ctrl+K` mediante `react-router-dom` (`location.state` o `?focus=`)

*   **Pros:** Usa el historial del enrutador sin estado propio en un Context.
*   **Cons:** Acopla las vistas (`TodoView`, `PlannerView`, `AgendaView`, `NotesView`, `FoldersView`) a `react-router-dom`, rompiendo las suites de pruebas que montan vistas aisladas sin `<MemoryRouter>`, y obliga a modificar interfaces de props de `GlobalSearchModal` y `AppLayout`.
*   **Reason for Rejection:** Mantener las vistas desacopladas del router mediante `pendingJump` en el Context opcional preserva las pruebas aisladas y permite saltos dentro de la misma vista mediante `nonce`.

### Alternative D: Promoción en `TodoEditModal` mediante valores por defecto no editables, modales apilados o navegación inmediata

*   **Pros:** Crear sin confirmación intermedia reduce código en el modal; apilar `PlannerBlockModal` reutiliza el formulario de Planner; navegar al confirmar muestra el resultado al instante.
*   **Cons:** Los valores por defecto no editables impiden ajustar `timeSlot`, hora o `EventCategory` cuando falta fecha o área; apilar modales sobre `TodoEditModal` provoca cierre simultáneo al pulsar `Escape` en `useEscapeKey`; navegar al confirmar interrumpe la revisión secuencial de tareas en `/todo`.
*   **Reason for Rejection:** Una tira colapsable dentro de `TodoEditModal` permite ajustar franja, horario, categoría y truncado de `120` caracteres sin apilar modales ni abandonar `/todo`, ofreciendo un enlace opcional `"Ver en Planner"` / `"Ver en Agenda"` tras guardar.

### Alternative E: Sobrescribir todos los filtros secundarios persistidos al saltar desde `Ctrl+K`

*   **Pros:** Evita mantener un predicado temporal de revelación (`pinnedTarget`) en cada vista.
*   **Cons:** Borra silenciosamente los filtros secundarios del usuario (`filterStatus`, `priorityFilter`, `filter`, `activeTab`), de modo que al volver por la barra lateral el contexto de filtrado elegido desapareció.
*   **Reason for Rejection:** `pinnedTarget` revela el elemento buscado temporalmente conservando intactos los filtros secundarios (alineando dentro de `useSessionFilter` solo los contenedores/cursores necesarios como área, semana, fecha, tomo, nota o carpeta).

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `src/types/index.ts` (Modify)

*   **Type / Scope:** TypeScript Types
*   **Proposed Changes:** Mover y exportar en este archivo (manteniendo `types/` libre de dependencias internas y `utils/` libre de `components/`) los tipos de filtro `FilterStatus` (`'todas' | 'pendientes' | 'en_progreso' | 'completadas'`), `CategoryFilter` (`EventCategory | 'todas'`) y `TabType` (`'all' | 'reflections' | 'quick'`) con re-exportaciones en `TodoSections.tsx`, `eventMapping.ts` y `NotesView.tsx` por retrocompatibilidad. Añadir `NavigationTargetType` (`'todo' | 'event' | 'note' | 'goal' | 'planner' | 'link'`, 1:1 con `SearchResultType` de `src/services/searchService.ts`), `PendingJump` (`{ targetView: ViewType; entityType: NavigationTargetType; entityId: string; nonce: number }`) y `SessionViewFilters` para `todo`, `planner`, `agenda`, `notes` y `folders`.

#### 2. `src/utils/localDate.ts` y `src/services/storage.ts` (Modify)

*   **Type / Scope:** Date Utility & Storage Week Key Helper
*   **Proposed Changes:** Conservando `toLocalDateStr`, `addDaysToDateStr` e `isoWeekKey`, añadir `parseLocalDate(dateStr: string): Date | null` para parsear `'YYYY-MM-DD'` validando mes/día reales en hora local de pared sin desfase UTC, e `isoWeekOffset(fromDate: Date, targetWeekKey: string): number` (valida semana `1..53` mediante `/^\d{4}-W(\d{2})$/` más round-trip con `isoWeekKey`, usando diferencia calendario UTC al mediodía con fallback `0` ante formato inválido). En `src/services/storage.ts`, actualizar `blockWeekKey(block, hoy: Date = new Date())` validando `weekKey` ISO `1..53` + round-trip y devolviendo `isoWeekKey(hoy)` cuando falte o esté corrupto.

#### 3. `src/utils/SessionNavProvider.tsx` y `src/utils/sessionNavigation.ts` (Create)

*   **Type / Scope:** React Provider Component & Session Navigation Hooks (`react-refresh`-safe)
*   **Proposed Changes:** Separar `SessionNavProvider` (`src/utils/SessionNavProvider.tsx`, solo componente) del contexto y los hooks (`src/utils/sessionNavigation.ts`) para cumplir `react-refresh/only-export-components`. En `SessionNavProvider` (`key={activeProfile.id}`), memoizar `setViewFilter`, `setPendingJump`, `clearPendingJump` y `resetFilters` mediante `useCallback(..., [])` con actualizaciones funcionales. En `sessionNavigation.ts`, exportar `useSessionNavigation()` (`null` sin Provider; `{ pendingJump, setPendingJump, clearPendingJump, resetFilters }`) y `useSessionFilter<K extends keyof SessionViewFilters>(view: K, initialState: () => NonNullable<SessionViewFilters[K]>)`. Mantener `const [fallbackState, setFallbackState] = useState(initialState)` para estabilidad referencial; extraer `const setViewFilter = sessionNav?.setViewFilter;` y devolver `setFilter` memoizado con `useCallback(..., [setViewFilter, view])` (delegando en `setFallbackState` cuando `setViewFilter` es `undefined`, o invocando `setViewFilter(view, nextOrUpdater, () => initialStateRef.current())` sin pasar el objeto `RefObject` por contexto). Inicializar `const initialStateRef = useRef(initialState);` y actualizarlo dentro de `useEffect` (`react-hooks/refs`) para que `SessionNavProvider` resuelva `const base = prev[view] ?? getFallback()` en primera visita.

#### 4. `src/utils/pageTurn.ts` y `src/utils/useDialogFocus.ts` (Modify)

*   **Type / Scope:** View Transition Flush Helper & Accessibility Focus Hook
*   **Proposed Changes:** En `src/utils/pageTurn.ts`, exportar `flushViewUpdate(fn: () => void): void` reutilizando la justificación `@eslint-react/dom-no-flush-sync` ya presente para `turnPage`. En `src/utils/useDialogFocus.ts`, conservar intacta la firma `useDialogFocus(active = true)`, migrar su `useEffect` interno a **`useLayoutEffect`** y exportar `runWithSuppressedDialogFocusRestore(fn: () => void)` guardando y restaurando la bandera interna previa en `try/finally` (`const prev = suppressed; suppressed = true; try { fn(); } finally { suppressed = prev; }`): todo diálogo desmontado o cerrado síncronamente vía `flushViewUpdate` dentro de `fn()` omite `previous.focus()`, mientras los cierres normales por `Escape` o velo restauran foco al disparador.

#### 5. `src/utils/useTargetLanding.ts` (Create)

*   **Type / Scope:** Shared Landing & Focus Hook
*   **Proposed Changes:** Exportar `useTargetLanding(options: { view: ViewType; entityTypes: NavigationTargetType[]; ready: boolean; exists: (jump: PendingJump) => boolean; onBeforeLand: (jump: PendingJump) => void; containerRef: React.RefObject<HTMLElement | null> }): { pinnedTarget: { entityType: NavigationTargetType; entityId: string } | null; isPinned: (entityType: NavigationTargetType, entityId: string) => boolean; clearPinnedTarget: () => void; landNonce: number }`. Consume `useSessionNavigation()` y sincroniza `entityTypesRef.current` / `existsRef.current` / `onBeforeLandRef.current` dentro de un `useEffect` previo (patrón `useEscapeKey.ts`, cumpliendo `react-hooks/refs` y `react-hooks/exhaustive-deps`):
    *   **Fase 1 (`useEffect` sobre `[pendingJump, ready, view, clearPendingJump]` -> `queueMicrotask` cancelable):** Si `pendingJump?.targetView === view` y `ready === true`, valida `entityTypesRef.current.includes(pendingJump.entityType) && existsRef.current(pendingJump)`; si no existe, limpia `pendingJump` y `pinnedTarget` sin mover foco; si existe, ejecuta `runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => { onBeforeLandRef.current(pendingJump); setPendingLanding(...); setPinnedTarget(...); setLandNonce(n => n + 1); }))` y llama a `clearPendingJump()`.
    *   **Fase 2 (`useEffect` sobre `[pendingLanding, clearHighlight, containerRef]` -> `requestAnimationFrame` cancelable) + `clearHighlight = useCallback(...)` (`useEffect(() => clearHighlight, [clearHighlight])`):** Cuando `pendingLanding !== null`, recorre `containerRef.current.querySelectorAll('[data-focus-id]')` buscando coincidencia exacta `getAttribute('data-focus-id') === targetKey`, fija `setPendingLanding(null)` y, si `el !== null`, invoca `clearHighlight()` antes de ejecutar `scrollIntoView` (protegido con `typeof el.scrollIntoView === 'function'`), `[data-landing-highlight='true']` (`2500 ms` o `{ once: true }` en `pointerdown`/`keydown`) y `el.focus({ preventScroll: true })`. Si `el === null` (modal abierto en bloque `mensual`), finaliza sin desplazamiento.

#### 6. `src/components/todo/todoPromotion.ts` (Create)

*   **Type / Scope:** Todo Promotion Helper (`components/` -> `utils/` DAG-safe)
*   **Proposed Changes:** Reutilizar `defaultEndTime` de `src/utils/localDate.ts` y `MAX_TITLE_LENGTH` (`120`) + `validateEventForm(form: EventFormState, profileId: string, newId?: () => string): EventFormResult` de `../agenda/eventForm`. Exportar `PlannerPromotionResult`, `mapAreaNameToEventCategory(areaName?: string): EventCategory` (normalizado con NFD sin diacríticos y minúsculas -> `'trabajo'`, `'estudio'|'estudios' -> 'estudio'`, `'universidad'`, `'personal'`, `'urgente'`, otro -> `'personal'`), `buildPlannerBlockFromTodo({ profileId, title, priority, date, timeSlot, notes }: { profileId: string; title: string; priority: Priority; date: string; timeSlot: TimeSlot; notes: string })` (valida `title.trim()` con `'El título es obligatorio'`, `parseLocalDate(date) !== null` rechazando fechas vacías o inválidas, y normaliza `notes: notes.trim() || undefined`) y `buildAgendaEventFromTodo({ profileId, title, date, startTime, endTime, category, notes }: { profileId: string; title: string; date: string; startTime?: string; endTime?: string; category: EventCategory; notes: string })` (valida `parseLocalDate(date) !== null` antes de `validateEventForm`, autocompleta `endTime = defaultEndTime(startTime)` si solo se indica `startTime`, deja `allDay: true` si ambos están vacíos, normaliza `notes: notes.trim() || undefined` y delega el resto en `validateEventForm`). Generar IDs con `crypto.randomUUID()` y fallback `Date.now()` + `crypto.getRandomValues`.

#### 7. `src/routes/ProtectedRoute.tsx` y `src/routes/index.tsx` (Modify / Verify)

*   **Type / Scope:** Routing & Authenticated Shell Boundary
*   **Proposed Changes:** En `ProtectedRoute.tsx`, envolver `<AppLayout>` con `<SessionNavProvider key={activeProfile.id}>` (ubicado por encima para que `AppLayout` consuma `useSessionNavigation()` sin bucle). En `src/routes/index.tsx`, verificar que `<TodoView>` siga recibiendo `onNavigate` opcional para mantener compatibles tests sin `<Router>`.

#### 8. `src/components/AppLayout.tsx` y `src/index.css` (Modify)

*   **Type / Scope:** Layout Shell & Shared Landing/Highlight Styles
*   **Proposed Changes:** En `AppLayout.tsx` (bajo `SessionNavProvider`), cerrar `isMoreOpen` al pulsar búsqueda o activar `Ctrl+K` / `/` (con retorno temprano al inicio de `handleKeyDown` cuando `!isSearchOpen && document.querySelector('[aria-modal="true"]')`, e incluyendo `[isSearchOpen]` en dependencias de su `useEffect`), llamar a `sessionNav?.clearPendingJump()` en navegación manual por barra lateral/menú móvil antes de `onViewChange`, sincronizar `prevViewRef` en un `useEffect` sobre `[currentView, pendingJump, clearPendingJump]` para limpiar `pendingJump` si `prevViewRef.current !== currentView && pendingJump?.targetView !== currentView`, eliminar `searchTriggerRef` (sin foco forzado en `onNavigate` ni `onClose` de `<GlobalSearchModal>`), omitir `onViewChange(view)` cuando `view === currentView` dentro de `onNavigate`, y en `onProfileRestored` invocar `sessionNav?.resetFilters()` antes de `refrescarContenido()`. En `src/index.css`, ampliar `html { scroll-padding-top: 72px; }` agregando `scroll-padding-bottom: 72px;` para escritorio (manteniendo `@media (max-width: 768px)`) y definir `[data-focus-id][data-landing-highlight='true']:not(tr):not([data-forma])` (`var(--color-focus)`, `var(--color-primary-light)`, `outline-offset: -2px;`), `[data-focus-id]:not(tr):not([data-forma]):focus-visible` (`outline-offset: -2px;`), `[data-focus-id][data-landing-highlight='true'][data-forma]` (`outline-offset: 2px;` + `> [data-tinte]` con `background-color: var(--color-primary-light); background-image: radial-gradient(var(--color-grid-bujo) 0.65px, transparent 0.65px), var(--fibra); background-size: 16px 16px, 240px 240px;`), `[data-focus-id]:is(tr):focus-visible` (`outline: none;`), el perímetro `box-shadow: inset` sobre `> td` (repitiendo bordes superior e inferior dentro de `:first-child`, `:last-child` y `:only-child`) compartido entre `[data-focus-id][data-landing-highlight='true']:is(tr) > td` y `[data-focus-id]:is(tr):focus-visible > td`, más `background-color: var(--color-primary-light)` exclusivamente en `[data-landing-highlight='true']`, sin `animation: infinite` ni `border-left >= 3px solid`.

#### 9. `src/components/search/GlobalSearchModal.tsx` (Modify)

*   **Type / Scope:** Search Modal Component
*   **Proposed Changes:** Mantener `useDialogFocus(true)`. Al elegir resultado (`Enter` o clic), registrar `sessionNav?.setPendingJump({ targetView: item.targetView, entityType: item.type, entityId: item.id })` (`item.type` coincide 1:1 con `NavigationTargetType`) y ejecutar `runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => onClose()))` **antes** de `onNavigate(item.targetView)` para desmontar el diálogo y evitar capturar el velo en `turnPage()` sin restaurar foco al disparador. Al cerrar con `Escape` o clic en el velo, el cleanup fuera del wrapper restaura el foco normalmente.

#### 10. `src/components/todo/TodoEditModal.tsx`, `src/components/TodoView.tsx`, `src/components/todo/TodoSections.tsx` y `src/components/TodoView.module.css` (Modify)

*   **Type / Scope:** Todo View & Promotion UI
*   **Proposed Changes:**
    *   `TodoEditModal.tsx`: Conservar props (`todo`, `areas`, `onClose`), actualizar `onSave` a `(updated: TodoItem, options?: { keepOpen?: boolean }) => boolean | void`, añadir `profileId?: string` (opcional con respaldo `todo.profileId` para preservar compatibilidad en tests aislados), `hoy?: Date` (llamando `const defaultHoy = useHoy()` incondicionalmente antes de derivar `const effectiveHoy = hoy ?? defaultHoy`), `onPromoted?: () => void` y `onNavigateToTarget?: (view: ViewType, entityType: 'planner' | 'event', entityId: string) => void`. Mantener `useDialogFocus(true)` y único `useEscapeKey` (`activePromotion !== null` invoca el helper de repliegue devolviendo foco al disparador; `null` llama `onClose`). Importar constructores y `mapAreaNameToEventCategory` desde `./todoPromotion`. Renderizar la tira colapsable **fuera** del `<form>` principal (dentro de `.modalCard`) con botones `type="button"` para `"Llevar a Planner"` y `"Agendar en Agenda"` (`aria-expanded`, `aria-controls` solo mientras no exista elemento promovido), unificar la limpieza de `role="alert"` al alternar o replegar `activePromotion`, refs de foco y `cancelBtnRef`; al abrir una tira (`activePromotion`), inicializar su fecha desde `parseLocalDate(draftDueDate) ? draftDueDate : toLocalDateStr(effectiveHoy)` y (en Agenda, si no se ha editado manualmente) su categoría vía `mapAreaNameToEventCategory` sobre `draftAreaId`, derivando `agendaTitle = agendaTitleEdited ? manualAgendaTitle : draftTitle.trim().slice(0, 120)` (mostrando aviso visible solo mientras `draftTitle.trim().length > 120 && (!agendaTitleEdited || agendaTitle.length === MAX_TITLE_LENGTH)`). Al confirmar: validar destino (`parseLocalDate(date)` también en Planner) y `draftTitle.trim()` antes de guardar cambios del borrador (abortando con `role="alert"` si falla); comparar `{ title: draftTitle.trim(), areaId: draftAreaId, priority: draftPriority, dueDate: draftDueDate || undefined }` contra `{ title: todo.title, areaId: todo.areaId, priority: todo.priority, dueDate: todo.dueDate || undefined }` y, si hubo cambios, invocar `onSave(updatedDraft, { keepOpen: true })` sin toast duplicado (abortando con `role="alert"` si retorna `false`); también mostrar `role="alert"` en `"Guardar cambios"` si `onSave(...) === false`. Guardar vía `savePlanner`/`saveEvent` (manteniendo tira abierta con `role="alert"` ante `false`, conservando el borrador ya guardado si hubiera fallo parcial). En éxito: cerrar tira, emitir un único `sileo.success`, llamar `onPromoted?.()`, fijar estado anti-duplicados (`promotedPlannerId`/`promotedAgendaId`), mostrar `"Ver en Planner"`/`"Ver en Agenda"` (omitiendo `aria-expanded` y `aria-controls`, aplicando `runWithSuppressedDialogFocusRestore(() => flushViewUpdate(() => onClose()))` **antes** de `onNavigateToTarget(...)`) y enfocar vía `requestAnimationFrame` (guardando el ID en ref para cancelar al desmontar y validando `isConnected`) ese botón o `"Cancelar"` si el botón de salto está deshabilitado.
    *   `TodoView.tsx` & `TodoSections.tsx`: Re-exportar `FilterStatus` desde `src/types/index.ts`. Usar `useSessionFilter('todo', ...)` reconciliando `effectiveSelectedAreaId` antes de filtrar `areaFilteredTodos`, limpiar `pinnedTarget` solo en handlers de usuario (`TodoAreaTabs`, filtro de estado), integrar `useTargetLanding` (`ready: true`, `entityTypes: ['todo']`), cerrar `editingTodo`, `isAreaModalOpen` y `setEditingDueDateId(null)` en saltos sobre la misma vista, salir de `AreaIntegratedWorkspace` cambiando `selectedAreaId` a `'todas'` al aterrizar y colocar `data-focus-id="todo:${todo.id}"` (`tabIndex={-1}`) solo en `TodoTaskList` (nunca en `TodoTopPriorities`, limitado a `3` tareas vía `criticalTodos(todos, 3)`). Actualizar `handleSaveTodoEdit` de `void` a `boolean`, llamando `options?.keepOpen ? setEditingTodo(updated) : setEditingTodo(null)` y emitiendo `sileo.success('Tarea actualizada')` solo si `!options?.keepOpen`. Pasar `onNavigateToTarget={onNavigate && sessionNav ? ... : undefined}` a `TodoEditModal`.
    *   `TodoView.module.css`: Actualizar `.modalCard` de `overflow: hidden` a `max-height: 90dvh; overflow-y: auto` preservando `:focus-visible`, añadir `flex-wrap: wrap` y estilos de tira colapsable con botones `>= 44px` (`ui-a11y-touch.test.tsx`, `ui-a11y-focus.test.tsx`).

#### 11. `src/components/PlannerView.tsx`, `src/components/planner/PlannerBlockCard.tsx`, `src/components/planner/GoalCard.tsx`, `src/components/planner/PlannerSections.tsx`, `src/components/planner/GoalsDrawer.tsx` y `src/components/habits/HabitModal.tsx` (Modify)

*   **Type / Scope:** Planner View & Dialog Components
*   **Proposed Changes:** Usar `useSessionFilter('planner', ...)` (`weekOffset`, `priorityFilter`) con `clearPinnedTarget()` solo en handlers de usuario. Unificar el paso de `hoy` en `blockWeekKey(b, hoy)` en `weekBlocks`, `onBeforeLand`, `handleToggleBlock` y al editar bloques `'semanal'` en `handleSaveBlock` (conservando `editingBlock.weekKey` cuando `editingBlock.period === 'mensual'`). Integrar `useTargetLanding` (`ready: true`, `entityTypes: ['planner', 'goal']`, leyendo `StorageService.getGoals(profileId)` para `'goal'` en `exists`) en `containerRef` raíz: en `onBeforeLand`, cerrar `HabitModal` (`closeHabitModal()`), reiniciar `setIsModalOpen(false)` y `setEditingBlock(undefined)` antes de evaluar el tipo destino y pasar `landNonce` a `<PlannerSidebar>` -> `<GoalsDrawer>` (reinicio derivado en render de `isModalOpen = false`); extraer el diálogo de `GoalsDrawer.tsx` y `HabitModalContent` (`HabitModal.tsx`, sin `key` dinámica y conservando sincronización de `origen` en render) a subcomponentes montados condicionalmente solo cuando están abiertos para que `useDialogFocus` se monte con el diálogo abierto, capture `opener` en `useState` y gestione foco en `useLayoutEffect`. Bloque `period === 'mensual'` abre `PlannerBlockModal` en edición (Fase 2 finaliza sin scroll/foco externo); `'semanal'` alinea `weekOffset` con `isoWeekOffset(hoy, blockWeekKey(block, hoy))`, revela con `isPinned('planner', b.id)` sin borrar `priorityFilter` y enfoca `data-focus-id="planner:${block.id}"` en `PlannerBlockCard.tsx` (`<div tabIndex={-1}>`); `'goal'` enfoca `data-focus-id="goal:${goal.id}"` en `GoalCard.tsx` (`<article tabIndex={-1}>`).

#### 12. `src/components/AgendaView.tsx` y `src/components/agenda/eventMapping.ts` (Modify)

*   **Type / Scope:** Agenda View Component & Helpers
*   **Proposed Changes:** Re-exportar `CategoryFilter` en `eventMapping.ts`, validar `ev.recurrence?.until` con `parseLocalDate` dentro de `occursOn` (descartando `until` inválida) y exportar `findLandingDate(ev, selectedDate, todayStr)` validando `ev.date` y `ev.recurrence?.until` con `parseLocalDate` (respaldo a `todayStr` si `ev.date` es inválida, descarte de `until` inválido y tope `<= validUntil` en series futuras, cubriendo series expiradas, activas y futuras con respaldo `validEvDate`). En `AgendaBoard` (`AgendaView.tsx`), obtener `selectedDate` desde `useSessionFilter('agenda', () => ({ filter: 'todas', selectedDate: toLocalDateStr(hoy) }))` (con `useHoy()` como fecha por defecto), invocar `clearPinnedTarget()` en `selectDay`, `handleGoToDate`, `setFilter` y en `handleEventClick` solo si `!isPinned('event', evId)` (para no ocultar un evento fijado al abrirlo en edición), inicializar `gotoValue` y `emptyEventForm(selectedDate)` con el `selectedDate` activo, mantener `visible` puro por categoría para `IcsService.exportToIcs(visible)`, usar `calendarEvents` (`visible` más `isPinned('event', ev.id)`) en `<FullCalendar>` y filtrar `dayEvents` desde `calendarEvents` evaluando `occursOn(ev, selectedDate) || (isPinned('event', ev.id) && selectedDate === (parseLocalDate(ev.date) ? ev.date : todayStr))`. Pasar `initialDate={selectedDate}` a `<FullCalendar>`, sincronizar vía `useEffect` (`if (landNonce > 0 && prevLandNonceRef.current !== landNonce) { prevLandNonceRef.current = landNonce; calendarRef.current?.getApi?.()?.gotoDate?.(selectedDate); }`) sobre `[selectedDate, landNonce]` (fuera de `flushViewUpdate`), actualizar el formulario con `setForm(f => (f.editingId ? emptyEventForm(targetDate) : { ...f, date: targetDate }))`, actualizar `selectedDate`/`gotoValue` en `onBeforeLand` y enfocar `data-focus-id="event:${ev.id}"` (`<li tabIndex={-1}>`).

#### 13. `src/components/NotesView.tsx` y `src/components/notes/BujoCard.tsx` (Modify)

*   **Type / Scope:** Notes View & Card Components
*   **Proposed Changes:** En `NotesView.tsx`, re-exportar `TabType` desde `src/types/index.ts`, usar `useSessionFilter('notes', ...)` (`activeTomo`, `activeTab`, `activeNoteId` reconciliado en render/inicializador), limpiar `pinnedTarget` en handlers manuales de `activeTomo`, `activeTab` y `searchQuery`, cerrar modales locales y seleccionar `activeTomo = getNoteTomo(note)`, `activeNoteId = note.id`, `isEditingPliego = false`, `setPliegoDraftTitle(note.title)` y `setPliegoDraftContent(note.content)` al aterrizar (evitando que `handleSavePliego` sobrescriba el título destino con un borrador previo), revelar en `filteredNotes` con `isPinned('note', n.id)` y enfocar `[data-focus-id="note:${note.id}"]`. En `BujoCard.tsx`, añadir `'data-focus-id'?: string` a `BujoCardProps` y reenviarlo al nodo raíz `<Papel>`.

#### 14. `src/components/FoldersView.tsx` (Modify)

*   **Type / Scope:** Folders View Component
*   **Proposed Changes:** Usar `useSessionFilter('folders', ...)` respaldado en `selectedFolderId` (reconciliado frente a `displayFolders`), limpiando `pinnedTarget` solo al cambiar carpeta manualmente y cerrando modales locales al aterrizar. Definir huérfano como `!folders.some(f => f.id === link.folderId)`. Asignar `data-focus-id="link:${item.id}"` (`<tr tabIndex={-1}>`) en `folderItems.map` solo cuando `item.type === 'link'`, y en `bookmarkGrid` (`<Papel as="article">` ya existente, preservando `papelBudget.test.ts`) asignar `data-focus-id="link-card:${link.id}"` si la carpeta existe o `data-focus-id="link:${link.id}"` con `tabIndex={-1}` si es huérfano. Integrar `useTargetLanding` (`ready: filesStatus !== 'loading'`, `entityTypes: ['link']`, `exists` sobre `links`).

#### 15. `src/tests/` (Create & Modify)

*   **Type / Scope:** Unit & Integration Tests (Vitest + Testing Library)
*   **Proposed Changes:** Crear `sessionNavigation.test.tsx` (aislamiento por `key={activeProfile.id}`, fallback estable y `setFallbackState` sin Provider, setter memoizado `setViewFilter`, `resetFilters()`, limpieza cuando `entityId` falta) y `todoPromotion.test.ts` (hora local, `useHoy()` en `TodoEditModal`, `parseLocalDate` rechazando fechas vacías/imposibles en Planner y Agenda, `defaultEndTime` al llenar solo `startTime`, `notes.trim() || undefined` en ambos, `mapAreaNameToEventCategory` con `'universidad'` y `'Estudios'`, sincronización y edición manual de título Agenda `120` chars, prellenado de fecha/categoría al abrir tira tras editar borrador) más unit tests de `isoWeekOffset` (`weekKey` corrupto/`W00`/`W99`, cruce DST) y `blockWeekKey(..., hoy)` con `weekKey` corrupto. Actualizar `AppLayout.test.tsx`, `GlobalSearchModal.test.tsx`, `TodoView.test.tsx`, `PlannerView.test.tsx`, `AgendaView.test.tsx`, `NotesView.test.tsx` y `FoldersView.test.tsx` cubriendo `useLayoutEffect` + `runWithSuppressedDialogFocusRestore` en `useDialogFocus`, cierre de `isMoreOpen` y bloqueo de `Ctrl+K` sobre `[aria-modal="true"]`, limpieza de `pendingJump` en nav manual/`popstate` en `AppLayout`, `flushViewUpdate` antes de navegar y omisión de `turnPage()` en la misma vista, cierre de modales/edición en saltos misma vista (`editingDueDateId`, `HabitModal`/`GoalsDrawer` subcomponentes condicionales, `NotesView` `isEditingPliego = false` + sincronización `pliegoDraftTitle`/`pliegoDraftContent`), conservación de `weekKey` en bloque `mensual`, `tabIndex={-1}` en `PlannerBlockCard`/`GoalCard`/huérfanos de `FoldersView` y solo en filas `'link'` de `ledgerTable`, guarda `typeof el.scrollIntoView === 'function'`, tira fuera del `<form>` con `flex-wrap`/`aria-expanded`/`overflow-y: auto` y limpieza de alerta al cambiar/replegar tira, `onNavigateToTarget` `undefined` sin Provider, normalización `todo.dueDate || undefined`, `Escape` jerárquico, `QuotaExceededError` no atómico, bloque `mensual`, series futuras/expiradas/activas/malformadas (`ev.date`/`until` inválidos), `[selectedDate, landNonce]` en `gotoDate`, `form.date` sincronizado sin `editingId`, `setGotoValue` y export `.ics` puro en Agenda, contraste oscuro `--color-focus` sobre `<Papel>` (`background-size`), `:not(tr):focus-visible { outline-offset: -2px }` y `<tr>` con perímetro completo `> td` sin `outline` doble al expirar resaltado, IndexedDB `ready` y `pinnedTarget` sin alterar filtros.

### Verification Plan

*   **Compilation / Build:** `pnpm run build` (`tsc -b && vite build`) y validar compuerta `PRESUPUESTO_KB: 400` (`<= 400 KB` gzip en `dist/index.html`).
*   **Unit & Integration Tests:** `pnpm exec vitest run --coverage` con umbral `>= 80%` en líneas y ramas (`antislopMotion.test.ts`, `ui-a11y-focus.test.tsx`, `ui-a11y-touch.test.tsx`, `papelBudget.test.ts` y pruebas de diseño/contraste en verde).
*   **Static Analysis & Linting:** `pnpm exec oxlint --deny-warnings`, `pnpm exec stylelint "src/**/*.css" --max-warnings=0`, `pnpm exec eslint . --max-warnings=0` y `pnpm exec tsc -b`.

--------------------------------------------------------------------------------

*Drafted with EGM*
