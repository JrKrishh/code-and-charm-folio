// The desk (the home page, public/desk) shows the same projects as the rest of the site. It runs without a build
// step, so it reads them from a plain copy: this writes that copy from the one source, src/data/projects.ts.
//   node scripts/desk-data.mjs        run it after every change to src/data/projects.ts
// A new project also needs its cover at public/desk/covers/<slug>.png.
// The entries are plain object literals inside a TypeScript file, so the array is cut out and read as it stands.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL("../" + path, import.meta.url));
const src = readFileSync(at("src/data/projects.ts"), "utf8");
const open = "export const projects: Project[] = ";
const from = src.indexOf(open) + open.length;
const projects = new Function("return " + src.slice(from, src.indexOf("\n];", from) + 2))();
writeFileSync(
  at("public/desk/data.js"),
  `// Written by scripts/desk-data.mjs from src/data/projects.ts: every field, as written there. Do not edit by hand.\nwindow.PROJECTS = ${JSON.stringify(projects, null, 2)};\n`,
);
console.log(`${projects.length} projects -> public/desk/data.js`);
