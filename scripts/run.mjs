// Runs a TypeScript script with the project's module resolution: node scripts/run.mjs scripts/x.ts
import { runnerImport } from "vite";
import { resolve } from "node:path";
await runnerImport(resolve(process.argv[2]));
