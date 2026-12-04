/**
 * 共用：Arduino C/C++ 图文双向同步（积木 ↔ 源码）。
 * 镜像 py-block-bidirectional.js，使用 CppToBlocks，无 Skulpt。
 */
(function (global) {
  "use strict";

  var SYNC_FLAG = "__mixlyCppBlockBidirectionalSync";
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

  function isSyncEnabled() {
    try {
      if (typeof global.MixlyIsPyBlockSyncEnabled === "function") {
        return !!global.MixlyIsPyBlockSyncEnabled();
      }
    } catch (_) {}
    if (typeof global.__mixlyPyBlockSyncEnabled === "boolean") {
      return global.__mixlyPyBlockSyncEnabled;
    }
    try {
      var href = String((global.location && location.href) || "");
      if (/arduino_avr/i.test(href)) return true;
    } catch (_) {}
    return false;
  }

  function codeFileExt() {
    try {
      var href = String((global.location && location.href) || "");
      if (/\.cpp\b/i.test(href)) return ".cpp";
    } catch (_) {}
    return ".ino";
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
    var ext = codeFileExt();
    try {
      if (typeof page.diffEdits === "function") {
        page.diffEdits(src, ext);
        return true;
      }
    } catch (_) {}
    try {
      if (typeof page.setValue === "function") {
        page.setValue(src, ext);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function getArduinoGenerator(B) {
    try {
      if (B && B.Arduino) return B.Arduino;
    } catch (_) {}
    try {
      if (global.Blockly && Blockly.Arduino) return Blockly.Arduino;
    } catch (_) {}
    return null;
  }

  function getBlocksCode() {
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
        var Gen = getArduinoGenerator(B);
        if (B && ws && Gen && typeof Gen.workspaceToCode === "function") {
          raw = String(Gen.workspaceToCode(ws) || "");
        } else if (B && ws && B.generator && typeof B.generator.workspaceToCode === "function") {
          raw = String(B.generator.workspaceToCode(ws) || "");
        }
      } catch (_) {}
    }
    return raw;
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

  function isProcedureDefBlock(block) {
    if (!block) return false;
    var t = String(block.type || "");
    return t.indexOf("procedures_def") === 0;
  }

  function arrangeTopBlocks(ws) {
    if (!ws || typeof ws.getTopBlocks !== "function") return;
    try {
      var tops = ws.getTopBlocks(false) || [];
      var mains = [];
      var defs = [];
      for (var i = 0; i < tops.length; i++) {
        var b = tops[i];
        if (!b) continue;
        if (isProcedureDefBlock(b)) defs.push(b);
        else mains.push(b);
      }
      var pad = 20;
      var gap = 5;
      var y = pad;
      function moveTo(b, x, yy) {
        var xy = b.getRelativeToSurfaceXY ? b.getRelativeToSurfaceXY() : { x: 0, y: 0 };
        if (typeof b.moveBy === "function") b.moveBy(x - (xy.x || 0), yy - (xy.y || 0));
      }
      for (var mi = 0; mi < mains.length; mi++) {
        moveTo(mains[mi], pad, y);
        try {
          var hw = mains[mi].getHeightWidth && mains[mi].getHeightWidth();
          y += (hw && hw.height) || 64;
        } catch (_) {
          y += 64;
        }
        y += gap;
      }
      for (var di = 0; di < defs.length; di++) {
        moveTo(defs[di], pad, y);
        try {
          var hw2 = defs[di].getHeightWidth && defs[di].getHeightWidth();
          y += (hw2 && hw2.height) || 64;
        } catch (_) {
          y += 64;
        }
        y += gap;
      }
    } catch (e) {
      console.warn("[cpp-block-bidirectional] arrangeTopBlocks", e);
    }
  }

  function loadXml(xmlText) {
    var B = getBlocklyApi();
    var ws = getWorkspace();
    if (!B || !ws || !B.Xml) return false;
    var dom = textToDom(xmlText);
    if (!dom) return false;
    try {
      if (typeof ws.clear === "function") ws.clear();
      B.Xml.domToWorkspace(dom, ws);
      arrangeTopBlocks(ws);
      return true;
    } catch (e) {
      console.warn("[cpp-block-bidirectional] loadXml failed", e);
      return false;
    }
  }

  function normalizeCode(code) {
    return String(code || "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\t/g, "    ");
  }

  function codeToBlocks(cppCode) {
    if (!isSyncEnabled()) return false;
    var original = normalizeCode(cppCode);
    if (!original.trim()) {
      var ws = getWorkspace();
      if (ws && typeof ws.clear === "function") ws.clear();
      setCodeText("");
      return true;
    }
    if (typeof global.CppToBlocks !== "function") {
      console.warn("[cpp-block-bidirectional] CppToBlocks 未加载");
      return false;
    }
    try {
      if (global.cpp2block_config && typeof cpp2block_config.reset === "function") {
        cpp2block_config.reset();
      }
      var converter = new CppToBlocks();
      var result = converter.convertSource(original);
      if (result && result.error) {
        console.warn("[cpp-block-bidirectional] convertSource error", result.error);
      }
      var xml = result && result.xml ? result.xml : "";
      if (xml && loadXml(xml)) {
        try {
          blocksToCode();
        } catch (_) {
          setCodeText(original);
        }
        return true;
      }
    } catch (e) {
      console.warn("[cpp-block-bidirectional] convertSource failed", e);
    }
    try {
      if (original.trim() && loadXml(factoryXml(original))) {
        console.warn("[cpp-block-bidirectional] 回退为整段自定义块");
        return true;
      }
    } catch (_) {}
    return false;
  }

  function blocksToCode() {
    try {
      var ed = getEditor();
      if (ed && typeof ed.syncCodePanelFromBlocks === "function") {
        return ed.syncCodePanelFromBlocks(true);
      }
    } catch (_) {}
    return setCodeText(getBlocksCode());
  }

  function makeCpp2BlockEditor() {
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
          console.warn("[cpp-block-bidirectional] updateBlock", e);
        }
      },
      setBlocksFromCode: function (code) {
        this.fromCode = false;
        if (!isSyncEnabled()) return false;
        return codeToBlocks(code == null ? getCodeText() : code);
      },
      syncCodeFromBlocks: function () {
        return blocksToCode();
      },
    };
  }

  function attachToEditor(editor) {
    if (!editor || editor.__cpp2BlockBidirectionalAttached) return false;
    editor.__cpp2BlockBidirectionalAttached = true;
    var bridge = makeCpp2BlockEditor();
    editor.cpp2BlockEditor = bridge;
    editor.py2BlockEditor = bridge;

    try {
      if (editor.drag && typeof editor.drag.full === "function" && !editor.drag.__cpp2BlockFullWrapped) {
        var origFull = editor.drag.full.bind(editor.drag);
        editor.drag.full = function (state) {
          try {
            var Neg =
              global.Drag && Drag.Extend && Drag.Extend.NEGATIVE != null
                ? Drag.Extend.NEGATIVE
                : state;
            if (state === Neg || state === "NEGATIVE" || state === -1) {
              blocksToCode();
            }
          } catch (_) {}
          return origFull(state);
        };
        editor.drag.__cpp2BlockFullWrapped = true;
      }
    } catch (e) {
      console.warn("[cpp-block-bidirectional] wrap drag.full", e);
    }

    try {
      var root = editor.$dom || editor.el || document;
      if (root && root.addEventListener && !root.__cpp2BlockViewClick) {
        root.__cpp2BlockViewClick = true;
        root.addEventListener(
          "click",
          function (ev) {
            var t = ev.target && ev.target.closest ? ev.target.closest("[m-id]") : null;
            if (!t) return;
            var id = t.getAttribute("m-id");
            if (id === "code") {
              try {
                blocksToCode();
                if (isSyncEnabled() && editor.cpp2BlockEditor) {
                  editor.cpp2BlockEditor.fromCode = true;
                }
              } catch (_) {}
              return;
            }
            if (id === "mixture") {
              try {
                blocksToCode();
                if (
                  isSyncEnabled() &&
                  editor.cpp2BlockEditor &&
                  editor.cpp2BlockEditor.fromCode
                ) {
                  editor.cpp2BlockEditor.updateBlock();
                }
              } catch (_) {}
              return;
            }
            if (id === "block") {
              if (!isSyncEnabled()) return;
              try {
                if (editor.cpp2BlockEditor && editor.cpp2BlockEditor.fromCode) {
                  editor.cpp2BlockEditor.updateBlock();
                }
              } catch (_) {}
            }
          },
          true
        );
      }
    } catch (_) {}

    global.MixlyCppBlockSync = {
      isEnabled: isSyncEnabled,
      codeToBlocks: codeToBlocks,
      blocksToCode: blocksToCode,
      getCodeText: getCodeText,
      getBlocksCode: getBlocksCode,
      editor: editor,
    };
    if (isSyncEnabled()) {
      console.info("[cpp-block-bidirectional] 已启用 Arduino 图文双向同步");
    }
    return true;
  }

  function tryAttach() {
    var editor = getEditor();
    if (!editor) return false;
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
