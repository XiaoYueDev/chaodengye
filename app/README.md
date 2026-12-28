# 安装包

把根目录的网页版装进各平台的外壳，游戏代码只有一份。只打单人版：发现联机代码会直接停下。

| 平台 | 外壳 | 产物 |
| --- | --- | --- |
| Windows、苹果电脑 | Electron，见 `desktop/main.js`、`desktop/builder.js` | `.exe`、`.dmg` |
| 安卓 | Capacitor，见 `android/`、`capacitor.config.json` | `.apk` |

## 出一个新版本

推一个版本标签，剩下的由[流水线](../.github/workflows/package.yml)做：核对规则、打包、逐个装上开一局，全过了才发到 [Releases](https://github.com/XiaoYueDev/chaodengye/releases)。

```sh
git switch main && git pull
git tag v0.2.0 && git push origin v0.2.0
```

也可以在网页上[新建发布页](https://github.com/XiaoYueDev/chaodengye/releases/new)，填好标签直接发布，约十分钟后安装包会自动补上去。

版本号就是标签去掉 `v`，每段不超过 99，只能往上加。网页上别勾 Set as a pre-release，勾了就不会显示在仓库首页。

只想试着打包、不发布：在 Actions 页选“打安装包”，点 Run workflow。安装包在那次运行页面底部的 Artifacts 里，存 14 天。

## 安卓签名

手机只认同一把密钥签的更新。仓库的 Settings → Secrets and variables → Actions 里要有两项：

| 名字 | 内容 |
| --- | --- |
| `ANDROID_KEYSTORE_B64` | 密钥文件转成的 base64 文字，密钥别名为 `chaodengye` |
| `ANDROID_KEYSTORE_PASSWORD` | 密钥的密码 |

没设时也能打包，用的是每次不同的临时签名，文件名带 `test`。密钥丢了就再也出不了更新，要另外备份；不要提交进仓库。

应用的编号 `io.github.xiaoyuedev.chaodengye` 正式发布后也不能再改。

## 在自己电脑上试

需要 Node.js 24。

```sh
cd app && npm ci && node scripts/www.js
npx electron .                    # 直接打开电脑版
npx electron-builder --config desktop/builder.js --win        # 或 --mac，产物在 dist/
npx cap sync android && cd android && ./gradlew assembleRelease   # 需要 Java 21 和安卓 SDK
```
