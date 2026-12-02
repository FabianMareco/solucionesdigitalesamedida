import { securityHeaders, adminHeaders } from './security-headers.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // El sitio se sirve tal cual desde /public (los archivos originales del borrador, sin modificar).
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/index.html' },
        { source: '/servicios', destination: '/servicios.html' },
      ],
    };
  },
  async headers() {
    return [
      // una sola CSP por ruta: dos cabeceras CSP se suman y el navegador aplica la más estricta
      { source: '/((?!admin|api|_next).*)', headers: securityHeaders('public') },
      { source: '/_next/:path*', headers: securityHeaders('public') },
      { source: '/admin', headers: [...securityHeaders('admin'), ...adminHeaders] },
      { source: '/admin/:path*', headers: [...securityHeaders('admin'), ...adminHeaders] },
      { source: '/api/:path*', headers: [...securityHeaders('admin'), ...adminHeaders] },
    ];
  },
};

export default nextConfig;
