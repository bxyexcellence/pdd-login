# Python 依赖安装指南

## macOS 上安装 Python 依赖的方法

### 方法一：使用 pip3（推荐）

在 macOS 上，通常需要使用 `pip3` 而不是 `pip`：

```bash
pip3 install -r requirements.txt
```

### 方法二：使用 python3 -m pip

如果 `pip3` 也不可用，尝试：

```bash
python3 -m pip install -r requirements.txt
```

### 方法三：如果 Python 未安装

如果系统中没有 Python 3，需要先安装：

#### 使用 Homebrew 安装（推荐）

```bash
# 安装 Homebrew（如果未安装）
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 安装 Python 3
brew install python3
```

#### 从官网下载安装

访问 [Python 官网](https://www.python.org/downloads/) 下载 macOS 安装包

### 方法四：手动安装依赖

如果上面的方法都不行，可以手动安装每个包：

```bash
python3 -m pip install opencv-python pillow numpy requests
```

### 验证安装

安装完成后，验证是否成功：

```bash
# 检查 Python 版本
python3 --version

# 检查 pip
python3 -m pip --version

# 测试导入 OpenCV
python3 -c "import cv2; print(cv2.__version__)"
```

## 常见问题

### 问题1：command not found: pip

**解决**：使用 `pip3` 或 `python3 -m pip`

### 问题2：权限错误（Permission denied）

**解决**：使用 `--user` 参数安装到用户目录

```bash
python3 -m pip install --user -r requirements.txt
```

### 问题3：SSL 证书错误

**解决**：更新证书或使用信任的源

```bash
python3 -m pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org -r requirements.txt
```

## 快速安装命令（复制粘贴）

```bash
# 方式1：直接使用 pip3
pip3 install opencv-python pillow numpy requests

# 方式2：使用 python3 -m pip（推荐，兼容性最好）
python3 -m pip install opencv-python pillow numpy requests

# 方式3：从 requirements.txt 安装
python3 -m pip install -r requirements.txt
```

