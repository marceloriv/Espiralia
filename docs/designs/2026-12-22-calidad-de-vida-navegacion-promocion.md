# Calidad de Vida: Continuidad de Navegación, Búsqueda con Aterrizaje y Promoción de Tareas

* **Author:** marceloriv
* **Date:** 2026-12-22

## Overview

Espiralia ejecuta toda su persistencia en cliente (`localStorage` + IndexedDB). Esta especificación acota dos frentes de calidad de vida sin añadir controles en filas, sin tocar `localStorage` ni respaldos `.json`/`.vault`, y manteniendo intacta la confirmación de borrado de 10 s (`confirmar.ts`):

1. **Continuidad de navegación y aterrizaje desde `Ctrl+K`:** Conservar filtros y cursores de vista en un Context en memoria dentro del shell autenticado (`key={activeProfile.id}` en `ProtectedRoute.tsx` / `AppLayout.tsx`), reiniciándose automáticamente al bloquear, cambiar o restaurar perfil, con valores por defecto cuando una vista se monta aislada en tests sin Provider ni `<Router>`. Al elegir un resultado en `GlobalSearchModal` (`Ctrl+K`), se conserva el filtro del usuario mediante un predicado efímero de revelación (`pinnedJumpId`), alineando el contenedor destino (`selectedDate`, `weekOffset`, `activeTomo`/`activeNoteId`, `userSelectedFolderId`), desplazando a vista (`prefers-reduced-motion`), resaltando temporalmente y moviendo el foco real al ítem.
2. **Promoción de tareas desde `TodoEditModal`:** Añadir acciones `"Llevar a Planner"` y `"Agendar en Agenda"` dentro de `TodoEditModal` mediante una tira colapsable inline prellenada con los datos del borrador actual, evitando modales apilados sobre `useDialogFocus`/`useEscapeKey` y manteniendo cero botones nuevos por fila en `/todo` o `/planner`.

## Analysis

### 1. Arquitectura de continuidad y transporte desacoplado de `<Router>`

- **Sustitución de `sessionStorage` por estado en memoria con `key={activeProfile.id}`:** Colocar el Context ligero en el shell autenticado (`ProtectedRoute.tsx` -> `AppLayout.tsx`) elimina riesgos de fuga entre perfiles en `sessionStorage`, evita modificar `handleLockProfile`, `StorageService.deleteProfile`, `VaultModal` o `src/tests/setup.ts`, y sobrevive a remontajes de `<React.Fragment key={contenidoVersion}>` dentro de `AppLayout.tsx:314` porque el Provider vive fuera del fragmento remontado.
- **Vistas agnósticas a `react-router-dom`:** `TodoView.test.tsx`, `PlannerView.test.tsx`, `AgendaView.test.tsx`, `NotesView.test.tsx` y `FoldersView.test.tsx` renderizan vistas sin `<MemoryRouter>`. El Context opcional devuelve `null` cuando no hay Provider en tests aislados.
- **Transporte `pendingJump` idempotente (`React.lazy` + `turnPage` + misma vista):** `GlobalSearchModal` registra `{ targetView, entityType, entityId, meta, nonce }` en el Context antes de invocar `onNavigate(target.targetView)`. Si la vista destino estaba diferida tras `<Suspense>` y `turnPage`, consume el `pendingJump` en cuanto monta (y tras cargar IndexedDB en `FoldersView`); si ya estaba montada (búsqueda en la misma vista), reacciona al cambio de `nonce`.

### 2. Corrección de robo de foco (`AppLayout` + `useDialogFocus`) y visibilidad con `pinnedJumpId`

- **Separación de cierre por cancelación vs navegación:** `AppLayout.tsx:352-363` llama hoy a `searchTriggerRef.current?.focus()` en `onClose` y `onNavigate`, y `src/utils/useDialogFocus.ts:43` restaura el foco a `opener` al desmontarse el diálogo. Se extiende `useDialogFocus` con un parámetro/ref opcional de supresión (`shouldRestoreFocusRef` o `restoreFocus`) para omitir el retorno al disparador únicamente cuando `GlobalSearchModal` cierra por selección de resultado, conservando la restauración intacta al cancelar con `Escape` o clic fuera (`AppLayout.test.tsx:148-159`).
- **Revelación efímera (`pinnedJumpId`) sin destruir filtros persistidos:** Las listas mantienen los filtros elegidos (`filterStatus`, `selectedAreaId`, `priorityFilter`, `filter` de categoría, `activeTab`) y muestran el ítem destino mediante `matchesFilter(item) || item.id === pinnedJumpId`. Solo se ajusta el cursor de contenedor cuando el ítem reside en otro conjunto (`selectedDate` + `gotoDate` en `/agenda`, `weekOffset` en `/planner`, `activeTomo` + `activeNoteId` y limpieza de `searchQuery` en `/notes`, `userSelectedFolderId` en `/folders`, vista de lista en `/todo` evitando duplicar foco sobre `TodoTopPriorities`). En `/agenda`, si el evento es recurrente, se calcula la primera ocurrencia válida (`occursOn`) en lugar de asumir `ev.date`.
- **Bloques `period: 'mensual'` heredados en `/planner`:** Sin crear una vista mensual nueva, si el resultado en `Ctrl+K` corresponde a un bloque con `period === 'mensual'`, `/planner` abre directamente `PlannerBlockModal` en modo edición para ese bloque con el foco dentro del modal.
- **Accesibilidad y reglas visuales (`DESIGN.md` / `antislopMotion` / `ui-a11y-focus`):** El desplazamiento usa `scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })` con `scroll-padding-top`/`bottom` en `.contentArea` (`AppLayout.module.css`) para cumplir WCAG 2.4.11 (`Focus Not Obscured`). El resaltado temporal usa clase de estado (`outline` + tinte suave limpiado al interactuar o tras ~2.5 s) sin animaciones `infinite` ni `border-left >= 3px solid`.

### 3. Promoción inline dentro de `TodoEditModal`

- **Tira colapsable sin modales apilados:** Dentro de `TodoEditModal`, `"Llevar a Planner"` y `"Agendar en Agenda"` despliegan una tira inline con campos mínimos prellenados desde el borrador vivo del modal y botón de confirmación en 1 clic. Esto evita apilar dos instancias de `useDialogFocus` y `useEscapeKey` (que escuchan globalmente en `window`) y conserva un ancho/altura desplazable (`max-height: 90dvh; overflow-y: auto`) para móviles de `375px` con controles de al menos `44x44px`.
- **Mapeo seguro de campos y fechas locales:**
  - **Planner (`PlannerBlock`):** `period: 'semanal'`, `timeSlot` seleccionable (default `'mañana'`), `title`, `priority`, `notes` opcional editable en la tira (`TodoItem` no tiene `notes`), `dayOfWeek` y `weekKey` derivados de `dueDate` en hora local (`localDate.ts`, nunca `new Date(dueDate)` UTC) o del día actual si falta `dueDate`.
  - **Agenda (`AgendaEvent`):** `date` prellenada con `dueDate` local o fecha local de hoy (`toLocalDateStr`), `startTime`/`endTime` opcionales (default vacíos / todo el día), y `category` mapeada desde `Area.name` (`'Trabajo' -> 'trabajo'`, `'Estudio'/'Estudios' -> 'estudio'`, `'Personal' -> 'personal'`, `'Urgente' -> 'urgente'`, `'General'` u otra -> `'personal'`, editable en el select de la tira). Si el título supera `120` caracteres (`MAX_TITLE_LENGTH` en `eventForm.ts`), la tira lo precarga truncado a `120` caracteres con aviso visible antes de confirmar.
- **Consistencia de borrador, cuota y prevención de duplicados:** Si el borrador de `TodoEditModal` tiene cambios válidos sin guardar al confirmar la promoción, se persiste primero la tarea (bloqueando si el título está vacío). Cada operación valida que `StorageService.savePlanner` / `saveEvent` no devuelva `false` (`QuotaExceededError`). Mientras el modal siga abierto, cada destino mantiene estado local (`promotedToPlanner`, `promotedToAgenda`) y bloqueo de envío en vuelo: tras crear con éxito, emite `sileo.success`, deshabilita el botón de creación repetida y ofrece enlace directo `"Ver en Planner"` / `"Ver en Agenda"` usando `pendingJump` + `pinnedJumpId` (aprovechando `onNavigate` en `TodoView`).

### 4. Ideal Final Result (IFR)

El usuario navega entre vistas conservando sus filtros activos en memoria durante la sesión, salta desde `Ctrl+K` al elemento exacto (incluidos bloques mensuales heredados) con foco real y sin perder sus filtros, y promueve tareas a Planner o Agenda desde `TodoEditModal` en una tira prellenada sin recargar las filas ni alterar `confirmar.ts` o el esquema de respaldos.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Estado de filtros en memoria por `profileId` mediante Context ligero en el shell autenticado (`key={activeProfile.id}`), con fallback seguro sin Provider en tests unitarios.
  * Aterrizaje desde `GlobalSearchModal` (`Ctrl+K`) con supresión condicional de retorno de foco en `useDialogFocus`/`AppLayout`, transporte `pendingJump` agnóstico al Router, `pinnedJumpId` para mantener filtros del usuario, scroll/resaltado accesible y apertura de `PlannerBlockModal` para bloques `period: 'mensual'`.
  * Tira colapsable inline en `TodoEditModal` para `"Llevar a Planner"` y `"Agendar en Agenda"` con mapeo seguro de fechas locales, categorías, truncado visible a `120` caracteres en Agenda, guardado previo de borrador y enlace directo `"Ver en Planner"` / `"Ver en Agenda"`.
* **Out-of-Scope Non-Goals:**
  * Edición inline por doble clic en `/todo` o `/planner` (descartada por redundancia con modales existentes y conflictos de teclado/a11y/CSS).
  * Persistencia en `sessionStorage` entre recargas de pestaña.
  * Reemplazo de `confirmar.ts` por "Deshacer" tras borrado, aviso de respaldo en `VaultModal`, cambios en `/dashboard`, vista mensual nueva en `/planner`, o campos nuevos en `.json`/`.vault`.

## Alternatives Weighed

1. **Persistencia de filtros: `sessionStorage` por vista vs Context en memoria en el shell (`key={activeProfile.id}`):**
   * *`sessionStorage` por vista:* Sobrevive a F5, pero exige limpieza explícita en `handleLockProfile`, `deleteProfile`, `VaultModal` y `setup.ts` de Vitest para evitar fugas entre perfiles o tests. Rechazada por mayor superficie de riesgo frente a estado en memoria aislado por `key={activeProfile.id}`.
   * *Context en memoria en shell autenticado:* Aislamiento automático al bloquear/cambiar/importar perfil, cero cambios en `StorageService` o `setup.ts`, y degradación limpia a valores iniciales cuando falta Provider en tests unitarios.
2. **Edición inline de título por doble clic en `/todo` y `/planner` vs mantener modales existentes:**
   * *Doble clic inline:* Rechazada por el autor tras la revisión Goldfish por redundar con `TodoEditModal` / `PlannerBlockModal`, requerir supresión `stopImmediatePropagation` frente a `useEscapeKey`, competir en `onBlur` con `confirmar.ts`, disparar reglas `jsx-a11y` en texto estático y provocar salto de altura con `min-height: 44px` en `PlannerBlockCard`.
3. **Promoción en `TodoEditModal`: 1 clic con defaults ciegos vs tira colapsable inline vs navegar y prellenar:**
   * *1 clic con defaults ciegos:* No deja ajustar `timeSlot`, hora ni `EventCategory` antes de crear cuando falta fecha o área exacta.
   * *Tira colapsable inline (elegida):* Permite revisar/ajustar franja, hora, categoría y ajuste de 120 chars antes de confirmar con 1 clic, sin apilar modales ni interrumpir el flujo en `/todo`.
4. **Manejo de filtros en `Ctrl+K`: sobrescribir filtro persistido vs `pinnedJumpId` efímero:**
   * *Sobrescribir filtro:* Destruye el contexto elegido cuando el usuario vuelve luego por el sidebar.
   * *`pinnedJumpId` efímero (elegida):* Muestra el ítem saltado manteniendo el filtro del usuario intacto para la navegación posterior.

## Key Decisions & Staging for Next Steps

Decisiones cerradas para pasar a diseño formal (`/egm-draft`):

1. **Shell Context (`key={activeProfile.id}`):** Aloja filtros de sesión (`todo`, `planner`, `agenda`, `notes`, `folders`) y el slot `pendingJump` (`{ targetView, entityType, entityId, meta, nonce }`). Vive fuera de `<React.Fragment key={contenidoVersion}>` en `AppLayout` / `ProtectedRoute` para sobrevivir a `refrescarContenido()` y reiniciarse automáticamente en cambio o bloqueo de perfil.
2. **Foco de búsqueda (`useDialogFocus` + `AppLayout`):** `useDialogFocus` acepta opción de supresión de retorno de foco cuando el cierre obedece a navegación desde `GlobalSearchModal`; `AppLayout` deja de forzar `searchTriggerRef.current?.focus()` en `onNavigate`.
3. **Contrato de aterrizaje y `pinnedJumpId`:** Las vistas consumen `pendingJump` tanto al montar (`React.lazy`) como ante cambios de `nonce` en la misma vista, revelan el ítem con `pinnedJumpId` sin borrar el filtro del usuario, ajustan solo el cursor contenedor necesario (incluyendo primera ocurrencia válida en eventos recurrentes de Agenda y apertura directa de `PlannerBlockModal` para bloques `period: 'mensual'`), ejecutan `scrollIntoView` respetando `prefers-reduced-motion` y aplican foco + resaltado temporal conforme a `antislopMotion` y `ui-a11y-focus`.
4. **Promoción en `TodoEditModal`:** Tira colapsable inline por destino (`"Llevar a Planner"` / `"Agendar en Agenda"`), con lectura y guardado previo de borrador válido, defaults locales vía `localDate.ts`, mapeo explícito de `EventCategory` con fallback `'personal'`, truncado previo visible a `120` chars para Agenda, control `QuotaExceededError`, estado local anti-duplicados por apertura del modal y enlace directo `"Ver en Planner"` / `"Ver en Agenda"`.
