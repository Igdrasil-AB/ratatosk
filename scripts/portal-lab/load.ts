import { readdirSync, readFileSync } from "node:fs";
import { join, parse, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createCustomPortal, type CustomPortalFactory } from "./custom";
import { createPortal, parsePortalSpec, type Portal } from "./portal";

/** Every portal in a set: a JSON file names axes, a TypeScript file is a whole portal. */
export async function loadPortals(set: string): Promise<Portal[]> {
  const folder = `test/portals/${set}`;
  const files = readdirSync(folder).filter((file) => /\.(?:json|ts)$/.test(file)).sort();
  return Promise.all(files.map(async (file) => {
    const { name: id, ext } = parse(file);
    if (ext === ".json") return createPortal(parsePortalSpec(id, JSON.parse(readFileSync(join(folder, file), "utf8"))));
    const module = await import(pathToFileURL(resolve(folder, file)).href) as { default: CustomPortalFactory };
    return createCustomPortal(id, module.default);
  }));
}
