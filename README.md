# 球面影集

一个本地/服务器都可以运行的球形照片墙网站。页面会自动读取 `img` 目录里的图片，并以 3D 球面形式缓慢旋转展示。点击图片后，目标图片会正常放大显示，其他图片会散开；关闭预览后恢复球面旋转。

## 功能

- 自动读取 `img` 目录中的图片
- 支持 `jpg`、`jpeg`、`png`、`webp`、`gif`
- 支持类似 `.png!ww7006` 这种网页保存下来的图片文件名
- 图片沿球面分布，支持鼠标或触摸自由拖动旋转
- 图片数量较少时会自动使用更清楚的布局，避免互相遮挡
- 点击图片可放大预览，预览图片不带旋转效果
- 支持桌面端和移动端

## 项目结构

```text
picture/
├─ img/                 # 图片目录，把图片放这里
├─ index.html           # 页面入口
├─ styles.css           # 页面样式
├─ script.js            # 3D 球面照片墙逻辑
├─ server.js            # 本地 Node.js 服务
├─ package.json         # 项目依赖和启动命令
├─ package-lock.json    # 依赖锁定文件
└─ README.md
```

## 环境要求

需要安装：

```text
Node.js
npm
```

建议使用 Node.js 18 或更高版本。

查看是否安装成功：

```bash
node -v
npm -v
```

## 本地运行

进入项目目录：

```powershell
cd D:\Learn\ai_test\picture
```

第一次运行前安装依赖：

```powershell
npm install
```

启动项目：

```powershell
npm start
```

看到类似下面的提示说明启动成功：

```text
Photo sphere running at http://localhost:5173
```

然后浏览器打开：

```text
http://localhost:5173
```

## 关闭项目

如果是在当前 PowerShell 窗口运行的，按：

```text
Ctrl + C
```

如果是后台运行的，可以执行：

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 5173 -State Listen).OwningProcess
```

确认是否关闭：

```powershell
Get-NetTCPConnection -LocalPort 5173 -State Listen
```

没有输出就表示已经关闭。

## 添加或更换图片

把图片放进：

```text
img/
```

然后刷新网页即可。

不需要手动修改代码，服务会自动读取 `img` 目录。

支持的图片格式：

```text
.jpg
.jpeg
.png
.webp
.gif
```

## 修改端口

默认端口是 `5173`。

如果想改成其他端口，例如 `8080`：

PowerShell：

```powershell
$env:PORT=8080
npm start
```

Linux/macOS：

```bash
PORT=8080 npm start
```

访问：

```text
http://localhost:8080
```

## 部署到服务器

推荐服务器环境：

```text
Ubuntu
Node.js 18+
Nginx
PM2
```

安装基础环境：

```bash
sudo apt update
sudo apt install -y nodejs npm nginx
sudo npm install -g pm2
```

上传项目到服务器，例如：

```text
/var/www/photo-sphere
```

进入项目目录：

```bash
cd /var/www/photo-sphere
```

安装正式依赖：

```bash
npm install --omit=dev
```

用 PM2 启动：

```bash
pm2 start server.js --name photo-sphere
pm2 save
```

此时可以先访问：

```text
http://服务器IP:5173
```

如果想用域名或 80 端口访问，可以配置 Nginx。

新建配置：

```bash
sudo nano /etc/nginx/sites-available/photo-sphere
```

写入：

```nginx
server {
    listen 80;
    server_name 你的域名或服务器IP;

    location / {
        proxy_pass http://127.0.0.1:5173;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

启用配置：

```bash
sudo ln -s /etc/nginx/sites-available/photo-sphere /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

之后访问：

```text
http://你的域名
```

## 常见问题

### 页面打不开

先确认服务是否启动：

```powershell
npm start
```

再确认访问地址是否正确：

```text
http://localhost:5173
```

### 图片没有显示

检查图片是否放在 `img` 目录下，并确认格式是否支持。

支持：

```text
jpg / jpeg / png / webp / gif
```

### 端口被占用

可以关闭占用 `5173` 的进程：

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 5173 -State Listen).OwningProcess
```

或者换一个端口运行：

```powershell
$env:PORT=8080
npm start
```

### 服务器更新图片后没变化

刷新网页即可。图片列表接口没有缓存，但图片文件本身可能会被浏览器短暂缓存。如果还是没变化，可以强制刷新：

```text
Ctrl + F5
```

## 开发说明

核心逻辑在：

```text
script.js
```

其中：

- `buildSphere()`：创建球面照片墙
- `photoSpherePositions()`：根据图片数量计算分布位置
- `visibleHemispherePositions()`：少量图片时的特殊布局
- `openSelection()`：点击图片后的放大和散开动画
- `closeSelection()`：关闭预览并恢复球面

服务端逻辑在：

```text
server.js
```

其中 `/api/images` 会读取 `img` 目录并返回图片列表。
