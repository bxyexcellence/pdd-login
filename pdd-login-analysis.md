# 拼多多登录和验证码发送完整分析

基于 `pdd-html.html` 和 `pdd-js/` 目录下的 JS 文件分析。

## 📋 目录

1. [发送验证码流程](#发送验证码流程)
2. [登录流程](#登录流程)
3. [API 端点](#api-端点)
4. [关键参数说明](#关键参数说明)
5. [反爬虫机制](#反爬虫机制)
6. [设备指纹收集](#设备指纹收集)
7. [完整示例代码](#完整示例代码)

---

## 发送验证码流程

### 1. 前置条件检查

```javascript
// 从 login.js 第 723-808 行提取
async requestCaptcha() {
    // 1. 检查是否正在提交（防止重复提交）
    if (this.isSubmit) return;
    
    // 2. 检查倒计时状态（不能在倒计时中）
    if (this.inCountDown) return Promise.reject();
    
    // 3. 验证手机号格式
    if (!this.checkPhoneNumber()) return Promise.reject();
    
    // 4. 检查国际区号（如果是国际登录）
    if (!this.checkInternationCode()) return Promise.reject();
}
```

**手机号验证规则**（第 416-422 行）：
- **国内登录**: 必须是11位数字，以1开头，正则：`/^1\d{10}$/`
- **国际登录**: 只需要有值即可

### 2. 获取反爬虫 Token

```javascript
// 第 748 行
const screen_token = await this.getAntiContent();
```

`getAntiContent()` 方法（第 1057-1081 行）：
```javascript
async getAntiContent() {
    // 1. 创建/获取 antiCrawler 实例（单例模式）
    const antiCrawler = await this.createAntiCrawler();
    
    // 2. 调用 messagePack() 生成 token
    return antiCrawler.messagePack();
}
```

### 3. 收集设备指纹

```javascript
// 第 751 行
this.fingerprintParam = I.A.getCombinedData(this.riskControlItems);
```

`riskControlItems` 在 `prepareClientData` 方法中初始化（第 934 行）：
```javascript
this.riskControlItems = [
    I.A.monitorOnTextarea(document.getElementById("user-mobile"), "mobile"),
    I.A.monitorOnButton(document.getElementById("code-button"), "sendSms"),
    I.A.monitorOnTextarea(document.getElementById("input-code"), "sms"),
    I.A.monitorOnButton(document.getElementById("submit-button"), "login")
];
```

### 4. 构建请求参数

```javascript
// 第 752-763 行
const params = {
    platform: JSON.stringify(this.fingerprintParam.platformType),
    fingerprint: JSON.stringify(this.fingerprintParam.baseData),
    touchevent: JSON.stringify(this.fingerprintParam.touchEvent),
    mobile: this.phoneNumber,
    screen_token: screen_token,
    country_id: this.countryData?.id || 1,
    tel_code: this.countryData?.tel_code || 86
};
```

### 5. 调用 API

```javascript
// 第 766 行
const response = await this.service.getCaptcha(params);
```

### 6. 处理响应

```javascript
// 第 768-781 行
if (response.need_call) {
    // 需要语音验证码
    this.toggleVoiceSMSDialog();
    return Promise.resolve();
} else {
    // 短信验证码发送成功
    this.getCode(); // 开始倒计时
    return Promise.resolve("发送成功");
}
```

**响应格式**：
```json
{
    "errorCode": 0,
    "need_call": false,        // true 表示需要语音验证码
    "mobile_des": "182****7694" // 脱敏手机号
}
```

**错误处理**（第 789-796 行）：
- 错误码 `40003`: 特殊处理，直接 reject
- 其他错误码: 返回错误信息

---

## 登录流程

### 1. 前置检查

```javascript
// 第 531 行
if (this.isLoging) return; // 防止重复登录
this.isLoging = true;
```

### 2. 获取反爬虫内容

```javascript
// 第 539 行
const antiContent = await this.getAntiContent();
```

### 3. 构建登录参数

```javascript
// 第 547-562 行
const params = {
    mobile: this.phoneNumber,
    code: this.verificationCode,
    anti_content: antiContent,
    add_cookie: true,
    support_enhance_type: qe.m$,  // 从配置中获取
    login_app_id: Me() ? 1043 : 155, // 环境判断
    country_id: this.countryData?.id,
    tel_code: this.countryData?.tel_code
};

// 如果是 login_auth 类型，添加额外参数
if (type === 'login_auth') {
    params.generate_ticket = true;
}
```

**环境判断**（第 96-98 行）：
```javascript
function Me() {
    return "m.hutaojie.com" === location.hostname || false;
}
```
- `m.hutaojie.com`: `login_app_id = 1043`
- 其他环境: `login_app_id = 155`

### 4. 调用登录 API

```javascript
// 第 563 行
const response = await this.service.login(params);
```

### 5. 处理登录成功

```javascript
// 第 251-271 行
onLoginSuccess(response) {
    const { uid, uin = '' } = response;
    
    if (this.isHtjEnv) {
        // htj 环境的 Cookie 设置
        setCookie('UID', uid, { maxAge: 86400000 });
        setCookie('UIN', uin, { 
            maxAge: 86400000, 
            SameSite: 'None', 
            Secure: true 
        });
    } else {
        // 其他环境的 Cookie 设置
        setCookie('UID', uid);
        setCookie('UIN', uin);
    }
    
    // 跳转到目标页面
    this.handleLoginSuccessRedirect(response);
}
```

### 6. 错误处理

代码中定义了多个错误码（第 99-109 行）：
```javascript
const ERROR_CODES = {
    NEED_VERIFY: 54002,           // 需要身份验证
    LOGIN_ERROR: 54003,            // 登录错误
    LOGIN_FAILED: 54004,           // 登录不成功
    ACCOUNT_FROZEN_ALERT: 43054,   // 账号冻结提示
    ACCOUNT_FROZEN: 54008,         // 账号已冻结
    NEED_OWNER_VERIFY: 54015,      // 需要验证所有者
    CAPTCHA_FAILED: 40003,         // 验证码发送失败
    GENERAL_ERROR: 43061           // 一般错误
};
```

**错误处理逻辑**（第 567-623 行）：
- **54002**: 跳转到 `psnl_verification.html`
- **54003**: 跳转到 `login_error.html`
- **54004**: 显示错误提示
- **43054**: 跳转到 `psnl_account_freeze_alert.html`
- **54008**: 显示解冻对话框
- **54015**: 跳转到 `login_verification_owner.html`

---

## API 端点

### 1. 发送验证码

**端点**: `/proxy/api/api/sigerus/mobile/code/request?pdduid=0`

**方法**: `POST`

**请求头**:
```
Content-Type: application/json;charset=UTF-8
Origin: https://mobile.yangkeduo.com
Referer: https://mobile.yangkeduo.com/login.html
User-Agent: Mozilla/5.0 ...
c-kf: [加密的验证密钥]
verifyauthtoken: [验证 token]
Cookie: [会话 Cookie]
```

**请求体**:
```json
{
    "platform": "4",
    "fingerprint": "{...}",      // 设备指纹 JSON 字符串
    "touchevent": "{}",          // 触摸事件 JSON 字符串
    "mobile": "13800138000",
    "screen_token": "...",       // 反爬虫令牌（关键）
    "country_id": 1,
    "tel_code": 86
}
```

### 2. 登录

**端点**: `/proxy/api/api/sigerus/mobile/login`（推测，实际需要在 Network 中确认）

**方法**: `POST`

**请求头**: 同发送验证码

**请求体**:
```json
{
    "mobile": "13800138000",
    "code": "123456",
    "anti_content": "...",       // 反爬虫内容（screen_token）
    "add_cookie": true,
    "support_enhance_type": "...",
    "login_app_id": 155,         // 或 1043
    "country_id": 1,
    "tel_code": 86,
    "generate_ticket": true      // 可选（login_auth 场景）
}
```

### 3. 获取服务器时间

**端点**: `/proxy/api/api/sigerus/mobile/serverTime`（推测）

**方法**: `GET`

**用途**: 用于同步服务器时间，生成 `screen_token` 时需要

---

## 关键参数说明

### screen_token / anti_content

**生成流程**：
1. 调用 `service.getServerTime()` 获取服务器时间
2. 创建 `AntiCrawler` 实例：`new AntiCrawler({ serverTime })`
3. 调用 `antiCrawler.messagePack()` 生成 token

**代码位置**：
- `createAntiCrawler()`: 第 1022-1055 行
- `getAntiContent()`: 第 1057-1081 行
- `AntiCrawler` 类: webpack 模块 `43016`

### fingerprint（设备指纹）

**结构**：
```javascript
{
    platformType: {
        // 平台类型信息
    },
    baseData: {
        innerHeight: 844,
        innerWidth: 390,
        devicePixelRatio: 3,
        // ... 更多设备信息
    },
    touchEvent: {
        // 触摸事件数据（监控用户交互）
    }
}
```

**收集方式**：
- 通过 `I.A.collectBaseData()` 收集基础数据（第 933 行）
- 通过 `I.A.monitorOnTextarea()` 和 `I.A.monitorOnButton()` 监控用户交互（第 934 行）

### platform

**值**: JSON 字符串化的平台类型
- 示例: `"4"`（移动端）

### touchevent

**值**: JSON 字符串化的触摸事件数据
- 监控用户在输入框和按钮上的交互行为
- 用于风控检测

---

## 反爬虫机制

### 1. AntiCrawler 类

**模块**: webpack 模块 ID `43016`

**初始化**（第 1038-1040 行）：
```javascript
const serverTime = await this.service.getServerTime();
this.antiCrawler = new P.default({ serverTime });
```

**生成 Token**（第 1069 行）：
```javascript
const screen_token = antiCrawler.messagePack();
```

### 2. 服务器时间同步

在创建 `AntiCrawler` 实例前，必须先获取服务器时间（第 1035 行）：
```javascript
const serverTime = await this.service.getServerTime();
```

### 3. 单例模式

`antiCrawler` 实例只创建一次，后续复用（第 1030-1033 行）：
```javascript
if (this.antiCrawler) {
    return this.antiCrawler;
}
```

---

## 设备指纹收集

### 1. 基础数据收集

在 `prepareClientData` 方法中（第 932 行）：
```javascript
I.A.collectBaseData();
```

收集的信息包括：
- 窗口尺寸（innerHeight, innerWidth）
- 设备像素比（devicePixelRatio）
- 时区偏移（timezoneOffset）
- Navigator 信息（userAgent, platform, language 等）

### 2. 用户交互监控

在 `prepareClientData` 方法中（第 934 行）：
```javascript
this.riskControlItems = [
    I.A.monitorOnTextarea(document.getElementById("user-mobile"), "mobile"),
    I.A.monitorOnButton(document.getElementById("code-button"), "sendSms"),
    I.A.monitorOnTextarea(document.getElementById("input-code"), "sms"),
    I.A.monitorOnButton(document.getElementById("submit-button"), "login")
];
```

监控元素：
- `user-mobile`: 手机号输入框
- `code-button`: 发送验证码按钮
- `input-code`: 验证码输入框
- `submit-button`: 登录按钮

### 3. 组合数据

在发送验证码时（第 751 行）：
```javascript
this.fingerprintParam = I.A.getCombinedData(this.riskControlItems);
```

---

## 完整示例代码

### JavaScript 伪代码

```javascript
// 1. 初始化服务
const service = new ApiService();

// 2. 发送验证码
async function sendVerificationCode(phoneNumber, countryData) {
    // 2.1 获取反爬虫 token
    const antiCrawler = await createAntiCrawler();
    const screen_token = antiCrawler.messagePack();
    
    // 2.2 收集设备指纹
    const fingerprintParam = collectFingerprint();
    
    // 2.3 构建请求参数
    const params = {
        platform: JSON.stringify(fingerprintParam.platformType),
        fingerprint: JSON.stringify(fingerprintParam.baseData),
        touchevent: JSON.stringify(fingerprintParam.touchEvent),
        mobile: phoneNumber,
        screen_token: screen_token,
        country_id: countryData?.id || 1,
        tel_code: countryData?.tel_code || 86
    };
    
    // 2.4 发送请求
    const response = await service.getCaptcha(params);
    
    return response;
}

// 3. 登录
async function login(phoneNumber, verificationCode, countryData) {
    // 3.1 获取反爬虫内容
    const antiCrawler = await createAntiCrawler();
    const anti_content = antiCrawler.messagePack();
    
    // 3.2 判断环境
    const isHtjEnv = location.hostname === "m.hutaojie.com";
    
    // 3.3 构建登录参数
    const params = {
        mobile: phoneNumber,
        code: verificationCode,
        anti_content: anti_content,
        add_cookie: true,
        support_enhance_type: "...", // 从配置获取
        login_app_id: isHtjEnv ? 1043 : 155,
        country_id: countryData?.id || 1,
        tel_code: countryData?.tel_code || 86
    };
    
    // 3.4 发送登录请求
    const response = await service.login(params);
    
    // 3.5 保存 Cookie
    if (response.uid) {
        setCookie('UID', response.uid);
        setCookie('UIN', response.uin || '');
    }
    
    return response;
}

// 4. 创建反爬虫实例
async function createAntiCrawler() {
    // 4.1 获取服务器时间
    const serverTime = await service.getServerTime();
    
    // 4.2 创建 AntiCrawler 实例
    const AntiCrawler = require('module_43016').default;
    return new AntiCrawler({ serverTime });
}
```

### Python 示例（基于实际 API）

```python
import requests
import json

class PDDLogin:
    def __init__(self):
        self.base_url = "https://mobile.yangkeduo.com"
        self.session = requests.Session()
        self.setup_headers()
    
    def setup_headers(self):
        self.session.headers.update({
            'Content-Type': 'application/json;charset=UTF-8',
            'Origin': 'https://mobile.yangkeduo.com',
            'Referer': 'https://mobile.yangkeduo.com/login.html',
            'User-Agent': 'Mozilla/5.0 ...',
        })
    
    def send_verification_code(self, mobile, screen_token, fingerprint, 
                               country_id=1, tel_code=86, c_kf=None, 
                               verify_auth_token=None):
        """发送验证码"""
        url = f"{self.base_url}/proxy/api/api/sigerus/mobile/code/request?pdduid=0"
        
        data = {
            "platform": "4",
            "fingerprint": json.dumps(fingerprint) if isinstance(fingerprint, dict) else fingerprint,
            "touchevent": "{}",
            "mobile": mobile,
            "screen_token": screen_token,
            "country_id": country_id,
            "tel_code": tel_code
        }
        
        headers = {}
        if c_kf:
            headers['c-kf'] = c_kf
        if verify_auth_token:
            headers['verifyauthtoken'] = verify_auth_token
        
        response = self.session.post(url, json=data, headers=headers)
        return response.json()
    
    def login(self, mobile, code, anti_content, country_id=1, tel_code=86,
              login_app_id=155, c_kf=None, verify_auth_token=None):
        """登录"""
        # 实际端点需要在 Network 中确认
        url = f"{self.base_url}/proxy/api/api/sigerus/mobile/login"
        
        data = {
            "mobile": mobile,
            "code": code,
            "anti_content": anti_content,
            "add_cookie": True,
            "support_enhance_type": "...",  # 需要从配置获取
            "login_app_id": login_app_id,
            "country_id": country_id,
            "tel_code": tel_code
        }
        
        headers = {}
        if c_kf:
            headers['c-kf'] = c_kf
        if verify_auth_token:
            headers['verifyauthtoken'] = verify_auth_token
        
        response = self.session.post(url, json=data, headers=headers)
        return response.json()
```

---

## ⚠️ 重要提示

### 1. screen_token 生成

`screen_token` 是通过混淆代码中的 `AntiCrawler` 类生成的，涉及复杂的加密逻辑。要完整实现自动化：

1. 需要逆向 `AntiCrawler` 类的实现（webpack 模块 43016）
2. 需要实现 `messagePack()` 方法的逻辑
3. 需要同步服务器时间

**临时方案**: 从浏览器开发者工具的 Network 面板中提取实时生成的 `screen_token`。

### 2. c-kf 和 verifyauthtoken

这两个 header 可能：
- 有时间相关的加密
- 需要从页面或 Cookie 中提取
- 可能会过期

**获取方式**: 从浏览器 Network 面板的请求头中复制。

### 3. Cookie 管理

登录成功后需要正确设置 Cookie：
- `UID`: 用户 ID
- `UIN`: 用户名（可能为空）

### 4. 设备指纹

设备指纹包含：
- 设备基础信息（屏幕尺寸、像素比等）
- 用户交互行为（输入、点击等）

要模拟真实请求，需要生成合理的设备指纹数据。

---

## 📝 总结

### 发送验证码步骤：

1. ✅ 验证手机号格式
2. ✅ 获取服务器时间
3. ✅ 创建 AntiCrawler 实例
4. ✅ 生成 screen_token
5. ✅ 收集设备指纹
6. ✅ 构建请求参数
7. ✅ 调用 getCaptcha API
8. ✅ 处理响应（判断是否需要语音验证码）

### 登录步骤：

1. ✅ 验证输入（手机号、验证码）
2. ✅ 获取服务器时间
3. ✅ 创建 AntiCrawler 实例
4. ✅ 生成 anti_content
5. ✅ 判断环境（htj 或其他）
6. ✅ 构建登录参数
7. ✅ 调用 login API
8. ✅ 保存 Cookie（UID, UIN）
9. ✅ 处理错误（各种错误码）
10. ✅ 跳转到目标页面

---

## 🔍 代码位置索引

| 功能 | 文件 | 行号 |
|------|------|------|
| requestCaptcha 方法 | login.js | 723-808 |
| login 方法 | login.js | 523-638 |
| getAntiContent 方法 | login.js | 1057-1081 |
| createAntiCrawler 方法 | login.js | 1022-1055 |
| checkPhoneNumber 方法 | login.js | 416-422 |
| onLoginSuccess 方法 | login.js | 251-271 |
| prepareClientData 方法 | login.js | 906-1011 |
| 错误码定义 | login.js | 99-109 |
| 错误处理逻辑 | login.js | 567-623 |

---

## 📚 相关文件

- `login.js` - 混淆后的登录逻辑代码
- `pdd-html.html` - 登录页面 HTML
- `core-logic.js` - 提取的核心逻辑（已清理）
- `analysis.md` - 代码分析文档
- `send_code.py` - Python 验证码发送脚本
- `USAGE.md` - 使用指南

