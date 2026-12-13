// PNG-спрайти з public/assets/. Якщо файлу немає, sprite() повертає null
// і замість нього малюється фігура-заглушка. Список файлів збирає Vite (див. vite.config.ts),
// тож вантажимо лише те, що справді лежить у папці.
import available from 'virtual:assets';

const files = new Set(available);
const cache = new Map<string, HTMLImageElement | null>();
/** Варіанти спрайта: fish-1.png → [fish-1.png, fish-2.png, …], якщо такі файли є. */
const variants = new Map<string, string[]>();

export function loadSprites(names: readonly string[]): void {
  for (const name of names) {
    for (const file of variantsOf(name)) {
      if (cache.has(file)) continue;
      cache.set(file, null);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (img.naturalWidth > 0) cache.set(file, img);
      };
      img.src = `${import.meta.env.BASE_URL}assets/${file}`;
    }
  }
}

function variantsOf(name: string): string[] {
  let list = variants.get(name);
  if (list) return list;
  const m = /^(.+)-\d+\.png$/i.exec(name);
  if (m) {
    const re = new RegExp(`^${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+\\.png$`, 'i');
    list = [...files].filter((f) => re.test(f));
  } else list = files.has(name) ? [name] : [];
  variants.set(name, list);
  return list;
}

/** Спрайт або null. seed (0…1) обирає один із варіантів fish-1.png, fish-2.png, … */
export function sprite(name: string, seed = 0): HTMLImageElement | null {
  const list = variants.get(name) ?? variantsOf(name);
  if (!list.length) return null;
  const file = list[Math.min(list.length - 1, Math.floor(seed * list.length))];
  return cache.get(file) ?? cache.get(list[0]) ?? null;
}

/** Малює спрайт по центру (0,0) заданої ширини, зберігаючи пропорції. */
export function drawSprite(ctx: CanvasRenderingContext2D, img: HTMLImageElement, width: number): void {
  const h = (width * img.naturalHeight) / img.naturalWidth;
  ctx.drawImage(img, -width / 2, -h / 2, width, h);
}
