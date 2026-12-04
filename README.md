# LetuRobot 在线编程（米思齐 4.0 精简版）

面向 LetuRobot ESP32-S3 麦轮小车的图形化编程站点，纯静态，无需服务器。

## 目录结构

```
/                导航首页（在线编程 / 下载程序 / 使用指南）
/mixly/          米思齐 4.0 编辑器（只保留 LetuRobot ESP32-S3 一块板卡）
/download.html   程序下载（串口 WebSerial + 蓝牙 Web Bluetooth）
/guide.html      使用指南
/download/       板端脚本 ble_dl.py / boot.py
```

## 部署（GitHub Pages）

1. 仓库 Settings → Pages → Source: `Deploy from a branch` → Branch `main` / 目录 `/(root)`
2. 访问 `https://<用户名>.github.io/<仓库名>/`
3. 已含 `.nojekyll`，避免 Jekyll 处理 `_` 开头资源

## 说明

- 固件 `Letu_S3_lib.bin` 位于 `mixly/boards/default/micropython_esp32s3/build/`
- 字库 `HZK12.bin` 位于 `mixly/boards/default/micropython/build/`
- 烧录参数：`0x0` 固件 + `0x3A0000` 字库
- 首屏主要体积来自 `mixly.min.js`(7.6MB) 与 `mixly.min.css`(2.4MB)，之后由 Service Worker 走缓存
