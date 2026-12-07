// Single-entry reverse proxy for the ClubFlow sandbox preview.
// The hosting sandbox exposes exactly ONE public port, so all traffic enters here:
//   /api/*  -> FastAPI / uvicorn (127.0.0.1:$CLUBFLOW_API_PORT, default 8000)
//   other   -> Next.js           (127.0.0.1:$CLUBFLOW_WEB_PORT, default 3000)
//
// Cold start: the sandbox (and Next.js) are often not listening on the first hit.
// A 502 on the document makes mobile Chrome show ERR_HTTP_RESPONSE_CODE_FAILURE
// and hide the body. Page navigations therefore get HTTP 200 plus a short
// auto-refresh until the upstream answers.
import http from "node:http";

const PORT = Number(process.env.PORT || 8080);
const API_PORT = Number(process.env.CLUBFLOW_API_PORT || 8000);
const WEB_PORT = Number(process.env.CLUBFLOW_WEB_PORT || 3000);
const HOST = "127.0.0.1";
const RETRIES = 6;
const RETRY_MS = 400;

function pickTarget(url) {
  const path = url || "/";
  return path === "/api" || path.startsWith("/api/") || path.startsWith("/api?")
    ? API_PORT
    : WEB_PORT;
}

function isPageNavigation(req) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  const path = (req.url || "/").split("?")[0];
  if (path.startsWith("/api") || path.startsWith("/_next")) return false;
  const accept = String(req.headers.accept || "");
  return accept.includes("text/html") || accept === "" || accept === "*/*";
}

function sendWarming(res) {
  if (res.headersSent || res.writableEnded) return;
  const html = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="2">
<title>预览正在唤醒</title>
<body style="font-family:system-ui,sans-serif;padding:2rem;line-height:1.5">
<p>预览刚刚被唤醒，页面正在启动。2 秒后自动刷新。</p>
<p>若仍停在这里，请再刷新一次。</p>
</body>`;
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(html);
}

function sendBadGateway(res, port, message) {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(502, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.end(`Bad Gateway (upstream 127.0.0.1:${port}): ${message}`);
}

function proxy(req, res) {
  const port = pickTarget(req.url);
  const page = isPageNavigation(req);
  const headers = { ...req.headers };
  headers["x-forwarded-host"] = headers.host || "";
  if (!headers["x-forwarded-proto"]) headers["x-forwarded-proto"] = "https";

  // GET/HEAD have no body, so a refused connection can be retried.
  if (page) req.resume();

  const attempt = (n) => {
    if (res.writableEnded) return;
    const upstream = http.request(
      { host: HOST, port, path: req.url, method: req.method, headers },
      (upstreamRes) => {
        const code = upstreamRes.statusCode ?? 502;
        if (page && code >= 500) {
          upstreamRes.resume();
          if (n < RETRIES) {
            setTimeout(() => attempt(n + 1), RETRY_MS);
            return;
          }
          sendWarming(res);
          return;
        }
        if (res.headersSent || res.writableEnded) {
          upstreamRes.resume();
          return;
        }
        res.writeHead(code, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstream.setTimeout(300000);
    upstream.on("error", (err) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (page && n < RETRIES) {
        setTimeout(() => attempt(n + 1), RETRY_MS);
        return;
      }
      if (page) sendWarming(res);
      else sendBadGateway(res, port, err.message);
    });
    if (page) upstream.end();
    else req.pipe(upstream);
  };

  attempt(0);
}

const server = http.createServer((req, res) => {
  proxy(req, res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[clubflow-gateway] 0.0.0.0:${PORT} -> /api=127.0.0.1:${API_PORT}, else=127.0.0.1:${WEB_PORT}`,
  );
});
