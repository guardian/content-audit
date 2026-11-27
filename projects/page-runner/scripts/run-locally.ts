import { auditPage } from "../src/audit.ts";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve, join } from "node:path";
import { parseArgs } from "node:util";

const {
  values,
  positionals,
} = parseArgs({
  allowPositionals: true,
  options: {
    url: {
      type: "string",
    },
  },
});

const urls = values.url === undefined ? positionals : [values.url, ...positionals];
const [url] = urls;
if (urls.length !== 1 || !url) {
  console.error("Usage: npm run audit -- <url>");
  process.exit(1);
}

const outputRoot = resolve(import.meta.dirname, "../audit-output");
await mkdir(outputRoot, { recursive: true });
const outputDir = await mkdtemp(join(outputRoot, "run-"));
console.log(`Audit output: ${outputDir}`);
await auditPage(url, outputDir);
