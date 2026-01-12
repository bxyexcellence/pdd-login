# 拼多多验证码发送脚本使用指南

## ⚠️ 重要提示

要成功发送验证码，你需要从浏览器开发者工具中获取以下关键参数：

### 1. screen_token（最重要）
这是反爬虫的核心 token，由 `AntiCrawler.messagePack()` 方法生成。
- **获取方式**: 在浏览器中打开登录页面，点击"发送验证码"时，在 Network 面板查看请求
- **位置**: 请求体中的 `screen_token` 字段
- **特点**: 每次请求都会变化，需要实时生成

### 2. c-kf header
这是一个加密的验证 header。
- **获取方式**: 从请求头中复制 `c-kf` 的值
- **位置**: Request Headers → `c-kf`
- **特点**: 可能会过期，需要定期更新

### 3. verifyauthtoken header
验证身份 token。
- **获取方式**: 从请求头中复制 `verifyauthtoken` 的值
- **位置**: Request Headers → `verifyauthtoken`
- **特点**: 可能需要从页面中提取

### 4. Cookie
需要有效的 Cookie 来维持会话。
- **获取方式**: 从浏览器中复制 Cookie 字符串
- **位置**: Request Headers → `Cookie`
- **重要 Cookie**:
  - `acid`: 会话 ID
  - `jrpl` / `njrpl`: 平台相关
  - `pdd_vds`: 验证相关
  - 其他 Cookie

## 📖 使用步骤

### 方法一：手动提取参数（推荐用于测试）

1. **打开浏览器开发者工具**
   - Chrome/Edge: `F12` 或 `Ctrl+Shift+I` (Windows) / `Cmd+Option+I` (Mac)
   - 切换到 `Network` (网络) 标签

2. **访问登录页面**
   - 打开 `https://mobile.yangkeduo.com/login.html`
   - 确保页面完全加载

3. **输入手机号并点击"发送验证码"**

4. **找到请求**
   - 在 Network 面板中找到 `code/request` 请求
   - 点击查看详情

5. **提取参数**
   - **Request Payload** (请求体):
     - 复制 `screen_token` 的值
     - 复制 `fingerprint` 的值（可选，脚本会自动生成）
   - **Request Headers** (请求头):
     - 复制 `c-kf` 的值
     - 复制 `verifyauthtoken` 的值
     - 复制 `Cookie` 的值

6. **运行脚本**
   ```bash
   python3 send_code.py
   ```
   
   当提示输入参数时，粘贴从浏览器中复制的值。

### 方法二：使用浏览器自动化（更稳定）

如果你需要自动化流程，建议使用 Selenium 或 Playwright 等浏览器自动化工具。

#### 使用 Selenium 的示例代码：

```python
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import time

def send_code_with_selenium(phone_number):
    # 初始化浏览器
    options = webdriver.ChromeOptions()
    options.add_argument('--disable-blink-features=AutomationControlled')
    driver = webdriver.Chrome(options=options)
    
    try:
        # 访问登录页面
        driver.get('https://mobile.yangkeduo.com/login.html')
        time.sleep(2)
        
        # 找到手机号输入框并输入
        phone_input = WebDriverWait(driver, 10).until(
            EC.presence_of_element_located((By.ID, "user-mobile"))
        )
        phone_input.clear()
        phone_input.send_keys(phone_number)
        
        # 找到发送验证码按钮并点击
        send_button = driver.find_element(By.ID, "code-button")
        send_button.click()
        
        print("✅ 验证码发送请求已提交")
        print("请检查手机短信")
        
        # 等待一段时间查看结果
        time.sleep(5)
        
    finally:
        driver.quit()

if __name__ == "__main__":
    phone = input("请输入手机号: ")
    send_code_with_selenium(phone)
```

## 🔧 安装依赖

```bash
pip install requests
```

如果使用方法二（Selenium），还需要：

```bash
pip install selenium
# 并下载对应的浏览器驱动
```

## 🐛 常见问题

### 1. 请求返回 403 或错误码
- **原因**: screen_token 无效或过期
- **解决**: 从浏览器中重新获取最新的 screen_token

### 2. 提示需要登录或认证
- **原因**: Cookie 过期或无效
- **解决**: 重新从浏览器中获取 Cookie

### 3. screen_token 如何生成？
screen_token 是通过 `AntiCrawler` 类的 `messagePack()` 方法生成的，涉及：
- 服务器时间同步
- 设备指纹收集
- 加密算法

完整实现需要逆向混淆代码中的相关逻辑。

### 4. 可以自动化获取这些参数吗？
理论上可以，但需要：
- 逆向 AntiCrawler 的生成逻辑
- 实现服务器时间同步
- 收集真实的设备指纹

这比较复杂，建议直接使用浏览器自动化工具。

## 📝 脚本参数说明

```python
sender.send_verification_code(
    mobile="13800138000",           # 手机号（必需）
    country_id=1,                   # 国家ID，1=中国（可选，默认1）
    tel_code=86,                    # 电话区号，86=中国（可选，默认86）
    screen_token="...",             # 反爬虫令牌（可选，不提供则使用默认）
    c_kf="...",                     # c-kf header（可选，不提供则使用默认）
    verify_auth_token="..."         # verifyauthtoken（可选，不提供则使用默认）
)
```

## 🎯 下一步

要完整实现自动发送验证码，你需要：

1. **实现 screen_token 生成逻辑**
   - 分析混淆代码中的 `AntiCrawler` 类
   - 实现 `getServerTime()` 调用
   - 实现 `messagePack()` 方法

2. **自动获取 Cookie**
   - 使用浏览器自动化工具自动登录获取 Cookie
   - 或者实现 Cookie 持久化存储

3. **处理验证码**
   - 集成短信接收服务（如果可用）
   - 或者手动输入验证码后自动登录

## 📚 相关文件

- `send_code.py` - 验证码发送脚本
- `analysis.md` - 代码分析文档
- `core-logic.js` - 核心逻辑提取

