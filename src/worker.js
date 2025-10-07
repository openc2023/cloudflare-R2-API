// R2 File Manager API 完整实现

// HTML 文档页面
const indexHtmlContent = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>R2 File Manager API</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://cdn.jsdelivr.net/npm/font-awesome@4.7.0/css/font-awesome.min.css" rel="stylesheet">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
        .container { max-width: 800px; margin: 0 auto; padding: 2rem; }
        .code-block { background-color: #f8f9fa; border-radius: 6px; padding: 1rem; overflow-x: auto; font-family: monospace; }
        .card { background-color: white; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); padding: 1.5rem; margin-bottom: 1.5rem; }
    </style>
</head>
<body class="bg-gray-50">
    <div class="container">
        <header class="mb-8 text-center">
            <h1 class="text-3xl font-bold text-gray-800 mb-2">R2 File Manager API</h1>
            <p class="text-gray-600">基于 Cloudflare Workers 和 R2 的文件管理解决方案</p>
        </header>

        <div class="card">
            <h2 class="text-xl font-semibold text-gray-800 mb-4">上传文件</h2>
            <form id="upload-form" class="space-y-4">
                <div>
                    <label for="file" class="block text-gray-700 font-medium mb-2">选择文件</label>
                    <input type="file" id="file" name="file" class="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
                </div>
                
                <div>
                    <label for="prefix" class="block text-gray-700 font-medium mb-2">文件前缀 (可选)</label>
                    <input type="text" id="prefix" name="prefix" class="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="例如：uploads/images">
                </div>
                
                <div>
                    <label for="token" class="block text-gray-700 font-medium mb-2">令牌 (可选)</label>
                    <input type="text" id="token" name="token" class="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="如果需要令牌认证">
                </div>
                
                <button type="submit" class="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors w-full">
                    <i class="fa fa-upload mr-2"></i>上传文件
                </button>
            </form>
            
            <div id="result" class="mt-6 p-4 border rounded-md hidden"></div>
        </div>

        <div class="card">
            <h2 class="text-xl font-semibold text-gray-800 mb-4">API 文档</h2>
            
            <div class="space-y-6">
                <div>
                    <h3 class="font-semibold text-lg mb-2">POST /api/upload</h3>
                    <p class="text-gray-700 mb-2">上传文件到 R2 存储桶</p>
                    <div class="code-block mb-2">
                        <pre>参数:
  - file: 要上传的文件 (必需)
  - prefix: 文件前缀路径 (可选)</pre>
                    </div>
                </div>
                
                <div>
                    <h3 class="font-semibold text-lg mb-2">GET /api/files/:filename</h3>
                    <p class="text-gray-700 mb-2">下载文件</p>
                </div>
                
                <div>
                    <h3 class="font-semibold text-lg mb-2">GET /api/files</h3>
                    <p class="text-gray-700 mb-2">列出所有文件 (需要管理员令牌)</p>
                </div>
            </div>
        </div>
    </div>

    <script>
        document.getElementById('upload-form').addEventListener('submit', function(e) {
            e.preventDefault();
            
            const fileInput = document.getElementById('file');
            const prefixInput = document.getElementById('prefix');
            const tokenInput = document.getElementById('token');
            const resultDiv = document.getElementById('result');
            
            if (!fileInput.files.length) {
                resultDiv.innerHTML = '<p class="text-red-600">请选择一个文件</p>';
                resultDiv.classList.remove('hidden', 'bg-green-50', 'border-green-200', 'bg-red-50', 'border-red-200');
                resultDiv.classList.add('bg-red-50', 'border-red-200');
                return;
            }
            
            const formData = new FormData();
            formData.append('file', fileInput.files[0]);
            formData.append('prefix', prefixInput.value);
            
            const headers = {};
            if (tokenInput.value) {
                headers['Authorization'] = 'Bearer ' + tokenInput.value;
            }
            
            // 显示加载状态
            resultDiv.innerHTML = '<p class="text-blue-600">正在上传...</p>';
            resultDiv.classList.remove('hidden', 'bg-green-50', 'border-green-200', 'bg-red-50', 'border-red-200');
            resultDiv.classList.add('bg-blue-50', 'border-blue-200');
            
            fetch('/api/upload', {
                method: 'POST',
                headers: headers,
                body: formData
            })
            .then(response => {
                if (!response.ok) {
                    throw new Error('HTTP error! status: ' + response.status);
                }
                return response.json();
            })
            .then(data => {
                // 显示成功消息
                resultDiv.innerHTML = '<p class="text-green-600">上传成功！</p><p>文件键: ' + data.key + '</p><p>公共 URL: <a href="' + data.public_url + '" target="_blank" class="text-blue-600 underline">' + data.public_url + '</a></p>';
                resultDiv.classList.remove('bg-blue-50', 'border-blue-200', 'bg-red-50', 'border-red-200');
                resultDiv.classList.add('bg-green-50', 'border-green-200');
            })
            .catch(error => {
                // 显示错误消息
                resultDiv.innerHTML = '<p class="text-red-600">上传失败: ' + error.message + '</p>';
                resultDiv.classList.remove('bg-blue-50', 'border-blue-200', 'bg-green-50', 'border-green-200');
                resultDiv.classList.add('bg-red-50', 'border-red-200');
            });
        });
    </script>
</body>
</html>
`;

// 生成唯一ID函数
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// 安全处理文件名
function sanitizeFilename(filename) {
  return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    const baseUrl = env.PUBLIC_BASE_URL || url.origin;

    // 提供API文档页面
    if (req.method === 'GET' && path === '/') {
      return new Response(indexHtmlContent, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8'
        }
      });
    }

    // 处理CORS预检请求
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400'
        }
      });
    }

    // 鉴权逻辑
    const requireTokenForUpload = env.REQUIRE_TOKEN_FOR_UPLOAD === 'true';
    const authHeader = req.headers.get('Authorization');
    let isAuthenticated = !requireTokenForUpload;
    let isManager = false;

    // 验证令牌
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      if (token === env.MANAGER_TOKEN) {
        isAuthenticated = true;
        isManager = true;
      } else if (token) {
        isAuthenticated = true; // 任何非空令牌都视为有效
      }
    }

    // 1. 文件上传接口
    if (req.method === 'POST' && path === '/api/upload') {
      if (!isAuthenticated) {
        return new Response(JSON.stringify({ success: false, error: '未授权' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 401
        });
      }

      try {
        const formData = await req.formData();
        const file = formData.get('file');
        let prefix = formData.get('prefix') || '';

        if (!file) {
          return new Response(JSON.stringify({ success: false, error: '未上传文件' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 400
          });
        }

        // 安全处理前缀
        prefix = prefix.trim().replace(/^\/|\/$/g, '');
        if (!prefix) {
          prefix = 'content';
        }

        // 构建安全的文件键
        const safeFilename = sanitizeFilename(file.name);
        const uuid = generateUUID();
        const key = prefix + '/' + uuid + '-' + safeFilename;

        // 上传到R2存储桶
        await env.ASSETS.put(key, file.stream(), {
          httpMetadata: {
            contentType: file.type || 'application/octet-stream'
          }
        });

        // 构建公共URL
        const publicUrl = baseUrl + '/o/' + encodeURIComponent(key);

        return new Response(JSON.stringify({
          success: true,
          key: key,
          public_url: publicUrl
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('上传失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 2. 高级列表接口
    if (req.method === 'GET' && path === '/api/list') {
      if (!isManager) {
        return new Response(JSON.stringify({ success: false, error: '需要管理员权限' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 403
        });
      }

      try {
        const prefix = url.searchParams.get('prefix') || '';
        const cursor = url.searchParams.get('cursor');
        const limit = parseInt(url.searchParams.get('limit') || '1000');
        const delimiter = url.searchParams.get('delimiter') || '/';

        const listOptions = {
          prefix: prefix,
          cursor: cursor,
          limit: Math.min(limit, 1000),
          delimiter: delimiter
        };

        const listing = await env.ASSETS.list(listOptions);

        // 为每个对象添加公共URL
        const objectsWithUrl = listing.objects.map(obj => ({
          ...obj,
          public_url: baseUrl + '/o/' + encodeURIComponent(obj.key)
        }));

        return new Response(JSON.stringify({
          success: true,
          prefix: prefix,
          objects: objectsWithUrl,
          prefixes: listing.delimitedPrefixes,
          truncated: listing.truncated,
          cursor: listing.cursor
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('列出文件失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 3. 批量删除对象接口
    if (req.method === 'POST' && path === '/api/delete-objects') {
      if (!isManager) {
        return new Response(JSON.stringify({ success: false, error: '需要管理员权限' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 403
        });
      }

      try {
        const body = await req.json();
        const keys = body.keys || [];

        if (!Array.isArray(keys) || keys.length === 0) {
          return new Response(JSON.stringify({ success: false, error: '请提供要删除的文件列表' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 400
          });
        }

        // 批量删除对象
        let deletedCount = 0;
        for (const key of keys) {
          try {
            await env.ASSETS.delete(key);
            deletedCount++;
          } catch (e) {
            console.error(`删除 ${key} 失败:`, e);
          }
        }

        return new Response(JSON.stringify({
          success: true,
          deleted: deletedCount
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('批量删除失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 4. 删除前缀（目录）接口
    if (req.method === 'POST' && path === '/api/delete-prefix') {
      if (!isManager) {
        return new Response(JSON.stringify({ success: false, error: '需要管理员权限' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 403
        });
      }

      try {
        const body = await req.json();
        const prefix = body.prefix;
        const dryRun = body.dryRun || false;

        if (!prefix) {
          return new Response(JSON.stringify({ success: false, error: '请提供要删除的前缀' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 400
          });
        }

        // 防止删除content根目录
        if (prefix === 'content') {
          return new Response(JSON.stringify({ success: false, error: '禁止删除content根目录' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 403
          });
        }

        let deletedCount = 0;
        let pageCount = 0;
        let cursor;

        // 分批删除前缀下的所有对象
        do {
          pageCount++;
          const listing = await env.ASSETS.list({
            prefix: prefix,
            cursor: cursor,
            limit: 1000
          });

          if (!dryRun) {
            for (const obj of listing.objects) {
              try {
                await env.ASSETS.delete(obj.key);
                deletedCount++;
              } catch (e) {
                console.error(`删除 ${obj.key} 失败:`, e);
              }
            }
          } else {
            deletedCount += listing.objects.length;
          }

          cursor = listing.cursor;
        } while (cursor);

        return new Response(JSON.stringify({
          success: true,
          prefix: prefix,
          dryRun: dryRun,
          deleted: deletedCount,
          pages: pageCount
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('删除前缀失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 5. 重命名单个对象接口
    if (req.method === 'POST' && path === '/api/rename-object') {
      if (!isManager) {
        return new Response(JSON.stringify({ success: false, error: '需要管理员权限' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 403
        });
      }

      try {
        const body = await req.json();
        const fromKey = body.fromKey;
        const toKey = body.toKey;
        const overwrite = body.overwrite || false;

        if (!fromKey || !toKey) {
          return new Response(JSON.stringify({ success: false, error: '请提供源对象和目标对象路径' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 400
          });
        }

        // 检查源对象是否存在
        const fromObject = await env.ASSETS.get(fromKey);
        if (!fromObject) {
          return new Response(JSON.stringify({ success: false, error: '源对象不存在' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 404
          });
        }

        // 检查目标对象是否存在
        if (!overwrite) {
          const toObject = await env.ASSETS.get(toKey);
          if (toObject) {
            return new Response(JSON.stringify({ success: false, error: '目标对象已存在' }), {
              headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
              },
              status: 409
            });
          }
        }

        // 复制对象
        await env.ASSETS.put(toKey, fromObject.body, {
          httpMetadata: fromObject.httpMetadata,
          customMetadata: fromObject.customMetadata
        });

        // 删除原对象
        await env.ASSETS.delete(fromKey);

        // 构建新的公共URL
        const publicUrl = baseUrl + '/o/' + encodeURIComponent(toKey);

        return new Response(JSON.stringify({
          success: true,
          fromKey: fromKey,
          toKey: toKey,
          public_url: publicUrl
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('重命名对象失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 6. 获取对象元信息接口
    if (req.method === 'GET' && path === '/api/head') {
      try {
        const key = url.searchParams.get('key');

        if (!key) {
          return new Response(JSON.stringify({ success: false, error: '请提供对象键' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 400
          });
        }

        const object = await env.ASSETS.head(key);

        if (!object) {
          return new Response(JSON.stringify({ success: false, error: '对象不存在' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 404
          });
        }

        // 构建公共URL
        const publicUrl = baseUrl + '/o/' + encodeURIComponent(key);

        return new Response(JSON.stringify({
          success: true,
          key: key,
          size: object.size,
          httpMetadata: object.httpMetadata,
          customMetadata: object.customMetadata,
          public_url: publicUrl
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('获取对象元信息失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 7. 公共读取接口
    if (req.method === 'GET' && path.startsWith('/o/')) {
      try {
        const key = decodeURIComponent(path.substring('/o/'.length));
        const object = await env.ASSETS.get(key);

        if (!object) {
          return new Response(JSON.stringify({ success: false, error: '文件不存在' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 404
          });
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        headers.set('Access-Control-Allow-Origin', '*');

        return new Response(object.body, {
          headers
        });
      } catch (error) {
        console.error('文件读取失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 8. 文件下载接口（保持向后兼容）
    if (req.method === 'GET' && path.startsWith('/api/files/')) {
      try {
        const key = decodeURIComponent(path.substring('/api/files/'.length));
        const object = await env.ASSETS.get(key);

        if (!object) {
          return new Response(JSON.stringify({ success: false, error: '文件不存在' }), {
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            status: 404
          });
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        headers.set('Access-Control-Allow-Origin', '*');

        return new Response(object.body, {
          headers
        });
      } catch (error) {
        console.error('下载失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 9. 列出文件接口（保持向后兼容）
    if (req.method === 'GET' && path === '/api/files') {
      if (!isManager) {
        return new Response(JSON.stringify({ success: false, error: '需要管理员权限' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 403
        });
      }

      try {
        const listing = await env.ASSETS.list();
        const files = listing.objects.map(obj => obj.key);

        return new Response(JSON.stringify({
          success: true,
          files: files
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('列出文件失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 10. 健康检查接口
    if (req.method === 'GET' && path === '/api/health') {
      try {
        return new Response(JSON.stringify({
          success: true,
          service: 'r2-file-manager',
          time: new Date().toISOString()
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        return new Response(JSON.stringify({ success: false, error: '服务不可用' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 503
        });
      }
    }

    // 11. 清空存储桶接口（高危操作）
    if (req.method === 'POST' && path === '/api/clear-bucket') {
      // 特殊验证：必须通过URL参数提供管理令牌
      const token = url.searchParams.get('token');
      const confirm = url.searchParams.get('confirm');
      const dryRun = url.searchParams.get('dryRun') === 'true';

      if (token !== env.MANAGER_TOKEN || confirm !== 'yes') {
        return new Response(JSON.stringify({ success: false, error: '未授权的操作' }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 403
        });
      }

      try {
        let deletedCount = 0;
        let pageCount = 0;
        let cursor;

        // 分批删除所有对象
        do {
          pageCount++;
          const listing = await env.ASSETS.list({
            cursor: cursor,
            limit: 1000
          });

          if (!dryRun) {
            for (const obj of listing.objects) {
              try {
                await env.ASSETS.delete(obj.key);
                deletedCount++;
              } catch (e) {
                console.error(`删除 ${obj.key} 失败:`, e);
              }
            }
          } else {
            deletedCount += listing.objects.length;
          }

          cursor = listing.cursor;
        } while (cursor);

        const message = dryRun 
          ? `预览模式：共检测到 ${deletedCount} 个对象` 
          : `已成功删除 ${deletedCount} 个对象`;

        return new Response(JSON.stringify({
          success: true,
          dryRun: dryRun,
          deleted: deletedCount,
          pages: pageCount,
          message: message
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (error) {
        console.error('清空存储桶失败:', error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          status: 500
        });
      }
    }

    // 404 响应
    return new Response(JSON.stringify({ success: false, error: '未找到接口' }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      status: 404
    });
  }
};
