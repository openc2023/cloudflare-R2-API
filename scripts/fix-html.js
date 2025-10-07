const fs = require('fs');
const path = require('path');

// 读取index.html内容
const publicDir = path.join(__dirname, '..', 'public');
const indexHtmlPath = path.join(publicDir, 'index.html');
const indexHtmlContent = fs.readFileSync(indexHtmlPath, 'utf8');

// 将HTML内容转换为base64编码
const base64Html = Buffer.from(indexHtmlContent).toString('base64');

// 读取worker.js内容
const workerPath = path.join(__dirname, '..', 'src', 'worker.js');
let workerContent = fs.readFileSync(workerPath, 'utf8');

// 移除现有的HTML内容相关代码
const htmlContentRegex = /\/\/ 静态HTML内容\s*const indexHtmlContent = `<!DOCTYPE html>[\s\S]*?`;/;
workerContent = workerContent.replace(htmlContentRegex, '');

// 在适当位置添加新的base64编码的HTML内容
const replacement = `// 静态HTML内容（base64编码）
const indexHtmlContent = Buffer.from('${base64Html}', 'base64').toString('utf8');`;

// 查找并替换为新的内容
const searchRegex = /\/\/ 提供API文档页面\s*if \(req.method === 'GET' && path === '\/'\) {\s*\/\/ 静态HTML内容\s*return new Response\(indexHtmlContent, {/;
workerContent = workerContent.replace(searchRegex, `// 提供API文档页面
    if (req.method === 'GET' && path === '/') {
${replacement}
    return new Response(indexHtmlContent, {`);

// 保存修改后的worker.js
fs.writeFileSync(workerPath, workerContent, 'utf8');
console.log('Fixed worker.js with base64 encoded HTML content');