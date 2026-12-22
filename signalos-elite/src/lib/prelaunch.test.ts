import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { prelaunchResponse } from "./prelaunch";

function request(path: string, method = "GET") {
  return prelaunchResponse(new NextRequest(`https://sigios.com${path}`, { method }));
}

it("serves only standalone launch HTML instead of the app", async () => {
  const home = request("/");
  expect(home.status).toBe(200);
  expect(home.headers.get("cache-control")).toContain("no-store");
  expect(await home.text()).toContain("COMING SOON");
  expect(request("/today").status).toBe(503);
  expect(request("/landing/analyst-mobile.webp").status).toBe(404);
  expect(request("/_next/image?url=example").status).toBe(404);
});

it("blocks purchases, actions and data, skips cron and forwards only webhook POST", () => {
  expect(request("/api/stripe/checkout", "POST").status).toBe(503);
  expect(request("/", "POST").status).toBe(503);
  expect(request("/api/news/newsroom").status).toBe(503);
  expect(request("/api/cron/analyst-daily").status).toBe(204);
  expect(request("/api/stripe/webhook").status).toBe(503);
  expect(request("/api/stripe/webhook", "POST").headers.get("x-middleware-next")).toBe("1");
});
