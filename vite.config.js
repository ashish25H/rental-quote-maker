import { existsSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vite';
import extractItems from './netlify/functions/extract-items.mjs';

export default defineConfig({
  server: {
    strictPort: true,
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/*.env'],
    },
  },
  plugins: [{
    name: 'local-extract-items',
    configureServer(server) {
      const keyFile = 'api_key.env';
      if (!process.env.GEMINI_API_KEY && existsSync(keyFile)) {
        const file = readFileSync(keyFile, 'utf8');
        const variables = parseEnv(file);
        const apiKey = variables.GEMINI_API_KEY ?? variables.GOOGLE_API_KEY
          ?? file.trim().match(/^AIza[\w-]+$/)?.[0];
        if (apiKey) process.env.GEMINI_API_KEY = apiKey;
      }
      if (!process.env.GEMINI_API_KEY && existsSync('.env')) {
        process.loadEnvFile('.env');
      }

      server.middlewares.use('/.netlify/functions/extract-items', async (incoming, outgoing) => {
        const request = new Request('http://localhost/.netlify/functions/extract-items', {
          method: incoming.method,
          headers: incoming.headers,
          ...(incoming.method === 'POST' && { body: Readable.toWeb(incoming), duplex: 'half' }),
        });
        const response = await extractItems(request);
        outgoing.writeHead(response.status, Object.fromEntries(response.headers));
        outgoing.end(await response.text());
      });
    },
  }],
});
