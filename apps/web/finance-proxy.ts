import { proxyModule } from "./module-proxy";

// The finance service is private. Validate the browser origin before forwarding
// with a loopback Host/Origin, retaining its existing rebinding/CSRF checks.
export function proxyFinance(req: Request, upstream: string) {
  return proxyModule(req, upstream, {
    prefix: "/finance",
    upstreamHost: "localhost:5050",
    unavailable:
      "Thu chi chưa sẵn sàng. Vui lòng mở Life Planner bằng BAT_DAU.cmd rồi thử lại.",
  });
}
