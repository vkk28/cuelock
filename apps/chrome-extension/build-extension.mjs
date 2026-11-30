import { copyFile, mkdir } from "node:fs/promises";
import { build } from "vite";

for (const name of ["background", "content"]) {
  await build({
    configFile: false,
    build: { emptyOutDir: false, lib: {
      entry: new URL("./src/" + name + ".ts", import.meta.url).pathname,
      name, formats: ["iife"], fileName: () => name + ".js",
    } },
  });
}
await copyFile(new URL("manifest.json", import.meta.url), new URL("dist/manifest.json", import.meta.url));
await mkdir(new URL("dist/icons", import.meta.url), { recursive: true });
for (const size of [16, 48, 128]) {
  await copyFile(
    new URL(`icons/icon-${size}.png`, import.meta.url),
    new URL(`dist/icons/icon-${size}.png`, import.meta.url),
  );
}
