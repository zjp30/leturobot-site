(() => {

    'use strict';
    /* build 2026-11-30c */
    console.log('[LETU-PY] v1130c loaded');
if (typeof goog === 'undefined') { window.goog = { require: function () {}, provide: function () {}, exportSymbol: function () {} }; }
    goog.require('Blockly.Blocks');

    // ── 帽檐加强：Blockly 默认 START_HAT 只有 100x15，很浅；这里把渲染器的
    //    帽形常量改大（更高更宽），做出“中鸣/Scratch 主程序”那种明显穹顶。
    //    渲染器是每遇到新工作区才建一次，所以用短时轮询兜住首个 workspace。
    (function () {
        // HAT_W 决定“弧线”向右延伸多远：弧线到这里就落到顶边水平线上，
        // 后面（备注框那段）就是平平的一条横线。取值约等于“备注框左边”的 x。
        const HAT_H = 16, HAT_W = 112;
        const patched = [];
        // 帽形块的“高光描边”是沿块顶边画的直线，帽檐抬高后会留在帽子中间，
        // 看着像一条残影，所以给它打上标记类再用 CSS 直接藏掉。
        function mark(b) {
            try {
                if (!b || b.hat !== 'cap' || !b.svgGroup_) return;
                b.svgGroup_.classList.add('letu-hat-block');
                b.svgGroup_.querySelectorAll('.blocklyPathLight').forEach(function (el) {
                    el.setAttribute('opacity', '0');
                });
            } catch (e) { }
        }
        function injectCss() {
            if (document.getElementById('letu-hat-css')) return;
            const s = document.createElement('style');
            s.id = 'letu-hat-css';
            s.textContent = '.letu-hat-block .blocklyPathLight{display:none !important;}';
            (document.head || document.documentElement).appendChild(s);
        }
        function hookRender() {
            const proto = window.Blockly && Blockly.BlockSvg && Blockly.BlockSvg.prototype;
            if (!proto || proto.__letuHatHooked) return;
            const orig = proto.render;
            proto.render = function () {
                const r = orig.apply(this, arguments);
                mark(this);
                return r;
            };
            proto.__letuHatHooked = true;
        }
        function boost() {
            if (!window.Blockly || typeof Blockly.getMainWorkspace !== 'function') return;
            const list = [];
            try {
                const main = Blockly.getMainWorkspace();
                if (main) list.push(main);
                if (Blockly.Workspace && Blockly.Workspace.getAll) {
                    Blockly.Workspace.getAll().forEach(function (w) { if (list.indexOf(w) < 0) list.push(w); });
                }
            } catch (e) { return; }
            hookRender();
            list.forEach(function (ws) {
                let r = null;
                try { r = ws && ws.getRenderer && ws.getRenderer(); } catch (e) { r = null; }
                const c = r && r.constants_;
                if (!c || typeof c.makeStartHat !== 'function') return;
                if (patched.indexOf(c) >= 0) return;
                patched.push(c);
                c.START_HAT_HEIGHT = HAT_H;
                c.START_HAT_WIDTH = HAT_W;
                // Blockly 自带的 makeStartHat 把贝塞尔控制点写死成 30 / 70，
                // 帽宽一大就变成“左陡右斜”的歪屋顶；改成按宽度取比例，得到对称穹顶。
                c.makeStartHat = function () {
                    const e = this.START_HAT_HEIGHT, t = this.START_HAT_WIDTH;
                    const p = function (x, y) { return x + ',' + y; };
                    return {
                        height: e,
                        width: t,
                        path: ' c ' + p(t * 0.33, -e) + ' ' + p(t * 0.67, -e) + ' ' + p(t, 0)
                    };
                };
                c.START_HAT = c.makeStartHat();
                try {
                    ws.getAllBlocks(false).forEach(function (b) { if (b.render) b.render(); mark(b); });
                } catch (e) { }
            });
        }
        let n = 0;
        const timer = setInterval(function () { boost(); if (++n > 60) clearInterval(timer); }, 400);
        boost();
        // 帽子块随时可能被拖进画布、或在工具箱预览区重建，持续补标记并压掉残影。
        // 这里遍历“所有”工作区（含工具箱的 flyout），否则工具箱里那块仍会带残影。
        setInterval(function () {
            try {
                injectCss();
                boost();
                const list = [];
                if (window.Blockly) {
                    if (Blockly.getMainWorkspace) { const m = Blockly.getMainWorkspace(); if (m) list.push(m); }
                    if (Blockly.Workspace && Blockly.Workspace.getAll) {
                        Blockly.Workspace.getAll().forEach(function (w) { if (list.indexOf(w) < 0) list.push(w); });
                    }
                }
                list.forEach(function (w) {
                    if (w && w.getAllBlocks) w.getAllBlocks(false).forEach(mark);
                });
            } catch (e) { }
        }, 500);
        injectCss();
    })();

    // 屏幕/任务 积木（Python 版）：与 Arduino 版外观同源，只做 Python 口径适配
    const mediaDirPath = (function () {
        try {
            const src = (document.currentScript && document.currentScript.src) || '';
            return src.replace(/\/[^\/]*$/, '/').replace(/\/block\/$/, '/') + 'media/';
        } catch (e) {
            return 'media/';
        }
    })();

    const HUE_TASK = '#7B4FA8';
    const HUE_SCREEN = '#0F9D58';

    const TASK_LIST = [
        ["任务一", "1"], ["任务二", "2"], ["任务三", "3"], ["任务四", "4"],
        ["任务五", "5"], ["任务六", "6"], ["任务七", "7"], ["任务八", "8"],
        ["任务九", "9"], ["任务十", "10"], ["任务十一", "11"], ["任务十二", "12"]
    ];

    const LINE_LIST = [
        ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"]
    ];

    // 任务开始（相当于原来的 setup 入口，下拉选 12 个任务之一）
    Blockly.Blocks['letu_py_task_start'] = {
        init: function () {
            // 备注框：最多 4 个汉字，会显示在板子“选择任务”里该任务图标的下方；
            // 不填就空着，不显示文字。
            const noteField = new Blockly.FieldTextInput("");
            try {
                noteField.setValidator(function (v) {
                    v = (v === null || v === undefined) ? "" : String(v);
                    return v.trim().substring(0, 4);
                });
                // 没填内容时在块上显示占位“备注”，这样能一眼看出这里是个可写的框
                noteField.getText_ = function () {
                    var v = this.getValue();
                    v = (v === null || v === undefined) ? "" : String(v);
                    return v.length ? v : "备注";
                };
            } catch (e) { }
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "start.png", 20, 20, "*"))
                .appendField("开始")
                .appendField(new Blockly.FieldDropdown(TASK_LIST), "TASK")
                .appendField(noteField, "LABEL");
            // 帽形事件块：上面圆帽、下面一个接口，程序直接接在下面（不再有内嵌“执行”框）
            this.setPreviousStatement(false);
            this.setNextStatement(true);
            this.hat = 'cap';
            this.setColour(HUE_TASK);
            this.setTooltip("用法\n"
                + "· 一个「开始」块 = 板子「选择任务」里的一个位置\n"
                + "· 下拉选 任务一 ~ 任务十二\n"
                + "· 下面接的积木就是这个任务的程序\n"
                + "· 后面「备注」最多 4 个汉字（如 循迹、避障），显示在该任务图标下方；不填就空着\n"
                + "\n"
                + "注意\n"
                + "单次上传只能带一个任务：程序里只放这一个「开始」块。\n"
                + "要写别的任务，改这里的任务号、换掉下面的积木，再上传一次。");
            this.setHelpUrl("");
            this.setDeletable(true);
            this.setMovable(true);
            this.setEditable(true);
        }
    };

    // 屏幕显示文字（第 N 行）
    Blockly.Blocks['letu_py_screen_text'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕显示文字");
            this.appendValueInput("TEXT")
                .setCheck(String)
                .appendField("内容");
            this.appendDummyInput()
                .appendField("第")
                .appendField(new Blockly.FieldDropdown(LINE_LIST), "LINE")
                .appendField("行");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("按行显示（letu_ui.text）：写进第 N 行（1~5），x 固定 0，y=(行-1)*12，字号固定 12，数字会自动转成字符串。\n它存在行缓冲里，每次改动都整屏重绘（清屏→图元→所有行），所以会覆盖之前的线条/图标。\n需要自由坐标、可选字号、并且要和线条图标叠着显示时，用第 3 条“屏幕显示字符串”（letu_ui.ctext）。");
            this.setHelpUrl("");
        }
    };

    // 屏幕居中显示文字（第 N 行）
    Blockly.Blocks['letu_py_screen_text_center'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕居中显示文字");
            this.appendValueInput("TEXT")
                .setCheck(String)
                .appendField("内容");
            this.appendDummyInput()
                .appendField("第")
                .appendField(new Blockly.FieldDropdown(LINE_LIST), "LINE")
                .appendField("行");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("按行居中显示（letu_ui.text_center）：行号决定 y，整行 128 像素内水平居中，字号固定 12。\n和“屏幕显示文字”一样写进行缓冲，整屏重绘；区别只是这一行居中而不是从 x=0 开始。\n要指定 x/y 和字号、或要和线条图标叠着显示，用第 3 条“屏幕显示字符串”（letu_ui.ctext）。");
            this.setHelpUrl("");
        }
    };

    // 屏幕清屏
    Blockly.Blocks['letu_py_screen_clear'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕清屏");
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("清空屏幕上已显示的文字。");
            this.setHelpUrl("");
        }
    };


    // ==================== 10.板载显示：绘图块 ====================
    // 这些块绕开 letu_ui 的“整屏重绘”文字缓冲，直接往 sh1106 的画布上画，
    // 画完立刻 show()，所以线条/矩形能和文字叠在一起。
    const ICON_LIST = [["心形", "heart"], ["笑脸", "smile"], ["箭头", "arrow"]];
    const FSIZE_LIST = [["12", "12"], ["14", "14"], ["16", "16"]];

    // 屏幕显示字符串（x/y 定位）
    Blockly.Blocks['letu_py_oled_str'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕显示字符串");
            this.appendValueInput("TEXT").setCheck(String).appendField("内容");
            this.appendDummyInput()
                .appendField("x").appendField(new Blockly.FieldNumber(0, 0, 127, 1), "X")
                .appendField("y").appendField(new Blockly.FieldNumber(0, 0, 63, 1), "Y")
                .appendField("字号").appendField(new Blockly.FieldDropdown(FSIZE_LIST), "SIZE");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("按坐标显示（letu_ui.ctext）：x 是左边缘、y 是文字顶边，字号 12/14/16 只影响汉字点阵（ASCII 固定 8x8 点阵、宽 6px，放大不了）。\n它记录成图元，和线条/矩形/图标一起按顺序重放，所以能和图形叠着显示、不会被行文字擦掉。\n只想按行简单显示时，用上面第 1 条“屏幕显示文字”（letu_ui.text）或第 2 条居中（letu_ui.text_center）。");
            this.setHelpUrl("");
        }
    };

    // 屏幕画线
    Blockly.Blocks['letu_py_oled_line'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕画线 从x")
                .appendField(new Blockly.FieldNumber(0, 0, 127, 1), "X1")
                .appendField("y")
                .appendField(new Blockly.FieldNumber(0, 0, 63, 1), "Y1")
                .appendField("到x")
                .appendField(new Blockly.FieldNumber(50, 0, 127, 1), "X2")
                .appendField("y")
                .appendField(new Blockly.FieldNumber(50, 0, 63, 1), "Y2");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("两点之间画一条直线。屏幕坐标：左上角 (0,0)，右下角 (127,63)。");
            this.setHelpUrl("");
        }
    };

    // 屏幕画矩形
    Blockly.Blocks['letu_py_oled_rect'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕画")
                .appendField(new Blockly.FieldDropdown([["空心", "0"], ["实心", "1"]]), "FILL")
                .appendField("矩形 x")
                .appendField(new Blockly.FieldNumber(0, 0, 127, 1), "X")
                .appendField("y")
                .appendField(new Blockly.FieldNumber(0, 0, 63, 1), "Y")
                .appendField("宽")
                .appendField(new Blockly.FieldNumber(20, 1, 128, 1), "W")
                .appendField("高")
                .appendField(new Blockly.FieldNumber(15, 1, 64, 1), "H");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("画矩形：空心只画边框，实心整块填满。可用来做进度条底槽、菜单选框。");
            this.setHelpUrl("");
        }
    };

    // 屏幕设置亮/灭
    Blockly.Blocks['letu_py_oled_dot'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕设置点 x")
                .appendField(new Blockly.FieldNumber(0, 0, 127, 1), "X")
                .appendField("y")
                .appendField(new Blockly.FieldNumber(0, 0, 63, 1), "Y")
                .appendField(new Blockly.FieldDropdown([["亮", "1"], ["灭", "0"]]), "ON");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("点亮或熄灭一个像素。配合“画线/矩形”做小画板。");
            this.setHelpUrl("");
        }
    };

    // 屏幕读点（布尔）
    Blockly.Blocks['letu_py_oled_pix'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕 x")
                .appendField(new Blockly.FieldNumber(0, 0, 127, 1), "X")
                .appendField("y")
                .appendField(new Blockly.FieldNumber(0, 0, 63, 1), "Y")
                .appendField("处是亮的吗");
            this.setOutput(true, null);
            this.setInputsInline(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("布尔积木：读某个像素当前是亮(真)还是灭(假)。可以插进「如果」条件口。");
            this.setHelpUrl("");
        }
    };

    // 屏幕显示图标
    Blockly.Blocks['letu_py_oled_icon'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕显示图标")
                .appendField(new Blockly.FieldDropdown(ICON_LIST), "ICON")
                .appendField("x")
                .appendField(new Blockly.FieldNumber(0, 0, 127, 1), "X")
                .appendField("y")
                .appendField(new Blockly.FieldNumber(0, 0, 63, 1), "Y")
                .appendField("倍数")
                .appendField(new Blockly.FieldNumber(1, 1, 4, 1), "SCALE");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("贴一个 16x16 内置图标，倍数 1~4 放大（16/32/48/64 像素）。");
            this.setHelpUrl("");
        }
    };

    // 屏幕滚动显示
    Blockly.Blocks['letu_py_oled_marquee'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕滚动显示");
            this.appendValueInput("TEXT").setCheck(String).appendField("内容");
            this.appendDummyInput()
                .appendField("y").appendField(new Blockly.FieldNumber(50, 0, 63, 1), "Y")
                .appendField("字号").appendField(new Blockly.FieldDropdown(FSIZE_LIST), "SIZE")
                .appendField("间隔").appendField(new Blockly.FieldNumber(50, 10, 500, 1), "SPEED")
                .appendField("ms");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("从右往左滚动显示一段文字，滚完才往下执行。间隔越小越快。注意：滚动期间会占住程序。");
            this.setHelpUrl("");
        }
    };

    // 屏幕逐字显示
    Blockly.Blocks['letu_py_oled_type'] = {
        init: function () {
            this.appendDummyInput()
                .appendField(new Blockly.FieldImage(mediaDirPath + "OLED.png", 20, 20, "*"))
                .appendField("屏幕逐字显示");
            this.appendValueInput("TEXT").setCheck(String).appendField("内容");
            this.appendDummyInput()
                .appendField("y").appendField(new Blockly.FieldNumber(20, 0, 63, 1), "Y")
                .appendField("字号").appendField(new Blockly.FieldDropdown(FSIZE_LIST), "SIZE")
                .appendField("间隔").appendField(new Blockly.FieldNumber(200, 10, 2000, 1), "GAP")
                .appendField("ms");
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(HUE_SCREEN);
            this.setTooltip("一个字一个字地打出来，像打字机。间隔是每个字之间的毫秒数。");
            this.setHelpUrl("");
        }
    };


})();
