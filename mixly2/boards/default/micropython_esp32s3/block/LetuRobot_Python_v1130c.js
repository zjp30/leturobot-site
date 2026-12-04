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
                .appendField(new Blockly.FieldImage(mediaDirPath + "ACT.png", 20, 20, "*"))
                .appendField("开始")
                .appendField(new Blockly.FieldDropdown(TASK_LIST), "TASK")
                .appendField(noteField, "LABEL");
            // 帽形事件块：上面圆帽、下面一个接口，程序直接接在下面（不再有内嵌“执行”框）
            this.setPreviousStatement(false);
            this.setNextStatement(true);
            this.hat = 'cap';
            this.setColour(HUE_TASK);
            this.setTooltip("选择要编写的任务（1~12），后面的框可以写 4 个字以内的备注（例如 循迹、避障），会显示在板子‘选择任务’里该任务图标下方；不填就空着。下面的积木就是该任务的程序。");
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
            this.setTooltip("在 OLED 屏幕上显示一段文字（字符串），可指定显示在第几行；已显示的其他行会保留。");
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
            this.setTooltip("在 OLED 屏幕上居中显示一段文字（字符串），可指定显示在第几行。");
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

})();
