/** @type {import('next').NextConfig} */

const ES_DEV = process.env.NODE_ENV !== 'production'

// Endpoints con los que el navegador SÍ puede hablar. Todo lo demás
// queda bloqueado: si algún día se cuela un script malicioso, no puede
// mandar los datos de los alumnos a un servidor ajeno.
const FIREBASE_ENDPOINTS = [
  'https://*.googleapis.com',
  'https://*.firebaseio.com',
  'https://*.firebaseapp.com',
  'https://*.cloudfunctions.net',
  'wss://*.firebaseio.com',
].join(' ')

// Content-Security-Policy.
// Nota honesta: script-src necesita 'unsafe-inline' porque Next inyecta
// scripts en línea para hidratar. Endurecerlo con nonce exige middleware;
// queda anotado como siguiente paso. Aun así frame-ancestors, object-src,
// base-uri y form-action ya cierran los abusos más comunes.
const CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval': el modelo 3D de la Zona Virtual viene comprimido
  // (meshopt) y se descomprime con WebAssembly. Solo habilita compilar
  // WASM, no eval() de JavaScript.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${ES_DEV ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  // firebasestorage.googleapis.com: fotos de comprobantes y de perfil.
  "img-src 'self' data: blob: https://*.googleusercontent.com https://firebasestorage.googleapis.com",
  "media-src 'self'",
  // Plan Virtual: los videos de las rutinas se embeben desde YouTube/Vimeo
  // (nunca se suben a Storage) — sin frame-src, el navegador cae a
  // default-src 'self' y bloquea el <iframe> en silencio.
  "frame-src https://www.youtube.com https://player.vimeo.com",
  // https://fonts.g*.com también en connect-src (no solo font-src): el
  // service worker necesita poder cachearlas con fetch() para que el
  // ícono de Material Symbols no dependa del cache HTTP nativo del
  // navegador — en iOS ese cache es mucho menos confiable sin señal.
  `connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com ${FIREBASE_ENDPOINTS}${ES_DEV ? ' ws://localhost:* http://localhost:*' : ''}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  // Nadie puede meter la app en un <iframe> (clickjacking).
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // Los formularios solo pueden enviarse a nuestro propio origen.
  "form-action 'self'",
  "object-src 'none'",
  ...(ES_DEV ? [] : ['upgrade-insecure-requests']),
].join('; ')

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  // Refuerzo de frame-ancestors para navegadores viejos.
  { key: 'X-Frame-Options', value: 'DENY' },
  // Impide que el navegador "adivine" tipos MIME y ejecute lo que no debe.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // No filtrar la ruta (que puede llevar ids) hacia sitios externos.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // La app no usa estos permisos: se niegan de entrada.
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
]

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          ...SECURITY_HEADERS,
          // HSTS solo en producción: en local se sirve por http y
          // forzar https dejaría el dev server inaccesible.
          ...(ES_DEV
            ? []
            : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]),
        ],
      },
      {
        source: '/sw.js',
        headers: [
          // no-store, y no `max-age=0, must-revalidate`: los archivos de
          // public/ se sirven con un ETag `W/"<tamaño>-<mtime>"` donde el
          // mtime está fijado a 1980-01-01 por el build reproducible, así
          // que el ETag depende SOLO del tamaño. Subir la VERSION del SW
          // ('faros-v11' → 'faros-v12') no cambia la longitud del archivo:
          // el ETag salía idéntico, el servidor respondía 304 y el
          // navegador se quedaba con el worker viejo para siempre — el
          // versionado nunca llegaba a invalidar nada. Sin almacenar la
          // respuesta no hay petición condicional que pueda dar 304.
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ]
  },
}
export default nextConfig
