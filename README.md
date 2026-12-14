# PARTY ROOM｜谁是卧底

手机优先的多人联机网页游戏，支持平民、卧底、白板三种身份。完整源码目前以 ZIP 放在仓库根目录，Render 构建时会先解压并启动 Node.js + Socket.IO 服务。

## 部署到 Render

1. 登录 https://dashboard.render.com/。
2. 选择 **New → Blueprint**。
3. 连接 GitHub 账号，选择仓库 `jzh62221/Repository-name`。
4. Render 会读取根目录 `render.yaml`。确认创建名为 `party-room-undercover` 的 Web Service。
5. 等待构建与部署成功，打开 Render 提供的 `https://*.onrender.com` 地址。
6. 创建游戏房间并用二维码邀请玩家。所有玩家可通过手机浏览器加入。

配置已指定新加坡区域、Node Web Service、`/health` 健康检查和单实例运行。游戏依赖 Socket.IO/WebSocket，不能部署为 Static Site。

## 重要说明

- 当前房间状态保存在服务进程内存中，必须保持单实例。服务重启、重新部署或免费实例休眠后，房间会清空。
- 免费实例可能在闲置后休眠，重新访问会有冷启动等待。长期稳定运行建议使用常驻实例。
- 本仓库目前为 Public（公开）。若不希望源码公开，可在 GitHub 仓库 Settings → Danger Zone 中改为 Private；仓库中不要提交密码、令牌或其他密钥。
