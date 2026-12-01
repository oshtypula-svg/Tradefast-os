import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildThemeStylesheet } from "../src/tokens/stylesheet";

const out = join(import.meta.dirname, "../styles/theme.css");
writeFileSync(out, buildThemeStylesheet());
console.log(`Wrote ${out}`);
