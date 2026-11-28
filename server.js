// Минимальный статический сервер для локального превью.
// Понимает аргументы --port N и --host X (Kimi Work передаёт их при запуске).
const http = require("http");
const fs = require("fs");
const path = require("path");

function arg(name, def) {
  const i = process.argv.indexOf(name);
  if (i > -1 && process.argv[i + 1]) return process.argv[i + 1];
  const eq = process.argv.find(a => a.startsWith(name + "="));
  if (eq) return eq.split("=")[1];
  return def;
}

const PORT = Number(arg("--port", process.env.PORT || 7100));
const HOST = arg("--host", process.env.HOST || "127.0.0.1");
const ROOT = __dirname;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".wmv": "video/x-ms-wmv",
  ".webm": "video/webm",
  ".woff2": "font/woff2"
};

http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  let file = path.join(ROOT, path.normalize(urlPath));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  // Чистые URL: /main -> /main/index.html, /course -> /course/index.html
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    const asDir = path.join(file, "index.html");
    const asHtml = file + ".html";
    if (fs.existsSync(asDir)) file = asDir;
    else if (fs.existsSync(asHtml)) file = asHtml;
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end("Not found"); return; }
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    // Поддержка Range — нужна для перемотки видео
    const range = req.headers.range;
    const m = range && /bytes=(\d*)-(\d*)/.exec(range);
    if (req.method !== "HEAD" && m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), st.size - 1) : st.size - 1;
      if (start >= st.size || start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${st.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${st.size}`,
        "Content-Length": end - start + 1,
        "Content-Type": type,
        "Accept-Ranges": "bytes"
      });
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": st.size,
      "Accept-Ranges": "bytes"
    });
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, HOST, () => {
  console.log(`Сервер запущен: http://${HOST}:${PORT}/`);
});
