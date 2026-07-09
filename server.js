const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const imgDir = path.join(root, "img");
const port = Number(process.env.PORT || 5173);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const supportedImagePattern = /\.(jpe?g|png|webp|gif)(?:$|[!?])/i;

function contentTypeFor(filePath) {
  const lowerName = path.basename(filePath).toLowerCase();
  if (/\.jpe?g(?:$|[!?])/.test(lowerName)) return mimeTypes[".jpg"];
  if (/\.png(?:$|[!?])/.test(lowerName)) return mimeTypes[".png"];
  if (/\.webp(?:$|[!?])/.test(lowerName)) return mimeTypes[".webp"];
  if (/\.gif(?:$|[!?])/.test(lowerName)) return mimeTypes[".gif"];
  return mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function safeJoin(base, target) {
  const cleanTarget = target.replace(/^[/\\]+/, "");
  const resolved = path.resolve(base, cleanTarget);
  const baseWithSep = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  return resolved === base || resolved.startsWith(baseWithSep) ? resolved : null;
}

function imageSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/images") {
    fs.readdir(imgDir, { withFileTypes: true }, (err, entries) => {
      if (err) {
        send(res, 500, JSON.stringify({ error: "Unable to read img directory" }), {
          "Content-Type": mimeTypes[".json"],
        });
        return;
      }

      const images = entries
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
        .filter((name) => supportedImagePattern.test(name))
        .sort(imageSort)
        .map((name) => ({
          name,
          src: `/img/${encodeURIComponent(name)}`,
        }));

      send(res, 200, JSON.stringify({ images }), {
        "Content-Type": mimeTypes[".json"],
        "Cache-Control": "no-store",
      });
    });
    return;
  }

  const requestPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = safeJoin(root, requestPath);
  if (!filePath) {
    send(res, 403, "Forbidden");
    return;
  }

  fs.stat(filePath, (statErr, stat) => {
    if (statErr || !stat.isFile()) {
      send(res, 404, "Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": contentTypeFor(filePath),
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=60",
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(port, () => {
  console.log(`Photo sphere running at http://localhost:${port}`);
});
