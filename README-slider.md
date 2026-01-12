# 滑块验证解决方案使用指南

## 🎯 快速开始

### 方案一：手动完成（默认，无需配置）

直接运行即可，出现滑块时会等待你手动完成：

```bash
npm run login:complete
```

### 方案二：使用图鉴平台（推荐自动化）

1. **注册图鉴账号**：https://www.ttshitu.com/
2. **获取用户名和密码**
3. **设置环境变量或修改代码**：

```bash
# 方式一：环境变量
export TUJIAN_USERNAME="your_username"
export TUJIAN_PASSWORD="your_password"
export SLIDER_METHOD="tujian"
npm run login:complete

# 方式二：修改代码
# 在 pdd_login_complete.js 中修改：
const login = new PDDCompleteLogin({
    sliderMethod: 'tujian',
    tujianUsername: 'your_username',
    tujianPassword: 'your_password'
});
```

---

## 📋 支持的方案

### 1. manual（手动）- 默认 ✅

**配置**：
```javascript
sliderMethod: 'manual'
```

**优点**：100% 成功率，无需配置  
**缺点**：需要人工干预

### 2. tujian（图鉴）- 推荐 ⭐

**配置**：
```javascript
sliderMethod: 'tujian',
tujianUsername: 'your_username',
tujianPassword: 'your_password'
```

**优点**：
- 成功率高（90-95%）
- 国内服务，速度快
- 价格便宜（约 ¥1/次）

**安装**：
```bash
npm install axios form-data
```

### 3. 2captcha

**配置**：
```javascript
sliderMethod: '2captcha',
twoCaptchaKey: 'your_api_key'
```

**优点**：国际服务，成功率高  
**缺点**：需要付费，国内可能较慢

### 4. cv（Python + OpenCV）- 免费自动化 ⭐

**配置**：
```javascript
sliderMethod: 'cv'
```

**优点**：
- 完全免费
- 本地识别，速度快（<2秒）
- 无需第三方服务
- 基于OpenCV，识别准确

**缺点**：
- 需要安装Python和依赖
- 成功率中等（70-85%）
- 首次使用需要配置Python环境

**安装**：

1. **安装Python依赖**：
```bash
pip install -r requirements.txt
# 或手动安装
pip install opencv-python pillow numpy requests
```

2. **确保Python可用**：
```bash
python3 --version  # 或 python --version
```

3. **测试Python脚本**：
```bash
python3 slider_recognize.py
```

---

## 🔧 使用方法

### 方法一：环境变量（推荐）

```bash
# 设置滑块验证方法
export SLIDER_METHOD="tujian"  # 或 manual, 2captcha, cv

# 如果使用图鉴，设置账号
export TUJIAN_USERNAME="your_username"
export TUJIAN_PASSWORD="your_password"

# 运行
npm run login:complete
```

### 方法二：修改代码

编辑 `pdd_login_complete.js` 或创建新的脚本：

```javascript
const { PDDCompleteLogin } = require('./pdd_login_complete');

const login = new PDDCompleteLogin({
    sliderMethod: 'tujian',  // 选择方案
    tujianUsername: 'your_username',
    tujianPassword: 'your_password'
});

await login.login();
```

---

## 💡 最佳实践

### 混合方案（推荐）

优先自动识别，失败后自动降级到手动：

```javascript
const login = new PDDCompleteLogin({
    sliderMethod: 'tujian',  // 优先使用图鉴
    // 如果图鉴失败，会自动降级到手动模式
});
```

---

## 📊 方案对比

| 方案 | 成功率 | 成本 | 速度 | 推荐度 |
|------|--------|------|------|--------|
| manual | 100% | 免费 | 慢（需人工） | ⭐⭐⭐⭐⭐ |
| tujian | 90-95% | ¥1/次 | 快（1-3秒） | ⭐⭐⭐⭐⭐ |
| cv | 70-85% | 免费 | 快（<2秒） | ⭐⭐⭐⭐ |
| 2captcha | 90-95% | $0.002/次 | 中等（5-10秒） | ⭐⭐⭐ |

---

## ⚙️ 配置说明

### 环境变量

```bash
# 滑块验证方法
SLIDER_METHOD=manual|tujian|2captcha|cv

# 图鉴配置
TUJIAN_USERNAME=your_username
TUJIAN_PASSWORD=your_password

# 2Captcha 配置
TWO_CAPTCHA_KEY=your_api_key
```

---

## 🐛 故障排除

### 问题：图鉴识别失败

**原因**：
1. 账号余额不足
2. API Key 错误
3. 图片格式不支持

**解决**：
- 检查账号余额
- 验证用户名密码
- 查看图鉴返回的错误信息
- 会自动降级到手动模式

### 问题：滑动后验证失败

**原因**：
1. 滑动轨迹不够自然
2. 滑动距离计算错误

**解决**：
- 图鉴方案已优化滑动轨迹
- 如果经常失败，建议使用手动模式

### 问题：Python方案无法使用

**原因**：
1. Python未安装或不在PATH中
2. 缺少Python依赖包
3. Python脚本执行失败

**解决**：
- 确保Python 3已安装：`python3 --version`
- 安装依赖：`pip install -r requirements.txt`
- 检查Python脚本权限：`chmod +x slider_recognize.py`
- 查看详细错误信息

---

## 🐍 Python方案详细说明

### 快速开始

1. **安装Python依赖**：
```bash
pip install -r requirements.txt
# 或手动安装
pip install opencv-python pillow numpy requests
```

2. **配置使用Python方案**：
```bash
export SLIDER_METHOD="cv"
npm run login:complete
```

### 工作原理

1. Node.js获取滑块图片URL（背景图和滑块块）
2. 调用Python脚本 `slider_recognize.py`
3. Python使用OpenCV模板匹配算法识别缺口位置
4. 返回缺口x坐标（像素）
5. Node.js计算实际滑动距离（考虑图片缩放）
6. 使用改进的滑动轨迹模拟滑动

### Python脚本说明

- **文件**：`slider_recognize.py`
- **依赖**：opencv-python, pillow, numpy, requests
- **输入**：JSON格式参数（bg_url, block_url）
- **输出**：JSON格式结果（success, gap_x, message）

### 测试Python脚本

```bash
# 直接测试（需要修改脚本中的URL）
python3 slider_recognize.py

# 通过JSON参数测试
echo '{"bg_url":"...","block_url":"..."}' | python3 slider_recognize.py
```

---

## 📝 注意事项

1. **频率限制**：不要过于频繁请求，可能触发风控
2. **Cookie 保持**：完成滑块验证后，确保 Cookie 被正确保存
3. **成本控制**：如果使用付费服务，注意控制使用频率
4. **Python环境**：使用Python方案需要Python 3.7+

---

## 🔗 相关链接

- [图鉴官网](https://www.ttshitu.com/)
- [2Captcha 官网](https://2captcha.com/)
- [OpenCV文档](https://docs.opencv.org/)
- [滑块验证解决方案文档](slider-solutions.md)

