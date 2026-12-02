// La 404 del servidor de Next.js muestra la misma página que el sitio estático (public/404.html).
// El HTML es un archivo propio del sitio (no contenido de usuarios), por eso se inserta tal cual.
import fs from 'node:fs';
import path from 'node:path';
import Head from 'next/head';

export async function getStaticProps() {
  const html = fs.readFileSync(path.join(process.cwd(), 'public', '404.html'), 'utf8');
  const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
  return { props: { body } };
}

export default function NotFound({ body }) {
  return (
    <>
      <Head>
        <link rel="stylesheet" href="/assets/legal.css" />
        <title>Página no encontrada · Soluciones Digitales a Medida</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div dangerouslySetInnerHTML={{ __html: body }} />
    </>
  );
}
