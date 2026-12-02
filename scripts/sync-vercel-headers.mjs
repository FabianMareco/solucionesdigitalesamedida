// Escribe vercel.json con las mismas cabeceras que next.config.mjs (Vercel las aplica también a los archivos estáticos).
import fs from 'node:fs';
import { securityHeaders, adminHeaders } from '../security-headers.mjs';

const path = new URL('../vercel.json', import.meta.url);
const cfg = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : {};
cfg.$schema = 'https://openapi.vercel.sh/vercel.json';
cfg.headers = [
  { source: '/((?!admin|api).*)', headers: securityHeaders('public') },
  { source: '/admin(.*)', headers: [...securityHeaders('admin'), ...adminHeaders] },
  { source: '/api/(.*)', headers: [...securityHeaders('admin'), ...adminHeaders] },
];
fs.writeFileSync(path, JSON.stringify(cfg, null, 2) + '\n');
console.log('vercel.json actualizado');
