/**
 * 共用：Python / MicroPython 图文双向同步（积木 ↔ 源码）。
 * - 仅放 Lite / Online / MicroPython 都可安全使用的逻辑
 * - 板卡专属映射勿写于此：Lite→python_skulpt/converters；Online→py2block_*.js
 * - 板卡可挂 window.MixlyPy2BlockRemapXml(xmlText) 做 XML 重命名
 * - 无对应积木的语句由引擎落成 factory_* 自定义块；仍失败时整段自定义块兜底
 * - 挂到 EditorMix.py2BlockEditor；自动文→图受「图文同步」开关控制；主动 codeToBlocks / setBlocksFromCode 不受限
 */
(function (global) {
  "use strict";

  var SYNC_FLAG = "__mixlyPyBlockBidirectionalSync";
  if (global[SYNC_FLAG]) return;
  global[SYNC_FLAG] = true;

  function getEditor() {
    try {
      if (global.Mixly && Mixly.app) {
        return Mixly.app.getWorkspace().getEditorsManager().getActive();
      }
    } catch (_) {}
    return null;
  }

  function getBlocklyApi() {
    if (global.Blockly && Blockly.Blocks) return Blockly;
    try {
      var ed = getEditor();
      var page = ed && ed.getPage && ed.getPage("block");
      var be = page && page.getEditor && page.getEditor();
      if (be && be.Blockly) return be.Blockly;
    } catch (_) {}
    return null;
  }

  function getWorkspace() {
    var B = getBlocklyApi();
    try {
      if (B && typeof B.getMainWorkspace === "function") {
        var ws = B.getMainWorkspace();
        if (ws) return ws;
      }
    } catch (_) {}
    try {
      var ed = getEditor();
      var page = ed && ed.getPage && ed.getPage("block");
      var be = page && page.getEditor && page.getEditor();
      if (!be) return null;
      if (be.workspace) return be.workspace;
      if (typeof be.getWorkspace === "function") return be.getWorkspace();
      if (be.blocklyWorkspace) return be.blocklyWorkspace;
      return be;
    } catch (_) {}
    return null;
  }

  function getCodePage() {
    try {
      var ed = getEditor();
      return ed && ed.getPage ? ed.getPage("code") : null;
    } catch (_) {
      return null;
    }
  }

  /**
   * 设置菜单「图文同步」：
   * - 开启：文↔图双向
   * - 关闭：禁止文→图；图→文（切入文本/混合）仍必须重新生成
   */
  function isSyncEnabled() {
    try {
      if (typeof global.MixlyIsPyBlockSyncEnabled === "function") {
        return !!global.MixlyIsPyBlockSyncEnabled();
      }
    } catch (_) {}
    if (typeof global.__mixlyPyBlockSyncEnabled === "boolean") {
      return global.__mixlyPyBlockSyncEnabled;
    }
    // 全局尚未安装时：仅 Lite / Online 默认同步
    try {
      var href = String((global.location && location.href) || "");
      if (/python_skulpt|python_pyodide/i.test(href)) return true;
    } catch (_) {}
    return false;
  }

  function getCodeText() {
    var page = getCodePage();
    if (!page) return "";
    try {
      if (typeof page.getValue === "function") return String(page.getValue() || "");
    } catch (_) {}
    try {
      if (typeof page.getCode === "function") return String(page.getCode() || "");
    } catch (_) {}
    return "";
  }

  function setCodeText(text) {
    var page = getCodePage();
    if (!page) return false;
    var src = text == null ? "" : String(text);
    try {
      if (typeof page.diffEdits === "function") {
        page.diffEdits(src, ".py");
        return true;
      }
    } catch (_) {}
    try {
      if (typeof page.setValue === "function") {
        page.setValue(src, ".py");
        return true;
      }
    } catch (_) {}
    return false;
  }

  /**
   * Import 积木不应出现在积木区；文→图时 Import AST 已 return null。
   * 残留的灰色 import 自定义块：语句侧输出空串，仅写入 definitions_（去重），
   * 与海龟等 API 积木的自动 import 合并，避免再生成可见 Import 块。
   */
  var deferredImportLines = [];

  function isPythonImportLine(line) {
    return /^\s*(import\s+\S+|from\s+\S+\s+import\b)/.test(String(line || ""));
  }

  function importDefinitionKey(line) {
    var s = String(line || "").replace(/^\s+|\s+$/g, "");
    var mSimple = /^import\s+([A-Za-z_][\w.]*)$/.exec(s);
    if (mSimple) return "import_" + mSimple[1].replace(/\./g, "_");
    var mFrom = /^from\s+([A-Za-z_][\w.]*)\s+import\s+(\S+)$/.exec(s);
    if (mFrom) {
      return (
        "import_" +
        mFrom[1].replace(/\./g, "_") +
        "_" +
        mFrom[2].replace(/\./g, "_")
      );
    }
    return (
      "import_" +
      s
        .replace(/\s+/g, "_")
        .replace(/[^\w.\-]/g, "")
        .slice(0, 80)
    );
  }

  function absorbImportLine(generator, line) {
    var s = String(line || "").replace(/^\s+|\s+$/g, "");
    if (!s || !isPythonImportLine(s)) return false;
    if (!generator) return true;
    if (!generator.definitions_) generator.definitions_ = Object.create(null);
    var key = importDefinitionKey(s);
    var mSimple = /^import\s+([A-Za-z_][\w.]*)$/.exec(s);
    generator.definitions_[key] = mSimple ? "import " + mSimple[1] : s;
    return true;
  }

  function rememberDeferredImports(list) {
    deferredImportLines = [];
    var seen = Object.create(null);
    var arr = list || [];
    for (var i = 0; i < arr.length; i++) {
      var s = String(arr[i] || "").replace(/^\s+|\s+$/g, "");
      if (!s || !isPythonImportLine(s) || seen[s]) continue;
      seen[s] = true;
      deferredImportLines.push(s);
    }
  }

  /** 测试用：清空延迟 import 与生成器 definitions，避免逐块往返互相污染 */
  function clearRoundtripState() {
    deferredImportLines = [];
    try {
      var B = getBlocklyApi();
      var gens = [];
      if (B) {
        if (B.Python) gens.push(B.Python);
        if (B.generator) gens.push(B.generator);
      }
      try {
        var Py = getPythonGenerator(B);
        if (Py && gens.indexOf(Py) < 0) gens.push(Py);
      } catch (_) {}
      for (var i = 0; i < gens.length; i++) {
        var g = gens[i];
        if (!g) continue;
        g.definitions_ = Object.create(null);
        if (g.functionNames_) g.functionNames_ = Object.create(null);
        if (g.nameDB_ && typeof g.nameDB_.reset === "function") g.nameDB_.reset();
      }
    } catch (_) {}
  }

  function applyDeferredImportsToGenerator(generator) {
    if (!generator || !deferredImportLines.length) return;
    if (!generator.definitions_) generator.definitions_ = Object.create(null);
    for (var i = 0; i < deferredImportLines.length; i++) {
      absorbImportLine(generator, deferredImportLines[i]);
    }
  }

  /** 删掉工作区里仅表示 import/from-import 的灰色自定义块 */
  function stripImportFactoryBlocks(ws) {
    if (!ws || typeof ws.getAllBlocks !== "function") return;
    try {
      var all = ws.getAllBlocks(false) || [];
      var doomed = [];
      for (var i = 0; i < all.length; i++) {
        var b = all[i];
        var t = String((b && b.type) || "");
        if (
          t !== "factory_block" &&
          t !== "factory_block_with_textarea" &&
          t !== "factory_import" &&
          t !== "factory_from_import"
        ) {
          continue;
        }
        var line = "";
        try {
          if (t === "factory_import") {
            line = "import " + String(b.getFieldValue("module") || "");
          } else if (t === "factory_from_import") {
            line =
              "from " +
              String(b.getFieldValue("path") || "") +
              " import " +
              String(b.getFieldValue("module") || "");
          } else {
            line = String(b.getFieldValue("VALUE") || "");
          }
        } catch (_) {}
        if (isPythonImportLine(line)) doomed.push(b);
      }
      for (var j = 0; j < doomed.length; j++) {
        try {
          if (typeof doomed[j].dispose === "function") doomed[j].dispose(false);
        } catch (_) {}
      }
    } catch (e) {
      console.warn("[py-block-bidirectional] stripImportFactoryBlocks", e);
    }
  }

  /**
   * 丢弃顶层「游离值块」（如工具箱拖出未接上的 logic_compare / text）。
   * 它们会生成 `0 < 50` 这类无意义顶层表达式，文→图时切勿收成 factory_*。
   */
  function getPythonGenerator(B) {
    try {
      if (B && B.Python) return B.Python;
    } catch (_) {}
    try {
      if (global.Blockly && Blockly.Python) return Blockly.Python;
    } catch (_) {}
    return null;
  }

  function patchImportFactoryGenerators() {
    var B = getBlocklyApi();
    var Py = getPythonGenerator(B);
    if (!Py || Py.__ailessonsImportFactoryPatched) return !!Py && !!Py.__ailessonsImportFactoryPatched;
    var names = ["factory_block", "factory_block_with_textarea"];
    var patched = 0;
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      var orig = null;
      var viaForBlock = false;
      try {
        if (Py.forBlock && typeof Py.forBlock[name] === "function") {
          orig = Py.forBlock[name];
          viaForBlock = true;
        } else if (typeof Py[name] === "function") {
          orig = Py[name];
        }
      } catch (_) {}
      if (!orig) continue;
      (function (blockType, previous, useForBlock) {
        function wrapped(block, generator) {
          var b = useForBlock ? block : block || this;
          var gen = generator || Py;
          var value = "";
          try {
            value = (b || this).getFieldValue("VALUE");
          } catch (_) {}
          if (absorbImportLine(gen, value)) return "";
          if (useForBlock) return previous.call(this, block, generator);
          return previous.call(b || this);
        }
        if (useForBlock) Py.forBlock[blockType] = wrapped;
        else Py[blockType] = wrapped;
      })(name, orig, viaForBlock);
      patched++;
    }
    if (patched > 0) {
      Py.__ailessonsImportFactoryPatched = true;
      return true;
    }
    return false;
  }

  function codeAlreadyHasImport(code, line) {
    var src = String(code || "");
    var s = String(line || "").replace(/^\s+|\s+$/g, "");
    if (!s) return true;
    var mSimple = /^import\s+([A-Za-z_][\w.]*)$/.exec(s);
    if (mSimple) {
      var mod = mSimple[1].replace(/\./g, "\\.");
      return new RegExp("^\\s*import\\s+" + mod + "\\b", "m").test(src);
    }
    var mFrom = /^from\s+([A-Za-z_][\w.]*)\s+import\s+(.+)$/.exec(s);
    if (mFrom) {
      var mod2 = mFrom[1].replace(/\./g, "\\.");
      return new RegExp("^\\s*from\\s+" + mod2 + "\\s+import\\b", "m").test(src);
    }
    return src.indexOf(s) >= 0;
  }

  function ensureDeferredImportsInCode(code) {
    var out = String(code || "");
    if (!deferredImportLines.length) return out;
    for (var i = deferredImportLines.length - 1; i >= 0; i--) {
      var line = deferredImportLines[i];
      if (codeAlreadyHasImport(out, line)) continue;
      out = line + "\n" + out;
    }
    return out;
  }

  function getBlocksCode() {
    try {
      patchImportFactoryGenerators();
    } catch (_) {}
    var raw = "";
    try {
      var ed = getEditor();
      var page = ed && ed.getPage && ed.getPage("block");
      if (page && typeof page.getRawCode === "function") {
        raw = String(page.getRawCode() || "");
      } else if (page && typeof page.getCode === "function") {
        raw = String(page.getCode() || "");
      }
    } catch (_) {}
    if (!raw) {
      try {
        var B = getBlocklyApi();
        var ws = getWorkspace();
        var Py = getPythonGenerator(B);
        if (Py) applyDeferredImportsToGenerator(Py);
        if (B && ws) {
          if (B.Python && typeof B.Python.workspaceToCode === "function") {
            raw = String(B.Python.workspaceToCode(ws) || "");
          } else if (B.generator && typeof B.generator.workspaceToCode === "function") {
            raw = String(B.generator.workspaceToCode(ws) || "");
          }
        }
      } catch (_) {}
    }
    return ensureDeferredImportsInCode(raw);
  }

  function escapeXml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function factoryXml(code) {
    return (
      '<xml xmlns="https://developers.google.com/blockly/xml">' +
      '<block type="factory_block_with_textarea" x="40" y="40">' +
      '<field name="VALUE">' +
      escapeXml(code || "") +
      "</field></block></xml>"
    );
  }

  function textToDom(xmlText) {
    var B = getBlocklyApi();
    if (!B) return null;
    try {
      if (B.utils && B.utils.xml && typeof B.utils.xml.textToDom === "function") {
        return B.utils.xml.textToDom(xmlText);
      }
    } catch (_) {}
    try {
      if (B.Xml && typeof B.Xml.textToDom === "function") return B.Xml.textToDom(xmlText);
    } catch (_) {}
    try {
      var parser = new DOMParser();
      return parser.parseFromString(xmlText, "text/xml").documentElement;
    } catch (_) {}
    return null;
  }

  function remapXmlForBoard(xmlText) {
    var src = String(xmlText || "");
    try {
      if (typeof global.MixlyPy2BlockRemapXml === "function") {
        src = String(global.MixlyPy2BlockRemapXml(src) || src);
      }
    } catch (_) {}
    // 共性问题：Lite 的 inout_print* ↔ MicroPython 的 system_print*
    try {
      var B = getBlocklyApi();
      var blocks = B && B.Blocks;
      if (blocks) {
        if (blocks.system_print && !blocks.inout_print) {
          src = src
            .replace(/type="inout_print"/g, 'type="system_print"')
            .replace(/type="inout_print_inline"/g, 'type="system_print_inline"')
            .replace(/type="inout_print_end"/g, 'type="system_print_end"')
            .replace(/type="inout_print_many"/g, 'type="system_print_many"')
            .replace(/type="inout_print_item"/g, 'type="system_print_item"')
            .replace(/type="inout_print_container"/g, 'type="system_print_container"');
        } else if (blocks.inout_print && !blocks.system_print) {
          src = src
            .replace(/type="system_print"/g, 'type="inout_print"')
            .replace(/type="system_print_inline"/g, 'type="inout_print_inline"')
            .replace(/type="system_print_end"/g, 'type="inout_print_end"')
            .replace(/type="system_print_many"/g, 'type="inout_print_many"')
            .replace(/type="system_print_item"/g, 'type="inout_print_item"')
            .replace(/type="system_print_container"/g, 'type="inout_print_container"');
        }
      }
    } catch (_remap) {}
    return src;
  }

  function isProcedureDefBlock(block) {
    if (!block) return false;
    var t = String(block.type || "");
    return (
      t.indexOf("procedures_def") === 0 ||
      t.indexOf("method_procedures_def") === 0 ||
      t === "factory_function_noreturn" ||
      t === "factory_function_return"
    );
  }

  /** 文→图后：函数定义默认展开，便于直接阅读/改参 */
  function expandProcedureDefs(ws) {
    if (!ws || typeof ws.getAllBlocks !== "function") return;
    try {
      var all = ws.getAllBlocks(false) || [];
      for (var i = 0; i < all.length; i++) {
        var b = all[i];
        if (!isProcedureDefBlock(b)) continue;
        if (typeof b.setCollapsed === "function") {
          try {
            b.setCollapsed(false);
          } catch (_) {}
        }
      }
    } catch (e) {
      console.warn("[py-block-bidirectional] expandProcedureDefs", e);
    }
  }

  /**
   * 排版：主程序在上，函数在下（可并排）；间距 5px。
   * 水平位置交给 scroll 做视口居中。
   */
  function arrangeTopBlocks(ws) {
    if (!ws) return;
    expandProcedureDefs(ws);
    try {
      var tops = typeof ws.getTopBlocks === "function" ? ws.getTopBlocks(false) : [];
      if (!tops || !tops.length) return;
      var mains = [];
      var defs = [];
      for (var i = 0; i < tops.length; i++) {
        var block = tops[i];
        if (!block || (typeof block.isMovable === "function" && !block.isMovable())) continue;
        if (isProcedureDefBlock(block)) defs.push(block);
        else mains.push(block);
      }

      var pad = 20;
      var gap = 5;
      var viewW = 900;
      try {
        var metrics0 = ws.getMetrics && ws.getMetrics();
        if (metrics0 && metrics0.viewWidth) viewW = metrics0.viewWidth;
      } catch (_) {}
      var rowMax = Math.max(480, viewW - pad * 2);

      function measure(b) {
        try {
          if (typeof b.render === "function") b.render(false);
        } catch (_) {}
        try {
          if (b.getHeightWidth && typeof b.getHeightWidth === "function") {
            return b.getHeightWidth();
          }
        } catch (_) {}
        return { height: 64, width: 240 };
      }

      function moveTo(b, x, y) {
        var xy = b.getRelativeToSurfaceXY ? b.getRelativeToSurfaceXY() : { x: 0, y: 0 };
        if (typeof b.moveBy === "function") {
          b.moveBy(x - (xy.x || 0), y - (xy.y || 0));
        } else if (typeof b.moveTo === "function") {
          b.moveTo(x, y);
        }
      }

      function placeColumn(list, startX, startY) {
        var y = startY;
        var bottom = y;
        var right = startX;
        for (var j = 0; j < list.length; j++) {
          var b = list[j];
          moveTo(b, startX, y);
          var hw = measure(b);
          bottom = y + (hw.height || 64);
          right = Math.max(right, startX + (hw.width || 240));
          y = bottom + gap;
        }
        return { bottom: bottom, right: right };
      }

      function placePacked(list, startX, startY, maxW) {
        var x = startX;
        var y = startY;
        var rowH = 0;
        var bottom = y;
        var right = startX;
        for (var j = 0; j < list.length; j++) {
          var b = list[j];
          var hw = measure(b);
          var w = hw.width || 240;
          var h = hw.height || 64;
          if (x > startX && x + w > startX + maxW) {
            x = startX;
            y += rowH + gap;
            rowH = 0;
          }
          moveTo(b, x, y);
          hw = measure(b);
          w = hw.width || w;
          h = hw.height || h;
          rowH = Math.max(rowH, h);
          bottom = Math.max(bottom, y + h);
          right = Math.max(right, x + w);
          x += w + gap;
        }
        return { bottom: bottom, right: right };
      }

      var mainLayout = mains.length
        ? placeColumn(mains, pad, pad)
        : { bottom: pad, right: pad };
      if (defs.length) {
        var defStartY = mains.length ? mainLayout.bottom + gap : pad;
        placePacked(defs, pad, defStartY, rowMax);
      }
    } catch (e) {
      console.warn("[py-block-bidirectional] arrangeTopBlocks", e);
      try {
        if (typeof ws.cleanUp === "function") ws.cleanUp();
      } catch (_) {}
    }
  }

  /** 点击右侧准星「复位缩放」按钮（保留工具，布局时不再自动点击居中） */
  function clickZoomResetButton() {
    try {
      var nodes = document.querySelectorAll("g.blocklyZoom");
      for (var i = 0; i < nodes.length; i++) {
        var g = nodes[i];
        var html = g.innerHTML || "";
        if (!/zoomreset|Zoomreset/i.test(html)) continue;
        ["mousedown", "mouseup", "click"].forEach(function (type) {
          try {
            g.dispatchEvent(
              new MouseEvent(type, { bubbles: true, cancelable: true, view: window })
            );
          } catch (_) {}
        });
        return true;
      }
    } catch (_) {}
    return false;
  }

  /**
   * 视口：默认 1:1 缩放，积木贴左上。
   * 仅当「真实积木包围盒」明显宽于可靠视口时才轻微缩小；
   * 视口异常偏小（隐藏/停车场）时绝不缩放，避免整页「被缩小」。
   */
  function scrollWorkspaceToTop(ws) {
    if (!ws) return;
    try {
      var startScale = 1;
      try {
        if (
          ws.options &&
          ws.options.zoomOptions &&
          ws.options.zoomOptions.startScale != null
        ) {
          startScale = Number(ws.options.zoomOptions.startScale) || 1;
        }
      } catch (_) {}

      if (typeof ws.setScale === "function") {
        try {
          ws.setScale(startScale);
        } catch (_) {}
      }

      var tops = [];
      try {
        tops = typeof ws.getTopBlocks === "function" ? ws.getTopBlocks(false) || [] : [];
        for (var ti = 0; ti < tops.length; ti++) {
          try {
            if (tops[ti] && typeof tops[ti].render === "function") tops[ti].render(false);
          } catch (_) {}
        }
      } catch (_) {}

      var pad = 16;
      var m = null;
      try {
        m = ws.getMetrics && ws.getMetrics();
      } catch (_) {
        m = null;
      }

      // 用顶层积木包围盒，避免 content* 含大片空白导致误缩小
      var blockW = 0;
      var blockH = 0;
      var blockLeft = null;
      var blockTop = null;
      try {
        var minL = Infinity;
        var minT = Infinity;
        var maxR = -Infinity;
        var maxB = -Infinity;
        var any = false;
        for (var bi = 0; bi < tops.length; bi++) {
          var b = tops[bi];
          if (!b || typeof b.getBoundingRectangle !== "function") continue;
          var box = b.getBoundingRectangle();
          if (!box) continue;
          var l = box.left != null ? box.left : box.x;
          var t = box.top != null ? box.top : box.y;
          var r = box.right != null ? box.right : l + (box.width || 0);
          var bt = box.bottom != null ? box.bottom : t + (box.height || 0);
          if (!isFinite(l) || !isFinite(t) || !isFinite(r) || !isFinite(bt)) continue;
          any = true;
          if (l < minL) minL = l;
          if (t < minT) minT = t;
          if (r > maxR) maxR = r;
          if (bt > maxB) maxB = bt;
        }
        if (any) {
          blockLeft = minL;
          blockTop = minT;
          blockW = Math.max(0, maxR - minL);
          blockH = Math.max(0, maxB - minT);
        }
      } catch (_) {}

      var viewW = m && m.viewWidth ? m.viewWidth : 0;
      var viewH = m && m.viewHeight ? m.viewHeight : 0;
      var viewOk = viewW >= 280 && viewH >= 180;

      if (viewOk && blockW > 0 && typeof ws.setScale === "function") {
        // 只按宽度判断；高度再大也不缩小（长程序向下滚动即可）
        if (blockW + pad * 2 > viewW * 1.25) {
          var fitW = viewW / (blockW + pad * 2);
          if (isFinite(fitW) && fitW > 0 && fitW < 0.98) {
            var scale = Math.max(0.85, fitW * 0.98) * startScale;
            try {
              ws.setScale(scale);
            } catch (_) {}
            try {
              m = ws.getMetrics && ws.getMetrics();
            } catch (_) {}
          }
        }
      }

      if (typeof ws.scroll === "function") {
        var cLeft = blockLeft != null ? blockLeft : m && m.contentLeft != null ? m.contentLeft : 0;
        var cTop = blockTop != null ? blockTop : m && m.contentTop != null ? m.contentTop : 0;
        var cW = blockW > 0 ? blockW : 0;
        var vW = (m && m.viewWidth) || viewW || 800;
        var sy = -(cTop - pad);
        var sx;
        if (cW > 0 && cW < vW - pad * 2) {
          sx = -(cLeft - (vW - cW) / 2);
        } else {
          sx = -(cLeft - pad);
        }
        ws.scroll(sx, sy);
      } else if (ws.scrollbar) {
        try {
          if (typeof ws.scrollbar.setY === "function") ws.scrollbar.setY(0);
        } catch (_) {}
      }
    } catch (e) {
      console.warn("[py-block-bidirectional] scrollWorkspaceToTop", e);
    }
  }

  /**
   * 文→图后默认单行（inline）显示。
   * 仅对明确易撑破布局的类型（长列表/zip/多参 print 等）保留外部多行输入。
   */
  function forceExternalInputsOnWideBlocks(ws) {
    if (!ws || typeof ws.getAllBlocks !== "function") return;
    var ALWAYS_EXTERNAL = {
      lists_zip: 1,
      list_many_input: 1,
      lists_create_with_text: 1,
      lists_create_with_text2: 1,
      tuple_create_with_text_return: 1,
      set_create_with_text_return: 1,
      inout_print_many: 1,
    };

    function applyInline(b, inline) {
      if (!b || typeof b.setInputsInline !== "function") return;
      try {
        b.setInputsInline(!!inline);
      } catch (_) {
        try {
          b.inputsInline = !!inline;
        } catch (_2) {}
      }
      try {
        if (typeof b.queueRender === "function") b.queueRender();
        else if (typeof b.render === "function") b.render(true);
      } catch (_) {}
    }

    var all = [];
    try {
      all = ws.getAllBlocks(false) || [];
    } catch (_) {
      try {
        all = ws.getAllBlocks() || [];
      } catch (_2) {
        all = [];
      }
    }

    for (var i = 0; i < all.length; i++) {
      var b = all[i];
      if (!b) continue;
      var t = String(b.type || "");
      if (ALWAYS_EXTERNAL[t]) {
        applyInline(b, false);
      } else {
        // 文本转图形默认单行
        applyInline(b, true);
      }
    }
  }

  /** 排版后：贴顶 + 水平居中 */
  function scheduleTopLayout(ws) {
    if (!ws) return;
    function go() {
      try {
        forceExternalInputsOnWideBlocks(ws);
      } catch (_) {}
      try {
        arrangeTopBlocks(ws);
      } catch (_) {}
      scrollWorkspaceToTop(ws);
    }
    try {
      go();
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(function () {
          go();
          setTimeout(go, 80);
          setTimeout(go, 280);
          setTimeout(go, 600);
        });
      } else {
        setTimeout(go, 80);
        setTimeout(go, 280);
        setTimeout(go, 600);
      }
    } catch (_) {
      go();
    }
  }

  /**
   * 文→图 XML 兜底：
   * 1) 语句链里的 procedures_callreturn → callnoreturn
   * 2) 语句链里的纯值块（text/math_number 等）→ factory_block，避免
   *    「Next block does not have previous statement」
   */
  function sanitizeProcedureCallsInXml(xmlText) {
    var text = String(xmlText || "");
    var needProc = /procedures_callreturn|method_procedures_callreturn/i.test(text);
    var needValue =
      /<(?:next|statement)[^>]*>\s*<block\s+type="(text|math_number|logic_boolean|logic_compare|logic_operation|logic_negate|variables_get|factory_block_return|ce_go_pin_near)"/i.test(
        text
      );
    if (!needProc && !needValue) return text;
    try {
      var parser = new DOMParser();
      var doc = parser.parseFromString(text, "text/xml");
      if (!doc || doc.querySelector("parsererror")) return text;
      var changed = false;
      if (needProc) {
        var calls = doc.querySelectorAll(
          'block[type="procedures_callreturn"],block[type="method_procedures_callreturn"]'
        );
        for (var i = 0; i < calls.length; i++) {
          var call = calls[i];
          var parent = call.parentNode;
          var tag = parent && parent.nodeType === 1 ? String(parent.tagName || "").toLowerCase() : "";
          if (tag !== "next" && tag !== "statement") continue;
          var oldType = call.getAttribute("type") || "";
          call.setAttribute(
            "type",
            /method_/i.test(oldType) ? "method_procedures_callnoreturn" : "procedures_callnoreturn"
          );
          changed = true;
        }
      }
      if (needValue) {
        var VALUE_ONLY = {
          text: 1,
          math_number: 1,
          logic_boolean: 1,
          logic_compare: 1,
          logic_operation: 1,
          logic_negate: 1,
          logic_null: 1,
          variables_get: 1,
          factory_block_return: 1,
          ce_go_pin_near: 1,
          sensor_mixgo_button_is_pressed: 1,
          sensor_mixgo_button_was_pressed: 1,
        };
        function isValueOnlyType(t) {
          if (VALUE_ONLY[t]) return true;
          if (/^(math_|lists_|tuple_|dicts_|text_|logic_)/.test(t) && !/^(math_change|lists_set|lists_append|text_append|text_join)/.test(t)) {
            /* 多数 math_/logic_ 为值块；排除少数语句块 */
            if (/^(math_change|math_on_list)$/.test(t)) return false;
            return /^(math_|logic_)/.test(t);
          }
          return false;
        }
        var all = doc.querySelectorAll("block");
        for (var j = 0; j < all.length; j++) {
          var b = all[j];
          var t = b.getAttribute("type") || "";
          if (!isValueOnlyType(t)) continue;
          var p = b.parentNode;
          var ptag = p && p.nodeType === 1 ? String(p.tagName || "").toLowerCase() : "";
          /* statement/next 链内，或顶层 xml 下误串了值块+next */
          if (ptag !== "next" && ptag !== "statement" && ptag !== "xml") continue;
          /* 语句链中的纯值块：拆掉该节点，把 <next> 里的后继块直接挂回
             当前 <statement>/<next> 容器（勿挂到祖父块，否则易出现
             Next statement is already connected / 空 statement）。 */
          var nextChild = null;
          for (var ni = 0; ni < b.childNodes.length; ni++) {
            var ch = b.childNodes[ni];
            if (ch && ch.nodeType === 1 && String(ch.tagName || "").toLowerCase() === "next") {
              nextChild = ch;
              break;
            }
          }
          var successor = null;
          if (nextChild) {
            for (var si = 0; si < nextChild.childNodes.length; si++) {
              var sch = nextChild.childNodes[si];
              if (sch && sch.nodeType === 1 && String(sch.tagName || "").toLowerCase() === "block") {
                successor = sch;
                break;
              }
            }
          }
          p.removeChild(b);
          if (successor) {
            p.appendChild(successor);
          } else if (!p.childNodes || !p.childNodes.length) {
            var grand = p.parentNode;
            if (grand) grand.removeChild(p);
          }
          changed = true;
        }
      }
      if (!changed) return text;
      var out = new XMLSerializer().serializeToString(doc.documentElement);
      out = out.replace(/\sxmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, "");
      if (!/^<xml\b/i.test(out)) {
        out = '<xml xmlns="https://developers.google.com/blockly/xml">' + out + "</xml>";
      }
      return out;
    } catch (_e) {
      return text;
    }
  }

  var valueOnlyTypeCache = Object.create(null);

  /** 有输出、无上连接口的积木（不能出现在语句链里） */
  function isValueOnlyBlockType(B, type) {
    if (!type) return false;
    if (type in valueOnlyTypeCache) return valueOnlyTypeCache[type];
    var result = false;
    var tmp = null;
    try {
      if (B && B.Blocks && B.Blocks[type] && typeof B.Workspace === "function") {
        tmp = new B.Workspace();
        var blk = tmp.newBlock(type);
        result = !!blk.outputConnection && !blk.previousConnection;
      }
    } catch (_) {
      result = false;
    }
    try {
      if (tmp) tmp.dispose();
    } catch (_) {}
    valueOnlyTypeCache[type] = result;
    return result;
  }

  function childElement(el, tagName) {
    if (!el) return null;
    for (var i = 0; i < el.childNodes.length; i++) {
      var ch = el.childNodes[i];
      if (ch && ch.nodeType === 1 && String(ch.tagName || "").toLowerCase() === tagName) return ch;
    }
    return null;
  }

  /** 用当前生成器把单个值块（不含 next）转成代码文本 */
  function valueBlockElementToCode(B, el) {
    var gen = B.generator || B.Python;
    if (!gen || !B.Xml || typeof B.Xml.domToBlock !== "function") return null;
    var clone = el.cloneNode(true);
    var nextEl = childElement(clone, "next");
    if (nextEl) clone.removeChild(nextEl);
    var tmp = null;
    try {
      tmp = new B.Workspace();
      var blk = B.Xml.domToBlock(clone, tmp);
      if (typeof gen.init === "function") gen.init(tmp);
      var code = gen.blockToCode(blk);
      if (Array.isArray(code)) code = code[0];
      code = String(code == null ? "" : code).replace(/\s+$/, "");
      return code || null;
    } catch (_) {
      return null;
    } finally {
      try {
        if (tmp) tmp.dispose();
      } catch (_) {}
    }
  }

  /**
   * 嵌套语句链（循环/函数体内）里的表达式语句：原地换成自定义代码语句块，
   * 外层结构保持为积木，代码一行不丢。
   */
  function wrapNestedValueBlocksAsCodeStatements(B, doc) {
    var stmtType = B.Blocks && B.Blocks.factory_block ? "factory_block"
      : (B.Blocks && B.Blocks.factory_block_with_textarea ? "factory_block_with_textarea" : "");
    if (!stmtType) return false;
    var changed = false;
    var all = Array.prototype.slice.call(doc.getElementsByTagName("block"));
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var p = el.parentNode;
      var ptag = p && p.nodeType === 1 ? String(p.tagName || "").toLowerCase() : "";
      if (ptag !== "next" && ptag !== "statement") continue;
      if (!isValueOnlyBlockType(B, el.getAttribute("type") || "")) continue;
      var code = valueBlockElementToCode(B, el);
      if (!code) continue;
      var type = stmtType;
      if (code.indexOf("\n") >= 0 && B.Blocks.factory_block_with_textarea) type = "factory_block_with_textarea";
      var ns = el.namespaceURI;
      var repl = ns ? doc.createElementNS(ns, "block") : doc.createElement("block");
      repl.setAttribute("type", type);
      var field = ns ? doc.createElementNS(ns, "field") : doc.createElement("field");
      field.setAttribute("name", "VALUE");
      field.textContent = code;
      repl.appendChild(field);
      var nextEl = childElement(el, "next");
      if (nextEl) repl.appendChild(nextEl);
      p.replaceChild(repl, el);
      changed = true;
    }
    return changed;
  }

  /**
   * 表达式语句块 raw_empty（语句块 + VALUE 值输入）原地包住语句链里的值块：
   * 原积木保持可编辑，顶层/嵌套位置都不变。
   */
  function wrapValueBlocksInRawEmpty(B, doc) {
    var changed = false;
    var root = doc.documentElement;
    var all = Array.prototype.slice.call(doc.getElementsByTagName("block"));
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var p = el.parentNode;
      var ptag = p && p.nodeType === 1 ? String(p.tagName || "").toLowerCase() : "";
      var inChain = ptag === "next" || ptag === "statement";
      if (!inChain && p !== root) continue;
      if (!isValueOnlyBlockType(B, el.getAttribute("type") || "")) continue;
      var ns = el.namespaceURI;
      var wrap = ns ? doc.createElementNS(ns, "block") : doc.createElement("block");
      wrap.setAttribute("type", "raw_empty");
      ["x", "y"].forEach(function (attr) {
        if (el.hasAttribute(attr)) {
          wrap.setAttribute(attr, el.getAttribute(attr));
          el.removeAttribute(attr);
        }
      });
      var valueEl = ns ? doc.createElementNS(ns, "value") : doc.createElement("value");
      valueEl.setAttribute("name", "VALUE");
      var nextEl = childElement(el, "next");
      p.replaceChild(wrap, el);
      valueEl.appendChild(el);
      wrap.appendChild(valueEl);
      if (nextEl) wrap.appendChild(nextEl);
      changed = true;
    }
    return changed;
  }

  /**
   * py2block 会把表达式语句（如单独一行 input('x')）串进 <next>，加载时报
   * 「Next block does not have previous statement」。
   * 有 raw_empty 时原地包成表达式语句块；否则顶层拆成独立顶层块（XML 顺序即代码顺序），
   * 嵌套的原地换成自定义代码语句块（移到顶层会改变语义）。
   */
  function hoistTopLevelValueBlocksFromChains(xmlText) {
    var text = String(xmlText || "");
    var B = getBlocklyApi();
    if (!B || (text.indexOf("<next") < 0 && text.indexOf("<statement") < 0)) return text;
    try {
      var doc = new DOMParser().parseFromString(text, "text/xml");
      if (!doc || doc.querySelector("parsererror")) return text;
      var root = doc.documentElement;
      if (B.Blocks && B.Blocks.raw_empty) {
        return wrapValueBlocksInRawEmpty(B, doc) ? new XMLSerializer().serializeToString(root) : text;
      }
      var changed = false;
      var tops = [];
      for (var i = 0; i < root.childNodes.length; i++) {
        var n = root.childNodes[i];
        if (n && n.nodeType === 1 && String(n.tagName || "").toLowerCase() === "block") tops.push(n);
      }
      for (var t = 0; t < tops.length; t++) {
        var anchor = tops[t];
        var cur = anchor;
        while (cur) {
          var nextEl = childElement(cur, "next");
          var nextBlock = nextEl ? childElement(nextEl, "block") : null;
          var curIsValue = isValueOnlyBlockType(B, cur.getAttribute("type") || "");
          if (curIsValue && nextEl) {
            cur.removeChild(nextEl);
            if (cur.parentNode !== root) {
              root.insertBefore(cur, anchor.nextSibling);
              anchor = cur;
            }
            if (nextBlock) {
              root.insertBefore(nextBlock, anchor.nextSibling);
              anchor = nextBlock;
            }
            changed = true;
            cur = nextBlock;
            continue;
          }
          if (nextBlock && isValueOnlyBlockType(B, nextBlock.getAttribute("type") || "")) {
            cur.removeChild(nextEl);
            root.insertBefore(nextBlock, anchor.nextSibling);
            anchor = nextBlock;
            changed = true;
            cur = nextBlock;
            continue;
          }
          if (curIsValue && cur.parentNode !== root) {
            root.insertBefore(cur, anchor.nextSibling);
            anchor = cur;
            changed = true;
          }
          cur = nextBlock;
        }
      }
      if (wrapNestedValueBlocksAsCodeStatements(B, doc)) changed = true;
      if (!changed) return text;
      return new XMLSerializer().serializeToString(root);
    } catch (_e) {
      return text;
    }
  }

  function loadXml(xmlText) {
    var B = getBlocklyApi();
    var ws = getWorkspace();
    if (!B || !ws || !B.Xml) return false;
    var dom = textToDom(remapXmlForBoard(sanitizeProcedureCallsInXml(hoistTopLevelValueBlocksFromChains(xmlText))));
    if (!dom) return false;
    try {
      if (typeof ws.clear === "function") ws.clear();
      B.Xml.domToWorkspace(dom, ws);
      stripImportFactoryBlocks(ws);
      forceExternalInputsOnWideBlocks(ws);
      arrangeTopBlocks(ws);
      scheduleTopLayout(ws);
      return true;
    } catch (e) {
      console.warn("[py-block-bidirectional] loadXml failed", e);
      return false;
    }
  }

  function ensureRawBlockFallback() {
    if (typeof global.raw_block !== "function" || typeof global.block !== "function") return;
    if (global.__py2BlockRawBlockPatched) return;
    global.__py2BlockRawBlockPatched = true;
    var orig = global.raw_block;
    global.raw_block = function (txt) {
      var B = getBlocklyApi();
      var hasRaw = B && B.Blocks && B.Blocks.raw_block;
      if (hasRaw) return orig(txt);
      return global.block("factory_block_with_textarea", 0, { VALUE: String(txt == null ? "" : txt) });
    };
  }

  function normalizePython(code) {
    return String(code || "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\t/g, "    ");
  }

  /** 供 AST→积木用：去掉空行，避免 python_to_blockly 按空行拆成多条积木链 */
  function compactForConvert(code) {
    var s = normalizePython(code)
      .replace(/\n[ \t]*\n+/g, "\n")
      .replace(/^\n+/, "")
      .replace(/\n+$/, "\n");
    // py2block 无 end=/flush= 积木：带关键字的 print 常整段落成灰色自定义块。
    // 仅影响文→图用的紧凑文本；课页原文仍由桥接回写。
    s = s.replace(/^[ \t]*print\s*\((.*)\)\s*$/gm, function (full, inner) {
      var indent = (full.match(/^[ \t]*/) || [""])[0];
      var cleaned = String(inner || "")
        .replace(
          /(^|,)\s*(end|flush)\s*=\s*(['"])(?:\\.|(?!\3).)*\3\s*/g,
          function (_m, comma) {
            return comma === "," ? "" : "";
          }
        )
        .replace(/(^|,)\s*(end|flush)\s*=\s*[^,)\s]+\s*/g, function (_m, comma) {
          return comma === "," ? "" : "";
        })
        .replace(/,\s*$/g, "")
        .replace(/^\s*,\s*/g, "")
        .trim();
      return indent + "print(" + cleaned + ")";
    });
    return s;
  }

  /**
   * 主动「文→图」转换（课程桥接 / MixlyPyBlockSync.codeToBlocks）。
   * 不检查 isSyncEnabled：菜单「图文同步」只约束自动同步（updateBlock / 切页）；
   * 课页注入时常 pause 开关以防空积木抹掉文本，此时仍须能转出积木。
   */
  function codeToBlocks(pythonCode) {
    ensureRawBlockFallback();
    var original = normalizePython(pythonCode);
    var code = compactForConvert(original);
    if (!code.trim()) {
      var ws = getWorkspace();
      if (ws && typeof ws.clear === "function") ws.clear();
      setCodeText("");
      return true;
    }

    if (typeof global.PythonToBlocks !== "function") {
      /* 图文同步开启后才按需拉 py2block.bundle；未就绪时触发加载并稍后重试 */
      try {
        if (typeof global.MixlyEnsurePy2blockBundleLoaded === "function") {
          global.MixlyEnsurePy2blockBundleLoaded().catch(function () { /* ignore */ });
        }
      } catch (_) {}
      console.warn("[py-block-bidirectional] PythonToBlocks 未加载");
      return false;
    }
    if (typeof global.Sk === "undefined" || !Sk.parse) {
      console.warn("[py-block-bidirectional] Skulpt 未就绪");
      return false;
    }
    try {
      if (Sk.python3) Sk.__future__ = Sk.python3;
    } catch (_) {}

    try {
      if (global.py2block_config && typeof py2block_config.reset === "function") {
        py2block_config.reset();
      }
      var converter = new PythonToBlocks();
      var result = converter.convertSource(code);
      rememberDeferredImports(converter.__deferredImports);
      if (result && result.error) {
        console.warn("[py-block-bidirectional] convertSource error", result.error);
      }
      var xml = result && result.xml ? result.xml : "";
      if (xml && loadXml(xml)) {
        var ws2 = getWorkspace();
        stripImportFactoryBlocks(ws2);
        var tops = ws2 && ws2.getTopBlocks ? ws2.getTopBlocks(false) : null;
        if (tops && tops.length === 0) {
          console.warn("[py-block-bidirectional] 积木为空");
          return false;
        }
        // 允许「教学积木 + 自定义块」并存；无对应积木的语句已在引擎侧落成 factory_*
        // 仅当解析彻底失败（result.error）且工作区几乎只有空白时才失败
        if (result && result.error) {
          try {
            var all0 = ws2 && ws2.getAllBlocks ? ws2.getAllBlocks(false) || [] : [];
            var useful = 0;
            for (var ui = 0; ui < all0.length; ui++) {
              var ut = String((all0[ui] && all0[ui].type) || "");
              if (ut && ut.indexOf("factory_") !== 0 && ut !== "raw_block" && ut !== "raw_empty") {
                useful++;
              }
            }
            if (useful === 0 && all0.length <= 1) {
              console.warn("[py-block-bidirectional] 解析失败且无有效积木", result.error);
              if (typeof ws2.clear === "function") ws2.clear();
              return false;
            }
          } catch (_) {}
        }
        // 以积木为准刷新右侧：Import 块已去掉，文本侧保留 definitions_ 自动 import
        try {
          blocksToCode();
        } catch (_) {
          setCodeText(original);
        }
        return true;
      }
      console.warn("[py-block-bidirectional] loadXml 未成功，xml 长度", xml && xml.length);
    } catch (e) {
      console.warn("[py-block-bidirectional] convertSource failed", e);
    }
    // 最后兜底：整段自定义块，保证「有文本就能进图形区」
    try {
      if (original && original.trim() && loadXml(factoryXml(original))) {
        console.warn("[py-block-bidirectional] 回退为整段自定义块");
        return true;
      }
    } catch (_) {}
    return false;
  }

  function blocksToCode() {
    // 图→文始终执行：与「图文同步」开关无关；不得删除用户画布上未接好的积木
    try {
      var ed = getEditor();
      if (ed && typeof ed.syncCodePanelFromBlocks === "function") {
        return ed.syncCodePanelFromBlocks(true);
      }
    } catch (_) {}
    return setCodeText(getBlocksCode());
  }

  function makePy2BlockEditor() {
    return {
      fromCode: false,
      updateBlock: function () {
        if (!isSyncEnabled()) {
          this.fromCode = false;
          return;
        }
        if (!this.fromCode) return;
        this.fromCode = false;
        try {
          codeToBlocks(getCodeText());
        } catch (e) {
          console.warn("[py-block-bidirectional] updateBlock", e);
        }
      },
      /** 供外部（课程桥接）主动触发代码→积木（不受图文同步菜单开关限制） */
      setBlocksFromCode: function (code) {
        this.fromCode = false;
        return codeToBlocks(code == null ? getCodeText() : code);
      },
      syncCodeFromBlocks: function () {
        return blocksToCode();
      },
    };
  }

  function attachToEditor(editor) {
    if (!editor || editor.__py2BlockBidirectionalAttached) return false;
    editor.__py2BlockBidirectionalAttached = true;
    editor.py2BlockEditor = makePy2BlockEditor();
    try {
      patchImportFactoryGenerators();
    } catch (_) {}
    // 生成器可能晚于编辑器就绪，再补几次
    try {
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (patchImportFactoryGenerators() || tries > 40) clearInterval(timer);
      }, 250);
    } catch (_) {}

    // 切入代码视图前先积木→代码，保证所见即所得
    try {
      if (editor.drag && typeof editor.drag.full === "function" && !editor.drag.__py2BlockFullWrapped) {
        var origFull = editor.drag.full.bind(editor.drag);
        editor.drag.full = function (state) {
          try {
            var Neg =
              global.Drag && Drag.Extend && Drag.Extend.NEGATIVE != null
                ? Drag.Extend.NEGATIVE
                : state;
            // 切入文本全屏：始终由图重新生成文本
            if (state === Neg || state === "NEGATIVE" || state === -1) {
              blocksToCode();
            }
          } catch (_) {}
          return origFull(state);
        };
        editor.drag.__py2BlockFullWrapped = true;
      }
    } catch (e) {
      console.warn("[py-block-bidirectional] wrap drag.full", e);
    }

    // 点击「模块 / 代码 / 混合」时也尽量同步
    try {
      var root = editor.$dom || editor.el || document;
      if (root && root.addEventListener && !root.__py2BlockViewClick) {
        root.__py2BlockViewClick = true;
        root.addEventListener(
          "click",
          function (ev) {
            var t = ev.target && ev.target.closest ? ev.target.closest("[m-id]") : null;
            if (!t) return;
            var id = t.getAttribute("m-id");
            if (id === "code") {
              try {
                blocksToCode();
                // 仅开启图文同步时，离开文本再回图形才做文→图
                if (isSyncEnabled() && editor.py2BlockEditor) {
                  editor.py2BlockEditor.fromCode = true;
                }
              } catch (_) {}
              return;
            }
            if (id === "mixture") {
              try {
                // 混合：右侧文本始终按积木重新生成
                blocksToCode();
                if (
                  isSyncEnabled() &&
                  editor.py2BlockEditor &&
                  editor.py2BlockEditor.fromCode
                ) {
                  editor.py2BlockEditor.updateBlock();
                }
              } catch (_) {}
              return;
            }
            if (id === "block") {
              if (!isSyncEnabled()) return;
              try {
                if (editor.py2BlockEditor && editor.py2BlockEditor.fromCode) {
                  editor.py2BlockEditor.updateBlock();
                }
              } catch (_) {}
            }
          },
          true
        );
      }
    } catch (_) {}

    global.MixlyPyBlockSync = {
      isEnabled: isSyncEnabled,
      codeToBlocks: codeToBlocks,
      blocksToCode: blocksToCode,
      getCodeText: getCodeText,
      getBlocksCode: getBlocksCode,
      clearRoundtripState: clearRoundtripState,
      forceExternalInputs: function () {
        try {
          forceExternalInputsOnWideBlocks(getWorkspace());
        } catch (_) {}
      },
      scheduleTopLayout: function () {
        try {
          scheduleTopLayout(getWorkspace());
        } catch (_) {}
      },
      editor: editor,
    };
    /*
     * 勿在 return 前残留 console.*：生产压缩若去掉该调用，逗号表达式会变成
     * `return obj={...},,!0`（非法），导致 py2block.bundle.js SyntaxError。
     */
    return true;
  }

  function tryAttach() {
    var editor = getEditor();
    if (!editor) return false;
    // 等待 Blockly / 生成器就绪
    var B = getBlocklyApi();
    if (!B || !B.Blocks) return false;
    return attachToEditor(editor);
  }

  function boot() {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (tryAttach() || tries > 200) clearInterval(timer);
    }, 200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : this);
