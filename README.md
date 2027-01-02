# 潮灯夜

国风身份局卡牌游戏，打开网页就能玩。每局发一个身份，只有掌灯人公开，其他人是敌是友，要看他们帮谁、打谁。

**[▶ 在线试玩（单人）](https://xiaoyuedev.github.io/chaodengye/)** · **[⬇ 下载安装包](https://github.com/XiaoYueDev/chaodengye/releases)**（Windows、苹果电脑、安卓） · [提一个角色设计](https://github.com/XiaoYueDev/chaodengye/issues/new?template=hero.yml) · [报告问题](https://github.com/XiaoYueDev/chaodengye/issues/new?template=bug.yml) · [共创指南](CONTRIBUTING.md)

![首页](docs/img/home.webp)

## 现在有什么

**对局**

- 八人局和五人局，电脑和手机浏览器都能玩。单人玩时，其他座位都由电脑扮演
- 电脑分普通和困难两档，都会从每个人的出牌猜身份，不偷看手牌和身份。困难档出牌前还会先试打几遍
- 可以接入大模型：填自己的接口地址、Key 和模型名，让它操纵任意座位，包括你自己的。[怎么用](#让大模型来打)
- 多人联机已经做好：1～8 名真人同局，空位由电脑补齐
- 每张牌、每个技能打了谁、各自怎么应对、结果如何，都在台面上逐人摆出来
- 错过了可以看事件回放，一步步重演；还有走势图，以及电脑每一步的决策依据（“电脑思路”，默认隐藏）

**内容**

- 61 名原创角色，每名都有自己的技能、立绘、来历和语音
- 38 种牌，一副牌堆 167 张
- 世界故事：九个地方的地图、来龙去脉和大事年表、牌的来处
- 两首歌，和一场跟着歌词一句一人播放的人物展览，点“全部角色”就能看到

| 对局：一张牌同时问七个人 | 事件回放 |
| --- | --- |
| ![对局画面](docs/img/game.webp) | ![事件回放](docs/img/replay.webp) |
| **全部角色** | **人物展览** |
| ![全部角色](docs/img/heroes.webp) | ![人物展览](docs/img/parade.webp) |

## 让大模型来打

单人版可以把任意几个座位交给大模型。点首页右上角的“大模型”，填三样东西，再选座位：

| 填什么 | 说明 |
| --- | --- |
| 接口地址 | 填到 `/v1` 就行，下面会显示实际请求的地址。支持 OpenAI 格式的对话接口，也支持 Anthropic 的，以及 jev 这类决策模型的 |
| Key | 只存在你的浏览器里，只发给它自己的接口地址。可以关掉“记住 Key” |
| 模型名 | 照服务商写的填 |

填完点“试一下接口”。点“添加模型”可以再存几个（最多 8 个），各有各的地址、Key 和模型名，让不同的模型坐在同一桌。对局中也能随时换座位、收回座位。

- 大模型只看得到它那个座位能看到的东西，不知道别人的手牌和身份。
- “思考”默认是“不思考”，直接回答，最快；也可以调到低、中、高。有的模型关不掉思考，点“试一下接口”会告诉你。
- 决策模型（jev 这类）不会对话，只从选项里挑，答得快，不写理由，“电脑思路”里能看到它对每个选项的把握。这类模型算账弱、把握偏低，所以游戏会把电脑的看法折成加减分并进去，它拿得很准时仍听它的。TypeSafe 官方的接口不让网页直接调用，可以用 OpenRouter：地址填 `https://openrouter.ai/api/v1`，模型名填 `typesafe/jev-1.16`。其他家的决策接口，把地址写全到 `/systemone` 或 `/decisions` 就认得。
- 觉得它打得不对，可以在“对局记录”里点“导出”，把它每一步看到的局面、选项和选择存成文件。文件里有所有人的手牌和身份，没有 Key。
- 它答得慢或答得不合规则，这一步由电脑代打；接口不通会停下来告诉你原因。
- 网页直接调用接口，要对方允许跨域才行。不允许的，换一家，或用自己的中转地址。
- 用本机的模型，要先让它允许这个网页来访问。例如 Ollama 要设置 `OLLAMA_ORIGINS`。
- 用的是你自己的额度。八人局里，一个座位一局大约问 40 次，每次约五千字。

## 和朋友联机

联机版跑在单独的服务器上，这里不提供入口，上面的试玩网页只有单人。玩法是这样：

1. 在联机版首页点“和朋友联机”，写上名字，创建房间。
2. 把六位房间号或邀请链接发给朋友。
3. 房主选人数和电脑难度，点“开始”，没坐满的位置由电脑补上。

![等人的房间](docs/img/room.webp)

出牌限时 30 秒，响应 15 秒，选角色 45 秒。掉线 10 秒后由电脑接手，刷新或重连就能接回来。想架设自己的服务器，看[联机服务说明](https://github.com/XiaoYueDev/chaodengye/blob/online/server/README.md)。

## 怎么算赢

| 身份 | 八人局 | 五人局 | 目标 |
| --- | --- | --- | --- |
| 掌灯人（公开） | 1 | 1 | 除掉所有熄灯客和独行者 |
| 护灯使 | 2 | 1 | 保护掌灯人，胜负与掌灯人相同 |
| 熄灯客 | 4 | 2 | 击倒掌灯人 |
| 独行者 | 1 | 1 | 先除掉其他所有人，最后击倒掌灯人 |

轮到你时，依次是开始、判定、摸牌、出牌、弃牌、结束六个阶段。完整规则和每张牌的说明，在游戏里的“玩法说明”和“全部牌面”。

## 一起做

不会写代码也能参与。

| 你想做的 | 从哪里开始 |
| --- | --- |
| 设计一名角色 | [填角色设计表](https://github.com/XiaoYueDev/chaodengye/issues/new?template=hero.yml)，写清楚技能就行，不用写代码 |
| 报告问题 | [填问题表](https://github.com/XiaoYueDev/chaodengye/issues/new?template=bug.yml)，附上截图和对局记录 |
| 提玩法、界面、故事建议 | [填建议表](https://github.com/XiaoYueDev/chaodengye/issues/new?template=idea.yml) |
| 改代码、把角色写进游戏 | 看[共创指南](CONTRIBUTING.md)，里面有一个可以直接照抄的角色例子 |

## 在本地运行

没有依赖，也不用构建。需要 Python 3 或任何一种静态服务器：

```sh
git clone https://github.com/XiaoYueDev/chaodengye.git
cd chaodengye
python3 -m http.server 8000
```

然后打开 <http://localhost:8000>。直接双击 `index.html` 也能玩，只是浏览器会拦住字体，字形和线上不一样。

改完跑测试（需要 Node.js）：

```sh
node test/rules.js        # 逐条核对规则和技能
node test/career.js       # 生涯：战绩、金币、成就、称号和存档的每条规则，再用电脑对局核对
node test/llm.js          # 大模型操纵座位：地址、报错、问答核对、不偷看，用假接口，不联网
node test/judge.js        # 决策模型操纵座位：请求格式、整局打完、不偷看，用假接口，不联网
node test/llm-ui.js       # 大模型的设置界面、交出和收回座位、接口出错时的提示，需要 playwright
node test/chain.js         # 结算链：踩中“弹”这类先于目标发动的技能单独写一行，结果不丢，需要 playwright
node test/touch.js        # 说明气泡的点按、长按和悬停，需要 playwright
node test/tag.js          # 攻击掌灯人后自动标“熄”，和它的开关，需要 playwright
node test/life.js         # 生涯页：记战绩、报收获、改名、称号、导出导入和恢复，七种屏幕上字不出格，需要 playwright
node test/pile.js         # 弃牌堆：张数、分类、先后次序、跟着更新，顶栏不挤，需要 playwright
node test/grand.js        # 限定技、觉醒技、使命技的全屏特效：字有没有出界、能不能点掉，需要 playwright
node test/sword.js        # 「至尊」的红线和飞剑：次序、命中、闪开、收场，对局有没有变慢，需要 playwright
node test/porridge.js     # 「胡笳」的粥碗和热气：次序、能传给谁、两种结局、收场，需要 playwright
node test/shield.js       # 「盾甲」的铜盾：立在谁跟前、谁打谁、打中和闪开、收场，需要 playwright
node test/hat.js          # 「晚云」「霜叶」的帽子：飞到谁那里、挡下和没挡下、额外出牌从哪里算、收场，需要 playwright
node test/drum.js         # 「千锋」的拨浪鼓：敲到谁、谁算摸牌、数对张数、收场，需要 playwright
node test/props.js        # 雷大筒的烟花、夏萤的萤火虫、白渡的木桨、常叙的红封，需要 playwright
node test/rope.js         # 「七星」的套索：套中、闪开、追第二根第三根、收场，需要 playwright
node test/sim.js 300 8    # 电脑自己打 300 局八人局，查报错和牌数
```

改了界面、音效或语音，要跑的测试不同，见[共创指南](CONTRIBUTING.md#跑测试)。

联机的代码目前在 [`online` 分支](https://github.com/XiaoYueDev/chaodengye/tree/online)，要先切过去，再启动带联机的版本：

```sh
git switch online
cd server && npm ci && node index.js    # 打开 http://127.0.0.1:8080
```

## 代码在哪

```mermaid
flowchart LR
  H["js/heroes.js<br>角色和技能"] --> E["js/engine.js<br>规则和普通档电脑"]
  T["js/think.js<br>困难档电脑"] <--> E
  E <--> U["js/ui.js<br>界面"]
  W["js/world.js<br>世界观和来历"] --> U
  A["js/art.js 和 art/<br>图片"] --> U
  S["js/sounds.js、js/audio.js<br>音效和音乐"] --> U
  V["js/speech.js、voice/<br>角色语音"] --> U
  P["js/show.js<br>人物展览"] --> U
  Y["js/why.js<br>电脑的决策依据"] --> U
```

| 位置 | 内容 |
| --- | --- |
| `js/engine.js` | 规则、牌、身份，以及普通档电脑怎么猜身份、怎么打。不碰界面，可以单独在 Node 里跑 |
| `js/think.js` | 困难档电脑：出牌前先试打几遍，挑结果最好的。看不到的牌和身份随机补上，不偷看 |
| `js/why.js` | 电脑的决策依据：每个决定有哪些选择、各值多少、为什么选这个。写进对局记录，点“电脑思路”查看 |
| `js/heroes.js` | 所有角色和技能，写法见[技能怎么写](docs/技能钩子.md) |
| `js/ui.js`、`style.css` | 界面，包括台面演示、事件回放和走势图 |
| `js/net.js`、`js/online.js` | 联机：谁能看到什么、建房和重连的界面。在 `online` 分支 |
| `js/account.js`、`server/store.js`、`server/api.js` | 联机账号：游客号、注册登录、主页，战绩存在服务器上。在 `online` 分支 |
| `server/` | 联机服务，规则在服务器上跑。在 `online` 分支，见[说明](https://github.com/XiaoYueDev/chaodengye/blob/online/server/README.md) |
| `js/world.js` | 世界观、地图和每名角色的来历 |
| `js/show.js` | 人物展览：每句歌词的时间、展示谁。还没做进游戏的人也写在这里，显示“待加入游戏” |
| `js/career.js` | 生涯：每局一条战绩，累计、金币、成就、称号和存档都从它算；评分的分值也在这里。不碰界面，单人版存在浏览器里 |
| `js/profile.js` | 生涯主页、成就墙、结算页上的收获，点进去才下载。只管画，数据由 `js/ui.js` 给 |
| `js/recap.js` | 对局回顾：打完后算评分、挑出全场高光、把记录剪成镜头，再给出自己的评分和全员数据。数据来自引擎的 `film`（流水账） |
| `js/art.js`、`js/assets.js`、`art/` | 取图、裁切和图片。`assets.js` 由脚本生成，不要手改 |
| `js/audio.js`、`js/sounds.js` | 播放、混音，以及每种音效的合成配方，以及对局里哪件事放哪声。`music/table.mp3` 是牌和操作的音效合集，没取到时用合成的；角色招牌声全是合成的。`music/fx.mp3` 是九名角色台面特效里道具的声音 |
| `js/mouse.js` | 电脑端的五套鼠标样式和点击水波，图案用的时候才画；样式变量 `--cd` 等在 `style.css` 末尾 |
| `js/battle.js` | 对局配乐：按剩余人数和交锋激烈程度换曲 |
| `music/` | 六首对局配乐（`harbor` `alley` `mist` `current` `shadows` `surge`）、音效合集 `table` 和 `fx`，和三首歌：主题曲《再借一年》（首页、世界故事），群像曲《同上灯楼》（选角色、角色介绍），结算曲《潮退后的早晨》（对局回顾，`dawn`）。哪一页放哪首在 `js/ui.js` 的 `TUNE` |
| `js/speech.js`、`js/lines.js`、`voice/` | 角色语音：什么时候说哪句、台词表、录音文件。`lines.js` 由脚本生成，不要手改 |
| `sw.js` | 把图片、脚本这类文件存在浏览器里，再次打开不用重新下载 |
| `test/` | 规则、自对局、音效、语音、界面五种测试；`online` 分支另有联机房间和联机界面两种 |
| `tools/` | 出图、压缩、合成语音和上线用的脚本，见[新角色接入流程](docs/新角色流程.md)。`fit.js` 重算电脑选将和选将建议用的强度表，加角色或改强度后跑一次 |
| `stamp.sh`、`build-font.sh` | 上线前给文件地址加指纹、按用到的字裁字体，由维护者跑 |
| `app/`、`.github/workflows/package.yml` | 单人版安装包（Windows、苹果电脑、安卓）的外壳和自动打包，见[说明](app/README.md) |
| `docs/` | [技能怎么写](docs/技能钩子.md)、[新角色接入流程](docs/新角色流程.md)，以及本页的截图 |

## 使用和授权

| 部分 | 许可证 | 别人可以做什么 |
| --- | --- | --- |
| 代码：`js/`（下一行列出的内容除外）、`server/`、`test/`、`tools/`、`style.css` 等 | [MIT](LICENSE) | 随意使用、修改、商用，保留版权声明即可 |
| 内容：`art/`、`voice/`、`music/`、`docs/img/`、`js/world.js` 里的文字，以及角色的名字、称号、台词、技能名和说明 | [CC BY-NC-SA 4.0](LICENSE-CONTENT) | 署名后可以转载、改编，不得商用，改编后要用同样的许可证 |
| 字体：`font/` | SIL OFL 1.1 | 见 `font/` 里的协议 |

- 署名写“潮灯夜”，并附上本仓库的链接。想商用内容部分，请先[开一个 issue](https://github.com/XiaoYueDev/chaodengye/issues/new?template=idea.yml) 问一声。
- 立绘、牌面和风景图由图像模型生成。角色语音由 AI 合成（小米 MiMo-V2.5-TTS）。两首歌由 AI 生成（HappyShrimp）。对局配乐和 `table.mp3` 里的音效由 GPT 设计制作。
- `fx.mp3` 里的特效音效由 GPT、Gemini、Muse Spark 三家制作，用到的公开素材都是 CC0，出处见 [docs/特效音效来源.md](docs/特效音效来源.md)。
- 字体裁自[霞鹜文楷](https://github.com/lxgw/LxgwWenKai)和[马善政楷书](https://github.com/googlefonts/mashanzheng)，均按 SIL OFL 1.1 使用。
