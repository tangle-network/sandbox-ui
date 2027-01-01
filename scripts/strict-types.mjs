import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Type-check a handler in a consumer whose installer links only what each manifest names, as pnpm's
 * global virtual store does. npm puts every package in one folder, so there React's types are found by
 * accident. The npm consumer supplies the files; nothing is installed again.
 */
export function checkStrictTypes({ consumerDirectory, manifest, source, tsc, workDirectory }) {
  const from = (name) => join(consumerDirectory, "node_modules", name);
  const link = (directory, name, target) => {
    if (!existsSync(target)) return;
    const path = join(directory, "node_modules", name);
    mkdirSync(dirname(path), { recursive: true });
    symlinkSync(target, path, "dir");
  };
  const store = join(workDirectory, "strict-store");
  const strict = join(workDirectory, "strict-consumer");
  const packed = join(store, "node_modules", manifest.name);
  cpSync(from(manifest.name), packed, { recursive: true });
  for (const name of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })) link(store, name, from(name));
  link(strict, manifest.name, packed);
  for (const name of ["react", "@types/react"]) link(strict, name, from(name));
  writeFileSync(join(strict, "main.tsx"), source);
  execFileSync(tsc, [
    "--noEmit", "--strict", "--skipLibCheck", "--jsx", "react-jsx", "--target", "ES2022",
    "--module", "ESNext", "--moduleResolution", "bundler", "main.tsx",
  ], { cwd: strict, stdio: "inherit" });
}
