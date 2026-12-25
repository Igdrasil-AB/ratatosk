import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { unzipSync } from "fflate";

/** Unpack the exact packaged ZIP. The only change is that the test copy already
 * holds the site access a person would grant, because headless Chromium cannot
 * answer the permission prompt. */
export function unpackArtifact(zipPath: string, directory: string, grantedHosts: readonly string[]): string {
  const bytes = readFileSync(zipPath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const checksumPath = `${zipPath}.sha256`;
  if (existsSync(checksumPath) && !readFileSync(checksumPath, "utf8").startsWith(`${sha256}  `)) {
    throw new Error("the ZIP does not match the checksum it was packaged with");
  }
  const root = resolve(directory);
  for (const [name, contents] of Object.entries(unzipSync(bytes))) {
    const target = resolve(root, name);
    if (!target.startsWith(`${root}${sep}`)) throw new Error(`the ZIP holds a path outside its root: ${name}`);
    if (name.endsWith("/")) continue;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents);
  }
  const manifestPath = resolve(root, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { host_permissions?: string[] };
  manifest.host_permissions = [...(manifest.host_permissions ?? []), ...grantedHosts.map((host) => `https://${host}/*`)];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  return sha256;
}
