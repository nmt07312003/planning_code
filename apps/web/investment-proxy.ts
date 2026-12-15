import { proxyModule } from "./module-proxy";

// The investment service (Đầu tư) is private, like finance. Its personal-data
// backup import can reach a few MB, some market requests wait on VNDirect, and
// unsent changes leave through navigator.sendBeacon as text/plain when a tab closes.
export function proxyInvestment(req: Request, upstream: string) {
  return proxyModule(req, upstream, {
    prefix: "/investment",
    upstreamHost: "localhost:8080",
    unavailable:
      "Đầu tư chưa sẵn sàng. Vui lòng mở Life Planner bằng BAT_DAU.cmd rồi thử lại.",
    maxBody: 10 * 1024 * 1024,
    timeoutMs: 45000,
    textBodies: true,
    revalidate: true,
  });
}
