# 幽安迷 · 圣诞深空号：源码与复现指南

> 上游项目原名 Artemis Christmas Spaceship，本项目在其基础上改名为「幽安迷号（Youanmi）」，并新增照片与音乐控制台、纪念日、导演演示、信纸与回忆卡编辑等交互。

## 来源与边界

- 上游：<https://github.com/gcz123123/artemis-christmas-spaceship>
- 默认分支：`main`（本次获取到的仓库快照）
- 技术栈：Three.js 0.180、SparkJS 2.4、高斯泼溅、原生 Web Audio API、Vite 7。
- 代码许可：仓库采用 MIT License。上游 README 另指出 `public/splats/woobles.spz` 示例模型来自 SparkJS 官方示例，权利归其原权利人；对外分发前应分别核对素材许可与来源。
- 运行需浏览器支持 WebGL2、Web Audio，建议启用硬件加速。项目在浏览器端渲染，无应用服务器或数据库。

## 获取与启动

```sh
npm ci
npm run dev
```

Vite 默认监听 `127.0.0.1:5173`。生产静态包用 `npm run build` 生成到 `dist/`，可部署在支持 SPA 静态文件托管的站点。模型与纹理均由 `public/` 和 `src/assets/` 提供；部署时必须一并发布这些静态资源。

发布到 GitHub 后，应从自己的仓库地址克隆；不要把上游地址当作本项目的发布目标。

## 目录职责

| 文件 | 职责 |
| --- | --- |
| `index.html` | 页面容器、HUD、操作按钮、照片和音乐中控台 DOM |
| `src/main.js` | 应用入口；创建 Three.js 渲染器/后期链，加载飞船与礼物场景，设置射线拾取、键盘命令、HUD、帧循环 |
| `src/ship.js` | 飞船总装配，组合船舱、树、后舱、装饰等模块 |
| `src/living-cabin.js`、`src/aft-cabin.js` | 前生活舱与后舱几何、灯光及对象构造 |
| `src/gifts.js` | 礼盒、玩偶/高斯模型、糖珠物理、粒子、礼盒开启与重置 |
| `src/hearts.js` | 爱心粒子池与动画 |
| `src/photos.js` | 本地照片整理为拍立得纹理，并控制照片卡片的漂浮、摆动和渐隐 |
| `src/splats.js`、`src/dolls.js` | SparkJS 高斯泼溅和 GLB 玩偶加载/显现 |
| `src/space.js`、`src/exterior.js`、`src/flight.js` | 地球/月球/星空、飞船外景、相机飞行与漫游 |
| `src/audio.js` | Web Audio 音效与内置程序合成圣诞旋律 |
| `src/engineering.js`、`src/festive-trim.js`、`src/deck-reflection.js` | 工程透视、装饰、地板反射等视觉效果 |
| `src/geometry.js`、`src/tree.js` | 通用几何/材质辅助和圣诞树交互 |
| `src/style.css` | 全屏场景、HUD、按钮及新增控制台/照片查看器样式 |
| `public/models/`、`public/splats/` | 玩偶 GLB 与 SparkJS SPZ 模型 |
| `src/assets/` | 地球、月球和云层纹理 |

## 交互数据流

1. `main.js` 通过 `makeShip()` 与 `makeGifts()` 创建场景。
2. 可交互对象通过 `target()` / `register()` 注册到 `pickData` 和 `pickables`；指针射线命中后由 `select()` 按对象类型分派。
3. 礼盒命中后 `openGift()` 调用 `giftFX.open()`；`gifts.js` 隐藏包装盒、启动礼物显现、糖珠爆散、Spark 粒子和爱心动画。
4. 糖珠射线命中由 `select()` 进入 `pop()`，再调用 `giftFX.popBead()`。糖珠、粒子与爱心都由 `giftFX.update()` 在主渲染循环更新。
5. 黑胶唱片机是场景拾取目标 `vinyl`；主程序切换飞船模型的播放状态并调用 `audio.setVinyl()`。原版旋律由 `audio.js` 使用 Web Audio API 合成，因此没有音乐文件可直接替换。

## 本分支新增逻辑

- 页面右上角「控制台」可展开/收起照片和音乐选择器。
- 照片选择后会在场景中制作成拍立得风格的 Three.js 纹理卡片；每次成功点击糖珠时，从未展示的照片中按添加顺序取第一张。照片从糖珠位置渐显、轻摆上升并渐隐，不打开全屏弹层。照片少于糖珠时，照片展示完后其余糖珠继续弹爱心。
- 糖珠本身仍播放原来的“啵”音效。照片查看器点关闭按钮或背景可收起。
- 音乐选择将本地音频文件载入循环播放的 `HTMLAudioElement`；黑胶仍通过原场景唱片机或现有界面播放/暂停。未选择自定义音乐时，继续使用内置合成旋律。
- 选择的照片/音频仅留在当前页面内存中；刷新页面需要重新选择。没有新增上传 API、远端存储或用户数据外传。
- 船名、纪念日、信纸与回忆卡文字保存在 `localStorage`（键名 `artemis-romance-settings-v1`，沿用上游命名，未做迁移以免丢失已保存设置）；旧值「阿尔忒弥斯」会在读取时自动替换为「幽安迷」。
- 导演演示（9:16 / 16:9）由 `main.js` 的时间轴驱动，按秒数依次触发拆礼盒、糖珠、照片卡与穿窗运镜；安全框切换只改变取景辅助线，不影响渲染尺寸。

## 复现注意事项

- 使用项目自带 `package-lock.json` 执行 `npm install`，不要删除锁文件或任意升级 Three.js / SparkJS，以免改变渲染与模型 API 行为。
- 关键资产路径区分大小写，部署产物需包含整个 `public/` 目录。
- 场景由 WebGL 实时生成；GPU、浏览器、视口尺寸和设备像素比会影响性能与截图细节。要做视觉 1:1 复现，需保持同一代码提交、依赖锁文件、模型/纹理文件、浏览器版本、分辨率、DPR、硬件加速及交互状态。
- 项目带有导演演示、工程模式和诊断查询参数；首次打开页面的相机位置/演示状态会影响画面。对照时统一从初始状态开始，不要把这些状态差异当成渲染缺陷。
