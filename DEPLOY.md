# 部署指南（人看的版本）

三种部署方式，按难度从低到高。**任何方式都不需要改代码，也不需要任何密钥。**

---

## 一、在线部署（推荐，一分钟出网址）

### Vercel

1. 打开 <https://vercel.com>，用 GitHub 账号登录
2. **Add New → Project**
3. 在列表里找到 `youanmi-christmas-voyage`，点 **Import**
4. 配置会自动读出来（仓库里带了 `vercel.json`）：框架 Vite、构建 `npm run build`、输出 `dist`
5. 点 **Deploy**，等一分多钟，拿到 `https://xxx.vercel.app` 这样的公开网址

### Netlify

1. 打开 <https://app.netlify.com>，GitHub 登录
2. **Add new site → Import an existing project** → 选这个仓库
3. 配置同样自动读取（`netlify.toml`），直接 Deploy

### Cloudflare Pages

1. <https://pages.cloudflare.com> → Create a project → 连接 GitHub
2. 构建命令 `npm run build`，输出目录 `dist`，Node 版本选 22

---

## 二、本机运行（看效果、自己录屏）

**第一步：装 Node.js**

到 <https://nodejs.org> 下载 **22 LTS**，一路下一步。
装完打开终端（Windows 是 PowerShell），输入 `node -v`，显示 `v22.x.x` 就对了。

> 必须 ≥ 20.19。低于这个版本 Vite 7 起不来。

**第二步：拿到代码**

```bash
git clone https://github.com/LJ-999/youanmi-christmas-voyage.git
cd youanmi-christmas-voyage
```

没有 git 也没关系，直接在 GitHub 页面点 **Code → Download ZIP**，解压。

> **Windows 用户注意**：解压路径不能有中文和空格。放到 `D:\youanmi` 这种位置最稳。

**第三步：安装并启动**

```bash
npm ci
npm run dev
```

终端会给出 `http://127.0.0.1:5173`，浏览器打开它。

---

## 三、只想构建静态文件

```bash
npm ci
npm run build
```

产物在 `dist/`，约 37MB。把这个目录整个丢到任意静态服务器（Nginx、OSS、COS、自己电脑上的 `npx serve dist`）就能访问。
**必须整个目录一起传**，`models/`、`splats/`、`helmet-video.mp4` 少一个就会缺模型或缺视频。

---

## 常见报错对照表

| 现象 | 原因 | 怎么办 |
| :--- | :--- | :--- |
| 「系统找不到指定的路径」「'ire' 不是内部或外部命令」 | 双击了旧离线包里的 `启动-Windows.bat`，那是 Mac 上生成的脚本，Windows 解码后命令被截断 | **别用那个 bat**。本仓库不含任何启动脚本，按上面第一或第二种方式部署 |
| 打开页面一片黑 / 白屏 | 直接双击了 `index.html`，`file://` 协议下 ES Module 被拦截 | 必须走 HTTP 服务：`npm run dev` 或部署到静态托管 |
| `npm ci` 报 `EBADENGINE` 或 Vite 启动失败 | Node 版本太低 | 装 Node 22 LTS，`node -v` 确认 ≥ 20.19 |
| 页面能开，但礼盒里没有模型、头盔视频黑屏 | 只传了 `index.html`，没传 `models/`、`splats/`、`helm-video` 等静态资源 | 发布**整个 `dist/` 目录** |
| 构架很慢，卡在 Installing dependencies | 仓库有 11MB 高斯泼溅模型和 4MB 视频，首次构建本来就慢 | 正常现象，等 1–3 分钟 |
| 部署到 `用户名.github.io/仓库名/` 后白屏 | 一般不会——`base` 已经是 `./` | 若仍白屏，检查是否用了旧版本代码 |

---

## 验收（重要）

部署完不要只看首页能不能打开。依次访问这三个地址，都应该是 200：

- `https://<你的域名>/`
- `https://<你的域名>/models/doll_bear_torch.glb`
- `https://<你的域名>/splats/woobles.spz`

首页 200 但素材 404 时，页面不会报错，只会安安静静地少一个模型——这种问题最难排查，所以务必测。
