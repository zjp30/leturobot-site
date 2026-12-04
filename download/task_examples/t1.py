"""任务1：GPIO42 闪灯 3 次（亮灭各 1.2s，方便你观察 运行任务 → 黑屏 → 回菜单）"""
import time
from machine import Pin

led = Pin(42, Pin.OUT)
print("[task1] start")
for i in range(3):
    led.value(1)
    print("[task1] on", i + 1)
    time.sleep_ms(1200)
    led.value(0)
    print("[task1] off", i + 1)
    time.sleep_ms(1200)
print("[task1] done")
