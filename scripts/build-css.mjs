// Une las 7 hojas de estilo del sitio, en el mismo orden en que las cargaba el HTML, y las minifica en
// public/assets/bundle.min.css. Correr `npm run css` después de editar cualquiera de esos archivos.
// El paquete vive en public/assets/, igual que site.css, así que sus url(fonts/...) siguen apuntando bien.
import fs from 'node:fs';
import { transform } from 'lightningcss';

const ORDER = ['system.css', 'ui/cards.css', 'motion/motion.css', 'backgrounds/backgrounds.css', 'layout/layout.css', 'icons/icon.css', 'site.css'];
const dir = new URL('../public/assets/', import.meta.url);
const source = ORDER.map(f => `/* ${f} */\n` + fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
const { code, warnings } = transform({ filename: 'bundle.css', code: Buffer.from(source), minify: true });
for (const w of warnings) console.warn('aviso:', w.message);
fs.writeFileSync(new URL('bundle.min.css', dir), code);
console.log(`bundle.min.css: ${Math.round(source.length / 1024)} KB → ${Math.round(code.length / 1024)} KB`);
