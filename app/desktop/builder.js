// 电脑版安装包的配置。版本号由流水线传进来（VERSION），平时用 package.json 里的
module.exports = {
  appId: 'io.github.xiaoyuedev.chaodengye',
  productName: '潮灯夜',
  copyright: '潮灯夜 © XiaoYueDev',
  extraMetadata: process.env.VERSION ? {version: process.env.VERSION} : {},
  files: ['desktop/main.js', 'www/**', 'package.json'],
  directories: {output: 'dist', buildResources: 'build'},
  electronLanguages: ['zh-CN', 'zh_CN', 'en-US', 'en'],
  publish: null,
  win: {target: [{target: 'nsis', arch: ['x64']}], icon: 'build/icon.png', artifactName: 'chaodengye-${version}-windows-setup.${ext}'},
  nsis: {oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, installerLanguages: ['zh_CN'], language: '2052', shortcutName: '潮灯夜'},
  mac: {
    target: [{target: 'dmg', arch: ['arm64', 'x64']}], icon: 'build/icon.png', category: 'public.app-category.card-games', artifactName: 'chaodengye-${version}-mac-${arch}.${ext}',
    // 没有苹果开发者证书时用临时签名：能运行，但第一次打开要在系统设置里放行。有证书后把证书放进 CSC_LINK 即可
    ...(process.env.CSC_LINK ? {} : {identity: '-', hardenedRuntime: false, notarize: false})
  },
  dmg: {title: '潮灯夜 ${version}'}
};
