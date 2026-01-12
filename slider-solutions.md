# 拼多多滑块验证解决方案

## 📋 方案对比

| 方案 | 成功率 | 成本 | 难度 | 推荐度 |
|------|--------|------|------|--------|
| 手动完成 | 100% | 免费 | ⭐ | ⭐⭐⭐⭐⭐ |
| 第三方打码平台 | 90-95% | 低（约¥1-2/次） | ⭐⭐ | ⭐⭐⭐⭐ |
| 图像识别 + 模拟滑动 | 60-80% | 免费 | ⭐⭐⭐⭐ | ⭐⭐⭐ |
| 深度学习模型 | 85-95% | 免费（需训练） | ⭐⭐⭐⭐⭐ | ⭐⭐ |

---

## 方案一：手动完成（当前方案，推荐）✅

**优点**：
- 100% 成功率
- 无需额外成本
- 实现简单

**缺点**：
- 需要人工干预

**实现**：已集成到 `pdd_login_complete.js` 中

```javascript
// 等待用户手动完成滑块验证
await this.waitForCaptchaComplete(page);
```

---

## 方案二：第三方打码平台（推荐）⭐

### 2.1 使用 2Captcha

**优点**：
- 成功率高（90-95%）
- API 简单易用
- 支持多种验证码类型

**缺点**：
- 需要付费（约 $2.99/1000次）

**实现**：

```bash
npm install 2captcha
```

```javascript
const captcha = require("2captcha");
const solver = new captcha.Solver("YOUR_API_KEY");

// 检测滑块验证
const sliderInfo = await page.evaluate(() => {
    const slider = document.querySelector('.slider-wrapper');
    if (!slider) return null;
    
    // 获取滑块图片和缺口位置
    const bg = document.querySelector('.slider-img-bg');
    const block = document.querySelector('.slider-img-block');
    
    return {
        bgImage: bg.style.backgroundImage,
        blockImage: block.querySelector('img').src
    };
});

// 提交到 2captcha
const result = await solver.slider({
    pageurl: page.url(),
    imginstructions: sliderInfo.bgImage,
    image: sliderInfo.blockImage
});

// 模拟滑动
await slideToPosition(page, result.data);
```

### 2.2 使用图鉴（国内平台）

**优点**：
- 国内服务，速度快
- 价格便宜（约 ¥1/次）
- 支持中文文档

**API 文档**：https://www.ttshitu.com/docs/index.html

```javascript
const axios = require('axios');

async function solveSliderWithTujian(page) {
    // 1. 获取滑块图片
    const images = await page.evaluate(() => {
        const bg = document.querySelector('.slider-img-bg');
        const block = document.querySelector('.slider-img-block img');
        return {
            bg: bg.style.backgroundImage.match(/url\((.+)\)/)[1],
            block: block.src
        };
    });

    // 2. 下载图片
    const bgBuffer = await downloadImage(images.bg);
    const blockBuffer = await downloadImage(images.block);

    // 3. 提交到图鉴
    const formData = new FormData();
    formData.append('username', 'YOUR_USERNAME');
    formData.append('password', 'YOUR_PASSWORD');
    formData.append('typeid', '33'); // 滑块验证码类型ID
    formData.append('image', bgBuffer, { filename: 'bg.jpg' });
    
    const response = await axios.post('http://api.ttshitu.com/predict', formData);
    const result = response.data;
    
    if (result.success) {
        // 4. 计算滑动距离
        const distance = calculateDistance(result.data); // 根据返回结果计算
        
        // 5. 模拟滑动
        await slideToPosition(page, distance);
    }
}
```

---

## 方案三：图像识别 + 模拟滑动

### 使用 OpenCV 识别缺口位置

**优点**：
- 免费
- 不需要第三方服务

**缺点**：
- 成功率较低（60-80%）
- 需要处理图像识别

**实现**：

```bash
npm install opencv4nodejs canvas
```

```javascript
const cv = require('opencv4nodejs');
const { createCanvas, loadImage } = require('canvas');

async function detectSliderGap(page) {
    // 1. 获取滑块图片
    const images = await page.evaluate(() => {
        const bg = document.querySelector('.slider-img-bg');
        const block = document.querySelector('.slider-img-block img');
        return {
            bg: bg.style.backgroundImage,
            block: block.src
        };
    });

    // 2. 下载并加载图片
    const bgImage = await loadImage(images.bg);
    const blockImage = await loadImage(images.block);

    // 3. 转换为 OpenCV 格式
    const bgMat = cv.imdecode(await bgImage.toBuffer());
    const blockMat = cv.imdecode(await blockImage.toBuffer());

    // 4. 模板匹配
    const matched = bgMat.matchTemplate(blockMat, cv.TM_CCOEFF_NORMED);
    const minMax = matched.minMaxLoc();
    
    // 5. 获取缺口位置
    const gapX = minMax.maxLoc.x;
    
    return gapX;
}

async function slideToPosition(page, distance) {
    const slider = await page.$('.slide-btn');
    const box = await slider.boundingBox();
    
    const startX = box.x + box.width / 2;
    const startY = box.y + box.height / 2;
    const endX = startX + distance;
    
    // 模拟人类滑动轨迹（带加速度和减速）
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    
    // 使用贝塞尔曲线模拟人类滑动
    const steps = 30;
    for (let i = 0; i <= steps; i++) {
        const progress = i / steps;
        // 使用缓动函数
        const ease = easeInOutCubic(progress);
        const currentX = startX + (endX - startX) * ease;
        const currentY = startY + Math.random() * 2 - 1; // 轻微抖动
        
        await page.mouse.move(currentX, currentY, { steps: 1 });
        await page.waitForTimeout(10 + Math.random() * 10);
    }
    
    await page.mouse.up();
    await page.waitForTimeout(500);
}

function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
```

---

## 方案四：集成到现有脚本

创建一个滑块验证处理模块：

```javascript
// slider_solver.js
class SliderSolver {
    constructor(options = {}) {
        this.method = options.method || 'manual'; // manual, 2captcha, tujian, cv
        this.apiKey = options.apiKey;
    }

    async solve(page) {
        switch (this.method) {
            case 'manual':
                return await this.waitForManual(page);
            case '2captcha':
                return await this.solveWith2Captcha(page);
            case 'tujian':
                return await this.solveWithTujian(page);
            case 'cv':
                return await this.solveWithCV(page);
            default:
                return await this.waitForManual(page);
        }
    }

    async waitForManual(page) {
        // 当前实现
        console.log('请手动完成滑块验证...');
        // ... 等待逻辑
    }
}
```

---

## 方案五：使用专门的验证码识别服务

### 5.1 使用 Anti-Captcha

**优点**：
- 成功率很高
- 支持多种验证码

**API**：https://anti-captcha.com/

### 5.2 使用超级鹰

**优点**：
- 国内服务
- 价格便宜

**API**：https://www.chaojiying.com/

---

## 🚀 快速集成方案（推荐）

最简单的方案是使用**图鉴**，因为：
1. 国内服务，速度快
2. 价格便宜
3. 集成简单

### 实现步骤：

1. **注册账号**：https://www.ttshitu.com/
2. **获取 API Key**
3. **安装依赖**：`npm install axios form-data`
4. **集成到脚本**：添加滑块识别逻辑

---

## 💡 最佳实践建议

### 方案选择建议：

1. **测试/个人使用**：使用手动完成（方案一）
   - 已经实现，直接使用

2. **少量自动化**：使用图鉴（方案二）
   - 成本低，集成简单

3. **大量自动化**：考虑自建识别系统（方案三）
   - 长期成本更低，但需要维护

4. **混合方案**：优先自动识别，失败后降级到手动
   ```javascript
   try {
       await solveWithAuto(page);
   } catch (error) {
       console.log('自动识别失败，切换到手动模式');
       await waitForManual(page);
   }
   ```

---

## 📝 注意事项

1. **滑动轨迹**：必须模拟人类滑动，包括：
   - 加速度和减速
   - 轻微抖动
   - 随机延迟

2. **滑块类型**：拼多多可能使用不同类型的滑块验证，需要适配

3. **频率限制**：不要频繁请求，可能触发更严格的风控

4. **Cookie 保持**：完成滑块验证后，确保 Cookie 被正确保存

---

## 🔧 集成示例

我已经创建了一个基础框架，你只需要：

1. 选择一种方案（推荐图鉴）
2. 获取 API Key
3. 添加到 `pdd_login_complete.js`

需要我帮你实现具体的滑块识别代码吗？

