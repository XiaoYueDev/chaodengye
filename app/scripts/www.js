// 把仓库根目录的网页版抄进 app/www，三个平台的安装包都从这里取。node scripts/www.js
const fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '../..'), out = path.resolve(__dirname, '../www');
if (fs.existsSync(path.join(root, 'js/online.js'))) { console.error('这里有联机代码。安装包只打单人版，请在 main 上打包。'); process.exit(1); }
fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out);
for (const f of ['index.html', 'style.css', 'js', 'art', 'font', 'music', 'voice', 'LICENSE', 'LICENSE-CONTENT']) fs.cpSync(path.join(root, f), path.join(out, f), {recursive: true});
console.log('已生成 app/www');
