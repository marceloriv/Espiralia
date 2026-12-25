# Espiralia

Espiralia es un cuaderno de productividad personal que vive en el navegador: agenda de eventos, planner semanal por franjas, lista de tareas y un dashboard que resume el día. Funciona sin cuenta y sin servidor.

## Privacidad

- Todo se guarda en el `localStorage` de este navegador, separado por perfil. No hay backend, ni telemetría, ni peticiones a dominios externos (las fuentes se sirven desde el propio sitio).
- Cada perfil puede protegerse con un PIN numérico opcional. El PIN se guarda con hash y sal, nunca en texto plano.
- **No existe recuperación de PIN.** Si se olvida, los datos de ese perfil no se pueden abrir sin borrarlo. Se recomienda hacer un respaldo desde la Bóveda Offline, con cifrado opcional (AES-GCM, clave derivada con PBKDF2).
- Borrar un perfil desde Ajustes elimina también sus eventos, bloques, tareas, notas, carpetas, enlaces y hábitos.

## Uso sin conexión

- La primera visita necesita conexión. Al terminar de cargar, el navegador guarda la app en segundo plano (unos 750 KB) y desde entonces abre, recarga y guarda sin red.
- Solo se guardan los archivos de la app. Los datos de los perfiles siguen en `localStorage` e IndexedDB, y borrar los datos del sitio elimina ambos.
- Cuando hay una versión nueva aparece un aviso. Nada se recarga hasta confirmar «Actualizar»; también se aplica al cerrar todas las pestañas de Espiralia.
- Comprobado en Chrome. Firefox y Safari están sin verificar.

## Requisitos

- Node 24
- pnpm 10

## Comandos

```bash
# instalar dependencias
pnpm install
# levantar el entorno local de desarrollo
pnpm dev
# test completo
pnpm exec vitest run
# test acotado a un archivo
pnpm exec vitest run src/tests/<archivo>.test.tsx
# cobertura (umbral de 80% en líneas y ramas)
pnpm test:coverage
# pruebas en Chrome real; usa el Chrome instalado y el último build
pnpm build && pnpm exec playwright test
# linter
pnpm exec eslint .
# compilar el bundle de producción (valida tipos y build)
pnpm build
```

## Estructura

```text
src/
├── components/   # Vistas (Dashboard, Agenda, Planner, To-Do, Notas, Carpetas, Integraciones, Acceso, Landing) y AppLayout
├── routes/       # Rutas públicas y protegidas con react-router-dom (HashRouter)
├── services/     # StorageService con aislamiento por perfil, PIN con hash, respaldo cifrado
├── sw/           # Service worker para el uso sin conexión y su retirada de emergencia
├── types/        # Modelos de datos
├── tests/        # Todas las pruebas (Vitest + Testing Library; `e2e/` con Playwright)
└── index.css     # Tokens de diseño
```

El propósito, el público y los límites del producto están en `PRODUCT.md`. La dirección visual (papeles por módulo, tipografía, degradados por tinte) está en `DESIGN.md`. Las reglas del repositorio, de commits y de ramas están en `AGENTS.md`.

## Despliegue

El sitio es estático y se publica en GitHub Pages con `.github/workflows/deploy.yml` en cada push a `main`: instala con `pnpm install --frozen-lockfile`, corre eslint y las pruebas, compila con `base: './'` y publica. El enrutamiento usa `HashRouter`, por lo que no necesita reescritura de rutas en el servidor. El build genera también `sw.js`; cómo retirarlo en una emergencia está en `AGENTS.md` §13.1.

## Licencia

[MIT](LICENSE)
