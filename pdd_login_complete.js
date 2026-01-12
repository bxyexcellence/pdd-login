#!/usr/bin/env node
/**
 * 拼多多完整登录流程（包含自动接收验证码）
 * 1. 使用短信接收 API 获取手机号
 * 2. 在拼多多发送验证码
 * 3. 通过 API 接收验证码
 * 4. 完成登录
 */

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const { SMSReceiveAPI } = require('./receive_sms_api');
const { SliderSolver } = require('./slider_solver');

class PDDCompleteLogin {
    constructor(options = {}) {
        this.smsApi = new SMSReceiveAPI();
        this.loginUrl = 'https://mobile.yangkeduo.com/login.html?from=https%3A%2F%2Fmobile.yangkeduo.com%2Fpersonal.html%3Frefer_page_name%3Dsetting%26refer_page_id%3D10134_1768036325330_x4ja97z5q3%26refer_page_sn%3D10134&refer_page_name=psnl_verification&refer_page_id=10390_1768037538938_98t6of7r2i&refer_page_sn=10390&_x_no_login_launch=1';
        this.phoneNumber = null;
        this.verificationCode = null;
        
        // 手动模式：如果设置为 true，检测到滑块时会暂停，等待用户手动操作
        this.manualMode = options.manualMode || process.env.MANUAL_MODE === 'true' || false;
        
        // 批量模式：用于批量获取号码
        this.batchMode = options.batchMode || false;
        
        // 初始化滑块验证解决器
        this.sliderSolver = new SliderSolver({
            method: options.sliderMethod || process.env.SLIDER_METHOD || (this.manualMode ? 'manual' : 'tujian'),  // 手动模式时默认使用 manual
            tujianUsername: options.tujianUsername || process.env.TUJIAN_USERNAME,
            tujianPassword: options.tujianPassword || process.env.TUJIAN_PASSWORD,
            twoCaptchaKey: options.twoCaptchaKey || process.env.TWO_CAPTCHA_KEY
        });
    }

    /**
     * 完整登录流程
     */
    async login() {
        console.log('='.repeat(60));
        console.log('拼多多完整登录流程（自动接收验证码）');
        console.log('='.repeat(60));

        let browser;
        let page;

        try {
            // 第一步：从短信接收平台获取手机号
            console.log('\n📱 第一步：从短信接收平台获取手机号...');
            try {
                const balance = await this.smsApi.getBalance();
                console.log(`✅ 账户余额: ${balance} 元`);

                this.phoneNumber = await this.smsApi.getPhone({
                    keyWord: '拼多多',
                    cardType: '全部'
                });
                console.log(`✅ 获取到手机号: ${this.phoneNumber}`);
            } catch (error) {
                throw new Error(`获取手机号失败: ${error.message}`);
            }

            // 第二步：启动浏览器并发送验证码
            console.log('\n🌐 第二步：启动浏览器并发送验证码...');
            browser = await this.launchBrowser();
            page = await browser.newPage();

            await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1');

            // 用于跟踪是否需要验证的标志
            let needVerification = false;
            let verificationUrl = null;

            // 监听页面导航事件，检测 URL 变化（检测滑块验证页面跳转）
            page.on('framenavigated', (frame) => {
                if (frame === page.mainFrame()) {
                    const url = frame.url();
                    if (url.includes('psnl_verification.html')) {
                        console.log('\n🔍 检测到页面跳转到验证页面:');
                        console.log(`📍 URL: ${url}`);
                        needVerification = true;
                        verificationUrl = url;
                    }
                }
            });

            // 监听验证码发送请求
            const requestPromise = this.setupRequestInterceptor(page);

            // 访问登录页面
            await page.goto(this.loginUrl, {
                waitUntil: 'domcontentloaded',
                timeout: 60000
            });

            await page.waitForTimeout(3000);

            // 点击手机登录（如果需要）
            await this.clickPhoneLogin(page);

            // 输入手机号
            await this.inputPhoneNumber(page, this.phoneNumber);

            // 点击发送验证码
            await this.clickSendCode(page, requestPromise);

            // 等待响应，同时监控 URL 变化
            let responseResult;
            try {
                responseResult = await Promise.race([
                    this.waitForCodeSent(page),
                    new Promise((resolve) => {
                        // 如果 URL 跳转到验证页面，立即返回
                        const checkInterval = setInterval(() => {
                            // 检查当前URL是否包含验证页面
                            const currentUrl = page.url();
                            if (currentUrl.includes('psnl_verification.html')) {
                                needVerification = true;
                                verificationUrl = currentUrl;
                            }
                            
                            if (needVerification) {
                                clearInterval(checkInterval);
                                resolve({ needCaptcha: true, fromUrl: true });
                            }
                        }, 500);
                        
                        // 15秒后清除检查
                        setTimeout(() => {
                            clearInterval(checkInterval);
                        }, 15000);
                    })
                ]);
            } catch (error) {
                responseResult = null;
            }

            // 再次检查当前URL（防止在Promise.race期间跳转）
            const currentUrl = page.url();
            if (currentUrl.includes('psnl_verification.html')) {
                needVerification = true;
                verificationUrl = currentUrl;
            }

            // 检查是否需要滑块验证（优先通过 URL 检测，更可靠）
            if (needVerification || verificationUrl) {
                console.log('\n🛡️  检测到需要滑块验证（通过 URL 跳转检测）');
                if (verificationUrl) {
                    console.log(`📍 验证页面 URL: ${verificationUrl.substring(0, 100)}...`);
                }
                
                // 如果是手动模式，提示用户手动操作
                if (this.manualMode) {
                    console.log('\n👆 手动模式已启用');
                    console.log('💡 请在浏览器窗口中手动完成滑块验证');
                    console.log('⏳ 等待您完成验证后，程序将继续...');
                    await this.waitForManualVerification(page);
                } else {
                    // 使用配置的滑块解决器
                    await this.sliderSolver.solve(page);
                }
                
                // 滑块验证完成后，等待页面跳转回登录页面
                console.log('\n⏳ 等待验证完成并返回登录页面...');
                try {
                    await page.waitForFunction(
                        () => {
                            const url = window.location.href;
                            return url.includes('login.html') || !url.includes('psnl_verification.html');
                        },
                        { timeout: 30000 }
                    );
                    console.log('✅ 已返回登录页面');
                } catch (error) {
                    console.warn('⚠️  等待返回登录页面超时，继续执行...');
                }
                
                // 等待页面稳定
                await page.waitForTimeout(2000);
                
                // 重新发送验证码
                console.log('\n🔄 重新发送验证码...');
                const requestPromise2 = this.setupRequestInterceptor(page);
                await this.clickSendCode(page, requestPromise2);
                await this.waitForCodeSent(page);
            } else if (responseResult && typeof responseResult === 'object' && responseResult.needCaptcha === true) {
                // 通过响应检测到需要验证（备用方案）
                console.log('\n🛡️  检测到需要滑块验证（通过响应检测）');
                
                if (this.manualMode) {
                    console.log('\n👆 手动模式已启用');
                    console.log('💡 请在浏览器窗口中手动完成滑块验证');
                    console.log('⏳ 等待您完成验证后，程序将继续...');
                    await this.waitForManualVerification(page);
                } else {
                    await this.sliderSolver.solve(page);
                }
                
                const requestPromise2 = this.setupRequestInterceptor(page);
                await this.clickSendCode(page, requestPromise2);
                await this.waitForCodeSent(page);
            } else if (responseResult === true) {
                // 旧的响应格式（向后兼容）
                console.log('\n🛡️  检测到需要滑块验证（通过响应检测）');
                
                if (this.manualMode) {
                    console.log('\n👆 手动模式已启用');
                    console.log('💡 请在浏览器窗口中手动完成滑块验证');
                    console.log('⏳ 等待您完成验证后，程序将继续...');
                    await this.waitForManualVerification(page);
                } else {
                    await this.sliderSolver.solve(page);
                }
                
                const requestPromise2 = this.setupRequestInterceptor(page);
                await this.clickSendCode(page, requestPromise2);
                await this.waitForCodeSent(page);
            }

            // 第三步：从短信接收平台获取验证码
            console.log('\n📨 第三步：从短信接收平台获取验证码...');
            try {
                const message = await this.smsApi.getMsg(this.phoneNumber, '拼多多', 120, 3);
                console.log(`✅ 收到短信: ${message}`);

                this.verificationCode = this.smsApi.extractVerificationCode(message);
                if (!this.verificationCode) {
                    throw new Error('无法从短信中提取验证码，请手动查看短信');
                }
                console.log(`✅ 提取到验证码: ${this.verificationCode}`);
            } catch (error) {
                throw new Error(`接收验证码失败: ${error.message}`);
            }

            // 第四步：输入验证码并登录
            console.log('\n🔐 第四步：输入验证码并登录...');
            await this.inputVerificationCode(page, this.verificationCode);
            await this.clickLoginButton(page);

            // 等待登录完成
            await page.waitForTimeout(5000);

            console.log('\n✅ ✅ ✅ 登录流程完成！');

            // 保存 Cookie
            const cookies = await page.cookies();
            console.log('\n📦 获取到的 Cookie:');
            console.log(JSON.stringify(cookies, null, 2));

            // 保存登录信息到文件
            await this.saveLoginInfo(this.phoneNumber, this.verificationCode, cookies);

            // 保持浏览器打开一段时间以便查看（批量模式时缩短时间）
            const waitTime = this.batchMode ? 3000 : 10000;
            if (!this.batchMode) {
                console.log('\n⏳ 浏览器将在 10 秒后关闭...');
                await page.waitForTimeout(waitTime);
            } else {
                console.log('\n⏳ 浏览器将在 3 秒后关闭...');
                await page.waitForTimeout(waitTime);
            }

            return {
                success: true,
                phone: this.phoneNumber,
                code: this.verificationCode,
                cookies: cookies
            };

        } catch (error) {
            console.error('\n❌ 登录失败:', error.message);
            return {
                success: false,
                error: error.message,
                phone: this.phoneNumber
            };
        } finally {
            if (browser) {
                await browser.close();
            }
        }
    }

    /**
     * 启动浏览器
     */
    async launchBrowser() {
        const launchOptions = {
            headless: false,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-blink-features=AutomationControlled',
                '--disable-dev-shm-usage'
            ],
            defaultViewport: {
                width: 390,
                height: 844,
                deviceScaleFactor: 3,
                isMobile: true,
                hasTouch: true
            },
            timeout: 60000
        };

        try {
            return await puppeteer.launch(launchOptions);
        } catch (error) {
            // 尝试使用系统 Chrome（跨平台支持）
            let chromePaths = [];
            const platform = process.platform;
            
            if (platform === 'win32') {
                // Windows 系统 - 尝试多个可能的路径
                chromePaths = [
                    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
                    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
                ];
            } else if (platform === 'darwin') {
                // macOS 系统
                chromePaths = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
            } else if (platform === 'linux') {
                // Linux 系统
                chromePaths = ['/usr/bin/google-chrome', '/usr/bin/chromium-browser'];
            }
            
            // 尝试找到可用的 Chrome 路径
            for (const chromePath of chromePaths) {
                if (fs.existsSync(chromePath)) {
                    launchOptions.executablePath = chromePath;
                    try {
                        return await puppeteer.launch(launchOptions);
                    } catch (e) {
                        // 如果这个路径失败，继续尝试下一个
                        continue;
                    }
                }
            }
            
            // 如果所有路径都失败，抛出原始错误
            throw error;
        }
    }

    /**
     * 设置请求拦截
     */
    setupRequestInterceptor(page) {
        let capturedRequest = null;

        page.on('request', (request) => {
            const url = request.url();
            if (url.includes('code/request') || url.includes('mobile/code')) {
                console.log('✅ 检测到验证码发送请求');
                capturedRequest = {
                    url: url,
                    method: request.method(),
                    headers: request.headers(),
                    postData: request.postData()
                };
            }
        });

        return new Promise((resolve) => {
            const checkInterval = setInterval(() => {
                if (capturedRequest) {
                    clearInterval(checkInterval);
                    resolve(capturedRequest);
                }
            }, 500);
        });
    }

    /**
     * 点击手机登录
     */
    async clickPhoneLogin(page) {
        const result = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
            const found = buttons.find(b => {
                const text = b.textContent || b.innerText || '';
                return /手机|手机号|手机登录|手机号登录/.test(text.trim());
            });
            if (found) {
                found.click();
                return true;
            }
            return false;
        });

        if (result) {
            console.log('✅ 已点击"手机登录"');
            await page.waitForTimeout(2000);
        }
    }

    /**
     * 输入手机号
     */
    async inputPhoneNumber(page, phone) {
        const phoneSelectors = [
            '#user-mobile',
            'input[type="tel"]',
            'input[placeholder*="手机"]',
            'input[name="mobile"]'
        ];

        for (const selector of phoneSelectors) {
            try {
                const input = await page.$(selector);
                if (input) {
                    await input.type(phone, { delay: 100 });
                    console.log(`✅ 已输入手机号: ${phone}`);
                    return;
                }
            } catch (e) {
                continue;
            }
        }

        throw new Error('无法找到手机号输入框');
    }

    /**
     * 点击发送验证码
     */
    async clickSendCode(page, requestPromise) {
        const result = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const found = buttons.find(b => {
                const text = b.textContent || b.innerText || '';
                return /发送验证码|获取验证码/.test(text.trim()) && !b.disabled;
            });
            if (found) {
                found.click();
                return true;
            }
            return false;
        });

        if (result) {
            console.log('✅ 已点击"发送验证码"');
            
            // 等待请求完成，但设置超时避免无限等待
            try {
                await Promise.race([
                    requestPromise,
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('请求超时')), 20000)
                    )
                ]);
            } catch (error) {
                // 请求超时不算错误，可能正在显示滑块验证
                if (error.message !== '请求超时') {
                    throw error;
                }
            }
        } else {
            throw new Error('无法找到"发送验证码"按钮');
        }
    }

    /**
     * 等待验证码发送成功
     * @returns {Promise<boolean>} - 返回 true 如果需要滑块验证，false 表示成功
     */
    async waitForCodeSent(page) {
        const response = await page.waitForResponse(
            (response) => {
                return response.url().includes('code/request') || 
                       response.url().includes('mobile/code');
            },
            { timeout: 15000 }
        );

        const responseData = await response.json();
        
        // 检查是否需要滑块验证（need_call 为 true 或其他错误码）
        if (responseData.need_call === true || responseData.need_call !== false) {
            console.log('⚠️  检测到需要滑块验证');
            if (responseData.errorCode) {
                console.log(`   错误码: ${responseData.errorCode}`);
            }
            return true; // 需要滑块验证
        }
        
        // 检查是否发送成功
        if (responseData.mobile_des || responseData.errorCode === 0 || !responseData.errorCode) {
            console.log('✅ 验证码发送成功');
            if (responseData.mobile_des) {
                console.log(`📱 手机号: ${responseData.mobile_des}`);
            }
            return false; // 发送成功，不需要滑块验证
        } else {
            // 其他错误情况，检查是否需要验证
            if (responseData.errorCode && (responseData.errorCode === 40003 || responseData.errorCode === 40004)) {
                console.log('⚠️  可能需要滑块验证（根据错误码判断）');
                return true;
            }
            throw new Error(`验证码发送失败: ${responseData.errorMsg || '未知错误'} (错误码: ${responseData.errorCode || '无'})`);
        }
    }


    /**
     * 输入验证码
     */
    async inputVerificationCode(page, code) {
        const codeSelectors = [
            '#input-code',
            'input[type="text"]',
            'input[placeholder*="验证码"]',
            'input[name="code"]'
        ];

        for (const selector of codeSelectors) {
            try {
                const input = await page.$(selector);
                if (input) {
                    await input.type(code, { delay: 100 });
                    console.log(`✅ 已输入验证码: ${code}`);
                    return;
                }
            } catch (e) {
                continue;
            }
        }

        throw new Error('无法找到验证码输入框');
    }

    /**
     * 点击登录按钮
     */
    async clickLoginButton(page) {
        const result = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const found = buttons.find(b => {
                const text = b.textContent || b.innerText || '';
                return (/登录|立即登录|确认登录/.test(text.trim()) && !b.disabled);
            });
            if (found) {
                found.click();
                return true;
            }
            return false;
        });

        if (result) {
            console.log('✅ 已点击"登录"按钮');
        } else {
            throw new Error('无法找到"登录"按钮');
        }
    }

    /**
     * 保存登录信息到文件
     * @param {string} phone - 手机号
     * @param {string} code - 验证码
     * @param {Array} cookies - Cookie 数组
     */
    async saveLoginInfo(phone, code, cookies) {
        try {
            const loginData = {
                phone: phone,
                verification_code: code,
                login_time: new Date().toISOString(),
                login_timestamp: Date.now(),
                cookies: cookies,
                // 提取关键的 Cookie 值
                uid: this.extractCookieValue(cookies, 'UID'),
                uin: this.extractCookieValue(cookies, 'UIN'),
                pdduid: this.extractCookieValue(cookies, 'PDDUID'),
                pdd_vds: this.extractCookieValue(cookies, 'PDD_VDS')
            };

            // 保存到 JSON 文件
            const jsonFile = path.join(__dirname, 'login_history.json');
            let history = [];

            // 读取历史记录
            if (fs.existsSync(jsonFile)) {
                try {
                    const existingData = fs.readFileSync(jsonFile, 'utf8');
                    history = JSON.parse(existingData);
                } catch (e) {
                    console.warn('⚠️  读取历史记录失败，将创建新文件');
                }
            }

            // 添加到历史记录
            history.push(loginData);

            // 只保留最近 50 条记录
            if (history.length > 50) {
                history = history.slice(-50);
            }

            // 保存到文件
            fs.writeFileSync(jsonFile, JSON.stringify(history, null, 2), 'utf8');
            console.log(`\n💾 登录信息已保存到: ${jsonFile}`);

            // 同时保存到单独的文本文件（只保存手机号，方便查看）
            const phoneFile = path.join(__dirname, 'login_phones.txt');
            const phoneEntry = `${new Date().toLocaleString('zh-CN')} - ${phone}\n`;
            fs.appendFileSync(phoneFile, phoneEntry, 'utf8');
            console.log(`📱 手机号已追加到: ${phoneFile}`);

            // 保存当前登录的 Cookie（用于后续使用）
            const currentLoginFile = path.join(__dirname, 'current_login.json');
            fs.writeFileSync(currentLoginFile, JSON.stringify(loginData, null, 2), 'utf8');
            console.log(`🔑 当前登录信息已保存到: current_login.json`);

        } catch (error) {
            console.warn(`⚠️  保存登录信息失败: ${error.message}`);
        }
    }

    /**
     * 等待用户手动完成滑块验证
     * @param {Page} page - Puppeteer 页面对象
     * @param {number} maxWait - 最大等待时间（秒），默认 120 秒
     */
    async waitForManualVerification(page, maxWait = 120) {
        console.log('\n⏳ 等待手动完成滑块验证...');
        console.log('💡 提示：您可以在浏览器窗口中手动操作页面');
        console.log('   包括：滑动验证码、点击按钮、输入内容等');
        console.log(`⏱️  最长等待时间: ${maxWait} 秒`);
        
        const startTime = Date.now();
        const maxWaitMs = maxWait * 1000;
        const checkInterval = 2000; // 每2秒检查一次
        
        while (Date.now() - startTime < maxWaitMs) {
            const currentUrl = page.url();
            
            // 检查是否已离开验证页面（验证完成）
            if (!currentUrl.includes('psnl_verification.html')) {
                if (currentUrl.includes('login.html')) {
                    console.log('\n✅ 检测到已返回登录页面，验证可能已完成');
                    await page.waitForTimeout(2000); // 等待页面稳定
                    return true;
                }
            }
            
            // 检查验证元素是否还存在
            const captchaStillVisible = await page.evaluate(() => {
                // 检查常见的验证码元素
                const selectors = [
                    '.slider-wrapper',
                    '.captcha',
                    '.slider',
                    '.verify',
                    '[class*="captcha"]',
                    '[class*="slider"]',
                    '[class*="verify"]'
                ];
                
                for (const selector of selectors) {
                    const element = document.querySelector(selector);
                    if (element && element.offsetParent !== null) {
                        return true;
                    }
                }
                
                // 检查页面文本
                const bodyText = document.body.textContent || '';
                if (/滑动验证|拖动验证|完成验证|请完成|拖动滑块/.test(bodyText)) {
                    return true;
                }
                
                return false;
            });
            
            // 如果不在验证页面且没有验证元素，可能已完成
            if (!currentUrl.includes('psnl_verification.html') && !captchaStillVisible) {
                await page.waitForTimeout(2000); // 再次确认
                const finalCheck = await page.evaluate(() => {
                    const selectors = ['.slider-wrapper', '.captcha', '.slider', '.verify'];
                    for (const selector of selectors) {
                        const element = document.querySelector(selector);
                        if (element && element.offsetParent !== null) {
                            return true;
                        }
                    }
                    return false;
                });
                
                if (!finalCheck) {
                    console.log('\n✅ 滑块验证已完成');
                    return true;
                }
            }
            
            // 显示剩余时间
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const remaining = maxWait - elapsed;
            if (remaining > 0 && remaining % 10 === 0) {
                console.log(`⏳ 仍在等待手动验证完成... (剩余 ${remaining} 秒)`);
            }
            
            await page.waitForTimeout(checkInterval);
        }
        
        throw new Error(`手动验证超时：未在 ${maxWait} 秒内完成验证`);
    }

    /**
     * 从 Cookie 数组中提取指定名称的 Cookie 值
     * @param {Array} cookies - Cookie 数组
     * @param {string} name - Cookie 名称
     * @returns {string|null} - Cookie 值
     */
    extractCookieValue(cookies, name) {
        const cookie = cookies.find(c => c.name === name);
        return cookie ? cookie.value : null;
    }

    /**
     * 保存成功登录的号码列表
     * @param {Array} successPhones - 成功登录的号码列表
     * @param {number} totalAttempts - 总申请号码数
     */
    saveSuccessPhones(successPhones, totalAttempts) {
        try {
            const successFile = path.join(__dirname, 'success_phones.json');
            const statsFile = path.join(__dirname, 'batch_stats.json');
            
            const stats = {
                total_attempts: totalAttempts,
                success_count: successPhones.length,
                failure_count: totalAttempts - successPhones.length,
                success_rate: totalAttempts > 0 ? ((successPhones.length / totalAttempts) * 100).toFixed(2) + '%' : '0%',
                generated_at: new Date().toISOString(),
                success_phones: successPhones
            };
            
            // 保存成功号码列表
            fs.writeFileSync(successFile, JSON.stringify(successPhones, null, 2), 'utf8');
            console.log(`\n💾 成功号码已保存到: ${successFile}`);
            
            // 保存统计信息
            fs.writeFileSync(statsFile, JSON.stringify(stats, null, 2), 'utf8');
            console.log(`📊 统计信息已保存到: ${statsFile}`);
            
            // 同时保存为简单的文本文件（只包含手机号）
            const successTextFile = path.join(__dirname, 'success_phones.txt');
            const phoneList = successPhones.map(item => item.phone).join('\n');
            fs.writeFileSync(successTextFile, phoneList, 'utf8');
            console.log(`📱 成功号码列表已保存到: ${successTextFile}`);
            
        } catch (error) {
            console.warn(`⚠️  保存成功号码失败: ${error.message}`);
        }
    }
}

// 主程序
async function main() {
    const maxAttempts = 10; // 固定循环10次
    const successPhones = []; // 成功登录的号码列表
    let totalAttempts = 0; // 总申请号码数
    
    console.log('='.repeat(60));
    console.log(`🎯 批量测试登录号码`);
    console.log(`📊 循环次数：${maxAttempts} 次`);
    console.log(`📈 目标：统计有多少个号码可以成功登录`);
    console.log('='.repeat(60));
    
    // 配置滑块验证方案
    const login = new PDDCompleteLogin({
        // 选择方案：'manual'(手动) | 'tujian'(图鉴) | 'cv'(Python) | '2captcha'
        sliderMethod: 'tujian',  // 使用图鉴平台
        
        // 图鉴账号配置（使用图鉴方案时必需）
        tujianUsername: 'baixingyu',  // 替换为你的图鉴用户名
        tujianPassword: 'Qwer1234',   // 替换为你的图鉴密码
        
        // 手动模式：设置为 true 时，检测到滑块会暂停，等待您手动操作
        // manualMode: true,  // 取消注释此行以启用手动模式
        
        // 批量模式：启用批量模式
        batchMode: true
    });
    
    // 循环执行登录，固定10次
    for (let attemptNumber = 1; attemptNumber <= maxAttempts; attemptNumber++) {
        console.log('\n' + '='.repeat(60));
        console.log(`🔄 第 ${attemptNumber}/${maxAttempts} 次尝试`);
        console.log(`📊 当前进度: ${successPhones.length} 个成功，已申请 ${totalAttempts} 个号码`);
        console.log('='.repeat(60));
        
        try {
            const result = await login.login();
            totalAttempts++; // 每次登录尝试都算作申请了一个号码
            
            if (result.success) {
                console.log('\n🎉 登录成功！');
                console.log(`📱 使用的手机号: ${result.phone}`);
                console.log(`🔑 验证码: ${result.code}`);
                
                // 保存成功的信息
                successPhones.push({
                    phone: result.phone,
                    code: result.code,
                    login_time: new Date().toISOString(),
                    attempt_number: attemptNumber,
                    cookies: result.cookies
                });
                
                console.log(`\n✅ 当前成功号码数量: ${successPhones.length}`);
            } else {
                console.log('\n❌ 登录失败');
                console.log(`   错误信息: ${result.error}`);
                
                if (result.phone) {
                    // 释放手机号
                    console.log('📱 释放失败的手机号...');
                    try {
                        await login.smsApi.releasePhone(result.phone);
                    } catch (e) {
                        console.warn(`⚠️  释放手机号失败: ${e.message}`);
                    }
                }
            }
        } catch (error) {
            console.error(`\n❌ 第 ${attemptNumber} 次尝试出现异常:`, error.message);
            totalAttempts++; // 即使异常也计入尝试次数
            
            // 如果有手机号，尝试释放
            if (login.phoneNumber) {
                try {
                    await login.smsApi.releasePhone(login.phoneNumber);
                } catch (e) {
                    // 忽略释放失败的错误
                }
            }
        }
        
        // 在下次尝试前等待一段时间，避免请求过快（最后一次不需要等待）
        if (attemptNumber < maxAttempts) {
            console.log('\n⏳ 等待 5 秒后进行下次尝试...');
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
    
    // 显示最终统计信息
    console.log('\n' + '='.repeat(60));
    console.log('📊 测试完成 - 最终统计');
    console.log('='.repeat(60));
    console.log(`🔄 总循环次数: ${maxAttempts}`);
    console.log(`📱 总申请号码数: ${totalAttempts}`);
    console.log(`✅ 成功登录号码数: ${successPhones.length}`);
    console.log(`❌ 失败次数: ${totalAttempts - successPhones.length}`);
    console.log(`📈 成功率: ${totalAttempts > 0 ? ((successPhones.length / totalAttempts) * 100).toFixed(2) : 0}%`);
    console.log('='.repeat(60));
    
    // 保存成功号码列表
    if (successPhones.length > 0) {
        login.saveSuccessPhones(successPhones, totalAttempts);
        
        console.log('\n📋 成功登录的号码列表:');
        successPhones.forEach((item, index) => {
            console.log(`   ${index + 1}. ${item.phone} (验证码: ${item.code})`);
        });
    } else {
        console.log('\n⚠️  没有成功登录的号码');
    }
    
    console.log('\n✅ 所有任务完成！');
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { PDDCompleteLogin };

