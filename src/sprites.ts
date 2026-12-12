// PNG-спрайти з public/assets/. Якщо файлу немає, sprite() повертає null
// і замість нього малюється фігура-заглушка.

const cache = new Map<string, HTMLImageElement | null>();

export function loadSprites(names: readonly string[]): void {
  for (const name of names) {
    if (cache.has(name)) continue;
    cache.set(name, null);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0) cache.set(name, img);
    };
    img.src = `${import.meta.env.BASE_URL}assets/${name}`;
  }
}

export function sprite(name: string): HTMLImageElement | null {
  return cache.get(name) ?? null;
}

/** Малює спрайт по центру (0,0) заданої ширини, зберігаючи пропорції. */
export function drawSprite(ctx: CanvasRenderingContext2D, img: HTMLImageElement, width: number): void {
  const h = (width * img.naturalHeight) / img.naturalWidth;
  ctx.drawImage(img, -width / 2, -h / 2, width, h);
}
