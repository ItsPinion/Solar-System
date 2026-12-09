const baseUrl = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https:\/\//.test(baseUrl)) {
  console.error("Usage: node scripts/verify-deployment.mjs https://your-production-domain");
  process.exit(2);
}

const expectedCommit = process.env.EXPECTED_COMMIT_SHA?.trim() ?? "";
if (expectedCommit && !/^[a-f0-9]{40}$/i.test(expectedCommit)) {
  throw new Error("EXPECTED_COMMIT_SHA must be a full 40-character Git commit SHA");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const requiredHeaders = [
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
];

let response;
let deployedCommit = "";
for (let attempt = 1; attempt <= 30; attempt += 1) {
  try {
    response = await fetch(baseUrl, { redirect: "follow", cache: "no-store" });
    if (response.ok) {
      if (expectedCommit) {
        const buildInfoResponse = await fetch(new URL("/build-info.json", baseUrl), {
          redirect: "follow",
          cache: "no-store",
        });
        if (buildInfoResponse.ok) {
          const buildInfo = await buildInfoResponse.json();
          deployedCommit = typeof buildInfo.commit === "string" ? buildInfo.commit : "";
          if (deployedCommit === expectedCommit) break;
          console.log(`Production is serving commit ${deployedCommit || "unknown"}; waiting for ${expectedCommit} (retry ${attempt}/30)`);
        } else {
          console.log(`Production build identity is not ready (HTTP ${buildInfoResponse.status}); retry ${attempt}/30`);
        }
      } else {
        break;
      }
    } else {
      console.log(`Production site not ready (HTTP ${response.status}); retry ${attempt}/30`);
    }
  } catch (error) {
    console.log(`Production site not reachable or build identity unavailable (${error.message}); retry ${attempt}/30`);
  }
  if (attempt < 30) await sleep(20_000);
}

if (!response?.ok) throw new Error(`Production homepage did not return HTTP 200 (${response?.status ?? "no response"})`);
if (expectedCommit && deployedCommit !== expectedCommit) {
  throw new Error(`Production commit mismatch: expected ${expectedCommit}, received ${deployedCommit || "unknown"}`);
}
if (!response.headers.get("x-vercel-id")) throw new Error("Response did not include x-vercel-id; expected the request to pass through Vercel CDN");
if (!response.headers.get("content-type")?.includes("text/html")) throw new Error(`Expected HTML content type, received ${response.headers.get("content-type")}`);
const httpResponse = await fetch(baseUrl.replace(/^https:/i, "http:"), {
  redirect: "manual",
  cache: "no-store",
});
const httpsLocation = httpResponse.headers.get("location");
if (![301, 302, 307, 308].includes(httpResponse.status) || !httpsLocation
  || new URL(httpsLocation, baseUrl).protocol !== "https:") {
  throw new Error("HTTP must redirect to HTTPS; received HTTP " + httpResponse.status
    + " (" + (httpsLocation ?? "no location") + ")");
}
console.log("PASS HTTP to HTTPS redirect: " + httpResponse.status + " -> " + httpsLocation);

const html = await response.text();
if (!/<title>\s*Solar System\b/i.test(html) || !/\/(?:assets)\/[^"\s]+\.(?:js|css)/i.test(html)) {
  throw new Error("Production HTML is missing the Solar System title or built assets");
}
const missing = requiredHeaders.filter((name) => !response.headers.get(name));
if (missing.length) throw new Error(`Missing security headers: ${missing.join(", ")}`);
const csp = response.headers.get("content-security-policy");
for (const directive of [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "script-src 'self'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
]) {
  if (!csp.includes(directive)) throw new Error(`CSP is missing directive: ${directive}`);
}
const connectSourceDirective = csp.split(";").map((part) => part.trim())
  .find((part) => part.startsWith("connect-src "));
if (!connectSourceDirective) throw new Error("CSP is missing the connect-src directive");
const connectSources = connectSourceDirective.slice("connect-src ".length).trim().split(/\s+/);
const allowedConnectSources = new Set([
  "'self'",
  "https://*.ingest.sentry.io",
  "https://*.ingest.us.sentry.io",
  "https://*.ingest.de.sentry.io",
]);
const unapprovedConnectSources = connectSources.filter((source) => !allowedConnectSources.has(source));
if (!connectSources.includes("'self'") || unapprovedConnectSources.length || csp.includes("'unsafe-eval'")) {
  throw new Error("CSP contains a missing self source, an unapproved connect-src host, or unsafe-eval");
}
if (!/max-age=31536000/.test(response.headers.get("strict-transport-security") ?? "")) {
  throw new Error("Strict-Transport-Security must enforce at least one year");
}
if (!/max-age=0.*must-revalidate/.test(response.headers.get("cache-control") ?? "")) {
  throw new Error(`HTML must revalidate; received Cache-Control: ${response.headers.get("cache-control")}`);
}

const deepLinkUrl = new URL("/__phase5__/direct-navigation/deep-link?probe=1", baseUrl);
const deepLinkResponse = await fetch(deepLinkUrl, { redirect: "follow", cache: "no-store" });
const deepLinkHtml = await deepLinkResponse.text();
if (!deepLinkResponse.ok
  || !deepLinkResponse.headers.get("content-type")?.includes("text/html")
  || !/<title>\s*Solar System\b/i.test(deepLinkHtml)
  || !/\/assets\/[^"\s]+\.js/i.test(deepLinkHtml)) {
  throw new Error("SPA deep-link fallback failed: HTTP " + deepLinkResponse.status
    + ", " + deepLinkResponse.headers.get("content-type"));
}
if (!/max-age=0.*must-revalidate/.test(deepLinkResponse.headers.get("cache-control") ?? "")) {
  throw new Error("Deep-link HTML must revalidate; received Cache-Control: "
    + deepLinkResponse.headers.get("cache-control"));
}
console.log("PASS SPA deep-link fallback: HTTP " + deepLinkResponse.status
  + "; HTML revalidation enabled");

const htmlCompression = await fetch(baseUrl, {
  headers: { "accept-encoding": "br" },
  cache: "no-store",
});
const htmlEncoding = htmlCompression.headers.get("content-encoding") ?? "";
if (!htmlCompression.ok || !["br", "gzip"].includes(htmlEncoding)) {
  throw new Error("Production HTML did not use Brotli/gzip compression (received "
    + (htmlEncoding || "identity") + ")");
}
console.log("PASS HTML compression: " + htmlEncoding);

const assets = [...new Set([...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((match) => new URL(match[1], baseUrl).href))];
const scripts = assets.filter((url) => /\.js(?:\?|$)/.test(url));
const styles = assets.filter((url) => /\.css(?:\?|$)/.test(url));
if (!scripts.length || !styles.length) throw new Error(`Expected hashed JS and CSS assets; found ${scripts.length} JS and ${styles.length} CSS`);
for (const assetUrl of assets) {
  if (!/-[A-Za-z0-9_-]{8,}\.(?:js|css)(?:\?|$)/.test(new URL(assetUrl).pathname)) {
    throw new Error(`Asset filename is not fingerprinted for long-term caching: ${assetUrl}`);
  }
}

for (const assetUrl of assets) {
  const asset = await fetch(assetUrl, {
    redirect: "follow",
    headers: { "accept-encoding": "br" },
  });
  if (!asset.ok) throw new Error("Asset failed: " + asset.status + " " + assetUrl);
  const pathname = new URL(assetUrl).pathname;
  const isScript = pathname.endsWith(".js");
  const contentType = asset.headers.get("content-type") ?? "";
  if (isScript
    ? !/(?:application|text)\/(?:javascript|ecmascript)/i.test(contentType)
    : !contentType.includes("text/css")) {
    throw new Error("Unexpected asset MIME type: " + pathname + " (" + contentType + ")");
  }
  const encoding = asset.headers.get("content-encoding") ?? "";
  if (!["br", "gzip"].includes(encoding)) {
    throw new Error("Asset is not compressed with Brotli/gzip: " + pathname
      + " (" + (encoding || "identity") + ")");
  }
  const cache = asset.headers.get("cache-control") ?? "";
  if (!/max-age=31536000/.test(cache) || !/immutable/.test(cache)) {
    throw new Error("Hashed asset is not immutable-cached: " + assetUrl + " (" + cache + ")");
  }
  console.log("PASS asset " + pathname + ": HTTP " + asset.status + "; "
    + contentType + "; " + encoding + "; " + cache);
}

const second = await fetch(baseUrl, { redirect: "follow", cache: "no-store" });
if (!second.ok) throw new Error(`Repeated production request failed: HTTP ${second.status}`);
console.log(`PASS production HTML: HTTP ${response.status}; ${response.headers.get("cache-control")}`);
if (expectedCommit) console.log(`PASS deployed commit: ${deployedCommit}`);
console.log(`PASS security headers: ${requiredHeaders.join(", ")}`);
console.log(`CDN: x-vercel-id=${response.headers.get("x-vercel-id") ?? "not exposed"}; x-vercel-cache=${response.headers.get("x-vercel-cache") ?? "not exposed"}`);
console.log(`PASS repeat request: HTTP ${second.status}; x-vercel-cache=${second.headers.get("x-vercel-cache") ?? "not exposed"}`);
