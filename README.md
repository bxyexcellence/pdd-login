# 拼多多登录验证码发送工具

基于实际 API 调用分析，提供多种方式发送拼多多验证码。

## 📁 文件说明

- `send_code.py` - 基础版本，需要手动输入参数
- `send_code_auto.py` - **推荐使用**，支持从 curl 命令自动提取参数
- `test_send_code.py` - 快速测试脚本，使用提供的 curl 参数
- `analysis.md` - 详细的代码分析文档
- `core-logic.js` - 提取的核心登录逻辑
- `USAGE.md` - 详细使用指南

## 🚀 快速开始

### 方法一：使用自动提取脚本（推荐）

1. **从浏览器中获取 curl 命令**
   - 打开 `https://mobile.yangkeduo.com/login.html`
   - 打开开发者工具（F12）→ Network 标签
   - 输入手机号，点击"发送验证码"
   - 在 Network 中找到 `code/request` 请求
   - 右键 → Copy → Copy as cURL

2. **运行脚本**
   ```bash
   python3 send_code_auto.py
   ```

3. **选择方式 1，粘贴 curl 命令**
   - 粘贴完整的 curl 命令
   - 输入 `END` 结束
   - 可选择是否替换手机号

### 方法二：直接测试（使用提供的参数）

```bash
python3 test_send_code.py 18214307694
```

⚠️ **注意**: 由于 `screen_token`、`c-kf` 和 `verifyauthtoken` 都是动态生成的，这个方法可能会失败。需要从浏览器中获取最新的值。

## 📋 前置要求

### 安装依赖

```bash
pip install requests
```

### 获取关键参数

要成功发送验证码，你需要以下参数（从浏览器 Network 面板获取）：

1. **screen_token** - 反爬虫令牌（最重要，动态生成）
2. **c-kf** - 验证 header（可能过期）
3. **verifyauthtoken** - 验证 token（可能过期）
4. **Cookie** - 会话 Cookie

## 🔍 如何获取最新参数

### 步骤详解

1. **打开浏览器开发者工具**
   ```
   Chrome/Edge: F12 或 Ctrl+Shift+I
   Mac: Cmd+Option+I
   ```

2. **切换到 Network 标签**

3. **访问登录页面并操作**
   ```
   https://mobile.yangkeduo.com/login.html
   → 输入手机号
   → 点击"发送验证码"
   ```

4. **复制请求**
   - 在 Network 中找到 `code/request` 或 `mobile/code/request`
   - 右键 → Copy → Copy as cURL (bash)

5. **使用脚本自动提取**
   ```bash
   python3 send_code_auto.py
   # 选择方式 1，粘贴 curl 命令
   ```

## 📊 API 分析

### 发送验证码接口

- **URL**: `https://mobile.yangkeduo.com/proxy/api/api/sigerus/mobile/code/request?pdduid=0`
- **Method**: POST
- **Content-Type**: application/json

**请求参数**:
```json
{
  "platform": "4",
  "fingerprint": "{...}",      // 设备指纹 JSON 字符串
  "touchevent": "{}",
  "mobile": "13800138000",
  "screen_token": "...",       // 反爬虫令牌（关键）
  "country_id": 1,
  "tel_code": 86
}
```

**关键 Headers**:
- `c-kf`: 验证密钥
- `verifyauthtoken`: 验证 token
- `Cookie`: 会话 Cookie

### 响应格式

**成功**:
```json
{
  "errorCode": 0,
  "need_call": false,          // true 表示需要语音验证码
  "mobile_des": "182****7694"  // 脱敏手机号
}
```

**失败**:
```json
{
  "errorCode": 40003,          // 或其他错误码
  "errorMsg": "错误信息"
}
```

## ⚠️ 重要提示

### screen_token 生成逻辑

`screen_token` 是通过 `AntiCrawler.messagePack()` 方法生成的，涉及：

1. **服务器时间同步**
   ```javascript
   const serverTime = await service.getServerTime();
   ```

2. **反爬虫实例创建**
   ```javascript
   const antiCrawler = new AntiCrawler({ serverTime });
   ```

3. **生成令牌**
   ```javascript
   const screen_token = antiCrawler.messagePack();
   ```

要完整实现自动化，需要逆向混淆代码中的 `AntiCrawler` 类。

### 为什么直接调用会失败？

1. **screen_token 过期** - 每次请求都会生成新的 token
2. **c-kf header 过期** - 可能是时间相关的加密值
3. **Cookie 无效** - 会话可能已过期
4. **设备指纹不匹配** - 浏览器环境和脚本环境不同

### 解决方案

**短期方案**:
- 使用浏览器自动化工具（Selenium/Playwright）
- 从浏览器中实时提取参数

**长期方案**:
- 逆向 `AntiCrawler` 的生成逻辑
- 实现服务器时间同步
- 模拟真实的设备指纹

## 🛠️ 使用浏览器自动化（推荐用于生产环境）

```python
from selenium import webdriver
from selenium.webdriver.common.by import By

def send_code_selenium(phone):
    driver = webdriver.Chrome()
    try:
        driver.get('https://mobile.yangkeduo.com/login.html')
        # 输入手机号
        phone_input = driver.find_element(By.ID, "user-mobile")
        phone_input.send_keys(phone)
        # 点击发送验证码
        send_btn = driver.find_element(By.ID, "code-button")
        send_btn.click()
        print("✅ 验证码已发送")
    finally:
        driver.quit()
```

## 📚 相关文档

- [详细使用指南](USAGE.md)
- [代码分析文档](analysis.md)
- [核心逻辑提取](core-logic.js)

## 🔧 错误排查

### 错误码 40003
- **原因**: 请求参数错误或 token 无效
- **解决**: 检查 `screen_token` 是否最新

### HTTP 403
- **原因**: 请求被拦截，可能是反爬虫机制
- **解决**: 确保使用最新的 headers 和 cookies

### HTTP 401
- **原因**: 未授权，Cookie 可能过期
- **解决**: 重新从浏览器获取 Cookie

## 📝 示例

### 示例 1: 使用 curl 命令

```bash
python3 send_code_auto.py
# 选择 1
# 粘贴 curl 命令
# 输入 END
```

### 示例 2: 手动输入参数

```bash
python3 send_code_auto.py
# 选择 2
# 依次输入：手机号、screen_token、c-kf、verifyauthtoken
```

### 示例 3: 命令行直接调用

```bash
python3 test_send_code.py 18214307694
```

## ⚖️ 免责声明

本工具仅用于学习和研究目的。请遵守拼多多的服务条款和相关法律法规。

## 📄 License

MIT

