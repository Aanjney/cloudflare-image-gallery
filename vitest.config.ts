import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      // Wrangler imports *.bin files as an ArrayBuffer. Vite needs to be told.
      name: 'binary-modules',
      enforce: 'pre',
      load(id) {
        if (!id.endsWith('.bin')) return;
        const base64 = readFileSync(id).toString('base64');
        return `export default Uint8Array.from(atob('${base64}'), (c) => c.charCodeAt(0)).buffer;`;
      },
    },
  ],
});
