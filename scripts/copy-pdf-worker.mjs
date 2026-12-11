import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const publicDirectory = resolve(root, "public");
mkdirSync(publicDirectory, { recursive: true });
copyFileSync(
  resolve(root, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs"),
  resolve(publicDirectory, "pdf.worker.min.mjs"),
);
