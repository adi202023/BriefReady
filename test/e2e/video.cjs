// npm run demo:video — records the automatic demo at 1x, 1440x900, into
// demo/briefready-demo.webm plus a poster frame demo/briefready-demo-poster.png.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../..");
const dist = path.join(root, "dist");
const out = path.join(root, "demo");
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const file = path.resolve(dist, "." + (pathname === "/" ? "/index.html" : pathname));
  try {
    if (!file.startsWith(dist + path.sep)) throw Error();
    const bytes = await fs.readFile(file);
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});

async function main() {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port + "/?motion=lite#workspace";
  await fs.mkdir(out, { recursive: true });
  const tmp = await fs.mkdtemp(path.join(out, ".rec-"));
  const size = { width: 1440, height: 900 };
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: tmp, size }, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.locator(".flow-top [data-watch]").click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.finished, null, { timeout: 150000 });
    await page.waitForTimeout(1500); // stats finish counting up
    await page.screenshot({ path: path.join(out, "briefready-demo-poster.png") });
    await page.waitForTimeout(1000);
    const log = await page.evaluate(() => window.__demoLog);
    const video = page.video();
    await ctx.close();
    await fs.rename(await video.path(), path.join(out, "briefready-demo.webm"));
    const { size: bytes } = await fs.stat(path.join(out, "briefready-demo.webm"));
    console.log("saved demo/briefready-demo.webm", (bytes / 1048576).toFixed(1) + " MB", "recovered steps:", log.length);
  } finally {
    await browser.close();
    await fs.rm(tmp, { recursive: true, force: true });
    server.close();
  }
}
if (require.main === module && !process.env.NODE_TEST_CONTEXT)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
