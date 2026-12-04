"""upload_mods.py —— 把 .py 模块推到 MicroPython 板子（USB 串口 + raw REPL）

PC 上跑：
    python upload_mods.py COM18 sh1106.py cn_font.py menu.py ble_repl.py

不写端口就自动找 CH343：
    python upload_mods.py sh1106.py cn_font.py

注意：板子如果正被 Mixly 编辑器占着串口，先在编辑器里断开，否则会报 Access denied。
"""
import base64
import glob
import io
import os
import sys
import time

import serial
import serial.tools.list_ports as list_ports

CHUNK = 192            # 每块原始字节数；hex 传输每块 384 字符（raw REPL 缓冲小，块越小越稳）


def find_port():
    for p in list_ports.comports():
        if "CH343" in (p.description or "") or (p.hwid or "").find("1A86:55D3") >= 0:
            return p.device
    ports = [p.device for p in list_ports.comports() if p.device.startswith("COM")]
    raise SystemExit("没找到 CH343 串口，可用端口: %s" % ports)


class Repl:
    def __init__(self, port, baud=115200):
        self.ser = serial.Serial(port, baud, timeout=0.05, write_timeout=2)
        time.sleep(0.3)
        self.ser.write(b"\r\x03\x03")            # 打断可能正在跑的程序
        time.sleep(0.25)
        self.ser.read(4096)

    def close(self):
        try:
            self.ser.close()
        except Exception:
            pass

    def _read_until(self, token, timeout=6.0):
        end = time.time() + timeout
        buf = bytearray()
        while time.time() < end:
            chunk = self.ser.read(4096)
            if chunk:
                buf.extend(chunk)
                if bytes(buf).find(token) >= 0:
                    return bytes(buf)
        return bytes(buf)

    def enter_raw(self):
        self.ser.write(b"\x01")
        r = self._read_until(b"raw REPL; CTRL-B to exit\r\n")
        if b"raw REPL" not in r:
            raise RuntimeError("进 raw REPL 失败，收到: %r" % r[-80:])

    def exec(self, code, timeout=6.0):
        """在 raw REPL 里执行一段代码，返回 (stdout, stderr)"""
        self.ser.write(code.encode() + b"\x04")
        r = self._read_until(b"\x04>", timeout)
        if r.count(b"\x04") < 2:
            raise RuntimeError("执行超时，收到: %r" % r[-120:])
        parts = r.split(b"\x04")
        return parts[0].decode("utf-8", "ignore"), parts[1].decode("utf-8", "ignore")

    def exit_raw(self):
        self.ser.write(b"\x02")
        time.sleep(0.1)


def put(repl, local_path, remote=None):
    remote = remote or "/" + os.path.basename(local_path)
    data = io.open(local_path, "rb").read()
    repl.exec("try:\n import os\n os.remove('%s')\nexcept OSError:\n pass" % remote)
    n = 0
    for i in range(0, len(data), CHUNK):
        piece = data[i:i + CHUNK].hex()
        code = ("import binascii\n"
                "f=open('%s','ab')\n"
                "f.write(bytes.fromhex('%s'))\n"
                "f.close()" % (remote, piece))
        out, err = repl.exec(code)
        if err.strip():
            # 偶发串口丢字节：重试同一块
            ok = False
            for _ in range(3):
                time.sleep(0.05)
                out, err = repl.exec(code)
                if not err.strip():
                    ok = True
                    break
            if not ok:
                raise RuntimeError("写 %s 第 %d 块失败: %s" % (remote, i, err.strip()))
        time.sleep(0.02)
        n += len(piece)
        print("  %-14s %5d/%5d" % (remote, min(i + CHUNK, len(data)), len(data)), end="\r")
    out, err = repl.exec("import os\nprint(os.stat('%s')[6])" % remote)
    digits = "".join(ch for ch in out if ch.isdigit())      # raw REPL 的 stdout 尾部带 OK
    size = digits or "?"
    ok = size.isdigit() and int(size) == len(data)
    print("  %-14s %d 字节 %s" % (remote, len(data), "OK" if ok else "大小不符! 板端=%s" % size))
    return ok


def main(argv):
    if not argv:
        print(__doc__)
        return 1
    port = None
    files = []
    for a in argv:
        if a.upper().startswith("COM") or a.startswith("/dev/"):
            port = a
        else:
            files.append(a)
    if not files:
        files = [os.path.basename(p) for p in sorted(glob.glob("*.py")) if p != "upload_mods.py"]
    port = port or find_port()
    print("端口", port, "| 文件", files)
    repl = Repl(port)
    try:
        repl.enter_raw()
        allok = True
        for f in files:
            if not os.path.exists(f):
                print("  跳过（本机没有）", f)
                continue
            allok &= put(repl, f)
        print("板端文件:")
        out, err = repl.exec("import os\nprint(os.listdir())")
        print("  " + out.strip())
        repl.exit_raw()
        print("完成" if allok else "有文件校验不一致")
        return 0 if allok else 2
    finally:
        repl.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
