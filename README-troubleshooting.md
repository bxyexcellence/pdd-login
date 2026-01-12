# 故障排除指南

## ❌ 错误：socket hang up

### 问题描述
运行 `node send_code_auto.js` 时出现 "socket hang up" 或 "ECONNRESET" 错误。

### 可能原因
1. Puppeteer 下载 Chromium 时网络问题
2. 浏览器启动失败
3. 系统资源不足

### 解决方案

#### 方案一：使用系统已安装的 Chrome（推荐）

```bash
# macOS
export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
node send_code_auto.js

# Linux
export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
export PUPPETEER_EXECUTABLE_PATH="/usr/bin/google-chrome"
node send_code_auto.js

# 或使用 Chromium
export PUPPETEER_EXECUTABLE_PATH="/usr/bin/chromium"
node send_code_auto.js
```

#### 方案二：使用浏览器脚本版本（无需 Puppeteer）

如果 Puppeteer 一直有问题，可以使用浏览器脚本版本，无需安装任何依赖：

1. 打开 `https://mobile.yangkeduo.com/login.html`
2. 打开开发者工具（F12）→ Console
3. 复制 `send_code_simple.js` 的内容并粘贴到控制台
4. 运行 `sendPDDCode('18214307694')`

这是最简单的方案，不需要 Puppeteer！

#### 方案三：重新安装 Puppeteer

```bash
# 删除 node_modules 和 package-lock.json
rm -rf node_modules package-lock.json

# 使用国内镜像
npm config set puppeteer_download_host https://npm.taobao.org/mirrors

# 重新安装
npm install puppeteer

# 或跳过 Chromium 下载，使用系统 Chrome
PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true npm install puppeteer
```

#### 方案四：手动指定 Chrome 路径

编辑 `send_code_auto.js`，找到 `puppeteer.launch()` 部分，添加：

```javascript
browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', // macOS
    // executablePath: '/usr/bin/google-chrome', // Linux
    // ... 其他配置
});
```

---

## ❌ 错误：无法找到浏览器可执行文件

### 解决方案

1. **检查 Chrome 是否已安装**
   - macOS: `/Applications/Google Chrome.app`
   - Linux: `which google-chrome` 或 `which chromium`

2. **设置环境变量**
   ```bash
   export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
   ```

3. **或者在代码中指定路径**（见方案四）

---

## ❌ 错误：页面加载超时

### 解决方案

1. **检查网络连接**
   - 确保可以访问 `https://mobile.yangkeduo.com`

2. **增加超时时间**
   - 脚本中已设置为 60 秒，如果还不够可以继续增加

3. **使用浏览器脚本版本**
   - 在真实浏览器中运行，不会有超时问题

---

## ❌ 错误：找不到页面元素

### 问题描述
"无法找到手机号输入框" 或 "无法找到发送按钮"

### 可能原因
- 页面结构已变化
- 页面未完全加载

### 解决方案

1. **等待页面完全加载**
   - 脚本已自动等待，但如果网络慢可能需要增加等待时间

2. **手动检查页面结构**
   - 在浏览器中打开登录页面
   - 检查输入框和按钮的 ID 是否变化
   - 如果变化了，更新脚本中的选择器

3. **使用浏览器脚本版本**
   - 直接调用页面的 JavaScript 函数，不依赖 DOM 选择器

---

## ✅ 推荐的解决方案

如果遇到问题，**强烈推荐使用浏览器脚本版本**：

1. 无需安装 Puppeteer
2. 无需下载 Chromium
3. 无需配置浏览器路径
4. 在真实浏览器中运行，更稳定
5. 可以实时看到执行过程

**使用方法**：
1. 打开 `send_code_simple.js`
2. 复制全部内容
3. 在拼多多登录页面的控制台中粘贴并运行
4. 执行 `sendPDDCode('18214307694')`

---

## 📞 获取帮助

如果以上方案都无法解决，请提供：
1. 错误信息的完整内容
2. 操作系统版本（macOS/Linux/Windows）
3. Node.js 版本（`node --version`）
4. 是否已安装 Chrome/Chromium

