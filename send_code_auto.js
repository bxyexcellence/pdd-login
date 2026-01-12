#!/usr/bin/env node
/**
 * 拼多多验证码发送脚本 (自动化版本)
 * 使用 Puppeteer 自动提取参数并发送验证码
 * 无需手动从浏览器提取参数
 */

const puppeteer = require('puppeteer');

class PDDAutoCodeSender {
    constructor() {
        this.mobile = '18214307694';
        this.loginUrl = 'https://mobile.yangkeduo.com/login.html?from=https%3A%2F%2Fmobile.yangkeduo.com%2Fpersonal.html%3Frefer_page_name%3Dsetting%26refer_page_id%3D10134_1768036325330_x4ja97z5q3%26refer_page_sn%3D10134&refer_page_name=psnl_verification&refer_page_id=10390_1768037538938_98t6of7r2i&refer_page_sn=10390&_x_no_login_launch=1';
    }

    /**
     * 发送验证码（全自动）
     */
    async sendVerificationCode() {
        console.log('='.repeat(60));
        console.log('拼多多验证码发送工具 (自动化版本)');
        console.log('='.repeat(60));
        console.log(`\n📱 目标手机号: ${this.mobile}`);
        console.log('🌐 正在启动浏览器...\n');

        let browser;
        let page;

        try {
            // 启动浏览器
            const launchOptions = {
                headless: false, // 显示浏览器窗口，方便调试
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu'
                ],
                defaultViewport: {
                    width: 390,
                    height: 844,
                    deviceScaleFactor: 3,
                    isMobile: true,
                    hasTouch: true
                },
                timeout: 60000, // 增加超时时间到60秒
                handleSIGINT: false,
                handleSIGTERM: false,
                handleSIGHUP: false
            };

            // 尝试使用系统已安装的 Chrome/Chromium
            try {
                browser = await puppeteer.launch(launchOptions);
            } catch (error) {
                console.log('⚠️  使用默认配置启动失败，尝试使用系统 Chrome...');
                // 尝试使用系统 Chrome
                launchOptions.executablePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
                try {
                    browser = await puppeteer.launch(launchOptions);
                } catch (error2) {
                    console.log('⚠️  使用系统 Chrome 失败，尝试其他路径...');
                    // macOS 其他可能的路径
                    const possiblePaths = [
                        '/Applications/Chromium.app/Contents/MacOS/Chromium',
                        '/usr/bin/google-chrome',
                        '/usr/bin/chromium',
                        '/usr/bin/chromium-browser'
                    ];
                    for (const path of possiblePaths) {
                        try {
                            launchOptions.executablePath = path;
                            browser = await puppeteer.launch(launchOptions);
                            console.log(`✅ 使用 ${path} 启动成功`);
                            break;
                        } catch (e) {
                            continue;
                        }
                    }
                    if (!browser) {
                        throw new Error('无法启动浏览器，请确保已安装 Chrome 或 Chromium');
                    }
                }
            }

            page = await browser.newPage();

            // 设置 User-Agent
            await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1');

            // 监听网络请求，拦截验证码请求
            let capturedRequest = null;
            const requestPromise = new Promise((resolve) => {
                page.on('request', (request) => {
                    const url = request.url();
                    if (url.includes('code/request') || url.includes('mobile/code')) {
                        console.log('✅ 检测到验证码请求:', url);
                        capturedRequest = {
                            url: url,
                            method: request.method(),
                            headers: request.headers(),
                            postData: request.postData()
                        };
                        resolve(capturedRequest);
                    }
                });
            });

            // 访问登录页面
            console.log('📄 正在加载登录页面...');
            try {
                await page.goto(this.loginUrl, {
                    waitUntil: 'networkidle2',
                    timeout: 60000 // 增加超时时间
                });
            } catch (error) {
                console.log('⚠️  networkidle2 超时，尝试使用 domcontentloaded...');
                await page.goto(this.loginUrl, {
                    waitUntil: 'domcontentloaded',
                    timeout: 60000
                });
            }

            console.log('✅ 页面加载完成');
            console.log('⏳ 等待页面准备就绪...\n');

            // 等待页面完全加载
            console.log('⏳ 等待页面准备就绪...');
            await page.waitForTimeout(5000);

            // 调试：输出页面标题和URL
            const pageTitle = await page.title();
            const pageUrl = page.url();
            console.log(`📄 页面标题: ${pageTitle}`);
            console.log(`🌐 页面URL: ${pageUrl}`);

            // 第一步：查找并点击"手机登录"按钮
            console.log('\n📱 第一步：查找"手机登录"按钮...');
            const phoneLoginSelectors = [
                'button:contains("手机登录")',
                'button:contains("手机号登录")',
                'button:contains("手机")',
                '[data-testid*="phone"]',
                '[data-testid*="mobile"]',
                '.phone-login',
                '#phone-login',
                'button[class*="phone"]',
                'button[class*="mobile"]',
                'a:contains("手机登录")',
                'a:contains("手机号登录")',
                '*[role="button"]:contains("手机")'
            ];

            let phoneLoginButton = null;
            let phoneLoginSelector = null;

            // 先尝试用 evaluate 查找包含"手机"文本的按钮
            const foundButtons = await page.evaluate(() => {
                const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
                return buttons
                    .filter(btn => {
                        const text = btn.textContent || btn.innerText || '';
                        return /手机|手机号|手机登录|手机号登录/.test(text.trim());
                    })
                    .map(btn => ({
                        tagName: btn.tagName,
                        id: btn.id,
                        className: btn.className,
                        text: (btn.textContent || btn.innerText || '').trim().substring(0, 50),
                        selector: btn.id ? `#${btn.id}` : btn.className ? `.${btn.className.split(' ')[0]}` : null
                    }));
            });

            if (foundButtons.length > 0) {
                console.log('✅ 找到可能的"手机登录"按钮:');
                foundButtons.forEach((btn, idx) => {
                    console.log(`   ${idx + 1}. ${btn.tagName} - "${btn.text}" (${btn.selector || '无选择器'})`);
                });

                // 尝试点击第一个找到的按钮
                phoneLoginButton = await page.evaluate((btn) => {
                    const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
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

                if (phoneLoginButton) {
                    console.log('✅ 已点击"手机登录"按钮');
                    await page.waitForTimeout(2000); // 等待页面切换
                }
            }

            // 如果没找到，尝试其他选择器
            if (!phoneLoginButton) {
                for (const selector of phoneLoginSelectors) {
                    try {
                        // 跳过 contains 选择器（Puppeteer 不支持）
                        if (selector.includes(':contains')) continue;
                        
                        const element = await page.$(selector);
                        if (element) {
                            await element.click();
                            console.log(`✅ 使用选择器 ${selector} 点击"手机登录"`);
                            phoneLoginButton = element;
                            phoneLoginSelector = selector;
                            await page.waitForTimeout(2000); // 等待页面切换
                            break;
                        }
                    } catch (e) {
                        continue;
                    }
                }
            }

            if (!phoneLoginButton) {
                // 输出所有按钮供调试
                const allButtons = await page.evaluate(() => {
                    const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
                    return buttons.map(btn => ({
                        tagName: btn.tagName,
                        id: btn.id,
                        className: btn.className,
                        text: (btn.textContent || btn.innerText || '').trim().substring(0, 50),
                        visible: btn.offsetParent !== null
                    })).filter(btn => btn.text || btn.id || btn.className);
                });
                
                console.log('\n⚠️  未找到"手机登录"按钮');
                console.log('📋 页面上找到的所有按钮:');
                console.log(JSON.stringify(allButtons.slice(0, 10), null, 2));
                console.log('\n💡 提示: 如果页面上没有"手机登录"按钮，可能已经是手机登录模式，继续执行...');
            } else {
                console.log('⏳ 等待登录表单加载...');
                await page.waitForTimeout(2000);
            }

            // 查找手机号输入框并输入
            console.log(`📝 正在查找并输入手机号: ${this.mobile}`);
            const phoneSelectors = [
                '#user-mobile',
                'input[type="tel"]',
                'input[placeholder*="手机"]',
                'input[placeholder*="手机号"]',
                'input[name="mobile"]',
                'input#mobile',
                'input.mobile',
                '[data-testid*="mobile"]',
                'input[autocomplete="tel"]'
            ];

            let phoneInput = null;
            let phoneSelector = null;
            for (const selector of phoneSelectors) {
                try {
                    const element = await page.$(selector);
                    if (element) {
                        phoneInput = element;
                        phoneSelector = selector;
                        console.log(`✅ 找到手机号输入框: ${selector}`);
                        break;
                    }
                } catch (e) {
                    continue;
                }
            }

            if (!phoneInput) {
                // 如果找不到，尝试等待更长时间
                console.log('⚠️  未找到手机号输入框，等待页面加载...');
                await page.waitForTimeout(5000);
                
                // 再次尝试
                for (const selector of phoneSelectors) {
                    try {
                        phoneInput = await page.$(selector);
                        if (phoneInput) {
                            phoneSelector = selector;
                            console.log(`✅ 找到手机号输入框: ${selector}`);
                            break;
                        }
                    } catch (e) {
                        continue;
                    }
                }
            }

            if (!phoneInput) {
                // 输出所有输入框供调试
                const allInputs = await page.evaluate(() => {
                    const inputs = Array.from(document.querySelectorAll('input'));
                    return inputs.map(inp => ({
                        id: inp.id,
                        type: inp.type,
                        name: inp.name,
                        placeholder: inp.placeholder,
                        className: inp.className
                    }));
                });
                console.log('🔍 页面上找到的所有输入框:');
                console.log(JSON.stringify(allInputs, null, 2));
                throw new Error('无法找到手机号输入框，请检查页面结构。已列出页面上所有输入框供参考。');
            }

            // 输入手机号
            await phoneInput.type(this.mobile, { delay: 100 });
            console.log(`✅ 已输入手机号: ${this.mobile}`);
            
            // 触发输入事件
            await page.evaluate((sel) => {
                const input = document.querySelector(sel);
                if (input) {
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    input.dispatchEvent(new Event('change', { bubbles: true }));
                }
            }, phoneSelector);

            // 查找并点击"发送验证码"按钮
            console.log('\n🔘 第二步：查找并点击"发送验证码"按钮...');
            
            // 先尝试用 evaluate 查找包含"发送验证码"或"获取验证码"文本的按钮
            const sendCodeButtons = await page.evaluate(() => {
                const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
                return buttons
                    .filter(btn => {
                        const text = btn.textContent || btn.innerText || '';
                        return /发送验证码|获取验证码|发送|获取|验证码/.test(text.trim()) && 
                               btn.offsetParent !== null; // 确保可见
                    })
                    .map(btn => ({
                        tagName: btn.tagName,
                        id: btn.id,
                        className: btn.className,
                        text: (btn.textContent || btn.innerText || '').trim().substring(0, 50),
                        disabled: btn.disabled,
                        selector: btn.id ? `#${btn.id}` : null
                    }));
            });

            if (sendCodeButtons.length > 0) {
                console.log('✅ 找到可能的"发送验证码"按钮:');
                sendCodeButtons.forEach((btn, idx) => {
                    console.log(`   ${idx + 1}. ${btn.tagName} - "${btn.text}" ${btn.disabled ? '(禁用)' : '(可用)'} (${btn.selector || '无ID'})`);
                });
            }

            const buttonSelectors = [
                '#code-button',
                'button#code-button',
                'button[class*="code"]',
                'button[class*="send"]',
                '[data-testid*="code"]',
                '[data-testid*="send"]',
                '.send-code',
                '.get-code',
                '#send-code',
                '#get-code'
            ];

            let sendButton = null;
            let sendButtonSelector = null;

            // 先尝试通过 ID 选择器
            for (const selector of buttonSelectors) {
                try {
                    const element = await page.$(selector);
                    if (element) {
                        const isVisible = await page.evaluate((el) => {
                            return el.offsetParent !== null && !el.disabled;
                        }, element);
                        
                        if (isVisible) {
                            sendButton = element;
                            sendButtonSelector = selector;
                            console.log(`✅ 找到发送按钮: ${selector}`);
                            break;
                        }
                    }
                } catch (e) {
                    continue;
                }
            }

            // 如果没找到，通过文本内容查找
            if (!sendButton && sendCodeButtons.length > 0) {
                const clickResult = await page.evaluate(() => {
                    const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
                    const found = buttons.find(b => {
                        const text = b.textContent || b.innerText || '';
                        return /发送验证码|获取验证码/.test(text.trim()) && 
                               b.offsetParent !== null && 
                               !b.disabled;
                    });
                    if (found) {
                        found.click();
                        return true;
                    }
                    return false;
                });

                if (clickResult) {
                    console.log('✅ 已点击"发送验证码"按钮（通过文本查找）');
                } else {
                    // 尝试等待按钮启用
                    console.log('⚠️  按钮可能被禁用，等待启用...');
                    await page.waitForTimeout(2000);
                    
                    const clickResult2 = await page.evaluate(() => {
                        const buttons = Array.from(document.querySelectorAll('button'));
                        const found = buttons.find(b => {
                            const text = b.textContent || b.innerText || '';
                            return /发送验证码|获取验证码/.test(text.trim());
                        });
                        if (found && !found.disabled) {
                            found.click();
                            return true;
                        }
                        return false;
                    });

                    if (!clickResult2) {
                        throw new Error('无法找到或点击"发送验证码"按钮（按钮可能被禁用或不存在）');
                    }
                    console.log('✅ 按钮已启用并点击');
                }
            } else if (sendButton) {
                // 点击找到的按钮
                await Promise.all([
                    requestPromise, // 等待请求被拦截
                    sendButton.click()
                ]);
                console.log('✅ 已点击"发送验证码"按钮');
            } else {
                // 输出所有按钮供调试
                const allButtons = await page.evaluate(() => {
                    const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
                    return buttons
                        .filter(btn => btn.offsetParent !== null)
                        .map(btn => ({
                            tagName: btn.tagName,
                            id: btn.id,
                            className: btn.className,
                            text: (btn.textContent || btn.innerText || '').trim().substring(0, 50),
                            disabled: btn.disabled
                        }));
                });
                
                console.log('\n❌ 无法找到"发送验证码"按钮');
                console.log('📋 页面上所有可见的按钮:');
                console.log(JSON.stringify(allButtons.slice(0, 15), null, 2));
                throw new Error('无法找到"发送验证码"按钮，请检查页面结构');
            }

            console.log('✅ 按钮点击完成');

            // 等待请求被拦截
            console.log('\n⏳ 等待服务器响应...');
            const timeout = setTimeout(() => {
                if (!capturedRequest) {
                    console.log('\n⚠️  超时：未检测到验证码请求');
                    console.log('可能的原因：');
                    console.log('1. 页面结构已变化');
                    console.log('2. 需要人工验证');
                    console.log('3. 网络问题');
                }
            }, 15000);

            await requestPromise;
            clearTimeout(timeout);

            // 解析请求数据
            if (capturedRequest && capturedRequest.postData) {
                const requestData = JSON.parse(capturedRequest.postData);
                console.log('\n📦 捕获到的请求数据:');
                console.log(JSON.stringify(requestData, null, 2));

                // 等待响应
                const response = await page.waitForResponse(
                    (response) => {
                        return response.url().includes('code/request') || 
                               response.url().includes('mobile/code');
                    },
                    { timeout: 10000 }
                );

                const responseData = await response.json();
                
                console.log('\n' + '='.repeat(60));
                console.log('📊 服务器响应');
                console.log('='.repeat(60));
                console.log(JSON.stringify(responseData, null, 2));

                // 判断是否成功：
                // 1. errorCode === 0 或 undefined/null
                // 2. 或者有 mobile_des 字段（表示发送成功）
                const hasMobileDes = !!responseData.mobile_des;
                const hasErrorCode = responseData.hasOwnProperty('errorCode');
                const errorCode = responseData.errorCode;
                
                const isSuccess = hasMobileDes || 
                                 errorCode === 0 || 
                                 (!hasErrorCode && responseData.need_call !== undefined);

                if (isSuccess || responseData.mobile_des) {
                    if (responseData.need_call) {
                        console.log('\n✅ 需要语音验证码');
                        console.log('💡 拼多多检测到异常，需要使用语音验证码');
                    } else {
                        console.log('\n✅ ✅ ✅ 验证码发送成功！');
                        console.log('📱 请查看手机短信（' + (responseData.mobile_des || this.mobile) + '）');
                    }
                    if (responseData.mobile_des) {
                        console.log(`📱 手机号: ${responseData.mobile_des}`);
                    }
                } else if (responseData.errorCode) {
                    console.log(`\n❌ 发送失败: 错误码 ${responseData.errorCode}`);
                    if (responseData.errorMsg) {
                        console.log(`   错误信息: ${responseData.errorMsg}`);
                    }
                } else {
                    // 如果没有明确的错误码，但有 mobile_des，也认为是成功
                    if (responseData.mobile_des) {
                        console.log('\n✅ ✅ ✅ 验证码发送成功！');
                        console.log('📱 请查看手机短信（' + responseData.mobile_des + '）');
                    } else {
                        console.log('\n⚠️  响应格式异常，请检查响应内容');
                    }
                }

                // 保持浏览器打开一段时间，让用户看到结果
                console.log('\n⏳ 浏览器将在 5 秒后关闭...');
                await page.waitForTimeout(5000);

                return responseData;
            } else {
                console.log('\n❌ 未能捕获到请求数据');
                return null;
            }

        } catch (error) {
            console.error('\n❌ 发生错误:', error.message);
            
            // 提供更详细的错误信息
            if (error.message.includes('socket hang up') || error.message.includes('ECONNRESET')) {
                console.error('\n💡 这可能是网络问题或 Chromium 下载失败导致的');
                console.error('解决方案：');
                console.error('1. 检查网络连接');
                console.error('2. 尝试使用系统已安装的 Chrome:');
                console.error('   - macOS: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
                console.error('   - Linux: /usr/bin/google-chrome 或 /usr/bin/chromium');
                console.error('3. 或者设置环境变量使用系统 Chrome:');
                console.error('   export PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true');
                console.error('   export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"');
                console.error('\n4. 或者尝试使用浏览器脚本版本（无需 Puppeteer）:');
                console.error('   打开 send_code_simple.js，在浏览器控制台中运行');
            } else if (error.message.includes('Cannot find')) {
                console.error('\n💡 找不到浏览器可执行文件');
                console.error('请确保已安装 Chrome 或 Chromium，或设置 PUPPETEER_EXECUTABLE_PATH 环境变量');
            } else {
                console.error('\n详细错误信息:');
                console.error(error.stack);
            }
            
            return null;
        } finally {
            if (browser) {
                try {
                    await browser.close();
                } catch (e) {
                    // 忽略关闭时的错误
                }
            }
        }
    }
}

// 主程序
async function main() {
    const sender = new PDDAutoCodeSender();
    await sender.sendVerificationCode();
}

// 运行
if (require.main === module) {
    main().catch((error) => {
        console.error('程序执行失败:', error);
        process.exit(1);
    });
}

module.exports = { PDDAutoCodeSender };

