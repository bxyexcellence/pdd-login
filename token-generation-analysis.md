# screen_token 等参数生成方式分析

基于 `login.js` 代码分析的结果。

## 🔍 代码分析结果

### 1. screen_token 生成流程

从 `login.js` 中提取的关键代码：

```javascript
// 在 requestCaptcha 方法中 (第 748-757 行)
async requestCaptcha() {
    // ... 前置检查 ...
    
    // 获取 screen_token
    const screen_token = await this.getAntiContent();
    
    // 构建请求参数
    const params = {
        platform: JSON.stringify(this.fingerprintParam.platformType),
        fingerprint: JSON.stringify(this.fingerprintParam.baseData),
        touchevent: JSON.stringify(this.fingerprintParam.touchEvent),
        mobile: this.phoneNumber,
        screen_token: screen_token,  // 直接使用 getAntiContent() 的返回值
        country_id: this.countryData?.id,
        tel_code: this.countryData?.tel_code
    };
    
    // 发送请求
    await this.service.getCaptcha(params);
}
```

### 2. getAntiContent() 方法实现

```javascript
// 第 1057-1081 行
getAntiContent() {
    // 1. 创建/获取 antiCrawler 实例
    const antiCrawler = await this.createAntiCrawler();
    
    // 2. 调用 messagePack() 方法生成 token
    return antiCrawler.messagePack();
}
```

### 3. createAntiCrawler() 方法实现

```javascript
// 第 1022-1055 行
async createAntiCrawler() {
    // 如果已存在，直接返回（单例模式）
    if (this.antiCrawler) {
        return this.antiCrawler;
    }
    
    // 1. 获取服务器时间
    const serverTime = await this.service.getServerTime();
    
    // 2. 创建 AntiCrawler 实例
    // P = n(43016) - 这是 AntiCrawler 模块
    this.antiCrawler = new P.default({
        serverTime: serverTime
    });
    
    return this.antiCrawler;
}
```

### 4. 关键模块引用

从代码开头可以看到：
```javascript
// 第 52 行
, P = n(43016)  // AntiCrawler 模块

// 第 51 行
, k = n(68737)  // Service 模块

// 第 53 行
, I = n(32689)  // 指纹收集模块
```

### 5. service 初始化

```javascript
// 第 403-406 行
initServices() {
    this.$axiosHttp.interceptors.request.use(G.A);
    this.service = new k.A(this.$axiosHttp);
}
```

## 📊 完整生成流程图

```
用户点击"发送验证码"
    ↓
requestCaptcha()
    ↓
getAntiContent()
    ↓
createAntiCrawler()
    ├─ service.getServerTime()  ← 调用 API 获取服务器时间
    └─ new P.default({ serverTime })  ← 创建 AntiCrawler 实例
    ↓
antiCrawler.messagePack()  ← 生成 screen_token
    ↓
返回 screen_token
    ↓
构建请求参数并发送
```

## 🔑 关键发现

### 1. screen_token 就是 messagePack() 的返回值

**重要**: 在代码中，`screen_token` 直接等于 `getAntiContent()` 的返回值，而 `getAntiContent()` 返回的是 `antiCrawler.messagePack()`。

这意味着：
- `screen_token` = `antiCrawler.messagePack()` 的返回值
- 不是通过 `anti_content` 字段传递的，而是通过 `screen_token` 字段

### 2. 需要先获取服务器时间

```javascript
const serverTime = await this.service.getServerTime();
```

这可能是调用类似这样的 API：
- `GET /api/server/time`
- 或者类似的端点

### 3. AntiCrawler 类的实现在模块 43016 中

由于代码是 webpack 打包的，`AntiCrawler` 类的具体实现在模块 `n(43016)` 中，在这个文件中看不到具体实现。

## 💡 实现方案

### 方案一：从浏览器中提取（最简单）

由于 `AntiCrawler.messagePack()` 的具体实现被混淆和打包，最简单的方式是：

1. **在浏览器中执行**：
   ```javascript
   // 在浏览器控制台中执行
   // 需要等待页面加载完成后
   const antiCrawler = window.__someGlobalVariable?.antiCrawler;
   const screen_token = antiCrawler?.messagePack();
   ```

2. **或者拦截请求**：
   - 在浏览器 Network 面板中
   - 找到发送验证码的请求
   - 查看请求体中的 `screen_token`

### 方案二：逆向 AntiCrawler 模块

需要：
1. 找到模块 `43016` 的源码
2. 找到 `service.getServerTime()` 的 API 端点
3. 理解 `messagePack()` 的生成算法

### 方案三：使用浏览器自动化 + JavaScript 注入

```python
from selenium import webdriver
from selenium.webdriver.common.by import By

def get_screen_token_from_browser(driver):
    """从浏览器中获取 screen_token"""
    # 注入 JavaScript 来访问页面的 antiCrawler 实例
    script = """
    return new Promise((resolve) => {
        // 等待页面加载
        if (window.someGlobalAntiCrawler) {
            const token = window.someGlobalAntiCrawler.messagePack();
            resolve(token);
        } else {
            // 尝试从 Vue 组件实例中获取
            const app = document.querySelector('#app').__vue__;
            if (app && app.$store) {
                // 获取 store 中的组件实例
                // 这需要根据实际的 Vue 应用结构来调整
            }
            resolve(null);
        }
    });
    """
    return driver.execute_async_script(script)
```

## 🔍 查找 AntiCrawler 模块的方法

### 方法一：在浏览器中查找

1. 打开登录页面
2. 在控制台输入：
   ```javascript
   // 查找所有全局变量
   Object.keys(window).filter(k => k.toLowerCase().includes('anti'))
   
   // 或者查找所有模块
   // webpack 打包的代码通常在 window.__webpack_require__ 中
   ```

### 方法二：搜索源码文件

在浏览器中：
1. 打开 Sources 面板
2. 搜索 `messagePack` 或 `AntiCrawler`
3. 找到对应的源码文件

### 方法三：网络请求分析

查看浏览器 Network 面板中的请求：
1. 查找 `getServerTime` 相关的请求
2. 查看响应格式，了解服务器时间的数据结构

## 📝 推测的 API 端点

基于代码结构推测：

### 1. 获取服务器时间
```
GET /api/server/time
或
GET /proxy/api/api/server/time
```

响应可能是：
```json
{
    "time": 1234567890000,  // 时间戳（毫秒）
    "serverTime": 1234567890000
}
```

### 2. 发送验证码
```
POST /proxy/api/api/sigerus/mobile/code/request?pdduid=0
```

请求体：
```json
{
    "platform": "4",
    "fingerprint": "{...}",
    "touchevent": "{}",
    "mobile": "13800138000",
    "screen_token": "...",  // 关键：这就是 messagePack() 的返回值
    "country_id": 1,
    "tel_code": 86
}
```

## 🚀 下一步建议

1. **在浏览器中调试**：
   - 在 `getAntiContent()` 方法处打断点
   - 查看 `antiCrawler.messagePack()` 的返回值
   - 查看 `service.getServerTime()` 调用的 API 端点

2. **查找源码文件**：
   - 在浏览器 Sources 面板中搜索 `messagePack`
   - 找到 AntiCrawler 类的完整实现

3. **分析网络请求**：
   - 查看是否有 `getServerTime` 的请求
   - 分析请求和响应的格式

4. **使用浏览器自动化**：
   - 如果无法完全逆向，可以使用 Selenium 等工具
   - 在浏览器中执行 JavaScript 来获取 `screen_token`

## ⚠️ 注意事项

1. **模块编号是动态的**：`n(43016)` 中的 `43016` 是 webpack 的模块 ID，在不同版本中可能不同

2. **代码混淆**：即使找到源码，也可能被混淆，需要反混淆

3. **加密算法**：`messagePack()` 可能包含复杂的加密算法，需要深入分析

4. **服务器时间同步**：`screen_token` 的生成可能依赖服务器时间和客户端时间的差值

## 📚 相关代码位置

在 `login.js` 中的关键行号：
- 第 52 行：`P = n(43016)` - AntiCrawler 模块
- 第 51 行：`k = n(68737)` - Service 模块
- 第 53 行：`I = n(32689)` - 指纹收集模块
- 第 748 行：调用 `getAntiContent()` 获取 `screen_token`
- 第 757 行：使用 `screen_token` 作为请求参数
- 第 1022-1055 行：`createAntiCrawler()` 方法
- 第 1057-1081 行：`getAntiContent()` 方法
- 第 1035 行：调用 `service.getServerTime()`
- 第 1038 行：创建 `new P.default({ serverTime })`
- 第 1069 行：调用 `messagePack()` 方法

