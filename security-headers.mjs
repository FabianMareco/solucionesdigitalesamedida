// Cabeceras de seguridad del sitio: una sola fuente para Next.js (next.config.mjs) y para Vercel (vercel.json,
// que se genera con `npm run headers`). Si cambiás un <script> en línea de public/*.html, volvé a correr ese comando:
// la CSP permite cada script en línea por su hash SHA-256.
import fs from 'node:fs';
import crypto from 'node:crypto';

const inlineHashes = () => {
  const out = new Set();
  for (const f of ['public/index.html', 'public/servicios.html']) {
    const html = fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
      out.add(`'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  }
  return [...out];
};

// public: el sitio estático, cada script en línea permitido por su hash.
// admin: Next.js (Turbopack) inyecta un script en línea distinto en cada build; ahí se permite en línea, detrás del login.
export function csp(kind = 'public') {
  return [
    "default-src 'self'",
    kind === 'admin' ? "script-src 'self' 'unsafe-inline'" : `script-src 'self' ${inlineHashes().join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

// CSP_MODE: 'report-only' (observa y avisa en la consola, no bloquea) o 'enforce'.
export const CSP_MODE = 'enforce';

export function securityHeaders(kind = 'public') {
  return [
    { key: CSP_MODE === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only', value: csp(kind) },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  ];
}

// el panel y su API no se guardan en cachés ni se indexan
export const adminHeaders = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'Cache-Control', value: 'no-store' },
];
