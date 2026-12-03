import http from 'http';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {createApiApp} from './src/server/createApiApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = createApiApp();

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);

  // Mount Vite dev middleware in development or serve production build in prod
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`NearRoom server listening on port ${port}`);
  });
}

if (!process.env.VERCEL) {
  void startServer();
}

export default app;
