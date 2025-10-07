# Cloudflare Worker 图片上传 API

一个基于 Cloudflare Worker 的图片上传 API，支持将图片上传到 Cloudflare R2 存储并返回公开访问 URL。

## 项目特点

- 🚀 快速部署到 Cloudflare Worker
- 📤 支持文件上传到 Cloudflare R2 存储
- 🔄 完整的 CORS 支持
- 🔧 环境变量配置，避免硬编码敏感信息
- 📱 简单易用的前端调用接口

## 项目结构

```
mem-api/
├── src/             # 源代码目录
│   └── worker.js    # 主要的Worker脚本
├── public/          # 静态文件目录
│   ├── index.html   # API文档页面
│   └── test-upload.html # 测试上传页面
├── docs/            # 文档目录
│   ├── README.md    # 项目说明文档
│   └── GITHUB_UPLOAD_GUIDE.md # GitHub上传指南
├── config/          # 配置目录（保留用于未来扩展）
├── scripts/         # 脚本目录（保留用于未来扩展）
├── .env             # 环境变量文件
├── .env.example     # 环境变量示例文件
├── .gitignore       # Git忽略规则
├── package.json     # 项目依赖配置
├── package-lock.json # 依赖锁定文件
└── wrangler.toml    # Cloudflare Workers配置
```

## 快速开始

### 环境准备

1. 确保你有 [Node.js](https://nodejs.org/) 16+ 和 [npm](https://www.npmjs.com/) 环境
2. 安装 [Cloudflare Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)：
   ```bash
   npm install -g wrangler
   ```

### 克隆项目

```bash
# 进入项目目录
cd c:\laragon\www\cloudflarework\mem-api
```

### 3. 安装依赖

```bash
npm install
```

### 4. 配置环境变量

复制 `.env.example` 文件并重命名为 `.env`，然后填写必要的配置：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填写以下内容：

```env
# Cloudflare 账户ID
CLOUDFLARE_ACCOUNT_ID=你的Cloudflare账户ID

# R2 桶名称
R2_BUCKET_NAME=你的R2桶名称

# R2 公开读域名
PUBLIC_BASE_URL=你的R2公开读域名

# 兼容性日期
COMPATIBILITY_DATE=2024-06-01 # 建议使用当前日期的前一个月
```

### 5. 本地开发

启动本地开发服务器：

```bash
npm run dev
```

本地服务器将在 `http://127.0.0.1:8787` 启动。

### 6. 登录 Cloudflare

```bash
npx wrangler login
```

按照提示在浏览器中完成授权。

### 7. 部署到 Cloudflare

```bash
npm run deploy
```

部署成功后，会生成一个 `*.workers.dev` 的域名。

## API 使用说明

### API 文档页面

部署完成后，您可以通过访问 Worker 根路径（如 `https://your-worker-name.workers.dev/`）查看自动生成的 API 文档页面。该页面提供了所有 API 端点的详细说明、使用方法和代码示例，方便您快速集成和测试。

> 注意：文档页面内容会在部署前通过构建脚本嵌入到 Worker 中，确保在任何环境下都能正常访问。

### API 端点说明

#### 1. 上传接口：`POST /api/upload`

**功能**：上传单个文件到 R2 存储桶，并自动生成唯一的文件路径。

**请求参数**：
- 表单形式提交 `multipart/form-data`
- `file` (必填)：要上传的文件对象
- `prefix` (可选)：文件存储的前缀路径，默认 `content/default`

**返回值**：
```json
{
  "key": "存储在 R2 中的完整路径",
  "public_url": "可公开访问的文件链接"
}
```

**示例请求**：
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('prefix', 'content/my-folder');

fetch('/api/upload', {
  method: 'POST',
  body: formData,
  headers: {
    'Authorization': `Bearer ${token}` // 如果设置了 REQUIRE_TOKEN_FOR_UPLOAD=true
  }
}).then(res => res.json()).then(data => {
  console.log('上传成功:', data);
});
```

**安全说明**：默认情况下，上传接口不需要认证。如果需要限制上传，请在环境变量中设置 `REQUIRE_TOKEN_FOR_UPLOAD=true`，并确保请求携带正确的 `Authorization` 头。

**特殊处理**：
- 系统会自动清理 `prefix` 参数，去除前后多余的斜杠
- 如果 `prefix` 为空，将使用 `content` 作为默认目录
- 文件名会被安全处理，只保留字母、数字、点、下划线和连字符
- 系统会为每个文件生成唯一的 UUID 前缀，避免文件名冲突

#### 2. 列表接口：`GET /api/list`

**功能**：列出存储桶中指定前缀下的所有对象和子前缀。

**请求参数**：
- `prefix` (可选)：要列出的前缀路径，默认为空（列出所有）
- `cursor` (可选)：分页游标，用于继续列出下一页内容
- `limit` (可选)：每页返回的最大数量，默认 1000，最大 1000
- `delimiter` (可选)：用于分组前缀的分隔符，通常为 `/`

**返回值**：
```json
{
  "prefix": "当前列出的前缀",
  "objects": [
    {
      "key": "对象完整路径",
      "size": 大小(字节),
      "etag": "ETag值",
      "uploaded": "上传时间",
      "checksums": {},
      "httpMetadata": {},
      "customMetadata": {},
      "public_url": "可公开访问的文件链接"
    }
  ],
  "prefixes": ["content/folder1/", "content/folder2/"] /* 子前缀列表 */,
  "truncated": true/false /* 是否还有更多结果 */,
  "cursor": "下一页游标" /* 如果 truncated 为 true 则返回 */
}
```

#### 3. 删除多个对象：`POST /api/delete-objects`

**功能**：批量删除指定的多个对象。

**请求参数**：JSON 格式
- `keys` (必填)：要删除的对象完整路径数组

**返回值**：
```json
{
  "ok": true,
  "deleted": 删除成功的对象数量
}
```

**示例请求**：
```javascript
fetch('/api/delete-objects', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    keys: ["content/image1.jpg", "content/image2.png"]
  })
})
```

#### 4. 删除前缀（目录）：`POST /api/delete-prefix`

**功能**：删除指定前缀下的所有对象（相当于删除目录）。

**请求参数**：JSON 格式
- `prefix` (必填)：要删除的前缀路径
- `dryRun` (可选)：是否仅预览操作，不实际删除，默认 false

**返回值**：
```json
{
  "ok": true,
  "prefix": "被删除的前缀",
  "dryRun": 是否为预览模式,
  "deleted": 删除的对象数量,
  "pages": 处理的页数
}
```

**安全措施**：系统会拒绝删除 `content` 根目录，防止误删所有文件。

#### 5. 重命名单个对象：`POST /api/rename-object`

**功能**：重命名或移动单个对象到新位置。

**请求参数**：JSON 格式
- `fromKey` (必填)：原对象的完整路径
- `toKey` (必填)：新对象的完整路径
- `overwrite` (可选)：如果目标已存在是否覆盖，默认 false

**返回值**：
```json
{
  "ok": true,
  "fromKey": "原对象路径",
  "toKey": "新对象路径",
  "public_url": "新的公开访问链接"
}
```

**错误情况**：
- 如果目标已存在且未设置 overwrite，则返回 409 错误
- 如果原对象不存在，返回 404 错误

#### 6. 移动对象到前缀：`POST /api/move-object`

**功能**：将对象移动到指定前缀下，保持文件名不变。

**请求参数**：JSON 格式
- `fromKey` (必填)：原对象的完整路径
- `toPrefix` (必填)：目标前缀路径
- `overwrite` (可选)：如果目标已存在是否覆盖，默认 false

**返回值**：
```json
{
  "ok": true,
  "fromKey": "原对象路径",
  "toKey": "新对象路径",
  "public_url": "新的公开访问链接"
}
```

#### 7. 批量重命名前缀：`POST /api/rename-prefix`

**功能**：批量移动一个前缀下的所有对象到另一个前缀，可用于文件夹重命名或批量移动。

**请求参数**：JSON 格式
- `fromPrefix` (必填)：源前缀路径
- `toPrefix` (必填)：目标前缀路径
- `limit` (可选)：每页处理的对象数量，默认 500，最大 1000
- `cursor` (可选)：分页游标，用于继续处理下一页内容
- `overwrite` (可选)：是否覆盖已存在的目标对象，默认 false
- `dryRun` (可选)：是否仅预览操作，不实际移动，默认 false

**返回值**：
```json
{
  "ok": true,
  "fromPrefix": "源前缀",
  "toPrefix": "目标前缀",
  "dryRun": 是否为预览模式,
  "overwrite": 是否允许覆盖,
  "moved": 移动成功的对象数量,
  "deleted": 删除成功的原对象数量,
  "examined": 检查的对象数量,
  "truncated": 是否还有更多对象,
  "cursor": "下一页游标" /* 如果 truncated 为 true 则返回 */
}
```

**使用说明**：由于 R2 限制，一次请求只能处理有限数量的对象。如果返回 `truncated: true`，请使用返回的 `cursor` 再次调用此接口，直到所有对象处理完成。

#### 8. 获取对象元信息：`GET /api/head`

**功能**：获取单个对象的元信息，不下载文件内容。

**请求参数**：
- `key` (必填)：对象的完整路径

**返回值**：
```json
{
  "key": "对象完整路径",
  "size": 大小(字节),
  "httpMetadata": {"contentType": "文件类型" /* 等 HTTP 元数据 */},
  "customMetadata": {/* 自定义元数据 */},
  "public_url": "可公开访问的文件链接"
}
```

**错误情况**：如果对象不存在，返回 404 错误。

#### 9. 公共读取：`GET /o/<key>`

**功能**：直接访问存储在 R2 中的对象（无需认证）。

**路径参数**：
- `key`：对象的完整路径（URL 编码）

**返回值**：
- 成功：返回对象的内容和适当的 Content-Type 头
- 失败：返回 404 错误

**注意事项**：此接口默认允许匿名访问，请确保不会通过此接口泄露敏感信息。

#### 10. 清空存储桶：`POST /api/clear-bucket`

**功能**：删除存储桶中的所有对象（危险操作）。

**请求参数**：
- URL 查询参数：`?token=MANAGER_TOKEN&confirm=yes&dryRun=true`
  - `token` (必填)：管理令牌，必须与环境变量 `MANAGER_TOKEN` 匹配
  - `confirm` (必填)：必须设置为 "yes" 以确认操作
  - `dryRun` (可选)：是否仅预览操作，不实际删除，默认 false

**返回值**：
```json
{
  "ok": true,
  "dryRun": 是否为预览模式,
  "deleted": 删除的对象数量,
  "pages": 处理的页数,
  "message": "操作结果消息"
}
```

**安全警告**：此操作为高危操作，请谨慎使用。确保在生产环境中妥善保管 `MANAGER_TOKEN`。

#### 11. 健康检查：`GET /api/health`

**功能**：检查服务是否正常运行。

**返回值**：
```json
{
  "ok": true,
  "service": "r2-file-manager",
  "time": "当前时间"
}
```
}
```

## 配置说明

项目支持两种配置文件格式：

1. **wrangler.toml**（推荐）：支持从 `.env` 文件加载环境变量
2. **wrangler.jsonc**：支持环境变量占位符语法

### 主要配置项

- **account_id**: Cloudflare 账户 ID
- **r2_buckets**: R2 存储桶配置
- **vars.PUBLIC_BASE_URL**: R2 桶的公开读域名
- **compatibility_date**: Worker 兼容性日期

## 注意事项

1. **R2 桶配置**
   - 确保 R2 桶已正确配置公开访问权限
   - 建议为 R2 桶配置适当的 CORS 策略

2. **生产环境配置**
   - 生产环境建议配置自定义域名，而不是使用 `workers.dev` 域名
   - 建议将 CORS 中的 `Access-Control-Allow-Origin` 限制为特定域名

3. **安全建议**
   - 不要将 `.env` 文件提交到版本控制系统
   - 生产环境建议添加访问控制机制

## 测试工具

项目根目录下的 `test-upload.html` 提供了一个简单的上传测试页面，您可以使用它来测试 API 功能。

## 常见问题

### Q: 为什么上传后图片无法访问？

A: 请检查以下几点：
1. R2 桶是否已配置公开访问
2. PUBLIC_BASE_URL 是否正确配置
3. R2 桶的 CORS 策略是否允许您的域名访问

### Q: 如何获取 Cloudflare 账户 ID？

A: 登录 Cloudflare 控制台，在右下角可以看到您的账户 ID。

### Q: 如何创建 R2 桶？

A: 登录 Cloudflare 控制台，导航到 R2 页面，点击"创建桶"按钮按照提示操作。