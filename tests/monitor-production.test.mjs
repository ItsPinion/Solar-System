import assert from "node:assert/strict";
import test from "node:test";
import { checkProductionHealth } from "../scripts/monitor-production.mjs";

const commit = "219d01bcf5f0e830ac263f3320636d6b36e75b48";
const html = `<!doctype html><html><head><title>Solar System — Interactive 3D Explorer</title>
<link rel="stylesheet" href="/assets/index-12345678.css"></head><body>
<script type="module" src="/assets/index-12345678.js"></script></body></html>`;

function response(body, contentType, headers = {}, status = 200) {
  return new Response(body, { status, headers: { "content-type": contentType, ...headers } });
}

function healthyFetch() {
  return async (input) => {
    const url = new URL(input);
    if (url.pathname === "/") {
      return response(html, "text/html", { "x-vercel-id": "bom1::monitor", "cache-control": "public, max-age=0, must-revalidate" });
    }
    if (url.pathname === "/build-info.json") return response(JSON.stringify({ commit, version: "1.0.1" }), "application/json");
    if (url.pathname === "/__monitor__/availability/deep-link") return response(html, "text/html");
    if (url.pathname.endsWith(".js")) {
      return response("export {};", "application/javascript", { "cache-control": "public, max-age=31536000, immutable" });
    }
    if (url.pathname.endsWith(".css")) {
      return response(":root {}", "text/css", { "cache-control": "public, max-age=31536000, immutable" });
    }
    return response("not found", "text/plain", {}, 404);
  };
}

test("production monitor validates homepage, build identity, SPA fallback and fingerprinted assets", async () => {
  const result = await checkProductionHealth("https://example.test", healthyFetch());
  assert.equal(result.url, "https://example.test");
  assert.equal(result.commit, commit);
  assert.equal(result.assetsChecked, 2);
  assert.equal(result.vercelRequestId, "bom1::monitor");
});

test("production monitor rejects non-HTTPS targets", async () => {
  await assert.rejects(
    () => checkProductionHealth("http://example.test", healthyFetch()),
    /requires an HTTPS URL/,
  );
});

test("production monitor fails when the deployment identity is missing or malformed", async () => {
  const fetchImpl = async (input) => {
    const url = new URL(input);
    if (url.pathname === "/") return response(html, "text/html", { "x-vercel-id": "bom1::monitor" });
    if (url.pathname === "/build-info.json") return response(JSON.stringify({ commit: "local" }), "application/json");
    return healthyFetch()(input);
  };
  await assert.rejects(
    () => checkProductionHealth("https://example.test", fetchImpl),
    /full Git commit SHA/,
  );
});

test("production monitor catches unavailable SPA deep links", async () => {
  const fetchImpl = async (input) => {
    const url = new URL(input);
    if (url.pathname === "/__monitor__/availability/deep-link") return response("missing", "text/plain", {}, 404);
    return healthyFetch()(input);
  };
  await assert.rejects(
    () => checkProductionHealth("https://example.test", fetchImpl),
    /SPA deep link returned HTTP 404/,
  );
});
