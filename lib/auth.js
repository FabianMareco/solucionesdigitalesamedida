// Sesión del panel: una cookie firmada (HMAC) que vence a los 7 días.
// Variables de entorno: ADMIN_PASSWORD (obligatoria) y ADMIN_SECRET (recomendada: clave larga y aleatoria para firmar la cookie).
// Sin ADMIN_SECRET, la clave de firma se deriva de la contraseña: cambiar la contraseña cierra todas las sesiones abiertas.
import crypto from 'node:crypto';

const COOKIE = 'sdam_admin';
const MAX_AGE = 60 * 60 * 24 * 7;

const sha256 = s => crypto.createHash('sha256').update(String(s)).digest();
// nunca se firma con la contraseña tal cual: con ADMIN_SECRET se usa ese secreto; sin él, un derivado de la contraseña
const key = () => process.env.ADMIN_SECRET || sha256('sdam-session-v1:' + (process.env.ADMIN_PASSWORD || ''));
const sign = value => crypto.createHmac('sha256', key()).update(value).digest('base64url');

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const passwordConfigured = () => Boolean(process.env.ADMIN_PASSWORD);

export function checkPassword(input) {
  if (!passwordConfigured()) return false;
  // se comparan los hash para que la comparación no dependa del largo de la contraseña
  return crypto.timingSafeEqual(sha256(input), sha256(process.env.ADMIN_PASSWORD));
}

function readCookie(req) {
  const raw = req.headers.cookie || '';
  const part = raw.split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (!part) return '';
  try { return decodeURIComponent(part.slice(COOKIE.length + 1)); } catch { return ''; }
}

export function isAuthed(req) {
  if (!passwordConfigured()) return false;
  const [exp, sig] = readCookie(req).split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return safeEqual(sig, sign(exp));
}

const cookieFlags = maxAge =>
  `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` + (process.env.NODE_ENV === 'production' ? '; Secure' : '');

export function setSession(res) {
  const exp = String(Date.now() + MAX_AGE * 1000);
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(exp + '.' + sign(exp))}; ${cookieFlags(MAX_AGE)}`);
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; ${cookieFlags(0)}`);
}

// CSRF: toda petición que cambia datos tiene que venir de esta misma web (cabecera Origin o Sec-Fetch-Site).
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
export function sameOrigin(req) {
  if (SAFE.has(req.method)) return true;
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin';
  const origin = req.headers.origin;
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// IP del cliente: en Vercel, x-forwarded-for la escribe la plataforma (el primer valor es el cliente).
export const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'desconocida').split(',')[0].trim();
// para los logs: la IP recortada (sin el último tramo), así no queda un dato personal completo
export const maskIp = ip => (ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.split('.').slice(0, 3).join('.') + '.x');

// Envuelve un handler de la API: sin sesión válida responde 401; desde otro sitio, 403.
export const withAdmin = handler => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAuthed(req)) {
    console.warn(`[admin] acceso denegado ${req.method} ${req.url?.split('?')[0]} ip=${maskIp(clientIp(req))}`);
    return res.status(401).json({ error: 'No autorizado' });
  }
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Origen no permitido' });
  try {
    return await handler(req, res);
  } catch (e) {
    // al cliente solo le llegan los mensajes pensados para él (errores con status); el resto queda en el log del servidor
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('[admin] error', req.method, req.url?.split('?')[0], e?.message);
    return res.status(500).json({ error: 'Error del servidor. Probá de nuevo en un rato.' });
  }
};
