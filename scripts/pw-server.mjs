import { build, preview } from 'vite';

const name = process.env.PW_NAME ?? 'foundation';
const port = Number(process.env.PW_PORT ?? 4310);
const outDir = `.out/${name}`;
process.env.OUT_DIR = outDir;

await build({ logLevel: 'warn' });
const server = await preview({
  build: { outDir },
  preview: { port, strictPort: true },
});
server.printUrls();
