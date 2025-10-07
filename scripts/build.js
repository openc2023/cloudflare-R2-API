const fs = require('fs');
const path = require('path');

// 构建函数，用于处理静态文件
function build() {
  try {
    // 确保dist目录存在
    const distDir = path.join(__dirname, '..', 'dist');
    if (!fs.existsSync(distDir)) {
      fs.mkdirSync(distDir, { recursive: true });
    }

    // 复制public目录下的所有文件到dist目录
    const publicDir = path.join(__dirname, '..', 'public');
    if (fs.existsSync(publicDir)) {
      const files = fs.readdirSync(publicDir);
      files.forEach(file => {
        const srcPath = path.join(publicDir, file);
        const destPath = path.join(distDir, file);
        fs.copyFileSync(srcPath, destPath);
        console.log(`Copied ${file} to dist`);
      });
    }

    // 读取index.html内容，注入到worker.js中（作为字符串常量）
    const indexHtmlPath = path.join(publicDir, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
      const indexHtmlContent = fs.readFileSync(indexHtmlPath, 'utf8');
      const workerPath = path.join(__dirname, '..', 'src', 'worker.js');
      let workerContent = fs.readFileSync(workerPath, 'utf8');

      // 移除现有的默认HTML内容
      // 对HTML内容中的模板字符串语法进行转义
      const escapedHtmlContent = indexHtmlContent.slice(indexHtmlContent.indexOf('<!DOCTYPE html>') + 15)
        .replace(/`/g, '\\`') // 转义反引号
        .replace(/\${/g, '\\${'); // 转义模板字符串变量引用
      
      const replacement = `// 静态HTML内容
        const indexHtmlContent = \`<!DOCTYPE html>${escapedHtmlContent}\`;
        return new Response(indexHtmlContent, {`;
      workerContent = workerContent.replace(/\/\/ 在Cloudflare Workers环境中，静态文件需要通过R2或KV存储提供[\s\S]*?return new Response\(defaultHtml, {/, replacement);

      // 保存修改后的worker.js
      fs.writeFileSync(workerPath, workerContent, 'utf8');
      console.log('Updated worker.js with embedded index.html');
    }

    console.log('Build completed successfully!');
  } catch (error) {
    console.error('Build failed:', error);
    process.exit(1);
  }
}

// 执行构建
build();