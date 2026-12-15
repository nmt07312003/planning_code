const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface ModuleProxyOptions {
  /** Public path of the module, e.g. "/finance". */
  prefix: string;
  /** Loopback Host the private service expects, e.g. "localhost:5050". */
  upstreamHost: string;
  /** Plain-text answer when the service cannot be reached. */
  unavailable: string;
  maxBody?: number;
  timeoutMs?: number;
  /** Also accept text/plain writes (navigator.sendBeacon sends them). */
  textBodies?: boolean;
  /** Keep the service's ETag/Cache-Control so unchanged files answer 304. */
  revalidate?: boolean;
}

// Module services (Thu chi, Đầu tư) are private. Validate the browser origin
// before forwarding with a loopback Host/Origin, so each service keeps its own
// rebinding/CSRF checks.
export async function proxyModule(
  req: Request,
  upstream: string,
  options: ModuleProxyOptions
): Promise<Response> {
  const {
    prefix,
    upstreamHost,
    unavailable,
    maxBody = 1024 * 1024,
    timeoutMs = 8000,
    textBodies = false,
    revalidate = false,
  } = options;
  const url = new URL(req.url);
  const headers = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  };
  if (!LOCAL_HOSTS.has(url.hostname))
    return new Response("Forbidden", { status: 403, headers });
  const write = req.method !== "GET" && req.method !== "HEAD";
  if (!["GET", "HEAD", "POST", "PUT", "DELETE"].includes(req.method))
    return new Response("Method not allowed", { status: 405, headers });
  if (
    write &&
    req.headers.get("origin") &&
    req.headers.get("origin") !== url.origin
  )
    return new Response("Forbidden", { status: 403, headers });
  const type = req.headers.get("content-type") || "";
  if (
    write &&
    req.method !== "DELETE" &&
    !type.startsWith("application/json") &&
    !(textBodies && type.startsWith("text/plain"))
  )
    return new Response("JSON required", { status: 415, headers });
  if (url.pathname === prefix)
    return new Response(null, {
      status: 308,
      headers: { ...headers, Location: `${prefix}/${url.search}` },
    });
  const target = new URL(upstream);
  target.pathname = url.pathname.slice(prefix.length) || "/";
  target.search = url.search;
  let body: Uint8Array | undefined;
  if (write && req.body) {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBody) {
        await reader.cancel();
        return new Response("Body too large", { status: 413, headers });
      }
      chunks.push(value);
    }
    body = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
  }
  const forward: Record<string, string> = {
    Host: upstreamHost,
    Origin: `http://${upstreamHost}`,
    "Content-Type": type || "application/json",
  };
  const ifNoneMatch = req.headers.get("if-none-match");
  if (revalidate && ifNoneMatch) forward["If-None-Match"] = ifNoneMatch;
  try {
    const response = await fetch(target, {
      method: req.method,
      headers: forward,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const resultHeaders = new Headers(headers);
    resultHeaders.set(
      "Content-Type",
      response.headers.get("content-type") || "application/octet-stream"
    );
    if (revalidate) {
      const cache = response.headers.get("cache-control");
      const etag = response.headers.get("etag");
      if (cache) resultHeaders.set("Cache-Control", cache);
      if (etag) resultHeaders.set("ETag", etag);
    }
    resultHeaders.set("X-Content-Type-Options", "nosniff");
    resultHeaders.set("Content-Security-Policy", "frame-ancestors 'self'");
    return new Response(response.body, {
      status: response.status,
      headers: resultHeaders,
    });
  } catch {
    return new Response(unavailable, {
      status: 503,
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
