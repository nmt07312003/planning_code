import { proxyModule } from "./module-proxy";

// The investment service (Đầu tư) is private, like finance. Its personal-data
// backup import can reach a few MB, some market requests wait on VNDirect, and
// unsent changes leave through navigator.sendBeacon as text/plain when a tab closes.
export function proxyInvestment(req: Request, upstream: string) {
  return proxyModule(req, upstream, {
    prefix: "/investment",
    upstreamHost: "localhost:8080",
    unavailable:
      "Investments is currently unavailable. Start Life Planner with BAT_DAU.cmd and try again.",
    maxBody: 10 * 1024 * 1024,
    timeoutMs: 45000,
    textBodies: true,
    revalidate: true,
  });
}
