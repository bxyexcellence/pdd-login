#!/usr/bin/env node
/**
 * 测试验证码提取功能
 */

const { SMSReceiveAPI } = require('./receive_sms_api');

// 测试短信格式
const testMessage = '【拼多多】您正在登录拼多多，验证码是421711，切勿泄露给他人，工作人员也不会索取。请于5分钟内完成验证，若非本人操作，请忽略本短信。';

console.log('测试短信内容:');
console.log(testMessage);
console.log('\n' + '='.repeat(60));

const api = new SMSReceiveAPI();

// 提取验证码
const code = api.extractVerificationCode(testMessage);

if (code) {
    console.log(`✅ 成功提取验证码: ${code}`);
    console.log(`✅ 验证码长度: ${code.length} 位`);
} else {
    console.log('❌ 无法提取验证码');
}

// 测试其他可能的格式
const testCases = [
    '【拼多多】您正在登录拼多多，验证码是421711，切勿泄露给他人',
    '验证码是 421711',
    '验证码：421711',
    '验证码为421711',
    '您的验证码是421711',
    'code: 421711',
    '验证码 421711',
    '421711',
];

console.log('\n' + '='.repeat(60));
console.log('测试其他格式:');
console.log('='.repeat(60));

testCases.forEach((msg, index) => {
    const extracted = api.extractVerificationCode(msg);
    console.log(`${index + 1}. "${msg.substring(0, 30)}..."`);
    console.log(`   提取结果: ${extracted || '未提取到'}`);
});

