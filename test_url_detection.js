#!/usr/bin/env node
/**
 * 测试 URL 检测功能
 */

const puppeteer = require('puppeteer');

async function testUrlDetection() {
    console.log('='.repeat(60));
    console.log('URL 检测测试');
    console.log('='.repeat(60));

    const browser = await puppeteer.launch({
        headless: false,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();

    // 监听 URL 变化
    page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) {
            const url = frame.url();
            console.log(`\n📍 URL 变化: ${url}`);
            
            if (url.includes('psnl_verification.html')) {
                console.log('✅ 检测到验证页面！');
                
                // 提取 VerifyAuthToken
                const tokenMatch = url.match(/VerifyAuthToken=([^&]+)/);
                if (tokenMatch) {
                    console.log(`🔑 VerifyAuthToken: ${tokenMatch[1]}`);
                }
            }
        }
    });

    // 测试 URL
    const testUrls = [
        'https://mobile.yangkeduo.com/login.html',
        'https://mobile.yangkeduo.com/psnl_verification.html?VerifyAuthToken=XOeuKiwDgrRkGYxPr_HvNA2a15ea0aa6011d69c&from=...'
    ];

    for (const url of testUrls) {
        console.log(`\n访问: ${url}`);
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
    }

    console.log('\n✅ 测试完成');
    await browser.close();
}

testUrlDetection().catch(console.error);

