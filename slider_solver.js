#!/usr/bin/env node
/**
 * 滑块验证解决方案
 * 支持多种方案：手动、图鉴、2Captcha、OpenCV
 */

const axios = require('axios');
const FormData = require('form-data');

class SliderSolver {
    /**
     * 访问 Shadow DOM 元素的辅助函数
     * @param {string} hostSelector - Shadow DOM 的宿主元素选择器
     * @param {string} targetSelector - Shadow DOM 内部的目标元素选择器
     * @returns {Element|null} - 找到的元素，或null
     */
    async queryShadowSelector(page, hostSelector, targetSelector) {
        return await page.evaluate((host, target) => {
            // 找到宿主元素
            const hostElement = document.querySelector(host);
            if (!hostElement || !hostElement.shadowRoot) {
                return null;
            }
            
            // 在 Shadow DOM 中查找目标元素
            const targetElement = hostElement.shadowRoot.querySelector(target);
            return targetElement ? {
                found: true,
                selector: target
            } : null;
        }, hostSelector, targetSelector);
    }

    /**
     * 获取 Shadow DOM 中的元素（支持多种方式）
     */
    async findSliderElements(page) {
        console.log('\n🔍 [步骤1] 开始查找滑块元素...');
        return await page.evaluate(() => {
            const debug = {
                steps: [],
                found: null
            };
            
            console.log('[浏览器内] 方法1: 尝试直接查找 .slider-wrapper');
            // 方法1：尝试直接查找（如果不在Shadow DOM中）
            let sliderWrapper = document.querySelector('.slider-wrapper');
            debug.steps.push({ method: '直接查找', found: !!sliderWrapper });
            console.log(`[浏览器内] 直接查找结果: ${sliderWrapper ? '✅ 找到' : '❌ 未找到'}`);
            
            // 方法2：如果在Shadow DOM中，查找包含shadow-root的元素
            if (!sliderWrapper) {
                console.log('[浏览器内] 方法2: 在Shadow DOM中查找');
                // 查找所有可能的shadow host
                const allElements = document.querySelectorAll('*');
                let shadowHostCount = 0;
                for (const el of allElements) {
                    if (el.shadowRoot) {
                        shadowHostCount++;
                        const shadowSlider = el.shadowRoot.querySelector('.slider-wrapper');
                        if (shadowSlider) {
                            sliderWrapper = shadowSlider;
                            console.log(`[浏览器内] ✅ 在Shadow DOM中找到滑块容器`);
                            console.log(`[浏览器内]   - Host标签: ${el.tagName}`);
                            console.log(`[浏览器内]   - Host类名: ${el.className}`);
                            debug.steps.push({ 
                                method: 'Shadow DOM查找', 
                                found: true,
                                hostTag: el.tagName,
                                hostClass: el.className 
                            });
                            break;
                        }
                    }
                }
                if (!sliderWrapper) {
                    console.log(`[浏览器内] ❌ Shadow DOM中未找到，共检查了 ${shadowHostCount} 个Shadow Root`);
                    debug.steps.push({ 
                        method: 'Shadow DOM查找', 
                        found: false,
                        shadowHostCount: shadowHostCount
                    });
                }
            }
            
            // 方法3：使用id查找（从图片中看到 #slider）
            if (!sliderWrapper) {
                console.log('[浏览器内] 方法3: 使用 #slider ID查找');
                sliderWrapper = document.querySelector('#slider')?.closest('.slider-wrapper') || 
                              document.querySelector('.slider-wrapper');
                console.log(`[浏览器内] ID查找结果: ${sliderWrapper ? '✅ 找到' : '❌ 未找到'}`);
            }
            
            if (!sliderWrapper) {
                // 尝试在所有shadow root中查找
                const walker = (node) => {
                    if (node.shadowRoot) {
                        const found = node.shadowRoot.querySelector('.slider-wrapper');
                        if (found) return found;
                        // 递归查找嵌套的shadow root
                        const children = node.shadowRoot.querySelectorAll('*');
                        for (const child of children) {
                            const result = walker(child);
                            if (result) return result;
                        }
                    }
                    return null;
                };
                
                const allElements = document.querySelectorAll('*');
                for (const el of allElements) {
                    const result = walker(el);
                    if (result) {
                        sliderWrapper = result;
                        break;
                    }
                }
            }
            
            if (!sliderWrapper) {
                console.log('[浏览器内] ❌ 所有方法都未找到 slider-wrapper');
                console.log('[浏览器内] 查找步骤:', JSON.stringify(debug.steps));
                return null;
            }
            
            console.log('[浏览器内] ✅ 找到 slider-wrapper，继续查找子元素...');
            debug.found = true;
            
            // 在sliderWrapper中查找子元素（可能也在shadow root中）
            const findInElement = (element, selector) => {
                // 先尝试直接查找
                let found = element.querySelector(selector);
                if (found) return found;
                
                // 如果在shadow root中
                if (element.shadowRoot) {
                    found = element.shadowRoot.querySelector(selector);
                    if (found) return found;
                }
                
                // 递归查找所有子元素的shadow root
                const walker = (node) => {
                    if (node.shadowRoot) {
                        const result = node.shadowRoot.querySelector(selector);
                        if (result) return result;
                        const children = node.shadowRoot.querySelectorAll('*');
                        for (const child of children) {
                            const nested = walker(child);
                            if (nested) return nested;
                        }
                    }
                    return null;
                };
                
                const children = element.querySelectorAll('*');
                for (const child of children) {
                    const result = walker(child);
                    if (result) return result;
                }
                
                return null;
            };
            
            console.log('[浏览器内] [步骤2] 查找图片容器...');
            // 使用 id 选择器（从图片中看到的实际结构）
            const imgWrap = findInElement(sliderWrapper, '#slider') || 
                          findInElement(sliderWrapper, '.slider-img-wrap');
            console.log(`[浏览器内]   图片容器 (img-wrap): ${imgWrap ? '✅ 找到' : '❌ 未找到'}`);
            
            console.log('[浏览器内] [步骤3] 查找背景图...');
            // 背景图：从图片看，是 <img class="slider-img-bg">，直接在 slider-img-wrap 或 slider-wrapper 内
            // 先尝试在 imgWrap 内查找
            let bgImg = imgWrap ? findInElement(imgWrap, 'img.slider-img-bg') : null;
            console.log(`[浏览器内]   在 imgWrap 内查找背景图: ${bgImg ? '✅ 找到' : '❌ 未找到'}`);
            if (!bgImg) {
                bgImg = findInElement(sliderWrapper, 'img.slider-img-bg');
                console.log(`[浏览器内]   在 sliderWrapper 内查找背景图: ${bgImg ? '✅ 找到' : '❌ 未找到'}`);
            }
            if (!bgImg) {
                bgImg = findInElement(imgWrap || sliderWrapper, '.slider-img-bg');
                // 确保是IMG标签
                if (bgImg && bgImg.tagName !== 'IMG') {
                    console.log(`[浏览器内]   找到 .slider-img-bg 但不是IMG标签 (是 ${bgImg.tagName})`);
                    bgImg = null;
                } else if (bgImg) {
                    console.log(`[浏览器内]   通过 .slider-img-bg 类名找到背景图: ✅`);
                }
            }
            // 如果不是IMG，尝试找包含背景图的元素（可能是div，有background-image CSS）
            const bgElement = bgImg ? null : findInElement(sliderWrapper, '.slider-img-bg');
            if (!bgImg && bgElement) {
                console.log(`[浏览器内]   找到背景图容器元素 (不是IMG): ${bgElement.tagName}`);
            }
            console.log(`[浏览器内]   最终背景图: ${bgImg ? '✅ 找到IMG标签' : bgElement ? '✅ 找到容器元素' : '❌ 未找到'}`);
            
            console.log('[浏览器内] [步骤4] 查找滑块块...');
            // 滑块块：<div id="img-button" class="slider-img-block"> 内的 <img class="block-img">
            const blockElement = findInElement(sliderWrapper, '#img-button') ||
                               findInElement(sliderWrapper, '.slider-img-block');
            console.log(`[浏览器内]   滑块块容器: ${blockElement ? '✅ 找到' : '❌ 未找到'}`);
            const blockImg = blockElement ? (findInElement(blockElement, 'img.block-img') ||
                                           findInElement(blockElement, '.block-img') ||
                                           findInElement(blockElement, 'img')) : null;
            console.log(`[浏览器内]   滑块块图片: ${blockImg ? '✅ 找到' : '❌ 未找到'}`);
            
            // 调试信息
            debug.elements = {
                hasImgWrap: !!imgWrap,
                hasBgImg: !!bgImg,
                hasBgElement: !!bgElement,
                hasBlockElement: !!blockElement,
                hasBlockImg: !!blockImg,
                bgImgTag: bgImg ? bgImg.tagName : null,
                bgImgSrc: bgImg && bgImg.src ? bgImg.src.substring(0, 50) : null,
                blockImgSrc: blockImg && blockImg.src ? blockImg.src.substring(0, 50) : null
            };
            
            // 查找滑块按钮（从图片中看到 #slide-button）
            console.log('[浏览器内] [步骤5] 查找滑块按钮...');
            const slideBtnWrap = findInElement(sliderWrapper, '#slide-button') ||
                               findInElement(sliderWrapper, '.slide-btn-wrap');
            const slideBtn = findInElement(sliderWrapper, '.slide-btn');
            const handlebar = findInElement(sliderWrapper, '.handlebar');
            console.log(`[浏览器内]   滑块按钮容器: ${slideBtnWrap ? '✅ 找到' : '❌ 未找到'}`);
            console.log(`[浏览器内]   滑块按钮: ${slideBtn ? '✅ 找到' : '❌ 未找到'}`);
            
            // 验证必需元素
            console.log('[浏览器内] [步骤6] 验证必需元素...');
            const hasBgImage = bgElement || bgImg;
            const hasBlockImage = !!blockImg;
            const hasImgWrap = !!imgWrap;
            console.log(`[浏览器内]   图片容器: ${hasImgWrap ? '✅' : '❌'}`);
            console.log(`[浏览器内]   背景图: ${hasBgImage ? '✅' : '❌'}`);
            console.log(`[浏览器内]   滑块块: ${hasBlockImage ? '✅' : '❌'}`);
            
            if (!hasBgImage || !hasBlockImage || !hasImgWrap) {
                console.log('[浏览器内] ❌ 缺少必需元素，返回null');
                return null;
            }
            console.log('[浏览器内] ✅ 所有必需元素都已找到，继续提取图片信息...');
            
            console.log('[浏览器内] [步骤7] 提取背景图URL/Base64...');
            // 获取背景图：优先从 <img> 标签获取，否则从 CSS background-image
            let bgUrl = null;
            let bgBase64 = null;
            
            if (bgImg && bgImg.src) {
                console.log(`[浏览器内]   从IMG标签获取背景图，src长度: ${bgImg.src.length}`);
                // 如果是base64格式
                if (bgImg.src.startsWith('data:image')) {
                    bgBase64 = bgImg.src;
                    console.log(`[浏览器内]   ✅ 背景图格式: Base64 (长度: ${bgBase64.length})`);
                } else {
                    bgUrl = bgImg.src;
                    console.log(`[浏览器内]   ✅ 背景图格式: URL (${bgUrl.substring(0, 80)}...)`);
                }
            } else if (bgElement) {
                console.log(`[浏览器内]   从CSS background-image获取背景图`);
                // 从CSS background-image获取
                const bgStyle = window.getComputedStyle(bgElement);
                const bgImage = bgStyle.backgroundImage;
                console.log(`[浏览器内]   background-image: ${bgImage.substring(0, 80)}...`);
                const bgUrlMatch = bgImage.match(/url\(['"]?([^'")]+)['"]?\)/);
                if (bgUrlMatch) {
                    const url = bgUrlMatch[1];
                    if (url.startsWith('data:image')) {
                        bgBase64 = url;
                        console.log(`[浏览器内]   ✅ 背景图格式: Base64 (从CSS，长度: ${bgBase64.length})`);
                    } else {
                        bgUrl = url;
                        console.log(`[浏览器内]   ✅ 背景图格式: URL (${bgUrl.substring(0, 80)}...)`);
                    }
                } else {
                    console.log(`[浏览器内]   ❌ 无法从CSS中提取URL`);
                }
            } else {
                console.log(`[浏览器内]   ❌ 既没有找到IMG标签，也没有找到容器元素`);
            }
            
            console.log('[浏览器内] [步骤8] 提取滑块块URL/Base64...');
            // 获取滑块块的图片：可能是base64格式
            const blockSrc = blockImg.src || blockImg.getAttribute('src');
            let blockUrl = null;
            let blockBase64 = null;
            
            if (blockSrc) {
                console.log(`[浏览器内]   滑块块src长度: ${blockSrc.length}`);
                if (blockSrc.startsWith('data:image')) {
                    blockBase64 = blockSrc;
                    console.log(`[浏览器内]   ✅ 滑块块格式: Base64 (长度: ${blockBase64.length})`);
                } else {
                    blockUrl = blockSrc;
                    console.log(`[浏览器内]   ✅ 滑块块格式: URL (${blockUrl.substring(0, 80)}...)`);
                }
            } else {
                console.log(`[浏览器内]   ❌ 滑块块没有src属性`);
            }
            
            console.log('[浏览器内] ✅ 图片信息提取完成');
            
            // 获取容器尺寸
            const wrapRect = imgWrap.getBoundingClientRect();
            const bgRect = bgElement.getBoundingClientRect();
            const blockRect = blockElement.getBoundingClientRect();
            
            return {
                bgUrl: bgUrl,              // HTTP URL格式
                bgBase64: bgBase64,        // Base64格式
                blockUrl: blockUrl,        // HTTP URL格式
                blockBase64: blockBase64,  // Base64格式
                isBase64: !!(bgBase64 || blockBase64),  // 标记是否使用base64
                wrapWidth: wrapRect.width,
                bgWidth: bgRect.width,
                blockWidth: blockRect.width,
                slideBtnWrap: slideBtnWrap ? {
                    x: slideBtnWrap.getBoundingClientRect().x,
                    y: slideBtnWrap.getBoundingClientRect().y,
                    width: slideBtnWrap.getBoundingClientRect().width,
                    height: slideBtnWrap.getBoundingClientRect().height
                } : null,
                slideBtn: slideBtn ? {
                    x: slideBtn.getBoundingClientRect().x,
                    y: slideBtn.getBoundingClientRect().y,
                    width: slideBtn.getBoundingClientRect().width,
                    height: slideBtn.getBoundingClientRect().height
                } : null,
                handlebar: handlebar ? {
                    width: handlebar.getBoundingClientRect().width
                } : null,
                debug: debug  // 返回调试信息
            };
        });
    }
    constructor(options = {}) {
        this.method = options.method || 'manual'; // manual, tujian, 2captcha, cv
        this.tujian = {
            username: options.tujianUsername || process.env.TUJIAN_USERNAME,
            password: options.tujianPassword || process.env.TUJIAN_PASSWORD
        };
        this.twoCaptcha = {
            apiKey: options.twoCaptchaKey || process.env.TWO_CAPTCHA_KEY
        };
    }

    /**
     * 解决滑块验证
     * @param {Page} page - Puppeteer Page 对象
     * @returns {Promise<boolean>} - 是否成功
     */
    async solve(page) {
        console.log(`\n🛡️  使用方案: ${this.method}`);
        
        switch (this.method) {
            case 'tujian':
                return await this.solveWithTujian(page);
            case '2captcha':
                return await this.solveWith2Captcha(page);
            case 'cv':
                return await this.solveWithCV(page);
            case 'manual':
            default:
                return await this.waitForManual(page);
        }
    }

    /**
     * 方案一：手动完成（当前默认方案）
     */
    async waitForManual(page, maxWait = 120) {
        console.log('💡 请手动完成滑块验证（最长等待 120 秒）');
        
        const startTime = Date.now();
        const maxWaitMs = maxWait * 1000;
        const checkInterval = 2000;

        while (Date.now() - startTime < maxWaitMs) {
            // 检查 URL 是否包含验证页面
            const currentUrl = page.url();
            const isVerificationPage = currentUrl.includes('psnl_verification.html');
            
            if (!isVerificationPage) {
                // 检查是否已返回登录页面（验证完成）
                if (currentUrl.includes('login.html')) {
                    console.log('✅ 已返回登录页面，验证可能已完成');
                    await page.waitForTimeout(2000);
                    return true;
                }
            }

            // 检查页面上的验证元素（基于HTML中的实际结构）
            const captchaExists = await page.evaluate(() => {
                // 优先检查拼多多的滑块容器
                const sliderWrapper = document.querySelector('.slider-wrapper');
                if (sliderWrapper && sliderWrapper.offsetParent !== null) {
                    // 检查是否有错误状态
                    const handlebar = sliderWrapper.querySelector('.handlebar');
                    if (handlebar && !handlebar.classList.contains('error')) {
                        return true;
                    }
                }

                // 其他常见的验证码选择器
                const selectors = [
                    '.captcha',
                    '.slider',
                    '.verify',
                    '[class*="captcha"]',
                    '[class*="slider"]',
                    '[class*="verify"]',
                    '.geetest',
                    '.nc_iconfont'
                ];

                for (const selector of selectors) {
                    const element = document.querySelector(selector);
                    if (element && element.offsetParent !== null) {
                        return true;
                    }
                }

                const bodyText = document.body.textContent || '';
                if (/滑动验证|拖动验证|完成验证|请完成|拖动滑块/.test(bodyText)) {
                    return true;
                }

                return false;
            });

            // 如果不在验证页面，且没有验证元素，可能已完成
            if (!isVerificationPage && !captchaExists) {
                await page.waitForTimeout(2000);
                const stillExists = await page.evaluate(() => {
                    const selectors = ['.captcha', '.slider', '.verify', '.slider-wrapper'];
                    for (const selector of selectors) {
                        const element = document.querySelector(selector);
                        if (element && element.offsetParent !== null) {
                            return true;
                        }
                    }
                    return false;
                });

                if (!stillExists) {
                    const finalUrl = page.url();
                    if (!finalUrl.includes('psnl_verification.html')) {
                        console.log('✅ 滑块验证已完成');
                        return true;
                    }
                }
            }

            // 显示进度
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const remaining = maxWait - elapsed;
            if (remaining > 0 && remaining % 10 === 0) {
                if (isVerificationPage) {
                    console.log(`⏳ 等待滑块验证完成... (当前在验证页面，剩余 ${remaining} 秒)`);
                } else {
                    console.log(`⏳ 等待滑块验证完成... (剩余 ${remaining} 秒)`);
                }
            }

            await page.waitForTimeout(checkInterval);
        }

        throw new Error('滑块验证超时：用户未在指定时间内完成验证');
    }

    /**
     * 方案二：使用图鉴平台（基于HTML分析的改进版）
     */
    async solveWithTujian(page) {
        if (!this.tujian.username || !this.tujian.password) {
            console.warn('⚠️  图鉴账号未配置，切换到手动模式');
            return await this.waitForManual(page);
        }

        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                console.log(`📸 [尝试 ${attempt}/${maxRetries}] 正在获取滑块图片...`);
                
                // 等待滑块元素加载（尝试多种选择器，包括Shadow DOM）
                try {
                    await page.waitForSelector('.slider-wrapper, #slider, #slide-button', { timeout: 5000 });
                } catch (e) {
                    // 可能元素在Shadow DOM中，继续尝试
                    console.log('⚠️  标准选择器未找到，尝试Shadow DOM...');
                }
                
                // 等待一下，确保Shadow DOM已渲染
                await page.waitForTimeout(1000);
                
                // 1. 获取滑块图片信息和容器尺寸（支持 Shadow DOM）
                console.log('🔍 [图鉴方案] 正在查找滑块元素（支持 Shadow DOM）...');
                
                // 监听浏览器控制台输出并打印
                const consoleHandler = msg => {
                    const text = msg.text();
                    if (text.includes('[浏览器内]')) {
                        console.log(text);
                    }
                };
                page.on('console', consoleHandler);
                
                const sliderInfo = await this.findSliderElements(page);
                
                // 移除监听器
                page.off('console', consoleHandler);

                // 调试：输出找到的信息
                if (sliderInfo) {
                    console.log('✅ 找到滑块元素：');
                    console.log(`   - 背景图URL: ${sliderInfo.bgUrl ? '有' : '无'}`);
                    console.log(`   - 背景图Base64: ${sliderInfo.bgBase64 ? `有（长度: ${sliderInfo.bgBase64.length}）` : '无'}`);
                    console.log(`   - 滑块块URL: ${sliderInfo.blockUrl ? '有' : '无'}`);
                    console.log(`   - 滑块块Base64: ${sliderInfo.blockBase64 ? `有（长度: ${sliderInfo.blockBase64.length}）` : '无'}`);
                } else {
                    console.log('❌ 未找到滑块元素');
                    // 添加详细调试信息
                    const debugInfo = await page.evaluate(() => {
                        const info = {
                            hasSliderWrapper: !!document.querySelector('.slider-wrapper'),
                            shadowRoots: [],
                            allImages: []
                        };
                        
                        // 查找所有shadow root
                        const allElements = document.querySelectorAll('*');
                        for (const el of allElements) {
                            if (el.shadowRoot) {
                                const shadowHTML = el.shadowRoot.innerHTML.substring(0, 200);
                                info.shadowRoots.push({
                                    tagName: el.tagName,
                                    className: el.className,
                                    shadowPreview: shadowHTML
                                });
                            }
                        }
                        
                        // 查找所有图片
                        const imgs = document.querySelectorAll('img');
                        info.allImages = Array.from(imgs).slice(0, 5).map(img => ({
                            src: img.src.substring(0, 50),
                            className: img.className,
                            id: img.id
                        }));
                        
                        return info;
                    });
                    console.log('🔍 调试信息:', JSON.stringify(debugInfo, null, 2));
                }

                // 检查是否获取到图片（支持URL和Base64）
                const hasBgImage = sliderInfo?.bgUrl || sliderInfo?.bgBase64;
                const hasBlockImage = sliderInfo?.blockUrl || sliderInfo?.blockBase64;
                
                if (!sliderInfo || !hasBgImage || !hasBlockImage) {
                    const errorMsg = `无法获取滑块图片：
  - sliderInfo存在: ${!!sliderInfo}
  - 背景图: ${hasBgImage ? '有' : '无'}
  - 滑块块: ${hasBlockImage ? '有' : '无'}
请检查元素是否位于Shadow DOM中或页面是否完全加载`;
                    throw new Error(errorMsg);
                }

                console.log(`📐 容器信息: 背景图宽度=${sliderInfo.bgWidth}px, 滑块块宽度=${sliderInfo.blockWidth}px`);
                console.log(`📝 图片格式: ${sliderInfo.isBase64 ? 'Base64' : 'URL'}`);

                // 2. 处理图片（可能是URL或Base64）
                let bgBuffer, blockBuffer;
                
                if (sliderInfo.bgBase64) {
                    // Base64格式：直接解码
                    console.log('📷 背景图使用Base64格式');
                    const base64Data = sliderInfo.bgBase64.replace(/^data:image\/\w+;base64,/, '');
                    bgBuffer = Buffer.from(base64Data, 'base64');
                } else {
                    // URL格式：下载
                    console.log('⬇️  正在下载背景图...');
                    const bgResponse = await axios.get(sliderInfo.bgUrl, { 
                        responseType: 'arraybuffer',
                        timeout: 10000
                    });
                    bgBuffer = Buffer.from(bgResponse.data);
                }
                
                if (sliderInfo.blockBase64) {
                    // Base64格式：直接解码
                    console.log('📷 滑块块使用Base64格式');
                    const base64Data = sliderInfo.blockBase64.replace(/^data:image\/\w+;base64,/, '');
                    blockBuffer = Buffer.from(base64Data, 'base64');
                } else {
                    // URL格式：下载
                    console.log('⬇️  正在下载滑块块...');
                    const blockResponse = await axios.get(sliderInfo.blockUrl, { 
                        responseType: 'arraybuffer',
                        timeout: 10000
                    });
                    blockBuffer = Buffer.from(blockResponse.data);
                }

                // 3. 提交到图鉴
                console.log('🔐 正在提交到图鉴平台识别...');
                const formData = new FormData();
                formData.append('username', this.tujian.username);
                formData.append('password', this.tujian.password);
                formData.append('typeid', '33'); // 滑块验证码类型ID
                formData.append('image', bgBuffer, { filename: 'bg.jpg' });

                const response = await axios.post('http://api.ttshitu.com/predict', formData, {
                    headers: formData.getHeaders(),
                    timeout: 30000
                });

                if (!response.data.success) {
                    throw new Error(`图鉴识别失败: ${response.data.message || JSON.stringify(response.data)}`);
                }

                // 4. 获取识别结果（缺口位置）
                // 图鉴返回格式：{ success: true, data: { result: "缺口x坐标" } }
                const gapX = parseFloat(response.data.data.result);
                
                if (isNaN(gapX) || gapX <= 0) {
                    throw new Error(`无效的识别结果: ${response.data.data.result}`);
                }

                console.log(`✅ 识别到缺口位置: ${gapX}px (原图坐标系)`);
                
                // 计算实际滑动距离（考虑图片缩放）
                // 如果背景图在实际页面中被缩放，需要按比例调整
                const scale = sliderInfo.bgWidth / 340; // 假设原图宽度340px（可根据实际情况调整）
                const actualDistance = gapX * scale;
                
                console.log(`📏 计算滑动距离: ${actualDistance.toFixed(2)}px (缩放比例: ${scale.toFixed(2)})`);

                // 5. 模拟滑动
                const success = await this.slideToPosition(page, actualDistance);

                // 6. 等待验证完成并检查结果
                await page.waitForTimeout(1500);
                
                // 检查验证结果
                const verifyResult = await this.checkVerificationResult(page);
                
                if (verifyResult.success) {
                    console.log('✅ 滑块验证成功');
                    return true;
                } else if (verifyResult.error) {
                    console.warn(`⚠️  验证失败: ${verifyResult.error}`);
                    if (attempt < maxRetries) {
                        console.log(`🔄 等待 2 秒后重试...`);
                        await page.waitForTimeout(2000);
                        // 刷新验证码（如果有刷新按钮）
                        await this.resetSlider(page);
                        continue;
                    }
                } else {
                    // 不确定状态，再等待一下
                    await page.waitForTimeout(1000);
                    const finalCheck = await this.checkVerificationResult(page);
                    if (finalCheck.success) {
                        return true;
                    }
                }

            } catch (error) {
                console.error(`❌ [尝试 ${attempt}/${maxRetries}] 失败: ${error.message}`);
                if (attempt === maxRetries) {
                    console.log('⚠️  所有自动尝试均失败，切换到手动模式...');
                    return await this.waitForManual(page);
                }
                await page.waitForTimeout(2000);
                await this.resetSlider(page);
            }
        }

        return false;
    }

    /**
     * 方案三：使用 2Captcha
     */
    async solveWith2Captcha(page) {
        if (!this.twoCaptcha.apiKey) {
            console.warn('⚠️  2Captcha API Key 未配置，切换到手动模式');
            return await this.waitForManual(page);
        }

        // 实现 2Captcha 逻辑
        // 参考: https://2captcha.com/2captcha-api#solving_slidercaptcha
        console.log('⚠️  2Captcha 方案暂未实现，切换到手动模式');
        return await this.waitForManual(page);
    }

    /**
     * 方案四：使用 Python + OpenCV 进行图像识别（免费方案）
     */
    async solveWithCV(page) {
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        const path = require('path');
        const fs = require('fs');
        
        const pythonScript = path.join(__dirname, 'slider_recognize.py');
        
        // 检查Python脚本是否存在
        if (!fs.existsSync(pythonScript)) {
            console.warn('⚠️  Python识别脚本不存在，切换到手动模式');
            return await this.waitForManual(page);
        }
        
        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                console.log(`📸 [尝试 ${attempt}/${maxRetries}] 使用Python OpenCV识别滑块...`);
                
                // 等待滑块元素加载（尝试多种选择器，包括Shadow DOM）
                try {
                    await page.waitForSelector('.slider-wrapper, #slider, #slide-button', { timeout: 5000 });
                } catch (e) {
                    // 可能元素在Shadow DOM中，继续尝试
                    console.log('⚠️  标准选择器未找到，尝试Shadow DOM...');
                }
                
                // 等待一下，确保Shadow DOM已渲染
                await page.waitForTimeout(1000);
                
                // 1. 获取滑块图片信息和容器尺寸（支持 Shadow DOM）
                console.log('🔍 [Python方案] 正在查找滑块元素（支持 Shadow DOM）...');
                
                // 监听浏览器控制台输出并打印
                const consoleHandler2 = msg => {
                    const text = msg.text();
                    if (text.includes('[浏览器内]')) {
                        console.log(text);
                    }
                };
                page.on('console', consoleHandler2);
                
                const sliderInfo = await this.findSliderElements(page);
                
                // 移除监听器
                page.off('console', consoleHandler2);

                // 检查是否获取到图片（支持URL和Base64）
                const hasBgImage = sliderInfo?.bgUrl || sliderInfo?.bgBase64;
                const hasBlockImage = sliderInfo?.blockUrl || sliderInfo?.blockBase64;
                
                if (!sliderInfo || !hasBgImage || !hasBlockImage) {
                    throw new Error('无法获取滑块图片，元素可能未完全加载或位于Shadow DOM中');
                }

                console.log(`📐 容器信息: 背景图宽度=${sliderInfo.bgWidth}px, 滑块块宽度=${sliderInfo.blockWidth}px`);
                console.log(`📝 图片格式: ${sliderInfo.isBase64 ? 'Base64' : 'URL'}`);
                
                // 2. 调用Python脚本进行识别
                console.log('🐍 正在调用Python脚本识别缺口位置...');
                
                // 传递URL或Base64给Python
                const params = JSON.stringify({
                    bg_url: sliderInfo.bgUrl || null,
                    bg_base64: sliderInfo.bgBase64 || null,
                    block_url: sliderInfo.blockUrl || null,
                    block_base64: sliderInfo.blockBase64 || null
                });
                
                // 检查Python是否可用
                let pythonCmd = 'python3';
                try {
                    await execAsync('python3 --version');
                } catch (e) {
                    try {
                        await execAsync('python --version');
                        pythonCmd = 'python';
                    } catch (e2) {
                        throw new Error('未找到Python，请先安装Python 3');
                    }
                }
                
                // 执行Python脚本
                const { stdout, stderr } = await execAsync(
                    `"${pythonCmd}" "${pythonScript}" '${params}'`,
                    { maxBuffer: 10 * 1024 * 1024 } // 10MB buffer
                );
                
                // Python脚本的错误信息会输出到stderr
                if (stderr) {
                    console.log(`[Python输出] ${stderr}`);
                }
                
                // 解析Python返回的JSON结果
                const result = JSON.parse(stdout.trim());
                
                if (!result.success) {
                    throw new Error(`Python识别失败: ${result.message}`);
                }
                
                const gapX = result.gap_x;
                console.log(`✅ Python识别到缺口位置: ${gapX}px (原图坐标系)`);
                
                // 3. 计算实际滑动距离（考虑图片缩放）
                const scale = sliderInfo.bgWidth / 340; // 假设原图宽度340px
                const actualDistance = gapX * scale;
                
                console.log(`📏 计算滑动距离: ${actualDistance.toFixed(2)}px (缩放比例: ${scale.toFixed(2)})`);

                // 4. 模拟滑动
                await this.slideToPosition(page, actualDistance);

                // 5. 等待验证完成并检查结果
                await page.waitForTimeout(1500);
                
                const verifyResult = await this.checkVerificationResult(page);
                
                if (verifyResult.success) {
                    console.log('✅ 滑块验证成功');
                    return true;
                } else if (verifyResult.error) {
                    console.warn(`⚠️  验证失败: ${verifyResult.error}`);
                    if (attempt < maxRetries) {
                        console.log(`🔄 等待 2 秒后重试...`);
                        await page.waitForTimeout(2000);
                        await this.resetSlider(page);
                        continue;
                    }
                } else {
                    // 不确定状态，再等待一下
                    await page.waitForTimeout(1000);
                    const finalCheck = await this.checkVerificationResult(page);
                    if (finalCheck.success) {
                        return true;
                    }
                }

            } catch (error) {
                console.error(`❌ [尝试 ${attempt}/${maxRetries}] 失败: ${error.message}`);
                
                // 如果是Python相关错误，给出提示
                if (error.message.includes('Python') || error.message.includes('python')) {
                    console.log('\n💡 提示：');
                    console.log('   1. 请确保已安装Python 3');
                    console.log('   2. 请安装依赖: pip install opencv-python pillow numpy requests');
                    console.log('   3. Python脚本位置: ' + pythonScript);
                }
                
                if (attempt === maxRetries) {
                    console.log('⚠️  所有自动尝试均失败，切换到手动模式...');
                    return await this.waitForManual(page);
                }
                await page.waitForTimeout(2000);
                await this.resetSlider(page);
            }
        }

        return false;
    }

    /**
     * 检查验证结果
     * @param {Page} page - Puppeteer Page 对象
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async checkVerificationResult(page) {
        return await page.evaluate(() => {
            // 检查是否有错误状态（基于HTML中的.error类）
            const handlebar = document.querySelector('.slider-wrapper .handlebar');
            if (handlebar && handlebar.classList.contains('error')) {
                return { success: false, error: '验证失败，请重试' };
            }

            // 检查是否还在验证页面
            const currentUrl = window.location.href;
            if (!currentUrl.includes('psnl_verification.html')) {
                return { success: true };
            }

            // 检查滑块是否还存在
            const sliderWrapper = document.querySelector('.slider-wrapper');
            if (!sliderWrapper || sliderWrapper.offsetParent === null) {
                return { success: true };
            }

            // 不确定状态
            return { success: false };
        });
    }

    /**
     * 重置滑块（如果验证失败，尝试刷新）
     * @param {Page} page - Puppeteer Page 对象
     */
    async resetSlider(page) {
        try {
            // 查找刷新按钮或重新加载验证码
            const refreshBtn = await page.$('.slider-wrapper [class*="refresh"], .slider-wrapper [class*="reload"]');
            if (refreshBtn) {
                await refreshBtn.click();
                await page.waitForTimeout(1000);
                return true;
            }
        } catch (error) {
            // 忽略错误，可能没有刷新按钮
        }
        return false;
    }

    /**
     * 模拟滑动到指定位置（基于HTML分析的改进版）
     * @param {Page} page - Puppeteer Page 对象
     * @param {number} distance - 滑动距离（像素）
     * @returns {Promise<boolean>} - 是否成功执行滑动
     */
    async slideToPosition(page, distance) {
        console.log(`🖱️  模拟滑动 ${distance.toFixed(2)}px...`);

        // 等待滑块元素加载（尝试多种选择器，包括Shadow DOM）
        try {
            await page.waitForSelector('.slider-wrapper, #slider, #slide-button', { timeout: 5000 });
        } catch (e) {
            // 可能元素在Shadow DOM中，继续尝试
            console.log('⚠️  标准选择器未找到，尝试Shadow DOM...');
        }

        // 获取滑块信息（支持Shadow DOM）
        console.log('🔍 [滑动函数] 正在查找滑块按钮位置...');
        
        // 监听浏览器控制台输出并打印
        const consoleHandler3 = msg => {
            const text = msg.text();
            if (text.includes('[浏览器内]')) {
                console.log(text);
            }
        };
        page.on('console', consoleHandler3);
        
        const sliderElements = await this.findSliderElements(page);
        
        // 移除监听器
        page.off('console', consoleHandler3);
        
        if (!sliderElements || (!sliderElements.slideBtnWrap && !sliderElements.slideBtn)) {
            throw new Error('无法找到滑块按钮元素（可能位于Shadow DOM中）');
        }

        // 使用找到的按钮元素信息
        const btnInfo = sliderElements.slideBtnWrap || sliderElements.slideBtn;
        const btnRect = {
            x: btnInfo.x,
            y: btnInfo.y,
            width: btnInfo.width,
            height: btnInfo.height
        };
        
        // 限制滑动距离在合理范围内
        const maxDistance = sliderElements.wrapWidth || sliderElements.handlebar?.width || 300;
        const actualDistance = Math.min(Math.max(distance, 0), maxDistance);

        const startX = btnRect.x + btnRect.width / 2;
        const startY = btnRect.y + btnRect.height / 2;
        const endX = startX + actualDistance;
        
        console.log(`📍 滑块位置: (${startX.toFixed(0)}, ${startY.toFixed(0)}), 目标: (${endX.toFixed(0)}, ${startY.toFixed(0)})`);

        // 模拟人类滑动轨迹（更真实的轨迹）
        await page.mouse.move(startX, startY, { steps: 5 });
        await page.waitForTimeout(50 + Math.random() * 50); // 随机等待，模拟人类反应
        
        await page.mouse.down();

        // 使用更真实的滑动轨迹
        // 前20%：缓慢加速
        // 中间60%：匀速
        // 后20%：减速
        const totalSteps = 60 + Math.floor(Math.random() * 20); // 随机步数，60-80步
        
        for (let i = 0; i <= totalSteps; i++) {
            const progress = i / totalSteps;
            let ease;
            
            // 使用分段缓动函数，更接近真实人类滑动
            if (progress < 0.2) {
                // 加速阶段
                ease = (progress / 0.2) ** 2 * 0.2;
            } else if (progress < 0.8) {
                // 匀速阶段
                ease = 0.2 + (progress - 0.2) / 0.6 * 0.6;
            } else {
                // 减速阶段
                const decelProgress = (progress - 0.8) / 0.2;
                ease = 0.8 + (1 - Math.pow(1 - decelProgress, 3)) * 0.2;
            }
            
            const currentX = startX + (endX - startX) * ease;
            // 添加轻微随机抖动（Y方向），但幅度逐渐减小
            const yJitter = (Math.random() - 0.5) * 2 * (1 - progress * 0.5);
            const currentY = startY + yJitter;

            await page.mouse.move(currentX, currentY, { steps: 1 });
            
            // 随机延迟，模拟人类操作的不规律性
            const delay = progress < 0.1 || progress > 0.9 
                ? 15 + Math.random() * 10  // 开始和结束时稍慢
                : 8 + Math.random() * 5;   // 中间部分较快
            await page.waitForTimeout(delay);
        }

        // 滑动结束时可能有点过冲或回退（模拟真实情况）
        const finalX = startX + actualDistance;
        await page.mouse.move(finalX, startY, { steps: 2 });
        await page.waitForTimeout(50 + Math.random() * 50);

        await page.mouse.up();
        await page.waitForTimeout(300);

        return true;
    }

    /**
     * 缓动函数：平滑加速和减速
     */
    easeInOutCubic(t) {
        return t < 0.5 
            ? 4 * t * t * t 
            : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
}

module.exports = { SliderSolver };

