import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_PRODUCTION_URL = "https://solar-system-itspinions-projects.vercel.app";
const REQUEST_TIMEOUT_MS = 12_000;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(fetchImpl, url) {
  return fetchImpl(url, {
    redirect: "follow",
    cache: "no-store",
    headers: { "user-agent": "solar-system-production-monitor/1.0" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

export async function checkProductionHealth(
  baseUrl = DEFAULT_PRODUCTION_URL,
  fetchImpl = globalThis.fetch,
) {
  const base = new URL(baseUrl);
  assert(base.protocol === "https:", "Production monitor requires an HTTPS URL.");

  const homepageResponse = await request(fetchImpl, base.href);
  assert(homepageResponse.status === 200, `Homepage returned HTTP ${homepageResponse.status}.`);
  assert(homepageResponse.headers.get("content-type")?.includes("text/html"), "Homepage did not return HTML.");
  assert(homepageResponse.headers.get("x-vercel-id"), "Homepage response did not include the Vercel request ID.");

  const html = await homepageResponse.text();
  assert(/<title>\s*Solar System\b/i.test(html), "Homepage title does not identify the Solar System application.");
  const assetPaths = [...new Set(
    [...html.matchAll(/(?:src|href)=["']([^"']*\/assets\/[^"']+\.(?:js|css))["']/g)]
      .map((match) => match[1]),
  )];
  const scriptAssets = assetPaths.filter((asset) => /\.js(?:\?|$)/.test(asset));
  const styleAssets = assetPaths.filter((asset) => /\.css(?:\?|$)/.test(asset));
  assert(scriptAssets.length > 0, "Homepage does not reference a production JavaScript asset.");
  assert(styleAssets.length > 0, "Homepage does not reference a production CSS asset.");

  const buildInfoResponse = await request(fetchImpl, new URL("/build-info.json", base));
  assert(buildInfoResponse.status === 200, `Build metadata returned HTTP ${buildInfoResponse.status}.`);
  const buildInfo = await buildInfoResponse.json();
  assert(typeof buildInfo.commit === "string" && /^[a-f0-9]{40}$/i.test(buildInfo.commit),
    "Build metadata does not contain a full Git commit SHA.");

  const deepLinkUrl = new URL("/__monitor__/availability/deep-link", base);
  const deepLinkResponse = await request(fetchImpl, deepLinkUrl);
  assert(deepLinkResponse.status === 200, `SPA deep link returned HTTP ${deepLinkResponse.status}.`);
  const deepLinkHtml = await deepLinkResponse.text();
  assert(/<title>\s*Solar System\b/i.test(deepLinkHtml), "SPA deep link did not return the application HTML.");

  for (const assetPath of assetPaths) {
    const assetUrl = new URL(assetPath, base);
    const assetResponse = await request(fetchImpl, assetUrl);
    assert(assetResponse.status === 200, `Asset ${assetUrl.pathname} returned HTTP ${assetResponse.status}.`);
    const contentType = assetResponse.headers.get("content-type") ?? "";
    if (assetUrl.pathname.endsWith(".js")) {
      assert(/(?:application|text)\/(?:javascript|ecmascript)/i.test(contentType),
        `JavaScript asset ${assetUrl.pathname} returned ${contentType || "no content type"}.`);
    } else {
      assert(contentType.includes("text/css"),
        `CSS asset ${assetUrl.pathname} returned ${contentType || "no content type"}.`);
    }
    const cacheControl = assetResponse.headers.get("cache-control") ?? "";
    assert(/max-age=31536000/.test(cacheControl) && /immutable/.test(cacheControl),
      `Hashed asset ${assetUrl.pathname} is missing immutable one-year caching.`);
  }

  return {
    url: base.origin,
    commit: buildInfo.commit,
    assetsChecked: assetPaths.length,
    vercelRequestId: homepageResponse.headers.get("x-vercel-id"),
  };
}

const isDirectExecution = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const baseUrl = process.env.PRODUCTION_URL ?? DEFAULT_PRODUCTION_URL;
  try {
    const result = await checkProductionHealth(baseUrl);
    console.log(`PASS production homepage: ${result.url}`);
    console.log(`PASS deployed commit: ${result.commit}`);
    console.log(`PASS SPA deep link: /__monitor__/availability/deep-link`);
    console.log(`PASS production assets: ${result.assetsChecked} JavaScript/CSS assets`);
    console.log(`Vercel request ID: ${result.vercelRequestId}`);
  } catch (error) {
    console.error(`FAIL production health: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
