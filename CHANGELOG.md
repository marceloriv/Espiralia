# Changelog

Todas las modificaciones notables de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y este proyecto adhiere a [Semantic Versioning](https://semver.org/lang/es/).

## [0.10.0] - 2026-12-25

### Added

- **Uso sin conexión (PR #155)**: después de la primera visita completa, la app abre, recarga, navega por las 7 vistas y guarda sin red. Un service worker propio, generado en el build y sin dependencias, guarda solo los archivos de la app (unos 750 KB en segundo plano), nunca los datos de los perfiles. Una versión nueva se avisa y nunca recarga sola. Probado en Chrome; Firefox y Safari están sin verificar. El procedimiento de retirada está en `AGENTS.md` §13.1.
- **Filtros, saltos y promoción de tareas (PR #149)**: To-Do, Planner, Agenda, Notas y Carpetas conservan sus filtros durante la sesión; el buscador lleva al elemento exacto, y "Editar tarea" permite llevarla a Planner o a Agenda.
- **Acceso completo desde el móvil (PR #151, PR #152)**: el menú "Más" incluye "Ajustes & PIN", "Bóveda Offline" y "Acción Rápida".
- **Respaldos y notas (PR #151)**: Bóveda e Integraciones muestran la fecha del último respaldo descargado, Notas lista los borradores pendientes y Agenda permite escribir y ver las notas de un evento.

### Changed

- **Exportar desde el acceso pide el PIN (PR #151)**: cada perfil protegido lo solicita, de uno en uno y sin abrir sesión. Sin el PIN no se puede exportar.
- **Confirmaciones de borrado (PR #150)**: usan un diálogo nativo con el foco en Cancelar, también al borrar un evento sin repetición.
- **Diseño (PR #151, PR #152)**: las tarjetas y los diálogos de papel van derechos, porque el giro emborronaba el texto, y los fondos blancos puros pasan al blanco cálido del proyecto.
- **Limpieza de estilos (PR #145, PR #152, PR #156)**: retira un componente, 63 clases CSS y 30 tokens de diseño sin uso. Dos pruebas nuevas fallan si vuelven a aparecer clases o tokens sin uso.
- **Rendimiento (PR #144)**: `AppLayout` deja de leer las carpetas de `localStorage` en cada render.
- **Dependencias (PR #130, PR #135 a #143)**: actualiza `@fullcalendar/react` 7.2.0, `react-router-dom` 7.18.8, `lucide-react` 1.94.0, `vite` 8.4.4, `eslint` 10.17.0, `typescript-eslint` 8.76.0, `@eslint-react/eslint-plugin` 5.30.9, `oxlint` 1.98.0, `jsdom` 31.3.0, `@testing-library/user-event` 14.6.15 y la acción `sonarqube-scan-action` 9.0.0. Añade `@playwright/test` 1.66.1, solo de desarrollo.

### Fixed

- **Pérdida de datos (PR #150, PR #151)**: si falla una restauración, los datos anteriores quedan como estaban; la Bóveda propone restaurar como perfil nuevo y pide confirmación antes de sobrescribir; los formularios de tarea, nota y evento sobreviven al cambio de vista; al borrar una carpeta se borran primero sus PDF, y convertir un PIN antiguo ya no puede resucitar un perfil borrado.
- **Recuperación tras un fallo (PR #155)**: si una vista no carga, el menú, las demás vistas y los borradores siguen disponibles.
- **Móvil (PR #149, PR #151, PR #152, PR #154)**: los modales quedan por encima de las barras, los siete días de Hábitos se ven enteros, Integraciones ya no se desborda y las cabeceras del Dashboard no pisan sus filas.
- **Accesibilidad (PR #151, PR #152, PR #154)**: el control enfocado con el teclado se desplaza hasta verse, los filtros de Notas y la Bóveda anuncian cuál está activo, el foco vuelve a su botón al cerrar los diálogos de acceso y el texto de ejemplo de los campos cumple contraste AA.
- **Hoja rayada del Dashboard (PR #152, PR #156)**: las secciones y la etiqueta de fecha se ajustan al renglón, también en escritorio.
- **Cambio de día (PR #146)**: To-Do y Notas actualizan el registro de energía tras la medianoche en sesiones abiertas.

### Security

- **PIN (PR #128)**: PBKDF2-SHA-256 sube de 100 000 a 600 000 iteraciones. Los perfiles existentes se actualizan solos en el siguiente acceso correcto.
- **Dependencias (PR #148)**: `semver` 6.3.2 mitiga `GHSA-rfgr-cjwv-66j6`.

### Operations

- **Pruebas en Chrome real (PR #153, PR #155)**: Playwright recorre las 7 vistas a 320, 375 y 1440 px, en claro y oscuro, además del teclado, el PIN y el uso sin conexión. El job "Navegador" es informativo.
- **CI (PR #147)**: exige cero avisos en Oxlint, Stylelint y ESLint, valida los workflows con actionlint y fija las acciones por SHA.
- **Calidad y bundle**: Oxlint, Stylelint, ESLint y `tsc -b` en 0 errores y 0 advertencias; 139 archivos y 1 343 pruebas de Vitest (líneas 95.5%, ramas 87.5%) y 111 de Playwright en verde; 0 vulnerabilidades en `pnpm audit`; carga inicial gzip en 97.4 KB (límite 400 KB).

## [0.9.2] - 2026-12-12

### Changed

- **Arquitectura de linters opt-out y CI (PR #124, PR #125)**: migra `eslint.config.js` a presets completos (`recommendedTypeChecked`, `@eslint-react/eslint-plugin` 5.30.8, `jsx-a11y`, `sonarjs`) sincronizados con Oxlint mediante `eslint-plugin-oxlint` (retira `eslint-plugin-react@7.x` y 18 dependencias transitivas), incorpora Stylelint 18 con `stylelint-config-css-modules` y validación de tokens/animaciones CSS, ordena el job `Lint` fail-fast (`oxlint`, `stylelint`, `eslint`) e integra el job independiente `SonarQube` (SonarQube Cloud) en `.github/workflows/ci.yml` con acciones fijadas por SHA de commit.
- **Dependencias y seguridad (PR #116–#122, PR #124)**: actualiza `lucide-react` 1.87.0, `temporal-polyfill` 1.0.9, `vite` 8.4.1, `@vitejs/plugin-react` 6.3.1, `globals` 17.15.0, `@testing-library/user-event` 14.6.14, `eslint` 10.16.0, `oxlint` 1.97.0 y `minimatch` 11.0.10 (0 vulnerabilidades en `pnpm audit` y `pnpm audit --prod`).
- **Mantenibilidad y CSS (PR #123, PR #124, PR #125)**: extrae `useHabitTracker`, unifica manejo de foco y Escape en diálogos, reduce complejidad cognitiva (<= 15) en servicios y parsers, reemplaza `FormEvent` deprecado, migra `vite.config.ts` a `rolldownOptions.output.codeSplitting`, reemplaza `transition: all` por propiedades explícitas, añade `line-clamp` estándar y unifica 33 selectores CSS duplicados en 9 módulos.

### Fixed

- **Almacenamiento, bóveda y parsers (PR #123)**: propaga errores de cuota llena en `StorageService`, endurece validaciones de bóveda y enlaces, y corrige parsers `.ics` / BuJo y filtros de vistas.
- **Accesibilidad, movimiento reducido y promesas (PR #124, PR #125)**: migra etiquetas HTML semánticas con excepciones ARIA documentadas, cubre `prefers-reduced-motion` en transiciones espaciales de todos los módulos CSS y corrige promesas flotantes/mal usadas y estrechamiento de tipos en servicios y vistas.

### Operations

- **Calidad estática, pruebas y bundle**: Oxlint, Stylelint, ESLint y `tsc -b` en 0 errores y 0 advertencias; suite Vitest en verde con 119 archivos y 1 084 pruebas (líneas 94.3%, ramas 85.7%); carga inicial gzip en 94.2 KB (límite 400 KB).

## [0.9.1] - 2026-12-03

### Added

- **SEO, PWA y activos de marca PNG (PR #112)**: genera `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` y `og-image.png` (1200x630) desde los SVG oficiales, los declara en `manifest.webmanifest` e `index.html`, y añade metadatos Open Graph (`og:url`, `og:locale`, `og:image`), Twitter Card (`summary_large_image`) y datos estructurados JSON-LD (`WebApplication`).
- **CSP en página de respaldo `public/404.html` (PR #112)**: añade política `<meta http-equiv="Content-Security-Policy">` con hash SHA-256 verificado automáticamente en pruebas.

### Changed

- **Carga inicial y ruta crítica (PR #112)**: difiere `sileo` mediante `ToastHost.tsx` fuera del bundle inicial (-48.4 KB gzip), aplica `lazy()` a `ProfileGateView` y `AppLayout` (`index.js` baja de 39.05 KB a 9.90 KB gzip y `index.css` de 14.00 KB a 5.67 KB gzip), elimina el bloque `<style>` muerto de `index.html` y limita `<link rel="preload">` a las 3 fuentes críticas (-65 KB).
- **Dependencias y seguridad (PR #109)**: actualiza `@fullcalendar/react` 7.1.5, `lucide-react` 1.85.0, `vite` 8.4.0, `@vitejs/plugin-react` 6.3.0, `typescript-eslint` 8.74.0, `vitest` y `@vitest/coverage-v8` 5.1.2, `jsdom` 31.0.1, `@testing-library/jest-dom` 8.0.0 y `@testing-library/user-event` 14.6.13. Elimina `minimatch@10.2.6` (0 vulnerabilidades en `pnpm audit`).
- **Mantenibilidad y accesibilidad (PR #110, PR #111)**: extrae secciones de `DashboardView`, `PlannerView` y `TodoView` (`DashboardSections.tsx`, `PlannerSections.tsx`, `TodoSections.tsx`), indexa áreas con `Map` en `TaskCompletionChart.tsx` y `TodoView.tsx`, y reemplaza `<div role="meter">` por elemento HTML nativo `<meter>` en `DashboardParts.tsx`.

### Fixed

- **Accesibilidad de navegación y controles (PR #112)**: corrige el skip link de `AppLayout.tsx` para enfocar `#main-content` sin alterar la ruta de `HashRouter`, reemplaza `aria-selected` inválido sobre `<article>` en `BujoCard.tsx` por `aria-current` + `aria-label`, previene scroll con `Space` en botones simulados de `FoldersView.tsx` e `IntegrationsView.tsx`, añade `aria-label` al dropzone `.ics` y quita `target="_blank"` del enlace `mailto:`.

### Operations

- **Calidad estática y pruebas**: React Doctor global en 100/100 (0 errores, 0 advertencias en 225 archivos), CodeQL en verde y suite completa en verde con 119 archivos y 1 063 pruebas.

## [0.9.0] - 2026-12-02

### Added

- **Rediseño visual del Dashboard y `OrigamiNautilus` en CSS puro**: nueva composición visual de la vista principal con hoja del día que cae al abrir (solo una vez por carga y respetando `prefers-reduced-motion`) y mascota Nautilus de 67 polígonos `clip-path` generada desde `scripts/nautilus-css.mjs`.
- **Textura de fibra de papel (`--fibra`)**: grano `fractalNoise` isótropo compartido en `Pliego`, `Papel`, carpetas de áreas y hero del Dashboard en ambos temas.
- **Documento `PRODUCT.md`**: separa propósito, público, experiencia y límites del producto de los tokens de `DESIGN.md` y reglas de `AGENTS.md`, enlazado desde `README.md`.
- **Guardián `designDocsSync.test.ts`**: verifica automáticamente que las tablas de color, sombras y modo oscuro de `DESIGN.md` coincidan con `src/index.css`.

### Changed

- **Tipografía manuscrita a 28 px (`--text-manuscrito: 1.75rem`)**: mejora la legibilidad de Reenie Beanie frente al piso previo de 22 px (`--text-script-min` queda para Playball y la marca).
- **Presupuesto de carga inicial**: tope ajustado de 189 KB a 400 KB en `.github/workflows/ci.yml` y `AGENTS.md` §17.1.
- **Dependencias**: `react-router-dom` 7.18.7, `@types/node` 26.6.11, `@types/react` 19.3.3, `eslint` 10.15.0, `eslint-plugin-react-refresh` 0.5.8, `oxlint` 1.95.0 y `cross-spawn` 7.1.2 (mitiga `GHSA-ghv9-86vm-4v8m`).

### Fixed

- **Vista Mes de Agenda (`AgendaView.tsx`)**: reemplaza `dayMaxEvents` booleano por `dayMaxEvents={2}` para mostrar hasta dos eventos por día sin ocultarlos tras `+2 más` y agrupar recién el excedente desde el tercero.
- **Consistencia de `pnpm-lock.yaml` (PR #105)**: repara las referencias obsoletas de `react-router-dom` a `@types/react@19.3.0` que rompían `pnpm install --frozen-lockfile` en CI.

### Operations

- **Pruebas**: suite completa en verde con 119 archivos y 1 061 pruebas, incluyendo `designDocsSync.test.ts`, `origamiNautilus.test.tsx` y los casos de valores límite para la vista Mes en `AgendaView.test.tsx`.

## [0.8.0] - 2026-11-11

### Added

- **Modo oscuro** con conmutador (`ThemeToggle`) y transición circular con efecto blur que parte desde el ícono. El tema elegido se persiste en `localStorage` como `espiralia_theme`. La landing se fuerza siempre a claro con `data-force-light`.
- **Ventana de carga animada**: origami que se pliega al terminar de cargar la app, en lugar del flash de contenido previo.
- **Esqueleto de carga**: estados de espera con placeholders animados en lugar de pantalla en blanco.
- **Transición de tema circular con máscara y blur** (View Transitions API, sin dependencia), con movimiento reducido que cae a un fade limpio.

### Changed

- **Tokens de modo oscuro**: todos los tokens de `index.css` tienen ahora dos bloques identicos — `[data-theme="dark"]` y `prefers-color-scheme: dark` — para que el sistema y la elección manual coincidan. Valores finales: `--color-muted #BCB8B0`, `--color-border-control #9C978C`, `--color-text-error #F6A0A0`; textos sobre post-its con `--on-papel-*`. Documentados en DESIGN.md §7.4.
- **Colores de componentes convertidos a tokens de tema**: botones, barra lateral, hero, sombra del editor de Notas, tarjetas de Papel, contornos de foco de la 404 y divisores ya no usan hex fijo, leen los tokens del tema activo.
- **Tarjetas de Papel** leen la intensidad del tema; superficies de papel y barra lateral suavizadas en modo oscuro.
- **Barra lateral**: hoja lateral simplificada a solo la mascota Nautilus (DESIGN.md §0.12); se eliminan molinillo, flor y animaciones.
- **Peso de la carga inicial**: el tope sube de 184 KB a 189 KB. La medida de esta versión es 186,57 KB gzip.
- **Accesibilidad y SEO (PR #85)**: atrapa foco en diálogos, restaura foco al cerrar, enlace «saltar al contenido» y mejoras de metadatos SEO.
- **Dependencias**: `@tanstack/charts` 1.5.0, `lucide-react` 1.70.0, `temporal-polyfill` 1.0.8, `vite` 8.3.6, `@vitejs/plugin-react` 6.2.1, `jsdom` 31.0.0, `globals` 17.14.0, `oxlint` actualizado, grupo de testing actualizado. `pnpm audit --prod` sin vulnerabilidades activas.

### Fixed

- **Barra del navegador, texto magenta y tokens sin definir** en modo oscuro.
- **Hover de botones rellenos** con fondo oscuro y texto correcto en modo oscuro.
- **Contraste del texto sobre colores de carpeta y categoría** en modo oscuro.
- **Bordes de pastillas y botones de agregar** usan `--color-border-control` (3:1 WCAG 1.4.11).
- **Divisores y trama de papel** sin hex claro fijo en oscuro.
- **Con movimiento reducido**, el cambio de tema se anima con fade en lugar de la transición circular.
- **Máscara de la transición de tema** activa durante todo el recorte circular, no solo al inicio.
- **Subrayado tenue** en el título de la 404.
- **Cromatismo de los siete tintes** recuperado en modo oscuro.

### Operations

- **Pruebas**: test del almanaque de Agenda fija la fecha del reloj; suite `origamiHoja.test.tsx` cubre la conformidad con DESIGN.md §0.12; `antislopMotion.test.ts` actualizado; contraste del tema oscuro y bloques cubiertos. Total de tests: 1 049.
- **`public/theme-init.js`**: script externo que aplica el tema antes del primer paint; evita el FOUC sin necesitar scripts en línea (compatible con el CSP del proyecto).

## [0.7.0] - 2026-11-05

### Added

- **Editar lo que antes solo se creaba o se borraba**:
  - **Tareas**: "Editar" abre un diálogo con título, área, prioridad y vencimiento.
  - **Áreas**: con un área elegida, "Editar área" cambia nombre y color, o la elimina. Sus tareas pasan a General o a la primera área, y sus notas y vínculos quedan sin área. La última área no se puede eliminar.
  - **Bloques y metas del Planner**: cada uno tiene "Editar". El bloque conserva su id, su semana y su estado. La meta conserva las sub-tareas ya marcadas, permite agregar o quitar otras y gana el período semanal o mensual. El panel pasa a llamarse "Metas".
  - **Nombre del perfil**: Ajustes suma "Nombre del perfil", y el avatar vuelve a ser la inicial del nombre nuevo. Antes un error de tipeo obligaba a exportar e importar un respaldo.
- **Quitar o cambiar un solo día de una serie** en Agenda. "Quitar este día" deja las demás repeticiones. "Cambiar solo el …", al editar una serie, guarda ese día como un evento suelto con los cambios.
- **Gráficos del Dashboard con TanStack Charts**: Progreso de Tareas es un donut activo por área y Distribución por Categoría es un pastel con tooltip y teclado. Racha Serena y Almacenamiento ganan un indicador propio.
- **Identidad visual**: monograma en la barra lateral, en la landing y como favicon; logotipo en la selección de perfil y mascota en la página 404. Los SVG viven en `public/`, así que no suman peso a la carga inicial.
- **Confirmación de borrado con aviso de sileo**: los 15 borrados que usaban el diálogo del navegador (tareas, áreas, eventos, bloques, metas, hábitos, notas, carpetas, vínculos, PDF y compromisos) piden ahora confirmación con un aviso de la propia app.
  - El aviso se abre desplegado y lleva el foco a su botón: con teclado basta Enter. Queda sobre los modales.
  - Si nadie pulsa el botón, se cierra solo a los 10 segundos y no se borra nada. Un segundo clic no repite el borrado.
  - El título y el botón van en rojo `#b13636`, porque el azul de acción de sileo no llegaba a 4.5:1 sobre el aviso blanco.
  - Borrar un hábito o un compromiso ahora muestra un aviso de éxito.

### Changed

- **Contraste AA en más textos**: borde de control y texto secundario, separadores de metadatos, sellos del hero, marca del hábito, día de la Agenda asociada, chip de críticos y estados `hover` con el texto rojo AA, y tinta negra o blanca en las solapas de Carpetas.
- **Textos honestos**: la landing, Notas y el Dashboard dejan de prometer lo que la app no hace. Por ejemplo, el cifrado se describe como opcional y la landing ya no muestra un expediente inventado.
- **Diálogos con una sola base**: todos los modales comparten primitivos de diálogo y un único velo.
- **Colores sin respaldos**: se quitan los respaldos de color dentro de `var()` y se unifican los alias de tokens. Nuevos tests vigilan que los tokens estén definidos.
- **Peso de la carga inicial**: el tope sube de 182 KB a 184 KB. La medida de esta versión es 183.7 KB.
- **Agenda, Notas y Dashboard divididos en piezas más pequeñas** para bajar su complejidad. No cambia el comportamiento.
- **Dependencias**: `react-router-dom` 7.18.5, `lucide-react` 1.66.0, `eslint` 10.14.0, `typescript-eslint` 8.72.1, `oxlint` 1.90.0, `oxc-transform-react` 0.156.0 y `@types/node` 26.6.6. `pnpm audit --prod` no reporta vulnerabilidades.

### Fixed

- **Respaldo incompleto**: la Bóveda, Integraciones y el acceso no exportaban hábitos, compromisos ni la energía diaria, así que restaurar los perdía. Ahora también incluyen el ánimo y el foco del día. Los campos nuevos son opcionales, por lo que un respaldo anterior se restaura igual. Cada colección del respaldo reemplaza a la del perfil, áreas incluidas.
- **Exportar .ics**: solo mostraba un aviso y no descargaba nada. Ahora descarga los eventos que deja ver el filtro. El archivo escribe `RRULE` para las series y un `UID` por evento, y las horas con sufijo `Z` se convierten a la hora local al importar. Reimportar el mismo archivo reemplaza los eventos en vez de duplicarlos.
- **Exportación filtrada vacía**: Integraciones comparaba el nombre del área de tareas con la categoría del evento y casi siempre descargaba un archivo vacío.
- **Energía y ánimo**: eran estado local y se perdían al cambiar de vista. La energía usa el mismo registro diario que To-Do, Planner y Notas, y el ánimo se guarda en `moods`. To-Do ya no muestra una energía registrada sin que se haya elegido.
- **Fase lunar**: la tarjeta mostraba siempre "Luna Creciente". Ahora la fase se calcula de la fecha. El foco fijado también se guarda.
- **Notas de una carpeta borrada**: seguían apuntando a ella. Ahora quedan sin carpeta, y la tabla de Carpetas suma "Eliminar" con confirmación. "Hacer respaldo .JSON" descarga la copia completa que restaura la Bóveda, en lugar de un formato que nada podía importar.
- **Semana ISO** en bloques y hábitos del Planner.
- **Acción Rápida**: valida el evento antes de guardarlo y refresca la vista, con el título de cada pestaña actualizado.
- **Eventos de categoría desconocida** ya no rompen la Agenda.
- **Móvil**: la fila de tomos de Notas se lee bien y el botón "Nueva Nota" siempre está visible.

### Operations

- **Carga inicial**: Acción Rápida guarda con `StorageService.saveEvent` en vez de importar la persistencia de la Agenda, que había subido el arranque a 185.6 KB.
- **Pruebas**: el test del almanaque de Agenda fija la fecha, porque desde noviembre dejó de pasar. Un test de respaldo lee el formato del archivo realmente descargado.
- **Advertencia conocida en el build**: `pnpm build` muestra "A PostCSS plugin did not pass the `from` option to `postcss.parse`". Viene de Vite y salta por los `composes … from` de los modales hacia `Dialogo.module.css`. No afecta al resultado: ese archivo no usa `url()`. Se registra como excepción en AGENTS §17.1, con vencimiento el 2026-12-05 o al subir Vite.

## [0.6.1] - 2026-10-29

### Fixed

- **Claves estables en listas sin id**: los compromisos del Dashboard y los bloques del cuaderno de Notas usaban el índice como clave de React. Ahora la clave es el contenido más su número de aparición, así que borrar un compromiso no cambia la clave de los demás.

### Changed

- **Subida de PDF y exportación de respaldos en paralelo**: al subir varios PDF, o al exportar los respaldos de todos los perfiles desde el acceso, cada archivo ya no espera al anterior. La subida conserva el aviso por archivo y las descargas mantienen el orden de la lista.

### Operations

- **React Doctor limitado al código del proyecto**: el escaneo local excluye `.agents/` y `scratchpad/`, carpetas ignoradas por git que no forman parte de la app. Los avisos de seguridad venían de ahí, no de `src/`. El puntaje local pasa de 58 a 91.

## [0.6.0] - 2026-10-29

### Added

- **Subir PDF a las carpetas**: ahora se pueden subir archivos del computador a Carpetas. Por ahora solo se admiten PDF.
  - El tamaño máximo es 10 MB.
  - La subida revisa el contenido, no solo la extensión: el archivo debe empezar por `%PDF-`.
  - Cada PDF aparece en la tabla de su carpeta con Abrir (en el visor del navegador), Descargar y Eliminar con confirmación.
  - Los PDF se guardan en IndexedDB, porque `localStorage` admite unos 5 MB y un solo PDF lo llenaría.
  - Borrar una carpeta borra sus PDF, y la confirmación lo avisa. Borrar un perfil también borra sus PDF.
  - El módulo de archivos se carga solo cuando hace falta, así que no suma peso a la carga inicial.
- **PDF en el respaldo**: los tres puntos de exportación (Bóveda Offline, acceso e Integraciones) incluyen los PDF.
  - Los PDF viajan en base64 en un campo opcional `files`. Los respaldos anteriores siguen siendo válidos.
  - Si IndexedDB falla, el respaldo sale igual sin los PDF y la app lo avisa.
  - Al restaurar, cada PDF se valida igual que una subida y se guarda con un id nuevo. Así no pisa archivos de otro perfil.
- **Limpiar semana** en el Planner: borra todos los bloques semanales del perfil tras confirmar. Los bloques mensuales se conservan. Antes había que borrarlos uno por uno.
- **Editar compromisos** en el Dashboard: pulsar el texto de un compromiso lo vuelve editable.
  - Enter o salir del campo guarda el cambio. Escape cancela.
  - Dejar el texto vacío no borra el compromiso. Para borrarlo sigue la X.

### Changed

- **Superficies con el color de su módulo**: Agenda, el cuaderno de Notas, "Notas y vaciado mental", "Reflexión del día" y "Ritmo & Estado de Ánimo" se veían casi blancos. Ahora conservan su tinte.
  - El degradado por tinte (`--superficie-<tinte>`) va del 72 % al 40 % del tinte y ya no llega a blanco.
  - El almanaque de Agenda lleva pizarra en el marco y en la grilla de días. El cuaderno de Notas lleva ámbar.
  - El texto sigue en 4.5:1 de contraste o más en ambos extremos.
- **To-Do igual que las demás vistas**: conservaba un degradado hasta blanco y se veía más pálido. Ahora usa la misma superficie que el resto.
- **Contenedores más suaves** en Áreas y Métricas, que solo agrupan tarjetas: pasan del 45 % al 20 % del tinte (`--contenedor-<tinte>`). Así sus tarjetas resaltan y la superficie grande del Dashboard no le quita el foco al saludo.
- **Favicon propio**: la pestaña ya no muestra el logo de Vite. El ícono nuevo es una hoja rosa con la esquina doblada y una espiral en el morado de marca, en línea con las fichas de papel de la app.

### Fixed

- **Próximos hitos**: mostraba los 3 eventos más antiguos, incluidos los ya pasados. Ahora muestra la próxima ocurrencia de cada evento desde hoy. Las series aparecen en su siguiente fecha dentro de 7 días.
- **Enlace a Agenda**: "Ver vista semanal extendida en Agenda" no hacía nada. Ahora lleva a Agenda.
- **Botón + de compromisos**: aparecía bloqueado con el campo vacío y parecía imposible escribir. Ahora siempre está activo y, si no hay texto, lleva el foco al campo.
- **Tomos vacíos de Notas**: los tomos 02 y 03 mostraban texto de ejemplo con jerga de desarrollo, y parecía que la función no estaba lista. Ahora muestran el mismo aviso de tomo vacío que el tomo 01.
- **Tamaño de archivos pequeños**: un PDF de pocos bytes se mostraba como 0 KB y parecía vacío. Todo archivo que no esté vacío muestra al menos 1 KB.
- **Contraste AA en las etiquetas de área**: el texto usaba el color del área y quedaba entre 1.8:1 (ámbar) y 3.9:1, bajo el mínimo de 4.5:1. Ahora mezcla el color del área al 55 % con la tinta y cumple 4.5:1 con toda la paleta de áreas.
- **Contraste del sello HECHO**: usaba un carmín translúcido que quedaba en 4.49:1 sobre la superficie terracota. Ahora usa `--color-text-error`.
- **Accesibilidad**: se corrigen los avisos de react-doctor.
  - Los campos Nuevo compromiso y Título del evento tenían solo placeholder. Ahora tienen `aria-label`.
  - El botón ✕ del evento rápido se anunciaba como multiplicación. Ahora se llama "Cancelar evento nuevo".
  - La línea de tiempo de Horario de hoy y los pilares de la landing usan `ul` y `li` en lugar de `div` y `article` con rol de lista.
  - Se quitan roles redundantes en la sección de áreas y en el pie de la landing.
- **Borrar un compromiso mientras se edita otro**: ahora cierra la edición en curso, porque la edición se ubica por índice.
- **Fecha del día**: la fecha se fija al montar la vista y se renueva cuando la pestaña vuelve a verse en otro día. Una sesión abierta de un día a otro ya no muestra la fecha vieja. Lo usan Agenda, To-Do, Notas, Planner e Integraciones.

### Operations

- **oxlint en CI**: el job Lint ahora ejecuta oxlint, que revisa con las reglas de React la pureza del render y el `setState` dentro de efectos. ESLint no cubre esos casos.
- **15 errores de oxlint corregidos** en las vistas.
  - 12 eran llamadas a `Date` durante el render. Ahora pasan por el hook nuevo `useHoy`, que entra a las dependencias del `useMemo` en Planner y Notas.
  - 3 eran `setState` dentro de un efecto, en HabitModal, IntegrationsView y AreaIntegratedWorkspace. Se reemplazan por el ajuste de estado durante el render que documenta React.
  - Se agregaron pruebas de caracterización de los tres casos y pruebas de `useHoy`.
  - Sin cambios en las claves ni en la forma de los datos guardados.
- **Cambios de vista con `startTransition`**: `turnPage` ejecuta el cambio de vista dentro de `startTransition` en sus tres caminos (View Transitions, `prefers-reduced-motion` y navegador sin soporte).
  - Una medición con Chrome sin interfaz no muestra diferencia con el código anterior, porque React Router ya actualiza su estado dentro de una transición.
  - El cambio fija el contrato con una prueba nueva, que falla con el `pageTurn.ts` anterior.
- **Herramientas de trabajo local**: `.agents/` queda en `.gitignore` y se sacan del índice 133 archivos que seguían versionados. En disco siguen. Se quita `Feedback.txt` del repositorio, aunque sigue en el historial de Git.
  - Al integrar este cambio, Git borra del disco los archivos de `.agents/` sin cambios locales. Conviene respaldar la carpeta antes.
- **Dependencias** (Dependabot):
  - `actions/deploy-pages` pasa de 4 a 5.
  - `temporal-polyfill` pasa de 1.0.5 a 1.0.6.
  - `@types/node` pasa de 24.19.1 a 26.6.5.

## [0.5.0] - 2026-10-26

### Added

- **Página 404 propia**: toda ruta desconocida muestra una pantalla a pantalla completa, con o sin sesión.
  - Tiene un único `h1` que recibe el foco, porque un cambio de ruta no anuncia nada a un lector de pantalla.
  - El título del documento es "Página no encontrada · Espiralia".
  - La dirección pedida aparece escrita como texto.
  - Un botón de 44 px lleva al Dashboard con sesión y al inicio sin ella.
  - El diseño es un pliego de cuaderno con cinta washi, perforaciones y sello "404".
  - Va en un chunk perezoso, así que no suma a la carga inicial.
- **Nautilus de origami** en la 404, hecho solo con CSS: caparazón de franjas radiales, cuatro cámaras, capucha de dos tonos, alfiler magenta, ojo y cinco tentáculos.
  - Es decorativo (`aria-hidden`) y se oculta con colores forzados.
  - Solo se anima con `prefers-reduced-motion: no-preference`: el caparazón se pliega una vez y después flota en ciclos de 8 s, con los tentáculos ondulando cada 5 s. Sin esa preferencia queda quieto.
  - La flotación infinita amplía la excepción a la regla R-19 de movimiento, que cubría solo el molinillo de la barra lateral, por decisión de la persona dueña.
- **`public/404.html`**: GitHub Pages lo sirve para cualquier URL inexistente.
  - Con JavaScript, lleva `/Espiralia/<ruta>` a `/Espiralia/#/<ruta>`, de modo que la app decide si la ruta existe y muestra su 404.
  - Sin JavaScript, es una página completa y autónoma con el mismo pliego y el Nautilus.
- **Pruebas**: de 760 a 791, con 4 nuevas de la tipografía y 27 de la 404. Incluye el plan de la página en la documentación.

### Changed

- **Rutas desconocidas**: antes redirigían en silencio a la raíz; ahora muestran la página 404.
- **Títulos en Playball**: todos los `h1` de la app pasan a Playball, una caligrafía enlazada de un solo peso, autoalojada, de 31 KB y con licencia OFL.
  - Se aplica con una sola regla `h1[class]` y sin interletraje negativo.
  - La marca de la barra lateral y el título del Planner en móvil suben de 20 px a 22 px, el piso de esta caligrafía.
  - La fuente se precarga.
  - La ruta crítica de fuentes pasa de 96 KB a 127 KB y el tope sube de 120 KB a 130 KB.
  - La carga inicial mide 181.2 KB de 182 KB.
- **Herramientas de trabajo local**: `.projectmem/`, `anti-slop/` y `.superpowers/` quedan ignorados y se sacan del índice 8 archivos que seguían versionados.
- Sin cambios en las claves ni en la forma de los datos de `localStorage`.

## [0.4.1] - 2026-10-26

### Added

- **Integración continua** en `.github/workflows/ci.yml`: corre en PRs a `develop` y `main`, en push a `develop`, los lunes a las 06:30 (hora de Santiago) y de forma manual. Jobs:
  - **Lint** con eslint.
  - **Tipos** con `tsc -b`.
  - **Pruebas** con cobertura y umbral de 80 % en líneas y ramas.
  - **Build** con presupuesto de 182 KB comprimidos para la carga inicial.
  - **Auditoría** con `pnpm audit`: en producción con cualquier severidad y en todo el árbol con severidad alta.
  - **Commits**: valida Gitmoji y Conventional Commits, rechaza firmas de agente y omite los PRs y commits de Dependabot.
  - **CI**: estado único que resume los anteriores.
- Las acciones del workflow de CI están fijadas a SHA, con permisos `contents: read` y sin secretos.
- **`.gitattributes`** con `* text=auto eol=lf` para fijar el fin de línea LF en todo el repositorio.

### Changed

- **Dependencias de producción**: `react` y `react-dom` 19.3.1, `lucide-react` 1.61.0, `sileo` 0.1.6 y `@fullcalendar/react` 7.1.3.
- **Dependencias de desarrollo**: `vite` 8.3.5, `vitest` y `@vitest/coverage-v8` 5.0.5, `@testing-library/user-event` 14.6.8, `jsdom` 30.1.3, `eslint` 10.13.0, `oxlint` 1.89.0 y `typescript-eslint` 8.72.0. Quedan fuera `@types/node` 26 (el runtime es Node 24.x) y `oxc-transform-react` 0.155.0. `pnpm audit` sin avisos; la carga inicial mide 181.0 KB de 182 KB.
- **GitHub Actions** actualizadas: `actions/checkout` 7, `actions/setup-node` 7, `actions/upload-pages-artifact` 5, `github/codeql-action` 4 y `pnpm/action-setup` 6.
- **`.gitignore`** ampliado y ordenado: ignora todas las variantes de `.env` salvo `.env.example` (antes `.env.production` quedaba fuera), además de `.tgrep/`, `.projectmem/.current_issue`, `Thumbs.db` y `desktop.ini`.
- Sin cambios en el código de la app ni en las claves o la forma de los datos de `localStorage`.

### Fixed

- `dashboardMobileOrder.test.ts` fallaba en clones nuevos de Windows con `core.autocrlf=true` porque el checkout traía CRLF; `.gitattributes` fuerza LF y la prueba pasa.

## [0.4.0] - 2026-10-25

### Added

- **Sistema de papeles (`Papel` y `Pliego`)**: cada módulo tiene su tinte (arena en el Dashboard, pizarra en Agenda, salvia en Planner, terracota en To-Do, ámbar en Notas, rosa en Carpetas y turquesa en Integraciones). Las tarjetas son de papel rasgado con cuadrícula y el pliego encuadernado con anillas lleva la tarea principal de cada vista.
- **Degradados por tinte y hoja de origami**: cada superficie nace de su tinte y vuelve al papel claro; la barra lateral estrena un degradado y una hoja con tres figuras plegadas en CSS (molinillo, caracol y rosa). La hoja solo se muestra desde 1024px de ancho y 900px de alto, y el giro del molinillo se detiene con `prefers-reduced-motion`.
- **Borrar un perfil desde Ajustes**: elimina el perfil y todos sus datos. En un perfil protegido exige el PIN actual.
- **Respaldo y restauración por perfil** con cifrado opcional; el respaldo del acceso usa el mismo formato que la Bóveda Offline.
- **Planner**: columna del día de hoy resaltada, bloques ordenados por hora con la hora a la cabeza, y hábitos y energía reales en el cajón de la semana.
- **Dashboard**: franja de cuatro indicadores de serenidad, fecha como hoja de calendario, bloques y hábitos del domingo, y orden pensado para móvil con las tareas primero.
- **Barra inferior móvil** con cuatro destinos y un botón "Más" (Notas, Carpetas, Integraciones).
- **Transición de página** de 240ms al cambiar de vista y grano de papel en el fondo, ambos sin movimiento con `prefers-reduced-motion`.
- **Medición de cobertura** con `@vitest/coverage-v8` y umbral de 80% en líneas y ramas; eslint corre ahora antes del despliegue. El reporte `lcov` alimenta el análisis de SonarQube local.
- **Aviso ante errores de render**: si una vista falla, la app muestra "Algo salió mal" con un botón para recargar en vez de una pantalla en blanco; los datos siguen guardados.
- **Buscadores**: `robots.txt` y una descripción más completa de la página.

### Changed

- **Tipografía autoalojada**: Fraunces, Atkinson Hyperlegible Next, Reenie Beanie y Spline Sans Mono, con escala fluida en los titulares. Ya no se carga nada desde Google Fonts.
- **Acceso por PIN** unificado en un solo diálogo; el acceso y el fondo de la app quedan en marfil liso, sin cuadrícula de puntos.
- **Textos**: la interfaz queda en español, sin contenido personal de ejemplo, sin números de versión ni afirmaciones que la app no cumple (certificaciones, cifrado en la landing). Los perfiles nuevos ven estados vacíos honestos.
- **Contraste**: tokens de texto con 4.5:1 como mínimo, incluido el texto del Papel en la esquina más oscura del degradado; piso de 11px en tipografía.
- **Áreas táctiles** de 44px como mínimo en controles y checkboxes de To-Do y Planner, con anillo de foco visible.
- Umbral de bundle de `AGENTS.md` §17.1 medido sobre la carga inicial real.
- **Carga**: las cuatro fuentes se precargan, lo que lleva el salto de diseño de la Landing de 0.20 a 0.00 y su carga principal de 1.18 s a 0.85 s.
- **Foco de los diálogos**: al abrirse llevan el foco a su primer control y lo devuelven al cerrarse; los campos que el usuario revela con un clic reciben el foco al montarse.

### Fixed

- Aviso de PIN olvidado: ya no promete una recuperación que no existe.
- `QuotaExceededError` de `localStorage` se captura y avisa sin dejar la interfaz en blanco.
- Desbordes horizontales en el encabezado entre 769px y 1280px, en Carpetas a 1440px y en el Planner en móvil.
- Los diálogos de foco, área y metas se cierran con Escape.
- Métricas del Dashboard (semana, rendimiento y almacenamiento) calculadas con datos reales.
- La copia completa de Integraciones se puede restaurar.
- Accesibilidad: el buscador y la zona de arrastre `.ics` tienen un nombre accesible igual a su texto visible; las reflexiones del Dashboard y las opciones de restauración de la Bóveda tienen etiqueta asociada; el Planner ya no anida un segundo `main`; el pie de la Landing es una navegación con nombre.
- Contraste de las notas, de la insignia oscura y de los textos del Papel en la Landing, con 4.5:1 como mínimo.
- Los últimos textos en inglés de la interfaz ("Energy Check", "Client-Side") quedan en español.

### Security

- Fuentes servidas desde el propio sitio: la app no hace peticiones a dominios externos (guardián en `noExternalRequests.test.ts`).
- Política de seguridad de contenido en la build: solo recursos del propio sitio, sin objetos incrustados ni formularios hacia otros dominios.
- Los identificadores nuevos de notas diarias, subtareas y eventos importados usan `crypto.getRandomValues` en vez de `Math.random`.
- Dependencias de desarrollo `zod` 4.6.7 y `undici` 8.12.3, con los avisos de `pnpm audit` corregidos; `pnpm audit --prod` estaba limpio.
- Sin cambios en las claves ni en la forma de los datos guardados: los datos de versiones anteriores se leen igual (`legacyDataCompat.test.tsx`).

## [0.3.0] - 2026-10-16

### Added

- **Página de inicio editorial Stitch (`LandingView`)**:
  - Vista de bienvenida y mesa de trabajo editorial en `/inicio` con acceso público sin requerir perfil activo.
  - Widget interactivo de intenciones diarias (calma mental, foco profundo, arranque suave) con persistencia temporal y anuncios accesibles en vivo (`aria-live="polite"`).
  - Mesa de trabajo editorial interactiva con vista previa de columnas (Enfoque, Tareas, Espacio Mental) y barras de progreso con `role="progressbar"` y valores accesibles.
  - Gráfico dinámico de ritmo semanal integrado con `@polar-sh/react`, renderizando el progreso de bloques completados con anillos concéntricos y etiqueta textual accesible.
- **Áreas temáticas clave integradas en To-Do**:
  - Vista de espacio de trabajo unificado (`AreaIntegratedWorkspace`) combinando tareas del área, agenda contextual de eventos y notas vinculadas en una sola pantalla.
  - Sembrado contextual de áreas iniciales con paletas cromáticas diferenciadas y filtros dedicados.
- **Centro de integraciones externas (`IntegrationsView`)**:
  - Pantalla editorial de integraciones con soporte para exportación e importación de calendarios en formato `.ics` estándar (`IcsService`).
  - Atajos directos a Google Calendar Web con parámetros seguros (`action=TEMPLATE`) y plantillas de correo para Gmail precompiladas con enlaces `mailto:`.
  - Banner informativo de privacidad garantizando arquitectura 100% local en cliente sin fuga de datos a servidores externos.
- **Mejoras del Dashboard principal**:
  - Aforismo reflexivo dinámico y sección de 4 accesos instantáneos ("A un solo clic") para captura y navegación rápida.

### Changed

- **Refinamiento visual y accesibilidad (H1-H7)**:
  - Tokens globales de Claude/Espiralia en `src/index.css` (`--font-headline`, `--color-accent`, `--color-ink-muted`).
  - Ajuste de dimensiones táctiles mínimas a 44px en controles interactivos de modales y dashboard (WCAG 2.5.5 / 2.5.8).
  - Optimización de contrastes cromáticos y visibilidad de anillos de enfoque en estados hover y focus.
  - Desplazamiento horizontal fluido y scroll suave en cuadrícula semanal de Planner en pantallas medianas y tablets.
- **Optimización de servicios (disciplina Ponytail)**:
  - Simplificación radical de `StorageService` (-180 líneas), unificando serialización directa en `localStorage` con fallbacks seguros.
  - Adopción de `scheduler.yield()` nativo con fallback a `Promise.resolve()` en bucles de búsqueda cooperativa.
  - Centralización de utilidades de codificación hexadecimal (`toHex`, `fromHex`) en módulo compartido `src/utils/hex.ts`.

### Removed

- Eliminación de capa en sombra `EspiraliaIDB` (`src/services/idb.ts`), suite asociada y duplicación en `localStorage`.
- Eliminación de assets huérfanos no referenciados (`hero.png`, `react.svg`, `vite.svg`).

## [0.2.0] - 2026-10-15

### Added

- Vista de Planner Semanal con grilla de 7 días (Lunes a Domingo), asignación de franjas horarias y panel lateral interactivo de metas (`GoalsDrawer`) con cálculo de avance porcentual en tiempo real.
- Motor de persistencia estructurada local con IndexedDB (`EspiraliaIDB`) para notas de texto enriquecidas, vista de carpetas temáticas con contadores reactivos y catálogo de enlaces web con metadatos.
- Sistema de Bóveda Offline (`VaultModal`) con respaldo y restauración cifrada punto a punto mediante Web Crypto API (AES-GCM de 256 bits y derivación de clave con PBKDF2).
- Modal de búsqueda global unificado (`GlobalSearchModal`) con atajo de teclado global Ctrl+K / Cmd+K, navegación accesible por teclado y chunking cooperativo de iteraciones mediante `scheduler.yield` / `yieldNow` para optimizar INP.
- Configuración oficial de React Doctor (`doctor.config.json`) certificando una salud de código de 100/100 (0 errores de compilación, 0 advertencias de accesibilidad y hooks).

### Changed

- Reemplazo de cascadas de actualización de estado (`setState` en `useEffect`) por montaje condicional en los 7 modales principales del sistema (`QuickActionModal`, `VaultModal`, `GlobalSearchModal`, `FolderModal`, `LinkModal`, `NoteModal`, `PlannerBlockModal`).
- Eliminación de prop-mirroring en `AppLayout` y establecimiento de flujo de datos unidireccional para el perfil activo a través de rutas protegidas.
- Desacoplamiento de operaciones asíncronas criptográficas a módulo puro `profileOperations.ts` para total compatibilidad con el compilador de React 19.
- Promoción semántica del título de la vista activa a encabezado `<h2>` en `AppLayout` (WCAG 1.3.1).
- Activación de desplazamiento suave global (`scroll-behavior: smooth`) y tamaño tipográfico legible en etiquetas de atajo `kbd` (12px).

### Fixed

- Corrección de visibilidad de anillos de enfoque (`:focus-visible`) reemplazando reglas `outline: none` en todos los controles interactivos, modales y formularios (WCAG 2.4.7).
- Elevación de dimensiones mínimas táctiles a 44px en botones de ajustes, acción rápida y cancelación de fechas (WCAG 2.5.5 / WCAG 2.5.8).
- Adición del atributo accesible dinámico `aria-pressed` en selectores de paleta de colores de áreas temáticas en `TodoView` y `FolderModal` (WCAG 4.1.2).
- Eliminación de botones interactivos anidados en el explorador de carpetas (`FoldersView`) para cumplimiento estricto del estándar HTML.
- Inclusión de nombre accesible explícito (`aria-label`) en el botón de agregado de sub-tareas de `GoalsDrawer`.

## [0.1.3] - 2026-10-12

### Added

- Modal accesible de captura rápida (`QuickActionModal`) para creación inmediata de tareas (con área y prioridad) y eventos de agenda (con fecha y categoría).
- Modal de gestión de perfiles y seguridad (`ProfileSettingsModal`) para fijar, modificar o remover PIN numérico con hashing criptográfico PBKDF2 en Web Crypto.
- Integración en barra lateral (`AppLayout`) de botón prominente "+ Acción Rápida" y acceso "Ajustes & PIN" en el pie del menú.
- Sección de "Áreas Temáticas Clave" en el Dashboard principal (`DashboardView`) con métricas calculadas y barras de progreso por área según diseño de Stitch.
- Plan detallado de refinamiento visual y resolución de deuda técnica de Stitch en `docs/superpowers/plans/2026-10-12-stitch-visual-refinements-and-backlog.md`.

### Fixed

- Corrección de nombres accesibles y prevención de etiquetas con `undefined` en botones de completar y eliminar bloques del planificador (`PlannerView`).
- Vinculación explícita de atributos `id` y `name` en controles de formulario de bloques en `PlannerView`.
- Eliminación de advertencias de linter y tipado estricto en serialización de tareas y tipos de bloques legados en `StorageService`.

### Changed

- Actualización de contratos de interfaz y pruebas en `AppLayout.test.tsx` para reflejar controles activos de Acción Rápida y Ajustes de PIN.
- Actualización de hoja de ruta de diseño de Stitch en `docs/superpowers/plans/2026-10-10-stitch-redesign-roadmap.md` marcando controles resueltos.

## [0.1.2] - 2026-10-09

### Changed

- Actualización de entorno de ejecución a Node.js 24 en workflow de GitHub Actions y especificación del proyecto.

## [0.1.1] - 2026-10-09

### Fixed

- Actualización de versión de Node.js a 22 (LTS) en workflow de GitHub Actions para compatibilidad de WebIDL (`markAsUncloneable`) en runtime de jsdom y undici.

## [0.1.0] - 2026-10-09

### Added

- Arquitectura Single Page Application cliente con React 19, TypeScript y Vite.
- Sistema de perfiles locales independientes con aislamiento en localStorage.
- Protección opcional de perfil mediante PIN numérico con teclado integrado.
- Vista de Agenda con vista de calendario mensual y agenda diaria de eventos.
- Vista de Planner con división por franjas horarias y gestión de bloques de enfoque.
- Vista de Tareas (To-Do) con filtros por estado, selector de prioridades y mensajes explicativos contextuales para listas vacías.
- Dashboard centralizado con métricas de productividad y accesos directos.
- Sistema de navegación responsiva con sidebar de escritorio y barra inferior para dispositivos móviles.
- Enrutamiento modular con HashRouter (`react-router-dom`) para compatibilidad completa con despliegues estáticos.
- Tokens de diseño globales con paleta cálida y soporte de alto contraste accesible (WCAG AA).

### Changed

- Optimización táctil con áreas de interacción de 44px mínimo en botones de acción y controles móviles.
- Reflow adaptativo y apilamiento vertical en vistas de Agenda y Planner para pantallas estrechas.
- Sincronización y persistencia de estado reactivo mediante StorageService aislado por identificador de perfil.

### Fixed

- Eliminación de dependencias y referencias de importación no utilizadas para compilación estricta de TypeScript.
- Manejo seguro de cuota y serialización JSON ante excepciones de almacenamiento local.

### Operations

- Pipeline de CI/CD automatizado en GitHub Actions (`.github/workflows/deploy.yml`) para despliegue continuo en GitHub Pages.
- Suite de pruebas automatizadas con Vitest y Testing Library React con cobertura integral en `src/tests/`.
- Configuración de resolución de rutas relativas en Vite para entornos con subruta.
