const QUOTA_ERROR_PATTERNS = [
  "Service invoked too many times",
  "too many scripts running simultaneously",
  "Exceeded maximum execution time",
  "Service using too much computer time",
];

function isGoogleQuotaError(text) {
  if (!text) return false;
  return QUOTA_ERROR_PATTERNS.some((p) => text.includes(p));
}

function getGasNodePool(env) {
  const primary = (env.GAS_PRIMARY_URL || "").trim();
  const rawNodes = (env.GAS_NODES || "").split(",").map((u) => u.trim()).filter(Boolean);
  if (rawNodes.length > 0) return rawNodes;
  return primary ? [primary] : [];
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...extraHeaders,
    },
  });
}

async function forwardToGas(targetUrl, method, bodyText, queryString) {
  const fullUrl = queryString ? `${targetUrl}?${queryString}` : targetUrl;
  const init = { method, redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" } };
  if (method === "POST" && bodyText) init.body = bodyText;
  const res = await fetch(fullUrl, init);
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

async function handleApiGateway(request, env, ctx) {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const primaryUrl = (env.GAS_PRIMARY_URL || "").trim();
  const nodePool = getGasNodePool(env);

  if (!primaryUrl && nodePool.length === 0) {
    return jsonResponse({ status: "error", message: "GAS_PRIMARY_URL belum dikonfigurasi di Cloudflare Workers." }, 503);
  }

  if (method === "GET") {
    const forceRefresh = url.searchParams.get("force") === "1" || url.searchParams.get("force") === "true";
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    if (!forceRefresh) {
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
    }
    const shuffled = [...nodePool].sort(() => Math.random() - 0.5);
    let lastError = "Semua node GAS tidak merespons.";
    for (const nodeUrl of shuffled) {
      try {
        const result = await forwardToGas(nodeUrl, "GET", null, url.searchParams.toString());
        if (isGoogleQuotaError(result.text)) {
          lastError = "Node mencapai batas kuota sementara Google, beralih ke cadangan.";
          continue;
        }
        const parsed = JSON.parse(result.text);
        const response = jsonResponse(parsed, 200, { "Cache-Control": "public, max-age=5, s-maxage=10" });
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
        return response;
      } catch (err) {
        lastError = err.message || "Gagal mem-parsing respons node GAS.";
      }
    }
    return jsonResponse({ status: "error", message: lastError }, 502);
  }

  if (method === "POST") {
    const bodyText = await request.text();
    const target = primaryUrl || nodePool[0];
    try {
      const result = await forwardToGas(target, "POST", bodyText, "");
      if (isGoogleQuotaError(result.text)) {
        return jsonResponse({ status: "error", quotaExceeded: true, message: "Server Google Apps Script sedang sibuk. Coba beberapa detik lagi." }, 429);
      }
      return jsonResponse(JSON.parse(result.text), 200);
    } catch (err) {
      return jsonResponse({ status: "error", message: "Gateway gagal menghubungi backend: " + (err.message || "Network error") }, 502);
    }
  }
  return jsonResponse({ status: "error", message: "Method not allowed." }, 405);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/gateway") return handleApiGateway(request, env, ctx);
    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) return assetResponse;
      if (request.mode === "navigate") {
        return env.ASSETS.fetch(new Request(new URL("/index.html", url.origin), request));
      }
      return assetResponse;
    }
    return new Response("SmartScaff Pro Worker Active", { status: 200 });
  },
};