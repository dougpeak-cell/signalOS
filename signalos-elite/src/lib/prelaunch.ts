import { NextResponse, type NextRequest } from "next/server";

const page = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SigiOS | Coming soon</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 80% 0%,#103743,transparent 62%),#050c14;color:#f5fbff;font:17px/1.6 system-ui,sans-serif}
main{min-height:100svh;max-width:1040px;margin:auto;padding:clamp(24px,6vw,72px);display:flex;flex-direction:column;justify-content:space-between;gap:56px}
strong{font-size:24px;letter-spacing:-1px}
span,small{color:#67ede3}
small{font-size:12px;letter-spacing:.18em;font-weight:700}
h1{font-size:clamp(40px,8vw,86px);line-height:1.06;letter-spacing:-.055em;margin:20px 0 28px}
p{max-width:510px;color:#b7c9d8}
footer{font-size:14px;border-top:1px solid #244050;padding-top:20px;color:#a5b6c8}
</style></head>
<body><main><strong>Sigi<span>OS</span></strong>
<section><small>COMING SOON</small>
<h1>Look beyond<br>the <span>price.</span></h1>
<p>We're preparing SigiOS for launch. Our goal is to help you understand the businesses behind the stocks you follow.</p>
</section><footer>App access and new subscriptions are paused.</footer></main></body></html>`;

export function prelaunchResponse(request: NextRequest): NextResponse {
  const path = request.nextUrl.pathname;
  if (path === "/api/stripe/webhook" && request.method === "POST") {
    return NextResponse.next();
  }

  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (path.startsWith("/api/cron/")) return new NextResponse(null, { status: 204, headers });
  if (path.startsWith("/api/") || !["GET", "HEAD"].includes(request.method)) {
    return NextResponse.json({ error: "SigiOS is temporarily unavailable." }, { status: 503, headers });
  }
  if (path.startsWith("/_next/") || /\.[^/]+$/.test(path)) {
    return new NextResponse(null, { status: 404, headers });
  }
  return new NextResponse(request.method === "HEAD" ? null : page, {
    status: path === "/" ? 200 : 503,
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}
