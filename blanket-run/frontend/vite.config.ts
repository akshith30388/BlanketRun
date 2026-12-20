import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';

function originFromEnv(
  value: string | undefined,
  variable: string,
  mode: string,
  hostnameOnly = false
): string | undefined {
  if (!value) return undefined;

  let url: URL;
  try {
    url = new URL(value.includes('://') ? value : `https://${value}`);
  } catch {
    throw new Error(`${variable} must contain a valid URL or hostname.`);
  }

  const isLoopback = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(mode === 'development' && url.protocol === 'http:' && isLoopback))
    || url.username
    || url.password
    || (hostnameOnly && (url.pathname !== '/' || url.search || url.hash))
  ) {
    const format = hostnameOnly ? 'an HTTPS hostname' : 'an HTTPS origin';
    throw new Error(`${variable} must be ${format}; HTTP is allowed only for loopback URLs in development.`);
  }

  return url.origin;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const connectSources = [
    originFromEnv(env.VITE_API_BASE_URL, 'VITE_API_BASE_URL', mode),
    originFromEnv(env.VITE_COGNITO_DOMAIN, 'VITE_COGNITO_DOMAIN', mode, true),
    ...(mode === 'development' ? ['ws://localhost:5173'] : []),
  ].filter((source): source is string => Boolean(source));
  const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    `connect-src 'self' ${connectSources.join(' ')}`.trim(),
    "form-action 'self'",
  ].join('; ');

  return {
    plugins: [
      react(),
      {
        name: 'blanket-run-content-security-policy',
        transformIndexHtml(html) {
          const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy}" />`;
          return html.replace('<head>', `<head>\n    ${cspMeta}`);
        },
      },
    ],
    server: { port: 5173 },
  };
});
