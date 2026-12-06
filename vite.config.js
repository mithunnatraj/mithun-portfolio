import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Dev-only middleware so `npm run dev` executes Vercel serverless routes (`/api/*`)
 * locally on Windows without requiring symlink privileges for `vercel dev`.
 */
function localApiPlugin() {
  const mountRoute = (server, routePath, modulePath) => {
    server.middlewares.use(routePath, async (req, res, next) => {
      try {
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(chunk);
        }
        const rawBody = Buffer.concat(chunks).toString('utf8');
        if (rawBody) {
          try {
            req.body = JSON.parse(rawBody);
          } catch {
            req.body = {};
          }
        } else {
          req.body = {};
        }

        res.status = (code) => {
          res.statusCode = code;
          return res;
        };
        res.json = (payload) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(payload));
          return res;
        };

        const mod = await server.ssrLoadModule(modulePath);
        return await mod.default(req, res);
      } catch (err) {
        return next(err);
      }
    });
  };

  return {
    name: 'local-vercel-api',
    configureServer(server) {
      const parentEnv = loadEnv('development', path.resolve(process.cwd(), '..'), '');
      const localEnv = loadEnv('development', process.cwd(), '');
      Object.assign(process.env, parentEnv, localEnv);

      mountRoute(server, '/api/contact', '/api/contact.js');
      mountRoute(server, '/api/visit', '/api/visit.js');
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), localApiPlugin()],
});
