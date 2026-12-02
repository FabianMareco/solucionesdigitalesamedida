import { checkPassword, passwordConfigured, setSession, clearSession, sameOrigin, clientIp, maskIp } from '../../../lib/auth';
import { canTry, recordFailure, clearFailures } from '../../../lib/ratelimit';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Origen no permitido' });
  if (req.method === 'DELETE') { clearSession(res); return res.status(200).json({ ok: true }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  if (!passwordConfigured()) return res.status(503).json({ error: 'Falta configurar ADMIN_PASSWORD en Vercel' });

  const ip = clientIp(req);
  let limit;
  try { limit = await canTry(ip); } catch (e) {
    console.error('[login] no se pudo leer el límite de intentos', e?.message);
    return res.status(503).json({ error: 'No se pudo verificar el acceso. Probá de nuevo en un rato.' });
  }
  if (!limit.ok) {
    console.warn(`[login] bloqueado por límite de intentos ip=${maskIp(ip)}`);
    res.setHeader('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: `Demasiados intentos. Probá de nuevo en ${Math.ceil(limit.retryAfter / 60)} minutos.` });
  }

  const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 512) : '';
  if (!checkPassword(password)) {
    await recordFailure(ip);
    console.warn(`[login] contraseña incorrecta ip=${maskIp(ip)}`);
    await new Promise(r => setTimeout(r, 800)); // además, frena cada intento
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }
  await clearFailures(ip);
  setSession(res);
  return res.status(200).json({ ok: true });
}
