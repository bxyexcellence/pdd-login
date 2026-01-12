#!/usr/bin/env node
/**
 * 拼多多验证码发送脚本 (简化版 - 使用浏览器 API)
 * 直接在浏览器环境中调用拼多多的 JavaScript 函数
 * 无需手动提取参数，也无需 Puppeteer
 * 
 * 注意：这个版本需要在浏览器控制台中运行，不是在 Node.js 中运行
 * 
 * 使用方法：
 * 1. 打开 https://mobile.yangkeduo.com/login.html
 * 2. 打开开发者工具 (F12) → Console
 * 3. 复制此脚本内容并粘贴到控制台
 * 4. 运行 sendCode('18214307694')
 */

// 这个脚本需要在浏览器环境中运行
if (typeof window === 'undefined') {
    console.error('❌ 此脚本需要在浏览器环境中运行');
    console.error('请打开拼多多登录页面，在浏览器控制台中运行此脚本');
} else {
    console.log('='.repeat(60));
    console.log('拼多多验证码发送工具 (浏览器版本)');
    console.log('='.repeat(60));

    /**
     * 发送验证码
     * @param {string} mobile - 手机号
     */
    async function sendCode(mobile = '18214307694') {
        try {
            console.log(`\n📱 准备发送验证码到: ${mobile}`);

            // 等待页面加载完成
            await waitForPageReady();

            // 查找 Vue 实例或组件
            const vueInstance = findVueInstance();
            
            if (!vueInstance) {
                throw new Error('无法找到 Vue 实例，请确保页面已完全加载');
            }

            console.log('✅ 找到 Vue 实例');

            // 尝试找到登录组件并调用 requestCaptcha 方法
            const loginComponent = findLoginComponent(vueInstance);
            
            if (loginComponent && loginComponent.requestCaptcha) {
                console.log('✅ 找到登录组件');
                
                // 设置手机号
                if (loginComponent.phoneNumber !== mobile) {
                    loginComponent.phoneNumber = mobile;
                    console.log(`✅ 已设置手机号: ${mobile}`);
                }

                // 检查手机号格式
                if (!loginComponent.checkPhoneNumber()) {
                    throw new Error('手机号格式不正确');
                }

                // 检查倒计时状态
                if (loginComponent.inCountDown) {
                    throw new Error('验证码正在发送中，请稍候...');
                }

                // 调用发送验证码方法
                console.log('⏳ 正在发送验证码...');
                const result = await loginComponent.requestCaptcha();
                
                console.log('\n✅ 验证码发送请求已提交');
                console.log('请检查手机短信');

                return result;
            } else {
                // 如果找不到组件，尝试直接操作 DOM
                console.log('⚠️  未找到登录组件，尝试直接操作 DOM...');
                return await sendCodeViaDOM(mobile);
            }

        } catch (error) {
            console.error('\n❌ 发送失败:', error.message);
            console.error(error);
            throw error;
        }
    }

    /**
     * 通过 DOM 操作发送验证码
     */
    async function sendCodeViaDOM(mobile) {
        // 查找手机号输入框
        const phoneInput = document.getElementById('user-mobile');
        if (!phoneInput) {
            throw new Error('无法找到手机号输入框 (#user-mobile)');
        }

        // 输入手机号
        phoneInput.value = mobile;
        phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
        phoneInput.dispatchEvent(new Event('change', { bubbles: true }));
        console.log(`✅ 已输入手机号: ${mobile}`);

        // 等待一下让页面更新
        await new Promise(resolve => setTimeout(resolve, 500));

        // 查找发送按钮
        const sendButton = document.getElementById('code-button');
        if (!sendButton) {
            throw new Error('无法找到"发送验证码"按钮 (#code-button)');
        }

        // 检查按钮是否可用
        if (sendButton.disabled) {
            throw new Error('按钮不可用，可能正在倒计时中');
        }

        // 点击按钮
        console.log('🔘 点击发送按钮...');
        sendButton.click();

        console.log('\n✅ 验证码发送请求已提交');
        console.log('请检查手机短信');

        return { success: true };
    }

    /**
     * 查找 Vue 实例
     */
    function findVueInstance() {
        // Vue 2
        const app = document.querySelector('#app');
        if (app && app.__vue__) {
            return app.__vue__;
        }

        // Vue 3
        if (app && app.__vue_app__) {
            return app.__vue_app__;
        }

        // 查找所有可能的 Vue 实例
        const allElements = document.querySelectorAll('*');
        for (let el of allElements) {
            if (el.__vue__) {
                return el.__vue__;
            }
            if (el.__vue_parent__) {
                return el.__vue_parent__;
            }
        }

        // 检查全局 Vue
        if (window.Vue) {
            return window.Vue;
        }

        return null;
    }

    /**
     * 查找登录组件
     */
    function findLoginComponent(vueInstance) {
        // 如果是根实例，查找子组件
        if (vueInstance.$children && vueInstance.$children.length > 0) {
            for (let child of vueInstance.$children) {
                if (child.requestCaptcha) {
                    return child;
                }
                // 递归查找
                const found = findLoginComponent(child);
                if (found) return found;
            }
        }

        // 检查当前实例
        if (vueInstance.requestCaptcha) {
            return vueInstance;
        }

        // 检查 $refs
        if (vueInstance.$refs) {
            for (let key in vueInstance.$refs) {
                const ref = vueInstance.$refs[key];
                if (ref && ref.requestCaptcha) {
                    return ref;
                }
            }
        }

        // 检查 store
        if (vueInstance.$store) {
            const store = vueInstance.$store;
            if (store.state && store.state.requestCaptcha) {
                return store.state;
            }
        }

        return null;
    }

    /**
     * 等待页面准备就绪
     */
    async function waitForPageReady() {
        return new Promise((resolve) => {
            if (document.readyState === 'complete') {
                resolve();
            } else {
                window.addEventListener('load', resolve);
            }
        });
    }

    // 将函数挂载到全局，方便调用
    window.sendPDDCode = sendCode;

    console.log('\n✅ 脚本已加载');
    console.log('\n使用方法:');
    console.log('  sendPDDCode("18214307694")');
    console.log('  或');
    console.log('  sendPDDCode()  // 使用默认手机号 18214307694');
    console.log('\n💡 提示: 你也可以直接在页面上输入手机号，然后运行 sendPDDCode()');
    console.log('='.repeat(60));

    // 如果提供了命令行参数（在 Node.js 中）
    if (typeof process !== 'undefined' && process.argv && process.argv.length > 2) {
        const mobile = process.argv[2];
        sendCode(mobile).catch(console.error);
    }
}

