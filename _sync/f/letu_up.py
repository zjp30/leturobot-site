# -*- coding: utf-8 -*-
"""LetuRobot USB 上传器 —— 替代 ampy。

这块板子的 DTR 接 GPIO0、RTS 接 EN。ampy / mpremote 一打开串口，
pyserial 默认把 DTR 拉高，而复位瞬间 GPIO0 低电平就会让芯片进
DOWNLOAD 模式：

    rst:0x1 (POWERON),boot:0x0 (DOWNLOAD(USB/UART0))
    waiting for download

MicroPython 根本没启动，raw REPL 永远等不到 —— 这就是"USB 上传不了"的
真正原因，跟程序本身无关。

这里全程 DTR=False，只用 RTS 打一下 EN 做"正常复位"，然后走 raw REPL 传文件。
传完照常复位：boot.py 会把 /main.py 装进 /task/tN.py 并拉起菜单，
跟手按一下复位键完全一样，不会进下载模式。

用法：
  py letu_up.py COM134 <本地目录>           # 目录内容传到板根目录
  py letu_up.py COM134 <本地文件> [/远路径]  # 单文件
"""
import base64
import os
import sys
import time

import serial

BAUD = 115200
CHUNK = 1024

# 板上 /boot.py 是固件 vfs 里带的新版（含 /ble_next.txt 恢复、fw_new、
# BOOT_PAGE、Ctrl-C 放行）。上传目录里那份 2199 字节的是旧兜底脚本，
# 传上去等于把板子降级，所以这里显式跳过。
SKIP_NAMES = {"boot.py"}


def open_port(port):
    # 必须先设 dtr/rts 再 open：Serial(port, ...) 在构造时就打开端口，
    # Windows 打开瞬间把 DTR 拉高 → GPIO0 被拉低 → 直接进下载模式。
    ser = serial.Serial()
    ser.port = port
    ser.baudrate = BAUD
    ser.timeout = 0.2
    ser.dtr = False
    ser.rts = False
    ser.open()
    ser.dtr = False
    ser.rts = False
    return ser


def normal_reset(ser):
    """DTR 保持低（GPIO0 不拉低），只用 RTS 拉一下 EN，正常启动。"""
    ser.dtr = False
    ser.rts = False
    time.sleep(0.2)
    ser.rts = True
    time.sleep(0.12)
    ser.rts = False
    time.sleep(1.4)


def read_until(ser, token, timeout=6.0):
    buf = b""
    end = time.time() + timeout
    while time.time() < end:
        chunk = ser.read(256)
        if chunk:
            buf += chunk
            if token in buf:
                break
    return buf


def enter_raw(ser):
    """先落到 >>>，再切 raw REPL。任务正在跑时 Ctrl-C 可能打不断，失败由调用方复位重试。"""
    got = False
    for _ in range(4):
        ser.write(b"\r\x03")
        time.sleep(0.35)
        if b">>>" in ser.read(4096):
            got = True
            break
    if not got:
        return False
    ser.write(b"\r\x01")
    return b"raw REPL" in read_until(ser, b"raw REPL", 4)


def raw_exec(ser, code, timeout=15.0):
    ser.write(code.encode() + b"\x04")
    return read_until(ser, b"\x04", timeout).decode("utf-8", "replace")


def ensure_dir(ser, remote):
    d = remote.rsplit("/", 1)[0] if "/" in remote else ""
    if not d:
        return
    raw_exec(ser, "import os\ntry:\n os.mkdir('%s')\nexcept Exception:\n pass\nprint('OK')" % d)


def put_file(ser, local, remote):
    data = open(local, "rb").read()
    total = len(data)
    pos = 0
    first = True
    while True:
        piece = data[pos:pos + CHUNK]
        b64 = base64.b64encode(piece).decode()
        mode = "wb" if first else "ab"
        code = ("import binascii\n"
                "d=binascii.a2b_base64('%s')\n"
                "f=open('%s','%s')\n"
                "f.write(d)\n"
                "f.close()\n"
                "print('OK')" % (b64, remote, mode))
        r = raw_exec(ser, code)
        if "Traceback" in r:
            raise RuntimeError("写 %s 失败: %s" % (remote, r.strip()[:400]))
        pos += len(piece)
        first = False
        if pos >= total:
            break
    print("  %-24s %6d B" % (remote, total))


def collect(src):
    out = []
    if os.path.isdir(src):
        for root, _dirs, names in os.walk(src):
            for n in sorted(names):
                if n in SKIP_NAMES:
                    print("  跳过 %s（板上 /boot.py 必须保留固件里那份）" % n)
                    continue
                full = os.path.join(root, n)
                rel = os.path.relpath(full, src).replace("\\", "/")
                out.append((full, "/" + rel))
    else:
        out.append((src, "/main.py"))
    return out


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    port = sys.argv[1]
    src = sys.argv[2]
    remote_override = sys.argv[3] if len(sys.argv) > 3 else None

    files = collect(src)
    if not files:
        print("没有要传的文件:", src)
        return 2

    ser = open_port(port)
    try:
        if not enter_raw(ser):
            print("Ctrl-C 落不到 REPL（任务在跑），先正常复位一次…")
            normal_reset(ser)
            if not enter_raw(ser):
                print("仍进不了 raw REPL，放弃。")
                return 1

        for full, remote in files:
            if remote_override and not os.path.isdir(src):
                remote = remote_override
            ensure_dir(ser, remote)
            put_file(ser, full, remote)

        ser.write(b"\x02")            # 退出 raw REPL
        time.sleep(0.2)
        # 传完正常复位（RTS 打 EN，DTR 保持低，不会进下载模式）。
        # boot.py 重新跑一遍：把 /main.py 装进 /task/tN.py，再拉起菜单。
        # 这一步同时也是把板子从上一次会话的所有状态里彻底清干净 ——
        # 蓝牙服务线程、接收缓冲、发送积压全部归零，不会把残留带进下一次。
        print("传输完成，正常复位启动")
        normal_reset(ser)
        return 0
    finally:
        ser.close()


if __name__ == "__main__":
    sys.exit(main())
