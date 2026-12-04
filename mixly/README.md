# LetuRobot Mixly 4.0 在线版

自建站点，把米思齐 4.0 的 MicroPython ESP32-S3 环境放到网上，只保留 **LetuRobot ESP32-S3** 一块板卡。

## 目录结构

```
index.html                                 # 首页（右下角有“下载程序”按钮）
boards.json                                # 板卡列表，只留 LetuRobot ESP32-S3 一项
common/                                    # Blockly 内核、css、js、模板（已删 wasm 编译器）
boards/index.html                          # 编辑器外壳
boards/default/micropython_esp32s3/
    config.json                            # 只剩 LetuRobot_esp32s3 板卡 + 对应烧录项
    index.xml                              # 积木定义
    main.bundle.*.js / py2block.bundle.js  # 编辑器主程序
    build/Letu_S3_lib.bin                  # 你的 MicroPython 固件（1.69MB）
    build/Generic_S3_lib.bin               # 官方 S3 固件，备用
    media/letu_s3.png                      # 首页卡片图
boards/default/micropython/build/HZK12.bin # 12 点阵汉字库（烧到 0x3A0000）
download.html                              # 程序下载页（串口 + 蓝牙）
download/ble_dl.py, boot.py                # 板端脚本，供下载页选择
```

## 部署（GitHub Pages，免费且自带 https）

1. GitHub Desktop → **Add an Existing Repository from your local drive** → 选中本文件夹
2. 右上角 **Publish repository**，名字填 `letu-mixly`，勾选 **Keep this code private** 或公开都行
3. 打开仓库 → **Settings → Pages** → Source 选 `Deploy from a branch`，Branch 选 `main`，目录选 `/ (root)` → Save
4. 等 1~2 分钟，访问 `https://<你的用户名>.github.io/letu-mixly/`

> 体积约 60MB / 3300 个文件。已删 `pyodide`（科学计算 250MB+）、`mixvm`（仿真 185MB）、
> AVR wasm 编译器（210MB）——MicroPython 模式用不到它们。

## 在网页里能做什么

| 功能 | 可用性 | 说明 |
|---|---|---|
| 选板卡 `LetuRobot_esp32s3` | ✅ | 板卡下拉 + 积木 + 代码预览 |
| 初始化固件（烧 bin） | ✅ | 走 `web.burn`，浏览器内 esptool.js：`0x0` 写 `Letu_S3_lib.bin`，`0x3A0000` 写 `HZK12.bin` |
| 上传程序 | ❌ | 原配置靠本地 `ampy.exe`，纯网页环境没有这个二进制 |
| 串口 / 蓝牙下载程序 | ✅ 用 `download.html` | 走 MicroPython 原始 REPL（WebSerial）或 BLE（Web Bluetooth） |

所以流程是：**在网页里写程序 → 用右下角「下载程序」按钮上传 → 回网页看串口监视器**。

## 为什么“添加设备”里没有蓝牙选框

本机 Mixly 4.0 的主程序里没有蓝牙通道（`main.bundle.*.js` 搜 `蓝牙设备` / `navigator.bluetooth`
全为 0），板卡配置的 `web.devices` 也只有 `serial/hid/usb` 三个键。5D 那个带“蓝牙设备”的弹窗
是他们在自己的客户端里加的，靠改配置开不出来。所以这里把串口+蓝牙做成独立下载页，功能等价。
