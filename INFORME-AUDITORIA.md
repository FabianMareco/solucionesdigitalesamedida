# Informe de auditoría · solucionesdigitalesamedida.vercel.app

Fecha: 2 de diciembre de 2026 · Rama: `claude/intelligent-babbage-w5pfaj` (todavía no publicado en `main`).
Prompt usado: «Checklist de lanzamiento seguro — prompt de auditoría (v2)».
Todas las pruebas de ataque se hicieron contra un servidor local (`next start` con contraseña de prueba y almacenamiento JSON local), nunca contra producción. Contra producción solo se hicieron lecturas normales (cabeceras, códigos de respuesta y Lighthouse).

## Resumen

**Qué es el proyecto:** una web pública estática (dos páginas en `public/`) más un panel de administración privado (`/admin`, Next.js + Postgres en Neon) para registrar clientes y trabajos. No hay registro de usuarios, pagos, subida de archivos, links con token ni tareas programadas.

**Riesgo antes:** medio.
- El sitio público era de riesgo bajo: estático y sin datos.
- El panel tenía tres puntos débiles: el login sin límite real de intentos (fuerza bruta posible), los errores internos que se mostraban al cliente y la falta de cabeceras de seguridad.
- Faltaba todo lo de lanzamiento: privacidad, términos, imagen para compartir, sitemap, robots y 404.

**Riesgo después:** bajo.
- **Login:** limitado entre instancias (5 fallos por IP y 30 en total cada 15 minutos, guardados en Postgres).
- **Origen:** control de origen contra CSRF en toda escritura.
- **Errores:** sin detalles internos.
- **Cabeceras:** CSP estricta y el resto de las cabeceras.
- **Datos:** validación de tipos.
- **Lanzamiento:** páginas legales en borrador y SEO completo.

**Hallazgo importante, no de seguridad: el panel `/admin` nunca se publicó.** Vercel sirve solo los archivos estáticos: `/admin`, `/api/admin/*` y `/servicios` dan 404 en producción. Seguramente el proyecto está configurado como «Other» en vez de «Next.js». Ver «Pendientes manuales», punto 1.

**Claves a rotar: ninguna.** No se encontraron secretos en el código, en `public/` ni en el historial de Git (búsqueda manual y detect-secrets: 0 hallazgos).

## Hallazgos críticos primero

1. 🔧 **Fuerza bruta en el login del panel.** Solo había una demora de 0,8 s, que en serverless no frena nada. Ahora hay un límite persistente en Postgres, probado: 5 fallos → 429 con `Retry-After`; otra IP sigue pudiendo entrar.
2. 🔧 **Errores 500 con detalles internos.** La API respondía `'Error del servidor: ' + e.message`, que podía mostrar detalles de la base. Ahora responde un mensaje genérico y el detalle queda solo en el log.
3. 🔧 **Sin cabeceras de seguridad.**
   - Se agregaron CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`; HSTS ya estaba.
   - Rigen en Vercel (`vercel.json`) y en Next.js (`next.config.mjs`).
4. ⚠️ **El panel no está en producción.** Hay que cambiar la configuración de Vercel y cargar las variables de entorno.

## Tabla de puntos

| # | Punto | Estado | Qué encontré | Qué hice | Archivos |
|---|---|---|---|---|---|
| 1 | Secretos en código, bundle y /public | ✅ | Nada sensible. Al cliente solo llegan WhatsApp y correo públicos. | — | — |
| 2 | Variables de entorno | 🔧 | `.gitignore` solo cubría `.env*.local`; no había `.env.example`. | Ignorar todo `.env*` salvo el ejemplo; `.env.example` sin valores. | `.gitignore`, `.env.example` |
| 3 | Secretos en el historial de Git | ✅ | detect-secrets y búsqueda por patrones sobre todo el historial: 0 hallazgos. Nunca se subió un `.env`. | — (ver pendiente 9, sobre el peso del historial) | — |
| 4 | Archivos expuestos | ✅ | `/.env`, `/.git/config`, `/package.json`, `/.next/*`, `/lib/*` → 404 en producción. Sin `.map`, `.sql`, `.log` ni backups en `public/`. | Source maps del navegador apagados explícitamente. | `next.config.mjs` |
| 5 | Debug apagado | 🔧 | `console.warn` técnicos del sistema de diseño (sin datos personales); errores con detalle hacia el cliente. | Errores genéricos al cliente; `poweredByHeader: false`. | `lib/auth.js`, `next.config.mjs` |
| 6 | Contraseñas propias | ✅ | Una sola contraseña de administrador en variable de entorno, comparada en tiempo constante. No hay usuarios. | — | `lib/auth.js` |
| 7 | Cookies de sesión | 🔧 | `HttpOnly`, `SameSite=Lax` y `Secure`, pero 30 días y firmada con la contraseña tal cual. | Vence a los 7 días; se firma con `ADMIN_SECRET` o con un derivado de la contraseña, y cambiar la contraseña cierra las sesiones. | `lib/auth.js` |
| 8 | CSRF | 🔧 | Las escrituras confiaban solo en `SameSite=Lax`. | Control de `Sec-Fetch-Site`/`Origin` en toda escritura y en el login. Probado: 403 desde otro sitio, aun con sesión válida. | `lib/auth.js`, `pages/api/admin/login.js` |
| 9 | Recuperación y verificación | ➖ | No hay registro ni recuperación: la contraseña la cambiás vos en Vercel. | — | — |
| 10 | Admin protegido en el servidor | ✅ | `getServerSideProps` redirige y cada API responde 401 sin sesión. Probado: 307 → login; 401 con cookie falsa. | Log de accesos denegados (IP recortada). | `pages/admin/*`, `lib/auth.js` |
| 11 | IDOR | ➖ | Un solo administrador ve todos los datos por diseño; no hay datos de otros usuarios. | — | — |
| 12 | Links con token | ➖ | No hay. | — | — |
| 13 | Endpoints internos o cron | ➖ | No hay. | — | — |
| 14 | Base de datos | ✅/⚠️ | Neon solo se usa desde el servidor, con la URL en variable de entorno. | Ver pendiente 6 (rol y respaldos en Neon). | `lib/store.js` |
| 15 | Consultas seguras | 🔧 | SQL parametrizado y columnas de lista blanca, ya bien. Un objeto `{"$gt":""}` se guardaba como texto. | Solo se acepta texto o número; lo demás → 400. Probado. | `lib/store.js` |
| 16 | Validación de formularios | ✅ | Validación en el servidor (largos, fechas, montos, estados, monedas) y en el cliente. | — | `lib/store.js`, `pages/admin/index.js` |
| 17 | XSS | ✅ | React escapa todo; los enlaces `javascript:` quedan como `https://javascript:…`, que no se ejecuta. Probado: `<img onerror=alert(1)>` guardado se ve como texto y no se ejecuta. | CSP como segunda barrera. | — |
| 18 | Subida de archivos | ➖ | No hay subida. La importación de JSON tiene un límite de 2 MB (probado: 413 con 3 MB) y valida todo antes de guardar. | — | `pages/api/admin/import.js` |
| 19 | Spam y abuso en formularios públicos | ➖ | El sitio público no tiene formularios: el contacto es por WhatsApp y correo. | — | — |
| 20 | Pagos | ➖ | No hay pagos en línea. Los montos del panel son anotaciones internas. | — | — |
| 21 | HTTPS y HSTS | ✅ | Vercel redirige a HTTPS y ya enviaba HSTS con `preload`. | HSTS también en la config. | `security-headers.mjs` |
| 22 | Cabeceras de seguridad | 🔧 | Faltaban todas salvo HSTS. | CSP estricta en las páginas públicas (scripts en línea por hash SHA-256) y CSP propia para `/admin`, más el resto de las cabeceras. Probado en el navegador: 0 violaciones en las 4 páginas. | `security-headers.mjs`, `next.config.mjs`, `vercel.json`, `scripts/sync-vercel-headers.mjs` |
| 23 | CORS | ✅ | La API no envía CORS (solo mismo origen). Los archivos estáticos llevan `Access-Control-Allow-Origin: *` por defecto de Vercel, sin credenciales: riesgo nulo para contenido público. | — | — |
| 24 | Límite de peticiones | 🔧 | No había. | Login limitado en Postgres (sirve entre instancias). La API ya exige sesión. | `lib/ratelimit.js` |
| 25 | Registro y vigilancia | 🔧/⚠️ | No había logs de seguridad. | Logs de login fallido, bloqueo por límite y acceso denegado, con IP recortada y sin contraseñas. Las alertas son un pendiente (punto 7). | `lib/auth.js`, `pages/api/admin/login.js` |
| 26 | npm audit | ✅ | 0 vulnerabilidades. | `@neondatabase/serverless` 1.2.1 → 1.2.2 (parche). Next 16.5 y React 19.3 disponibles, sin avisos de seguridad. | `package.json` |
| 27 | Paquetes sin uso | ✅ | depcheck: ninguno. Los «faltantes» son scripts de marketing, no del sitio. | — | — |
| 28 | Política de privacidad | 🔧 | No había. | Borrador según lo que el sitio realmente hace (sin cookies, analítica ni formularios; contacto por WhatsApp y correo; panel en Vercel y Neon), con la leyenda de la AAIP. | `public/privacidad.html` |
| 29 | Retención y backups | 🔧/⚠️ | No estaba definido. | En la política: consultas 12 meses; clientes según las normas contables. El borrado a pedido se hace desde el panel. Respaldos de Neon: pendiente 6. | `public/privacidad.html` |
| 30 | Términos y condiciones | 🔧 | No había. | Borrador: presupuestos, alcance, pagos, anticipo, entregas, soporte, propiedad, responsabilidad y ley aplicable. | `public/terminos.html` |
| 31 | Banner de cookies | ➖ | No hace falta: el sitio no usa cookies (solo el idioma en almacenamiento local) y la cookie del panel es esencial. | Enlaces a privacidad y términos en el footer. | `public/index.html`, `public/servicios.html` |
| 32 | Metatítulo y metadescripción | 🔧 | Títulos de 67 caracteres y descripciones de 204/183 (límites: 60 y 155). | Títulos de 45 y descripciones de 147/131, en los tres idiomas del título. | `public/*.html` |
| 33 | Open Graph y Twitter | 🔧 | Faltaban imagen, URL y tarjeta de Twitter. | Imagen 1200×630 con la web real (`img/og.jpg`), `og:url`, `og:locale`, `twitter:card`, `canonical`. | `public/*.html`, `public/img/og.jpg` |
| 34 | Favicon completo | 🔧 | Solo `favicon.svg`. | `favicon.ico`, `apple-touch-icon.png`, íconos 192 y 512, `site.webmanifest`. | `public/` |
| 35 | sitemap y robots | 🔧 | No había. | `sitemap.xml` con las 4 páginas públicas; `robots.txt` que no lista rutas privadas. El panel tiene `noindex` (meta y `X-Robots-Tag`). | `public/robots.txt`, `public/sitemap.xml` |
| 36 | Página 404 | 🔧 | La 404 de Vercel era la genérica. | `404.html` con el estilo del sitio y enlace al inicio; la 404 de Next.js muestra la misma. | `public/404.html`, `pages/404.js` |
| 37 | Enlaces rotos | ✅/⚠️ | Internos: 9 revisados, 0 rotos. Externos (WhatsApp, Instagram, LinkedIn, TikTok, MUEVETE): no los pude verificar desde acá (la red los bloquea); revisalos a mano una vez. | — | — |
| 38 | Un CTA principal claro | ✅ | «Hablemos» en el hero, la barra móvil y el cierre. | — | — |
| 39 | Imágenes | 🔧 | `despensa.png` de 340 KB; fotos de 1200–1800 px servidas también en el celular. | `despensa.webp` (58 KB); versiones de 800 px con `srcset` (26–76 KB). | `public/img/`, `public/index.html` |
| 40 | Lighthouse móvil | 🔧 | Producción, antes: **86** en rendimiento (LCP 4,1 s). En local, antes: 77 (LCP 5,4 s). | El párrafo del hero se ve desde el primer pintado; imágenes responsivas; las 7 hojas de estilo unidas y minificadas en `bundle.min.css` (286 → 173 KB, una sola petición) y fuentes precargadas. El sitio queda idéntico al píxel (comparación de capturas completas en 1440 y 390 px). Local ahora: **92** de mediana (LCP 3,3 s, FCP 1,4 s); accesibilidad, buenas prácticas y SEO en 100. | `scripts/build-css.mjs`, `public/assets/bundle.min.css`, `public/*.html` |
| 41 | Texto alt | ✅ | Las 8 imágenes tienen alt descriptivo. | — | — |
| 42 | Contraste WCAG AA | 🔧 | La horita de las burbujas carmesí: 4,44:1. | Opacidad 0,85 → pasa 4,5:1. Accesibilidad de Lighthouse: 100 en las tres páginas. | `public/assets/site.css` |
| 43 | Móvil 360 / 390 / 768 | ✅ | Sin scroll horizontal en las 5 páginas y los 3 anchos. | — | — |
| 44 | Analytics | ⚠️ | No hay medición. | Propuesta: Vercel Web Analytics (sin cookies, así que no necesita banner). Pendiente 4. | — |

## Pruebas realizadas (Fase 10, contra el servidor local)

| Prueba | Resultado |
|---|---|
| `/admin` sin sesión | 307 → `/admin/login` ✅ |
| API sin sesión, con cookie inventada y con firma falsa | 401 ✅ |
| Login desde otro sitio | 403 ✅ |
| Escritura con sesión válida pero desde otro sitio | 403 ✅ |
| 7 intentos fallidos desde una IP | 401 ×5, después 429 ✅; otra IP entra normal ✅ |
| Payload XSS guardado como nombre de cliente | se muestra como texto, ningún `alert` ✅ |
| Enlace `javascript:alert(document.cookie)` | se guarda como `https://javascript:…` ✅ |
| Objeto `{"$gt":""}` como nombre | 400 «Tipo de dato inválido» ✅ |
| Importación de 3,3 MB | 413 ✅ |
| Cabeceras con `curl -I` | CSP, HSTS, nosniff, frame, referrer, permissions y COOP presentes ✅ |
| CSP en el navegador | 0 violaciones en `/`, `/servicios`, `/admin/login` y `/admin` ✅ |
| Precio manipulado, cron sin secreto, token de otra reserva, subida de archivo | ➖ no existen en este proyecto |

## Pendientes manuales (los hacés vos)

1. **Publicar el panel: cambiar Vercel a Next.js.**
   1. Vercel → proyecto → Settings → Build and Deployment → Framework Preset: **Next.js**.
   2. Dejá vacíos «Output Directory» y «Build Command», para que use los de Next.
   3. En Settings → Environment Variables cargá `ADMIN_PASSWORD` (una frase larga) y `ADMIN_SECRET`, que podés generar con `openssl rand -base64 48`. Usá valores distintos para Production y para Preview.
   4. Conectá la base en Storage → Create Database → Neon. Eso agrega `DATABASE_URL`.
   5. Volvé a publicar y probá: `/servicios` debería abrir, y `/admin` pedir la contraseña.
   - Si preferís no publicar el panel todavía, no cambies nada: el sitio público sigue funcionando igual y ya recibe las cabeceras nuevas por `vercel.json`.
2. **Verificar las cabeceras después de publicar.** Corré `curl -I https://solucionesdigitalesamedida.vercel.app/` y revisá que aparezcan `content-security-policy` y `x-frame-options`. También podés pasar el sitio por securityheaders.com.
3. **Search Console.** Agregá la propiedad y verificá con la etiqueta HTML o el DNS. Después cargá `https://solucionesdigitalesamedida.vercel.app/sitemap.xml` en Sitemaps.
4. **Analytics (opcional).** En Vercel → Analytics → Enable Web Analytics; no usa cookies. Avisame y agrego el script y los eventos en «Hablemos» y WhatsApp.
5. **Legal.**
   - Revisá los dos borradores con un profesional.
   - Consultá si corresponde inscribir la base de clientes del panel en el Registro Nacional de Bases de Datos de la AAIP.
   - Cuando estén revisados, sacá la etiqueta «BORRADOR».
6. **Neon.**
   - En la consola de Neon, confirmá la región y que esté activa la restauración a un punto en el tiempo (respaldos).
   - Si te ofrece usuarios por rol, usá uno solo con permisos sobre la base del panel.
   - Las tablas se crean solas: `clients`, `projects` y `login_attempts`.
7. **Alertas.**
   - En Vercel → Logs filtrá por `[login]` y `[admin]` para ver intentos fallidos y accesos denegados.
   - Para recibir avisos, conectá un Log Drain o Sentry, con alertas por picos de 401/429 y por errores 5xx.
8. **Enlaces externos.** Abrí una vez los enlaces de WhatsApp, Instagram, LinkedIn, TikTok y MUEVETE desde la web publicada.
9. **Peso del historial de Git.** Un commit de la rama tiene el caché de música (460 MB). No es un riesgo de seguridad, pero conviene que no llegue a `main`. Al publicar, usá **«Squash and merge»**. La alternativa es reescribir ese commit; no lo hice porque el prompt pide no reescribir el historial sin tu OK.
10. **Dominio propio (recomendado para verse profesional).** Comprá, por ejemplo, `solucionesdigitalesamedida.com.ar` y conectalo en Vercel → Domains. Después avisame y actualizo canonical, OG y sitemap.

## Cómo mantener el CSS

Las hojas de estilo originales siguen en `public/assets/` y son la fuente. Si editás alguna, corré `npm run css`: eso regenera `public/assets/bundle.min.css`, que es lo que cargan las páginas.

## Cómo mantener las cabeceras

Si editás un `<script>` en línea de `public/index.html` o `public/servicios.html`, corré `npm run headers`. Así se recalcula el hash que permite ese script en la CSP; si no, el navegador lo bloquea. Las cabeceras viven en `security-headers.mjs`.
