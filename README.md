# 互动剧场 · 网页版互动剧编辑器

一个可以自己制作「分支剧情互动短剧」的完整项目：后台编辑剧情节点、上传视频素材、发布到服务端；观众在手机上像刷短视频一样选择剧集、播放、在剧情分支点做出选择。

## 功能

**编辑器（/studio.html）**
- 画布式节点编辑：剧情片段 / 分支选择 / 结局三种节点，连线即选项
- 双击画布空白处弹出类型菜单快速新建节点；右键或长按节点可删除
- 视频、图片素材上传到服务端，节点卡片内直接显示首帧预览
- 撤销 / 重做、自动布局、多结局统计、导入导出
- 属性面板可设置作品名、简介、作者、封面；一键「发布到后台」并生成独立播放链接

**后台管理（/admin.html）**
- 已发布剧集列表：封面、作者、节点数、点赞数、更新时间
- 编辑、播放、复制播放链接、下线；新建剧集

**观众前台（/ 与 /play.html）**
- 两列卡片流（封面、标题、作者、点赞），点击进入竖屏播放
- 竖屏 / 横屏自适应，按视频真实比例显示、无黑边；点击画面不出现控件
- 剧情播完才弹出「继续」或分支选项，选项浮在视频画面内部
- 右侧点赞 / 评论 / 分享，底部可拖动进度条（拖动时才显示时长）
- 上下滑动切换剧集；底部导航「首页 / 我的」，我的页含历史浏览与点赞记录

## 快速开始

需要 Node.js 18 及以上。

```bash
npm install
npm run dev
```

- 前台：http://localhost:5173/
- 后台：http://localhost:5173/admin.html
- 编辑器：http://localhost:5173/studio.html

`npm run dev` 会同时启动 Vite 前端（5173）和接口服务（3001），`/api`、`/uploads` 由 Vite 代理到接口服务。手机在同一局域网下访问 `http://电脑IP:5173/`。

## 生产部署

```bash
npm install
npm run build
npm run server
```

构建产物在 `dist/`，接口服务会自动托管它，访问 http://localhost:3001/ 即可；端口可用环境变量 `PORT` 修改。

## 服务器部署

仓库自带一键部署脚本（Ubuntu / Debian，需 root）：

```bash
curl -fsSL -o deploy.sh https://raw.githubusercontent.com/jiajia-qing/interactive-drama-editor/main/deploy.sh
sudo env ADMIN_PASSWORD='你的密码' DOMAIN='你的域名' EMAIL='你的邮箱' sh deploy.sh
```

脚本会安装 Node.js 20、拉取代码、构建、写入 systemd 自启服务、放行端口；提供 `DOMAIN` 时还会配置 nginx 并用 certbot 申请 HTTPS 证书（`EMAIL` 留空则只配 nginx，之后手动申请证书）。不提供 `DOMAIN` 时直接用 `http://服务器IP:3001/` 访问。

更新时重新执行同一条命令即可（脚本会 `git pull` 后重启服务）。

## 后台密码

设置环境变量 `ADMIN_PASSWORD` 后，后台与编辑器页面会先要求输入密码，发布、下线、上传、删除素材等写操作也需要密码；观众前台、播放、点赞、评论不受影响。不设置则保持免密（适合本地开发）。

```bash
ADMIN_PASSWORD=你的密码 PORT=3001 node server/index.js
```

部署到公网时请务必设置它，否则任何人都能编辑或下线剧集。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/projects` | 已发布剧集列表 |
| GET | `/api/projects/:id` | 单个剧集完整数据 |
| PUT | `/api/projects/:id` | 发布 / 更新剧集 |
| DELETE | `/api/projects/:id` | 下线剧集 |
| POST | `/api/projects/:id/like` | 点赞 |
| GET / POST | `/api/projects/:id/comments` | 评论列表 / 发表评论 |
| POST / GET / DELETE | `/api/media`、`/api/media/:filename` | 素材上传、列表、删除 |

## 目录结构

```
index.html / play.html / admin.html / studio.html   多页入口
src/
  App.tsx            编辑器主界面
  components/        画布、属性面板、素材库、大纲、预览、统计
  home.tsx           观众前台（卡片流 + 我的）
  play.tsx           竖屏播放页
  admin.tsx          后台管理
  server/            接口服务（server/index.js）
    data/            项目与评论数据（JSON，不入库）
    uploads/         上传的视频与图片（不入库）
```

## 数据说明

`server/data` 与 `server/uploads` 已在 `.gitignore` 中排除，克隆后为空，服务会自动创建目录。在编辑器里上传素材并「发布到后台」即可生成内容；这两处目录就是全部数据，备份它们即可迁移。

观众端的浏览历史与点赞记录保存在浏览器本地（localStorage）；点赞数与评论保存在服务端。
