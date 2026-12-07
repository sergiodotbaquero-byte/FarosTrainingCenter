# Plan de Cierre — Faros Training Center

**Fecha:** 2026-08-09 (última auditoría: 2026-08-23 — ver sección 6)
**Rama:** `frontend-nextjs`
**Stack:** Next.js 15 (App Router) · React 19 · Firebase 11 · Zustand · Motion · Tailwind v4

---

## 1. Estado actual (auditoría)

Snapshot de qué está terminado vs. qué falta para poder desplegar en producción.

| Área | Estado | Detalle |
|---|---|---|
| Auth + registro estudiante | ✅ Listo | Signup con schema definitivo; `AuthContext` conectado a Firebase |
| Auth registro profesor (código de invitación) | 🟢 Removido | El código de invitación nunca se conectó a ninguna UI de registro — se quitó todo (ver 6.4). Flujo real: se registra como estudiante y el admin lo promueve a profesor desde `/admin/usuarios` |
| Dashboard estudiante — lectura | ✅ Listo | Suscripción, ranking, historial de asistencia leen Firestore real |
| Dashboard estudiante — **comprar plan** | ✅ Listo | Wizard → API → precio server-side con tarifas reales de Firestore (bug de precio hardcodeado corregido, ver 6.1) |
| Dashboard estudiante — **subir comprobante** | ✅ Listo | Storage + preview + progreso |
| Dashboard estudiante — **inscripción a clase** | ✅ Listo | Control de cupo por clase Y por alumno (sesiones se descuentan al inscribirse, ver 6.3) |
| Portal profesor — clases + asistencia | ✅ Listo (real) | `/portal` (home) reconectado a Firestore 2026-08-21 — antes usaba datos sintéticos sin persistencia pese a verse funcional (ver 6.2). `/portal/clases` sigue disponible como vista alterna en el menú |
| Portal profesor — plan de clase | ✅ Listo | Campo `plan` con función de escritura real (`updateClasePlan`) — antes no existía pese a que las rules ya lo permitían |
| Admin — dashboard KPIs | ✅ Listo | Reales desde Firestore, con rango de fecha (ya no un tope fijo de cantidad que se truncaba en silencio, ver 6.5) |
| Admin — finanzas (aprobar/rechazar) | ✅ Listo | `aprobarTransaccion()` crea suscripción + movimiento en tx atómica |
| Admin — planes CRUD | ✅ Listo | Sedes/Grupos/Tarifas/Plantillas persisten a Firestore de verdad |
| Admin — usuarios CRUD | ✅ Listo | Rol, suspensión; bug crítico de `uid` en cambio de rol corregido (ver 6.6) |
| Foto de perfil | ✅ Listo | Comprimida en el navegador (`lib/imagen.ts`, Canvas, ~18 KB por foto) antes de subir a Storage; Firestore solo guarda el link. En `/registro` (opcional) y en ambos perfiles (ver 6.10) |
| Mensajería | ✅ Listo | `mensajes/{canalId}/items` real con `onSnapshot` (ver Fase 5 y 6.14) — muro persistente por grupo + DM alumno↔profesor |
| Plan Virtual (5º tipo de plan) | ✅ Listo | Rutina remota asignada por coach, video por link (YouTube/Vimeo, sin Storage) — ver 6.18. **Falta probar el flujo end-to-end con cuentas reales** |
| Cloud Functions | 🔴 No existen | Sin directorio `functions/`; lógica sensible corre en API Routes (decisión ya tomada, ver Fase 1) |
| PWA / Service Worker | 🟡 Parcial | `sw.js` presente, sin precache completo ni background sync |
| Firestore Rules | ✅ Hardened | whitelist create, `activoOk()`, cross-check precio, validación instructor |
| Landing + Login | ✅ Auditado | Sin bugs de fondo — contenido de marketing estático, guard de open-redirect en `?next=` bien hecho, suspensión de cuenta confirmada como diseño intencional (ver 6.9) |
| Deploy config | 🟡 Funcional pero manual | `apphosting.yaml` OK, pero `ABIU: Disabled` — sin auto-deploy al hacer push, cada fix requiere rollout manual. Además, `apphosting:rollouts:create` NO despliega `firestore.rules`/`storage.rules` — es un paso aparte (`firebase deploy --only firestore:rules,storage`) que se venía olvidando (ver 6.10 y 7) |
| Dependencias (GitHub Dependabot) | 🟡 Parcial | De 14 bajado a 8 (ver 6.8), y a 5 con el upgrade a Next 16 (ver 6.17). Las 5 restantes (`firebase-admin`/`uuid`) no tienen fix real disponible aún sin regresión |

---

## 2. Bloqueadores para producción

Los tres flujos sin los cuales la app no genera valor:

1. **Compra de plan end-to-end** (estudiante paga → admin aprueba → suscripción activa)
2. **Inscripción a clase** (con control atómico de cupo)
3. **CRUD de admin** (planes + usuarios) — sin esto el negocio no puede operar

---

## 3. Plan de ejecución por fases

Cada fase es independientemente desplegable. Orden por criticidad de negocio.

### Fase 1 — API Routes base (backend server-side) ✅ COMPLETADA

Se optó por Next.js Route Handlers en lugar de Firebase Cloud Functions, ya que el proyecto
usa Firebase App Hosting: el backend ya es un servidor Node.js y no necesita desplegar Functions aparte.

- [x] Instalar `firebase-admin` en `package.json`
- [x] Crear `src/lib/admin.ts` — init Admin SDK (ADC en prod, service account en dev)
- [x] Configurar `FIREBASE_SERVICE_ACCOUNT_KEY` en `.env.local`
- [x] Crear `src/app/api/transacciones/route.ts` — POST: calcula precio server-side y crea transacción
  - Verifica ID token de Firebase Auth
  - Valida rol=estudiante y activo!=false
  - Calcula precio con `calcularPrecio()` en el servidor (cliente nunca declara el monto)
  - Crea doc en Firestore con Admin SDK
- [x] ~~Crear `src/app/api/invitaciones/route.ts` — POST: verifica y consume código atómicamente~~ **removido 2026-08-21** — nunca se conectó a una UI real, ver 6.4
- [x] ~~Conectar `verificarCodigoEnServidor()` en `src/lib/registro.ts` a la API Route~~ **removido 2026-08-21** — el archivo completo era código muerto, ver 6.4
- [x] Fix `src/app/dashboard/planes/page.tsx`:
  - `solicitar()` ahora llama `POST /api/transacciones` con ID token en header
  - Estado `solicitando` + error display en UI
- [x] ~~Añadir `codigos_invitacion` a `firestore.rules`~~ **removido 2026-08-21**
- [x] Cambiar `transacciones` `allow create: if false` (creación solo vía Admin SDK)
- [x] Admin finanzas — selector de plan de Firestore antes de aprobar transacción
- [x] `src/lib/types.ts` — `Transaccion.seleccion`, `monto_disponible` (`CodigoInvitacion` removido 2026-08-21)
- [x] **2026-08-21**: `/api/transacciones` calculaba el precio con `TARIFAS_FALLBACK` (hardcodeado) en vez de leer `tarifas/actual` de Firestore — bug crítico corregido (ver 6.1)

### Fase 2 — Compra de plan end-to-end ✅ COMPLETADA

- [x] Habilitar Firebase Storage; añadir a `firebase.json` + `storage.rules`
- [x] `storage.rules`: dueño escribe su carpeta, cualquier auth puede leer (URL no adivinable)
- [x] `src/lib/firebase.ts`: `getFirebase()` ahora devuelve también `storage`
- [x] `src/lib/firestore.ts`: `getTransaccionesUsuario()`, `updateComprobanteTransaccion()`
- [x] `src/components/dashboard/SubirComprobante.tsx`:
  - Preview antes de confirmar (flujo de 2 pasos)
  - Upload con `uploadBytesResumable` + barra de progreso
  - Soporta imagen y PDF; max 10 MB
  - Al terminar llama `updateComprobanteTransaccion()` y dispara `onSubido(url)`
- [x] `dashboard/planes`: flujo completo wizard → SubirComprobante → éxito final
  - Al abrir la página, detecta tx pendiente sin comprobante y salta el wizard
  - `solicitar()` guarda `transaccionId` devuelto por la API
- [x] `dashboard/page.tsx`: banner de estado de transacción pendiente
  - "Falta el comprobante" (amarillo) o "Pago en revisión" (gris)
  - Enlace directo a la página de upload
- [x] `firestore.rules`: estudiante puede actualizar SOLO `comprobante_url` en su tx pendiente

### Fase 3 — Inscripción a clase con control de cupo ✅ COMPLETADA

- [x] `POST /api/clases/[claseId]/inscribir` — transacción atómica:
  - Valida suscripción activa + sesionesRestantes > 0 + cupo disponible + clase programada
  - arrayUnion uid en estudiantes_inscritos; incrementa estadisticas.clasesReservadas
- [x] `POST /api/clases/[claseId]/cancelar` — cancelación con ventana de 2 horas:
  - Valida que uid esté inscrito + clase programada + >2h antes del inicio
  - arrayRemove uid; decrementa clasesReservadas
- [x] `dashboard/asistencia/page.tsx` — refactoring completo:
  - Sección "Clases disponibles": query estado='programada' + fecha futura, filtro client-side
  - Botón "Inscribirse" llama API, actualización optimista de estado local
  - Botón "Cancelar" llama API (ya no es mock local), muestra "< 2h" cuando no se puede
  - Banner de aviso si suscripción vencida o sin sesiones
  - Error display dismissible para errores de acción
- [x] `firestore.indexes.json`: índice compuesto clases [estado + fecha_hora_inicio] + transacciones [usuarioId + creadoEn]

### Fase 4 — Admin CRUD ✅ COMPLETADA (auditada y con bugs corregidos 2026-08-21, ver sección 6)

- [x] `lib/firestore.ts`: `crearPlan`, `actualizarPlan`, `archivarPlan`, `setUsuarioRol` (`crearCodigoInvitacion`/`getCodigosInvitacion` removidos 2026-08-21, ver 6.4)
- [x] `admin/page.tsx`: KPIs reales desde Firestore; gráfico de ingresos últimos 6 meses; cola de pagos pendientes con enlace a finanzas. **2026-08-21**: el rango de 6 meses usaba `getMovimientos(200)` (tope de cantidad, no de fecha) — corregido con `getMovimientosDesde()` (ver 6.5)
- [x] `admin/planes/page.tsx`: tabs Sedes/Grupos/Tarifas/Plantillas con CRUD real sobre Firestore. **2026-08-21**: bug de `docToId` causaba duplicados al editar sedes/grupos, y el formulario de "nuevo" quedaba invisible sin scroll — ambos corregidos
- [x] `admin/usuarios/page.tsx`:
  - Selector de rol (estudiante ↔ profesor) por fila. **2026-08-21**: bug crítico — `getUsuario(s)` nunca fijaba `uid` real, así que cambiar el rol de un usuario podía afectar a OTRA cuenta (la primera de la lista, ej. el propio admin) — corregido (ver 6.6)
  - ~~Sección de códigos de invitación~~ **removida 2026-08-21** (ver 6.4)

### Fase 5 — Mensajería ✅ COMPLETADA (2026-08-23, ver 6.14)

- [x] `Conversacion.tsx`: consume Firestore con `onSnapshot` sobre `mensajes/{canalId}/items`
- [x] Reglas de mensajería en `firestore.rules` (miembros del canal leen/escriben)
- [x] Muro grupal persistente + DM alumno↔profesor en `/dashboard` y `/portal`
- [ ] Function opcional para notificaciones push cuando hay mensaje nuevo — post-lanzamiento (ver sección 8)

### Fase 6 — PWA hardening ✅ COMPLETADA (2026-08-23, ver sección 6.12)

- [x] Service worker: precache de rutas críticas y assets estáticos
- [x] Fallback offline para dashboard con última data cacheada (perfil — alcance
  final acotado a *best-effort*, ver 6.12)
- [x] Cola de asistencia offline (sin Background Sync API real — iOS no la
  soporta — sincroniza a mano con el evento `online`)
- [x] Verificar `InstallPrompt` en iOS Safari y Chrome Android

### Fase 7 — QA + deploy (2-3 días)

- [ ] Migrar datos seed a un proyecto Firebase de staging
- [ ] Prueba E2E manual de cada rol (estudiante, profesor, admin)
- [ ] Auditoría de `firestore.rules` con Emulator Suite (tests unitarios de reglas)
- [ ] Configurar variables de entorno en App Hosting (secrets para API keys)
- [ ] Deploy a producción, monitorear Crashlytics/Analytics primeras 48h
- [ ] Verificar el guard `NODE_ENV` en `AuthContext` — no debe caer a mock en producción

---

## 6. Auditoría 2026-08-21 — bugs críticos encontrados y resueltos

Sesión de auditoría fase por fase (1-4 + portal del profesor) buscando bugs escondidos
detrás de checkmarks ✅ que resultaron no ser tan sólidos como parecían. Todo lo listado
aquí ya está corregido, comiteado y desplegado a producción.

### 6.1 — Precio hardcodeado en `/api/transacciones`
`calcularPrecio(seleccion)` se llamaba sin pasar `tarifas`, así que SIEMPRE usaba
`TARIFAS_FALLBACK` (precios de fábrica) sin importar lo que el admin configurara en
Tarifas. El wizard mostraba el precio correcto (sí lee Firestore), pero el servidor
congelaba la transacción con el precio viejo. Corregido leyendo `tarifas/actual` vía
Admin SDK antes de calcular.

### 6.2 — Calendario del profesor (`/portal`) no conectado a Firestore
El front construyó `CalendarioEntrenador.tsx` con datos sintéticos (`lib/agenda.ts`,
ahora borrado) mientras el back se hacía por separado — nunca se conectaron. Se veía
y se sentía funcional (guardar plan, marcar asistencia) pero todo vivía en estado
local de React: se perdía al recargar. Mientras tanto `/portal/clases` sí era real,
pero su link de navegación se había quitado a propósito asumiendo que el calendario
"ya cubría lo mismo". Corregido: el calendario ahora usa `getClasesProfesor`,
`getAsistenciasClase`, `registrarAsistencia`, `updateClasePlan` y
`updateObservacionesClase` reales, con sección de Observaciones/finalizar clase
agregada. `/portal/clases` se restauró en el menú como vista alterna.

### 6.3 — Sobre-reserva de clases (control de cupo por alumno)
`inscribir` solo validaba `sesionesRestantes > 0` pero nunca descontaba nada — el
descuento real ocurría en `registrarAsistencia` (al marcar asistencia). Un alumno con
1 sola sesión podía inscribirse en N clases futuras y "asistir" a todas, topando el
saldo en 0 sin bloquear nada. Corregido: la sesión se descuenta al INSCRIBIRSE (tope en
`sesionesCompradas`), `/cancelar` la devuelve, y `registrarAsistencia` ya no toca el
saldo (solo estadísticas de asistencia).

### 6.4 — Sistema de código de invitación para profesores (removido)
Backend completo (`/api/invitaciones`, `crearCodigoInvitacion`/`getCodigosInvitacion`,
`lib/registro.ts` — 272 líneas) que **nunca se conectó a ninguna UI**: `/registro`
(la única página real de signup) solo crea cuentas de estudiante. El admin podía
"Generar código" y verlo en una lista, pero no había dónde usarlo. El flujo real
confirmado con el usuario: todos se registran como estudiante, el admin promueve a
profesor desde `/admin/usuarios` (`setUsuarioRol`, ya funcional). Se quitó todo el
sistema (rutas, funciones, UI, reglas, tipos).

### 6.5 — Techo silencioso en KPIs (`getMovimientos(200)`)
Traía los 200 movimientos MÁS RECIENTES de toda la historia (no un rango de fecha).
Si el club supera ese volumen en 6 meses, "Ingresos del mes" y el gráfico quedan
truncados sin ningún error visible. `admin/finanzas` tenía el mismo problema peor
(tope de 50, sin filtro de fecha en absoluto pese a llamarse `ingresosMes`). Corregido
con `getMovimientosDesde(fecha)` — filtra por rango real, sin tope de cantidad.

### 6.6 — `uid` de `Usuario` siempre `undefined` (bug crítico)
`getUsuario`/`getUsuarios` usaban el `docToId` genérico, que solo fija `id: snap.id`
— pero `Usuario` usa `uid` como campo de identidad, y el whitelist de creación en
`firestore.rules` no permite guardar `uid` dentro de los datos del doc (solo vive
como el path `usuarios/{uid}`). Resultado: **todo usuario real tenía `uid: undefined`**
en cualquier lista. Reproducido en vivo: al cambiar el rol de un usuario en
`/admin/usuarios`, el diálogo de confirmación mostraba el nombre de OTRA cuenta (la
primera de la lista, alfabéticamente — en la práctica, terminaba señalando al admin).
Corregido con `docToUsuario`, que fuerza `uid: snap.id` siempre.

### 6.7 — Otros fixes menores
- `tasaAsistencia` se guarda como fracción (0-1) pero se mostraba directo como `%` sin
  multiplicar por 100 (dashboard del alumno, ranking, `/portal/alumnos`) — corregido.
- Botones sin funcionalidad real quitados: "Solicitar cambio de días" y "Pagar y
  activar" en el dashboard del alumno (llamaban a funciones vacías que no guardaban
  nada, dejando la falsa impresión de éxito).
- `clasesDadas` (perfil del profesor) nunca se incrementaba — ahora sube al finalizar
  una clase.
- `docToId` (usado por sedes/grupos/etc.) dejaba que un campo `id` corrupto dentro del
  documento pisara el id real del path — causaba duplicados al editar en
  `admin/planes`. Corregido invirtiendo el orden del spread.
- `/portal/alumnos` mostraba TODOS los estudiantes del club a cualquier profesor —
  acotado a "mis alumnos" (inscritos en clases donde el profesor es `instructor_id`);
  el admin sigue viendo a todos.

### 6.8 — Dependencias vulnerables (Dependabot): 14 → 8
`npm audit fix` (sin `--force`) resolvió `brace-expansion`, `js-yaml`, `nanoid` y
`gaxios` sin tocar nada mayor. Se subió `eslint` 9.18.0 → 9.39.5 (misma major,
resuelve el ReDoS de `@eslint/plugin-kit`) — herramienta de desarrollo, no va al
bundle de producción. Quedan 8 (5 moderadas, 3 altas), ambas solo resolubles con
un upgrade mayor real:
- **`next` 15→16** — única forma de resolver `postcss` (empaquetado dentro de
  `next`) y `sharp`. Riesgo práctico bajo hoy: se revisó dónde se usa `next/image`
  en la app y solo procesa assets estáticos propios (`/media/*.jpg`), nunca
  imágenes subidas por usuarios (los comprobantes van directo a Firebase Storage).
  El upgrade en sí es grande y merece su propia sesión de pruebas dedicada, dado
  el historial de fragilidad de esta app con hydration/chunks del service worker.
- **`firebase-admin`** — el único "fix" que sugiere `npm audit` es bajar a 10.3.0
  (más vieja que la actual, 14.2.0) — se descartó por ser una regresión real a
  cambio de una vulnerabilidad de `uuid` (buffer manual) que no aplica a cómo la
  usamos. No hay versión más nueva disponible todavía que lo resuelva.

### 6.9 — Landing + Login auditados
Sin bugs de fondo. La landing (`page.tsx`) es 100% contenido de marketing estático
(hero, misión, "+500 atletas", media, testimonios) — sin lógica de datos que pudiera
romperse. `login/page.tsx`: el guard de `?next=` contra open-redirect está bien hecho
(solo acepta rutas internas). Se verificó que `signIn()` no chequea `activo` antes de
dejar entrar, pero es diseño intencional — `CuentaSuspendida` envuelve todas las
rutas autenticadas y bloquea el contenido si `activo === false`, y las reglas de
Firestore rechazan cualquier escritura igual. Único hallazgo real: el usuario mock
de desarrollo (`estudiante@faros.com`) tenía `tasaAsistencia: 87` (entero) en vez de
`0.87` (fracción) — efecto colateral del fix de 6.7, solo visible en modo demo local
— corregido.

### 6.10 — Feature: foto de perfil + hallazgo de proceso en deploy
Se agregó subida de foto de perfil (`/registro` opcional, y editable en
`/dashboard/perfil` y `/portal/perfil`). El usuario sube la imagen que sea; se
comprime en el navegador con `<canvas>` (`lib/imagen.ts` — redimensiona a máx.
512px de lado, JPEG calidad ~0.82, sin librerías nuevas) antes de subirla a
Storage (`perfiles/{uid}/avatar.jpg`, sobreescribe en vez de acumular). Firestore
solo guarda el link (`foto_perfil`), nunca el binario — una foto comprimida pesa
~18 KB, prácticamente nada frente al límite de 1 MB por documento (que de todas
formas no aplica: ahí solo va el link).

**Hallazgo de proceso importante:** al probarlo salió `Missing or insufficient
permissions` en Firestore pese a que la regla de `usuarios/{uid}` ya permitía el
campo. La causa: `firebase apphosting:rollouts:create` (el comando que usamos
para TODOS los deploys de esta sesión) **solo despliega el código de la app —
nunca `firestore.rules` ni `storage.rules`**. Esos requieren su propio comando
(`firebase deploy --only firestore:rules,storage`), que no se había corrido en
toda la sesión de hoy. Esto significa que varios cambios de reglas de días
anteriores (ej. remover `codigos_invitacion` de 6.4) tampoco estaban desplegados
hasta ahora. Ya se corrió ese deploy y quedó al día.

**Segundo bug encontrado (usuario, en pruebas manuales):** la foto se subía bien,
pero al recargar la página se veía como ícono roto (fondo amarillo del botón
asomando detrás). Causa: el CSP (`next.config.mjs`) tiene `img-src` — la
directiva que rige un `<img src>` — separada de `connect-src` (la que rige
fetch/XHR, usada por el SDK al subir). `connect-src` ya permitía
`firebasestorage.googleapis.com`, pero `img-src` solo tenía
`googleusercontent.com` (para avatares de Google Sign-In) — nunca se agregó el
dominio de Storage. Corregido; de paso se conectó `foto_perfil` en los dos
avatares que aún mostraban solo iniciales: el header de `AppShell` y la tabla
de `admin/usuarios`.

### 6.11 — Cupos disponibles reales + índice faltante tumbaba todo el catálogo
El wizard mostraba `"Cupo máximo N"` (la capacidad total del grupo, fija) en vez
de cupos disponibles reales. Se agregó `GET /api/grupos/cupos` (Admin SDK):
cuenta suscripciones activas y no vencidas por `grupoId` — no se puede hacer
desde el cliente porque `firestore.rules` no deja que un alumno lea las
suscripciones de otros. El wizard ahora muestra "N cupos disponibles" y
bloquea la selección de un grupo lleno.

**Bug más grave descubierto al verificarlo:** los números seguían siendo los
viejos hardcodeados (4, 6...) pese al fix. Causa: `getSedes()` no tenía el
índice compuesto (`activo`+`orden`) que su propia query necesita, y estaba
metido en un `Promise.all([getSedes(), getGrupos(), getTarifas()])` — al
fallar sedes, **rechaza el `Promise.all` completo**, así que grupos y tarifas
también caían al catálogo hardcodeado de `lib/planes.ts` aunque esas dos
consultas sí hubieran funcionado solas. Corregido: se agregó el índice a
`firestore.indexes.json` (desplegado), y las tres llamadas se separaron con su
propio `.catch()` cada una, para que una futura falla aislada no vuelva a
arrastrar a las otras dos.

**Hallazgo aparte, sin tocar:** `sedes`/`grupos`/`tarifas` requieren
`isAuthenticated()` para leerse, pero el wizard dice estar "abierto a
invitados" — un visitante sin cuenta caería siempre al catálogo hardcodeado
sin darse cuenta, incluyendo precios viejos. Ver pendiente en sección 7.

### 6.12 — Fase 6: PWA hardening completa (2026-08-22/23)

Ver `PWA_ESTADO.md` para el detalle completo con código y razones; acá el
resumen de lo que se encontró probando **en dispositivos reales** (celular +
PC), no simulado — varios bugs de fondo solo aparecían así.

**Instalación, splash, branding:** `InstallPrompt` reescrito para iOS (sin
`beforeinstallprompt`, instrucciones manuales) vs Android (nativo). Splash
screens de iOS generados por dispositivo. Se reemplazaron los prototipos de
logo (SVG a mano, texto simulando marca) por los assets reales entregados —
íconos de la PWA, favicon, splash, todo regenerado desde el logo real.

**Animación de entrada:** se iteró bastante (faro con ripple de anillos,
llegando a medir la geometría exacta píxel a píxel del PNG real) antes de
asentar en la versión final — una marea amarilla simple que sube, cubre la
pantalla y baja revelando la app.

**Service worker — bugs reales encontrados probando offline:**
1. `getFirebase()` cacheaba la promesa de init para siempre, incluso si
   fallaba — un solo fallo sin señal rompía Firestore para toda la sesión,
   aunque volviera la conexión.
2. `ServiceWorkerRegister` forzaba `window.location.reload()` apenas un SW
   nuevo tomaba control, sin chequear `navigator.onLine` — si eso coincidía
   con la prueba offline, la recarga fallaba y aparecía el error nativo del
   navegador (el "dinosaurio" de Chrome).
3. `cache.addAll()` en el install del SW es todo-o-nada: si una URL fallaba,
   ninguna quedaba cacheada, incluida `/offline` (el propio fallback).
4. El fallback offline no siempre calzaba en `caches.match()` por los headers
   `Vary` que agrega Next.js (`rsc`, `next-router-state-tree`...) — se agregó
   `ignoreVary` más un HTML mínimo embebido directo en el SW como última red
   de seguridad.
5. Las fuentes de Google (incluye Material Symbols, los íconos del menú)
   estaban excluidas del cache del SW por un choque con el CSP
   (`font-src` las permitía, `connect-src` no) — sin señal, los íconos se
   veían como texto plano ("event_busy"). Se corrigió el CSP y se cachean
   cache-first.
6. Falso positivo: el checkbox "Bypass for network" de Chrome DevTools salta
   el SW aunque figure "activated and running" — no es un bug, pero costó
   una vuelta completa de debugging descartarlo.

**Decisión de alcance — offline como *best-effort*:** después de perseguir
varios de estos bugs uno por uno, se decidió no seguir cazando cada fetch sin
capturar de cada pantalla (la app depende de Firestore para casi todo). Se
dejó el cache de perfil + banner + cola de asistencia (que sí funcionan bien)
y se agregó una red de seguridad genérica: `error.tsx`/`global-error.tsx`
detectan `navigator.onLine` y muestran un aviso simple en vez del error
genérico cuando algo revienta por falta de señal en una pantalla no cubierta
explícitamente.

**Detalles finos:** `overscroll-behavior-y: contain` (evita que el scroll en
el tope encadene al pull-to-refresh nativo), `-webkit-tap-highlight-color` +
`touch-action: manipulation` (quita el flash gris y el retraso de tap "de
página web"), safe-area en todos los `fixed` (headers y FABs que faltaban),
header de marca para la landing en mobile (el de escritorio va `hidden
md:block` y no quedaba nada arriba en celular).

**Bugs de layout en mobile:** en `/portal/clases`, la cabecera de cada
tarjeta de clase tenía tres bloques compitiendo en una fila (fecha/hora +
título/sede + badge de estado) — el texto del medio se truncaba a "T...",
"ES...". Agregar `truncate` solo tapó el síntoma; el fix real fue
reestructurar la cabecera a dos filas. Se hizo un barrido por los 32 usos de
`<Badge>` y 22 usos de `shrink-0` del proyecto buscando el mismo patrón — no
apareció en ningún otro lado (ya estaban protegidos por `flex-wrap` o tablas
con scroll horizontal).

### 6.13 — Auditoría 2026-08-23 — barrido de datos hardcodeados vs. Firestore

Se pidió confirmar si quedaba algo en el frontend sin conectar a Firestore, más allá
de lo ya sabido de Mensajería. Barrido completo de `src/`: portal profesor, dashboard
alumno, admin, componentes compartidos.

**Resultado: prácticamente todo ya está conectado.** Dos hallazgos reales:

- **`VELOCIDAD` en `dashboard/page.tsx`** (línea ~39-42): el gráfico "Tendencia de
  velocidad" del alumno usa un array hardcodeado de porcentajes inventados (`S1..S6`),
  no datos derivados de asistencia/rendimiento real. No estaba documentado antes.
- **Mensajería** (`lib/mensajes.ts`): confirma lo ya sabido — sigue siendo demo local
  (`mensajesSemilla()`), sin colección `mensajes` en Firestore ni rutas API. Ver Fase 5.

**Código muerto encontrado de paso:** `ROSTER`/`AtletaRoster`/`pctAsistencia` en
`lib/planes.ts` (~línea 384) no tienen ningún importador en todo `src/` — candidato a
eliminar en una futura limpieza, no es algo que requiera "conectarse".

Todo lo demás (portal/alumnos, portal/clases, portal/perfil, dashboard completo,
admin completo, CalendarioEntrenador, SolicitudesPendientes, SolicitudPersonalizada)
ya lee/escribe Firestore real. Lo estático intencional (landing, testimonios, footer,
CTAs) es contenido de marketing, correctamente sin tocar.

### 6.14 — Fase 5: Mensajería real sobre Firestore (2026-08-23)

Reemplazado el chat semilla (`mensajesSemilla()`, `COACH_ID` inventado,
`claseId` falso = id de la suscripción) por mensajería real:
`mensajes/{canalId}/items/{id}`, leída en tiempo real con `onSnapshot`
(primer uso de realtime en el proyecto — `src/hooks/useCanalMensajes.ts`).

**El problema de fondo:** `clases/{id}` es una SESIÓN puntual (una
fecha/hora con su propio `estudiantes_inscritos`), no un curso persistente.
Un alumno de "Grupal 2x/semana" tiene DOS docs de clase distintos con el
mismo `nombre_clase` (martes y jueves). Decisión de producto tomada con el
usuario: el "muro de la clase" debe seguir vivo semana a semana, no
reiniciarse en cada sesión — así que la identidad del canal grupal es un
slug estable de `nombre_clase` (`canalGrupo()`, `lib/mensajes.ts`), no el id
de una sesión.

**Por qué hay un doc de control `mensajes/{canalId}` con `participantes`
denormalizado:** las reglas de Firestore solo pueden `get()` un documento
puntual por path, no "busca todas las clases de este grupo" — mismo límite
que ya forzó el precedente de `asistencias` (`get()` sobre `clases`, ver
6.x). Por eso `/api/clases/[claseId]/inscribir` y `/cancelar` (las únicas
rutas que ya tocaban `estudiantes_inscritos`, dentro de su propia
`runTransaction()`) ahora también mantienen `mensajes/{canalGrupo}.participantes`:
`arrayUnion` al inscribirse; al cancelar, una query transaccional adicional
verifica si el alumno sigue inscrito en OTRA sesión del mismo grupo antes de
sacarlo del muro (si cancela el martes pero sigue yendo el jueves, no pierde
el hilo).

El DM alumno↔profesor no tiene este problema — `instructor_id` ya es un id
estable — así que su canal (`dm:<coachId>:<alumnoId>`) no necesita doc de
control: la membresía se valida parseando el propio `canalId` en las
reglas.

**Componentes reescritos:** `MensajesAlumno.tsx` ahora deriva sus canales
reales consultando `clases` (`estudiantes_inscritos array-contains uid`) en
vez de recibir `claseId`/`claseNombre` falsos por props — muestra una tab de
muro por cada grupo y una tab de DM por cada profesor distinto con el que
el alumno realmente tiene clases. `CalendarioEntrenador.tsx` usa el `uid`
real del profesor logueado en vez de `COACH_ID`.

**Pendiente de verificación antes de producción:** la nueva query de
`cancelar` (`where('nombre_clase','==',...) + where('estudiantes_inscritos','array-contains',uid)`)
sigue el mismo patrón (array-contains + una igualdad) que ya usa
`dashboard/asistencia` sin tener una entrada explícita en
`firestore.indexes.json` — no se agregó un índice nuevo asumiendo que
Firestore lo resuelve igual que el caso existente, pero dado el antecedente
de 6.11 (un índice faltante tumbó todo el catálogo en silencio), **hay que
probar el flujo de cancelar contra Firestore real antes de dar esto por
cerrado** — si tira `FAILED_PRECONDITION`, la consola de Firebase da el
link directo para crear el índice compuesto.

**Fuera de alcance (anotado a propósito, no es un olvido):** editar/borrar
mensajes propios, notificaciones push, contador de no leídos.

**Bugs reales encontrados al probarlo (mismo día, corregidos):**
- El muro grupal no dejaba enviar mensajes para NINGÚN alumno inscrito antes
  del deploy — exactamente la consecuencia del backfill pendiente de arriba.
  Se agregó `POST /api/mensajes/backfill` (admin, botón en `/admin`) que
  recorre todas las `clases` y reconstruye `participantes` desde
  `estudiantes_inscritos`/`instructor_id` reales. Idempotente, correrlo una
  vez tras el deploy.
- `cancelar` fallaba con error genérico en clases cuyo canal de grupo
  todavía no existía (nadie se había inscrito a ese grupo desde el deploy):
  usaba `tx.update()` sobre el doc del canal, que lanza si el doc no
  existe. Cambiado a `tx.set(..., { merge: true })`, igual que ya hacía
  `inscribir`.
- El chat no tenía apartado propio en el menú — vivía anidado dentro del
  dashboard del alumno y dentro de cada tarjeta de clase del profesor, sin
  forma de encontrarlo sin saber que estaba ahí. Se agregó "Mensajes" al
  menú de ambos roles: `/dashboard/mensajes` y `/portal/mensajes` (nueva
  página: mismo patrón de tabs, pero listando todos los grupos que dicta
  el profesor + un DM por cada alumno distinto entre sus clases, no solo
  los de la clase abierta en el calendario).

> `MensajesAlumno.tsx`, mencionado arriba, se reescribió a fondo y luego
> se borró del todo — ver 6.15.

### 6.15 — Mensajería: rediseño de pantalla completa + fixes de PWA en iOS (2026-08-23)

Sesión de seguimiento probando 6.14 en un iPhone real. Verificado en vivo:
el botón "Reparar canales de mensajes" corrió (4 canales de 37 clases) y
el muro grupal empezó a funcionar — confirma que el bug real era la falta
de backfill, no algo más profundo en las reglas.

**Bug: conversación anterior seguía visible al cambiar de chat.**
`useCanalMensajes` solo limpiaba `mensajes` cuando el canal pasaba a
`null`, no al cambiar de un canal activo a OTRO — mientras cargaba el
nuevo (`getFirebase()` + import dinámico + primer snapshot, todo async) se
seguía viendo el hilo viejo en pantalla. Se limpia de inmediato al cambiar
`canalId`.

**Rediseño a pantalla completa (pedido explícito: "como WhatsApp o
Instagram", no un bloque tipo tarjeta):** nuevo `ChatShell.tsx`
(`components/shared/`) — lista de conversaciones + hilo activo lado a
lado en desktop; en mobile se turnan la pantalla completa con botón de
volver. Cada fila de la lista muestra el último mensaje real + hora
relativa (`useUltimoMensaje`, `onSnapshot` con `limit(1)`), no un
subtítulo estático. Reutilizado por `/dashboard/mensajes` y
`/portal/mensajes` — cada página solo arma su lista de canales según su
rol y le pasa el resto al shell.

**Dos bugs de PWA en iOS, encontrados con capturas reales del dispositivo:**
1. *Zoom raro al enfocar un input.* Safari hace zoom automático en
   cualquier input con `font-size` menor a 16px. Fix en `globals.css`:
   16px forzado en `input/textarea/select`, solo en mobile (`!important`
   porque las utilidades de Tailwind como `text-[13px]` pesan más que un
   selector de elemento).
2. *Chat cortado a la mitad al abrir el teclado, con el FAB flotando en
   un hueco negro.* Primer intento (`interactive-widget=resizes-content`
   en el `viewport` de `layout.tsx`) no alcanzó en modo standalone
   (confirmado con captura: el hueco seguía ahí). Fix real:
   `ChatShell` mide el alto visible A MANO con `window.visualViewport`
   (`hooks/useAlturaVisible.ts`) en vez de confiar en `100dvh` — se
   recalcula en cada evento `resize`/`scroll` del visualViewport, así que
   no depende de que el navegador soporte la propiedad CSS nueva.
   `interactive-widget=resizes-content` se dejó igual (no estorba, ayuda
   en navegadores que sí lo soportan).
   - Se evaluó ocultar el FAB de navegación en las pantallas de chat
     (`hideFab` prop nuevo en `AppShell`/`GuardedShell`, sin usar
     todavía) pero se descartó: el FAB es la ÚNICA navegación de toda la
     app (el header no tiene links) — esconderlo dejaría al usuario sin
     forma de salir del chat salvo el botón atrás del navegador.

**Fotos de perfil en las burbujas de mensaje.** No se veían nunca — el
avatar de cada mensaje solo mostraba iniciales porque `Mensaje` nunca
guardó la foto del autor. Se agregó `autorFoto` (denormalizado, igual que
`autorNombre`) en los 4 puntos donde se envía un mensaje + whitelist de
`firestore.rules`. Mensajes viejos (enviados antes de este cambio)
siguen mostrando iniciales — no se hizo backfill de fotos en mensajes
históricos.

**`MensajesAlumno.tsx` reemplazado por `MensajesPreview.tsx`.** El widget
de chat completo embebido en la página de inicio del alumno quedó
redundante frente a `/dashboard/mensajes` (pantalla completa) — duplicaba
la misma función con un diseño distinto y arrastraba los mismos riesgos
de teclado/altura a un espacio chico. Se reemplazó por una tarjeta
liviana (mismo patrón que "Mi plan": resumen + botón "Ver mensajes").
`MensajesAlumno.tsx` se borró por quedar sin ningún importador.

**Nota que queda abierta, no bloqueante:** la pregunta de 6.14 sobre si
la query de `/cancelar` necesita un índice compuesto explícito en
`firestore.indexes.json` sigue sin confirmarse contra un caso real de
"alumno en dos sesiones del mismo grupo, cancela una". No se ha visto
ningún `FAILED_PRECONDITION` en las pruebas de esta sesión, pero tampoco
se probó ese caso puntual.

### 6.16 — Gráfico de asistencia real + Racha semanal (2026-08-23)

**`VELOCIDAD` (6.13) corregido.** El gráfico "Tendencia de velocidad" del
dashboard del alumno era un array fijo (`S1..S6`, porcentajes inventados).
Se reemplazó por "Asistencia semanal": cuenta asistencias reales
(`asistio: true`) de las últimas 6 semanas desde la colección
`asistencias`, mismo patrón de query que ya usa `dashboard/asistencia`
(sin filtro extra que obligara a un índice compuesto nuevo).

**Feature nueva: Racha semanal.** Decisión de producto acordada con el
usuario tras evaluar 3 granularidades (por día, por sesión, por semana):
- *Por día* se descartó — las clases son 1-3x/semana, no diarias, así que
  una racha diaria se rompería casi siempre.
- *Por sesión* (estilo Duolingo) se descartó por frágil — una sola falta
  real resetea todo, y en un centro de entrenamiento eso castiga de más.
- **Semanal**, con comodín, es lo implementado: sube +1 por cada semana
  calendario (lunes–domingo) con al menos una asistencia real. Una semana
  sin asistencia NO rompe la racha (se "pausa") si el alumno no tenía
  ninguna clase programada esa semana, o si canceló su clase con
  anticipación. Solo se rompe a 0 si tenía clase, no la canceló, y no fue.
  La semana en curso nunca cuenta en contra (todavía no terminó).

**Por qué hizo falta una colección nueva (`cancelaciones`).** Cancelar
una clase hace `arrayRemove(uid)` de `estudiantes_inscritos` — no deja
ningún rastro de que el alumno estuvo ahí. Sin un registro aparte, no hay
forma de distinguir después "canceló a tiempo" (comodín válido) de "nunca
se inscribió a nada esa semana" (también comodín, pero por otra razón) ni
de "faltó sin avisar" (rompe la racha) — los tres casos se ven idénticos
una vez borrado. Se agregó `cancelaciones/{id}` (`usuarioId`, `claseId`,
`fecha_hora_clase`, `canceladoEn`), escrita por Admin SDK dentro de la
misma transacción de `/api/clases/[claseId]/cancelar` — llegar a esa
escritura ya implica que pasó la validación de la ventana de 2h, así que
toda cancelación registrada ahí es, por definición, a tiempo.

**Cálculo:** función pura `calcularRacha()` en `lib/racha.ts` (fácil de
testear, sin dependencias de Firestore) — recibe asistencias + clases
históricas del alumno (`estudiantes_inscritos array-contains uid`) +
cancelaciones, y recorre semana por semana hacia atrás desde hoy hasta
encontrar el corte. Se calcula al vuelo en el dashboard (no se persiste
en el doc de usuario).

**Fuera de alcance a propósito:** no se muestra en el ranking de
compañeros — calcular la racha de cada uno en el cliente implicaría 3
queries × N compañeros, caro y lento. Extenderlo ahí requeriría
persistir la racha en `estadisticas` del usuario (actualizada
incrementalmente desde `registrarAsistencia`/`cancelar`, como ya se hace
con `tasaAsistencia`) en vez de recalcularla al vuelo — trabajo aparte,
no bloqueante. Tampoco hay backfill: cancelaciones de ANTES de este
cambio no generan comodín (mismo límite ya aceptado con el backfill de
mensajería en 6.14).

**Dos ajustes de UI el mismo día, a pedido del usuario:**
- La racha vivía como un badge chico dentro del header del gráfico de
  asistencia semanal — fácil de perderse. Se movió al hero del
  dashboard (junto a "Hola, {nombre}"), lo primero que se ve al entrar,
  sin scroll.
- Se reemplazó el emoji 🔥 por `RachaFaro.tsx`: un beacon animado con
  motion/react — glow pulsante + un haz de luz girando (conic-gradient
  enmascarado a anillo, no disco completo) en el amarillo-lima de marca,
  con el número de la racha en el centro. Aprovecha el nombre "Faros"
  (literalmente "tu faro encendido") en vez de un ícono de stock, y
  reusa el mismo lenguaje de glow (`shadow-[0_0_Npx_rgba(230,255,0,X)]`)
  que ya usa el resto de la app en vez de introducir un estilo nuevo.
  En racha 0 el faro se apaga (gris, sin glow ni haz) en vez de
  desaparecer del todo.

### 6.17 — Upgrade Next.js 15 → 16.3.2 + intento de activar ABIU (2026-08-23)

**Next 16.** `next` + `eslint-config-next` a `16.3.2`; React 19 ya era
compatible con el rango de peer deps de Next 16, sin tocar nada ahí.
Cambios mecánicos exigidos por el propio build (no decisiones): `tsconfig.json`
(`jsx: "react-jsx"`, ahora obligatorio) y `next-env.d.ts` regenerados.
También aparecieron `AGENTS.md`/`CLAUDE.md` en la raíz del proyecto —
feature nuevo de `next dev` (`generate-agent-files.js`) que deja una nota
para agentes de IA sobre breaking changes de esta versión; la propia
guía dice comitearlos, si no se regeneran solos cada vez que alguien
corre `next dev` localmente.

Dado el historial de fragilidad de esta app con hydration/service worker
en cambios grandes (ver 6.12), no se desplegó solo con "compiló bien":
se corrió `next dev` de verdad y se navegó `/` y `/login` con Playwright
(headless, instalado puntualmente para esto) — ambas páginas renderizan
completas, cero errores de consola ni de hidratación. Recién ahí se
desplegó, y se confirmó con un `curl` a la URL real de producción que
respondía 200 con el build nuevo.

Resultado en `npm audit`: de 8 a 5 vulnerabilidades — las 3 que vivían
empaquetadas dentro de `next` (`postcss`/`sharp`) se resolvieron solas.
Quedan las 5 de la cadena `firebase-admin`→`@google-cloud/storage`→`uuid`,
sin cambios (ver 6.8: el único "fix" que sugiere `npm audit` es una
versión más vieja de `firebase-admin`, una regresión real).

**ABIU (auto-deploy).** Se intentó activar por CLI y se confirmó que
**no es posible**: `firebase apphosting:backends --help` no tiene un
comando `update`, y `apphosting:backends:create --help` no expone
ninguna flag para esto (ni siquiera al crear un backend nuevo). Activarlo
requiere la consola web de Firebase — conectar/autorizar el repo de
GitHub con "rama en vivo" — un paso interactivo con el login del dueño
del proyecto, no algo scriptable. Se le pasaron los pasos al usuario para
que lo haga él mismo.

### 6.18 — Plan Virtual: 5º tipo de plan (2026-08-23)

Última pieza funcional pedida antes de pasar a QA (Fase 7). A diferencia
de los otros 4 tipos (todos presenciales, dependientes de `clases/`), el
Virtual es una rutina remota: un profesor le asigna a UN alumno una lista
de sesiones con video, y el alumno las va marcando completadas por su
cuenta. Decisiones de producto acordadas con el usuario antes de
construir: **asignado por alumno** (no biblioteca compartida — como el
plan Personalizado pero remoto), **video por link externo**
(YouTube/Vimeo, nunca sube a Firebase Storage), **acceso ilimitado**
mientras el plan esté activo (sin contador de sesiones restantes), y
**admin y profesores** pueden gestionar contenido.

**Por qué es una colección nueva y no reusa `clases`/`asistencias`:**
investigado a fondo antes de tocar código (dos agentes Explore). `Clase`
exige `instructor_id`/`sede`/`fecha_hora_inicio`/`cupo_maximo` no
opcionales — forzar lo virtual ahí habría roto todas las queries que
filtran por esos campos. `asistencias` está acoplado en tres capas
simultáneas (schema `hasOnly`, reglas que exigen que sea el profesor
quien atestigua — `registradoPor == auth.uid` — y el algoritmo de
`lib/racha.ts`) a un modelo "el profesor certifica la asistencia de
otro", incompatible con un alumno auto-reportando su propio progreso.
Se optó por `rutinas_virtuales/{id}/sesiones/{id}` nueva, sin tocar
ninguna de las dos.

**El único campo que el alumno puede escribir** en una sesión es
`completada`/`completadaEn` — mismo patrón exacto que ya usaba
`transacciones` para dejar al dueño tocar solo `comprobante_url`
(`diff().affectedKeys().hasOnly([...])` + cross-check por `get()` de que
es el `alumnoId` de la rutina padre). Todo lo demás (título, descripción,
link de video) solo lo escribe el profesor asignado (`profesorId` de la
rutina) o un admin.

**Flujo real:** alumno elige "Virtual" en el wizard → nuevo paso elige
su entrenador de una lista (`getUsuarios('profesor')`, sin selector de
frecuencia) → admin aprueba el pago en `/admin/finanzas` (flujo genérico,
sin tocar) → `aprobarTransaccion()` crea la rutina automáticamente dentro
de la misma transacción, así el profesor ya ve a su alumno sin pasos
extra → profesor agrega sesiones desde `/portal/virtual` (o admin desde
la nueva pestaña "Virtual" en `/admin/planes`, mismo componente
`RutinaVirtualCard` reusado en ambos) → alumno las ve y marca completadas
en `/dashboard/virtual`.

**Video:** `lib/video.ts` convierte un link normal de YouTube/Vimeo
(`watch?v=`, `youtu.be/`, `vimeo.com/ID`) a su URL `/embed/` para un
`<iframe>`. Se agregó `frame-src` al CSP en `next.config.mjs` — sin eso
el navegador bloquea el iframe en silencio (no había ningún `frame-src`
declarado, así que caía al `default-src 'self'` restrictivo).

**Cambio de alcance en `usuarios`:** el wizard es "abierto a invitados"
(confirmado: `/dashboard/planes` no usa `useRoleGuard`) y el paso de
elegir entrenador necesita leer `usuarios` donde `rol=='profesor'` ANTES
de iniciar sesión. Se quitó el requisito `isEstudiante()` de esa rama de
la regla — mismo criterio ya aplicado a `sedes`/`grupos`/`tarifas` en
6.16 (nombre de un profesor no es dato sensible; el resto de `usuarios`
sigue exigiendo dueño/admin/profesor).

**Fuera de alcance v1 (anotado a propósito):** sin biblioteca de
contenido reusable entre alumnos, sin notificación al alumno cuando el
profesor sube algo nuevo, sin validación de servidor de que el link sea
realmente YouTube/Vimeo (solo ayuda de UX en el cliente). El progreso
virtual NO alimenta la Racha semanal ni el gráfico de asistencia —
modelos de confianza distintos, mezclarlos debilitaría el actual.

**Pendiente real:** todo pasó `tsc`/`build` y producción responde 200 en
`/dashboard/virtual` y `/portal/virtual`, pero el flujo completo
(wizard → aprobación → profesor agrega sesiones → alumno completa)
**no se probó con cuentas reales** — queda para la sesión de QA.

### 6.19 — Zona Virtual: módulo independiente para alumnos virtuales (2026-10-27)

El Plan Virtual de 6.18 es una lista de videos. Esto agrega, aparte del lado
presencial, una **zona completa** para quien entrena a distancia: panel de
control, registro de tiempos, ranking, biblioteca y chat.

**Decisiones acordadas con el usuario antes de construir:** (1) alcance =
los 5 módulos del alumno **más** herramientas mínimas del profesor (sin ellas
el panel no tendría quién lo alimente); (2) el Plan Virtual de 6.18 **convive**:
no se migra ni se reemplaza, sigue en `/dashboard/virtual` y `/portal/virtual`
y aparece como "Rutina en video" en el menú de la zona.

**"Usuario virtual" no es un rol nuevo:** es un `estudiante` con una suscripción
`tipo:'virtual'` activa y sin vencer (`lib/virtual/acceso.ts`). Un rol aparte
habría roto el wizard de compra (abierto a invitados) y las reglas, que ya
distinguen admin/profesor/estudiante. Quien tiene **solo** el Virtual vigente
es llevado de `/dashboard` a `/virtual`; sin plan (o vencido) ve una pantalla
que lo invita a (re)activarlo, y ninguna lectura de datos se monta.

**Rutas:** alumno → `/virtual` (panel), `/virtual/tiempos`, `/virtual/ranking`,
`/virtual/biblioteca`, `/virtual/mensajes`. Staff → `/portal/virtual/planificador`
y `/portal/virtual/mensajes` (profesor y admin; con pestañas `BarraStaff`) y la
biblioteca (`/virtual/biblioteca`, con crear/editar/borrar para el staff). El
admin entra por "Zona Virtual" en su menú.

**Código aislado** en `src/lib/virtual/` (tipos, catálogo de pruebas, lógica
pura, acceso, repositorios), `src/components/virtual/` y `src/hooks/useVirtual.ts`.
Una interfaz `RepoVirtual` con dos implementaciones: `repo-firestore.ts` y
`repo-demo.ts` (solo desarrollo sin credenciales).

**Colecciones nuevas** (reglas e índices en `firestore.rules` / `firestore.indexes.json`):
- `virtual_entrenamientos/{alumnoId}_{fecha}` — un plan por alumno y día (el id lo
  impone la regla). El profesor/admin escribe el contenido; el alumno dueño **solo**
  `completado`/`completadoEn` (mismo patrón que `rutinas_virtuales`). Guarda
  `carga` 0-5, que alimenta el mapa de calor y la gráfica.
- `virtual_tiempos/{id}` — marcas autodeclaradas en centésimas. `publico:true`
  las hace visibles a todos (ranking); si no, solo a su dueño. El tiempo no se
  edita: se borra y se vuelve a registrar. El staff puede borrar marcas dudosas.
  El nombre es el de `accesoVirtual.nombre`, la fecha no puede ser futura (hora
  de Colombia) y `creadoEn` es la hora del servidor (`serverTimestamp()`).
- `virtual_recursos/{id}` — biblioteca: enlace externo (solo http/https, validado
  en reglas **y** al renderizar) o animación nativa. Las 3 animaciones incluidas
  viajan en el código (`recursos-incluidos.ts`), no en Firestore.
- Chat: el privado reutiliza `dm:<profesor>:<alumno>`. El **Aula Virtual** es el
  canal fijo `aula:virtual`: lo leen el staff y los alumnos con Plan Virtual vigente
  y **solo escriben admin y profesor** (regla + UI de solo lectura en
  `Conversacion`). En todos los chats `autorRol` debe ser el rol real: un profesor
  no firma como Admin ni un alumno como Coach (el admin sí puede firmar como entrenador).

**Acceso en las reglas** (corregido tras la auditoría del 2026-11-26): la pantalla
exige el Plan Virtual, pero las reglas no pueden recorrer `suscripcionesActivas`.
Por eso leen `usuarios/{uid}.accesoVirtual = { hasta (ms), nombre }`, que el alumno
no puede escribir. Lo escriben `aprobarTransaccion()` y `actualizarSuscripcionAdmin()`
(cuentas de admin) y `POST /api/virtual/acceso` (Admin SDK). `useAccesoVirtual` llama
a esa ruta una vez cuando el plan vigente vence después de `hasta`: así se reparan los
planes aprobados antes de que existiera el campo. Registrar o dejar pública una marca,
leer la biblioteca y leer el Aula exigen `hasta` en el futuro; ocultar o borrar las
marcas propias, no.

**Privacidad del ranking:** las marcas nacen **privadas** (publicar es opt-in, hay
menores entre los alumnos) y el ranking muestra solo "Carlos M.". Para cambiarlo a
opt-out basta el `useState(false)` de `publico` en `FormularioTiempo.tsx`.

**Gráficas:** SVG propio sin librería (como `FinanzasCharts`), siguiendo la skill
dataviz. El mapa de calor usa una rampa de un solo tono (amarillo de marca)
validada contra la superficie de las cards; el color nunca va solo (número,
tooltip, leyenda y vista de tabla). La evolución por estilo son 6 pequeños
múltiplos de una serie con escala común, no 6 líneas enredadas.

**Modo demo** (sin `.env.local`): `virtual@faros.com` / `123456`, con su entrenador
`profesor@faros.com`. El plan de entrenamiento se calcula por fecha (siempre hay
sesión hoy); en `localStorage` solo viven los cambios (`faros-virtual-demo-v1`,
`faros-virtual-demo-chat-v1`). Comprobado que **nada** de esto llega al bundle de
producción (mismo criterio del literal `process.env.NODE_ENV` que `MOCK_USERS`).

**Archivos existentes tocados** (cambios chicos y compatibles): `AppShell.tsx`
(menú de la zona), `AuthContext.tsx` y `login/page.tsx` (usuario demo),
`dashboard/page.tsx` (redirección), `ChatShell.tsx` y `Conversacion.tsx` (props
opcionales `soloLectura`, `sinCanales`; insignia "Admin"), `mensajes.ts` y
`useCanalMensajes.ts` (rama demo, inerte en producción), `portal/virtual/page.tsx`
(pestañas), `firestore.rules`, `firestore.indexes.json`.

**Verificado:** `tsc` limpio, `next build` 46/46 páginas, 34 pruebas de lógica pura
(tiempos, fechas, carga, ranking, evolución, acceso, enlaces), y recorrido en
navegador en modo demo de alumno virtual, profesor, admin y estudiante sin plan,
incluido móvil a 375px (sin desbordes).

**Pruebas de las reglas de Firestore** (`npm run test:rules`, carpeta
`tests/firestore-rules/`, con README): 399 pruebas contra el emulador, con un usuario
de cada rol (admin, profesor, estudiante con y sin Plan Virtual o con el plan vencido,
suspendido, sin perfil). Incluyen las
consultas — una regla de lectura no filtra: niega la consulta entera si no puede
garantizar que todo lo que devolvería es legible — y regresión de los chats `dm:` y
`grupo:` para demostrar que el Aula no abrió ni rompió nada. Pasan 399/399
(2026-11-26; eran 366 antes de corregir los hallazgos de la auditoría, y sus 13
sabotajes nuevos se detectaron todos). Corren con el proyecto `demo-faros`, que no puede tocar el real, y
necesitan **Java 21+**; el lanzador `run.mjs` lo busca en el PATH, en `JAVA_HOME` y en
las rutas habituales de instalación, así que funciona aunque la terminal sea anterior a
instalarlo. `RULES_FILE=otras.rules npm run test:rules` prueba una variante de las reglas
sin tocar el archivo real.
Un 100 % en verde no prueba que las pruebas detecten algo, así que se sabotearon las
reglas a propósito, desde copias en una carpeta temporal (el `firestore.rules` real
quedó idéntico byte a byte): 30 variantes — un alumno que escribe en el Aula, que marca
el día de otro o que lee marcas privadas; un profesor que edita días ajenos o marca
"realizado"; enlaces `javascript:`; una fecha con mes 99; un chat `dm:` abierto a todos;
los suspendidos sin perder permisos… — más 5 *demasiado estrictas* para vigilar también lo
permitido. La suite detectó **30 de 30**, y la variante de control, sin cambios, pasó
limpia. El script de sabotajes no se dejó en el repo (depende del texto exacto de las
reglas): el README de `tests/firestore-rules/` explica cómo repetir uno a mano.
Se agregaron `firebase-tools` y `@firebase/rules-unit-testing` como devDependencies
(la librería en 4.x: la 6.x pide `firebase ^13`; el proyecto usa la 11). Efecto
medido: +441 paquetes de desarrollo, ninguna versión ya instalada cambió, `npm ci
--dry-run` para Linux sigue pasando y `npm audit` pasó de 10 a 15 avisos, todos de la
cadena de `firebase-tools` y ninguno en producción.
Al diseñar los casos apareció un bug real: `fechaIsoValida` solo revisaba dígitos y
aceptaba `2026-99-01`, que habría tumbado la tabla del ranking de TODOS los demás
alumnos al formatear esa fecha. Corregido en las reglas (mes 01-12, día 01-31) y en la
tabla.

**Sin verificar todavía:** (1) los 2 índices compuestos nuevos de
`virtual_entrenamientos`: el emulador **no** los exige, solo se comprueban al
desplegarlos o con consultas reales; (2) el flujo completo con Firebase real y
cuentas reales.

**Fuera de alcance v1 (anotado a propósito):** sin notificación al publicar en el
Aula; el ranking no separa piscina de 25 m y de 50 m; las marcas son
autodeclaradas (el staff solo puede borrar); el progreso virtual no alimenta la
Racha (igual que 6.18); tope de 1000 marcas públicas por prueba; sin carga masiva
por Excel (el planificador permite repetir un plan hasta 12 semanas).

**Animaciones 3D de la biblioteca (2026-12-04).** Las 3 animaciones incluidas
(brazada de crol, patada de aleteo, respiración bilateral) se ven ahora en 3D sobre
un modelo anatómico, con la versión 2D de antes como respaldo: botón 3D/2D, y 2D
automático (con un aviso) si el navegador no tiene WebGL. El reproductor es el mismo
(pausa, cámara lenta, línea de tiempo, texto de la fase) y suma 4 cámaras (lateral,
arriba, frente, bajo el agua) y arrastrar para girar. Con "reducir movimiento"
activado en el sistema arranca en pausa.

- **Modelo:** [human-muscle-rig](https://github.com/robin38n/human-muscle-rig)
  0.2.0-alpha.1 (commit 62cbd52): 261 piezas (músculos, huesos y tendones) sobre 76
  articulaciones. El código es MIT y el modelo CC BY 4.0, adaptado de BodyParts3D
  (DBCLS). El crédito sale bajo el reproductor y las licencias completas están en
  `public/media/cuerpo3d/LICENCIAS.md`. Es **alfa y de un solo mantenedor**: por eso
  va copiado al repo y fijado a esa versión, no como dependencia.
- **Peso:** la versión liviana comprimida (`human-muscle-rig.lite.meshopt.glb`,
  606 KB) más `cuerpo3d.json` (46 KB, la metadata recortada a lo que se usa).
  three.js (0.187.0, dependencia nueva) y el modelo solo se descargan al abrir una
  animación, y el service worker los guarda esa primera vez (`/_next/static` y
  `/media/`) para que funcionen sin conexión. Eso último no se probó.
- **Código** en `src/components/virtual/animaciones/cuerpo3d/`: `motor.ts` (escena,
  agua, estela, cámaras y resaltado de músculos), `rig.ts` (port de `Rig.solve` del
  modelo: articulaciones intermedias, ritmo del hombro, clavícula que sigue a la
  escápula) y `movimientos.ts` (ángulos por fase con interpolación Hermite monótona y
  periódica, y los músculos de cada fase). Lo monta `Escena3D.tsx`; `index.tsx`
  suma el selector 3D/2D, la leyenda y el crédito. Cada motor crea su propio
  `<canvas>`: con uno compartido, el doble montaje de StrictMode perdía el contexto
  WebGL.
- **Músculos por rol** en cada fase (impulsa / ayuda / estabiliza). En la versión
  liviana los músculos profundos solo se ven a través de los "parches" de la piel,
  así que el motor aplica la regla del modelo (`docs/INTEGRATION.md`): un parche
  toma el rol más fuerte entre la pieza que lo cubre y las que tiene debajo.
- **Agua:** a ras de la espalda, con la "ola de proa" (el hueco que abre la cabeza
  al avanzar) modelada fija. Al respirar la cara gira 86° y la boca queda a ras del
  hueco (su centro, unos 2 cm por debajo); la estela que sale de la boca muestra
  hacia dónde mira.
- **`scripts/cuerpo3d.mjs`** (`node scripts/cuerpo3d.mjs [carpeta dist del modelo]`):
  con un build del modelo copia el GLB y su aviso de licencia, recorta la metadata y
  prueba `rig.ts` contra los datos de referencia del build (`ports.json`: 29 poses,
  peor diferencia 0.0001°; la prueba detecta quitar el ritmo del hombro, la
  clavícula o las articulaciones intermedias, o invertir un eje). Siempre revisa
  que los movimientos usen articulaciones, rotaciones y grupos musculares que
  existan y que ningún ángulo pase los límites del modelo en ningún instante del
  ciclo (más allá, la malla se rompe).
- **CSP:** `script-src` suma `'wasm-unsafe-eval'` (`next.config.mjs`): el GLB viene
  comprimido con meshopt y se descomprime con WebAssembly. Solo habilita compilar
  WASM; `eval()` sigue bloqueado.
- **Construir el modelo en Windows** (el repo del modelo apunta a macOS y Linux):
  Python, Blender (`bpy`) y unos 143 MB de BodyParts3D. Hubo que proteger `fcntl` y
  `os.nice` (no existen en Windows), correr gltf-transform como `node cli.js` y
  correr el paso de Blender en un proceso aparte, porque `bpy` y `pxr` traen DLL que
  chocan (`tbb12.dll`, `usd_ms.dll`). Además, DBCLS volvió a publicar el archivo de
  BodyParts3D el 2026-11-20 (142,717,267 bytes, sha256 `ac7d9ab0b3d7…4793`) y el
  checksum fijado en `sources.py` del modelo ya no coincide: se fijó el nuevo en la
  copia local. Por esos parches el build queda marcado `"modified": true`.

**Verificado:** `tsc` limpio y `next build` 47/47 páginas. En el navegador (dev, modo
demo): las 3 animaciones en 3D con las 4 cámaras, el paso a 2D, sin WebGL (cae a
2D con el aviso), móvil a 375 px y "reducir movimiento" (arranca en pausa). En
producción (`next start`): el CSP real deja instanciar WebAssembly (la misma
llamada que usa el decodificador) y bloquea `eval()`, y los archivos del modelo se
sirven con su tipo. **Sin verificar:** las poses y los músculos de cada fase salen
de la técnica descrita, sin un entrenador (**falta su revisión**), y la animación
3D en producción con un alumno real (`next start` no tiene usuarios demo).

**Técnica revisada y 6 ejercicios nuevos (2026-12-05).** Se contrastó cada
movimiento con estudios y guías de natación, y la biblioteca pasa de 3 a 9
animaciones. Las fuentes van citadas en los comentarios de `cuerpo3d/movimientos.ts`.

- **Crol corregido:** el brazo se rehízo por cinemática inversa sobre la técnica
  medida en velocistas (McCabe, Sanders y Psycharakis 2015, tabla 1): codo ~33° en
  el agarre y ~70° bajo el hombro, mano ~60 cm bajo el agua, casi estirado al
  final y codo ~25 cm sobre el agua en el recobro. El rolido pasó a hombros ~50° y
  cadera ~20° a cada lado (antes ~43° y 35°). La patada de 6 tiempos va en
  diagonal (baja la pierna contraria a la mano que entra) y al respirar los hombros
  ruedan 8° más y la cara gira 92°.
- **Nuevos:** brazada y patada de espalda, brazada y patada de pecho, brazada de
  mariposa y patada de delfín, con fases, textos y músculos por rol. Los brazos
  salen de cinemática inversa sobre la trayectoria de los dedos, el codo y la palma
  que describen las fuentes (script de trabajo, no está en el repo). Las piernas y el
  tronco van a mano con los ángulos publicados: Kippenhan 2001 en la patada de pecho
  (cadera a 55° de flexión y 30° de abertura al empezar la patada, ~25° al final del
  barrido hacia abajo) y 0.5 m de amplitud en la de delfín. Salidas, virajes y
  combinado quedan fuera: piden mover el cuerpo entero y la pared.
- **Agua:** `Movimiento3D.agua` fija la altura y si hay ola de proa. Boca arriba el
  agua sube a 0.19 m, sin ola, con la cara fuera y el agua bajo las orejas.
- **2D calculado:** las 6 nuevas no tienen dibujo a mano. `scripts/cuerpo3d.mjs`
  calcula con el mismo rig su silueta lateral en 32 instantes
  (`animaciones/siluetas.json`, 32 KB) y `escenaSilueta()` (`escenas.tsx`) la
  interpola y la dibuja: es la miniatura de la biblioteca y el respaldo sin WebGL.
  **Hay que correr el script cada vez que cambia un movimiento.**
- **Registro:** `AnimacionId` (`tipos.ts`), la lista de `firestore.rules` y la de
  sus pruebas, `RECURSOS_INCLUIDOS` (categorías espalda, pecho y mariposa) e
  `index.tsx`.

**Verificado (2026-12-05):** `tsc` limpio, `next build` 47/47, reglas 405/405 y
`node scripts/cuerpo3d.mjs` (los 9 movimientos dentro de los límites del modelo).
En el navegador (dev, modo demo): las 6 nuevas en 3D con su fase, texto y músculos,
el 2D de espalda, pecho y mariposa, y las miniaturas. **Sin verificar:** las 4
cámaras, el móvil y el equipo sin WebGL con las nuevas, y la revisión de un
entrenador.

**Salidas y virajes (2026-12-06).** 4 animaciones más (13 en total): salida de
poyete, salida de espalda, viraje de voltereta y viraje abierto. El viraje de
espalda queda pendiente.

- **Motor:** `Movimiento3D.trayecto` da la posición de la pelvis (y, z) en el
  tiempo y vuelve la animación de una sola vez (las pistas no dan la vuelta), y
  `borde` dibuja la pared (con la T) o la pared con el poyete. Las medidas están en
  `BORDE` (`movimientos.ts`): borde de adelante a 0.65 m del agua (regla 0.5–0.75),
  plataforma a 8° (máx. 10°) y placa a 30° de la plataforma (OSB11); el agarre de
  espalda y la T van a ojo. La cámara sigue a la pelvis, 1.5 veces más lejos.
- **Tiempos reales:** salida de poyete 3.2 s (0.72 s en el poyete y ~4.3 m/s al
  despegar, Frontiers 2023; vuelo 0.3 s), salida de espalda 3.0 s (suelta ~0.55 s
  tras la señal, despega 0.21 s después y vuela ~0.17 s, de Jesus 2015), virajes
  3.2 s. A 1× se ven a media velocidad.
- **Cómo se hicieron:** cinemática inversa con contactos fijos (pies y manos sobre
  el poyete, el agarre o la pared) en un script de trabajo que no está en el repo.
  Quedan roces de 4–8 cm (la punta del pie con el borde del poyete al despegar, la
  mano al soltar en el viraje abierto, la punta del pie al llegar a la pared).
- **2D:** el script ahora corre el cuerpo con su trayecto, achica la escala si el
  recorrido no cabe y guarda la pared y el poyete (`siluetas.json`, 75 KB). La
  estela sigue a la pelvis, sin resaltar brazos ni piernas.
- **Registro:** igual que las anteriores; categoría técnica, y espalda la salida
  de espalda.

**Verificado (2026-12-06):** `tsc` limpio, `next build` 47/47, reglas 409/409,
`node scripts/cuerpo3d.mjs` (13 movimientos dentro de los límites) y, en el
navegador, la salida de poyete en 3D y 2D y el viraje de voltereta en 3D. **Sin
verificar:** las otras dos en el navegador, el móvil, y la revisión de un
entrenador.

**Fotos 3D, 2D de emergencia, tareas, seguimiento e integración (2026-12-07).**
El 3D pasa a ser lo principal y la Zona Virtual se conecta con el resto de la app:
el alumno hace lo que le asigna su profe, el profe sigue a sus alumnos virtuales y
el admin ve cómo va el módulo.

- **Fotos del modelo 3D:** `scripts/miniaturas3d.mjs` abre cada animación en un
  Edge sin ventana (con `npm run dev` en modo demo), deja el modelo quieto en
  `tMiniatura` y guarda `public/media/cuerpo3d/miniaturas/<id>.webp` (13 fotos de
  10–14 KB). Es la miniatura de la biblioteca y del plan del día, la portada del
  reproductor mientras carga el 3D y la imagen de la tarjeta del dashboard. Si una
  animación no tiene foto, la miniatura cae al cuadro 2D. **Hay que correr el
  script cada vez que cambia o se agrega un movimiento.**
- **3D primero, 2D de emergencia:** el reproductor abre en 3D y solo pasa a 2D si
  no hay WebGL, si se cae el contexto gráfico (`webglcontextlost`) o si va muy
  lento. Para lo lento, cada 5 s de animación a la vista mira la mediana del tiempo
  entre cuadros: si pasa de 55 ms (~18 por segundo) baja la resolución a 1× y, si la
  siguiente tanda sigue lenta, pasa a 2D. Un cuadro de más de 1 s cuenta como 1 s y
  el rato con la pestaña oculta no cuenta. El 2D dice por qué y tiene "Volver al
  modelo 3D"; en 3D está "¿Se traba? Ver la versión simple". La elección dura hasta
  recargar la página.
- **Tareas del alumno:** el profe asigna hasta 8 ejercicios de la biblioteca por
  día (`ejercicios`). El alumno marca cada línea del plan y cada ejercicio
  (`hechas`, con llaves `s<n>` y `e:<recursoId>`), abre los ejercicios en 3D desde
  su plan del día y cuenta qué tan duro fue (1–10) con un comentario (500
  caracteres). `completado` = todo hecho. Las reglas le dejan escribir solo esos
  campos (`progresoEntrenamientoValido`) y el profe ve el reporte en el
  planificador. Los documentos viejos sin estos campos se normalizan al leerlos.
- **Seguimiento:** `/portal/virtual/alumnos` ("Mis alumnos" del profe, "Seguimiento"
  del admin) muestra el cumplimiento de 7 y 28 días, quién no tiene plan la
  próxima semana, el esfuerzo medio y lo último que contó cada alumno, con enlaces
  al planificador en ese alumno y día (`?alumno=&fecha=`) y a su chat
  (`?alumno=`). El admin ve además a quién pagó el Plan Virtual y no tiene profe, y
  una tabla por profe. La cuenta está en `lib/virtual/seguimiento.ts` (pruebas:
  `node --test tests/seguimiento.test.mjs`). Para el profe es una consulta por
  alumno (lo exigen las reglas); con decenas de alumnos convendría una sola por
  profe con un índice nuevo.
- **Integración:** "Zona Virtual" en el menú del profe y del admin lleva al
  seguimiento; resumen en `/portal` y `/portal/alumnos`; ficha en el panel admin
  (cuenta con los usuarios de Firestore: en modo demo da 0, como el resto del
  panel); tarjeta en el dashboard del alumno (a `/virtual` si tiene el plan, si no
  a `/dashboard/planes`).
- **Aviso al profe:** cuando el alumno termina el día o pulsa "Enviar a mi profe",
  `useEntrenamientos` llama a `POST /api/virtual/reporte` y al profe le llega un
  aviso en la campana ("Mateo terminó su entrenamiento", con el día, el esfuerzo y
  el comentario recortado a 140 caracteres) que lleva al seguimiento. Lo escribe el
  servidor porque las reglas no dejan que un alumno escriba avisos para otro. El
  texto sale del entrenamiento guardado y la ruta solo lee el día de quien llama.
  Un aviso por alumno y día (id `virtual_<alumno>_<fecha>`): si vuelve a reportar,
  se reescribe y queda otra vez sin leer. Marcar una casilla suelta no avisa. En
  modo demo no se manda.
- **De paso:** `Card` (`components/ui`) mete a sus hijos en un div, así que el
  `flex`/`gap` de su `className` no les llegaba: se arreglaron las fichas del panel
  admin y las tarjetas de la biblioteca y del seguimiento (el div interno ahora es
  `h-full`, para que un hijo con `h-full flex` reparta el alto). El aviso "Instala
  Faros" queda debajo de los modales (z-115) y la campana de notificaciones ya no
  consulta Firestore en modo demo.

**Verificado (2026-12-07):** `tsc` limpio, `next build`, reglas 435/435 y
`node --test tests/seguimiento.test.mjs` (3/3, incluido el texto del aviso al
profe; la ruta del aviso solo se probó en dev sin credenciales: sin token → 401).
En el navegador (dev, modo demo):
el plan del día del alumno (marcar, reportar, abrir un ejercicio en 3D), el
planificador con el reporte y los ejercicios, el seguimiento del profe y del admin,
el resumen del portal, la ficha del admin, la tarjeta del dashboard y la biblioteca
con las fotos. El 2D de emergencia, con un Edge sin ventana (script de trabajo, no
está en el repo): CPU 20 veces más lenta → baja la resolución → 2D con su aviso;
volver al 3D; contexto perdido → 2D; sin WebGL → 2D. **Sin verificar:** con
Firebase real (las reglas nuevas no están desplegadas), en un celular de verdad, y
la revisión del entrenador.

---

## 7. Pendientes actuales (post-auditoría 2026-08-21)

- [ ] **Animaciones 3D (6.19): revisión de un entrenador.** Que un entrenador vea
  las 13 animaciones (incluidas salidas y virajes) y corrija las poses (alto del codo, rolido, profundidad de la
  patada, giro de la cabeza al respirar, ritmo de pecho y mariposa) y los músculos
  de cada fase, en `cuerpo3d/movimientos.ts`; después, `node scripts/cuerpo3d.mjs`
  revisa que los ángulos nuevos no pasen los límites del modelo y rehace las
  siluetas 2D.
- [x] ~~Service worker: el video de portada del login no carga con el SW activo~~ —
  corregido 2026-12-04. Venía de 843b913: el `<video>` pide por rangos, el servidor
  responde 206, `cache.put` rechaza las respuestas parciales y `staleWhileRevalidate`
  devolvía 504. Ahora las peticiones con `Range` van directo a la red y
  `saveToCache()` guarda solo respuestas 200 u `opaque`, en segundo plano. Si falla
  el guardado, la página igual recibe la respuesta de red. Probado con `next start`:
  el video responde 206 y se reproduce. Efecto: el video no queda disponible sin
  conexión (sin red solo se ve el póster; antes tampoco se guardaba).
- [x] ~~Service worker: la caché `runtime` nunca guarda páginas~~ — corregido
  2026-12-04, subido el 2026-12-07. `networkFirstPage` hacía `res.clone()` cuando la
  página ya había consumido la respuesta; ahora usa `saveToCache()`, que copia antes
  de entregar y guarda solo las 200. Guardar el HTML no expone datos: todas las
  páginas son estáticas, iguales para todos. Además el SW ya no intercepta nada de
  `/api/`: `/api/comprobante` acepta el token en la URL y las páginas se buscan con
  `ignoreSearch`, así que un comprobante podía salir en lugar de otro. Probado con
  `next start`: sin red, `/registro` abre desde la caché. Riesgos: tras un deploy
  lento, una página ya visitada sale con el HTML anterior hasta recargar, y la caché
  `runtime` no tiene tope (se vacía al subir `VERSION`).

- [ ] **Zona Virtual (6.19): desplegar reglas e índices y probar con Firebase real.**
  Las reglas ya pasan 435 pruebas en el emulador (`npm run test:rules`, incluido el
  avance y el reporte del alumno del 2026-12-07), pero los 2 índices nuevos de
  `virtual_entrenamientos` (que el emulador no exige) y el flujo completo con
  cuentas reales (alumno virtual, profesor y admin: asignar ejercicios, marcarlos,
  reportar, verlo en el seguimiento y que al profe le llegue el aviso) siguen sin
  probarse.
  Desplegar el código antes o junto con las reglas: los alumnos con un Plan Virtual
  aprobado antes del 2026-11-26 reciben `accesoVirtual` vía `POST /api/virtual/acceso`
  al entrar a `/virtual`; con las reglas nuevas y el código viejo quedarían sin
  biblioteca, Aula ni marcas.
  Desplegar primero en un proyecto de pruebas: `firebase deploy --only
  firestore:rules,firestore:indexes --project <proyecto-de-pruebas>`. **Ojo:**
  `.firebaserc` apunta por defecto a PRODUCCIÓN (`faros-training-center`); sin
  `--project`, ese mismo comando despliega a producción.
- [ ] **Verificar en producción** que el commit desplegado se comporta igual que en
  las pruebas locales — todo se probó en `localhost`, no en producción.
- [ ] **Incluir `firestore:rules,storage` en el checklist de deploy**: no se
  despliegan con `apphosting:rollouts:create` (ver 6.10) — hay que acordarse de
  correrlo aparte cada vez que se toque `firestore.rules` o `storage.rules`.
- [x] ~~Revisar las 14 vulnerabilidades de Dependabot~~ — bajado a 8 (ver 6.8) y
  luego a 5 con el upgrade a Next 16 (ver 6.17). Las 5 restantes son la cadena
  `firebase-admin`/`uuid` — no se tocan a propósito, el único "fix" es una
  regresión a una versión más vieja.
- [x] ~~Decidir el alcance de `/portal/alumnos`~~ — resuelto 2026-08-21: se acotó a
  "mis alumnos" (inscritos en clases donde el profesor es `instructor_id`); el admin
  sigue viendo a todos. No existe campo "profesor asignado" en `Usuario`, así que la
  relación se deriva de `Clase.estudiantes_inscritos`.
- [x] ~~Auditar landing page + login~~ — resuelto 2026-08-21, ver 6.9. Sin bugs de
  fondo; se corrigió el mock de desarrollo con `tasaAsistencia` mal formateada.
- [ ] **Deploy manual**: `apphosting.yaml` está bien, pero `ABIU: Disabled` — no hay
  auto-deploy al hacer push a GitHub. Cada fix requiere correr el rollout a mano
  (`firebase apphosting:rollouts:create`); ya nos mordió una vez esta sesión (un fix
  quedó en el repo sin desplegar). **Confirmado 2026-08-23: no se puede activar por
  CLI** — no existe `apphosting:backends:update` ni una flag para esto en
  `apphosting:backends:create`. Solo se activa desde la consola web de
  Firebase (conectar/autorizar el repo de GitHub con "rama en vivo"), un
  paso manual que requiere el login del dueño del proyecto.
- [x] ~~Fase 6 (PWA hardening)~~ — completada 2026-08-23, ver 6.12.
- [x] ~~Fase 5 (Mensajería)~~ — completada y probada en dispositivo real
  2026-08-23, ver 6.14 y 6.15. Fase 7 (QA + staging) sigue pendiente.
- [x] ~~`sedes`/`grupos`/`tarifas` exigen login para leerse~~ — resuelto
  2026-08-23: se abrieron a lectura pública (`allow read: if true`) en
  `firestore.rules`. Confirmado que `/dashboard/planes` sí es alcanzable
  sin login (no usa `useRoleGuard`), así que el problema era real, no
  teórico. Es catálogo/precios, no datos sensibles.
- [x] ~~`VELOCIDAD` hardcodeado en `dashboard/page.tsx`~~ (ver 6.13 y 6.16) —
  reemplazado por "Asistencia semanal" con datos reales de `asistencias`.
- [x] ~~Limpiar código muerto: `ROSTER`/`AtletaRoster`/`pctAsistencia`~~ —
  borrado 2026-08-23, confirmado sin importadores en todo `src/`.
- [x] ~~Desplegar `firestore.rules` y probar Mensajería contra Firestore real~~
  — desplegado y verificado en dispositivo real 2026-08-23 (ver 6.14 y
  6.15): backfill corrido, muro grupal y DM funcionando, fotos de perfil
  en los mensajes, teclado de iOS ya no corta el chat.
- [x] ~~Verificar el índice compuesto de `/cancelar`~~ — confirmado
  2026-08-23 corriendo la query tal cual contra Firestore real (script
  puntual con Admin SDK, no quedó en el repo): `nombre_clase == X` +
  `estudiantes_inscritos array-contains uid` corre sin pedir índice
  compuesto. No hace falta tocar `firestore.indexes.json`.

**Con esto, ya no queda ningún pendiente de código conocido** — lo único
que falta para el lanzamiento es Fase 7 (QA + staging, ver sección 3) y
las tareas de proceso/infra ya anotadas (auto-deploy, Dependabot).

- [ ] **Probar el Plan Virtual end-to-end con cuentas reales** (ver
  6.18) — alumno solicita eligiendo entrenador → admin aprueba → el
  profesor le agrega sesiones desde `/portal/virtual` → el alumno las ve
  y marca completadas en `/dashboard/virtual`. Solo se verificó que
  compila y que las rutas responden 200 en producción, no el flujo real.

---

## 8. Riesgos y decisiones abiertas

- **Storage vs. terceros:** ¿comprobantes en Firebase Storage o en un servicio como Cloudflare Images? Firebase es más simple y ya está en el stack.
- ~~**Códigos de invitación:** ¿one-shot o multi-uso con expiración?~~ Resuelto 2026-08-21 — se quitó el sistema completo (ver 6.4); el flujo real es registro como estudiante + promoción manual de rol.
- **Notificaciones push:** ¿FCM ahora o post-lanzamiento? Recomendado post-lanzamiento (Fase 6+).
- **Modo mock/demo:** ya está protegido por `NODE_ENV`, pero conviene añadir un test de humo en CI que verifique que un build de producción no expone `MOCK_USERS`.
- **Índices de Firestore:** al agregar nuevas queries en Fase 3 y 4 revisar `firestore.indexes.json`.
- **Deploy manual (`ABIU: Disabled`):** ¿activar auto-deploy en App Hosting, o mantener el rollout manual? Ver 7.

---

## 9. Estimación total

| Fase | Días |
|---|---|
| 1 — Cloud Functions | 2-3 |
| 2 — Compra de plan | 2-3 |
| 3 — Inscripción a clase | 2 |
| 4 — Admin CRUD | 2-3 |
| 5 — Mensajería | 2 |
| 6 — PWA hardening | 1 |
| 7 — QA + deploy | 2-3 |
| **Total** | **13-17 días de trabajo enfocado** |

Con 1 desarrollador full-time: **~3 semanas**. Con paralelización (frontend + backend): **~2 semanas**.
