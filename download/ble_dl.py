# ble_dl.py -- LetuRobot ESP32-S3 蓝牙下载服务（板端）
# 协议：NUS 风格 BLE UART，帧格式 [标记1字节][数据]
#   'S' + 文件名        -> 新建/截断文件
#   'D' + 数据          -> 追加写入
#   'X'                 -> 收尾，回长度并重启
#   '?'                 -> 查询已收字节数
#
# 用法：import ble_dl; ble_dl.run()
# 或者放进 boot.py，上电时按住 GPIO46 进入下载模式
import bluetooth
import os
import time
import machine

DEV_NAME = "LETU-S3"

_SVC = bluetooth.UUID("6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
_RX = (bluetooth.UUID("6E400002-B5A3-F393-E0A9-E50E24DCCA9E"),
       bluetooth.FLAG_WRITE | bluetooth.FLAG_WRITE_NO_RESPONSE)
_TX = (bluetooth.UUID("6E400003-B5A3-F393-E0A9-E50E24DCCA9E"),
       bluetooth.FLAG_NOTIFY)

_IRQ_CONN = getattr(bluetooth, "_IRQ_CENTRAL_CONNECT", 1)
_IRQ_DISC = getattr(bluetooth, "_IRQ_CENTRAL_DISCONNECT", 2)
_IRQ_WRITE = getattr(bluetooth, "_IRQ_GATTS_WRITE", 3)

ble = bluetooth.BLE()
ble.active(True)
ble.config(gap_name=DEV_NAME)
((_rx, _tx),) = ble.gatts_register_services(((_SVC, (_RX, _TX)),))

_q = []          # 接收队列（irq 里只入队，避免在中断里做文件 IO）
_conn = [-1]


def _adv():
    name = DEV_NAME.encode()
    adv = bytearray(b"\x02\x01\x06")            # flags：LE 通用可发现
    adv += bytes((len(name) + 1, 0x09)) + name   # 完整设备名
    ble.gap_advertise(500000, adv_data=bytes(adv))


def _send(msg):
    if _conn[0] >= 0:
        try:
            ble.gatts_notify(_conn[0], _tx, msg)
        except OSError:
            pass


def _irq(event, data):
    if event == _IRQ_CONN:
        _conn[0] = data[0]
        _adv()                      # 连接后继续广播，方便重连
    elif event == _IRQ_DISC:
        _conn[0] = -1
        _adv()
    elif event == _IRQ_WRITE:
        if data[0] == _rx:
            _q.append(ble.gatts_read(_rx))


def run():
    ble.irq(_irq)
    _adv()
    print("BLE 下载模式已开启，设备名：", DEV_NAME)
    f = None
    n = 0
    while True:
        while _q:
            d = _q.pop(0)
            if not d:
                continue
            tag = d[0:1]
            body = d[1:]
            if tag == b"S":
                if f:
                    try:
                        f.close()
                    except OSError:
                        pass
                    f = None
                name = body.decode().strip()
                if not name.startswith("/"):
                    name = "/" + name
                k = name.rfind("/")
                if k > 0:
                    try:
                        os.mkdir(name[:k])
                    except OSError:
                        pass
                try:
                    os.remove(name)
                except OSError:
                    pass
                f = open(name, "wb")
                n = 0
                _send(b"k")
            elif tag == b"D":
                if f:
                    f.write(body)
                    n += len(body)
            elif tag == b"X":
                if f:
                    try:
                        f.close()
                    except OSError:
                        pass
                    f = None
                _send(b"%d" % n)
                print("收到 %d 字节，重启中" % n)
                time.sleep_ms(200)
                machine.reset()
            elif tag == b"?":
                _send(b"%d" % n)
        time.sleep_ms(5)
