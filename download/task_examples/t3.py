"""任务3：无限计数，专门用来测长按 D46 能不能中途退出（它自己不会结束）"""
import time

print("[task3] start, 长按 D46 应立刻退出")
i = 0
while True:
    i += 1
    oled.fill(0)
    oled.ctext_c("任务3 无限计数", 2)
    oled.ctext_c("%d" % (i % 10000), 18, 1, 16)
    oled.show()
    print("[task3]", i)
    time.sleep_ms(300)
