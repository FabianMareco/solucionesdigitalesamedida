// Límite de intentos de login que funciona entre instancias serverless: cuenta en Postgres (Neon) los intentos fallidos.
// Sin base (desarrollo local) cuenta en .data/login-attempts.json.
// Reglas: 5 fallos por IP cada 15 minutos y 30 fallos en total cada 15 minutos (frena un ataque repartido en muchas IP).
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const WINDOW_MS = 15 * 60 * 1000;
export const PER_IP = 5;
export const GLOBAL = 30;

// la IP se guarda resumida (hash), no en claro: alcanza para contar y no es un dato personal legible
const ipKey = ip => crypto.createHash('sha256').update('sdam-ip-v1:' + ip).digest('hex').slice(0, 32);
const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

let pg = null;
async function db() {
  if (pg) return pg;
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(dbUrl());
  await sql.query('CREATE TABLE IF NOT EXISTS login_attempts (ip text NOT NULL, at timestamptz NOT NULL DEFAULT now())');
  await sql.query('CREATE INDEX IF NOT EXISTS login_attempts_at ON login_attempts (at)');
  pg = sql;
  return sql;
}

const FILE = path.join(process.cwd(), '.data', 'login-attempts.json');
async function readFile() { try { return JSON.parse(await fs.readFile(FILE, 'utf8')); } catch { return []; } }
async function writeFile(list) { await fs.mkdir(path.dirname(FILE), { recursive: true }); await fs.writeFile(FILE, JSON.stringify(list)); }

// ¿Puede intentar? Devuelve { ok, retryAfter } (segundos hasta que se libere un lugar).
export async function canTry(ip) {
  const k = ipKey(ip), since = Date.now() - WINDOW_MS;
  let mine, all, oldest;
  if (dbUrl()) {
    const sql = await db();
    await sql.query(`DELETE FROM login_attempts WHERE at < now() - interval '1 day'`);
    const [r] = await sql.query(
      `SELECT count(*) FILTER (WHERE ip = $1)::int AS mine, count(*)::int AS all,
              extract(epoch FROM min(at) FILTER (WHERE ip = $1)) * 1000 AS oldest
       FROM login_attempts WHERE at > now() - interval '15 minutes'`, [k]);
    ({ mine, all, oldest } = r);
  } else {
    const list = (await readFile()).filter(a => a.at > since);
    mine = list.filter(a => a.ip === k).length; all = list.length;
    oldest = Math.min(...list.filter(a => a.ip === k).map(a => a.at));
  }
  if (mine >= PER_IP || all >= GLOBAL) {
    const base = Number.isFinite(Number(oldest)) ? Number(oldest) : Date.now();
    return { ok: false, retryAfter: Math.max(60, Math.ceil((base + WINDOW_MS - Date.now()) / 1000)) };
  }
  return { ok: true };
}

export async function recordFailure(ip) {
  const k = ipKey(ip);
  if (dbUrl()) { const sql = await db(); await sql.query('INSERT INTO login_attempts (ip) VALUES ($1)', [k]); return; }
  const list = (await readFile()).filter(a => a.at > Date.now() - WINDOW_MS);
  list.push({ ip: k, at: Date.now() });
  await writeFile(list);
}

export async function clearFailures(ip) {
  const k = ipKey(ip);
  if (dbUrl()) { const sql = await db(); await sql.query('DELETE FROM login_attempts WHERE ip = $1', [k]); return; }
  await writeFile((await readFile()).filter(a => a.ip !== k));
}
