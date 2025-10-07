# 将项目上传到 GitHub 指南

按照以下步骤将 `cloudflare-R2-API` 项目上传到 GitHub：

## 前提条件
- 确保已安装 Git：https://git-scm.com/downloads
- 确保已有 GitHub 账号：https://github.com/
- 确保项目中的敏感信息已被移除或替换为占位符

## 步骤 1：在 GitHub 上创建新仓库
1. 登录 GitHub
2. 点击右上角的 "+" 按钮，选择 "New repository"
3. 仓库名称填写为 `cloudflare-R2-API`
4. 选择仓库可见性（公开或私有）
5. 点击 "Create repository" 按钮

## 步骤 2：在本地初始化 Git 仓库并上传

### Windows 用户（PowerShell）
打开 PowerShell 并执行以下命令：

```powershell
# 进入项目目录
cd c:\laragon\www\cloudflarework\mem-api

# 初始化 Git 仓库
git init

# 添加所有文件到暂存区
git add .

# 提交更改
git commit -m "Initial commit"

# 关联到 GitHub 仓库（替换 YOUR_USERNAME 为你的 GitHub 用户名）
git remote add origin https://github.com/YOUR_USERNAME/cloudflare-R2-API.git

# 推送到 GitHub
git push -u origin master
```

### macOS/Linux 用户（终端）
打开终端并执行以下命令：

```bash
# 进入项目目录
cd /path/to/laragon/www/cloudflarework/mem-api

# 初始化 Git 仓库
git init

# 添加所有文件到暂存区
git add .

# 提交更改
git commit -m "Initial commit"

# 关联到 GitHub 仓库（替换 YOUR_USERNAME 为你的 GitHub 用户名）
git remote add origin https://github.com/YOUR_USERNAME/cloudflare-R2-API.git

# 推送到 GitHub
git push -u origin master
```

## 步骤 3：验证上传
1. 打开浏览器，访问你在 GitHub 上创建的仓库
2. 确认所有文件都已成功上传
3. 检查是否有敏感信息意外上传（如有，应立即删除并更新 .gitignore）

## 注意事项
- 不要将 `.env` 文件上传到 GitHub，该文件包含敏感配置
- 确保 `.gitignore` 文件包含了所有不需要上传的文件和目录
- 定期推送到 GitHub 以备份你的代码和更改

## 后续操作建议
- 为项目添加 README.md（已存在），详细说明项目功能和使用方法
- 考虑添加 LICENSE 文件，指定项目的开源协议
- 如果项目会被他人使用，提供清晰的安装和配置指南

上传成功后，你就可以通过 GitHub 管理、分享和协作开发这个项目了！