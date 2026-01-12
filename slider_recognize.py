#!/usr/bin/env python3
"""
滑块验证图像识别
使用 OpenCV 进行模板匹配，找到滑块缺口位置
"""

import cv2
import numpy as np
import sys
import json
import requests
import base64
from io import BytesIO
from PIL import Image


def download_image(url, timeout=10):
    """下载图片"""
    try:
        response = requests.get(url, timeout=timeout)
        response.raise_for_status()
        return response.content
    except Exception as e:
        raise Exception(f"下载图片失败: {str(e)}")


def image_to_array(image_data):
    """将图片数据转换为numpy数组"""
    img = Image.open(BytesIO(image_data))
    # 转换为RGB格式（如果是RGBA需要转换）
    if img.mode == 'RGBA':
        img = img.convert('RGB')
    return np.array(img)


def decode_base64_image(base64_data):
    """解码Base64图片数据"""
    try:
        # 移除 data:image/xxx;base64, 前缀（如果有）
        if ',' in base64_data:
            base64_data = base64_data.split(',')[1]
        return base64.b64decode(base64_data)
    except Exception as e:
        raise Exception(f"Base64解码失败: {str(e)}")


def detect_slider_gap(bg_image_url=None, bg_base64=None, block_image_url=None, block_base64=None):
    """
    检测滑块缺口位置（支持URL和Base64格式）
    
    Args:
        bg_image_url: 背景图片URL（可选）
        bg_base64: 背景图片Base64数据（可选）
        block_image_url: 滑块块图片URL（可选）
        block_base64: 滑块块图片Base64数据（可选）
    
    Returns:
        int: 缺口位置的x坐标（像素）
    """
    try:
        # 1. 处理背景图
        if bg_base64:
            print(f"[Python] 背景图使用Base64格式（长度: {len(bg_base64)}）", file=sys.stderr)
            bg_data = decode_base64_image(bg_base64)
        elif bg_image_url:
            print(f"[Python] 正在下载背景图: {bg_image_url[:50]}...", file=sys.stderr)
            bg_data = download_image(bg_image_url)
        else:
            raise ValueError("缺少背景图参数（bg_image_url 或 bg_base64）")
        
        # 2. 处理滑块块
        if block_base64:
            print(f"[Python] 滑块块使用Base64格式（长度: {len(block_base64)}）", file=sys.stderr)
            block_data = decode_base64_image(block_base64)
        elif block_image_url:
            print(f"[Python] 正在下载滑块块: {block_image_url[:50]}...", file=sys.stderr)
            block_data = download_image(block_image_url)
        else:
            raise ValueError("缺少滑块块参数（block_image_url 或 block_base64）")
        
        # 2. 转换为numpy数组
        bg_img = image_to_array(bg_data)
        block_img = image_to_array(block_data)
        
        # 3. 转换为灰度图
        bg_gray = cv2.cvtColor(bg_img, cv2.COLOR_RGB2GRAY)
        block_gray = cv2.cvtColor(block_img, cv2.COLOR_RGB2GRAY)
        
        # 4. 尝试多种匹配方法，选择最佳结果
        methods = [
            cv2.TM_CCOEFF_NORMED,  # 归一化相关系数（默认，最常用）
            cv2.TM_CCORR_NORMED,   # 归一化相关（备选）
        ]
        
        best_gap_x = None
        best_match_val = 0
        best_method = None
        
        for method in methods:
            # 模板匹配
            result = cv2.matchTemplate(bg_gray, block_gray, method)
            min_val, max_val, min_loc, max_loc = cv2.minMaxLoc(result)
            
            # 根据方法类型选择最佳位置
            if method in [cv2.TM_SQDIFF, cv2.TM_SQDIFF_NORMED]:
                # 对于平方差方法，值越小越好
                match_val = 1 - min_val
                gap_x = min_loc[0]
            else:
                # 对于其他方法，值越大越好
                match_val = max_val
                gap_x = max_loc[0]
            
            # 记录最佳结果
            if match_val > best_match_val:
                best_match_val = match_val
                best_gap_x = gap_x
                best_method = method
        
        gap_x = best_gap_x
        
        method_name = "TM_CCOEFF_NORMED" if best_method == cv2.TM_CCOEFF_NORMED else "TM_CCORR_NORMED"
        print(f"[Python] 匹配方法: {method_name}, 匹配度: {best_match_val:.4f}, 缺口位置: {gap_x}px", file=sys.stderr)
        
        # 如果匹配度过低，可能是识别错误
        if best_match_val < 0.3:
            raise Exception(f"匹配度过低 ({best_match_val:.4f})，可能识别错误")
        
        return gap_x
        
    except Exception as e:
        raise Exception(f"识别失败: {str(e)}")


def main():
    """主函数，接收JSON参数并返回结果"""
    try:
        # 从stdin读取JSON参数
        if len(sys.argv) > 1:
            # 命令行参数方式
            params = json.loads(sys.argv[1])
        else:
            # stdin方式
            input_data = sys.stdin.read()
            params = json.loads(input_data)
        
        bg_url = params.get('bg_url')
        bg_base64 = params.get('bg_base64')
        block_url = params.get('block_url')
        block_base64 = params.get('block_base64')
        
        # 执行识别（支持URL和Base64）
        gap_x = detect_slider_gap(
            bg_image_url=bg_url,
            bg_base64=bg_base64,
            block_image_url=block_url,
            block_base64=block_base64
        )
        
        # 返回JSON结果
        result = {
            'success': True,
            'gap_x': int(gap_x),
            'message': '识别成功'
        }
        
        print(json.dumps(result))
        
    except Exception as e:
        # 返回错误
        error_result = {
            'success': False,
            'gap_x': 0,
            'message': str(e)
        }
        print(json.dumps(error_result))
        sys.exit(1)


if __name__ == '__main__':
    main()
