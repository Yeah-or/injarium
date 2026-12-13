/** PNG-файли з public/assets/ на момент збірки (vite.config.ts). */
declare module 'virtual:assets' {
  const files: string[];
  export default files;
}
