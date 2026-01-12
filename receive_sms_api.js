#!/usr/bin/env node
/**
 * 短信接收 API 工具
 * 基于 https://www.eomsg.com/api.html
 */

const https = require('https');
const http = require('http');
const fs = require('fs');

class SMSReceiveAPI {
    constructor(token) {
        this.token = token || this.loadToken();
        this.baseUrl = 'api.eomsg.com'; // 根据文档应该是这个域名
        this.path = '/zc/data.php';
    }

    /**
     * 从文件加载 token
     */
    loadToken() {
        try {
            // 先尝试从 JSON 文件读取
            if (fs.existsSync('token.json')) {
                const data = JSON.parse(fs.readFileSync('token.json', 'utf8'));
                return data.token;
            }
            // 再尝试从文本文件读取
            if (fs.existsSync('token.txt')) {
                return fs.readFileSync('token.txt', 'utf8').trim();
            }
            throw new Error('Token 文件不存在');
        } catch (error) {
            console.error('❌ 加载 token 失败:', error.message);
            throw error;
        }
    }

    /**
     * 发送 API 请求
     */
    async request(params) {
        // 手动构建查询参数
        let queryParts = [`token=${encodeURIComponent(this.token)}`];
        
        for (const [key, value] of Object.entries(params)) {
            if (value !== undefined && value !== null) {
                if (key === 'keyWord') {
                    // 关键字使用 encodeURIComponent 编码（HTTP 请求必须），但记录为未编码
                    // 实际发送时会编码，但 API 服务器应该能正确解码
                    queryParts.push(`${key}=${encodeURIComponent(String(value))}`);
                } else {
                    // 其他参数正常编码
                    queryParts.push(`${key}=${encodeURIComponent(String(value))}`);
                }
            }
        }

        const queryString = queryParts.join('&');
        
        // 记录请求日志（显示 keyWord 的原始值）
        if (params.keyWord) {
            console.log(`📡 API 请求: ${params.code || 'unknown'} - keyWord: ${params.keyWord}`);
        } else {
            console.log(`📡 API 请求: ${params.code || 'unknown'}`);
        }
        
        return new Promise((resolve, reject) => {
            // 构建完整的请求路径
            const options = {
                hostname: this.baseUrl,
                port: 80,
                path: `${this.path}?${queryString}`,
                method: 'GET'
            };

            const req = http.request(options, (res) => {
                let data = '';

                res.on('data', (chunk) => {
                    data += chunk;
                });

                res.on('end', () => {
                    if (data.startsWith('ERROR:')) {
                        console.error(`❌ API 响应错误: ${data.substring(0, 100)}`);
                        reject(new Error(data));
                    } else {
                        // 记录成功响应（限制长度避免日志过长）
                        const responsePreview = data.length > 100 ? data.substring(0, 100) + '...' : data;
                        console.log(`✅ API 响应: ${responsePreview}`);
                        resolve(data);
                    }
                });
            });

            req.on('error', (error) => {
                console.error(`❌ API 请求失败: ${error.message}`);
                reject(error);
            });

            req.end();
        });
    }

    /**
     * 查询余额
     */
    async getBalance() {
        try {
            const balance = await this.request({ code: 'leftAmount' });
            return parseFloat(balance);
        } catch (error) {
            throw new Error(`查询余额失败: ${error.message}`);
        }
    }

    /**
     * 清理关键字，移除特殊字符
     * @param {string} keyWord - 原始关键字
     * @returns {string} - 清理后的关键字
     */
    cleanKeyWord(keyWord) {
        if (!keyWord) return '';
        // 移除可能的特殊字符（如标点符号），只保留中文、英文、数字
        // 拼多多的短信关键字通常只需要品牌名，不需要特殊符号
        let cleaned = keyWord.trim();
        
        // 移除常见特殊字符（但保留中文、英文、数字）
        // 如果API说不能包含特殊字符，可能需要移除所有非中英文数字字符
        cleaned = cleaned.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
        
        // 如果清理后为空，返回原值
        return cleaned || keyWord.trim();
    }

    /**
     * 获取手机号
     * @param {Object} options - 获取号码的选项
     * @param {string} options.keyWord - 短信关键词（必填），如"拼多多"
     * @param {string} options.phone - 指定的号码（可选）
     * @param {string} options.province - 省份（可选）
     * @param {string} options.cardType - 卡类型：实卡/虚卡/全部（可选）
     */
    async getPhone(options = {}) {
        try {
            const { keyWord, phone, province, cardType } = options;
            
            if (!keyWord) {
                throw new Error('keyWord 参数是必需的');
            }

            const params = {
                code: 'getPhone',
                keyWord: keyWord  // 直接使用，不编码
            };

            if (phone) params.phone = phone;
            if (province) params.province = province;
            if (cardType) params.cardType = cardType;

            const phoneNumber = await this.request(params);
            return phoneNumber.trim();
        } catch (error) {
            throw new Error(`获取手机号失败: ${error.message}`);
        }
    }

    /**
     * 获取短信
     * @param {string} phone - 手机号（必填）
     * @param {string} keyWord - 短信关键词（必填），如"拼多多"
     * @param {number} maxWait - 最大等待时间（秒），默认60秒
     * @param {number} interval - 轮询间隔（秒），默认3秒
     */
    async getMsg(phone, keyWord, maxWait = 60, interval = 3) {
        try {
            if (!phone || !keyWord) {
                throw new Error('phone 和 keyWord 参数都是必需的');
            }

            const startTime = Date.now();
            const maxWaitMs = maxWait * 1000;

            console.log(`\n⏳ 等待接收短信（手机号: ${phone}，关键词: ${keyWord}）...`);
            console.log(`⏱️  最长等待时间: ${maxWait}秒，轮询间隔: ${interval}秒`);

            while (Date.now() - startTime < maxWaitMs) {
                try {
                    const msg = await this.request({
                        code: 'getMsg',
                        phone: phone,
                        keyWord: keyWord  // 直接使用，不编码
                    });

                    if (msg.includes('尚未收到')) {
                        // 等待一段时间后继续查询
                        process.stdout.write('.');
                        await new Promise(resolve => setTimeout(resolve, interval * 1000));
                        continue;
                    } else {
                        console.log('\n✅ 收到短信!');
                        return msg.trim();
                    }
                } catch (error) {
                    if (error.message.includes('尚未收到')) {
                        process.stdout.write('.');
                        await new Promise(resolve => setTimeout(resolve, interval * 1000));
                        continue;
                    }
                    throw error;
                }
            }

            throw new Error('超时：未收到短信');
        } catch (error) {
            throw new Error(`获取短信失败: ${error.message}`);
        }
    }

    /**
     * 从短信中提取验证码
     * @param {string} message - 短信内容
     * @returns {string|null} - 验证码（通常是4-6位数字）
     * 
     * 拼多多短信格式示例：
     * 【拼多多】您正在登录拼多多，验证码是421711，切勿泄露给他人...
     */
    extractVerificationCode(message) {
        // 常见的验证码格式：4-6位数字
        const patterns = [
            /验证码[是为][，,：:]\s*(\d{4,6})/,  // 验证码是421711 或 验证码为123456
            /验证码[：:]\s*(\d{4,6})/,           // 验证码：123456
            /验证码\s*[是为]\s*(\d{4,6})/,       // 验证码是 421711（空格）
            /code[：:]\s*(\d{4,6})/i,           // code: 123456
            /(\d{6})/,                          // 优先匹配6位数字（拼多多通常是6位）
            /(\d{4,6})/                         // 最后的兜底：提取4-6位数字
        ];

        for (const pattern of patterns) {
            const match = message.match(pattern);
            if (match && match[1]) {
                const code = match[1];
                // 验证码通常是4-6位，如果是6位优先返回
                if (code.length >= 4 && code.length <= 6) {
                    return code;
                }
            }
        }

        return null;
    }

    /**
     * 释放号码
     * @param {string} phone - 手机号
     */
    async releasePhone(phone) {
        try {
            const result = await this.request({
                code: 'release',
                phone: phone
            });
            return result;
        } catch (error) {
            // 释放失败也不抛出错误，按文档说明跳过即可
            console.warn(`⚠️  释放号码失败: ${error.message}`);
            return null;
        }
    }

    /**
     * 拉黑号码
     * @param {string} phone - 手机号
     */
    async blockPhone(phone) {
        try {
            const result = await this.request({
                code: 'block',
                phone: phone
            });
            return result;
        } catch (error) {
            console.warn(`⚠️  拉黑号码失败: ${error.message}`);
            return null;
        }
    }
}

// 测试函数
async function test() {
    console.log('='.repeat(60));
    console.log('短信接收 API 测试');
    console.log('='.repeat(60));

    try {
        const api = new SMSReceiveAPI();
        
        // 1. 查询余额
        console.log('\n📊 查询余额...');
        const balance = await api.getBalance();
        console.log(`✅ 余额: ${balance} 元`);

        // 2. 获取手机号（用于拼多多）
        console.log('\n📱 获取手机号（关键词：拼多多）...');
        const phone = await api.getPhone({
            keyWord: '拼多多',
            cardType: '全部'
        });
        console.log(`✅ 获取到手机号: ${phone}`);
        console.log('💡 提示：短信格式应为：【拼多多】您正在登录拼多多，验证码是XXXXXX...');

        // 3. 获取短信（示例）
        // console.log('\n📨 获取短信（关键词：拼多多）...');
        // const message = await api.getMsg(phone, '拼多多', 120, 3);
        // console.log(`✅ 收到短信: ${message}`);
        // 
        // const code = api.extractVerificationCode(message);
        // if (code) {
        //     console.log(`✅ 提取到验证码: ${code}`);
        // } else {
        //     console.log('⚠️  无法提取验证码，请手动查看短信');
        // }

        // 4. 释放号码
        // await api.releasePhone(phone);

    } catch (error) {
        console.error('❌ 测试失败:', error.message);
    }
}

// 如果直接运行此文件，执行测试
if (require.main === module) {
    test().catch(console.error);
}

module.exports = { SMSReceiveAPI };

