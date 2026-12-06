import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const AGENT_PREFIX_RE = /^\/agent\/([^/?]+)(\/.*)?$/;

function extractSandboxIdFromAgentUrl(url = '') {
  const match = url.match(AGENT_PREFIX_RE);
  return match ? decodeURIComponent(match[1]) : null;
}

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    apply: 'serve',
  },
  plugins: [react(), tailwindcss()],
  server: {
    cors: {
      origin: /^https?:\/\/(?:.+\.)?localhost(?::\d+)?$/,
    },
    proxy: {
      '/api/sandbox': {
        target: 'http://localhost',
        changeOrigin: false,
        secure: false,
        ws: true,
        timeout: 0,
        proxyTimeout: 0,
      },
      '/api/ai': {
        target: 'http://localhost',
        changeOrigin: false,
        secure: false,
        ws: true,
        timeout: 0,
        proxyTimeout: 0,
      },
      '/agent': {
        target: 'http://localhost',
        changeOrigin: false,
        secure: false,
        ws: true,
        timeout: 0,
        proxyTimeout: 0,
        bypass: (req) => {
          const sandboxId = extractSandboxIdFromAgentUrl(req.url);
          if (sandboxId) {
            req.__sandboxId = sandboxId;
          }
        },
        rewrite: (path) => {
          const stripped = path.replace(/^\/agent\/[^/?]+/, '');
          return stripped || '/';
        },
        configure: (proxy) => {
          const applySandboxHost = (proxyReq, req) => {
            const sandboxId = req.__sandboxId || extractSandboxIdFromAgentUrl(req.url);
            if (sandboxId) {
              proxyReq.setHeader('host', `${sandboxId}.agent.localhost`);
            }
          };

          proxy.on('proxyReq', (proxyReq, req) => {
            applySandboxHost(proxyReq, req);
          });

          proxy.on('proxyReqWs', (proxyReq, req) => {
            applySandboxHost(proxyReq, req);
          });
        },
      },
    },
  },
});
