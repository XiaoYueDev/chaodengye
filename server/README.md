# 联机服务

一个 Node 程序，同时发游戏网页和管房间。规则（`js/engine.js`）只在服务器上跑，每名玩家只收到自己能看到的牌和身份。房间都在内存里，重启后没打完的局会丢；账号和战绩存在一个 SQLite 文件里。

## 本地试

```sh
cd server && npm ci && DATA_DIR=/tmp/chaodengye node index.js
```

打开 <http://127.0.0.1:8080>，首页会多出“和朋友联机”。开两个浏览器窗口就能自己和自己打。

| 环境变量 | 默认 | 作用 |
| --- | --- | --- |
| `PORT` | 8080 | 端口 |
| `HOST` | 127.0.0.1 | 监听地址。对外请放在 Caddy 或 Nginx 后面，由它们提供 https |
| `DATA_DIR` | 空 | 存账号和战绩的目录。不给就不开账号功能，联机照常能玩 |
| `MAX_ROOMS` | 40 | 最多同时开几个房间 |

## 约定

- 限时：出牌 30 秒，响应 15 秒，选角色 45 秒。连续两次超时转为托管。
- 困难档的电脑每步最多想 0.5 秒，按 10 毫秒一段让出来，不会卡住其他房间。
- 掉线 10 秒后由电脑接手，刷新或重连就能接回来。
- 在等候室里（包括一局刚打完时）掉线，位子留 60 秒。
- 所有真人都掉线时暂停，5 分钟没人回来就关房间。
- 聊天：同一房间的人在等人、选角色、对局、结算时都能发文字。一条最多 60 个字，10 秒内最多 5 条；服务器只在内存里留最近 60 条，房间关了就没了。选角色时座位没公开，消息里不带座位。出局的人照常能说，会标“已出局”。

## 账号和战绩

- 第一次进房间自动发一个游客号，凭证存在玩家的浏览器里。注册就是给游客号加上账号名和密码，编号和数据不变。
- 战绩、金币、成就只由服务器在对局结束时算（`js/career.js`），网页不能自己报。不满两名真人的局按电脑局算，金币减半。
- 掉线满 10 秒、由电脑打完的局：记场次和胜负，只给参与的金币。出局以后才离开的同样处理。没出局就离开的不记。
- 主页五块全公开：`GET /api/profile/编号`，不含账号名。
- 密码只存加盐的 scrypt 散列，凭证和找回码只存散列。登录 30 天不用就失效；改密码或重设后旧凭证全部作废。同一账号或同一来源连续输错 5 次，锁 15 分钟。
- 数据在 `chaodengye.db`（`server/store.js`，四张表：账号、凭证、战绩、钱包流水）。每天在旁边的 `backup/` 存一份，留 14 份。备份和数据在同一台机器上，怕硬盘坏就定期把 `backup/` 拷走。
- 需要 Node 22.16 以上（用它自带的 SQLite）。

测试：`node test/store.js`（存储和接口，不开浏览器）、`node test/account.js`（界面，要 playwright）。

## 装到服务器

需要一台有 Caddy 的 Linux 服务器，和一个指向它的域名。用 root 运行：

```sh
curl -fsSL https://raw.githubusercontent.com/XiaoYueDev/chaodengye/online/server/install.sh | bash -s -- 你的域名
```

它把所有东西放在 `/opt/chaodengye`，以低权限用户运行，在 Caddy 配置末尾追加一段。之后每 5 分钟查一次 `online` 分支，没人在玩时自动换成新版，起不来就退回旧版。

```sh
curl -s 127.0.0.1:18080/health           # 几个房间、几个人
journalctl -u chaodengye -n 50           # 运行记录
systemctl start chaodengye-update        # 马上更新
```

2027 年 1 月以前装的，服务没有存数据的地方，用 root 运行一次下面这条就有账号功能了（会重启服务，先确认没人在玩）：

```sh
mkdir -p /etc/systemd/system/chaodengye.service.d && printf '[Service]\nStateDirectory=chaodengye\nStateDirectoryMode=0700\n' > /etc/systemd/system/chaodengye.service.d/data.conf && systemctl daemon-reload && systemctl restart chaodengye && sleep 2 && curl -s 127.0.0.1:18080/health
```

看到 `"accounts":true` 就成了。数据在 `/var/lib/chaodengye`。

恢复备份：`systemctl stop chaodengye`，把 `backup/` 里那天的文件拷成 `/var/lib/chaodengye/chaodengye.db`（同名的 `-wal`、`-shm` 两个文件先挪走），`chown chaodengye: ` 一下，再 `systemctl start chaodengye`。

卸载（账号和战绩留在 `/var/lib/chaodengye`，不要了再自己删）：

```sh
systemctl disable --now chaodengye chaodengye-update.timer
rm -rf /opt/chaodengye /etc/systemd/system/chaodengye*; systemctl daemon-reload; userdel chaodengye
```

再把 Caddyfile 里“潮灯夜联机 开始”到“结束”那一段删掉，运行 `systemctl reload caddy`。
