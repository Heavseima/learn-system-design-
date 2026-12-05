// Screenshots every diagram on a page so a drawing can be checked by eye.
//   node scripts/shot-diagrams.mjs /learn/scaling/caching-strategies [outDir] [baseUrl]
// Writes <outDir>/<route-with-dashes>-<n>.png. Needs the dev server running.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const [route, outDir = ".hallmark/diagrams", base = "http://localhost:3210"] = process.argv.slice(2);
if (!route) {
  console.error("usage: node scripts/shot-diagrams.mjs <route> [outDir] [baseUrl]");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
await page.goto(base + route, { waitUntil: "networkidle2", timeout: 60000 });
// Model answers sit inside a closed <details>: open them so their drawings render.
await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
const figures = await page.$$("figure:has(svg[role=img])");
const name = route.replace(/^\//, "").replaceAll("/", "-");
let n = 0;
for (const figure of figures) {
  const file = join(outDir, `${name}-${++n}.png`);
  await figure.screenshot({ path: file });
  console.log(file);
}
if (!n) console.log("no diagrams found on", route);
await browser.close();
