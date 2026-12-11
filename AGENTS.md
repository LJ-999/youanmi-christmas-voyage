# AGENTS.md

给所有 AI Agent 的部署契约。读完这一页就能完成部署，不需要再猜。

## 这是什么

静态站点：Vite 7 + Three.js + SparkJS（3D 高斯泼溅）+ Web Audio。
**没有后端、没有数据库、没有环境变量、没有 API Key、没有登录。** 构建出来是一堆静态文件。

## 硬性要求

- **Node.js ≥ 20.19**（推荐 22.x）。用 18 或更低的版本，Vite 7 会直接启动失败。
- 用 **npm**，并且必须用 `npm ci`（仓库带 `package-lock.json`）。不要用 `npm install`，它会改写锁文件、升级 Three.js / SparkJS，导致渲染行为变化。
- 构建命令 `npm run build`，产物在 `dist/`，约 37MB。
- **必须整体发布 `dist/`**。`dist/models/`（6 个 .glb）、`dist/splats/woobles.spz`（11MB）、`dist/helmet-video.mp4` 缺任何一个都会 404，表现为模型不显示或头盔视频黑屏。
- **不要直接双击打开 `index.html`**。页面是 ES Module，`file://` 协议下模块和资源请求会被浏览器拦截，结果一定是白屏。必须通过 HTTP 服务访问。

## 三条可执行路径

**A. 静态托管（推荐，最省事）**

Vercel / Netlify / Cloudflare Pages 任选：

- 构建命令：`npm run build`
- 输出目录：`dist`
- 安装命令：`npm ci`
- 环境变量：无

仓库已内置 `vercel.json` 和 `netlify.toml`，导入仓库后直接 Deploy 即可，不用手填配置。

**B. 本机运行**

```bash
npm ci
npm run dev          # 然后访问 http://127.0.0.1:5173
```

**C. 只构建、自己托管**

```bash
npm ci && npm run build
npx serve dist -l 4173
```

## 已验证的环境事实

- `npm ci`：41 个包，约 20 秒
- `npm run build`：约 2 秒，无警告
- 产物 37MB，`dist/index.html`、`dist/models/*.glb`、`dist/splats/woobles.spz` 均返回 200
- `vite.config.js` 里 `base: './'`，所以部署到子路径（如 `用户名.github.io/仓库名/`）也不会白屏

## 禁止事项

- **不要执行任何 `.bat` / `.command` / `.sh` 启动脚本。** 本仓库不含任何启动脚本；如果你在压缩包里看到 `启动-Windows.bat`，那是旧版离线包，在 Windows 上必然报「系统找不到指定的路径」「'ire' 不是内部或外部命令」，直接忽略并改用上面的路径 A 或 B。
- 不要修改 `vite.config.js` 里的 `base` 值。
- 不要把 `dist/`、`node_modules/` 提交回仓库（`.gitignore` 已排除）。

## 部署完成后的验收

对部署地址执行，三个都必须是 200：

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<你的域名>/
curl -s -o /dev/null -w "%{http_code}\n" https://<你的域名>/models/doll_bear_torch.glb
curl -s -o /dev/null -w "%{http_code}\n" https://<你的域名>/splats/woobles.spz
```

只测首页返回 200 不算成功——静态站点首页很容易 200，但素材 404 时页面会静悄悄地少东西。
