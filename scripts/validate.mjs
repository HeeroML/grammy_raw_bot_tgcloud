import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { spawnSync } from "node:child_process";

const root = new URL("../", import.meta.url);
const rootPath = root.pathname;
const deployRoots = ["schema.js", "lib", "handlers"];
const allowedImports = /^(sdk(?:\/db|\/api|\/fetch)?|schema|lib\/[a-zA-Z0-9_/-]+|handlers\/[a-zA-Z0-9_/-]+)$/;

async function filesBelow(path) {
  const entries = await readdir(path, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = join(path, entry.name);
    if (entry.isDirectory()) files.push(...await filesBelow(target));
    else if (extname(entry.name) === ".js") files.push(target);
  }
  return files;
}

const files = [join(rootPath, "schema.js")];
for (const directory of deployRoots.slice(1)) {
  files.push(...await filesBelow(join(rootPath, directory)));
}

const failures = [];
for (const file of files) {
  const display = relative(rootPath, file);
  const syntax = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (syntax.status !== 0) failures.push(`${display}: ${syntax.stderr.trim()}`);
  const source = await readFile(file, "utf8");
  for (const match of source.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
    if (!allowedImports.test(match[1])) {
      failures.push(`${display}: unsupported runtime import ${JSON.stringify(match[1])}`);
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.info(`Validated ${files.length} deployable JavaScript modules.`);
