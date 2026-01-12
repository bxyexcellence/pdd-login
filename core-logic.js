/**
 * 拼多多登录核心逻辑提取
 * 基于混淆代码分析得出的关键流程
 */

// ==========================================
// 1. 发送验证码核心逻辑
// ==========================================

/**
 * 发送验证码
 * @param {Object} params - 请求参数
 * @returns {Promise}
 */
async function requestCaptcha(params) {
    const {
        phoneNumber,           // 手机号
        countryData,           // 国家数据 {id, tel_code}
        antiContent,          // 反爬虫内容（screen_token）
        fingerprintParam,     // 设备指纹参数
        service              // API 服务实例
    } = params;

    // 1. 验证手机号
    if (!validatePhoneNumber(phoneNumber)) {
        throw new Error('手机号格式不正确');
    }

    // 2. 构建请求参数
    const requestParams = {
        platform: JSON.stringify(fingerprintParam.platformType),
        fingerprint: JSON.stringify(fingerprintParam.baseData),
        touchevent: JSON.stringify(fingerprintParam.touchEvent),
        mobile: phoneNumber,
        screen_token: antiContent,
        country_id: countryData?.id || 1,
        tel_code: countryData?.tel_code || 86
    };

    // 3. 调用 API
    try {
        const response = await service.getCaptcha(requestParams);
        
        // 4. 处理响应
        if (response.need_call) {
            // 需要语音验证码
            return {
                success: true,
                type: 'voice',
                maskPhone: response.mobile_des
            };
        } else {
            // 短信验证码发送成功
            return {
                success: true,
                type: 'sms'
            };
        }
    } catch (error) {
        // 错误码 40003 等特殊处理
        if (error.errorCode === 40003) {
            throw new Error('发送失败，请稍后重试');
        }
        throw error;
    }
}

// ==========================================
// 2. 登录核心逻辑
// ==========================================

/**
 * 手机号登录
 * @param {Object} params - 登录参数
 * @returns {Promise}
 */
async function login(params) {
    const {
        phoneNumber,          // 手机号
        verificationCode,     // 验证码（6位）
        countryData,          // 国家数据
        antiContent,         // 反爬虫内容
        service,             // API 服务实例
        loginType,           // 登录类型（可选：'login_auth'）
        isHtjEnv             // 是否为 htj 环境
    } = params;

    // 1. 验证输入
    if (!validatePhoneNumber(phoneNumber)) {
        throw new Error('手机号格式不正确');
    }
    if (!verificationCode || verificationCode.length !== 6) {
        throw new Error('验证码格式不正确');
    }

    // 2. 构建登录参数
    const loginParams = {
        mobile: phoneNumber,
        code: verificationCode,
        anti_content: antiContent,
        add_cookie: true,
        support_enhance_type: '...', // 需要从实际代码中获取
        login_app_id: isHtjEnv ? 1043 : 155,
        country_id: countryData?.id || 1,
        tel_code: countryData?.tel_code || 86
    };

    // 3. 如果是 login_auth 类型，添加额外参数
    if (loginType === 'login_auth') {
        loginParams.generate_ticket = true;
    }

    // 4. 调用登录 API
    try {
        const response = await service.login(loginParams);
        
        // 5. 处理登录成功
        return handleLoginSuccess(response, isHtjEnv);
    } catch (error) {
        // 6. 处理各种错误码
        return handleLoginError(error);
    }
}

// ==========================================
// 3. 错误码处理
// ==========================================

const ERROR_CODES = {
    NEED_VERIFY: 54002,        // 需要身份验证
    LOGIN_ERROR: 54003,        // 登录错误
    LOGIN_FAILED: 54004,       // 登录不成功
    ACCOUNT_FROZEN_ALERT: 43054, // 账号冻结提示
    ACCOUNT_FROZEN: 54008,     // 账号已冻结
    NEED_OWNER_VERIFY: 54015,  // 需要验证所有者
    CAPTCHA_FAILED: 40003,     // 验证码发送失败
    GENERAL_ERROR: 43061       // 一般错误
};

/**
 * 处理登录错误
 */
function handleLoginError(error) {
    const errorCode = error.errorCode;
    const errorData = error.response?.data || {};

    switch (errorCode) {
        case ERROR_CODES.NEED_VERIFY:
            // 跳转到身份验证页面
            return {
                success: false,
                redirect: `psnl_verification.html?VerifyAuthToken=${errorData.verify_auth_token}&from=${encodeURIComponent(location.href)}`
            };

        case ERROR_CODES.LOGIN_ERROR:
            // 跳转到登录错误页面
            return {
                success: false,
                redirect: `login_error.html?ttl=${errorData.verify_ttl}&from=${encodeURIComponent(location.href)}`
            };

        case ERROR_CODES.ACCOUNT_FROZEN:
            // 显示账号冻结对话框
            return {
                success: false,
                error: '账号已冻结',
                needUnfreeze: true,
                errorMsg: errorData.error_msg || errorData.msg_in_others
            };

        case ERROR_CODES.ACCOUNT_FROZEN_ALERT:
            // 跳转到账号冻结提示页面
            return {
                success: false,
                redirect: `/psnl_account_freeze_alert.html?error_code=${errorCode}&dd_id=${errorData.dd_id}`
            };

        case ERROR_CODES.NEED_OWNER_VERIFY:
            // 跳转到所有者验证页面
            return {
                success: false,
                redirect: `/login_verification_owner.html?verify_auth_token=${errorData.verify_auth_token}&from=${encodeURIComponent(location.href)}&mobile_des=${errorData.mobile_des}&n_pic=${errorData.avatar}&nick_name=${errorData.nick_name}`
            };

        default:
            return {
                success: false,
                error: errorData.error_msg || '登录失败，请稍后再试'
            };
    }
}

// ==========================================
// 4. 登录成功处理
// ==========================================

/**
 * 处理登录成功
 */
function handleLoginSuccess(response, isHtjEnv) {
    const { uid, uin = '' } = response;

    // 保存 Cookie
    if (isHtjEnv) {
        setCookie('UID', uid, { maxAge: 86400000 });
        setCookie('UIN', uin, { maxAge: 86400000, SameSite: 'None', Secure: true });
    } else {
        // 其他环境的 Cookie 设置方式
        setCookie('UID', uid);
        setCookie('UIN', uin);
    }

    return {
        success: true,
        uid,
        uin,
        data: response
    };
}

// ==========================================
// 5. 辅助函数
// ==========================================

/**
 * 验证手机号
 */
function validatePhoneNumber(phone, isInternational = false) {
    if (!phone) return false;
    
    if (isInternational) {
        // 国际号码：只要有值即可（具体验证由后端处理）
        return phone.trim().length > 0;
    } else {
        // 中国手机号：11位数字，以1开头
        return /^1\d{10}$/.test(phone.trim());
    }
}

/**
 * 设置 Cookie
 */
function setCookie(name, value, options = {}) {
    const { maxAge, SameSite, Secure } = options;
    let cookieStr = `${name}=${value}`;
    
    if (maxAge) {
        const date = new Date();
        date.setTime(date.getTime() + maxAge);
        cookieStr += `; expires=${date.toUTCString()}`;
    }
    
    if (SameSite) {
        cookieStr += `; SameSite=${SameSite}`;
    }
    
    if (Secure) {
        cookieStr += `; Secure`;
    }
    
    document.cookie = cookieStr;
}

// ==========================================
// 6. 倒计时管理
// ==========================================

/**
 * 验证码倒计时管理
 */
class CountDownManager {
    constructor() {
        this.count = 60;
        this.timer = null;
        this.storageKey = 'MobileCD';
    }

    /**
     * 开始倒计时
     */
    start(phoneNumber) {
        this.count = 60;
        this.store(phoneNumber);
        
        this.timer = setInterval(() => {
            this.count--;
            if (this.count <= 0) {
                this.stop();
            }
        }, 1000);
    }

    /**
     * 停止倒计时
     */
    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        this.clear();
    }

    /**
     * 存储倒计时状态
     */
    store(phoneNumber) {
        try {
            const data = {
                expireTime: (Date.now() + 60000).toString(),
                telephone: phoneNumber
            };
            localStorage.setItem(this.storageKey, JSON.stringify(data));
        } catch (e) {
            console.error('存储失败', e);
        }
    }

    /**
     * 恢复倒计时状态
     */
    restore() {
        try {
            const data = JSON.parse(localStorage.getItem(this.storageKey) || '{}');
            if (data.expireTime) {
                const remaining = Math.floor((parseInt(data.expireTime) - Date.now()) / 1000);
                if (remaining > 0) {
                    this.count = remaining;
                    return true;
                } else {
                    this.clear();
                }
            }
        } catch (e) {
            console.error('恢复失败', e);
        }
        return false;
    }

    /**
     * 清除存储
     */
    clear() {
        try {
            localStorage.removeItem(this.storageKey);
        } catch (e) {
            console.error('清除失败', e);
        }
    }

    /**
     * 获取剩余秒数
     */
    getRemainingSeconds() {
        return this.count;
    }
}

// ==========================================
// 7. 使用示例
// ==========================================

/**
 * 完整登录流程示例
 */
async function completeLoginFlow(phoneNumber, verificationCode, countryData = null) {
    // 1. 初始化服务（这里需要实际的 API 服务实现）
    // const service = new ApiService();
    
    // 2. 获取反爬虫内容（需要实际的实现）
    // const antiContent = await getAntiContent();
    
    // 3. 收集设备指纹（需要实际的实现）
    // const fingerprintParam = collectFingerprint();
    
    // 4. 发送验证码
    try {
        const captchaResult = await requestCaptcha({
            phoneNumber,
            countryData: countryData || { id: 1, tel_code: 86 },
            antiContent: '...', // 实际的反爬虫内容
            fingerprintParam: {}, // 实际的指纹参数
            service: null // 实际的 API 服务
        });
        
        console.log('验证码发送结果:', captchaResult);
        
        // 5. 等待用户输入验证码后，执行登录
        const loginResult = await login({
            phoneNumber,
            verificationCode,
            countryData: countryData || { id: 1, tel_code: 86 },
            antiContent: '...', // 实际的反爬虫内容
            service: null, // 实际的 API 服务
            isHtjEnv: false
        });
        
        console.log('登录结果:', loginResult);
        return loginResult;
    } catch (error) {
        console.error('登录流程错误:', error);
        throw error;
    }
}

// 导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        requestCaptcha,
        login,
        handleLoginError,
        handleLoginSuccess,
        validatePhoneNumber,
        CountDownManager,
        ERROR_CODES
    };
}

