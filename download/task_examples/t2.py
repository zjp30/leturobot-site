"""任务2：屏上计数 1..10（每步 0.8s），串口同步打印；长按 D46 可中途退出"""
import time

print("[task2] start TASK_ID=%s" % TASK_ID)
oled.fill(0)
oled.ctext_c("任务%d 计数" % TASK_ID, 2)
oled.show()
for i in range(1, 11):
    oled.fill_rect(0, 16, 128, 26, 0)
    oled.ctext_c("%d" % i, 18, 1, 16)
    oled.show()
    print("[task2] count", i)
    time.sleep_ms(800)
print("[task2] done")
