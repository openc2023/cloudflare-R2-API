export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const path = url.pathname

    // CORS 预检
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors() })
    }

    // 鉴权（如果设置了 MANAGER_TOKEN，则要求管理接口必须携带）
    const token = env.MANAGER_TOKEN || ''
    const needAuth = (route) => {
      // 以下接口不需要认证
      if (['/', '/health', '/api/health'].includes(route)) return false
      // 上传接口默认不需要；如果 REQUIRE_TOKEN_FOR_UPLOAD === "true" 则也要求
      if (route === '/api/upload') return (env.REQUIRE_TOKEN_FOR_UPLOAD || '').toLowerCase() === 'true'
      // 其他管理接口默认需要
      return !!token
    }
    if (needAuth(path) && !checkAuth(req, token)) {
      return json({ error: 'unauthorized' }, 401)
    }

    // 路由
    try {
      // 1) 上传（表单：file + prefix）
      if (req.method === 'POST' && path === '/api/upload') {
        const form = await req.formData()
        const file = form.get('file')
        if (!file || typeof file === 'string') {
          return json({ error: 'file required' }, 400)
        }

        // 🧩 统一清理 prefix：去掉前后多余斜杠
        let prefix = (form.get('prefix') || 'content/default').toString().trim()
        prefix = prefix.replace(/^\/+|\/+$/g, '')  // 去掉首尾 "/"

        // 🧠 若 prefix 为空，则直接用 content 作为默认目录
        if (!prefix) prefix = 'content'

        // 🧠 确保不会多斜杠
        const key = `${prefix}/media/${crypto.randomUUID()}-${sanitizeName(file.name)}`

        await env.ASSETS.put(key, await file.arrayBuffer(), {
          httpMetadata: {
            contentType: file.type || guessTypeFromName(file.name),
            cacheControl: 'public, max-age=31536000, immutable'
          }
        })

        const public_url = buildPublicUrl(env.PUBLIC_BASE_URL, key, url)
        return json({ key, public_url })
      }

      // 2) 列表：GET /api/list?prefix=content/&cursor=&limit=1000&delimiter=/   （返回 objects + prefixes）
      if (req.method === 'GET' && path === '/api/list') {
        const prefix = normalizePrefix(url.searchParams.get('prefix') || '')
        const cursor = url.searchParams.get('cursor') || undefined
        const limit = clampInt(url.searchParams.get('limit'), 1, 1000, 1000)
        const delimiter = url.searchParams.get('delimiter') || undefined

        const list = await env.ASSETS.list({ prefix, cursor, limit, delimiter })
        // 追加 public_url 便于前端直接预览
        const objects = (list.objects || []).map(o => ({
          key: o.key,
          size: o.size,
          etag: o.etag,
          uploaded: o.uploaded,
          checksums: o.checksums,
          httpMetadata: o.httpMetadata,
          customMetadata: o.customMetadata,
          public_url: buildPublicUrl(env.PUBLIC_BASE_URL, o.key, url),
        }))
        return json({
          prefix: stripTrailingSlash(prefix),
          objects,
          prefixes: list.prefixes || [],
          truncated: !!list.truncated,
          cursor: list.cursor || null,
        })
      }

      // 3) 删除单个或多个对象：POST /api/delete-objects  { keys: ["a/b.png","c/d.txt"] }
      if (req.method === 'POST' && path === '/api/delete-objects') {
        const body = await readJson(req)
        const keys = Array.isArray(body?.keys) ? body.keys : []
        if (!keys.length) return json({ error: 'keys required' }, 400)

        // 并发删除
        const res = await pMap(keys, async k => {
          const key = normalizeKey(k)
          await env.ASSETS.delete(key)
          return key
        }, 32)
        return json({ ok: true, deleted: res.length })
      }

      // 4) 删除目录（前缀）：POST /api/delete-prefix { prefix: "content" }  可选 dryRun
      if (req.method === 'POST' && path === '/api/delete-prefix') {
        const body = await readJson(req)
        const raw = (body?.prefix ?? '').toString().trim()
        const dryRun = !!body?.dryRun
        const norm = normalizePrefix(raw)
        if (!norm) return json({ error: 'prefix required' }, 400)

        // 防止误删整个content目录
        if (/^content\/?$/.test(stripTrailingSlash(raw))) {
          return json({ error: 'Refused: prefix too broad, may delete entire content folder.' }, 400)
        }

        let deleted = 0, pages = 0, cursor
        do {
          const list = await env.ASSETS.list({ prefix: norm, cursor, limit: 1000 })
          const keys = list.objects.map(o => o.key)
          if (!dryRun && keys.length) {
            await pMap(keys, (k) => env.ASSETS.delete(k), 64)
          }
          deleted += keys.length
          pages++
          cursor = list.truncated ? list.cursor : undefined
        } while (cursor)

        // 尝试删除占位的目录对象 "prefix/"
        if (!dryRun) { try { await env.ASSETS.delete(norm) } catch {} }
        return json({ ok: true, prefix: stripTrailingSlash(norm), dryRun, deleted, pages })
      }

      // 5) 重命名（或移动）单个对象：POST /api/rename-object { fromKey, toKey, overwrite? }
      if (req.method === 'POST' && path === '/api/rename-object') {
        const body = await readJson(req)
        const fromKey = normalizeKey(body?.fromKey || '')
        const toKey = normalizeKey(body?.toKey || '')
        const overwrite = !!body?.overwrite
        if (!fromKey || !toKey) return json({ error: 'fromKey/toKey required' }, 400)

        const res = await renameObject(env, fromKey, toKey, overwrite)
        if (res.error) return json(res, res.code || 400)
        res.public_url = buildPublicUrl(env.PUBLIC_BASE_URL, toKey, url)
        return json(res)
      }

      // 6) 移动对象到另一个前缀：POST /api/move-object { fromKey, toPrefix, overwrite? }
      if (req.method === 'POST' && path === '/api/move-object') {
        const body = await readJson(req)
        const fromKey = normalizeKey(body?.fromKey || '')
        const toPrefix = normalizePrefix(body?.toPrefix || '')
        const overwrite = !!body?.overwrite
        if (!fromKey || !toPrefix) return json({ error: 'fromKey/toPrefix required' }, 400)

        const filename = fromKey.split('/').pop() || 'file'
        const toKey = toPrefix + filename
        const res = await renameObject(env, fromKey, toKey, overwrite)
        if (res.error) return json(res, res.code || 400)
        res.public_url = buildPublicUrl(env.PUBLIC_BASE_URL, toKey, url)
        return json(res)
      }

      // 7) 文件夹改名 / 批量移动前缀：POST /api/rename-prefix
      //    { fromPrefix:"content/a", toPrefix:"content/b", limit?:500, cursor?:null, overwrite?:false, dryRun?:false }
      //    返回 { moved, deleted, examined, truncated, cursor }，前端可用 cursor 继续下一页
      if (req.method === 'POST' && path === '/api/rename-prefix') {
        const body = await readJson(req)
        const fromPrefix = normalizePrefix(body?.fromPrefix || '')
        const toPrefix = normalizePrefix(body?.toPrefix || '')
        const limit = clampInt(body?.limit, 1, 1000, 500)
        const overwrite = !!body?.overwrite
        const dryRun = !!body?.dryRun
        const cursor = body?.cursor || undefined
        if (!fromPrefix || !toPrefix) return json({ error: 'fromPrefix/toPrefix required' }, 400)
        if (fromPrefix === toPrefix) return json({ error: 'from/to prefix identical' }, 400)

        const list = await env.ASSETS.list({ prefix: fromPrefix, limit, cursor })
        let moved = 0, deleted = 0, examined = 0

        // 逐个对象复制到新前缀（同名处理、dryRun）
        await pMap(list.objects, async (o) => {
          examined++
          const suffix = o.key.slice(fromPrefix.length) // 相对路径
          const toKey = toPrefix + suffix

          if (dryRun) { moved++; return } // 仅统计

          // 冲突处理
          if (!overwrite) {
            const head = await env.ASSETS.head(toKey)
            if (head) return // 跳过冲突的
          }

          const src = await env.ASSETS.get(o.key)
          if (!src) return
          await env.ASSETS.put(toKey, src.body, {
            httpMetadata: src.httpMetadata || {},
            customMetadata: src.customMetadata || {}
          })
          await env.ASSETS.delete(o.key)
          moved++; deleted++
        }, 24)

        const truncated = !!list.truncated
        const nextCursor = list.cursor || null

        // 最后尝试删掉 fromPrefix 占位对象
        if (!dryRun && !truncated) { try { await env.ASSETS.delete(fromPrefix) } catch {} }

        return json({
          ok: true,
          fromPrefix: stripTrailingSlash(fromPrefix),
          toPrefix: stripTrailingSlash(toPrefix),
          dryRun,
          overwrite,
          moved, deleted, examined,
          truncated,
          cursor: nextCursor
        })
      }

      // 8) 读取元信息：GET /api/head?key=xxx
      if (req.method === 'GET' && path === '/api/head') {
        const key = normalizeKey(url.searchParams.get('key') || '')
        if (!key) return json({ error: 'key required' }, 400)
        const head = await env.ASSETS.head(key)
        if (!head) return json({ error: 'not found', key }, 404)
        return json({
          key,
          size: head.size,
          httpMetadata: head.httpMetadata,
          customMetadata: head.customMetadata,
          public_url: buildPublicUrl(env.PUBLIC_BASE_URL, key, url)
        })
      }

      // 9) 公共读取（当 PUBLIC_BASE_URL 为空时，用这个作为公开访问URL：/o/<key>）
      if ((req.method === 'GET' || req.method === 'HEAD') && path.startsWith('/o/')) {
        const key = decodeURIComponent(path.slice(3)) // 去掉 "/o/"
        if (!key) return new Response('Bad Request', { status: 400 })
        const obj = await env.ASSETS.get(key)
        if (!obj) return new Response('Not Found', { status: 404 })

        const headers = new Headers()
        if (obj.httpMetadata) obj.writeHttpMetadata(headers)
        if (!headers.has('Cache-Control')) {
          headers.set('Cache-Control', 'public, max-age=31536000, immutable')
        }
        if (req.method === 'HEAD') {
          return new Response(null, { status: 200, headers })
        }
        return new Response(obj.body, { headers })
      }

      // 10) 清空整个桶 /api/clear-bucket
      if (req.method === 'POST' && path === '/api/clear-bucket') {
        const query = url.searchParams
        const token = query.get('token')
        const confirm = query.get('confirm')
        const dryRun = query.get('dryRun') === 'true'

        if (token !== env.MANAGER_TOKEN) {
          return json({ error: 'unauthorized: invalid token' }, 401)
        }
        if (confirm !== 'yes') {
          return json({
            error: 'confirmation required',
            hint: 'Add ?confirm=yes to actually delete all objects.'
          }, 400)
        }

        let deleted = 0, pages = 0, cursor
        do {
          const list = await env.ASSETS.list({ limit: 1000, cursor })
          const keys = list.objects.map(o => o.key)
          if (!dryRun && keys.length > 0) {
            await Promise.all(keys.map(k => env.ASSETS.delete(k)))
          }
          deleted += keys.length
          pages++
          cursor = list.truncated ? list.cursor : undefined
        } while (cursor)

        return json({
          ok: true,
          dryRun,
          deleted,
          pages,
          message: dryRun
            ? 'Dry run complete — no objects deleted.'
            : 'All objects deleted successfully.'
        })
      }

      // 11) 健康检查
      if (req.method === 'GET' && (path === '/' || path === '/health' || path === '/api/health')) {
        return json({ ok: true, service: 'r2-file-manager', time: new Date().toISOString() })
      }

      // 兜底
      return new Response('Not Found', { status: 404, headers: cors() })
    } catch (e) {
      return json({ error: 'internal', detail: String(e?.message || e) }, 500)
    }
  }
}

/* ===== 工具函数 ===== */

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',                    // 生产建议改为你的站点域
    'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type'
  }
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors() } })
}
function checkAuth(req, token) {
  if (!token) return true
  const h = req.headers.get('authorization') || req.headers.get('x-auth-token') || ''
  const got = h.startsWith('Bearer ') ? h.slice(7) : h
  return got && got === token
}
function clampInt(val, min, max, def) {
  const n = parseInt(val)
  if (!Number.isFinite(n)) return def
  return Math.max(min, Math.min(max, n))
}
function sanitizeName(name) {
  return String(name).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 180)
}
function normalizeKey(key) {
  const k = String(key).trim().replace(/^\/+|\/{2,}/g, '/')
  return k
}
function stripTrailingSlash(prefix) {
  return prefix.replace(/\/+$/, '')
}
function normalizePrefix(p) {
  if (p == null) return ''
  const s = stripTrailingSlash(normalizeKey(p))
  return s ? s + '/' : ''
}
function buildPublicUrl(base, key, url) {
  // 优先用环境变量；没有则自动使用当前域名下的 /o
  const prefix = (base && base.trim()) ? base.trim().replace(/\/+$/,'') : `${url.origin}/o`
  return `${prefix}/${key}`
}
function guessTypeFromName(name) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  if (['jpg','jpeg'].includes(ext)) return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  if (ext === 'gif') return 'image/gif'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'svg') return 'image/svg+xml'
  if (ext === 'mp4') return 'video/mp4'
  if (ext === 'webm') return 'video/webm'
  if (ext === 'mp3') return 'audio/mpeg'
  if (ext === 'wav') return 'audio/wav'
  if (ext === 'json') return 'application/json'
  if (ext === 'txt') return 'text/plain; charset=utf-8'
  return 'application/octet-stream'
}
async function readJson(req) {
  try { return await req.json() } catch { return {} }
}
async function renameObject(env, fromKey, toKey, overwrite) {
  if (!overwrite) {
    const head = await env.ASSETS.head(toKey)
    if (head) return { error: 'target exists', toKey, code: 409 }
  }
  const src = await env.ASSETS.get(fromKey)
  if (!src) return { error: 'source not found', fromKey, code: 404 }
  await env.ASSETS.put(toKey, src.body, {
    httpMetadata: src.httpMetadata || {},
    customMetadata: src.customMetadata || {}
  })
  await env.ASSETS.delete(fromKey)
  return { ok: true, fromKey, toKey }
}

/** 简易并发控制 */
async function pMap(arr, fn, concurrency = 16) {
  const ret = []; let i = 0
  const workers = Array(Math.min(concurrency, arr.length || 0)).fill(0).map(async () => {
    while (i < arr.length) {
      const idx = i++; ret[idx] = await fn(arr[idx], idx)
    }
  })
  await Promise.all(workers)
  return ret
}
