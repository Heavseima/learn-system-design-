// Screenshots whole screens in both themes so a visual change can be checked by eye.
//   node scripts/shot-pages.mjs <outDir> <route> [route ...]
// Options by env: WIDTH (default 1440), HEIGHT (default 900), THEMES (default "light,dark"),
// SCROLL (pixels to scroll before the shot, default 0), FULL=1 for the full page.
// Writes <outDir>/<route-with-dashes>-<theme>-<width>.png. Needs the dev server on port 3210.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const [outDir, ...routes] = process.argv.slice(2);
if (!outDir || routes.length === 0) {
  console.error("usage: node scripts/shot-pages.mjs <outDir> <route> [route ...]");
  process.exit(1);
}
const width = Number(process.env.WIDTH ?? 1440);
const height = Number(process.env.HEIGHT ?? 900);
const themes = (process.env.THEMES ?? "light,dark").split(",");
const scroll = Number(process.env.SCROLL ?? 0);
const base = process.env.BASE ?? "http://localhost:3210";

mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
for (const theme of themes) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  // The site reads its theme from storage before first paint.
  await page.evaluateOnNewDocument((value) => localStorage.setItem("loadbearing.theme", value), theme);
  for (const route of routes) {
    await page.goto(base + route, { waitUntil: "networkidle2", timeout: 60000 });
    if (scroll) await page.evaluate((y) => window.scrollTo(0, y), scroll);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const name = (route.replace(/^\//, "").replaceAll("/", "-") || "home") + `-${theme}-${width}${scroll ? `-y${scroll}` : ""}.png`;
    const file = join(outDir, name);
    await page.screenshot({ path: file, fullPage: process.env.FULL === "1" });
    console.log(file);
  }
  await page.close();
}
await browser.close();
