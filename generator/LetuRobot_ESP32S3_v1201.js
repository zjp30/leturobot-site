'use strict';
if (typeof goog === 'undefined') { window.goog = { require: function () {}, provide: function () {}, exportSymbol: function () {} }; }
// ============================================================================
//  LetuRobot ESP32-S3 —— 米思齐(Mixly) 4.0 MicroPython 生成器
//
//  和 Arduino 版 generator/LetuRobot_ESP32S3.js 逐块对应：
//  同一个积木名字、同一套参数顺序、同一套默认值，生成的是 MicroPython 代码。
//
//  Python 侧不叫 setup()/loop()：初始化积木放在程序最上面按顺序执行即可
//  （Arduino 版塞进 setups_ 的那些 motor.InitLightSensorCalib(0) 之类，
//   这里直接按积木所在位置生成，语义不变）。
//
//  需要的板载模块（已冻结进固件）：
//    motorrun  follower  encoder  mecanum  servo  zlservo  tcs34725  smd  codexpad
//  额外的兼容层（runtime/ 目录，冻结或放板子根目录）：
//    u8g2  menutask  onebutton  letu4
// ============================================================================
goog.provide('Blockly.Python.LetuRobot');
goog.require('Blockly.Python');

// import 策略：整套 import + motor/encoder/mecanum 三个实例只由「开始」积木输出一次
// （letu_prelude() 无参 = 全套），其它积木一律不再带 import，顶部永远是同一段，干净且不会漏。
var LETU_IMPORT_MAP = {
    letu: 'import letu',
    time: 'import time',
    machine: 'import machine',
    motorrun: 'import motorrun',
    follower: 'import follower',
    encoder: 'import encoder as letu_enc',
    mecanum: 'import mecanum as letu_mec',
    servo: 'import servo',
    zlservo: 'import zlservo',
    tcs34725: 'import tcs34725',
    smd: 'import smd',
    codexpad: 'import codexpad',
    u8g2: 'import u8g2 as letu_u8g2',
    menutask: 'import menutask as letu_menu',
    onebutton: 'import onebutton as letu_btn',
    letu4: 'import letu4',
    letu_ui: 'import letu_ui',
    sr09: 'import sr09',
    letu_sensor: 'import letu_sensor'
};

var LETU_ORDER = ['letu', 'time', 'machine', 'motorrun', 'follower', 'encoder', 'mecanum',
    'servo', 'zlservo', 'tcs34725', 'smd', 'codexpad', 'u8g2', 'menutask',
    'onebutton', 'letu4', 'letu_ui', 'sr09', 'letu_sensor'];

var LETU_USED = {};
var LETU_ALL = false;

function letu_prelude_reset() {
    LETU_USED = {};
    LETU_ALL = false;
}

// needs 省略 = 整套 import（给生成代码里用变量名、无法静态判断依赖的块兜底）
function letu_prelude(needs) {
    var g = Blockly.Python;
    if (!needs || !needs.length) {
        LETU_ALL = true;
    } else {
        for (var i = 0; i < needs.length; i++) {
            LETU_USED[needs[i]] = true;
        }
    }
    var lines = [];
    for (var j = 0; j < LETU_ORDER.length; j++) {
        var k = LETU_ORDER[j];
        if (LETU_ALL || LETU_USED[k]) {
            lines.push(LETU_IMPORT_MAP[k]);
        }
    }
    var objs = [];
    if (LETU_ALL || LETU_USED.motorrun) { objs.push('motor = motorrun'); }
    if (LETU_ALL || LETU_USED.encoder) { objs.push('encoder = letu_enc.LetuEncoder()'); }
    if (LETU_ALL || LETU_USED.mecanum) { objs.push('mecanum = letu_mec.MecanumWheel()'); }
    var full = lines.join('\n');
    if (objs.length) {
        full += '\n\n' + objs.join('\n');
    }
    try {
        g.definitions_['letu_import'] = full;
    } catch (e) { }
    try {
        if (g.codeMapping && g.codeMapping.definitions_) {
            g.codeMapping.definitions_['letu_import'] = full;
        }
    } catch (e) { }
}

// 每次生成代码前清空收集表（Blockly.Python.init 是 workspaceToCode 的入口）
(function () {
    try {
        var P = Blockly.Python;
        if (!P || P.__letuLazyImport) { return; }
        P.__letuLazyImport = true;
        if (typeof P.init === 'function') {
            var origInit = P.init;
            P.init = function (ws) {
                letu_prelude_reset();
                return origInit.call(this, ws);
            };
        }
    } catch (e) { }
})();


function letu_v(block, name, dflt) {
    var code = Blockly.Python.valueToCode(block, name, Blockly.Python.ORDER_ATOMIC);
    if (code === null || code === undefined || code === '') {
        return (dflt === undefined) ? '0' : dflt;
    }
    return code;
}

function letu_f(block, name, dflt) {
    var v = block.getFieldValue(name);
    if (v === null || v === undefined || v === '') {
        return (dflt === undefined) ? '0' : dflt;
    }
    return v;
}

// 引脚下拉的值在 profile 里是 "pin41" 这种写法，直接塞进代码就成了未定义变量。
// 统一取末尾数字，拿不到就用默认值。
function letu_pin_num(block, name, dflt) {
    var v = block.getFieldValue(name);
    if (v === null || v === undefined || v === '') return dflt;
    var m = String(v).trim().match(/(\d+)\s*$/);
    return m ? m[1] : dflt;
}

// 布尔字面量：积木里是 TRUE/FALSE 或 1/0
function letu_bool(block, name) {
    var v = block.getFieldValue(name);
    return (v === 'TRUE' || v === '1' || v === true) ? 'True' : 'False';
}

// statementToCode 返回的代码自带 2 空格缩进；平铺到当前层时要去掉
function letu_dedent(code) {
    if (!code) {
        return '';
    }
    // Mixly 的语句块缩进是 4 个空格、行数不定：按"最小公共缩进"整体去缩进，
    // 只削掉最外层那一层，块内嵌套的相对缩进保持不变。
    var lines = code.split('\n');
    var min = -1;
    for (var i = 0; i < lines.length; i++) {
        if (!lines[i].trim()) { continue; }
        var n = lines[i].length - lines[i].replace(/^ +/, '').length;
        if (min < 0 || n < min) { min = n; }
    }
    if (min <= 0) { return code; }
    var out = [];
    for (var j = 0; j < lines.length; j++) {
        out.push(lines[j].trim() ? lines[j].substring(min) : '');
    }
    return out.join('\n');
}

// ============================== 电机 / 底盘 ==============================
Blockly.Python.forBlock['Esp32s3Main_A1'] = function () {
    // 默认 (1,0,1,0)：这台车 M2/M4 镜像安装，翻成反向，四轮物理上同向
    var d1 = letu_f(this, 'DIR1', '1');
    var d2 = letu_f(this, 'DIR2', '0');
    var d3 = letu_f(this, 'DIR3', '1');
    var d4 = letu_f(this, 'DIR4', '0');
    return 'motor.setAllMotorDirections(' + d1 + ', ' + d2 + ', ' + d3 + ', ' + d4 + ')\n'
        + 'motor.InitLightSensorCalib(0)\n';
};

Blockly.Python.forBlock['Esp32s3Main_B1'] = function () {
    var dia = letu_v(this, 'num2', '5.6');
    var base = letu_v(this, 'num3', '16.5');
    var cpr = letu_v(this, 'num4', '1040');
    var code = 'encoder = letu_enc.LetuEncoder(' + dia + ', ' + cpr + ', ' + base + ')\n';
    if (letu_bool(this, 'SWAP_AB') === 'True') {
        code += 'encoder.toggleEncoderSwapABAll()\n';
    }
    code += 'encoder.initEncoders()\n';
    code += 'encoder.resetEncoders()\n';
    return code;
};

Blockly.Python.forBlock['MotorRun12'] = function () {
    var l = letu_v(this, 'mLeftSpeed', '0');
    var r = letu_v(this, 'mRightSpeed', '0');
    return 'motor.motorRun12(' + l + ', ' + r + ')\n';
};

Blockly.Python.forBlock['motorControl'] = function () {
    var id = letu_f(this, 'MOTOR_ID', '1');
    var sp = letu_v(this, 'motorSpeed', '0');
    return 'motor.motorControl(' + id + ', ' + sp + ')\n';
};

// 蜂鸣器：频率 / 响 / 间隔 / 次数
// 不用 motor.MC_SPEAKER（底层是 letu.beep，只能给时长，间隔在 C 层写死 50ms，也没有频率），
// 直接在 D45 上开 PWM 方波：无源蜂鸣器能听出音调，有源蜂鸣器照样能响。
var LETU_BEEP_DEF = [
    'def _letu_beep(freq=2000, on_ms=100, gap_ms=50, times=1):',
    '    import machine, time',
    '    p = machine.PWM(machine.Pin(45))',
    '    try:',
    '        p.freq(int(freq))',
    '        for _ in range(int(times)):',
    '            p.duty_u16(32768)',
    '            time.sleep_ms(int(on_ms))',
    '            p.duty_u16(0)',
    '            time.sleep_ms(int(gap_ms))',
    '    finally:',
    '        p.duty_u16(0)',
    '        p.deinit()'
].join('\n');

Blockly.Python.forBlock['NanoSPEAKER'] = function (block, generator) {
    var gen = generator || this;
    var freq = block.getFieldValue('freq') || '2000';
    var on = block.getFieldValue('speakerrate') || '200';
    var gap = block.getFieldValue('gap') || '50';
    var times = block.getFieldValue('times') || '1';
    try { gen.definitions_['letu_beep'] = LETU_BEEP_DEF; } catch (e) { }
    try {
        if (gen.codeMapping && gen.codeMapping.definitions_) {
            gen.codeMapping.definitions_['letu_beep'] = LETU_BEEP_DEF;
        }
    } catch (e) { }
    return '_letu_beep(' + freq + ', ' + on + ', ' + gap + ', ' + times + ')\n';
};

Blockly.Python.forBlock['NanoLED'] = function () {
    var v = letu_v(this, 'lednums', '0');
    return 'letu4.legacy_led(' + v + ')\n';
};

Blockly.Python.forBlock['author'] = function () {
    return '';
};

// ============================== 光电 ==============================
Blockly.Python.forBlock['duzhi'] = function () {
    var mode = letu_f(this, 'MODE', '0');
    var sp = letu_v(this, 'num', '30');
    var tm = letu_v(this, 'time', '1000');
    return 'motor.CalLightSensor(' + mode + ', ' + sp + ', ' + tm + ')\n';
};

Blockly.Python.forBlock['initlight'] = function () {
    return 'motor.InitLightSensorCalib(1)\n';
};

Blockly.Python.forBlock['SetLightFilter'] = function () {
    letu_prelude(['motorrun']);
    var mode = letu_f(this, 'MODE', '1');
    return 'motor.SetLightFilter(' + mode + ')\n';
};

Blockly.Python.forBlock['GetLightSensorValue'] = function () {
    var pin = letu_f(this, 'PIN', '0');
    return ['motor.GetLightVal(' + pin + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['duzhi_B'] = function () {
    var mode = letu_f(this, 'MODE', '0');
    var sp = letu_v(this, 'num', '30');
    var tm = letu_v(this, 'time', '1000');
    return 'motor.CalLightSensor_B(' + mode + ', ' + sp + ', ' + tm + ')\n';
};

Blockly.Python.forBlock['initlight_B'] = function () {
    return 'motor.InitLightSensorCalib_B(1)\n';
};

Blockly.Python.forBlock['GetLightSensorValue_B'] = function () {
    var pin = letu_f(this, 'PIN', '0');
    return ['motor.GetLightVal_B(' + pin + ')', Blockly.Python.ORDER_ATOMIC];
};

// ============================== 普通舵机 ==============================
Blockly.Python.forBlock['servo_move_1'] = function () {
    var deg180 = (letu_f(this, 'dushu', '1') === '1');
    var pin = letu_f(this, 'PIN', '41');
    var deg = letu_v(this, 'DEGREE', '90');
    var dly = letu_v(this, 'DELAY_TIME', '0');
    var full = deg180 ? '180' : '270';
    var code = 'servo.position(' + pin + ', ' + deg + ', ' + full + ')\n';
    code += 'time.sleep_ms(int(' + dly + '))\n';
    return code;
};

Blockly.Python.forBlock['servo_move_2'] = function () {
    var pin = letu_f(this, 'PIN', '41');
    var us = letu_v(this, 'DEGREE', '1500');
    var dly = letu_v(this, 'DELAY_TIME', '0');
    return 'servo.pulse(' + pin + ', ' + us + ', 1000, 2000)\n'
        + 'time.sleep_ms(int(' + dly + '))\n'
        + 'servo.pulse(' + pin + ', 1500, 1000, 2000)\n';
};

Blockly.Python.forBlock['servo_move_slow'] = function () {
    var deg180 = (letu_f(this, 'dushu', '1') === '1');
    var pin = letu_f(this, 'PIN', '41');
    var start = letu_v(this, 'START_DEGREE', '0');
    var end = letu_v(this, 'DEGREE', '180');
    var stepMs = letu_v(this, 'STEP_DELAY', '10');
    var full = deg180 ? '180' : '270';
    var code = '';
    code += '_pos = int(' + start + ')\n';
    code += '_end = int(' + end + ')\n';
    code += '_step = 1 if _end >= _pos else -1\n';
    code += 'while _pos != _end:\n';
    code += '  servo.position(' + pin + ', _pos, ' + full + ')\n';
    code += '  time.sleep_ms(int(' + stepMs + '))\n';
    code += '  _pos += _step\n';
    code += 'servo.position(' + pin + ', _end, ' + full + ')\n';
    return code;
};

// ============================== 多功能按键 ==============================
var ONEBUTTON_MODE = {
    attachClick: 'attachClick',
    attachDoubleClick: 'attachDoubleClick',
    attachLongPressStart: 'attachLongPressStart',
    attachLongPressStop: 'attachLongPressStop',
    attachDuringLongPress: 'attachDuringLongPress'
};

// ---------- 按键动作检测（固件 C 层 letu.key） ----------
// 去抖/单击/双击/长按全在固件 C 层做（letu_key 任务，5ms 轮询、只读电平、
// 不打中断、不占 VM 时间片），Python 这里只查一次事件表，几个 us 就返回，
// 所以放进 while 循环跑电机也不会卡，也不会和菜单抢键。
function letu_key_code(block) {
    letu_prelude(['letu']);
    var pin = letu_f(block, 'PIN', '48');
    var evt = letu_f(block, 'EVENT', 'click');
    var g = Blockly.Python;
    try {
        var boot = 'import letu\nletu.key_reset()';
        g.definitions_['letu_key_start'] = boot;
        if (g.codeMapping && g.codeMapping.definitions_) {
            g.codeMapping.definitions_['letu_key_start'] = boot;
        }
    } catch (e) { }
    return ['letu.key(' + pin + ', "' + evt + '")', g.ORDER_ATOMIC];
}

Blockly.Python.forBlock['LetuKeyAction'] = letu_key_code;
Blockly.Python.forBlock['OneButton_interrupt1'] = letu_key_code;

// ============================== OLED / 菜单任务 ==============================
Blockly.Python.forBlock['MenuTask_Init'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    return name + ' = letu_u8g2.U8G2()\n'
        + name + '.begin()\n'
        + 'letu_menu.Menu_Init(' + name + ')\n';
};

Blockly.Python.forBlock['MenuTask_SetNoteText'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    var idx = letu_f(this, 'MENU_NUM', '0');
    var text = letu_f(this, 'NOTE_STR', '');
    var branch = Blockly.Python.statementToCode(this, 'DO');
    var fn = 'Task' + (Number(idx) + 1);
    var code = 'def ' + fn + '(' + name + '):\n';
    code += '  letu_menu.showMenu = False\n';
    code += '  ' + name + '.clearDisplay()\n';
    code += branch ? branch : '  pass\n';
    code += 'letu_menu.SetMenuNote(' + idx + ', "' + text + '")\n';
    code += 'letu_menu.RegisterTaskCallback(' + idx + ', ' + fn + ')\n';

    if (letu_bool(this, 'ENABLE_SUB') === 'True') {
        var subIdx = letu_f(this, 'SUB_MENU_NUM', '0');
        var subText = letu_f(this, 'SUB_NOTE_STR', '');
        var subFn = 'SubTask' + (Number(idx) + 1) + '_' + (Number(subIdx) + 1);
        code += 'def ' + subFn + '(' + name + '):\n';
        code += '  letu_menu.showMenu = False\n';
        code += '  ' + name + '.clearDisplay()\n';
        code += branch ? branch : '  pass\n';
        code += 'letu_menu.SetSubMenuName(' + idx + ', ' + subIdx + ', "子任务' + (Number(subIdx) + 1) + '")\n';
        code += 'letu_menu.SetSubMenuNote(' + idx + ', ' + subIdx + ', "' + subText + '")\n';
        code += 'letu_menu.RegisterSubTaskCallback(' + idx + ', ' + subIdx + ', ' + subFn + ')\n';
    }
    return code;
};

Blockly.Python.forBlock['MenuTask_LoopRun'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    return 'letu_menu.Key_Scan()\n'
        + 'if letu_menu.showMenu:\n'
        + '  ' + name + '.firstPage()\n'
        + '  letu_menu.Menu_Draw(' + name + ')\n'
        + '  ' + name + '.nextPage()\n'
        + 'letu_menu.RunSelectedTask(' + name + ')\n';
};

Blockly.Python.forBlock['oled_pageLETU'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    var branch = Blockly.Python.statementToCode(this, 'DO');
    if (!branch) {
        return '';
    }
    return name + '.firstPage()\n' + letu_dedent(branch) + name + '.nextPage()\n';
};

Blockly.Python.forBlock['oled_drawUTF8'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    var x = letu_v(this, 'POS_X', '0');
    var y = letu_v(this, 'POS_Y', '0');
    var t = letu_v(this, 'TEXT', '""');
    return name + '.drawUTF8(' + x + ', ' + y + ', ' + t + ')\n';
};

Blockly.Python.forBlock['oled_print1'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    var x = letu_v(this, 'POS_X', '0');
    var y = letu_v(this, 'POS_Y', '0');
    var t = letu_v(this, 'TEXT', '""');
    return name + '.setCursor(' + x + ', ' + y + ')\n'
        + name + '.print(' + t + ')\n';
};

Blockly.Python.forBlock['u8g2_clear_display'] = function () {
    var name = letu_f(this, 'NAME', 'u8g2');
    return name + '.clearDisplay()\n';
};

// ============================== 编码电机 ==============================
Blockly.Python.forBlock['encoder'] = function () {
    var v = letu_f(this, 'NAME', '1');
    return [v, Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['enc_count'] = function () {
    var id = letu_f(this, 'MOTOR_ID', '1');
    return ['encoder.getenc_count(' + id + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['reset_count'] = function () {
    return 'encoder.resetEncoders()\n';
};

Blockly.Python.forBlock['rotate_by_enc'] = function () {
    return 'letu4.unsupported("rotate_by_enc")\n';
};

Blockly.Python.forBlock['EncMotorRunAngle'] = function () {
    var id = letu_f(this, 'MOTOR_ID', '1');
    var kp = letu_v(this, 'Kp', '0.5');
    var sp = letu_v(this, 'mspeed', '60');
    var ang = letu_v(this, 'Count', '1040');
    return 'encoder.EncMotorRunAngle(' + id + ', ' + kp + ', ' + sp + ', ' + ang + ')\n';
};

Blockly.Python.forBlock['EncoderPID_TurnAngle'] = function () {
    var kp = letu_v(this, 'Kp', '0.5');
    var sp = letu_v(this, 'mspeed', '45');
    var ang = letu_v(this, 'Angle', '90');
    return 'encoder.EncoderPID_TurnAngle(' + kp + ', ' + sp + ', ' + ang + ')\n';
};

Blockly.Python.forBlock['EncoderPID_move_Straightline'] = function () {
    return 'letu4.unsupported("EncoderPID_move_Straightline")\n';
};

Blockly.Python.forBlock['driveStraight'] = function () {
    var dir = letu_f(this, 'DIR1', '1');
    var minS = letu_v(this, 'minSpeed', '20');
    var maxS = letu_v(this, 'mspeed', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var num = letu_v(this, 'encoderNum', '1040');
    return 'encoder.driveStraight(' + dir + ', ' + minS + ', ' + maxS + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + num + ')\n';
};

Blockly.Python.forBlock['EncoderPID_move_Straightline_seeline'] = function () {
    var dir = letu_f(this, 'DIR1', '1');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var light = letu_f(this, 'light_ID', '4');
    var daOrxiao = letu_f(this, 'daOrxiao', '1');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var dis = letu_v(this, 'delayed', '0');
    return 'encoder.EncoderPID_move_Straightline_seeline(' + dir + ', ' + target + ', ' + sMin + ', ' + sMax + ', '
        + kp + ', ' + ki + ', ' + kd + ', ' + light + ', ' + daOrxiao + ', ' + yuzhi + ', ' + dis + ')\n';
};

Blockly.Python.forBlock['EncoderPID_StraightControl'] = function () {
    var dir = letu_f(this, 'DIR1', '1');
    var cond = letu_v(this, 'BOOL', 'False');
    var sp = letu_v(this, 'speed', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    return 'encoder.resetEncoders()\n'
        + 'while not (' + cond + '):\n'
        + '  encoder.EncoderPID_StraightControl(' + dir + ', ' + sp + ', ' + kp + ', ' + ki + ', ' + kd + ')\n'
        + 'motor.motorRun12(0, 0)\n';
};

// ============================== MPU6050 ==============================
Blockly.Python.forBlock['letuGyro_Init'] = function () {
    // 一次性初始化；方向读 /gyro_flip.txt（和屏幕端共用同一个文件），只用板子上原有的接口
    return "if not globals().get('_gyro_ok'):\n"
        + '  letu_enc.InitI2C()\n'
        + '  try:\n'
        + "    _flip = open('/gyro_flip.txt').read().strip() == '1'\n"
        + '  except Exception:\n'
        + '    _flip = True\n'
        + '  _r = letu_enc.InitGyro(_flip)\n'
        + '  try:\n'
        + '    letu_enc.letu.gyro_invert(1 if _flip else 0)\n'
        + '    letu_enc.letu.yaw_reset(0.0)\n'
        + '  except Exception:\n'
        + '    pass\n'
        + "  globals()['_gyro_ok'] = (_r == 0)\n"
        + '  if _r != 0:\n'
        + '    print("陀螺仪初始化失败，错误码", _r)\n';
};

Blockly.Python.forBlock['letuGyro_Flip'] = function () {
    // 写 flash（屏幕读同一文件）+ 立即改方向：勾选倒置 -> s_gz_inv=1（yaw=+raw），正装 -> 0（yaw=-raw）。
    var flipped = (letu_bool(this, 'FLIP') === 'True');   // 勾选 = 倒置
    return "_f = open('/gyro_flip.txt', 'w')\n"
        + "_f.write('" + (flipped ? '1' : '0') + "')\n"
        + '_f.close()\n'
        + 'letu_enc.letu.gyro_invert(' + (flipped ? '1' : '0') + ')\n'
        + 'letu_enc.letu.yaw_reset(0.0)\n';
};

Blockly.Python.forBlock['letuGyro_Calib'] = function () {
    // 只重测零偏：不动方向设置、不重置 yaw 零点。
    // gyro_bias_update 自带 500 次采样，未初始化时返回 -3，这里给可读提示。
    return 'letu_enc.InitI2C()\n'
        + '_a = letu_enc.letu.gyro_bias_update()\n'
        + 'if _a != 0:\n'
        + '  print("陀螺仪校准失败，请让小车静止；若从未初始化，请先放“陀螺仪初始化”块，错误码", _a)\n'
        + 'else:\n'
        + '  print("陀螺仪已校准")\n';
};

Blockly.Python.forBlock['letuGyro_YawReset'] = function () {
    return 'letu_enc.letu.yaw_reset(0.0)\n';
};

Blockly.Python.forBlock['letuRobotnano_mpu6050_update'] = function () {
    letu_prelude(['letu_sensor']);
    return 'letu_sensor.update()\n';
};

// 老键名保留（旧工程 XML 里存的是这些值），统一转成 letu_sensor.mpu('accx') 一行
var MPU_MAP = {
    'mpu.getAccX()': "letu_sensor.mpu('accx')",
    'mpu.getAccY()': "letu_sensor.mpu('accy')",
    'mpu.getAccZ()': "letu_sensor.mpu('accz')",
    'encoder.getGyroRateZ()': "letu_sensor.mpu('gyroz')",
    'mpu.getAngleX()': "letu_sensor.mpu('anglex')",
    'mpu.getAngleY()': "letu_sensor.mpu('angley')",
    'encoder.getGyroAngleZ()': "letu_sensor.mpu('anglez')",
    'mpu.getTemp()': "letu_sensor.mpu('temp')"
};

Blockly.Python.forBlock['letuRobot_GetMPU6050'] = function () {
    var t = letu_f(this, 'MPU6050_TYPE', 'mpu.getAccX()');
    letu_prelude(['letu_sensor']);
    return [MPU_MAP[t] || "letu_sensor.mpu('anglez')", Blockly.Python.ORDER_ATOMIC];
};

// ============================== 两驱巡线 / 陀螺仪 ==============================
Blockly.Python.forBlock['line_Mode'] = function () {
    var m = letu_f(this, 'lineMode', 'LINE_BLACK');
    return 'follower.SetLineMode(follower.' + m + ')\n';
};

Blockly.Python.forBlock['Turn_in_place'] = function () {
    var turn = letu_f(this, 'turn', '1');
    var n0 = letu_v(this, 'num0', '60');
    var n1 = letu_v(this, 'num1', '0.5');
    var n2 = letu_v(this, 'num2', '1');
    var n3 = letu_v(this, 'num3', '30');
    var fm = letu_v(this, 'IsFengming', '1');
    return 'follower.Turn_in_place(' + turn + ', ' + n0 + ', ' + n1 + ', ' + n3 + ', ' + n2 + ', ' + fm + ')\n';
};

Blockly.Python.forBlock['alignline'] = function () {
    var kp = letu_v(this, 'Kp', '0.5');
    var l1 = letu_f(this, 'light_ID1', '2');
    var l2 = letu_f(this, 'light_ID2', '3');
    var ly = letu_v(this, 'lyuzhi', '30');
    var ry = letu_v(this, 'ryuzhi', '30');
    return 'letu4.unsupported("alignline", ' + kp + ', ' + l1 + ', ' + l2 + ', ' + ly + ', ' + ry + ')\n';
};

Blockly.Python.forBlock['alignToLine'] = function () {
    var fw = letu_f(this, 'forward', '1');
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var err = letu_v(this, 'runTimes', '3');
    return 'follower.alignToLine(' + fw + ', ' + kp + ', ' + kd + ', ' + err + ')\n';
};

Blockly.Python.forBlock['alignVerticalLine'] = function () {
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var err = letu_v(this, 'alignErrThresh', '3');
    return 'follower.alignVerticalLine(' + kp + ', ' + kd + ', ' + err + ')\n';
};

Blockly.Python.forBlock['turnStopAtLine'] = function () {
    var post = letu_f(this, 'post', '1');
    var turn = letu_f(this, 'turn', '1');
    var light = letu_f(this, 'light_ID', '4');
    var n0 = letu_v(this, 'num0', '60');
    var n1 = letu_v(this, 'num1', '30');
    return 'follower.turnStopAtLine(' + turn + ', ' + light + ', ' + n0 + ', ' + n1 + ', ' + post + ')\n';
};

Blockly.Python.forBlock['rotate_by_seeline'] = function () {
    var l = letu_v(this, 'mLspeed', '40');
    var r = letu_v(this, 'mRspeed', '40');
    var light = letu_f(this, 'light_ID', '4');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var dly = letu_v(this, 'delayed', '0');
    return 'follower.rotate_by_seeline(' + l + ', ' + r + ', ' + light + ', ' + yuzhi + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['linefollower_onelight_byline_yuZhi'] = function () {
    var dir = letu_f(this, 'heiBian', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var light = letu_f(this, 'light_ID', '4');
    var yuzhi = letu_v(this, 'yuZhi', '30');
    return 'follower.linefollower_onelight_byline_yuZhi(' + dir + ', ' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + light + ', ' + yuzhi + ')\n';
};

Blockly.Python.forBlock['linefollower_onelight_byline_time'] = function () {
    var dir = letu_f(this, 'heiBian', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var light = letu_f(this, 'light_ID', '4');
    var dly = letu_v(this, 'delayed', '1000');
    return 'follower.linefollower_onelight_byline_time(' + dir + ', ' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + light + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['linefollower_twolight_byCondition'] = function () {
    var cond = letu_v(this, 'BOOL', 'False');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    return 'while not (' + cond + '):\n'
        + '  follower.linefollower_twolight_byCondition(' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ')\n'
        + 'motor.motorRun12(0, 0)\n';
};

Blockly.Python.forBlock['linefollower_twolight_byTime'] = function () {
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var off = letu_v(this, 'offcometime', '500');
    var t = letu_v(this, 'iTime', '3000');
    return 'follower.linefollower_twolight_byTime(' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + off + ', ' + t + ')\n';
};

Blockly.Python.forBlock['linefollower_twolight_byJunction'] = function () {
    var road = letu_f(this, 'ROAD_TYPE', '104');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var dly = letu_v(this, 'delayed', '0');
    return 'follower.linefollower_twolight_byJunction(' + road + ', ' + target + ', ' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + yuzhi + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['linefollower_twolight_bydistance'] = function () {
    return 'letu4.unsupported("linefollower_twolight_bydistance")\n';
};


Blockly.Python.forBlock['linefollower_twolight_byEncoder'] = function () {
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var dis = letu_v(this, 'distance', '100');
    return 'encoder.linefollower_twolight_byEncoder(' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + dis + ')\n';
};

Blockly.Python.forBlock['linefollower_fourlight_byTime'] = function () {
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var t = letu_v(this, 'iTime', '3000');
    return 'follower.linefollower_fourlight_byTime(' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + t + ')\n';
};

Blockly.Python.forBlock['linefollower_fourlight_byJunction'] = function () {
    var road = letu_f(this, 'ROAD_TYPE', '104');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var dly = letu_v(this, 'delayed', '0');
    return 'follower.linefollower_fourlight_byJunction(' + road + ', ' + target + ', ' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + yuzhi + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['linefollower_fourlight_rodeCome'] = function () {
    var road = letu_f(this, 'ROAD_TYPE', '104');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var dly = letu_v(this, 'delayed', '0');
    return 'follower.linefollower_fourlight_rodeCome(' + road + ', ' + target + ', ' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + yuzhi + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['linefourLight_Ecoder_seeLine'] = function () {
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'kp', '0.5');
    var juli = letu_v(this, 'juli', '100');
    var yuzhi = letu_v(this, 'yuzhi', '30');
    var guoxian = letu_v(this, 'guoxian', '0');
    return 'encoder.linefollower_twolight_byEncoder(' + sMin + ', ' + sMax + ', ' + kp + ', 0.3, 0.5, ' + juli + ')\n'
        + 'follower.linefollower_fourlight_byJunction(104, 1, ' + sMin + ', ' + sMin + ', 0.2, 0.01, 0.01, ' + yuzhi + ', ' + guoxian + ')\n';
};

Blockly.Python.forBlock['EncoderPID_TurnAngleWheel'] = function () {
    var kp = letu_v(this, 'Kp', '0.5');
    var sp = letu_v(this, 'mspeed', '45');
    var ang = letu_v(this, 'Angle', '90');
    var side = letu_f(this, 'WHEEL_SIDE', '0');
    return 'encoder.EncoderPID_TurnAngleWheel(' + kp + ', ' + sp + ', ' + ang + ', ' + side + ')\n';
};

Blockly.Python.forBlock['gyroPidStraight'] = function () {
    var dir = letu_f(this, 'DIR1', '1');
    var minS = letu_v(this, 'minSpeed', '20');
    var maxS = letu_v(this, 'mspeed', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var num = letu_v(this, 'encoderNum', '1040');
    return 'encoder.gyroPidStraight(' + dir + ', ' + minS + ', ' + maxS + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + num + ')\n';
};

Blockly.Python.forBlock['gyroPID_TurnAngle'] = function () {
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var rate = letu_v(this, 'maxTurnRate', '60');
    var ang = letu_v(this, 'Angle', '90');
    return 'encoder.gyroPID_TurnAngle(' + kp + ', ' + ki + ', ' + kd + ', ' + rate + ', ' + ang + ')\n';
};

Blockly.Python.forBlock['gyroPID_TurnAngleWheel'] = function () {
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var rate = letu_v(this, 'maxTurnRate', '60');
    var ang = letu_v(this, 'Angle', '90');
    var side = letu_f(this, 'WHEEL_SIDE', '0');
    return 'encoder.gyroPID_TurnAngleWheel(' + kp + ', ' + ki + ', ' + kd + ', ' + rate + ', ' + ang + ', ' + side + ')\n';
};

Blockly.Python.forBlock['gyroPidStraightUntilLine'] = function () {
    var dir = letu_f(this, 'DIR1', '1');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    var light = letu_f(this, 'light_ID', '4');
    var daOrxiao = letu_f(this, 'daOrxiao', '1');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var dis = letu_v(this, 'delayed', '0');
    return 'encoder.gyroPidStraightUntilLine(' + dir + ', ' + target + ', ' + sMin + ', ' + sMax + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + light + ', ' + daOrxiao + ', ' + yuzhi + ', ' + dis + ')\n';
};

Blockly.Python.forBlock['IMU_StraightControl'] = function () {
    var dir = letu_f(this, 'DIR1', '1');
    var cond = letu_v(this, 'BOOL', 'False');
    var sp = letu_v(this, 'targetSpeed', '60');
    var kp = letu_v(this, 'Kp', '0');
    var ki = letu_v(this, 'Ki', '0');
    var kd = letu_v(this, 'Kd', '0');
    return 'encoder.resetIMUStraight()\n'
        + 'while not (' + cond + '):\n'
        + '  encoder.IMU_StraightControl(' + dir + ', ' + sp + ', ' + kp + ', ' + ki + ', ' + kd + ')\n'
        + 'motor.motorRun12(0, 0)\n';
};

// ============================== 麦轮 ==============================
Blockly.Python.forBlock['initMecanum'] = function () {
    var base = letu_v(this, 'wheelBase', '17.5');
    var track = letu_v(this, 'wheelTrack', '8.0');
    var radius = letu_v(this, 'wheelRadius', '5.8');
    return 'mecanum = letu_mec.MecanumWheel(' + base + ', ' + track + ', ' + radius + ', 100)\n';
};

Blockly.Python.forBlock['Setmotor_mecanum'] = function () {
    // 默认 (1,0,1,0)：M2/M4 镜像安装，翻成反向，四轮物理上同向
    var d1 = letu_f(this, 'DIR1', '1');
    var d2 = letu_f(this, 'DIR2', '0');
    var d3 = letu_f(this, 'DIR3', '1');
    var d4 = letu_f(this, 'DIR4', '0');
    return 'encoder.initEncoders()\n'
        + 'motor.setAllMotorDirections(' + d1 + ', ' + d2 + ', ' + d3 + ', ' + d4 + ')\n'
        + 'motor.InitLightSensorCalib(0)\n';
};

Blockly.Python.forBlock['yanganControl'] = function () {
    return 'letu4.ps2_control(mecanum)\n';
};

Blockly.Python.forBlock['mecEquations'] = function () {
    var vx = letu_v(this, 'VX', '0');
    var vy = letu_v(this, 'VY', '0');
    var wz = letu_v(this, 'WZ', '0');
    return 'mecanum.mecEquations(' + vx + ', ' + vy + ', ' + wz + ')\n';
};

Blockly.Python.forBlock['rotateToTarget'] = function () {
    var kp = letu_v(this, 'KP', '0.12');
    var ki = letu_v(this, 'ki', '0.01');
    var kd = letu_v(this, 'kd', '0.01');
    var yaw = letu_v(this, 'YAW', '90');
    return 'mecanum.rotateToTarget(' + kp + ', ' + ki + ', ' + kd + ', ' + yaw + ')\n';
};

Blockly.Python.forBlock['mecRotateAroundSide'] = function () {
    var side = letu_f(this, 'side', '0');
    var radius = letu_v(this, 'radius', '0');
    var angle = letu_v(this, 'angle', '90');
    var speed = letu_v(this, 'speed', '50');
    var kp = letu_v(this, 'KP', '0.12');
    var ki = letu_v(this, 'ki', '0.01');
    var kd = letu_v(this, 'kd', '0.01');
    var vyK = letu_v(this, 'vyK', '0.101');
    return 'mecanum.mecRotateAroundSide(' + angle + ', ' + radius + ', ' + speed + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + side + ', ' + vyK + ')\n';
};

Blockly.Python.forBlock['Mec_turnStopAtLine'] = function () {
    var post = letu_f(this, 'post', '1');
    var turn = letu_f(this, 'turn', '1');
    var light = letu_f(this, 'light_ID', '4');
    var n0 = letu_v(this, 'num0', '60');
    var n1 = letu_v(this, 'num1', '30');
    return 'mecanum.Mec_turnStopAtLine(' + post + ', ' + turn + ', ' + light + ', ' + n0 + ', ' + n1 + ')\n';
};

Blockly.Python.forBlock['mec_speedChange_byJunction'] = function () {
    var road = letu_f(this, 'ROAD_TYPE', '104');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kpx = letu_v(this, 'kp_x', '0.2');
    var kdx = letu_v(this, 'kd_x', '0.01');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var kg = letu_f(this, 'kaiguan', '0');
    var times = letu_v(this, 'Times', '1');
    var dly = letu_v(this, 'delayed', '0');
    return 'mecanum.mec_speedChange_byJunction(' + road + ', ' + target + ', ' + sMin + ', ' + sMax + ', '
        + kpx + ', ' + kdx + ', ' + kpx + ', ' + kdx + ', ' + yuzhi + ', ' + kg + ', ' + times + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['mec_linefollower_acc_dec'] = function () {
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var kd = letu_v(this, 'Kd', '0');
    var dist = letu_v(this, 'distance', '100');
    return 'mecanum.mec_linefollower_acc_dec(' + sMin + ', ' + sMax + ', ' + kp + ', ' + kd + ', ' + dist + ')\n';
};

Blockly.Python.forBlock['mecMoveByAngleOpen'] = function () {
    var clock = letu_v(this, 'clock', '12');
    var speed = letu_v(this, 'speed', '40');
    var imu = letu_bool(this, 'imu');
    return 'mecanum.mecMoveByAngleOpen((' + clock + ') * 30.0, ' + speed + ', ' + imu + ')\n';
};

Blockly.Python.forBlock['mecMoveByAngleOpenCondition'] = function () {
    var clock = letu_v(this, 'clock', '12');
    var speed = letu_v(this, 'speed', '40');
    var cond = letu_v(this, 'condition', 'False');
    var post = letu_v(this, 'postRunCm', '0');
    var imu = letu_bool(this, 'imu');
    var code = '';
    if (cond === 'False') {
        code += '# 警告：未接停止条件，将无限运动！\n';
    }
    code += 'mecanum.mecMoveByAngleOpen((' + clock + ') * 30.0, ' + speed + ', ' + imu + ')\n';
    code += 'while not (' + cond + '):\n';
    code += '  mecanum.move()\n';
    code += '  time.sleep_ms(2)\n';
    code += 'mecanum.mecEquations(0, 0, 0)\n';
    code += 'if (' + post + ') > 0.05:\n';
    code += '  mecanum.mecMoveByAngle((' + clock + ') * 30.0, ' + post + ', ' + speed + ', 1.0, ' + imu + ', False)\n';
    return code;
};

Blockly.Python.forBlock['mecMoveByAngle'] = function () {
    var clock = letu_v(this, 'clock', '12');
    var dist = letu_v(this, 'distance', '30');
    var speed = letu_v(this, 'speed', '40');
    var comp = letu_v(this, 'comp', '1.0');
    var imu = letu_bool(this, 'imu');
    var slow = letu_bool(this, 'slowDown');
    return 'mecanum.mecMoveByAngle((' + clock + ') * 30.0, ' + dist + ', ' + speed + ', ' + comp + ', ' + imu + ', ' + slow + ')\n';
};

Blockly.Python.forBlock['mecMoveByTime'] = function () {
    var clock = letu_v(this, 'clock', '12');
    var t = letu_v(this, 'time', '1000');
    var speed = letu_v(this, 'speed', '40');
    var imu = letu_bool(this, 'imu');
    var slow = letu_bool(this, 'slowDown');
    return 'mecanum.mecMoveByTime((' + clock + ') * 30.0, ' + t + ', ' + speed + ', ' + imu + ', ' + slow + ')\n';
};

Blockly.Python.forBlock['mecAlignToLine'] = function () {
    var goBack = (letu_f(this, 'forward', '1') === '1') ? 'False' : 'True';
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var err = letu_v(this, 'runTimes', '3');
    return 'mecanum.Mec_alignToLine(' + goBack + ', ' + kp + ', ' + kd + ', ' + err + ')\n';
};

Blockly.Python.forBlock['mecAlignToLineRear'] = function () {
    var goBack = (letu_f(this, 'forward', '1') === '1') ? 'False' : 'True';
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var err = letu_v(this, 'runTimes', '3');
    return 'mecanum.Mec_alignToLine_Rear(' + goBack + ', ' + kp + ', ' + kd + ', ' + err + ')\n';
};

Blockly.Python.forBlock['mecAlignVerticalLine'] = function () {
    var pair = letu_f(this, 'pairSel', '0');
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var err = letu_v(this, 'alignErrThresh', '3');
    return 'mecanum.alignVerticalLine(' + pair + ', ' + kp + ', ' + kd + ', ' + err + ')\n';
};

Blockly.Python.forBlock['mecAlignSideLine'] = function () {
    var dir = letu_f(this, 'dir', '1');
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var err = letu_v(this, 'errThresh', '3');
    var pair = letu_v(this, 'pairSel', '0');
    return 'mecanum.mecAlignSideLine(' + dir + ', ' + kp + ', ' + kd + ', ' + err + ', ' + pair + ')\n';
};

Blockly.Python.forBlock['mec_FollowLineStop'] = function () {
    var goForward = letu_f(this, 'goForward', 'True');
    var kp = letu_v(this, 'kp', '0.5');
    var kd = letu_v(this, 'kd', '0');
    var vy = letu_v(this, 'vySpeed', '40');
    var pair = letu_f(this, 'pairSel', '0');
    var edge = letu_f(this, 'edgeSel', '0');
    var cross = letu_f(this, 'crossChSel', '0');
    var need = letu_v(this, 'crossFilterNeed', '0');
    return 'mecanum.mec_FollowLineStop(' + goForward + ', ' + kp + ', ' + kd + ', ' + vy + ', ' + pair + ', ' + edge + ', ' + cross + ', ' + need + ')\n';
};

Blockly.Python.forBlock['mecFollowLineDistanceStop'] = function () {
    var goForward = letu_f(this, 'goForward', 'True');
    var kp = letu_v(this, 'Kp', '0.5');
    var kd = letu_v(this, 'Kd', '0');
    var vy = letu_v(this, 'vySpeed', '40');
    var pair = letu_f(this, 'pairSel', '0');
    var edge = letu_f(this, 'edgeSel', '0');
    var stopCm = letu_v(this, 'stopCm', '30');
    return 'mecanum.mec_FollowLine_DistanceStop(' + goForward + ', ' + kp + ', ' + kd + ', ' + vy + ', ' + pair + ', ' + edge + ', ' + stopCm + ')\n';
};

Blockly.Python.forBlock['mec_speedChange_byJunction_Rear'] = function () {
    var road = letu_f(this, 'ROAD_TYPE', '104');
    var target = letu_v(this, 'junctionCountTarget', '1');
    var sMin = letu_v(this, 'speedMin', '20');
    var sMax = letu_v(this, 'speedMax', '60');
    var kp = letu_v(this, 'Kp', '0.5');
    var kd = letu_v(this, 'Kd', '0');
    var kpx = letu_v(this, 'kp_x', '0.2');
    var kdx = letu_v(this, 'kd_x', '0.01');
    var yuzhi = letu_v(this, 'seeyuzhi', '30');
    var kg = letu_f(this, 'kaiguan', '0');
    var times = letu_v(this, 'Times', '1');
    var dly = letu_v(this, 'delayed', '0');
    return 'mecanum.mec_speedChange_byJunction_Rear(' + road + ', ' + target + ', ' + sMin + ', ' + sMax + ', '
        + kp + ', ' + kd + ', ' + kpx + ', ' + kdx + ', ' + yuzhi + ', ' + kg + ', ' + times + ', ' + dly + ')\n';
};

Blockly.Python.forBlock['mec_runDistanceLine'] = function () {
    var clock = letu_v(this, 'clock', '12');
    var speed = letu_v(this, 'speed', '40');
    var imu = letu_bool(this, 'imu');
    var mode = letu_f(this, 'lineStopMode', '0');
    var pair = letu_f(this, 'pairSel', '0');
    var post = letu_v(this, 'postRunCm', '0');
    var thr = letu_v(this, 'lineThreshold', '30');
    return 'mecanum.mec_runDistanceLine((' + clock + ') * 30.0, ' + speed + ', ' + imu + ', ' + mode + ', ' + pair + ', ' + post + ', ' + thr + ')\n';
};

Blockly.Python.forBlock['twoWheelRotateAroundSide'] = function () {
    var side = letu_f(this, 'side', '0');
    var radius = letu_v(this, 'radius', '0');
    var angle = letu_v(this, 'angle', '90');
    var speed = letu_v(this, 'speed', '20');
    var kp = letu_v(this, 'KP', '0.12');
    var ki = letu_v(this, 'ki', '0.01');
    var kd = letu_v(this, 'kd', '0.01');
    var rk = letu_v(this, 'radiusK', '1.0');
    return 'encoder.twoWheelRotateAroundSide(' + angle + ', ' + radius + ', ' + speed + ', ' + kp + ', ' + ki + ', ' + kd + ', ' + side + ', ' + rk + ')\n';
};

// ============================== CodexPad 蓝牙手柄 ==============================
var CODEPAD_BTN = {
    kUp: 'BTN_UP', kDown: 'BTN_DOWN', kLeft: 'BTN_LEFT', kRight: 'BTN_RIGHT',
    kL1: 'BTN_L1', kL2: 'BTN_L2', kL3: 'BTN_L3',
    kR1: 'BTN_R1', kR2: 'BTN_R2', kR3: 'BTN_R3',
    kCrossA: 'BTN_CROSS_A', kCircleB: 'BTN_CIRCLE_B',
    kSquareX: 'BTN_SQUARE_X', kTriangleY: 'BTN_TRIANGLE_Y',
    kStart: 'BTN_START', kSelect: 'BTN_SELECT', kHome: 'BTN_HOME'
};

var CODEPAD_AXIS = {
    kLeftStickX: 'AXIS_LX', kLeftStickY: 'AXIS_LY',
    kRightStickX: 'AXIS_RX', kRightStickY: 'AXIS_RY'
};

var CODEPAD_PWR = {
    kMinus16dBm: '-16', kMinus12dBm: '-12', kMinus8dBm2: '-8', kMinus5dBm: '-5',
    kMinus3dBm: '-3', kMinus1dBm: '-1', k0dBm: '0', k1dBm: '1', k2dBm: '2',
    k3dBm: '3', k4dBm: '4', k5dBm: '5', k6dBm: '6'
};

Blockly.Python.forBlock['codexpad_connect'] = function () {
    var mac = letu_v(this, 'gamepad_mac', '"00:00:00:00:00:00"');
    return 'gamepad = codexpad.default()\n'
        + 'while not gamepad.connect(' + mac + ', 5000):\n'
        + '  print("连接 CodexPad 失败，重试…")\n'
        + 'print("已连接 CodexPad")\n';
};

Blockly.Python.forBlock['codexpad_scanAndConnect'] = function () {
    var b1 = CODEPAD_BTN[letu_f(this, 'button1', 'kStart')] || 'BTN_START';
    var f2 = letu_f(this, 'button2', 'None');
    var mask = 'codexpad.button_mask(codexpad.' + b1
        + ((f2 !== 'None' && CODEPAD_BTN[f2]) ? (', codexpad.' + CODEPAD_BTN[f2]) : '')
        + ')';
    return 'gamepad = codexpad.default()\n'
        + 'while not gamepad.scan_and_connect(' + mask + '):\n'
        + '  print("扫描并连接 CodexPad 失败，重试…")\n'
        + 'print("已连接 CodexPad")\n';
};

Blockly.Python.forBlock['codexpad_isConnected'] = function () {
    return ['gamepad.is_connected()', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['codexpad_update'] = function () {
    return 'gamepad.update()\n';
};

Blockly.Python.forBlock['codexpad_isButtonPressed'] = function () {
    var btn = CODEPAD_BTN[letu_f(this, 'button', 'kUp')] || 'BTN_UP';
    var st = letu_f(this, 'buttonStatus', 'pressed');
    var fn = (st === 'released') ? 'released' : ((st === 'holding') ? 'holding' : 'pressed');
    return ['gamepad.' + fn + '(codexpad.' + btn + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['codexpad_getJoystickValue'] = function () {
    var ax = CODEPAD_AXIS[letu_f(this, 'axis', 'kLeftStickX')] || 'AXIS_LX';
    return ['gamepad.axis_value(codexpad.' + ax + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['codexpad_setTxPower'] = function () {
    var p = CODEPAD_PWR[letu_f(this, 'power', 'k0dBm')] || '0';
    return 'gamepad.set_remote_tx_power(' + p + ')\n';
};

Blockly.Python.forBlock['codexpad_remote_update'] = function () {
    var mec = letu_f(this, 'MEC', 'mecanum');
    return 'codexpad.remote_control(' + mec + ')\n';
};

// ============================== 传感器读取（超声波 / IIC 超声波） ==============================
// 全部逻辑都在固件冻结的库里（letu_sensor / sr09），这里只输出一行调用，代码区不出现 def。
Blockly.Python.forBlock['ultra_ping_dist'] = function (block) {
    var g = block.getFieldValue('UNIT') || 'cm';
    var trig = letu_pin_num(block, 'TRIG_PIN', '4');
    var echo = letu_pin_num(block, 'ECHO_PIN', '5');
    letu_prelude(['letu_sensor']);
    return ['letu_sensor.sonar_' + g + '(' + trig + ', ' + echo + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['ultra_sr09_dist'] = function (block) {
    var g = block.getFieldValue('UNIT') || 'cm';
    var addr = block.getFieldValue('ADDR') || '0xE8';
    letu_prelude(['sr09']);
    return ['sr09.dist_' + g + '(' + addr + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['sr09_temp'] = function (block) {
    var bits = block.getFieldValue('BITS') || '12';
    var addr = block.getFieldValue('ADDR') || '0xE8';
    letu_prelude(['sr09']);
    return ['sr09.temp(' + addr + ', ' + bits + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['sr09_denoise'] = function (block) {
    var code = block.getFieldValue('CODE') || '0x70';
    var addr = block.getFieldValue('ADDR') || '0xE8';
    letu_prelude(['sr09']);
    return 'sr09.denoise(' + addr + ', ' + code + ')\n';
};

Blockly.Python.forBlock['sr09_led'] = function (block) {
    var on = block.getFieldValue('ON') || '1';
    var addr = block.getFieldValue('ADDR') || '0xE8';
    letu_prelude(['sr09']);
    return 'sr09.led(' + addr + ', ' + on + ')\n';
};

Blockly.Python.forBlock['sr09_sleep'] = function (block) {
    var short = block.getFieldValue('SHORT') || '0';
    var addr = block.getFieldValue('ADDR') || '0xE8';
    letu_prelude(['sr09']);
    return 'sr09.sleep_mode(' + addr + ', ' + short + ')\n';
};

Blockly.Python.forBlock['sr09_setaddr'] = function (block) {
    var oldA = block.getFieldValue('OLD') || '0xE8';
    var newA = block.getFieldValue('NEW') || '0xD0';
    letu_prelude(['sr09']);
    return 'sr09.set_addr(' + oldA + ', ' + newA + ')\n';
};

// ============================== 超声波 ==============================
// 和测距块用同一个库（letu_sensor.sonar_cnt），底层是固件 letu.sonar_cnt，代码区只有一行。
Blockly.Python.forBlock['ultra_obstacle_cnt_reset'] = function () {
    var trig = letu_pin_num(this, 'TRIG_PIN', '4');
    var echo = letu_pin_num(this, 'ECHO_PIN', '5');
    var dist = letu_f(this, 'DIST_THRESH', '20');
    var interval = letu_f(this, 'INTERVAL_MS', '50');
    letu_prelude(['letu_sensor']);
    return 'letu_sensor.sonar_cnt(' + trig + ', ' + echo + ', ' + dist + ', ' + interval + ')\n';
};

Blockly.Python.forBlock['ultra_obstacle_cnt_read'] = function () {
    letu_prelude(['letu_sensor']);
    return ['letu_sensor.sonar_cnt(0, 0, 0, 0)', Blockly.Python.ORDER_ATOMIC];
};

// ============================== 闭环步进（SMD） ==============================
Blockly.Python.forBlock['smd_init'] = function () {
    var baud = letu_f(this, 'BAUD_RATE', '115200');
    var tx = letu_v(this, 'TX_PIN', '47');
    var rx = letu_v(this, 'RX_PIN', '37');
    return 'smd.init(tx=' + tx + ', rx=' + rx + ', baud=' + baud + ')\n'
        + 'time.sleep_ms(100)\n';
};

Blockly.Python.forBlock['smd_enable'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    var st = letu_f(this, 'STATE', '1');
    return 'smd.smd_motor_enable(' + addr + ', ' + st + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_set_slave'] = function () {
    var cur = letu_v(this, 'CURR_ADDR', '1');
    var nw = letu_v(this, 'NEW_ADDR', '2');
    return 'smd.smd_set_slave_add(' + cur + ', ' + nw + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_set_group'] = function () {
    var cur = letu_v(this, 'CURR_ADDR', '1');
    var nw = letu_v(this, 'NEW_ADDR', '1');
    return 'smd.smd_set_group_add(' + cur + ', ' + nw + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_param_save'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_param_save(' + addr + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_cal_encoder'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_cal_encoder(' + addr + ')\n'
        + 'smd.handle_ack(3000)  # 校准需要时间\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_reset_factory'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_reset_factory(' + addr + ')\n'
        + 'smd.handle_ack(3000)  # 恢复出厂并重新校准\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_set_step'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    var step = letu_v(this, 'STEP', '16');
    return 'smd.smd_set_step(' + addr + ', ' + step + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_move_relative'] = function () {
    var dir = letu_f(this, 'DIR', '0');
    var addr = letu_v(this, 'ADDR', '1');
    var acc = letu_v(this, 'ACC', '100');
    var sp = letu_v(this, 'SPEED', '300');
    var pulses = letu_v(this, 'PULSES', '51200');
    var wait = (letu_bool(this, 'WAIT_ACK') === 'True');
    return 'smd.smd_pos_rel_mode(' + addr + ', ' + dir + ', ' + acc + ', ' + sp + ', ' + pulses + ')\n'
        + (wait ? 'smd.handle_ack(50)\n' : 'time.sleep_ms(10)  # 分组/广播模式\n');
};

Blockly.Python.forBlock['smd_move_absolute'] = function () {
    var dir = letu_f(this, 'DIR', '0');
    var addr = letu_v(this, 'ADDR', '1');
    var acc = letu_v(this, 'ACC', '100');
    var sp = letu_v(this, 'SPEED', '300');
    var pos = letu_v(this, 'TARGET_POS', '0');
    var wait = (letu_bool(this, 'WAIT_ACK') === 'True');
    return 'smd.smd_pos_mode(' + addr + ', ' + dir + ', ' + acc + ', ' + sp + ', ' + pos + ')\n'
        + (wait ? 'smd.handle_ack(50)\n' : 'time.sleep_ms(10)  # 分组/广播模式\n');
};

Blockly.Python.forBlock['smd_speed_mode'] = function () {
    var dir = letu_f(this, 'DIR', '0');
    var addr = letu_v(this, 'ADDR', '1');
    var acc = letu_v(this, 'ACC', '100');
    var sp = letu_v(this, 'SPEED', '300');
    var wait = (letu_bool(this, 'WAIT_ACK') === 'True');
    return '# 速度模式填 0 无法停止电机\n'
        + 'smd.smd_speed_mode(' + addr + ', ' + dir + ', ' + acc + ', float(' + sp + '))\n'
        + (wait ? 'smd.handle_ack(50)\n' : 'time.sleep_ms(10)  # 分组/广播模式\n');
};

Blockly.Python.forBlock['smd_stop_now'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_stop_now(' + addr + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_clear_sta'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_clear_sta(' + addr + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_angle_to_zero'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_angle_to_zero(' + addr + ')\n'
        + 'time.sleep_ms(20)  # 底层不回 ack\n';
};

Blockly.Python.forBlock['smd_origin_aoto_zero'] = function () {
    var flag = letu_f(this, 'FLAG', '1');
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_origin_aoto_zero(' + addr + ', ' + flag + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_origin_read_sta'] = function () {
    var addr = letu_v(this, 'ADDR', '1');
    return 'smd.smd_origin_read_sta(' + addr + ')\n'
        + 'smd.handle_ack(50)\n'
        + 'time.sleep_ms(10)\n';
};

Blockly.Python.forBlock['smd_set_soft_limit'] = function () {
    var ctrl = letu_f(this, 'CTRL', '1');
    var addr = letu_v(this, 'ADDR', '1');
    var left = letu_v(this, 'LEFT_POS', '0');
    var right = letu_v(this, 'RIGHT_POS', '153600');
    var code = '';
    if (ctrl === '1') {
        code += '# 设置左限位坐标\n';
        code += 'smd.smd_origin_set_left_pos(' + addr + ', ' + left + ')\n';
        code += 'smd.handle_ack(50)\n';
        code += 'time.sleep_ms(10)\n';
        code += '# 设置右限位坐标\n';
        code += 'smd.smd_origin_set_right_pos(' + addr + ', ' + right + ')\n';
        code += 'smd.handle_ack(50)\n';
        code += 'time.sleep_ms(10)\n';
    }
    code += '# 开启/关闭软限位\n';
    code += 'smd.smd_origin_l_r_switch(' + addr + ', ' + ctrl + ')\n';
    code += 'smd.handle_ack(50)\n';
    code += 'time.sleep_ms(10)\n';
    return code;
};

// ============================== 众灵总线舵机 ==============================
Blockly.Python.forBlock['zl_servo_init'] = function () {
    var tx = letu_f(this, 'TX_PIN', '41');
    var baud = letu_f(this, 'BAUD', '115200');
    return 'zl = zlservo.ZLServo(tx=' + tx + ', rx=42, baud=' + baud + ')\n';
};

Blockly.Python.forBlock['zl_servo_move'] = function () {
    var id = letu_v(this, 'ID', '0');
    var pwm = letu_v(this, 'PWM', '1500');
    var tm = letu_v(this, 'TIME', '1000');
    return 'zl.move(int(' + id + '), int(' + pwm + '), int(' + tm + '))\n';
};

Blockly.Python.forBlock['zl_servo_set_mode'] = function () {
    var id = letu_f(this, 'ID', '0');
    var mode = letu_f(this, 'MODE', '1');
    return 'zl.set_mode(int(' + id + '), ' + mode + ')\n';
};

Blockly.Python.forBlock['zl_servo_set_id'] = function () {
    var oldId = letu_f(this, 'OLD_ID', '0');
    var newId = letu_f(this, 'NEW_ID', '0');
    return 'zl.set_id(int(' + oldId + '), int(' + newId + '))\n';
};

Blockly.Python.forBlock['zl_servo_unload'] = function () {
    var id = letu_f(this, 'ID', '0');
    return 'zl.unload(int(' + id + '))\n';
};

Blockly.Python.forBlock['zl_servo_load'] = function () {
    var id = letu_f(this, 'ID', '0');
    return 'zl.load(int(' + id + '))\n';
};

Blockly.Python.forBlock['zl_servo_stop'] = function () {
    var id = letu_f(this, 'ID', '0');
    return 'zl.stop(int(' + id + '))\n';
};

Blockly.Python.forBlock['zl_servo_noparam_cmd'] = function () {
    var id = letu_f(this, 'ID', '0');
    var cmd = letu_f(this, 'CMD', 'PCSD');
    return 'zl.cmd(int(' + id + '), "' + cmd + '")\n';
};

Blockly.Python.forBlock['zl_servo_set_init_pos'] = function () {
    var id = letu_f(this, 'ID', '0');
    return 'zl.set_init_pos(int(' + id + '))\n';
};

Blockly.Python.forBlock['zl_servo_set_limit'] = function () {
    var id = letu_f(this, 'ID', '0');
    var cmd = letu_f(this, 'CMD', 'PDMN');
    return 'zl.set_limit(int(' + id + '), "' + cmd + '")\n';
};

// ============================== TCS34725 颜色传感器 ==============================
Blockly.Python.forBlock['letuRobot_tcs34725_begin'] = function () {
    var addr = letu_v(this, 'tcs34725_address', '0x29');
    var atime = (letu_f(this, 'tcs34725_enable_delay', 'TCS34725_INTEGRATIONTIME_24MS'))
        .replace('TCS34725_INTEGRATIONTIME_', 'INTEGRATIONTIME_');
    var gain = (letu_f(this, 'tcs34725_gain', 'TCS34725_GAIN_4X'))
        .replace('TCS34725_GAIN_', 'GAIN_');
    return 'tcs = tcs34725.TCS34725(addr=' + addr + ', atime=tcs34725.' + atime + ', gain=tcs34725.' + gain + ')\n'
        + 'if not tcs.begin():\n'
        + '  print("没有找到 TCS34725，检查接线")\n'
        + '_r = _g = _b = _c = 0\n';
};

Blockly.Python.forBlock['letuRobot_tcs34725_getValue'] = function () {
    var prt = letu_f(this, 'tcs34725_print', '0');
    var code = '_r, _g, _b, _c = tcs.getRawData()\n';
    if (prt === '1') {
        code += 'print("R:", _r, "G:", _g, "B:", _b, "C:", _c)\n';
    }
    return code;
};

Blockly.Python.forBlock['letuRobot_tcs34725_rgbc'] = function () {
    var f = letu_f(this, 'rgbc', 'r');
    return ['_' + f, Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['letuRobot_yunsuan'] = function () {
    var pin = letu_f(this, 'PIN', 'r');
    var n1 = letu_v(this, 'num1', '0');
    var n2 = letu_v(this, 'num2', '0');
    return ['(' + '_' + pin + ' >= (' + n1 + ' - ' + n2 + ')) and (' + '_' + pin + ' <= (' + n1 + ' + ' + n2 + '))',
        Blockly.Python.ORDER_ATOMIC];
};

// ============================== 下拉“常量”积木 ==============================
Blockly.Python.forBlock['lightxiala0'] = function () {
    return [letu_f(this, 'NAME', '14'), Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['seexiala1'] = function () {
    return [letu_f(this, 'NAME', '4'), Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['rodeXiala'] = function () {
    return [letu_f(this, 'NAME', '4'), Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['ljxiala'] = function () {
    return [letu_f(this, 'NAME', '1'), Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['shifou'] = function () {
    return [letu_f(this, 'NAME', '1'), Blockly.Python.ORDER_ATOMIC];
};


// ============================================================================
//  Python 口径的“屏幕/任务”积木（替代原来的 屏幕文字 / 菜单 系列）
//    屏幕显示文字（字符串）、屏幕清屏、任务开始（12 个任务槽）
// ============================================================================
Blockly.Python.forBlock['letu_py_task_start'] = function (block) {
    letu_prelude();   // 整套 import 只在这里输出一次
    var task = letu_f(block, 'TASK', '1');
    var code = '';
    // 这一行是给板子 boot.py 认的：上传后它据此把本程序装进 /task/tN.py，
    // 于是程序出现在 程序应用 → 选择任务 → 任务N 里，而不是开机就自己跑。
    code += '# LETU-TASK-SLOT:' + task + '\n';
    code += '# ==================== 任务 ' + task + ' ====================\n';
    code += 'TASK_ID = ' + task + '\n';
    // 备注：板子“选择任务”里显示在任务图标下方（最多 4 字），menu.py 会读这一行。
    var labelTxt = (block.getFieldValue ? (block.getFieldValue('LABEL') || '') : '') + '';
    labelTxt = labelTxt.substring(0, 4);
    var pyLabel = (Blockly.Python && typeof Blockly.Python.quote_ === 'function')
        ? Blockly.Python.quote_(labelTxt)
        : ("'" + labelTxt.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'");
    code += 'TASK_LABEL = ' + pyLabel + '\n';
    code += 'oled = letu_ui.screen()\n';
    // 板载 cn_font 只收了菜单那几十个字，学生写“你好”会变成空心方框；
    // hzkfont 直接按 unicode 查 12px 汉字库（vfs 里的 /hzk12u.bin），挂上后 ctext 就能出字。
    code += 'try:\n';
    code += '    import hzkfont\n';
    code += '    hzkfont.attach(oled)\n';
    code += 'except Exception:\n';
    code += '    pass\n\n';
    return code;
};

Blockly.Python.forBlock['letu_py_screen_text'] = function (block) {
    var txt = letu_v(block, 'TEXT', "''");
    var line = letu_f(block, 'LINE', '1');
    return 'letu_ui.text(' + txt + ', ' + line + ')\n';
};

Blockly.Python.forBlock['letu_py_screen_text_center'] = function (block) {
    var txt = letu_v(block, 'TEXT', "''");
    var line = letu_f(block, 'LINE', '1');
    return 'letu_ui.text_center(' + txt + ', ' + line + ')\n';
};

Blockly.Python.forBlock['letu_py_screen_clear'] = function (block) {
    return 'letu_ui.clear()\n';
};

// ==================== 10.板载显示：绘图运行时 ====================
// 直接往 letu_ui.screen() 拿到的 sh1106 画布上画，画完 show()；不经过 letu_ui 的行缓冲，
// 所以不会把已有文字整屏擦掉（但下一次“屏幕显示文字”重绘时会把线条覆盖掉，这是预期行为）。
var LETU_OLED_DEF = '';   // 已合并进 letu_ui.py;

function letu_oled_prelude(g) {
    var d = LETU_OLED_DEF;
    try { g.definitions_['letu_oled'] = d; } catch (e) { }
    try {
        if (g.codeMapping && g.codeMapping.definitions_) {
            g.codeMapping.definitions_['letu_oled'] = d;
        }
    } catch (e) { }
}

Blockly.Python.forBlock['letu_py_oled_str'] = function (block, generator) {
    var g = generator || this;
    var txt = letu_v(block, 'TEXT', "''");
    var x = block.getFieldValue('X') || '0';
    var y = block.getFieldValue('Y') || '0';
    var sz = block.getFieldValue('SIZE') || '12';
    return 'letu_ui.ctext(' + txt + ', ' + x + ', ' + y + ', ' + sz + ')\n';
};

Blockly.Python.forBlock['letu_py_oled_line'] = function (block, generator) {
    var g = generator || this;
    var x1 = block.getFieldValue('X1') || '0';
    var y1 = block.getFieldValue('Y1') || '0';
    var x2 = block.getFieldValue('X2') || '0';
    var y2 = block.getFieldValue('Y2') || '0';
    return 'letu_ui.line(' + x1 + ', ' + y1 + ', ' + x2 + ', ' + y2 + ')\n';
};

Blockly.Python.forBlock['letu_py_oled_rect'] = function (block, generator) {
    var g = generator || this;
    var fn = (block.getFieldValue('FILL') === '1') ? 'fill_rect' : 'rect';
    var x = block.getFieldValue('X') || '0';
    var y = block.getFieldValue('Y') || '0';
    var w = block.getFieldValue('W') || '1';
    var h = block.getFieldValue('H') || '1';
    return 'letu_ui.' + fn + '(' + x + ', ' + y + ', ' + w + ', ' + h + ')\n';
};

Blockly.Python.forBlock['letu_py_oled_dot'] = function (block, generator) {
    var g = generator || this;
    var x = block.getFieldValue('X') || '0';
    var y = block.getFieldValue('Y') || '0';
    var on = (block.getFieldValue('ON') === '1') ? '1' : '0';
    return 'letu_ui.pixel(' + x + ', ' + y + ', ' + on + ')\n';
};

Blockly.Python.forBlock['letu_py_oled_pix'] = function (block, generator) {
    var g = generator || this;
    var x = block.getFieldValue('X') || '0';
    var y = block.getFieldValue('Y') || '0';
    return ['letu_ui.get_pixel(' + x + ', ' + y + ')', Blockly.Python.ORDER_ATOMIC];
};

Blockly.Python.forBlock['letu_py_oled_icon'] = function (block, generator) {
    var g = generator || this;
    var ic = block.getFieldValue('ICON') || 'heart';
    var x = block.getFieldValue('X') || '0';
    var y = block.getFieldValue('Y') || '0';
    var sc = block.getFieldValue('SCALE') || '1';
    return 'letu_ui.icon("' + ic + '", ' + x + ', ' + y + ', ' + sc + ')\n';
};

Blockly.Python.forBlock['letu_py_oled_marquee'] = function (block, generator) {
    var g = generator || this;
    var txt = letu_v(block, 'TEXT', "''");
    var y = block.getFieldValue('Y') || '50';
    var sz = block.getFieldValue('SIZE') || '12';
    var sp = block.getFieldValue('SPEED') || '50';
    return 'letu_ui.marquee(' + txt + ', ' + y + ', ' + sz + ', ' + sp + ')\n';
};

Blockly.Python.forBlock['letu_py_oled_type'] = function (block, generator) {
    var g = generator || this;
    var txt = letu_v(block, 'TEXT', "''");
    var y = block.getFieldValue('Y') || '20';
    var sz = block.getFieldValue('SIZE') || '12';
    var gp = block.getFieldValue('GAP') || '200';
    return 'letu_ui.type(' + txt + ', ' + y + ', ' + sz + ', ' + gp + ')\n';
};

