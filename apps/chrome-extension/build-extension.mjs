import { copyFile } from "node:fs/promises";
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
