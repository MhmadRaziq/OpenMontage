import { basename, join } from "node:path";

// Keep published review artifacts separate when running regressions locally.
export function reviewOutput(defaultDirectory: string): string {
  const root = process.env.E2E_REVIEW_OUTPUT;
  if (!root) return defaultDirectory;
  const name = basename(defaultDirectory) === "screenshots"
    ? basename(join(defaultDirectory, ".."))
    : basename(defaultDirectory);
  return join(root, name);
}
