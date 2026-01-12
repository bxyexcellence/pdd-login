# 拼多多验证码发送 - 自动化版本

## 🎯 无需手动提取参数

提供了三种自动化方案，都不需要手动从浏览器提取参数：

## 方案一：Puppeteer 全自动（推荐）

使用 Puppeteer 在真实浏览器环境中自动执行整个流程。

### 安装依赖

```bash
npm install
# 或
npm install puppeteer
```

### 运行

```bash
npm run send:auto
# 或
node send_code_auto.js
```

### 特点

- ✅ 完全自动化，无需手动操作
- ✅ 自动提取所有参数（screen_token、c-kf 等）
- ✅ 自动输入手机号
- ✅ 自动点击发送按钮
- ✅ 显示完整的请求和响应信息

### 工作原理

1. 启动无头浏览器（Puppeteer）
2. 访问拼多多登录页面
3. 自动输入手机号 `18214307694`
4. 监听网络请求，自动拦截验证码 API 调用
5. 获取服务器响应并显示结果

---

## 方案二：浏览器控制台脚本（最简单）

在浏览器控制台中直接运行脚本，调用拼多多的 JavaScript 函数。

### 使用步骤

1. **打开登录页面**
   ```
   https://mobile.yangkeduo.com/login.html
   ```

2. **打开开发者工具**
   - 按 `F12` 打开开发者工具
   - 切换到 `Console` 标签

3. **运行脚本**
   - 打开 `send_code_simple.js` 文件
   - 复制全部内容
   - 粘贴到浏览器控制台并回车

4. **发送验证码**
   ```javascript
   sendPDDCode('18214307694')
   // 或使用默认手机号
   sendPDDCode()
   ```

### 特点

- ✅ 最简单，无需安装任何依赖
- ✅ 直接调用拼多多页面中的函数
- ✅ 自动处理所有参数生成
- ✅ 实时看到执行过程

### 工作原理

1. 查找页面中的 Vue 组件实例
2. 调用组件的 `requestCaptcha()` 方法
3. 该方法会自动生成所有需要的参数（screen_token 等）
4. 发送验证码请求

---

## 方案三：直接操作 DOM（备用方案）

如果找不到 Vue 组件，脚本会自动切换到 DOM 操作模式。

### 特点

- ✅ 不依赖 Vue 组件
- ✅ 直接操作页面元素
- ✅ 自动触发事件

---

## 对比

| 方案 | 难度 | 依赖 | 自动化程度 | 推荐度 |
|------|------|------|-----------|--------|
| Puppeteer | 中等 | 需要安装 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| 浏览器脚本 | 简单 | 无需安装 | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| DOM 操作 | 简单 | 无需安装 | ⭐⭐⭐ | ⭐⭐⭐ |

---

## 快速开始

### 推荐：使用浏览器脚本版本（最简单，无依赖）

如果 Puppeteer 安装或运行有问题，**强烈推荐使用浏览器脚本版本**：

1. 打开 `https://mobile.yangkeduo.com/login.html`
2. 打开开发者工具（F12）→ Console
3. 复制 `send_code_simple.js` 的内容到控制台
4. 运行 `sendPDDCode('18214307694')`

**优点**：
- ✅ 无需安装 Puppeteer
- ✅ 无需下载 Chromium
- ✅ 更稳定可靠
- ✅ 可以实时看到执行过程

---

### 或：使用 Puppeteer（需要安装）

```bash
# 1. 安装依赖
npm install

# 如果遇到 "socket hang up" 错误，使用系统 Chrome:
export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# 2. 运行脚本
npm run send:auto
```

**如果 Puppeteer 有问题，请查看 [故障排除指南](README-troubleshooting.md)**

脚本会自动：
- 打开浏览器
- 访问登录页面
- 输入手机号
- 点击发送按钮
- 显示结果

### 或：使用浏览器脚本（更简单）

1. 打开 `https://mobile.yangkeduo.com/login.html`
2. 打开控制台（F12）
3. 复制 `send_code_simple.js` 的内容到控制台
4. 运行 `sendPDDCode()`

---

## 常见问题

### Q: Puppeteer 安装失败？

**A**: 尝试使用国内镜像：
```bash
npm config set puppeteer_download_host https://npm.taobao.org/mirrors
npm install puppeteer
```

或使用 Chromium：
```bash
PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true npm install puppeteer
```

### Q: 浏览器脚本找不到组件？

**A**: 
1. 确保页面已完全加载
2. 等待几秒后再运行脚本
3. 脚本会自动降级到 DOM 操作模式

### Q: 验证码发送失败？

**A**: 可能的原因：
- 手机号格式不正确
- 请求频率过高（需要等待）
- 网络问题
- 拼多多服务器限制

### Q: 想要修改手机号？

**A**: 

**Puppeteer 版本**：编辑 `send_code_auto.js`，修改：
```javascript
this.mobile = '你的手机号';
```

**浏览器脚本版本**：调用时传入：
```javascript
sendPDDCode('你的手机号')
```

---

## 技术说明

### 为什么需要自动化？

`screen_token` 等参数是通过混淆代码中的 `AntiCrawler` 类生成的，涉及：
- 服务器时间同步
- 设备指纹收集
- 加密算法

完整逆向这些逻辑比较复杂，所以在真实浏览器环境中执行是最可靠的方法。

### Puppeteer 的优势

- 真实浏览器环境，完全模拟用户操作
- 自动处理 Cookie、Session 等
- 可以拦截和查看网络请求
- 支持 headless 模式（后台运行）

### 浏览器脚本的优势

- 无需安装依赖
- 直接使用页面已有的代码
- 可以访问页面的所有变量和函数
- 实时调试

---

## 下一步

发送验证码成功后，你可能还需要：

1. **接收验证码**：手动查看短信或使用短信接收服务
2. **自动登录**：实现自动输入验证码并登录的功能
3. **保存 Cookie**：登录成功后保存 Cookie 以便后续使用

---

## 相关文件

- `send_code_auto.js` - Puppeteer 自动化脚本
- `send_code_simple.js` - 浏览器控制台脚本
- `send_code.js` - 手动参数版本（需要提取参数）
- `package.json` - 项目配置

