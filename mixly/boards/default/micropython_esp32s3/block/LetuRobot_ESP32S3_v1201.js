(() => {

    'use strict';
if (typeof goog === 'undefined') { window.goog = { require: function () {}, provide: function () {}, exportSymbol: function () {} }; }
    goog.require('Blockly.Blocks');
    goog.require('Mixly.Config');
    goog.require('Mixly.Editor');
    const mediaDirPath = (function () {
        try {
            const src = (document.currentScript && document.currentScript.src) || '';
            return src.replace(/\/[^\/]*$/, '/').replace(/\/block\/$/, '/') + 'media/';
        } catch (e) {
            return 'media/';
        }
    })();
    const { Config, Editor } = Mixly;
    const BOARDS_TYPE = Config.BOARD.boardType;
    const QMC5883L_HUE = 40;
    const SVG_PATH = mediaDirPath + "/compass.svg";
    // 电机方向下拉：M2/M4 这类装反的轮子，直接以「反向」作为默认值，
    // 这样拖出来就是 (1,0,1,0)，代码里四路同号即可四轮同向。
    function letuMotorDirField(defVal) {
        const f = new Blockly.FieldDropdown([["正向", "1"], ["反向", "0"]]);
        try { f.setValue(defVal); } catch (e) { }
        return f;
    }
    // Mixly4 里没有板卡级 profile.default.digital（那是 Mixly2/3 的板卡 profile.js 提供的），
    // 这里做一次安全取值：有就用，没有就退回 ESP32-S3 可用 GPIO 列表。
    const DIGITAL_PINS = (function () {
        try {
            const p = (typeof profile !== 'undefined' && profile) ? profile : null;
            const list = p && p.default && p.default.digital;
            if (Array.isArray(list) && list.length) {
                return list.map(function (x) { return Array.isArray(x) ? x : [String(x), String(x)]; });
            }
        } catch (e) { }
        const out = [];
        for (let i = 0; i <= 48; i++) { out.push([String(i), String(i)]); }
        return out;
    })();
    // SR09 可用 I2C 地址，按手册第 6 页表格，用 8 位写法（默认 0xE8）。
    // MicroPython 内部要 7 位，sr09 库里自动 >>1，0xE8 -> 0x74。
    // 0x70/0x71/0x73/0x74 是电源降噪命令，不是地址，不放进来。
    const SR09_ADDRS = [
        ["0xE8(默认)", "0xE8"],
        ["0xD0", "0xD0"],
        ["0xD2", "0xD2"],
        ["0xD4", "0xD4"],
        ["0xD6", "0xD6"],
        ["0xD8", "0xD8"],
        ["0xDA", "0xDA"],
        ["0xDC", "0xDC"],
        ["0xDE", "0xDE"],
        ["0xE0", "0xE0"],
        ["0xE2", "0xE2"],
        ["0xE4", "0xE4"],
        ["0xE6", "0xE6"],
        ["0xEA", "0xEA"],
        ["0xEC", "0xEC"],
        ["0xEE", "0xEE"],
        ["0xF8", "0xF8"],
        ["0xFA", "0xFA"],
        ["0xFC", "0xFC"],
        ["0xFE", "0xFE"]
    ];
    // 「改地址」块的目标地址默认给 0xD0
    const SR09_NEW_ADDRS = SR09_ADDRS.slice(1).concat([["0xE8", "0xE8"]]);
    Blockly.Blocks.Esp32s3Main_A1 = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/motor.png", 20, 25, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("LetuRobot 直流电机初始化")
                .appendField("M1")
                .appendField(new Blockly.FieldDropdown([["正向", "1"], ["反向", "0"]]), "DIR1")
                .appendField(" ")
                .appendField("M2")
                .appendField(letuMotorDirField('0'), "DIR2")
                .appendField(" ")
                .appendField("M3")
                .appendField(new Blockly.FieldDropdown([["正向", "1"], ["反向", "0"]]), "DIR3")
                .appendField(" ")
                .appendField("M4")
                .appendField(letuMotorDirField('0'), "DIR4");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#054aca");
            this.setTooltip("方向位定义该路电机的正转方向（1=正向 0=反向），代码里四路一律同号下发、不再单独取反。\n默认(1,0,1,0)适配 M2/M4 镜像安装的底盘，四轮物理同向。\n此车从右至左光电依次为1234，光电功能23巡线，14判断路口。");
            this.setHelpUrl("");
        }
    };


    Blockly.Blocks.Esp32s3Main_B1 = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .appendField("LetuRobot  编码电机初始化");
            this.appendValueInput("num2")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("轮径cm");
            this.appendValueInput("num3")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("轮距cm");
            this.appendValueInput("num4")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("ERP");

            // 【新增】AB项翻转复选框，放到最后
            this.appendDummyInput()
                .appendField("AB相翻转")
                .appendField(new Blockly.FieldCheckbox("FALSE"), "SWAP_AB");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0a8570");
            this.setTooltip("轮径D影响车子走距离，改小则走的距离变长。轮径D和轮距W影响转角度，轮距W改大则转的角度变大，\n" +
                "轮径D改小转的角度也变大。所以为了精度如果轮径D改小，轮距W应该调小才不影响原地转角度。ERP=减速比21*倍频数4*线数11。实测为准\n" +
                "AB相翻转：勾选后四个编码器A/B相全部取反，换整批电机方向全反时使用。如配套11对极电机需勾选,ERP=880。13对极电机ERP=1040。");
            this.setHelpUrl("");
        }
    };

   Blockly.Blocks.duzhi = {
    init: function () {
        this.appendDummyInput()
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
            .appendField("自动校准记忆光电值_A组");
        this.appendDummyInput()
            .setAlign(Blockly.ALIGN_LEFT)        
            .appendField(new Blockly.FieldDropdown([
                ["前后移", "0"],
                ["左右摆", "1"]
            ]), "MODE");
        this.appendValueInput("num")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("速度");
        this.appendValueInput("time")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("时间(ms)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#1149b3");
        this.setTooltip(
            "A组右起光电向左管脚为1234，速度设为0可以手推小车校准（如麦轮小车校准）。\n" +
            "运动方式：前后移（前进/后退），左右摆（左转/右转），每段持续设定时间。\n" +
            "获取光电有效值，蜂鸣则获取结束，数据断电保存存储器中。小车巡线前必须光电校准。\n" +
            "如存在明暗环境光，校准时采集点应选择明暗区域的白黑背景。"
        );
        this.setHelpUrl("");
    }
};
    //光电校准值初始化
    Blockly.Blocks.initlight = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
            .appendField("打印测试光电校准值_A组");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#1e51b1");
            this.setTooltip("查看EEPROM里的校准值，编程时不需要");
            this.setHelpUrl("");
        }
    };

    // 光电滤波模式：放在读取光电积木之前，决定它后面所有读光值的滤波方式
    Blockly.Blocks.SetLightFilter = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
                .appendField("光电滤波")
                .appendField(new Blockly.FieldDropdown([
                    ["中值滤波", "1"],
                    ["无滤波", "0"]
                ]), "MODE");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#1149b3");
            this.setTooltip("设定后面所有光电相关积木的滤波方式，A/B 两组一起生效。\n" +
                "中值滤波：3 点滑动取中值，抗噪、数值稳；巡线内部走现采，延迟约 2ms（默认）。\n" +
                "无滤波：直接给瞬时值，延迟最小（巡线 <0.2ms），数值会跳，适合高速巡线。\n" +
                "放在程序开头、读光电积木之前。");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.GetLightSensorValue = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
                .appendField("读取模拟光电值_A组  #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "PIN");
            this.setInputsInline(true);
            this.setOutput(true, null);
            this.setColour("#2452a7");
            this.setTooltip("光电值为映射后的0-100，数值越大背景越白，数值越小背景越黑。光电从右到左依次1234。");
            this.setHelpUrl("");
        }
    };
    /*.............B组光电函数..............................*/
   Blockly.Blocks.duzhi_B = {
    init: function () {
        this.appendDummyInput()
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
            .appendField("自动校准记忆光电值_B组");
        this.appendDummyInput()
            .setAlign(Blockly.ALIGN_LEFT)      
            .appendField(new Blockly.FieldDropdown([
                ["前后移", "0"],
                ["左右摆", "1"]
            ]), "MODE");
        this.appendValueInput("num")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("速度");
        this.appendValueInput("time")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("时间(ms)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#943edb");
        this.setTooltip(
            "B组右起光电向左管脚为47,48,42,41，速度设为0可以手推小车校准\n" +
            "运动方式：前后移（前进/后退），左右摆（右t→左2t→右t，回到中央）。\n" +
            "时间：单程时长（毫秒）。\n" +
            "获取光电有效值，蜂鸣则获取结束，数据断电保存存储器中。小车巡线前必须光电校准。\n" +
            "如存在明暗环境光，采集点应选择明暗区域的白黑背景。多色地图按需采集两个最接近的或者差异最大的！"
        );
        this.setHelpUrl("");
    }
};
    //光电校准值初始化
    Blockly.Blocks.initlight_B = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
            .appendField("打印测试光电校准值_B组");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#943edb");
            this.setTooltip("查看EEPROM里的校准值，编程时不需要");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.GetLightSensorValue_B = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/lamp.png", 20, 20, "*"))
                .appendField("读取模拟光电值_B组  #")
                .appendField(new Blockly.FieldDropdown([
                    ["17", "0"],
                    ["18", "1"],
                    ["19", "2"],
                    ["20", "3"]
                ]), "PIN");
            this.setInputsInline(true);
            this.setOutput(true, null);
            this.setColour("#943edb");
            this.setTooltip("光电值为映射后的0-100，数值越大背景越白，数值越小背景越黑。光电ID0-3分别为GPIO17,18,19,20。用于车尾。");
            this.setHelpUrl("");
        }
    };

    // 按键动作检测（无阻塞轮询版）：D46/D48，单击 / 双击 / 长按开始
    // 为什么不用 onebutton.py：它的回调要靠主循环不停 tick，attachDuringLongPress
    // 在按住期间每 tick 都触发一次，学生一放进循环就把屏幕刷爆；而且 tick 只在
    // 积木所在位置调一次，不放循环里永远不响应。这里改成"执行到就查一次"，
    // 只读一个引脚 + 比一次时间戳，几十微秒返回，不占电机/编码器/巡线。
    Blockly.Blocks.LetuKeyAction = {
        init: function () {
            this.setColour("#d2691e");
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/dot.png", 20, 20, "*"))
                .appendField("按钮")
                .appendField(new Blockly.FieldDropdown([
                    ["D48", "48"],
                    ["D46", "46"]
                ]), "PIN")
                .appendField(new Blockly.FieldDropdown([
                    ["单击", "click"],
                    ["双击", "double"],
                    ["长按开始", "hold"]
                ]), "EVENT");
            this.setOutput(true, null);
            this.setInputsInline(true);
            this.setTooltip("布尔积木：插进「如果 …」的条件口，返回真/假。" +
                "\nD48 = 菜单「下」键，D46 = 菜单「确定/返回」键。" +
                "\n非阻塞：每判断一次只读一次引脚、比一次时间（几十微秒），不影响电机、编码器、巡线。" +
                "\n必须放在「重复执行」里，每轮判断一次。");
            this.setHelpUrl("");
        }
    };

    //多功能按键（旧块，工具箱已隐藏，保留定义是为了老程序还能正常加载）
    Blockly.Blocks.OneButton_interrupt1 = {
        init: function () {
            this.setColour("#d2691e");
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/dot.png", 20, 20, "*"))
                .appendField("按钮")
                .appendField(new Blockly.FieldDropdown([
                    ["D48", "48"],
                    ["D46", "46"]
                ]), "PIN")
                .appendField(new Blockly.FieldDropdown([
                    ["单击", "click"],
                    ["双击", "double"],
                    ["长按开始", "hold"]
                ]), "EVENT");
            this.setOutput(true, null);
            this.setInputsInline(true);
            this.setTooltip("布尔积木：插进「如果 …」的条件口，返回真/假。" +
                "\nD48 = 菜单「下」键，D46 = 菜单「确定/返回」键。" +
                "\n非阻塞：每判断一次只读一次引脚、比一次时间（几十微秒），不影响电机、编码器、巡线。" +
                "\n必须放在「重复执行」里，每轮判断一次。");
            this.setHelpUrl("");
        }
    };
    //////////////////////////////////////////////////
    Blockly.Blocks.MenuTask_Init = {
        init: function () {

            this.setColour("#752007");
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .appendField("LetuRobot 初始化SH1106（128x64） ")
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField("屏幕  #SCL_9 SDA_8  I2C地址  0x3c");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip("");
        }
    };
    Blockly.Blocks.MenuTask_SetNoteText = {
        init: function () {
            this.setColour("#752007");

            // 第一行：OLED、变量名、一级菜单选择
            this.appendDummyInput("ROW_1")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("OLED")
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField(new Blockly.FieldDropdown([
                    ["任务一", "0"], ["任务二", "1"], ["任务三", "2"], ["任务四", "3"], ["任务五", "4"],
                    ["任务六", "5"], ["任务七", "6"], ["任务八", "7"]
                ]), "MENU_NUM");

            // 第二行：一级备注文字
            this.appendDummyInput("ROW_2")
                .appendField("备注")
                .appendField(new Blockly.FieldTextInput(""), "NOTE_STR");

            // 第三行：开启二级菜单复选框
            this.appendDummyInput("ROW_3")

                .appendField("  开启子菜单")
                .appendField(new Blockly.FieldCheckbox("FALSE"), "ENABLE_SUB");
            // 第四行：二级子任务下拉框（默认隐藏）
            this.appendDummyInput("SUB_MENU_INPUT")
                .appendField(" 子任务")
                .appendField(new Blockly.FieldDropdown([
                    ["子任务一", "0"], ["子任务二", "1"], ["子任务三", "2"], ["子任务四", "3"], ["子任务五", "4"],
                    ["子任务六", "5"], ["子任务七", "6"], ["子任务八", "7"]
                ]), "SUB_MENU_NUM");

            // 第五行：二级备注文字（默认隐藏）
            this.appendDummyInput("SUB_NOTE_INPUT")
                .appendField(" 子备注")
                .appendField(new Blockly.FieldTextInput(""), "SUB_NOTE_STR");

            // 第六行：执行语句块
            this.appendStatementInput('DO')
                .appendField("执行");

            // 兼容性设置
            this.setInputsInline(true);
            this.setNextStatement(true, null);
            this.setTooltip("OLED菜单任务创建\n\n【操作说明】\n" +
                "1. 上移键(BOOT)：向上切换菜单项\n" +
                "2. 下移键(D48)：向下切换菜单项\n" +
                "3. 确定键(D46)：短按进入子菜单/执行；长按0.6秒返回上一级\n\n" +
                "【子菜单】\n" +
                "勾选开启后，按确定键会进入该任务的子菜单。子菜单的上下切换、自动滚动、执行逻辑与一级菜单完全一致。");

            // 绑定复选框改变事件（点击复选框时实时响应）
            this.setOnChange(function (changeEvent) {
                if (changeEvent.type === Blockly.Events.BLOCK_CHANGE && changeEvent.element === 'field' && changeEvent.name === 'ENABLE_SUB') {
                    this.updateShape_();
                }
            });

            // 初始化时调用一次，设定默认状态
            this.updateShape_();

            // ================= 关键修复 =================
            // 因为复制/加载时，init 先执行，数据后填充。
            // 使用 setTimeout 延迟到当前事件循环结束后，等 Blockly 把数据填进去，再强制刷新一次形状
            var thisBlock = this;
            setTimeout(function () {
                if (thisBlock.rendered) {
                    thisBlock.updateShape_();
                }
            }, 0);
            // ============================================
        },

        updateShape_: function () {
            var isSubEnabled = this.getFieldValue('ENABLE_SUB') === 'TRUE';

            // 动态隐藏/显示二级菜单的输入行
            if (this.getInput('SUB_MENU_INPUT')) {
                this.getInput('SUB_MENU_INPUT').setVisible(isSubEnabled);
            }
            if (this.getInput('SUB_NOTE_INPUT')) {
                this.getInput('SUB_NOTE_INPUT').setVisible(isSubEnabled);
            }

            // 强制触发重新渲染，解决方块高度不自动缩放的Bug
            if (this.rendered) {
                this.render();
            }
        }
    };

    Blockly.Blocks.MenuTask_LoopRun = {
        init: function () {
            this.setColour("#752007");
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .appendField("OLED")
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField("菜单任务生效");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip("仅在loop放一块，处理按键扫描、屏幕绘制、选中任务执行");
        }
    };

    //显示-OLED-新建页面
    Blockly.Blocks.oled_pageLETU = {
        init: function () {
            this.setColour("#521604");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .appendField(Blockly.Msg.DISPLAY)
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField(Blockly.Msg.OLED_PAGE);
            this.appendStatementInput('DO')
                .appendField('');
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setTooltip("显示字符串，中文字占12*12像素，英文占12*6像素。");
        }
    };
    //显示-OLED-显示字符串
    Blockly.Blocks.oled_drawUTF8 = {
        init: function () {
            this.setColour("#521604");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .appendField(Blockly.Msg.DISPLAY)
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField("显示汉字");
            this.appendValueInput("POS_X", Number)
                .appendField(Blockly.Msg.OLED_START_X)
                .setCheck(Number);
            this.appendValueInput("POS_Y", Number)
                .appendField(Blockly.Msg.OLED_START_Y)
                .setCheck(Number);
            this.appendValueInput("TEXT", String)
                .appendField(Blockly.Msg.OLED_STRING)
                .setCheck([Number, String]);
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setTooltip("显示中文，中文字占12*12像素，英文占12*6像素。");
        }
    };
    Blockly.Blocks.oled_print1 = {
        init: function () {
            this.setColour("#521604");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .appendField(Blockly.Msg.DISPLAY)
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField("显示字符串");
            this.appendValueInput("POS_X", Number)
                .appendField(Blockly.Msg.OLED_START_X)
                .setCheck(Number);
            this.appendValueInput("POS_Y", Number)
                .appendField(Blockly.Msg.OLED_START_Y)
                .setCheck(Number);
            this.appendValueInput("TEXT", String)
                .appendField(Blockly.Msg.OLED_STRING)
                .setCheck([Number, String]);
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setTooltip(Blockly.Msg.oled_print_tooltip);
        }
    };
    Blockly.Blocks.u8g2_clear_display = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/OLED.png", 20, 20, "*"))
                .appendField("OLED显示屏")
                .appendField(new Blockly.FieldTextInput("u8g2"), "NAME")
                .appendField("清屏");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#521604");
            this.setTooltip("执行 u8g2.clearDisplay() 清空屏幕");
        }
    };
    ////////////////////////////////////
    //舵机
    Blockly.Blocks.servo_move_1 = {
        init: function () {
            this.setColour("#5630df");

            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/servo.png", 20, 20, "*"))
            .appendField(new Blockly.FieldDropdown([
                    ["180°", "1"],
                    ["270°", "0"]
                ]), "dushu")
                .appendField(Blockly.Msg.MIXLY_SERVO)
                .appendField(Blockly.Msg.MIXLY_PIN)
                .appendField(new Blockly.FieldDropdown([
                    ['41', '41'], ['42', '42'], ['19', '19'], ['20', '20'], ['37', '37'], ['47', '47']]), "PIN");

            this.appendValueInput("DEGREE", Number)
                .setCheck(Number)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField(Blockly.Msg.MIXLY_DEGREE_0_180);
            this.appendValueInput("DELAY_TIME", Number)
                .setCheck(Number)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField(Blockly.Msg.MIXLY_DELAY + '(' + Blockly.Msg.MIXLY_MILLIS + ')');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setInputsInline(true);
            this.setTooltip(Blockly.Msg.MIXLY_TOOLTIP_BLOCKGROUP_SERVO_MOVE);
            // this.setFieldValue("2", "PIN");
        }
    };
Blockly.Blocks.servo_move_slow = {
    init: function () {
        this.setColour("#5630df");

        this.appendDummyInput("")
            .appendField(new Blockly.FieldImage(mediaDirPath + "/servo.png", 20, 20, "*"))
            .appendField(new Blockly.FieldDropdown([
                ["180°", "1"],
                ["270°", "0"]
            ]), "dushu")
            .appendField(Blockly.Msg.MIXLY_SERVO)
            .appendField(Blockly.Msg.MIXLY_PIN)
            .appendField(new Blockly.FieldDropdown([
                ['41', '41'], ['42', '42'], ['19', '19'], ['20', '20'], ['37', '37'], ['47', '47']
            ]), "PIN");

        this.appendValueInput("START_DEGREE", Number)
            .setCheck(Number)
            .setAlign(Blockly.ALIGN_RIGHT)
            .appendField( " 起始角度");

        this.appendValueInput("DEGREE", Number)
            .setCheck(Number)
            .setAlign(Blockly.ALIGN_RIGHT)
            .appendField("目标角度");

        this.appendValueInput("STEP_DELAY", Number)
            .setCheck(Number)
            .setAlign(Blockly.ALIGN_RIGHT)
            .appendField("每度延时(" + Blockly.Msg.MIXLY_MILLIS + ")");

        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setInputsInline(true);
        this.setTooltip("舵机从起始角度逐度转动到目标角度，每转动1度延时指定时间，用于实现慢速转动");
    }
};

    Blockly.Blocks.servo_move_2 = {
        init: function () {
            this.setColour("#5630df");

            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/servo.png", 20, 20, "*"))
            .appendField("360°")
                .appendField(Blockly.Msg.MIXLY_SERVO)
                .appendField(Blockly.Msg.MIXLY_PIN)
                .appendField(new Blockly.FieldDropdown([
                    ['41', '41'], ['42', '42'], ['19', '19'], ['20', '20'], ['37', '37'], ['47', '47']]), "PIN");
            this.appendValueInput("DEGREE", Number)
                .setCheck(Number)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField(Blockly.Msg.MIXLY_SERVO_WRITEMICROSECONDS);
            this.appendValueInput("DELAY_TIME", Number)
                .setCheck(Number)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("转动时间ms");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setInputsInline(true);
            this.setTooltip("脉冲1500停止，1500-2500逆时针转，1500-500顺时针转，数值离1500越远转速越快,延时是持续时间。\n"
                + "实现功能：以多少转速（正转或反转）转动多少时间停止，所配上电舵机初始角度0度");

            //  this.setFieldValue("2", "PIN");
        }
    };

    //蜂鸣器
    Blockly.Blocks.NanoSPEAKER = {
        init: function () {

            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/speaker.png", 20, 20, "*"))
                .appendField("蜂鸣器")
                .appendField("频率")
                .appendField(new Blockly.FieldDropdown([
                    ["C3 (131Hz) Do", "131"],
                    ["D3 (147Hz) Re", "147"],
                    ["E3 (165Hz) Mi", "165"],
                    ["F3 (175Hz) Fa", "175"],
                    ["G3 (196Hz) So", "196"],
                    ["A3 (220Hz) La", "220"],
                    ["B3 (247Hz) Si", "247"],
                    ["C4 (262Hz) Do", "262"],
                    ["D4 (294Hz) Re", "294"],
                    ["E4 (330Hz) Mi", "330"],
                    ["F4 (349Hz) Fa", "349"],
                    ["G4 (392Hz) So", "392"],
                    ["A4 (440Hz) La", "440"],
                    ["B4 (494Hz) Si", "494"],
                    ["C5 (523Hz) Do", "523"],
                    ["D5 (587Hz) Re", "587"],
                    ["E5 (659Hz) Mi", "659"],
                    ["G5 (784Hz) So", "784"],
                    ["A5 (880Hz) La", "880"],
                    ["C6 (1047Hz) Do", "1047"]
                ]), "freq")
                .appendField("时长")
                .appendField(new Blockly.FieldNumber(200, 1, 10000, 1), "speakerrate")
                .appendField("ms")
                .appendField("循环次数")
                .appendField(new Blockly.FieldNumber(1, 1, 100, 1), "times")
                .appendField("间隔")
                .appendField(new Blockly.FieldNumber(50, 0, 10000, 1), "gap")
                .appendField("ms");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#d99a2b");
            this.setTooltip("蜂鸣器(GPIO45)：频率按音名挑，C3~C6 带唱名；" +
                "\n时长 = 每次发声毫秒数；循环次数 = 重复几遍；间隔 = 两遍之间的静音毫秒。" +
                "\n无源蜂鸣器能听出音调，有源蜂鸣器只响、音调固定。");
            this.setHelpUrl("");
        }
    };

    //双马达驱动
    Blockly.Blocks.MotorRun12 = {
        init: function () {
            this.appendValueInput("mLeftSpeed")
                .setCheck(null)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/motor.png", 20, 20, "*"))
            .appendField("M1M2马达驱动 左速度");
            this.appendValueInput("mRightSpeed")
                .setCheck(null)
                .appendField("右速度");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#5381d6");
            this.setTooltip("机器人车轮马达驱动，左右速度范围值为（-100）~100。正数正转，负数反转");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.lightxiala0 = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([["A0", "14"], ["A1", "15"], ["A2", "16"], ["A3", "17"], ["A4", "18"], ["A5", "19"], ["A6", "20"], ["A7", "21"]]), "NAME");
            this.setOutput(true, null);
            this.setColour(120);
            this.setTooltip("选择光感接口");
            this.setHelpUrl("");
        }
    };



    Blockly.Blocks.seexiala1 = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([["L", "4"], ["R", "1"], ["T", "14"], ["LRT", "104"]]), "NAME");
            this.setOutput(true, null);
            this.setColour(90);
            this.setTooltip("路口类型");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.rodeXiala = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([["L", "4"], ["R", "1"], ["T", "14"], ["LRT", "104"]]), "NAME");
            this.setOutput(true, null);
            this.setColour(90);
            this.setTooltip("路口类型");
            this.setHelpUrl("");
        }
    };




    Blockly.Blocks.extdirxiala = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([["正转", "0"], ["反转", "1"]]), "NAME");
            this.setOutput(true, null);
            this.setColour(90);
            this.setTooltip("选择马达方向");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.ljxiala = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([["小于<", "1"], ["大于>", "2"], ["等于=", "3"]]), "NAME");
            this.setOutput(true, null);
            this.setColour(90);
            this.setTooltip("选择数值比较逻辑");
            this.setHelpUrl("");
        }
    };


    Blockly.Blocks.shifou = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([["是", "1"], ["否", "0"]]), "NAME");
            this.setOutput(true, null);
            this.setColour(90);
            this.setTooltip("请选择是还是否");
            this.setHelpUrl("");
        }
    };



    // 全局公共的电机编码器下拉选项（单独封装）
    // 公共函数：返回一个 电机M1-M4 下拉框（可无限复用，不会冲突）
    function getMotorDropdown() {
        return new Blockly.FieldDropdown([
            ["M1", "1"],
            ["M2", "2"],
            ["M3", "3"],
            ["M4", "4"]
        ]);
    }

    function getRoadDropdown() {
        return new Blockly.FieldDropdown([
            ["L", "4"],
            ["R", "1"],
            ["T", "14"],
            ["LRT", "104"]
        ]);
    }
    Blockly.Blocks.motorControl = {
        init: function () {
            // 正确写法：纯 dummy 输入，不加 setCheck
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/motor.png", 20, 20, "*"))
            .appendField("单个马达控制 ")
                .appendField(getMotorDropdown(), "MOTOR_ID"); // 关键：字段名 MOTOR_ID

            // 速度输入（单独写，更规范）
            this.appendValueInput("motorSpeed")
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("速度");

            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour("#5f8adb");
            this.setTooltip("对机器人单个马达进行控制");
        }
    };

    Blockly.Blocks.enc_count = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .appendField("获得电机编码数")
                .appendField(getMotorDropdown(), "MOTOR_ID");

            this.setOutput(true, "Number");
            this.setColour("#11927d");
            this.setTooltip("获取电机编码数");
        }
    };

    Blockly.Blocks.reset_count = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .appendField("编码数清零");

            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);

            this.setColour("#11927d");
            this.setTooltip("编码数清零");
        }
    };
    Blockly.Blocks.author = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/letu_logo.png", 28, 28, "*"))
                .appendField("LetuRobot_s3_v20261205z  作者wx：Letu_2022  QQ:245346191");
            this.setColour('#A61B29');
            this.setTooltip("");
            this.setHelpUrl("");
        }
    };


    Blockly.Blocks.EncMotorRunAngle = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))

                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("单个电机转编码数 ")
                .appendField(getMotorDropdown(), "MOTOR_ID");
            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("kp");

            this.appendValueInput("mspeed")
                .setCheck(null)
                .appendField("速度");

            this.appendValueInput("Count")
                .setCheck(null)
                .appendField("编码数");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#129983");
            this.setTooltip("按编码器计数转到目标数：一轮 1040 编码，转半圈给 520；正数正向、负数反向。\n相比按角度转，这里直接用编码数，不用再算轮径和齿比。");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.EncoderPID_TurnAngle = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)

                .appendField("编码原地转角")

            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("kp");
            this.appendValueInput("mspeed")
                .setCheck(null)
                .appendField("速度");

            this.appendValueInput("Angle")
                .setCheck(null)
                .appendField("角度");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#1eb39a");
            this.setTooltip("角度正数顺时针转，负数逆时针转。Kp决定两轮速度同步，速度参数影响惯性，惯性影响角度精准度。");
            this.setHelpUrl("");
        }
    };

   
    Blockly.Blocks.driveStraight = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)

                .appendField("编码直线 按距离")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1");

            this.appendValueInput("minSpeed")
                .setCheck(null)
                .appendField("初速");
            this.appendValueInput("mspeed")
                .setCheck(null)
                .appendField("匀速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)

            this.appendValueInput("Kd")
                .setCheck(null)

            this.appendValueInput("encoderNum")
                .setCheck(null)
                .appendField("距离cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#1fb39a");
            this.setTooltip("先把 KD = 0,KI=0,慢慢加大 KP，直到车能走直然后KD加到KP的1/10,最后加点kI,ki加多了抖，不抖就行\n");
            this.setHelpUrl("");
        }
    };


    Blockly.Blocks.EncoderPID_move_Straightline_seeline = {
        init: function () {
            this.appendValueInput("junctionCountTarget")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("编码直线 路口停")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1")

                .appendField("次数");
            this.appendValueInput("speedMin")

                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .appendField("匀速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)

            this.appendValueInput("Kd")
                .setCheck(null)

            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("阈值")
                .appendField(new Blockly.FieldDropdown([
                    [">", "1"],
                    ["<", "0"]
                ]), "daOrxiao");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#44b3af");
            this.setTooltip("阈值设置：识别黑路口阈值＜50，白路口阈值＞50。如果有干扰误触发路口检测\n" +
                "调整为黑路口＜25，白路口＞75。");
            this.setHelpUrl("");
        }
    };


    Blockly.Blocks.EncoderPID_StraightControl = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("编码直线 按条件 ")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1");
            this.appendValueInput("BOOL")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("直到");
            this.appendValueInput("speed")
                .setCheck(null)
                .appendField("速度");

            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#49bcb8");
            this.setTooltip("所放条件为实时更新的条件，比如光电值，条件不能放变量，可以是带返回值的函数块。运动，直到停止条件满足。");
            this.setHelpUrl("");
        }
    };



    /*...................................................................................................................巡线................................................... */
    Blockly.Blocks.line_Mode = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("设置 LetuRobot两驱小车巡线模式")
                .appendField(new Blockly.FieldDropdown([
                    ["巡黑线", "LINE_BLACK"],
                    ["巡白线", "LINE_WHITE"]
                ]), "lineMode");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#3dc408");

            this.setTooltip("");
            this.setHelpUrl("");
        }
    };


    //对齐到横线
    Blockly.Blocks.alignToLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("对齐横线")
                .appendField(new Blockly.FieldDropdown([
                    ["前进", "1"],
                    ["后退", "0"]
                ]), "forward");

            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("kp");
            this.appendValueInput("kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("kd");
            this.appendValueInput("runTimes")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("对齐误差");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#5b8007");
            this.setTooltip("如果车子停止时候超出线或者压线就用后退到对齐横线，KP决定校准力度，\nKD决定阻尼防止过冲，对齐误差是光电值和阈值的差的绝对值，值越小退出机制越严格。");
            this.setHelpUrl("");
        }
    };
    //对齐到竖线
    Blockly.Blocks.alignVerticalLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("对齐竖线");
            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("kp");
            this.appendValueInput("kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("kd");
            this.appendValueInput("alignErrThresh")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("对齐误差");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#5b8007");
            this.setTooltip("原地旋转PD对齐竖线，不前进后退。KP校准力度，KD阻尼防止过冲，对齐误差：光电与阈值的差值，值越大夹线越严格。");
            this.setHelpUrl("");
        }
    };

    //转弯到黑线
    Blockly.Blocks.Turn_in_place = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("PID 原地转弯到线")
                .appendField(new Blockly.FieldDropdown([
                    ["左转", "1"],
                    ["右转", "0"]
                ]), "turn");
            this.appendValueInput("num0")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  速度");
            this.appendValueInput("num1")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  kp");
            this.appendValueInput("num3")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(" 阈值");
            this.appendValueInput("num2")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  次数");
            this.appendValueInput("IsFengming")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("蜂鸣");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#6a920c");
            this.setTooltip("四个光电检测反馈，Kp决定校准力度，和速度配合调整到线后锁线。通常只需要调整速度能够完成高速转弯到线停；\n");
            this.setHelpUrl("");
        }
    };
    //转弯到黑线22
    Blockly.Blocks.turnStopAtLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("单光电 原地转弯")
                .appendField(new Blockly.FieldDropdown([
                    ["过线停", "1"],
                    ["遇线停", "0"]
                ]), "post")
                .appendField(new Blockly.FieldDropdown([
                    ["左转", "1"],
                    ["右转", "0"]
                ]), "turn");
            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendValueInput("num0")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  速度");
            this.appendValueInput("num1")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  阈值");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#83a72f");
            this.setTooltip("左转选IO3，右转选IO2，有的老师用编码转角度＋这个命令完成转弯过线的效果，慢速转弯可单独用本条命令。");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.rotate_by_seeline = {
        init: function () {
            this.appendValueInput("mLspeed")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                //.appendField(new Blockly.FieldImage("./libraries/ThirdParty/LetuRobot/media/LetuRobot/rotate_by_seeline.svg", 32, 32, "*"))
                .appendField("移动到线 左速度");
            this.appendValueInput("mRspeed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("右速度");
            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("看线阈值");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("延时");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#047a3f")
            this.setTooltip("机器人移动到线，可以前进、后退，也可差速可以绕行一个物体进行转向移动。");
            this.setHelpUrl("");
        }
    };


    //单光看路口巡黑线
    Blockly.Blocks.linefollower_onelight_byline_yuZhi = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("单光巡线 看路口 ")
                .appendField(new Blockly.FieldDropdown([
                    ["右侧", "1"],
                    ["左侧", "0"]
                ]), "heiBian");
            this.appendValueInput("speedMin")
                .setCheck(null)
                .appendField(" 初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendValueInput("yuZhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("阈值");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#058143");
            this.setTooltip("单光电巡线原理是巡线的边沿。黑线右侧举例：出发前光电放在黑线右侧上，\n" +
                "当车子偏左光电值接近0校准右偏，（黑线中心光电值为0）当车子偏右光电值接近100校准车\n" +
                "子左偏巡线。阈值是路口线的阈值白线95，黑线5。放慢KP,KI调小。");
            this.setHelpUrl("");
        }
    };

    //单光按时巡黑线
    Blockly.Blocks.linefollower_onelight_byline_time = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("单光巡线 按时间 ")
                .appendField(new Blockly.FieldDropdown([
                    ["右侧", "1"],
                    ["左侧", "0"]
                ]), "heiBian");
            this.appendValueInput("speedMin")
                .setCheck(null)
                .appendField(" 初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡线时间");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#048645");
            this.setTooltip("单光电巡线原理是巡线的边沿。黑线右侧举例：出发前光电放在黑线右侧上，\n" +
                "当车子偏左光电值接近0校准右偏，（黑线中心光电值为0）当车子偏右光电值接近100，校准车子左偏巡线。放慢KP,KI调小。\n");
            this.setHelpUrl("");
        }
    };



    //双光按时巡线
    Blockly.Blocks.linefollower_twolight_byTime = {
        init: function () {

            this.appendValueInput("speedMin")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setCheck(null)
                //.appendField(new Blockly.FieldImage("./libraries/ThirdParty/LetuRobot/media/LetuRobot/twofollower.svg", 32, 32, "*"))
                .appendField("双光巡线 按时间 初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("offcometime")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("脱线阈值");
            this.appendValueInput("iTime")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡线时间(ms)");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#03924b");
            this.setTooltip("如果使用丢线找回功能，当两个光电都检测不到线，丢线累计值会每2ms增加一次，\n" +
                "启用丢线功能阈值设50次，则表示两个光电都没检测到线2x50=100ms判断为丢线。\n" +
                "不使用可以把阈值设大比如500，左光电IO3,右IO2");
            this.setHelpUrl("");
        }
    };

    //双光看路口巡线
    Blockly.Blocks.linefollower_twolight_byJunction = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .appendField("双光巡线 按路口 类型")
                .appendField(getRoadDropdown(), "ROAD_TYPE");
            this.appendValueInput("junctionCountTarget")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("次数");
            this.appendValueInput("speedMin")
                .setCheck(null)

                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("阈值");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线走时间ms");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#05a354");
            this.setTooltip("双光PID看线巡线，双光安装方式必须压线才能判断路口，必须压线安装，中间左光电IO3,右光电IO2。\n");
            this.setHelpUrl("");
        }
    };



    //双模自适应双光巡线
    Blockly.Blocks.linefollower_twolight_doubleMode = {
        init: function () {
            this.appendValueInput("iTime")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("双模双光巡线   巡线时间(ms)");
            this.appendValueInput("speedMin")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("初速");
            this.appendValueInput("speed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)


            this.appendValueInput("responserate")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("灵敏度");
            this.appendValueInput("speedratio")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("纠偏系数");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#05af5a");
            this.setTooltip("PID控制，但在大转弯处会触发弯道阈值，修改左轮速两轮差速转弯，及时纠正车身自适应路线，双模控制。\n" +
                "弯道阈值响应灵敏度为1-100，阈值越小越容易触发差速控制，越大越难触发。想弃用此功能就将阈值设大。纠偏差速系数建议0.1-0.5。");
            this.setHelpUrl("");
        }
    };


    //双光按 条件巡线
    Blockly.Blocks.linefollower_twolight_byCondition = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("双光巡线 按条件 ");
            this.appendValueInput("BOOL")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("直到");
            this.appendValueInput("speedMin")

                .setCheck(null)
                //.appendField(new Blockly.FieldImage("./libraries/ThirdParty/LetuRobot/media/LetuRobot/twofollower.svg", 32, 32, "*"))
                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)



            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#53a10a");
            this.setTooltip("所放条件为实时更新的条件，比如光电值，条件不能放变量，可以是带返回值的函数块。\n运动，直到停止条件满足");
            this.setHelpUrl("");
        }
    };
    //双光编码距离 黑 巡线
    Blockly.Blocks.linefollower_twolight_byEncoder = {
        init: function () {
            this.appendValueInput("speedMin")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode_b.png", 20, 20, "*"))
                .setCheck(null)
                .appendField("双光巡线 按距离 初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)


            this.appendValueInput("distance")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("距离cm");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#53a10a");
            this.setTooltip("双光PID按电机编码巡线，左光电IO3,右IO2，车子如果有后支撑轮，可以加大初速度。");
            this.setHelpUrl("");
        }
    };

    //四光按时巡线
    Blockly.Blocks.linefollower_fourlight_byTime = {
        init: function () {

            this.appendValueInput("speedMin")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setCheck(null)

                .appendField("四光巡线 脱线回 初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)


            this.appendValueInput("iTime")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡线时间(ms)");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#53a10a");
            this.setTooltip("四光PID按时间巡线，丢线找回功能，丢线找回的速度为单侧35，20阶段速度。IO4,IO1触线转弯找回");
            this.setHelpUrl("");
        }
    };

    //四光看路口
    Blockly.Blocks.linefollower_fourlight_byJunction = {
        init: function () {

            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .appendField("四光巡线 路口停 类型")
                .appendField(getRoadDropdown(), "ROAD_TYPE");
            this.appendValueInput("junctionCountTarget")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("次数");
            this.appendValueInput("speedMin")
                .setCheck(null)

                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("看线阈值");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线cm");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#53a10a");
            this.setTooltip("四光PID看线巡线，巡线左光电IO3,右IO2。路口光电左IO4,右IO1。");
            this.setHelpUrl("");
        }
    };

    //四光看路口 回 rodeCome
    Blockly.Blocks.linefollower_fourlight_rodeCome = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .appendField("四光路口 自动回 类型")
                .appendField(getRoadDropdown(), "ROAD_TYPE");
            this.appendValueInput("junctionCountTarget")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("次数");
            this.appendValueInput("speedMin")
                .setCheck(null)

                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("看线阈值");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线cm");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#53a10a");
            this.setTooltip("单侧路口自动回，并记录同类型路口次数，到次数后停止。速度过快T字口很难判断。\n小锐角路口不能识别。路口回的速度为单侧35，20阶段速度。可直接冲出车位");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.linefourLight_Ecoder_seeLine = {
        init: function () {
            this.appendValueInput("speedMin")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/xunxian1.png", 20, 20, "*"))
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("四光编码巡线 遇线停")
                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("巡速");
            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("kp");
            this.appendValueInput("juli")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("编码距离cm");

            this.appendValueInput("yuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("遇线停阈值");
            this.appendValueInput("guoxian")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("过线cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#53a10a");
            this.setTooltip("量取车子与路口前的距离减少10cm以上设置编码距离，可实现满速巡直线，编码距离内的虚线和路口会被忽略。");
            this.setHelpUrl("");
        }
    };
    /*..................................................................................................................................白线..... */


    //gyro--倒置（首次使用会自动完成初始化+约0.5s零偏标定）
    // gyro--初始化
    Blockly.Blocks.letuGyro_Init = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .appendField("LetuRobot 陀螺仪初始化");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#61057e");
            this.setTooltip("完成陀螺仪初始化：建 I2C、写寄存器、零偏标定（约 0.5s，请让小车静止）。\n方向按「陀螺仪倒置」块或屏幕上保存的设置；重复执行只跳过，不会重复标定。");
            this.setHelpUrl("");
        }
    };
    // gyro--倒置（落盘 /gyro_flip.txt，和屏幕端同一个文件）
    Blockly.Blocks.letuGyro_Flip = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .appendField("LetuRobot 陀螺仪倒置")
                .appendField(new Blockly.FieldCheckbox("TRUE"), "FLIP");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#61057e");
            this.setTooltip("勾选 = 陀螺仪装反了（默认已勾选，内置陀螺仪就是这种装法）；不勾选 = 正装。会写入 /gyro_flip.txt，屏幕「修改数据 → 陀螺仪」看到的就是这个设置；\n写完后立刻翻转方向，不重标零偏、不重置航向零点。");
            this.setHelpUrl("");
        }
    };
    //gyro--零偏校准
    Blockly.Blocks.letuGyro_Calib = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .appendField("LetuRobot 陀螺仪校准");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#61057e");
            this.setTooltip("重新测量当前静止状态下的零偏（约 0.5s，期间小车必须完全不动）。\n只影响零偏，不改方向、不动航向零点；首次使用请先放“陀螺仪倒置”块完成初始化。");
            this.setHelpUrl("");
        }
    };
    //gyro--偏航角归零
    Blockly.Blocks.letuGyro_YawReset = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .appendField("LetuRobot 偏航角归零");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#61057e");
            this.setTooltip("把小车当前朝向记为 0°，之后读到的航向角都以它为零点。\n摆好出发位置后调一次即可。");
            this.setHelpUrl("");
        }
    };
    //mpu6050--刷新数据
    Blockly.Blocks.letuRobotnano_mpu6050_update = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("陀螺仪MPU6050 刷新数据")
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#7e139e");
            this.setTooltip("");
            this.setHelpUrl("");
        }
    };

    //传感器-MPU6050-获取数据
    Blockly.Blocks.letuRobot_GetMPU6050 = {
        init: function () {
            this.setColour(Blockly.Msg['SENSOR_HUE']);
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .appendField("陀螺仪MPU6050");
            this.appendDummyInput("")
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField(new Blockly.FieldDropdown([
                    [Blockly.Msg.MIXLY_Accel_X, "mpu.getAccX()"],
                    [Blockly.Msg.MIXLY_Accel_Y, "mpu.getAccY()"],
                    [Blockly.Msg.MIXLY_Accel_Z, "mpu.getAccZ()"],
                    ["X轴角度", "mpu.getAngleX()"],
                    ["Y轴角度", "mpu.getAngleY()"],
                    ["Z轴角度", "encoder.getGyroAngleZ()"],
                    [Blockly.Msg.MIXLY_readTempC, "mpu.getTemp()"]
                ]), "MPU6050_TYPE");
            this.setColour("#80259c");
            this.setInputsInline(true);
            this.setOutput(true);
        }
    };


    Blockly.Blocks.gyroPidStraight = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)

                .appendField("陀螺仪直线 按距离")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1");

            this.appendValueInput("minSpeed")
                .setCheck(null)
                .appendField("初速");
            this.appendValueInput("mspeed")
                .setCheck(null)
                .appendField("匀速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)

            this.appendValueInput("Kd")
                .setCheck(null)

            this.appendValueInput("encoderNum")
                .setCheck(null)
                .appendField("距离cm");


            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#9830b8");
            this.setTooltip("陀螺仪PID闭环算法走直线，匀加速版");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.gyroPID_TurnAngle = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)

                .appendField("陀螺仪 原地转角")


            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)

            this.appendValueInput("Kd")
                .setCheck(null)

            this.appendValueInput("maxTurnRate")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("速度");
            this.appendValueInput("Angle")
                .setCheck(null)
                .appendField("角度");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#7f3596");
            this.setTooltip("角度正数顺时针转，负数逆时针转。如果车子惯性超角度了就减小KP，ki，可同时增大点kd，减小速度。");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.gyroPID_TurnAngleWheel = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("陀螺仪 定轮转角");
            this.appendDummyInput()
                .appendField("定轮")
                .appendField(new Blockly.FieldDropdown([
                    ["左轮", "0"],
                    ["右轮", "1"]
                ]), "WHEEL_SIDE");
            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)

            this.appendValueInput("Kd")
                .setCheck(null)

            this.appendValueInput("maxTurnRate")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("速度");
            this.appendValueInput("Angle")
                .setCheck(null)
                .appendField("角度");



            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#7f3596");
            this.setTooltip("陀螺仪定轮转角：一个轮子锁死作为支点，另一个轮子驱动。角度正数顺时针，负数逆时针。");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.gyroPidStraightUntilLine = {
        init: function () {
            this.appendValueInput("junctionCountTarget")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/MPU6050.png", 20, 20, "*"))
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("陀螺仪直线 遇线停")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1")

                .appendField("次数");
            this.appendValueInput("speedMin")
                .setCheck(null)
                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .appendField("匀速");

            this.appendValueInput("Kp")
                .setCheck(null)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)

            this.appendValueInput("Kd")
                .setCheck(null)

            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("停止阈值")
                .appendField(new Blockly.FieldDropdown([
                    [">", "1"],
                    ["<", "0"]
                ]), "daOrxiao");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#844996");
            this.setTooltip("陀螺仪PID闭环算法看线停走直线，距离cm是车子停止后又行驶的距离，停止阈值是光电检测到线的阈值。");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.IMU_StraightControl = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("陀螺仪直线 按条件 ")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1");
            this.appendValueInput("BOOL")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("直到");
            this.appendValueInput("targetSpeed")
                .setCheck(null)
                .appendField("速度");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PID");
            this.appendValueInput("Ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)


            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#521d63");
            this.setTooltip("所放条件为实时更新的条件，比如光电值，条件不能放变量，可以是带返回值的函数块。\n运动，直到停止条件满足");
            this.setHelpUrl("");
        }
    };
Blockly.Blocks.twoWheelRotateAroundSide = {
    init: function () {
        this.appendDummyInput()
         .appendField(new Blockly.FieldImage(mediaDirPath + "/encode.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("两驱 公转");

        this.appendDummyInput()
            .appendField("旋转中心")
            .appendField(new Blockly.FieldDropdown([
                ["右侧", "1"],
                ["左侧", "-1"]
            ]), "side");

        this.appendValueInput("radius")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("半径cm");

        this.appendValueInput("angle")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("角度");

        this.appendValueInput("speed")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("速度");

        this.appendValueInput("KP")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("PID");
        this.appendValueInput("ki").setCheck(null).setAlign(Blockly.ALIGN_LEFT);
        this.appendValueInput("kd").setCheck(null).setAlign(Blockly.ALIGN_LEFT);

        this.appendValueInput("radiusK")   // ★ radiusK
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("半径校准");

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
 this.setColour("#4d1361");
        this.setTooltip(
            "两驱绕车侧面外一点旋转\n" +
            "旋转中心：右侧/左侧\n" +
            "半径：0=侧面轮中点\n" +
            "角度：只填正数\n" +
            "速度：正=前进，负=后退，半径大速度相应增大\n" +
            "半径校准：半径偏小增大(1.01~1.20)，偏大减小(0.80~0.99)"
        );
        this.setHelpUrl("");
    }
};

    Blockly.Blocks.letuRobot_tcs34725_begin = {
        init: function () {
            this.appendDummyInput()
                //  .appendField(new Blockly.FieldImage(mediaDirPath + "/TCS34725.png", 20, 25, "*"))

                .appendField("初始化TCS34725")
            // .appendField(new Blockly.FieldTextInput("tcs"), "tcs34725_name");
            this.appendValueInput("tcs34725_address")
                .appendField("设备唤醒时延时")
                .appendField(new Blockly.FieldDropdown([["2.4ms", "TCS34725_INTEGRATIONTIME_2_4MS"], ["24ms", "TCS34725_INTEGRATIONTIME_24MS"], ["50ms", "TCS34725_INTEGRATIONTIME_50MS"], ["101ms", "TCS34725_INTEGRATIONTIME_101MS"], ["154ms", "TCS34725_INTEGRATIONTIME_154MS"], ["700ms", "TCS34725_INTEGRATIONTIME_700MS"]]), "tcs34725_enable_delay")
                .appendField("读取数据")
                .appendField(" 对光的敏感度")
                .appendField(new Blockly.FieldDropdown([["无增益", "TCS34725_GAIN_1X"], ["4倍增益", "TCS34725_GAIN_4X"], ["16倍增益", "TCS34725_GAIN_16X"], ["60倍增益", "TCS34725_GAIN_60X"]]), "tcs34725_gain")

                // .appendField("值")
                // .appendField(new Blockly.FieldDropdown([["不打印","0"],["打印","1"]]), "tcs34725_print")
                .appendField(" 地址 ");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setInputsInline(true);
            this.setColour("#aa570a");
            this.setTooltip("初始化TCS34725颜色传感器");
            this.setHelpUrl("");

        }

    };

    Blockly.Blocks.letuRobot_tcs34725_rgbc = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                //   .appendField(new Blockly.FieldImage(mediaDirPath + "/TCS34725.png", 25, 25, "*"))
                .appendField("颜色值")
                .appendField(new Blockly.FieldDropdown([
                    ["r", "r"],
                    ["g", "g"],
                    ["b", "b"],
                    ["c", "c"]
                ]), "rgbc");
            this.setInputsInline(true);
            this.setOutput(true, null);
            this.setColour("#aa570a");
            this.setTooltip("");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.letuRobot_yunsuan = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                // .appendField(new Blockly.FieldImage(mediaDirPath + "/TCS34725.png", 25, 25, "*"))
                .appendField("颜色如果")
                .appendField(new Blockly.FieldDropdown([
                    ["r", "r"],
                    ["g", "g"],
                    ["b", "b"],
                    ["c", "c"]
                ]), "PIN");
            this.appendValueInput("num1")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("=");
            this.appendValueInput("num2")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("偏差±");
            this.setInputsInline(true);
            this.setOutput(true, null);
            this.setColour("#aa570a");
            this.setTooltip("");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.letuRobot_tcs34725_getValue = {
        init: function () {
            this.appendDummyInput()
                //.appendField(new Blockly.FieldImage(mediaDirPath + "/TCS34725.png", 25, 25, "*"))
                .appendField("刷新")
                .appendField("颜色值")
                .appendField(new Blockly.FieldDropdown([["不打印", "0"], ["打印", "1"]]), "tcs34725_print");
            //.appendField(new Blockly.FieldDropdown([["r","r"],["g","g"],["b","b"],["c","C"]]), "tcs34725_value");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#aa570a");
            this.setTooltip("");
            this.setHelpUrl("");
        }
    };

    /**....................................................................................................................麦克纳母轮.......................*/
    Blockly.Blocks.initMecanum = {
        init: function () {
            this.appendValueInput("wheelBase")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec.png", 20, 20, "*"))
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("LetuRobot 麦轮初始化  轮距");
            this.appendValueInput("wheelTrack")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("轴距");
            this.appendValueInput("wheelRadius")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("轮径");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#b4410c");
            this.setTooltip("轮距是左右轮距，轴距是前后轮距，轮径是轮直径，单位CM，M1左前，M2右前，M3左后，M4右后。");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks.Setmotor_mecanum = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec.png", 20, 20, "*"))

                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("麦轮电机方向设置 ")
                .appendField("M1")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR1")
                .appendField(" ")
                .appendField("M2")
                .appendField(letuMotorDirField('0'), "DIR2")
                .appendField("M3")
                .appendField(new Blockly.FieldDropdown([
                    ["正向", "1"],
                    ["反向", "0"]
                ]), "DIR3")
                .appendField(" ")
                .appendField("M4")
                .appendField(letuMotorDirField('0'), "DIR4");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#e9510b");
            this.setTooltip("M1左前，M2右前，M3左后，M4右后。\n方向位 1=正向 0=反向；代码里四路同号，靠这里把装反的那几路翻过来。默认(1,0,1,0)。");
            this.setHelpUrl("");
        }
    };

  Blockly.Blocks.codexpad_remote_update = {
    init: function () {
        this.appendDummyInput()
             .appendField(new Blockly.FieldImage(mediaDirPath + "/mec.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("麦轮 全向遥控")
            .appendField("遥控")
            .appendField(new Blockly.FieldTextInput("gamepad"), "PAD")
            .appendField("麦轮")
            .appendField(new Blockly.FieldTextInput("mecanum"), "MEC");

        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("rgb(230, 48, 16)");
        this.setTooltip(
            "用法：把积木放进 loop 循环里，每个循环执行一次。\n" +           
            "操作：左摇杆X=横移，左摇杆Y=前后，右摇杆X=旋转，R1=加档，R2=减档。\n" +
            "共5档，默认3档(60%)，1档20%，5档100%。"
        );
        this.setHelpUrl("");
    }
};

   
    Blockly.Blocks.mecEquations = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("麦轮 运动学公式全向控制")

            this.appendValueInput("VX")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("VX");
            this.appendValueInput("VY")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("VY");
            this.appendValueInput("WZ")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("WZ");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#b12c0b");
            this.setTooltip("VY正数前进，负数后退，VX正数右移，负数左移，WZ正数顺时针旋转，负数逆时针旋转。此命令可以完成任何动作。全0为停止。");
            this.setHelpUrl("");
        }
    };
// ===================== 积木外观 =====================


    Blockly.Blocks.rotateToTarget = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec2.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("麦轮 陀螺仪原地转角度")

            this.appendValueInput("KP")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("PID");
            this.appendValueInput("ki")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("YAW")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("角度");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#f74803");
            this.setTooltip("角度正数右转，负数左转，KP值越大转的越快，KP值过大会抖动。");
            this.setHelpUrl("");
        }
    };
Blockly.Blocks.mecRotateAroundSide = {
    init: function () {
        this.appendDummyInput()
            .appendField(new Blockly.FieldImage(mediaDirPath + "/mec2.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("麦轮 公转");

        this.appendDummyInput()
            .appendField("旋转中心")
            .appendField(new Blockly.FieldDropdown([
                ["右侧", "1"],
                ["左侧", "-1"]
            ]), "side");

        this.appendValueInput("radius")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("半径cm");

        this.appendValueInput("angle")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("角度°");

        this.appendValueInput("speed")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("速度");

        this.appendValueInput("KP")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("PID");
        this.appendValueInput("ki")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT);
        this.appendValueInput("kd")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT);

        // ★ 新增 vyK
        this.appendValueInput("vyK")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("半径校准");

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#f74803");
        this.setTooltip(
            "绕车侧面外一点旋转\n" +
            "旋转中心：右侧/左侧\n" +
            "半径：旋转中心距车侧面外侧距离，0=侧面轮中点\n" +
            "角度：只填正数\n" +
            "速度：正=前进，负=后退,半径增大，速度要相应设置增大。\n" +
            "半径校准：半径偏小增大(0.01~0.05)，偏大减小(0.01~0.05)"
        );
        this.setHelpUrl("");
    }
};
    Blockly.Blocks.Mec_turnStopAtLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec3.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("A麦轮单光电 转弯")
                .appendField(new Blockly.FieldDropdown([
                    ["过线停", "1"],
                    ["遇线停", "0"]
                ]), "post")
                .appendField(new Blockly.FieldDropdown([
                    ["左转", "1"],
                    ["右转", "0"]
                ]), "turn");
            this.appendDummyInput("lightID")
                .appendField("看线光电 #")
                .appendField(new Blockly.FieldDropdown([
                    ["1", "0"],
                    ["2", "1"],
                    ["3", "2"],
                    ["4", "3"]
                ]), "light_ID");
            this.appendValueInput("num0")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  速度");
            this.appendValueInput("num1")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("  阈值");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#963508");
            this.setTooltip("过线停：压线后继续转到离开线；遇线停：检测到线立刻停。左转选ID3，右转选ID2。");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.mec_speedChange_byJunction = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec3.png", 20, 20, "*"))
                .appendField("A麦轮巡线 按路口 路口类型")
                .appendField(getRoadDropdown(), "ROAD_TYPE");
            this.appendValueInput("junctionCountTarget")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("次数");
            this.appendValueInput("speedMin")
                .setCheck(null)

                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("kpd_z");
            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("kp_x")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("kpd_x");
            this.appendValueInput("kd_x")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("看线阈值");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线cm");
            this.appendDummyInput("kaiguan_sp")
                .appendField("变速")
                .appendField(new Blockly.FieldDropdown([
                    ["否", "0"],
                    ["是", "1"]
                ]), "kaiguan");
            this.appendValueInput("Times")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("变速距离cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#963508");
            this.setTooltip("变速开关开启后，小车按变速距离运行末端减速，中途路口不识别。到目标距离后按初速行驶，"
                + "\n识别路口次数停。过线cm指停车后超过路口距离，关闭则没有距离末端减速，变速距离参数也失效。\nkp_z和kd_z是角度偏航巡线参数，kp_x和kd_x是横向巡线参数。");
            this.setHelpUrl("");
        }
    };

    //麦轮对齐到横线
    Blockly.Blocks.mecAlignToLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec3.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("A麦轮对齐横线")
                .appendField(new Blockly.FieldDropdown([
                    ["前进", "1"],
                    ["后退", "0"]
                ]), "forward");
            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("PD");
            this.appendValueInput("kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("runTimes")
                .setCheck(null)
                .appendField("对齐误差");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#963508"); //换个颜色区分两驱，你也可以改成 #5b8007 和两驱同色
            this.setTooltip("麦轮对齐横线：使用车头光电ID0和ID3,前进/后退对准黑线，KP校准力度，不能太大会冲过线，KD阻尼防过冲，对齐误差越小退出越严格");
            this.setHelpUrl("");
        }
    };




    Blockly.Blocks.mec_linefollower_acc_dec = {
        init: function () {
            this.appendValueInput("speedMin")
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec3.png", 20, 20, "*"))
                .setCheck(null)
                .appendField("A麦轮巡线 按距离 初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PD");
            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)


            this.appendValueInput("distance")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("目标距离cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#963508");
            this.setTooltip("小车按距离运行末端减速，中途路口不停。到距离后停止。");
            this.setHelpUrl("");
        }
    };
 
    Blockly.Blocks.mecMoveByAngleOpen = {
    init: function () {
        this.appendDummyInput()
            .appendField(new Blockly.FieldImage(mediaDirPath + "/mec2.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("麦轮 向指针");

        // 钟表方向
        this.appendValueInput("clock")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
          

        // 速度
        this.appendValueInput("speed")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("点平移 速度");

        // 陀螺仪复选框
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(true), "imu")
            .appendField("开启陀螺仪");

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#f74803");
        this.setTooltip(
            "向钟表指针方向持续运动，无停止条件\n" +
            "需配合【停止】积木或主循环刷新使用\n" +
            "12点前进 3点右移 6点后退 9点左移，可填小数"
        );
        this.setHelpUrl("");
    }
};
Blockly.Blocks.mecMoveByAngleOpenCondition = {
    init: function () {
        this.appendDummyInput()
            .appendField(new Blockly.FieldImage(mediaDirPath + "/mec2.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("麦轮 向指针");

        // 钟表方向
        this.appendValueInput("clock")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT);

        // 速度
        this.appendValueInput("speed")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("点平移 速度");

        // 停止条件
        this.appendValueInput("condition")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("直到");

        // ★ 新增：过线距离
        this.appendValueInput("postRunCm")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("续走cm");

        // 陀螺仪
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(true), "imu")
            .appendField("开启陀螺仪");

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#f74803");
        this.setTooltip(
            "向钟表指针方向运动，直到条件满足停止，再续走过线距离\n" +
            "12点前进 3点右移 6点后退 9点左移，可填小数\n" +
            "条件需接布尔积木（如 光电<50）\n" +
            "续走cm：条件满足后继续走的距离，0=不续走"
        );
        this.setHelpUrl("");
    }
};
   Blockly.Blocks.mecMoveByAngle = {
    init: function () {
        this.appendDummyInput()
            .appendField(new Blockly.FieldImage(mediaDirPath + "/mec2.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("麦轮 向指针")          
            

        // 钟表方向输入（小时，0~12，可填 1.5 = 1点半）
        this.appendValueInput("clock")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
      // 距离输入
        this.appendValueInput("distance")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
                  .appendField("点")
            .appendField("平移距离cm");
   
        this.appendValueInput("speed")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("速度");

        this.appendValueInput("comp")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("距离系数");

        // ★ 末段减速：复选框
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(false), "slowDown")
            .appendField("减速");

        // 陀螺仪复选框
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(true), "imu")
            .appendField("开启陀螺仪");       

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#f74803");
        this.setTooltip(
            "填钟表指针方向（0~12，可填小数）：\n" +
            "  12点 → 前进\n" +
            "  1点半 → 右前\n" +
            "  3点 → 右移\n" +
            "  4点半 → 右后\n" +
            "  6点 → 后退\n" +
            "  7点半 → 左后\n" +
            "  9点 → 左移\n" +
            "  10点半 → 左前\n" +
            "补偿系数：纵向约1.14，横向约1.18\n" +
            "末段减速：勾选后最后12cm线性降速，防过冲"
        );
        this.setHelpUrl("");
    }
};
Blockly.Blocks.mecMoveByTime = {
    init: function () {
        this.appendDummyInput()
            .appendField(new Blockly.FieldImage(mediaDirPath + "/mec2.png", 20, 20, "*"))
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("麦轮 向指针");

        // 钟表方向
        this.appendValueInput("clock")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)          

        // ★ 运行时间（原距离改成时间）
        this.appendValueInput("time")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("点 平移时间ms");

        // 速度
        this.appendValueInput("speed")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("速度");

        // ★ 删除 comp 输入框（时间控制不需要距离系数）

        // 末段减速复选框
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(false), "slowDown")
            .appendField("减速");

        // 陀螺仪复选框
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(true), "imu")
            .appendField("开启陀螺仪");

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#f74803");
        this.setTooltip(
            "填钟表指针方向（0~12，可填小数）：\n" +
            "  12点 → 前进\n" +
            "  1点半 → 右前\n" +
            "  3点 → 右移\n" +
            "  4点半 → 右后\n" +
            "  6点 → 后退\n" +
            "  7点半 → 左后\n" +
            "  9点 → 左移\n" +
            "  10点半 → 左前\n" +
            "运行时间：走多少毫秒后停\n" +
            "末段减速：勾选后最后200ms线性降速，防过冲"
        );
        this.setHelpUrl("");
    }
};
    //麦轮【车尾对齐横线】
    Blockly.Blocks.mecAlignToLineRear = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec1.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("B麦轮车尾对齐横线")
                .appendField(new Blockly.FieldDropdown([
                    ["前进", "1"],
                    ["后退", "0"]
                ]), "forward");
            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("PD");
            this.appendValueInput("kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("runTimes")
                .setCheck(null)
                .appendField("对齐误差");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#a3095e");
            this.setTooltip("麦轮车尾对齐横线，所描述的运动方向观察方向和车头一致，没有取反。\n用车尾光电ID0和3传感器对准黑线，KP校准力度，KD阻尼防过冲，对齐误差越小退出越严格");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.mecAlignVerticalLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec4.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("麦轮对齐竖线")
                .appendField(new Blockly.FieldDropdown([
                    ["光电0&1", "0"],
                    ["光电1&2", "1"],
                    ["光电2&3", "2"]
                ]), "pairSel");
            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("PD");
            this.appendValueInput("kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)

            this.appendValueInput("alignErrThresh")
                .setCheck(null)
                .appendField("对齐误差");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#880e4f");
            this.setTooltip("麦轮对齐竖线，光电组为车头两个车尾两个组合，光电组 0&1 = 车头 0&1 + 车尾 0&1；选中一组光电探头夹住竖黑线，KP校准力度，KD阻尼防过冲，对齐误差越大退出越严格");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks.mecAlignSideLine = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec4.png", 20, 20, "*"))
                .appendField("麦轮侧面对齐竖线")
                .appendField(new Blockly.FieldDropdown([
                    ["向右平移", "true"],
                    ["向左平移", "false"]
                ]), "dir");
            this.appendValueInput("kp")
                .appendField("PD");
            this.appendValueInput("kd")

            this.appendValueInput("errThresh")
                .appendField("误差");
            this.appendValueInput("pairSel")
                .appendField("光电组(0~3)");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#880e4f");
            this.setTooltip("麦轮侧面对齐竖线：使用车头、车尾同编号两个光电探头对侧面黑线进行对齐。光电组 0 = 车头 0 + 车尾 0；\n"
                + "KP 控制横向平移力度，KD 阻尼抑制车身摆动与过冲；对齐误差阈值：当光电误差小于该值并持续稳定后，结束对齐动作\n光电组从右到左0-3");
            this.setHelpUrl('');
        }
    };
    Blockly.Blocks.mec_FollowLineStop = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec4.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("麦轮单列光电巡线 路口停")
                .appendField(new Blockly.FieldDropdown([
                    ["前进", "true"],
                    ["后退", "false"]
                ]), "goForward");
            this.appendValueInput("kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PD");
            this.appendValueInput("kd")
                .setCheck(null)

            this.appendValueInput("vySpeed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡线速度");
            this.appendDummyInput()
                .appendField("循线光电组")
                .appendField(new Blockly.FieldDropdown([
                    ["0号", "0"],
                    ["1号", "1"],
                    ["2号", "2"],
                    ["3号", "3"]
                ]), "pairSel");
            this.appendDummyInput()
                .appendField("黑线边界")
                .appendField(new Blockly.FieldDropdown([
                    ["右边界", "-1"],
                    ["左边界", "1"]
                ]), "edgeSel");
            this.appendDummyInput()
                .appendField("路口检测光电")
                .appendField(new Blockly.FieldDropdown([
                    ["车头0", "0"],
                    ["车头1", "1"],
                    ["车头2", "2"],
                    ["车头3", "3"],
                    ["车尾0", "4"],
                    ["车尾1", "5"],
                    ["车尾2", "6"],
                    ["车尾3", "7"]
                ]), "crossChSel");
            this.appendValueInput("crossFilterNeed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("次数");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#880e4f");
            this.setTooltip("麦麦轮巡线：车头车尾同编号一对光电跟踪黑线边界。光电组 0 = 车头 0 + 车尾 0；\n"
                + "KP 横向纠偏力度，KD 抑制摆动过冲；巡线速度控制前进快慢；选定光电检测到黑线（值 < 50）自动停车。\n"
                + "调参：低速起步，KP 由小到大，KD 尽量偏小；KD 过大易抖动；可选黑线左 / 右边界。");
        }
    };

    Blockly.Blocks.mecFollowLineDistanceStop = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec4.png", 20, 20, "*"))
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("麦轮单列光电循线-按距离")
                .appendField(new Blockly.FieldDropdown([
                    ["前进", "true"],
                    ["后退", "false"]
                ]), "goForward");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("PD");
            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("vySpeed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡线速度");
            this.appendDummyInput()
                .appendField("循线光电组")
                .appendField(new Blockly.FieldDropdown([
                    ["0号", "0"],
                    ["1号", "1"],
                    ["2号", "2"],
                    ["3号", "3"]
                ]), "pairSel");
            this.appendDummyInput()
                .appendField("黑线边界")
                .appendField(new Blockly.FieldDropdown([
                    ["右边界", "-1"],
                    ["左边界", "1"]
                ]), "edgeSel");
            this.appendValueInput("stopCm")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("目标距离cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#880e4f");
            this.setTooltip("麦轮单列光电边界循线（车头+车尾同编号成对光电），编码器累计行走距离达标自动停车，无超时保护，丢线会持续运行。PD参数控制横向纠偏。");
        }
    };
    Blockly.Blocks.mec_speedChange_byJunction_Rear = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/mec1.png", 20, 20, "*"))
                .appendField("B麦轮车尾巡线 按路口 路口类型")
                .appendField(getRoadDropdown(), "ROAD_TYPE");
            this.appendValueInput("junctionCountTarget")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("次数");
            this.appendValueInput("speedMin")
                .setCheck(null)
                .appendField("初速");
            this.appendValueInput("speedMax")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("巡速");
            this.appendValueInput("Kp")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("kpd_z");
            this.appendValueInput("Kd")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("kp_x")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("kpd_x");
            this.appendValueInput("kd_x")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)

            this.appendValueInput("seeyuzhi")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("看线阈值");
            this.appendValueInput("delayed")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("过线cm");
            this.appendDummyInput("kaiguan_sp")
                .appendField("变速")
                .appendField(new Blockly.FieldDropdown([
                    ["否", "0"],
                    ["是", "1"]
                ]), "kaiguan");
            this.appendValueInput("Times")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_RIGHT)
                .appendField("变速距离cm");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#a3095e");
            this.setTooltip("车尾运动的观察方向仍然是原车头方向，车尾4光电巡线。变速开关开启后，小车按变速距离运行末端减速，中途路口不识别。到目标距离后按初速行驶，识别路口次数停。过线cm指停车后超过路口距离，关闭则没有距离末端减速，变速距离参数也失效。kp_z和kd_z是角度偏航巡线参数，kp_x和kd_x是横向巡线参数。");
            this.setHelpUrl("");
        }
    };
Blockly.Blocks.mec_runDistanceLine = {
    init: function () {
        this.appendDummyInput()
            .appendField(new Blockly.FieldImage(mediaDirPath + "/mec4.png", 20, 20, "*"))
            .appendField("麦轮 向指针");

        // 钟表方向
        this.appendValueInput("clock")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)           

        // 速度
        this.appendValueInput("speed")
            .setCheck(null)
            .appendField("点平移 速度");

        // 陀螺仪
        this.appendDummyInput()
            .appendField(new Blockly.FieldCheckbox(true), "imu")
            .appendField("开启陀螺仪");

        // 线停模式
        this.appendDummyInput()
            .appendField("线停模式")
            .appendField(new Blockly.FieldDropdown([
                ["遇线停", "1"],
                ["过线停", "2"]
            ]), "lineStopMode");

        // 光电组
        this.appendDummyInput()
            .appendField("光电组")
            .appendField(new Blockly.FieldDropdown([
                ["车头0 || 车尾0", "0"],
                ["车头1 || 车尾1", "1"],
                ["车头2 || 车尾2", "2"],
                ["车头3 || 车尾3", "3"]
            ]), "pairSel");

        // ★ 新增：光电阈值
        this.appendValueInput("lineThreshold")
            .setCheck(null)
            .setAlign(Blockly.ALIGN_LEFT)
            .appendField("阈值");

        // 过线cm
        this.appendValueInput("postRunCm")
            .setCheck(null)
            .appendField("过线cm");

        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour("#a3095e");
        this.setTooltip(
            "钟表方向：12点前进 3点右移 6点后退 9点左移，可填小数\n" +
            "成对光电检测，本组车头或车尾任意一路触黑线触发\n" +
            "遇线停=碰到黑线立刻停；过线停=穿过黑线，两路都离开才停\n" +
            "光电阈值：传感器值小于此值视为黑线，默认50\n" +
            "PID 已内置，无需填写"
        );
        this.setHelpUrl("");
    }
};

    // ==============================
    // CodexPad-C10手柄的MAC地址
    Blockly.Blocks.codexpad_connect = {
        init: function () {
            this.setColour("#795e05");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendValueInput("gamepad_mac", String)
                .appendField(Blockly.Msg.CODEXPAD_MAC_ADDRESS)
            this.setOutput(false);
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip('');
        }
    }

    // 组合按键
    Blockly.Blocks.codexpad_scanAndConnect = {
        init: function () {
            this.setColour("#886904");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendDummyInput("")
                .appendField(Blockly.Msg.CODEXPAD_BUTTON_GROUP)
                .appendField(new Blockly.FieldDropdown([
                    ["↑", "kUp"],
                    ["↓", "kDown"],
                    ["←", "kLeft"],
                    ["→", "kRight"],
                    ["L1", "kL1"],
                    ["L2", "kL2"],
                    ["L3", "kL3"],
                    ["R1", "kR1"],
                    ["R2", "kR2"],
                    ["R3", "kR3"],
                    ["A(❌)", "kCrossA"],
                    ["B(⚪)", "kCircleB"],
                    ["X(◻️)", "kSquareX"],
                    ["Y(🔺)", "kTriangleY"],
                    ["START", "kStart"],
                    ["SELECT", "kSelect"],
                    ["HOME", "kHome"]
                ]), "button1")
                .appendField(Blockly.Msg.CODEXPAD_AND)
                .appendField(new Blockly.FieldDropdown([
                    [" ", "None"],
                    ["↑", "kUp"],
                    ["↓", "kDown"],
                    ["←", "kLeft"],
                    ["→", "kRight"],
                    ["L1", "kL1"],
                    ["L2", "kL2"],
                    ["L3", "kL3"],
                    ["R1", "kR1"],
                    ["R2", "kR2"],
                    ["R3", "kR3"],
                    ["A(❌)", "kCrossA"],
                    ["B(⚪)", "kCircleB"],
                    ["X(◻️)", "kSquareX"],
                    ["Y(🔺)", "kTriangleY"],
                    ["START", "kStart"],
                    ["SELECT", "kSelect"],
                    ["HOME", "kHome"]
                ]), "button2")
                .appendField(Blockly.Msg.CODEXPAD_CONNECTED)
            this.setOutput(false);
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip('');
        }
    }


    // 手柄已连接？
    Blockly.Blocks.codexpad_isConnected = {
        init: function () {
            this.setColour("#94740a");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendDummyInput("")
                .appendField(Blockly.Msg.CODEXPAD_IS_CONNECTED)
            this.setOutput(true);
            this.setInputsInline(true);
            this.setOutput(true, Boolean);
            this.setInputsInline(true);
        }
    }

    // codexpad_update
    Blockly.Blocks.codexpad_update = {
        init: function () {
            this.setColour("#977810");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendDummyInput("")
                .appendField(Blockly.Msg.CODEXPAD_REFLUSH)
            this.setOutput(false);
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip('');
        }
    }

    // codexpad_isButtonPressed
    Blockly.Blocks.codexpad_isButtonPressed = {
        init: function () {
            this.setColour("#997c1c");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendDummyInput("")
                .appendField(Blockly.Msg.CODEXPAD_BUTTON)
                .appendField(new Blockly.FieldDropdown([
                    ["↑", "kUp"],
                    ["↓", "kDown"],
                    ["←", "kLeft"],
                    ["→", "kRight"],
                    ["L1", "kL1"],
                    ["L2", "kL2"],
                    ["L3", "kL3"],
                    ["R1", "kR1"],
                    ["R2", "kR2"],
                    ["R3", "kR3"],
                    ["A(❌)", "kCrossA"],
                    ["B(⚪)", "kCircleB"],
                    ["X(◻️)", "kSquareX"],
                    ["Y(🔺)", "kTriangleY"],
                    ["START", "kStart"],
                    ["SELECT", "kSelect"],
                    ["HOME", "kHome"]
                ]), "button")
                .appendField(Blockly.Msg.CODEXPAD_STATUS)
                .appendField(new Blockly.FieldDropdown([
                    [Blockly.Msg.CODEXPAD_PRESSED, "pressed"],
                    [Blockly.Msg.CODEXPAD_HOLDING, "holding"],
                    [Blockly.Msg.CODEXPAD_RELEASED, "released"]
                ]), "buttonStatus")
            this.setOutput(true);
            this.setInputsInline(true);
            this.setOutput(true, Boolean);
            this.setInputsInline(true);
        }
    }

    // getJoystickValue
    Blockly.Blocks.codexpad_getJoystickValue = {
        init: function () {
            this.setColour("#997e27");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendDummyInput("")
                .appendField(Blockly.Msg.CODEXPAD_GET)
                .appendField(new Blockly.FieldDropdown([
                    [Blockly.Msg.CODEXPAD_LEFT_STICK_X, "kLeftStickX"],
                    [Blockly.Msg.CODEXPAD_LEFT_STICK_Y, "kLeftStickY"],
                    [Blockly.Msg.CODEXPAD_RIGHT_STICK_X, "kRightStickX"],
                    [Blockly.Msg.CODEXPAD_RIGHT_STICK_Y, "kRightStickY"]
                ]), "axis")
                .appendField(Blockly.Msg.CODEXPAD_VALUE)
            this.setOutput(true);
            this.setInputsInline(true);
            this.setOutput(true, Number);
            this.setInputsInline(true);
        }
    }

    // 设置发射功率
    Blockly.Blocks.codexpad_setTxPower = {
        init: function () {
            this.setColour("#9b8231");
            this.appendDummyInput("")
                .appendField(new Blockly.FieldImage(mediaDirPath + '/PS2_game.png', 20, 20, '*'))
            this.appendDummyInput("")
                .appendField(Blockly.Msg.CODEXPAD_SET_TX_POWER)
                .appendField(new Blockly.FieldDropdown([
                    ["-16 dBm", "kMinus16dBm"],
                    ["-12 dBm", "kMinus12dBm"],
                    ["-8 dBm", "kMinus8dBm2"],
                    ["-5 dBm", "kMinus5dBm"],
                    ["-3 dBm", "kMinus3dBm"],
                    ["-1 dBm", "kMinus1dBm"],
                    ["0 dBm", "k0dBm"],
                    ["+1 dBm", "k1dBm"],
                    ["+2 dBm", "k2dBm"],
                    ["+3 dBm", "k3dBm"],
                    ["+4 dBm", "k4dBm"],
                    ["+5 dBm", "k5dBm"],
                    ["+6 dBm", "k6dBm"]
                ]), "power")
            this.setOutput(false);
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip('');
        }
    }

    // 传感器-超声波测距（Trig/Echo 引脚，HC-SR04）
    Blockly.Blocks['ultra_ping_dist'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("超声波测距")
                .appendField(new Blockly.FieldDropdown([["cm", "cm"], ["mm", "mm"]]), "UNIT")
                .appendField("Trig#")
                .appendField(new Blockly.FieldDropdown(DIGITAL_PINS), "TRIG_PIN")
                .appendField("Echo#")
                .appendField(new Blockly.FieldDropdown(DIGITAL_PINS), "ECHO_PIN");
            this.setInputsInline(true);
            this.setOutput(true, "Number");
            this.setColour("#909b31");
            this.setTooltip("HC-SR04 这类 Trig/Echo 引脚超声波，量程约 2~400cm，单次最多等 40ms。\n返回 -1 = 没有回波（查 5V 供电、Trig/Echo 是否接反、模块是否 3.3V 能触发）；返回 -2 = 固件里没有 letu.sonar，要刷 20261205j 及以后。\n时序在固件 letu.sonar() 里做，积木只生成一行 letu_sensor.sonar_cm(Trig, Echo)。\n和下面的「重置超声波障碍物计数」共用同一个库。IIC 的 SR09 用下一条「IIC超声波测距」。");
            this.setHelpUrl("");
        }
    };

    // 传感器-IIC 超声波测距（SR09）
    Blockly.Blocks['ultra_sr09_dist'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("SR09 超声波测距")
                .appendField(new Blockly.FieldDropdown([["cm", "cm"], ["mm", "mm"]]), "UNIT")
                .appendField("地址")
                .appendField(new Blockly.FieldDropdown(SR09_ADDRS), "ADDR");
            this.setInputsInline(true);
            this.setOutput(true, "Number");
            this.setColour("#909b31");
            this.setTooltip("SR09 IIC 超声波，走板载 I2C（SDA=8 / SCL=9），出厂地址 0x74（手册写 8 位 0xE8）。\n量程 1~500cm，用 0xB4 带温度补偿指令，单次约 90ms，失败返回 -1。\n注意 0x70/0x71/0x73/0x74 是降噪指令、不是地址，改地址请用下面的「SR09 修改IIC地址」。");
            this.setHelpUrl("");
        }
    };

    // SR09 温度探测
    Blockly.Blocks['sr09_temp'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("SR09 温度探测")
                .appendField(new Blockly.FieldDropdown([
                    ["12位", "12"], ["11位", "11"], ["10位", "10"], ["9位", "9"]
                ]), "BITS")
                .appendField("地址")
                .appendField(new Blockly.FieldDropdown(SR09_ADDRS), "ADDR");
            this.setInputsInline(true);
            this.setOutput(true, "Number");
            this.setColour("#909b31");
            this.setTooltip("读 SR09 自己的温度（℃），16 位数据高 5 位是符号位，乘 0.0625。\n精度可选 9/10/11/12 位（指令 0xC9/0xCA/0xCB/0xCC），位数越高越慢。失败返回 -1。");
            this.setHelpUrl("");
        }
    };

    // SR09 电源降噪
    Blockly.Blocks['sr09_denoise'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("SR09 设置降噪")
                .appendField(new Blockly.FieldDropdown([
                    ["电池 0x70", "0x70"],
                    ["USB 0x71", "0x71"],
                    ["开关电源 0x73", "0x73"],
                    ["高噪音 0x74", "0x74"]
                ]), "CODE")
                .appendField("地址")
                .appendField(new Blockly.FieldDropdown(SR09_ADDRS), "ADDR");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#909b31");
            this.setTooltip("电源降噪等级：0x70 电池（出厂默认）、0x71 USB、0x73 开关电源、0x74 噪音较大的开关电源。\n等级越高越抗干扰，但波束变窄、灵敏度下降，一般用 0x70。\n手册要求发完约 2 秒才完成配置，程序里最好自己留 2 秒再测距。");
            this.setHelpUrl("");
        }
    };

    // SR09 板载 LED
    Blockly.Blocks['sr09_led'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("SR09 板载LED")
                .appendField(new Blockly.FieldDropdown([["打开", "1"], ["关闭", "0"]]), "ON")
                .appendField("地址")
                .appendField(new Blockly.FieldDropdown(SR09_ADDRS), "ADDR");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#909b31");
            this.setTooltip("SR09 背面 LED：0xC0 打开（默认，用二进制闪烁显示自己的 I2C 地址）、0xC1 关闭。\n关闭后电流从 10.6mA 降到 2mA 左右。");
            this.setHelpUrl("");
        }
    };

    // SR09 休眠时间
    Blockly.Blocks['sr09_sleep'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("SR09 设置休眠")
                .appendField(new Blockly.FieldDropdown([["5秒", "0"], ["1秒", "1"]]), "SHORT")
                .appendField("地址")
                .appendField(new Blockly.FieldDropdown(SR09_ADDRS), "ADDR");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#909b31");
            this.setTooltip("多少时间没收到指令就进入休眠：0xC4 = 5 秒（默认）、0xC5 = 1 秒。\n休眠后收到有效指令会自动唤醒。");
            this.setHelpUrl("");
        }
    };

    // SR09 修改 IIC 地址
    Blockly.Blocks['sr09_setaddr'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("SR09 修改IIC地址 从")
                .appendField(new Blockly.FieldDropdown(SR09_ADDRS), "OLD")
                .appendField("到")
                .appendField(new Blockly.FieldDropdown(SR09_NEW_ADDRS), "NEW");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#909b31");
            this.setTooltip("按手册序列 0x9A → 0x92 → 0x9E → 新地址 改写模块地址，改完要重新上电才生效。\n这里的地址是手册的 8 位写法：出厂 0xE8，可改成 0xD0~0xFE（偶数），最多 20 个模块挂一条总线，地址不能重复。\n8 位 0xE8 等于 7 位 0x74，库里自动折算，不用自己算。");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['ultra_obstacle_cnt_reset'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("重置超声波障碍物计数")
                .appendField("Trig#")
                .appendField(new Blockly.FieldDropdown(DIGITAL_PINS), "TRIG_PIN")
                .appendField("Echo#")
                .appendField(new Blockly.FieldDropdown(DIGITAL_PINS), "ECHO_PIN")
                .appendField("距离阈值(cm)")
                .appendField(new Blockly.FieldNumber(20, 1, 190), "DIST_THRESH")
                .appendField("最小间隔(ms)")
                .appendField(new Blockly.FieldNumber(500, 0, 60000, 1), "INTERVAL_MS");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#909b31");
            this.setTooltip("设置超声波引脚、距离阈值、两次计数最小间隔(0=不限制)，\n重置障碍物计数器，连续50ms检测不到障碍物，才认为离开障碍物，边沿触发计数。");
            this.setHelpUrl("");
        }
    };


    Blockly.Blocks['ultra_obstacle_cnt_read'] = {
        init: function () {
            this.appendDummyInput()
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ultrasonic.png", 20, 20, "*"))
                .appendField("超声波障碍物计数");
            this.setInputsInline(true);
            this.setOutput(true, "Number");
            this.setColour("#909b31");
            this.setTooltip("读取障碍物触发次数，需要先执行重置积木配置参数，边沿触发：无障碍→检测到障碍，计数 + 1；一直挡住不会重复累加");
            this.setHelpUrl("");
        }
    };

    // ......................................................闭环步进电机...............................
    Blockly.Blocks['smd_init'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("闭环RS485步进电机 初始化");
            this.appendDummyInput()
                .appendField("波特率:")
                .appendField(new Blockly.FieldDropdown([["115200", "115200"], ["9600", "9600"]]), "BAUD_RATE");


            this.appendValueInput("RX_PIN")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("R/B引脚:");
            this.appendValueInput("TX_PIN")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("T/A引脚:");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("RS485通信固定引脚T/A47,R/B37，需购买正点原子485通信舵机，电机T/A/H接主控A,R/B/L接主控B,需在程序最上方使用一次");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_enable'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 使能/失能");
            this.appendValueInput("ADDR")
                .setCheck(null)  // 改成 null，兼容性最强
                .setAlign(Blockly.ALIGN_LEFT) // 对齐方式改为 LEFT
                .appendField("地址");
            this.appendDummyInput()
                .appendField("状态:")
                .appendField(new Blockly.FieldDropdown([["使能", "0"], ["失能", "1"]]), "STATE");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("使能(0)让电机锁死，失能(1)让电机松开");
            this.setHelpUrl("");
        }
    };

    Blockly.Blocks['smd_set_slave'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 设置从机地址");
            this.appendValueInput("CURR_ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("当前地址");
            this.appendValueInput("NEW_ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("新地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("修改电机的从机地址。注意：从机地址与分组地址互斥，总线上不能有重复从机地址");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_set_group'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 设置分组地址");
            this.appendValueInput("CURR_ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("当前地址");
            this.appendValueInput("NEW_ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("新分组地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("设置分组地址实现多机同步。注意：分组地址与从机地址互斥，且设置为分组模式后默认不应答");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_param_save'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 保存设备参数");
            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("将修改的地址或参数存入芯片，断电不丢失");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_cal_encoder'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 校准编码器");
            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("执行前请确保电机处于空载状态！调用后会等待校准完成");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_reset_factory'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 恢复出厂设置");
            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("恢复默认参数，会自动重新校准。请确保电机空载！");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_set_step'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 设置细分");
            this.appendValueInput("ADDR").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("地址");
            this.appendValueInput("STEP").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("细分(1-256)");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("修改细分后，运动指令中的脉冲数需要重新计算！默认16细分为51200一圈，如32细分则为102400一圈。");
        }
    };

    Blockly.Blocks['smd_move_relative'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 相对位置")
                .appendField("方向:")
                .appendField(new Blockly.FieldDropdown([["正转", "0"], ["反转", "1"]]), "DIR");
            this.appendValueInput("ADDR").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("地址");
            this.appendValueInput("ACC").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("加速度");
            this.appendValueInput("SPEED").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("速度(RPM)");
            this.appendValueInput("PULSES").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("脉冲数");
            // 新增：等待应答勾选框
            this.appendDummyInput()
                .appendField("应答")
                .appendField(new Blockly.FieldCheckbox("TRUE"), "WAIT_ACK");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("加速度范围0-200，数值越大加减速度越大，（0表示直接启动）速度取值范围0-6000PWM，相对位置51200个脉冲为1圈，如果是广播/分组地址，请取消勾选“等待应答");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_move_absolute'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 绝对位置")
                .appendField("方向:")
                .appendField(new Blockly.FieldDropdown([["正转", "0"], ["反转", "1"]]), "DIR");
            this.appendValueInput("ADDR").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("地址");
            this.appendValueInput("ACC").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("加速度");
            this.appendValueInput("SPEED").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("速度(RPM)");
            this.appendValueInput("TARGET_POS").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("目标位置");
            // 新增：等待应答勾选框
            this.appendDummyInput()
                .appendField("应答")
                .appendField(new Blockly.FieldCheckbox("TRUE"), "WAIT_ACK");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");// 与你统一的颜色
            this.setTooltip("加速度范围0-200，速度取值范围0-3000RPM，绝对位置51200个脉冲为1圈");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_speed_mode'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 速度模式")
                .appendField("方向:")
                .appendField(new Blockly.FieldDropdown([["正转", "0"], ["反转", "1"]]), "DIR");
            this.appendValueInput("ADDR").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("地址");
            this.appendValueInput("ACC").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("加速度");
            this.appendValueInput("SPEED").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("速度(RPM)");
            // 新增：等待应答勾选框
            this.appendDummyInput()
                .appendField("应答")
                .appendField(new Blockly.FieldCheckbox("TRUE"), "WAIT_ACK");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("速度模式(0.1-6000RPM)。速度模式填0无法停止电机（可能保持原速或报错），停止请用【立即停止】或【使能/失能】积木");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_stop_now'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 立即停止(刹车)");
            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");// 与你统一的颜色
            this.setTooltip("立即停止电机。注意：刹停后电机可能会发热，需及时清除状态");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_clear_sta'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 清除状态");
            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("清除电机的堵转、刹车、失能状态，让电机恢复正常");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_angle_to_zero'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 当前位置清零");
            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("将当前位置角度清零，用于绝对位置模式下的原点设定");
            this.setHelpUrl("");
        }
    };
    Blockly.Blocks['smd_origin_aoto_zero'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 上电自动回零")
                .appendField("状态:")
                .appendField(new Blockly.FieldDropdown([["开启", "1"], ["关闭", "0"]]), "FLAG");
            this.appendValueInput("ADDR").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("开启后，驱动器每次上电会自动触发回零。建议配合【保存设备参数】使用。");
        }
    };
    Blockly.Blocks['smd_origin_read_sta'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 读取回零状态");
            this.appendValueInput("ADDR").setCheck(null).setAlign(Blockly.ALIGN_LEFT).appendField("地址");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("读取当前找零状态（空闲、正在找零、找到零点、找零失败），会在串口监视器打印出来。");
        }
    };

    Blockly.Blocks['smd_set_soft_limit'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/bujin.png", 20, 20, "*"))
                .appendField("步进电机 软限位设置")
                .appendField("状态:")
                .appendField(new Blockly.FieldDropdown([["开启", "1"], ["关闭", "0"]]), "CTRL");

            this.appendValueInput("ADDR")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("地址");

            this.appendValueInput("LEFT_POS")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("左限位坐标");

            this.appendValueInput("RIGHT_POS")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("右限位坐标");

            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#0f0cc0");
            this.setTooltip("开启软限位后，电机运动范围将被限制在左右坐标内（防撞墙）。\n使用流程：手动推到位 -> 清零 -> 发送左限位坐标右限位坐标 -> 发送【保存设备参数】指令。");
        }
    };
    //.........................................................众灵总线舵机.........................................................
    // 1. 初始化总线舵机
    Blockly.Blocks['zl_servo_init'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵总线舵机 初始化")
                .appendField("波特率")
                .appendField(new Blockly.FieldDropdown([
                    ["115200", "115200"],
                    ["9600", "9600"]
                ]), "BAUD")
                .appendField("(只发) TX")
                .appendField(new Blockly.FieldDropdown([
                    ["GPIO41", "41"],
                    ["GPIO42", "42"]
                ]), "TX_PIN");
            this.setColour("#df8c10");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip('初始化 Serial2 用于控制众灵总线舵机，RX 固定为 -1');
        }
    };
    // --- 众灵总线舵机 其他指令积木 ---

    Blockly.Blocks['zl_servo_move'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 转动");

            this.appendValueInput("ID")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("ID号");

            this.appendValueInput("PWM")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("PWM(500-2500)");

            this.appendValueInput("TIME")
                .setCheck(null)
                .setAlign(Blockly.ALIGN_LEFT)
                .appendField("时间(ms)");

            this.setInputsInline(true); // 横向排列
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #IDPxxxxTxxxx!\nID范围：0~254（必须3位，如 000）\nPWM范围：500~2500（500-2500）\nTime时间：0~9999（必须4位，如 1000）\n注意：如果目标位置和当前位置一样，舵机将不会动作。');

            this.setHelpUrl("");
        }
    };

    Blockly.Blocks['zl_servo_set_mode'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("设置众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID") // 直接输入数字
                .appendField("模式为")
                .appendField(new Blockly.FieldDropdown([
                    ["1: 270°舵机(顺)", "1"], ["2: 270°舵机(逆)", "2"],
                    ["3: 180°舵机(顺)", "3"], ["4: 180°舵机(逆)", "4"],
                    ["5: 360°马达定圈(顺)", "5"], ["6: 360°马达定圈(逆)", "6"],
                    ["7: 360°马达定时(顺)", "7"], ["8: 360°马达定时(逆)", "8"]
                ]), "MODE");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #IDPMODx!\n1~2：270°舵机模式；3~4：180°舵机模式，（P参数0500-2500对应角度，T参数代表速度）\n5~6：360°定圈旋转模式（P参数代表速度，T参数代表圈数）\n7~8：360°定时旋转模式（P参数代表速度，T参数代表秒数）\nID255是广播，默认ID0');
        }
    };
    // --- 众灵舵机 配置指令积木 ---

    // 1. 修改 ID
    Blockly.Blocks['zl_servo_set_id'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 修改ID")
                .appendField("原ID:")
                .appendField(new Blockly.FieldTextInput("0"), "OLD_ID")
                .appendField("新ID:")
                .appendField(new Blockly.FieldTextInput("1"), "NEW_ID");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #000PID001!\n注意：修改ID时，总线上只能连接一个舵机，切勿串联多个！');
        }
    };

    // 2. 释放扭力
    Blockly.Blocks['zl_servo_unload'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID")
                .appendField("释放扭力PULS (可手扳)");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #000PULK!\n释放后舵机处于制动状态，此时可以用手扳动舵机旋转。在纠正舵机偏差和手动编程时会用到此功能。');
        }
    };

    // 3. 恢复扭力
    Blockly.Blocks['zl_servo_load'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID")
                .appendField("恢复扭力PULR");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #000PULR!\n以舵机当前的位置恢复扭力。');
        }
    };

    // 4. 停止
    Blockly.Blocks['zl_servo_stop'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID")
                .appendField("立即停止PDST");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #000PDST!\n舵机停止在当前位置。与暂停不同，停止后无法继续执行之前的指令，必须重新发送新的运动指令。');
        }
    };
    // --- 众灵舵机 进阶指令积木 ---

    // 1. 暂停/继续/开机状态等 无参数指令
    Blockly.Blocks['zl_servo_noparam_cmd'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID")
                .appendField(new Blockly.FieldDropdown([
                    ["暂停 (PDPT)", "PDPT"],
                    ["继续 (PDCT)", "PDCT"],
                    ["全部恢复出厂 (PCLE)", "PCLE"],
                    ["保留ID恢复出厂 (PCLEO)", "PCLEO"],
                    ["开机恢复默认位置 (PCSR)", "PCSR"],
                    ["开机释放扭力 (PCSM)", "PCSM"]
                ]), "CMD");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('PDPT/PDCT：暂停与继续指令。\nPCLE：全部恢复出厂(含ID变回000)。\nPCLEO：除ID外其他恢复出厂。\nPCSR：开机恢复力矩并转到初始位置。\nPCSM：去除初始值，舵机启动释力状态。');
        }
    };

    // 2. 设置开机初始位置 (PCSD)
    Blockly.Blocks['zl_servo_set_init_pos'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID")
                .appendField("将当前位置设为开机初始位置PCSD");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #000PCSD!\n设置舵机启动位置，默认1500，开机自启动范围为 0500~2500。\n使用方法：把舵机掰到想要的位置后，发送此指令。');
        }
    };

    // 3. 设置最小/最大限位 (PSMI / PSMX)
    Blockly.Blocks['zl_servo_set_limit'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "/ACT.png", 20, 20, "*"))
                .appendField("众灵舵机 ID")
                .appendField(new Blockly.FieldTextInput("0"), "ID")
                .appendField("将当前位置设为")
                .appendField(new Blockly.FieldDropdown([
                    ["最小限位 (PSMI)", "PSMI"],
                    ["最大限位 (PSMX)", "PSMX"]
                ]), "CMD");
            this.setInputsInline(true);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour("#df8c10");
            this.setTooltip('手册指令： #000PSMI! (最小值) 或 #000PSMX! (最大值)\n将舵机调节到合适位置后，发送此命令设置。\n用于防止机械臂或舵机越界撞坏。');

        }
    };


})();
