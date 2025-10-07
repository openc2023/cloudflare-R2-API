var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/bundle-ggZ73p/strip-cf-connecting-ip-header.js
function stripCfConnectingIPHeader(input, init) {
  const request = new Request(input, init);
  request.headers.delete("CF-Connecting-IP");
  return request;
}
__name(stripCfConnectingIPHeader, "stripCfConnectingIPHeader");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    return Reflect.apply(target, thisArg, [
      stripCfConnectingIPHeader.apply(null, argArray)
    ]);
  }
});

// worker.js
var worker_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors() });
    }
    const token = env.MANAGER_TOKEN || "";
    const needAuth = /* @__PURE__ */ __name((route) => {
      if (["/", "/health", "/api/health"].includes(route))
        return false;
      if (route === "/api/upload")
        return (env.REQUIRE_TOKEN_FOR_UPLOAD || "").toLowerCase() === "true";
      return !!token;
    }, "needAuth");
    if (needAuth(path) && !checkAuth(req, token)) {
      return json({ error: "unauthorized" }, 401);
    }
    try {
      if (req.method === "POST" && path === "/api/upload") {
        const form = await req.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") {
          return json({ error: "file required" }, 400);
        }
        let prefix = (form.get("prefix") || "content/default").toString().trim();
        prefix = prefix.replace(/^\/+|\/+$/g, "");
        if (!prefix)
          prefix = "content";
        const key = `${prefix}/media/${crypto.randomUUID()}-${sanitizeName(file.name)}`;
        await env.ASSETS.put(key, await file.arrayBuffer(), {
          httpMetadata: {
            contentType: file.type || guessTypeFromName(file.name),
            cacheControl: "public, max-age=31536000, immutable"
          }
        });
        const public_url = buildPublicUrl(env.PUBLIC_BASE_URL, key, url);
        return json({ key, public_url });
      }
      if (req.method === "GET" && path === "/api/list") {
        const prefix = normalizePrefix(url.searchParams.get("prefix") || "");
        const cursor = url.searchParams.get("cursor") || void 0;
        const limit = clampInt(url.searchParams.get("limit"), 1, 1e3, 1e3);
        const delimiter = url.searchParams.get("delimiter") || void 0;
        const list = await env.ASSETS.list({ prefix, cursor, limit, delimiter });
        const objects = (list.objects || []).map((o) => ({
          key: o.key,
          size: o.size,
          etag: o.etag,
          uploaded: o.uploaded,
          checksums: o.checksums,
          httpMetadata: o.httpMetadata,
          customMetadata: o.customMetadata,
          public_url: buildPublicUrl(env.PUBLIC_BASE_URL, o.key, url)
        }));
        return json({
          prefix: stripTrailingSlash(prefix),
          objects,
          prefixes: list.prefixes || [],
          truncated: !!list.truncated,
          cursor: list.cursor || null
        });
      }
      if (req.method === "POST" && path === "/api/delete-objects") {
        const body = await readJson(req);
        const keys = Array.isArray(body?.keys) ? body.keys : [];
        if (!keys.length)
          return json({ error: "keys required" }, 400);
        const res = await pMap(keys, async (k) => {
          const key = normalizeKey(k);
          await env.ASSETS.delete(key);
          return key;
        }, 32);
        return json({ ok: true, deleted: res.length });
      }
      if (req.method === "POST" && path === "/api/delete-prefix") {
        const body = await readJson(req);
        const raw = (body?.prefix ?? "").toString().trim();
        const dryRun = !!body?.dryRun;
        const norm = normalizePrefix(raw);
        if (!norm)
          return json({ error: "prefix required" }, 400);
        if (/^content\/?$/.test(stripTrailingSlash(raw))) {
          return json({ error: "Refused: prefix too broad, may delete entire content folder." }, 400);
        }
        let deleted = 0, pages = 0, cursor;
        do {
          const list = await env.ASSETS.list({ prefix: norm, cursor, limit: 1e3 });
          const keys = list.objects.map((o) => o.key);
          if (!dryRun && keys.length) {
            await pMap(keys, (k) => env.ASSETS.delete(k), 64);
          }
          deleted += keys.length;
          pages++;
          cursor = list.truncated ? list.cursor : void 0;
        } while (cursor);
        if (!dryRun) {
          try {
            await env.ASSETS.delete(norm);
          } catch {
          }
        }
        return json({ ok: true, prefix: stripTrailingSlash(norm), dryRun, deleted, pages });
      }
      if (req.method === "POST" && path === "/api/rename-object") {
        const body = await readJson(req);
        const fromKey = normalizeKey(body?.fromKey || "");
        const toKey = normalizeKey(body?.toKey || "");
        const overwrite = !!body?.overwrite;
        if (!fromKey || !toKey)
          return json({ error: "fromKey/toKey required" }, 400);
        const res = await renameObject(env, fromKey, toKey, overwrite);
        if (res.error)
          return json(res, res.code || 400);
        res.public_url = buildPublicUrl(env.PUBLIC_BASE_URL, toKey, url);
        return json(res);
      }
      if (req.method === "POST" && path === "/api/move-object") {
        const body = await readJson(req);
        const fromKey = normalizeKey(body?.fromKey || "");
        const toPrefix = normalizePrefix(body?.toPrefix || "");
        const overwrite = !!body?.overwrite;
        if (!fromKey || !toPrefix)
          return json({ error: "fromKey/toPrefix required" }, 400);
        const filename = fromKey.split("/").pop() || "file";
        const toKey = toPrefix + filename;
        const res = await renameObject(env, fromKey, toKey, overwrite);
        if (res.error)
          return json(res, res.code || 400);
        res.public_url = buildPublicUrl(env.PUBLIC_BASE_URL, toKey, url);
        return json(res);
      }
      if (req.method === "POST" && path === "/api/rename-prefix") {
        const body = await readJson(req);
        const fromPrefix = normalizePrefix(body?.fromPrefix || "");
        const toPrefix = normalizePrefix(body?.toPrefix || "");
        const limit = clampInt(body?.limit, 1, 1e3, 500);
        const overwrite = !!body?.overwrite;
        const dryRun = !!body?.dryRun;
        const cursor = body?.cursor || void 0;
        if (!fromPrefix || !toPrefix)
          return json({ error: "fromPrefix/toPrefix required" }, 400);
        if (fromPrefix === toPrefix)
          return json({ error: "from/to prefix identical" }, 400);
        const list = await env.ASSETS.list({ prefix: fromPrefix, limit, cursor });
        let moved = 0, deleted = 0, examined = 0;
        await pMap(list.objects, async (o) => {
          examined++;
          const suffix = o.key.slice(fromPrefix.length);
          const toKey = toPrefix + suffix;
          if (dryRun) {
            moved++;
            return;
          }
          if (!overwrite) {
            const head = await env.ASSETS.head(toKey);
            if (head)
              return;
          }
          const src = await env.ASSETS.get(o.key);
          if (!src)
            return;
          await env.ASSETS.put(toKey, src.body, {
            httpMetadata: src.httpMetadata || {},
            customMetadata: src.customMetadata || {}
          });
          await env.ASSETS.delete(o.key);
          moved++;
          deleted++;
        }, 24);
        const truncated = !!list.truncated;
        const nextCursor = list.cursor || null;
        if (!dryRun && !truncated) {
          try {
            await env.ASSETS.delete(fromPrefix);
          } catch {
          }
        }
        return json({
          ok: true,
          fromPrefix: stripTrailingSlash(fromPrefix),
          toPrefix: stripTrailingSlash(toPrefix),
          dryRun,
          overwrite,
          moved,
          deleted,
          examined,
          truncated,
          cursor: nextCursor
        });
      }
      if (req.method === "GET" && path === "/api/head") {
        const key = normalizeKey(url.searchParams.get("key") || "");
        if (!key)
          return json({ error: "key required" }, 400);
        const head = await env.ASSETS.head(key);
        if (!head)
          return json({ error: "not found", key }, 404);
        return json({
          key,
          size: head.size,
          httpMetadata: head.httpMetadata,
          customMetadata: head.customMetadata,
          public_url: buildPublicUrl(env.PUBLIC_BASE_URL, key, url)
        });
      }
      if ((req.method === "GET" || req.method === "HEAD") && path.startsWith("/o/")) {
        const key = decodeURIComponent(path.slice(3));
        if (!key)
          return new Response("Bad Request", { status: 400 });
        const obj = await env.ASSETS.get(key);
        if (!obj)
          return new Response("Not Found", { status: 404 });
        const headers = new Headers();
        if (obj.httpMetadata)
          obj.writeHttpMetadata(headers);
        if (!headers.has("Cache-Control")) {
          headers.set("Cache-Control", "public, max-age=31536000, immutable");
        }
        if (req.method === "HEAD") {
          return new Response(null, { status: 200, headers });
        }
        return new Response(obj.body, { headers });
      }
      if (req.method === "POST" && path === "/api/clear-bucket") {
        const query = url.searchParams;
        const token2 = query.get("token");
        const confirm = query.get("confirm");
        const dryRun = query.get("dryRun") === "true";
        if (token2 !== env.MANAGER_TOKEN) {
          return json({ error: "unauthorized: invalid token" }, 401);
        }
        if (confirm !== "yes") {
          return json({
            error: "confirmation required",
            hint: "Add ?confirm=yes to actually delete all objects."
          }, 400);
        }
        let deleted = 0, pages = 0, cursor;
        do {
          const list = await env.ASSETS.list({ limit: 1e3, cursor });
          const keys = list.objects.map((o) => o.key);
          if (!dryRun && keys.length > 0) {
            await Promise.all(keys.map((k) => env.ASSETS.delete(k)));
          }
          deleted += keys.length;
          pages++;
          cursor = list.truncated ? list.cursor : void 0;
        } while (cursor);
        return json({
          ok: true,
          dryRun,
          deleted,
          pages,
          message: dryRun ? "Dry run complete \u2014 no objects deleted." : "All objects deleted successfully."
        });
      }
      if (req.method === "GET" && (path === "/" || path === "/health" || path === "/api/health")) {
        return json({ ok: true, service: "r2-file-manager", time: (/* @__PURE__ */ new Date()).toISOString() });
      }
      return new Response("Not Found", { status: 404, headers: cors() });
    } catch (e) {
      return json({ error: "internal", detail: String(e?.message || e) }, 500);
    }
  }
};
function cors() {
  return {
    "Access-Control-Allow-Origin": "*",
    // 生产建议改为你的站点域
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type"
  };
}
__name(cors, "cors");
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...cors() } });
}
__name(json, "json");
function checkAuth(req, token) {
  if (!token)
    return true;
  const h = req.headers.get("authorization") || req.headers.get("x-auth-token") || "";
  const got = h.startsWith("Bearer ") ? h.slice(7) : h;
  return got && got === token;
}
__name(checkAuth, "checkAuth");
function clampInt(val, min, max, def) {
  const n = parseInt(val);
  if (!Number.isFinite(n))
    return def;
  return Math.max(min, Math.min(max, n));
}
__name(clampInt, "clampInt");
function sanitizeName(name) {
  return String(name).replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 180);
}
__name(sanitizeName, "sanitizeName");
function normalizeKey(key) {
  const k = String(key).trim().replace(/^\/+|\/{2,}/g, "/");
  return k;
}
__name(normalizeKey, "normalizeKey");
function stripTrailingSlash(prefix) {
  return prefix.replace(/\/+$/, "");
}
__name(stripTrailingSlash, "stripTrailingSlash");
function normalizePrefix(p) {
  if (p == null)
    return "";
  const s = stripTrailingSlash(normalizeKey(p));
  return s ? s + "/" : "";
}
__name(normalizePrefix, "normalizePrefix");
function buildPublicUrl(base, key, url) {
  const prefix = base && base.trim() ? base.trim().replace(/\/+$/, "") : `${url.origin}/o`;
  return `${prefix}/${key}`;
}
__name(buildPublicUrl, "buildPublicUrl");
function guessTypeFromName(name) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (["jpg", "jpeg"].includes(ext))
    return "image/jpeg";
  if (ext === "png")
    return "image/png";
  if (ext === "gif")
    return "image/gif";
  if (ext === "webp")
    return "image/webp";
  if (ext === "svg")
    return "image/svg+xml";
  if (ext === "mp4")
    return "video/mp4";
  if (ext === "webm")
    return "video/webm";
  if (ext === "mp3")
    return "audio/mpeg";
  if (ext === "wav")
    return "audio/wav";
  if (ext === "json")
    return "application/json";
  if (ext === "txt")
    return "text/plain; charset=utf-8";
  return "application/octet-stream";
}
__name(guessTypeFromName, "guessTypeFromName");
async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
__name(readJson, "readJson");
async function renameObject(env, fromKey, toKey, overwrite) {
  if (!overwrite) {
    const head = await env.ASSETS.head(toKey);
    if (head)
      return { error: "target exists", toKey, code: 409 };
  }
  const src = await env.ASSETS.get(fromKey);
  if (!src)
    return { error: "source not found", fromKey, code: 404 };
  await env.ASSETS.put(toKey, src.body, {
    httpMetadata: src.httpMetadata || {},
    customMetadata: src.customMetadata || {}
  });
  await env.ASSETS.delete(fromKey);
  return { ok: true, fromKey, toKey };
}
__name(renameObject, "renameObject");
async function pMap(arr, fn, concurrency = 16) {
  const ret = [];
  let i = 0;
  const workers = Array(Math.min(concurrency, arr.length || 0)).fill(0).map(async () => {
    while (i < arr.length) {
      const idx = i++;
      ret[idx] = await fn(arr[idx], idx);
    }
  });
  await Promise.all(workers);
  return ret;
}
__name(pMap, "pMap");

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-ggZ73p/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-ggZ73p/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof __Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
__name(__Facade_ScheduledController__, "__Facade_ScheduledController__");
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = (request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    };
    #dispatcher = (type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    };
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
