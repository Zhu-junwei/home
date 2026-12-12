# Waline 留言板后端（Cloudflare Workers + D1）

站点 `900198.xyz` 的留言板服务端，评论数据存在你自己的 Cloudflare D1 里。
代码在本仓库的 `waline/` 子目录，与主站（Vite 前端）互不干扰。

- 上游模板：<https://github.com/walinejs/cloudflare-starter>
- 关键依赖：`@waline/worker`（Worker 专用版本，不是 Node 版）
- Worker 名：`waline`，D1 绑定名：`DB`，库名：`waline`

## 首次部署（一次性，约 5 分钟）

在本目录（`waline/`）执行：

```bash
# 1. 登录 Cloudflare（会打开浏览器授权，本机需要交互终端）
npx wrangler login

# 2. 建 D1 数据库，把输出的 database_id 填进 wrangler.toml
npm run db:create
#   → 把这行 database_id = "..." 替换掉文件里的全 0 占位

# 3. 设置管理员签名密钥（至少 32 字符，务必单独存好，丢了要重设）
#    生成一个：node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run secret

# 4. 先跑数据库迁移，再发布 Worker（deploy 脚本已合成这两步）
npm run deploy
```

部署成功后：

1. 访问 `https://waline.900198.xyz/ui/register` 注册**第一个账号**——第一个注册的自动成为管理员，后台在 `/ui/`
2. 把 Worker 根地址（不带 `/ui/`）填进仓库根目录 `.env`：

   ```env
   VITE_WALINE_SERVER_URL = "https://waline.900198.xyz"
   ```

3. 重启本地 dev，或直接推送让站点重新部署

## 日常维护

| 要做的事              | 命令                                        |
| --------------------- | ------------------------------------------- |
| 改后端代码后重新发布  | `npm run deploy`                            |
| 本地调试（带本地 D1） | `npm run db:migrate:local` 后 `npm run dev` |
| 看线上日志            | `npx wrangler tail`                         |
| 改密钥                | `npm run secret`                            |
| 看后端有没有新版本    | `npm run update:check`                      |
| 查历史 base64 图片    | `npm run migrate:images`（只预览）           |
| 把历史图片迁到 R2     | `npm run migrate:images:apply`              |

## 留言配图（R2）

图片**不再**以 base64 塞进 D1 的评论正文，而是存 R2、评论里只留一条短链接
`https://waline.900198.xyz/img/<sha256>.<ext>`。

为什么改：一条 160KB 的图 base64 之后在 `comment` 字段里是 200KB 以上的纯文本，
一页 20 条、每条 2 张，`/api/comment` 单次响应最坏能到 6MB，移动端首屏直接被拖死，
D1 单行也有大小上限。

- **桶**：`waline-img`，绑定名 `IMG`（见 `wrangler.toml`）。建桶命令：
  `npx wrangler r2 bucket create waline-img`
- **上传**：`POST /img`，`multipart/form-data`，字段名 `file`，返回 `{ errno: 0, url }`
- **读取**：`GET /img/<sha256>.<ext>`，带 `Cache-Control: immutable` 与 ETag（支持 304）
- **限制**：单张 ≤ 1MB、一条留言 ≤ 4 张，只收 png / jpg / webp / gif；
  Content-Type 要和文件头对得上，改后缀塞脚本一律 415
- **防滥用**：上传口校验 `Origin` / `Referer` 必须落在 `SECURE_DOMAINS` 里。
  **换主域或加新部署域名（比如 Vercel 预览域名）时，记得同步 `wrangler.toml` 的
  `SECURE_DOMAINS`，否则那条域名下上传会 403。**
- **去重**：key 是图片内容的 sha256，同一张图重复上传只存一份
- **压缩在浏览器端做**：`src/components/Guestbook.vue` 里按 1600px 长边、逐级降质量，
  压不进 1MB 就报错让用户换图，不把几 MB 的原图怼到后端

历史数据迁移用 `npm run migrate:images:apply`：脚本会扫描 `comment LIKE '%data:image/%'`
的留言，逐张走 `/img` 上传（顺带验证上传链路），把正文里的 base64 换成 URL 再写回。
改库前原始正文会完整备份到 `backups/images-before-<时间>.json`，同目录还有生成的
`images-migration-<时间>.sql`，出问题照着回滚即可。脚本默认只预览，不加 `--apply` 不动数据。

本地调试时前端可以指到 `http://127.0.0.1:5199`（`VITE_WALINE_SERVER_URL` 临时改，别提交）。
`waline/.dev.vars` 里已预置一个随机生成的**仅本地用**密钥，不要当成线上 `JWT_TOKEN`。

## 注意事项

- **`SECURE_DOMAINS` 是精确匹配**，子域不会自动覆盖。`wrangler.toml` 里已经把 `900198.xyz`、`www.900198.xyz`、`waline.900198.xyz` 和本地调试地址都列上了。加新域名（比如以后换主域）记得同步这里，否则接口一律 403。
- **`JWT_TOKEN` 不能丢**：它是管理员登录的签名密钥，换了所有人登录态失效。写在 `wrangler.toml` 里会被提交到 git，所以只用 `npm run secret`（Secret）方式存。
- `routes` 里配了 `custom_domain = true`，部署时会自动把 `waline.900198.xyz` 绑到这个 Worker 并建好 DNS。只想先用 `*.workers.dev` 测试就把那一行注释掉。
- 依赖走官方源（`waline/.npmrc`），因为 npmmirror 镜像还没同步 `@waline/worker`，用镜像会 404。
- **表情为什么要在服务端改写**：客户端提交前会把 `:weibo_smile:` 换成 `<img class="wl-emoji" src="…">` 一整段 HTML，而服务端渲染 Markdown 用的是 markdown-it 且固定 `html: false`，标签会被转义成文字（留言里只剩 `&lt;img …&gt;`）。`index.js` 因此在写入前把这类标签还原成 `![:weibo_smile:](url)`，交给服务端正常渲染；`alt` 带冒号是为了让前端用 `img[alt^=":"]` 认出表情、按行内小图标缩放。`MARKDOWN_CONFIG` 改不动这个开关——`html: false` 写死在 spread 后面。
- **后台那条「新版本 @waline/vercel@x.y.z 已发布」是误报，可以忽略**：面板的判断逻辑是「服务端版本号 ≠ npm 上 `@waline/vercel` 最新版」，而 Vercel 线和 Worker 线版本号各走各的（Worker 线目前是 `0.1.0`，Vercel 线是 `1.43.x`），永远对不上。`index.js` 里已经把这条提示在后台样式里隐藏；真正该看的是 `npm run update:check` 输出的 `@waline/worker` 版本。哪天 Worker 线发了新版，改 `package.json` 的版本号后重新 `npm run deploy` 即可。
- **后台那条「Leancloud 即将停止对外服务」同样是误报**：`@waline/admin` 的渲染条件是 `user.type && (!user.storage || user.storage === "leancloud")`，Worker 线的登录用户没有 `storage` 字段，于是被当成 LeanCloud 用户。本项目的评论存在 D1（见上面的 `d1_databases`），和 LeanCloud 一点关系都没有。两条提示的容器都是 `.upgrade-tips`，`index.js` 靠链接区分（`faq.html` / `discussions/3370`）分别隐藏，不影响真正需要看的提示。
- 免费额度：D1 5 GB 存储 / 500 万行读取/天 / 10 万行写入/天，Workers 10 万请求/天；超额直接报错，不会产生费用。
