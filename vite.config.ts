import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Список PNG з public/assets/ на момент збірки (модуль `virtual:assets`).
 * Сайт вантажить лише ті спрайти, що справді лежать у папці, тож у консолі немає 404.
 * Під час `npm run dev` новий чи видалений файл одразу перезавантажує сторінку.
 */
function assetsManifest(): Plugin {
  const id = 'virtual:assets';
  const rid = '\0' + id;
  let dir = resolve('public/assets');
  return {
    name: 'injarium-assets-manifest',
    configResolved(c) {
      dir = resolve(c.publicDir, 'assets');
    },
    resolveId(i) {
      return i === id ? rid : undefined;
    },
    load(i) {
      if (i !== rid) return;
      const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort() : [];
      return `export default ${JSON.stringify(files)};`;
    },
    configureServer(server) {
      server.watcher.add(dir);
      const changed = (file: string): void => {
        if (!resolve(file).startsWith(dir)) return;
        const m = server.moduleGraph.getModuleById(rid);
        if (m) server.moduleGraph.invalidateModule(m);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', changed);
      server.watcher.on('unlink', changed);
    },
  };
}

export default defineConfig({
  base: '/injarium/',
  plugins: [assetsManifest()],
});
