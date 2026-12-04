# font_test.py —— 屏幕 + 汉字库自检（1.3 寸 128x64）
#
#   import font_test                          # 默认按 SH1106 试（1.3 寸基本都是这颗）
#   font_test.test(ctrl="ssd1306")            # 花屏/不亮就换这个再试
#   font_test.test(addr=0x3D)                 # 地址不是 0x3C 时
#
# 屏幕：SDA=GPIO8，SCL=GPIO9，128x64
# 依次画：① 边框+刻度（看有没有整行/整列错位） ② 四个菜单名（看汉字偏移对不对）
# 并在串口 dump “程”“序”两个字 24 字节点阵（#/. 可视化）
#
from machine import I2C, Pin
import time
import sh1106

I2C_SDA, I2C_SCL = 8, 9


def scan(i2c):
    found = []
    for a in range(0x08, 0x78):
        try:
            i2c.readfrom(a, 1)
            found.append(a)
        except Exception:
            pass
    return found


def test(ctrl="sh1106", addr=0x3C, wait_ms=1500):
    i2c = I2C(0, scl=Pin(I2C_SCL), sda=Pin(I2C_SDA), freq=400000)
    print("I2C 扫描到:", [hex(a) for a in scan(i2c)])
    oled = sh1106.SH1106(i2c, addr=addr, font=True, ctrl=ctrl)
    print("控制器: %s @ %s | 内置字库 cn_font: %s | font 分区 HZK12: %s"
          % (ctrl, hex(addr), "有" if sh1106._CN else "没传", oled.hzk.ok))

    # ① 边框 + 刻度：看整幅画面有没有横竖错位
    oled.fill(0)
    oled.rect(0, 0, 128, 64, 1)
    for x in range(8, 128, 8):
        oled.vline(x, 0, 2, 1)
        oled.vline(x, 62, 2, 1)
    for y in range(8, 64, 8):
        oled.hline(0, y, 2, 1)
        oled.hline(126, y, 2, 1)
    oled.text("128x64 " + ctrl, 20, 28, 1)
    oled.show()
    time.sleep_ms(wait_ms)

    # ② 汉字
    oled.fill(0)
    oled.ctext("程序应用", 8, 2)
    oled.ctext("内置测试", 8, 16)
    oled.ctext("修改数据", 8, 30)
    oled.ctext("系统设置", 8, 44)
    oled.text("0123456789", 8, 55, 1)
    oled.show()

    if oled.hzk:
        oled.hzk.probe("程")
        oled.hzk.probe("序")

    print("")
    print("判断方法：")
    print("1) 整屏不亮 / 花屏 → 换控制器：font_test.test(ctrl=\"ssd1306\")")
    print("   或者地址不对：font_test.test(addr=0x3D)")
    print("2) 画面整体右移 2 列、左边多出 2 列竖条 → SH1106 的 col_offset 应该是 2（默认就是）")
    print("3) 第一行不是“程序应用”四个字 → 字库偏移不对，改 sh1106.HZK12(base=0) 或 base=2 试")
    return oled


test()
