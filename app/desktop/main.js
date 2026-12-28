// 电脑版外壳：开一个窗口，用自带的 app:// 地址读安装包里的网页文件；拼写检查关掉，免得它去网上下词典
const {app, BrowserWindow, Menu, protocol, net, shell} = require('electron'), path = require('path'), {pathToFileURL} = require('url');
const WWW = path.join(__dirname, '../www'), HOME = 'app://game/index.html'; let win;
protocol.registerSchemesAsPrivileged([{scheme: 'app', privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true}}]);

function open() {
  win = new BrowserWindow({width: 1360, height: 860, minWidth: 380, minHeight: 640, show: false, backgroundColor: '#141a33', title: '潮灯夜',
    webPreferences: {contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'document-user-activation-required'}});
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(({url}) => { if (url.startsWith('https://')) shell.openExternal(url); return {action: 'deny'}; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('app', q => {
      const f = path.normalize(path.join(WWW, decodeURIComponent(new URL(q.url).pathname)));
      return f.startsWith(WWW + path.sep) ? net.fetch(pathToFileURL(f).toString()) : new Response('', {status: 403});
    });
    // 苹果电脑要留着菜单，退出、复制等快捷键才能用；Windows 不显示菜单栏
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{role: 'appMenu'}, {role: 'editMenu'}, {label: '显示', submenu: [{role: 'togglefullscreen', label: '全屏'}]}, {role: 'windowMenu'}]) : null);
    open();
    app.on('activate', () => { if (!win) open(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
