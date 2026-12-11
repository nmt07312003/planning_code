const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MAX_BODY = 1024 * 1024;

// The finance service is private. Validate the browser origin before forwarding
// with a loopback Host/Origin, retaining its existing rebinding/CSRF checks.
export async function proxyFinance(
  req: Request,
  upstream: string
): Promise<Response> {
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
  if (
    write &&
    req.method !== "DELETE" &&
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response("JSON required", { status: 415, headers });
  if (url.pathname === "/finance")
    return new Response(null, {
      status: 308,
      headers: { ...headers, Location: `/finance/${url.search}` },
    });
  const target = new URL(upstream);
  target.pathname = url.pathname.slice("/finance".length) || "/";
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
      if (length > MAX_BODY) {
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
  try {
    const response = await fetch(target, {
      method: req.method,
      headers: {
        Host: "localhost:5050",
        Origin: "http://localhost:5050",
        "Content-Type": req.headers.get("content-type") || "application/json",
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    const resultHeaders = new Headers(headers);
    resultHeaders.set(
      "Content-Type",
      response.headers.get("content-type") || "application/octet-stream"
    );
    resultHeaders.set("X-Content-Type-Options", "nosniff");
    resultHeaders.set("Content-Security-Policy", "frame-ancestors 'self'");
    return new Response(response.body, {
      status: response.status,
      headers: resultHeaders,
    });
  } catch {
    return new Response(
      "Thu chi chưa sẵn sàng. Vui lòng mở Life Planner bằng BAT_DAU.cmd rồi thử lại.",
      {
        status: 503,
        headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
      }
    );
  }
}
