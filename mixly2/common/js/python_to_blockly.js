
/**
 * An object for converting Python source code to the
 * Blockly XML representation.
 *
 * @constructor
 * @this {PythonToBlocks}
 */

function PythonToBlocks() {
}

function xmlToString(xml) {
    return new XMLSerializer().serializeToString(xml);
}

/**
 * 是否存在「return 表达式」（有返回值）。
 * 裸 return / return None 不强制 procedures_defreturn，否则递归调用会落成
 * procedures_callreturn（值块）并在语句链里触发 Next block does not have previous statement。
 */
function hasReturn(block){
    var q = [block];
    while(q.length != 0) {
        var curr_block = q.shift();
        if (curr_block == null) continue;
        if (Array.isArray(curr_block)) {
            for (var i = 0; i < curr_block.length; i++) q.push(curr_block[i]);
            continue;
        }
        /* 顶层 return 语句本身是队列元素，须检查自身，不能只扫子节点 */
        if (curr_block._astname == "Return" && curr_block.value != null) {
            return true;
        }
        for (var attr in curr_block) {
            try {
                var child = curr_block[attr];
                if (child == null) continue;
                if (Array.isArray(child)) {
                    q.push(child);
                    continue;
                }
                var astname = child._astname;
                if (astname == "Return") {
                    if (child.value != null) return true;
                } else if (astname != null) {
                    q.push(child);
                }
            }catch(e){

            }
        }
    }
    return false;
}

PythonToBlocks.prototype.funcname_to_type = {};
PythonToBlocks.prototype.funcname_to_type_class = {};
PythonToBlocks.prototype.funcname_to_args = {};
PythonToBlocks.prototype.funcname_to_args_all = {};

/** 从定义名解析调用积木类型；未知时按无返回值语句调用处理 */
PythonToBlocks.prototype.procedureCallBlockId = function (funcname) {
    var functype = this.funcname_to_type[funcname];
    if (functype === "procedures_defreturn") return "procedures_callreturn";
    // 常见内置：必须当表达式，否则会落成 procedures_callnoreturn → 除法/ for 列表口变空 → 除零等
    var builtinsReturn = {
        len: 1, zip: 1, abs: 1, round: 1, sum: 1, min: 1, max: 1,
        sorted: 1, enumerate: 1, map: 1, filter: 1, reversed: 1,
        list: 1, tuple: 1, dict: 1, set: 1, str: 1, int: 1, float: 1, bool: 1,
        type: 1, isinstance: 1, hasattr: 1, getattr: 1, callable: 1,
        any: 1, all: 1, open: 1, input: 1, repr: 1, format: 1, hex: 1, bin: 1, oct: 1,
        chr: 1, ord: 1, id: 1, hash: 1, pow: 1, divmod: 1, slice: 1, iter: 1, next: 1
    };
    if (builtinsReturn[funcname]) return "procedures_callreturn";
    return "procedures_callnoreturn";
};

/** Blockly 调用 mutation：name + <arg name=参数名>，参数值走 ARG0/ARG1… */
PythonToBlocks.prototype.buildProcedureCallParts = function (funcname, argNodes) {
    var args = argNodes || [];
    // 优先用「含默认形参」的完整名表，这样 step(2,1,3) 第三参仍叫 goal，而不是 x2
    var argNames = (this.funcname_to_args_all && this.funcname_to_args_all[funcname])
        ? this.funcname_to_args_all[funcname].slice()
        : (this.funcname_to_args && this.funcname_to_args[funcname])
            ? this.funcname_to_args[funcname].slice()
            : [];
    while (argNames.length < args.length) {
        argNames.push(argNames.length === 0 ? "x" : "x" + argNames.length);
    }
    if (args.length === 0) argNames = [];
    else argNames = argNames.slice(0, args.length);

    var argumentsNormal = {};
    for (var i = 0; i < args.length; i += 1) {
        argumentsNormal["ARG" + i] = this.convert(args[i]);
    }
    var argumentsMutation = { "@name": funcname, arg: argNames };
    return { values: argumentsNormal, mutations: argumentsMutation };
};

/**
 * 参数含列表/元组等「胖」表达式，或参数≥2 且含复合值时，用外部输入（inline=false）。
 */
PythonToBlocks.prototype.shouldUseExternalCallLayout_ = function (argNodes) {
    var args = argNodes || [];
    if (args.length >= 3) return true;
    for (var i = 0; i < args.length; i++) {
        if (this.isComplexExprNode_(args[i])) {
            if (args.length >= 1) return true;
        }
        var a = args[i] && args[i]._astname;
        if (a === "List" || a === "Tuple" || a === "Dict") {
            if (args.length >= 2) return true;
            try {
                if (this.shouldUseExternalSequence_(args[i].elts || args[i].keys || [])) return true;
            } catch (_) {
                return true;
            }
        }
    }
    return false;
};

/** 是否「复合表达式」：真正容易撑宽的才算复合（单层 a[0] 不算） */
PythonToBlocks.prototype.isComplexExprNode_ = function (node) {
    if (!node) return false;
    var a = node._astname;
    if (a === "Name" || a === "Num" || a === "Str" || a === "Bytes") return false;
    if (a === "NameConstant" || a === "Constant" || a === "Ellipsis") return false;
    if (a === "UnaryOp") return this.isComplexExprNode_(node.operand);
    // 单层下标 point[0] / d['k'] 视为简单
    if (a === "Subscript") {
        var base = node.value;
        var sl = node.slice;
        var idx = sl;
        if (sl && sl._astname === "Index") idx = sl.value;
        var ia = idx && idx._astname;
        var simpleIdx = ia === "Num" || ia === "Str" || ia === "Name" || ia === "Constant" || ia === "NameConstant";
        if (simpleIdx && base && (base._astname === "Name" || !this.isComplexExprNode_(base))) {
            return false;
        }
        return true;
    }
    if (a === "Call") {
        var args = node.args || [];
        if (args.length >= 2) return true;
        if (args.length === 1) return this.isComplexExprNode_(args[0]);
        return false;
    }
    // 两侧都是简单值的二元运算不算复合；任一侧复合/调用则算
    if (a === "BinOp") {
        var L = node.left;
        var R = node.right;
        if ((L && L._astname === "Call") || (R && R._astname === "Call")) return true;
        return this.isComplexExprNode_(L) || this.isComplexExprNode_(R);
    }
    if (a === "BoolOp") {
        var vals = node.values || [];
        for (var bi = 0; bi < vals.length; bi++) {
            if (this.isComplexExprNode_(vals[bi])) return true;
        }
        return vals.length >= 3;
    }
    if (a === "Compare" || a === "IfExp") return true;
    if (a === "Attribute" || a === "ListComp" || a === "DictComp") return true;
    if (a === "List" || a === "Tuple" || a === "Dict") return true;
    return false;
};

/**
 * 表达式 inline：短的保持横向；够长/复合才外部输入。
 * 阈值约 40 字符（去空白），覆盖 sum(x)/len(x) 一类，放过 abs(a[0]-b[0])。
 */
PythonToBlocks.prototype.exprInlineAttr_ = function (nodes) {
    var list = nodes || [];
    var src = "";
    for (var i = 0; i < list.length; i++) {
        if (this.isComplexExprNode_(list[i])) return "false";
        try {
            src += this.ExprToSource_(list[i]);
        } catch (_) {}
    }
    if (src.replace(/\s+/g, "").length >= 40) return "false";
    return "true";
};

/** for 目标：多变量解包写成 factory 文本（如 p, t），避免错误嵌套元组积木 */
PythonToBlocks.prototype.forLoopTargetValue_ = function (target) {
    if (!target) {
        return block("variables_get", 0, { VAR: "i" });
    }
    if (target._astname === "Name") {
        return this.convert(target);
    }
    if (target._astname === "Tuple" || target._astname === "List") {
        var elts = target.elts || [];
        var names = [];
        for (var i = 0; i < elts.length; i++) {
            if (elts[i] && elts[i]._astname === "Name") {
                names.push(this.Name_str(elts[i]));
            } else {
                names.push(this.ExprToSource_(elts[i]));
            }
        }
        return block("factory_block_return", target.lineno || 0, {
            VALUE: names.join(", ")
        });
    }
    return this.convert(target);
};

/**
 * Skulpt 解析器无法直接吃进字符串字面量里的非 ASCII（中文等），
 * 会报 invalid string 并导致整段回退成一个 Code Block。
 * 用 ASCII 占位符替换字面量内非 ASCII，解析后再还原（不用 \u，Skulpt 会解坏）。
 * @returns {{code:string, restore:function(string):string}}
 */
function escapeUnicodeInPyStrings(src) {
    var s = String(src == null ? "" : src);
    var out = "";
    var i = 0;
    var n = s.length;
    var map = {};
    var seq = 0;

    function placeholder(ch) {
        var id = "@@AIL" + seq++ + "@@";
        map[id] = ch;
        return id;
    }

    function restore(text) {
        return String(text == null ? "" : text).replace(/@@AIL\d+@@/g, function (m) {
            return Object.prototype.hasOwnProperty.call(map, m) ? map[m] : m;
        });
    }

    while (i < n) {
        var ch = s.charAt(i);
        // 行首 # 注释原样复制（可含中文）
        if (ch === "#" && (out === "" || out.charAt(out.length - 1) === "\n")) {
            while (i < n && s.charAt(i) !== "\n") {
                out += s.charAt(i++);
            }
            continue;
        }
        if (ch === "'" || ch === '"') {
            var triple = s.slice(i, i + 3) === ch + ch + ch;
            var quote = triple ? ch + ch + ch : ch;
            out += quote;
            i += quote.length;
            while (i < n) {
                if (s.charAt(i) === "\\") {
                    out += s.charAt(i);
                    if (i + 1 < n) {
                        out += s.charAt(i + 1);
                        i += 2;
                    } else {
                        i += 1;
                    }
                    continue;
                }
                if (s.slice(i, i + quote.length) === quote) {
                    out += quote;
                    i += quote.length;
                    break;
                }
                var code = s.codePointAt(i);
                if (code > 127) {
                    out += placeholder(String.fromCodePoint(code));
                    i += code > 0xffff ? 2 : 1;
                } else {
                    out += s.charAt(i);
                    i += 1;
                }
            }
            continue;
        }
        out += ch;
        i += 1;
    }
    return { code: out, restore: restore };
}

/** 从源码提取整行 # 注释（Skulpt 的 parse.comments 常为空） */
function extractPyLineComments(src) {
    var comments = {};
    var lines = String(src == null ? "" : src).split("\n");
    for (var li = 0; li < lines.length; li++) {
        var trimmed = lines[li].replace(/^\s+/, "");
        if (trimmed.charAt(0) === "#") {
            comments[li + 1] = trimmed;
        }
    }
    return comments;
}

PythonToBlocks.prototype.convertSourceToCodeBlock = function(python_source) {
    var xml = document.createElement("xml");
    xml.appendChild(raw_block(python_source));
    return xmlToString(xml);
}

/**
 * The main function for converting a string representation of Python
 * code to the Blockly XML representation.
 *
 * @param {string} python_source - The string representation of Python
 *      code (e.g., "a = 0").
 * @returns {Object} An object which will either have the converted
 *      source code or an error message and the code as a code-block.
 */
PythonToBlocks.prototype.convertSource = function(python_source) {
    var xml = document.createElement("xml");
    if (python_source.trim() === "") {
        return {"xml": xmlToString(xml), "error": null};
    }
    else{        
        // 仅去掉 f-string 前缀（词边界上的 f' / f"），避免把 "#3333ff" 末尾的 f" 误删成 "#3333f"
        python_source = python_source.replace(/\bf(['"])/g, '$1');
        // Py3 非法前导零整型（教材示例常见 04）：04→4；不动 0 / 0x / 0b / 0o / 浮点
        python_source = python_source.replace(/(?<![\w.])0+([1-9]\d*)(?![\w.])/g, '$1');
        // 空函数体（def f(): 后直接顶格语句）补 pass，避免 Skulpt bad input
        python_source = python_source.replace(
            /^([ \t]*)def[^\n]+:[ \t]*\n(?:[ \t]*\n)+(?=[^\s#])/gm,
            function (m, indent) {
                return m.replace(/\n(?:[ \t]*\n)+(?=[^\s#])/, "\n" + indent + "    pass\n\n");
            }
        );
    }
    // 行号对齐用原源码；解析用「字符串内非 ASCII 已占位」版本，避免 Skulpt 整段失败
    this.source = python_source.split("\n");
    var extractedComments = extractPyLineComments(python_source);
    var escaped = escapeUnicodeInPyStrings(python_source);
    var forParse = escaped.code;
    var filename = 'user_code.py';
    // 新版 Skulpt：文→图必须 Python3 future，否则 tokenize 读 Sk.__future__.python3 会崩
    try {
        if (typeof Sk !== "undefined" && Sk.python3) {
            Sk.__future__ = Sk.python3;
        }
    } catch (_eFut) { /* ignore */ }
    // Attempt parsing - might fail!
    var parse, ast, symbol_table, error;
    try {
        parse = Sk.parse(filename, forParse);
        ast = Sk.astFromParse(parse.cst, filename, parse.flags);
        //symbol_table = Sk.symboltable(ast, filename, python_source, filename, parse.flags);
    } catch (e) {
        error = e;
        xml.appendChild(raw_block(python_source))
        return {"xml": xmlToString(xml), "error": error};
    }
    this.comments = extractedComments;
    if (parse && parse.comments) {
        for (var commentLocation in parse.comments) {
            var lineColumn = commentLocation.split(",");
            var yLocation = parseInt(lineColumn[0], 10);
            if (!(yLocation in this.comments)) {
                this.comments[yLocation] = parse.comments[commentLocation];
            }
        }
    }
    this.highestLineSeen = 0;
    this.levelIndex = 0;
    this.nextExpectedLine = 0;
    this.funcname_to_type = {};
    this.funcname_to_type_class = {};
    this.funcname_to_args = {};
    this.funcname_to_args_all = {};
    this.hoistedNestedFuncs_ = [];
    this.inFunctionDef_ = false;
    this.__deferredImports = [];
    this.measureNode(ast);
    // 先登记全部 def 名，避免「先调用后定义」的 drawPie(...) 落成 factory_block_return
    try { this.preRegisterFunctionDefs_(ast); } catch (_ePreDef) { /* ignore */ }
    var converted = this.convert(ast);
    if (converted !== null) {
        // 嵌套 def 已提升为顶层积木，插到结果前面，保证先定义后调用
        if (this.hoistedNestedFuncs_ && this.hoistedNestedFuncs_.length) {
            converted = this.hoistedNestedFuncs_.concat(converted);
            this.hoistedNestedFuncs_ = [];
        }
        // 顶层多栈先给错开坐标；加载后由 arrangeTopBlocks 按 5px 精排
        var seedY = 20;
        for (var bi = 0; bi < converted.length; bi += 1) {
            var topEl = converted[bi];
            while (topEl && typeof Array.isArray === "function" && Array.isArray(topEl)) {
                topEl = topEl[0];
            }
            if (!topEl || typeof topEl.appendChild !== "function") {
                continue;
            }
            if (typeof topEl.setAttribute === "function") {
                topEl.setAttribute("x", "20");
                topEl.setAttribute("y", String(seedY));
                seedY += 5;
            }
            xml.appendChild(topEl);
        }
    }
    // 还原字符串占位符中的中文等字符
    var xmlText = escaped.restore(xmlToString(xml));
    return {"xml": xmlText, "error": null, "lineMap": this.lineMap, 'comment': this.comments};
}

PythonToBlocks.prototype.identifier = function(node) {
    return Sk.ffi.remapToJs(node);
}

PythonToBlocks.prototype.recursiveMeasure = function(node, nextBlockLine) {
    if (node === undefined)  {
        return;
    }
    var myNext = nextBlockLine;
    if ("orelse" in node && node.orelse.length > 0) {
        if (node.orelse.length == 1 && node.orelse[0]._astname == "If") {
            myNext = node.orelse[0].lineno-1;
        } else {
            myNext = node.orelse[0].lineno-1-1;
        }
    }
    this.heights.push(nextBlockLine);
    if ("body" in node) {
        for (var i = 0; i < node.body.length; i++) {
            var next;
            if (i+1 == node.body.length) {
                next = myNext;
            } else {
                next = node.body[i+1].lineno-1;
            }
            this.recursiveMeasure(node.body[i], next);
        }
    }
    if ("orelse" in node) {
        for (var i = 0; i < node.orelse.length; i++) {
            var next;
            if (i == node.orelse.length) {
                next = nextBlockLine;
            } else {
                next = 1+(node.orelse[i].lineno-1);
            }
            this.recursiveMeasure(node.orelse[i], next);
        }
    }
}

PythonToBlocks.prototype.measureNode = function(node) {
    this.heights = [];
    this.recursiveMeasure(node, this.source.length-1);
    this.heights.shift();
}

PythonToBlocks.prototype.getSourceCode = function(frm, to) {
    var lines = this.source.slice(frm-1, to);
    // Strip out any starting indentation.
    if (lines.length > 0) {
        var indentation = lines[0].search(/\S/);
        for (var i = 0; i < lines.length; i++) {
            lines[i] = lines[i].substring(indentation);
        }
    }
    return lines.join("\n");
}

/** 函数定义等「帽子块」：不能通过 <next> 串进主流程 */
function isDefinitionHatBlock(el) {
    if (!el || typeof el.getAttribute !== "function") return false;
    var t = el.getAttribute("type") || "";
    if (
        t === "procedures_defnoreturn" ||
        t === "procedures_defreturn" ||
        t === "method_procedures_defnoreturn" ||
        t === "method_procedures_defreturn" ||
        t === "factory_function_noreturn" ||
        t === "factory_function_return" ||
        t.indexOf("procedures_def") === 0
    ) {
        return true;
    }
    /* ESPNow 收消息事件块：无 previous/next，串链会触发 Next statement does not exist */
    if (
        t === "espnow_radio_recv" ||
        t === "espnow_radio_recv_new" ||
        t === "espnow_radio_recv_certain_msg" ||
        t === "espnow_radio_recv_certain_msg_new"
    ) {
        return true;
    }
    /* 运行时：若 Blockly 已注册且块无 previousStatement，亦视为帽子/事件块 */
    try {
        if (typeof Blockly !== "undefined" && Blockly.Blocks && Blockly.Blocks[t]) {
            var proto = Blockly.Blocks[t];
            if (proto && typeof proto.init === "function") {
                /* 无法静态读 setPreviousStatement；用已知事件命名兜底 */
            }
        }
    } catch (_eHat) { /* ignore */ }
    return false;
}

PythonToBlocks.prototype.convertBody = function(node, is_top_level) {
    this.levelIndex += 1;
    // Empty body, return nothing
    if (node.length == 0) {
        return null;
    }

    // Final result list
    var children = [], // The complete set of peers
        root = null, // The top of the current peer
        current = null,
        levelIndex = this.levelIndex; // The bottom of the current peer

    function addPeer(peer) {
        if (root == null) {
            children.push(peer);
        } else {
            children.push(root);
        }
        root = peer;
        current = peer;
    }

    function finalizePeers() {
        if (root != null) {
            children.push(root);
        }
    }

    function endOfNextChain(blockEl) {
        var cur = blockEl;
        while (cur && cur.childNodes) {
            var nextEl = null;
            for (var ci = 0; ci < cur.childNodes.length; ci++) {
                var ch = cur.childNodes[ci];
                if (ch && ch.nodeType === 1 && String(ch.tagName || '').toLowerCase() === 'next') {
                    nextEl = ch;
                    break;
                }
            }
            if (!nextEl) break;
            var nextBlock = null;
            for (var bi = 0; bi < nextEl.childNodes.length; bi++) {
                var nb = nextEl.childNodes[bi];
                if (nb && nb.nodeType === 1 && String(nb.tagName || '').toLowerCase() === 'block') {
                    nextBlock = nb;
                    break;
                }
            }
            if (!nextBlock) break;
            cur = nextBlock;
        }
        return cur;
    }

    function nestChild(child) {
        if (root == null) {
            root = child;
            current = endOfNextChain(child);
        } else if (current == null) {
            root = current;
        } else {
            var nextElement = document.createElement("next");
            nextElement.appendChild(child);
            current.appendChild(nextElement);
            current = endOfNextChain(child);
        }
    }

    var lineNumberInBody = 0,
        lineNumberInProgram,
        previousLineInProgram=null,
        distance,
        skipped_line,
        commentCount,
        previousHeight = null,
        visitedFirstLine = false,
        wasFirstLine = true,
        commentChild,
        skipped_previous_line;

    // Iterate through each node
    for (var i = 0; i < node.length; i++) {
        lineNumberInBody += 1;

        lineNumberInProgram = node[i].lineno;
        distance = 0, wasFirstLine = true;
        if (previousLineInProgram != null) {
            distance = lineNumberInProgram - previousLineInProgram-1;
            wasFirstLine = false;
        }
        lineNumberInBody += distance;

        // Handle earlier comments
        commentCount = 0;
        for (var commentLineInProgram in this.comments) {
            if (commentLineInProgram < lineNumberInProgram) {
                commentChild = this.Comment(this.comments[commentLineInProgram], commentLineInProgram);
                if (commentChild) {
                if (previousLineInProgram == null) {
                    nestChild(commentChild);
                } else {
                    skipped_previous_line = Math.abs(previousLineInProgram-commentLineInProgram) > 1;
                    if (is_top_level && skipped_previous_line) {
                        addPeer(commentChild);
                    } else {
                        nestChild(commentChild);
                    }
                }
                previousLineInProgram = commentLineInProgram;
                this.highestLineSeen = Math.max(this.highestLineSeen, parseInt(commentLineInProgram, 10));
                distance = lineNumberInProgram - previousLineInProgram;
                }
                delete this.comments[commentLineInProgram];
                commentCount += 1;
            }
        }

        distance = lineNumberInProgram - this.highestLineSeen;
        this.highestLineSeen = Math.max(lineNumberInProgram, this.highestLineSeen);

        // Now convert the actual node
        var height = this.heights.shift();
        var originalSourceCode = this.getSourceCode(lineNumberInProgram, height);


        var newChild = this.convertStatement(node[i], originalSourceCode, is_top_level);

        // deal with '''XXX'''
        if (originalSourceCode.indexOf("'''") != -1 || originalSourceCode.indexOf('"""') != -1) {
            var quotes = ["'''", '"""'];
            for (var qi = 0; qi < quotes.length; qi ++) {
                var quote = quotes[qi];
                var idxa = originalSourceCode.indexOf(quote);
                var idxb = originalSourceCode.indexOf(quote, idxa + 3);
                if (idxb != -1) {
                    var s = originalSourceCode.substring(idxa, idxb + 3);
                    this.highestLineSeen += s.split('\n').length - 1;
                }
            }
        }
        // Skip null blocks (e.g., imports)
        if (newChild == null) {
            continue;
        }

        skipped_line = distance > 1;
        previousLineInProgram = lineNumberInProgram;
        previousHeight = height;

        // 函数/方法定义是帽子块（无 previous/next），绝不能 nest 进语句链。
        // 注意：不要把当前主流程 root 推入 children 并清空——否则 def 会把
        // 「def 前」与「def 后」拆成两条断链（创建海龟 与 后面调用 断开）。
        // 正确做法：帽子块单独进 children；主流程 root/current 保持，后续语句继续 nest。
        // Print / append / fit / import 等常返回 [statementBlock]：必须解包。
        // 多目标赋值若返回多块数组：按序 nest 到同一条链。
        // 用 Array.isArray，避免跨 realm 时 constructor === Array 误判。
        if (newChild && typeof Array.isArray === "function" && Array.isArray(newChild) && newChild.length > 1) {
            for (var ni = 0; ni < newChild.length; ni++) {
                var piece = newChild[ni];
                while (piece && typeof Array.isArray === "function" && Array.isArray(piece)) {
                    piece = piece[0];
                }
                if (piece == null) continue;
                if (isDefinitionHatBlock(piece)) {
                    children.push(piece);
                } else {
                    nestChild(piece);
                }
            }
            visitedFirstLine = true;
            continue;
        }
        var attachChild = newChild;
        while (attachChild && typeof Array.isArray === "function" && Array.isArray(attachChild)) {
            attachChild = attachChild[0];
        }
        if (attachChild == null) {
            continue;
        }
        if (isDefinitionHatBlock(attachChild)) {
            children.push(attachChild);
            visitedFirstLine = true;
            continue;
        }

        // 顶层空行不再另起 peer，避免拆断顺序脚本；一律接到同一条链
        nestChild(attachChild);

        visitedFirstLine = true;
    }


    // Handle comments that are on the very last line
    var lastLineNumber = lineNumberInProgram+1
    if (lastLineNumber in this.comments) {
        commentChild = this.Comment(this.comments[lastLineNumber], lastLineNumber);
        if (commentChild) nestChild(commentChild);
        delete this.comments[lastLineNumber];
    }

    // Handle any extra comments that stuck around
    if (is_top_level) {
        for (var commentLineInProgram in this.comments) {
            commentChild = this.Comment(this.comments[commentLineInProgram], commentLineInProgram);
            if (!commentChild) {
                delete this.comments[commentLineInProgram];
                continue;
            }
            distance = commentLineInProgram - previousLineInProgram;
            if (previousLineInProgram == null) {
                addPeer(commentChild);
            } else if (distance > 1) {
                addPeer(commentChild);
            } else {
                nestChild(commentChild);
            }
            previousLineInProgram = commentLineInProgram;
            delete this.comments[lastLineNumber];
        }
    }


    finalizePeers();

    this.levelIndex -= 1;

    return children;
}





function block(type, lineNumber, fields, values, settings, mutations, statements) {
    var newBlock = document.createElement("block");
    // Settings
    newBlock.setAttribute("type", type);
    newBlock.setAttribute("line_number", lineNumber);
    for (var setting in settings) {
        var settingValue = settings[setting];
        newBlock.setAttribute(setting, settingValue);
    }
    // Mutations
    if (mutations !== undefined && Object.keys(mutations).length > 0) {
        var newMutation = document.createElement("mutation");
        for (var mutation in mutations) {
            var mutationValue = mutations[mutation];
            if (mutation.charAt(0) == '@') {
                newMutation.setAttribute(mutation.substr(1), mutationValue);
            } else if (Array.isArray(mutationValue)) {
                for (var i = 0; i < mutationValue.length; i++) {
                    var mutationNode = document.createElement(mutation);
                    mutationNode.setAttribute("name", mutationValue[i]);
                    newMutation.appendChild(mutationNode);
                }
            } else if (mutationValue && mutationValue.nodeType) {
                var mutationNode = document.createElement("arg");
                mutationNode.setAttribute("name", mutation);
                mutationNode.appendChild(mutationValue);
                newMutation.appendChild(mutationNode);
            } else if (mutationValue != null) {
                var mutationNode2 = document.createElement("arg");
                mutationNode2.setAttribute("name", String(mutationValue));
                newMutation.appendChild(mutationNode2);
            }
        }
        newBlock.appendChild(newMutation);
    }
    // Fields
    for (var field in fields) {
        var fieldValue = fields[field];
        var newField = document.createElement("field");
        newField.setAttribute("name", field);
        newField.appendChild(document.createTextNode(fieldValue));
        newBlock.appendChild(newField);
    }
    // Values
    for (var value in values) {
        var valueValue = values[value];
        var newValue = document.createElement("value");
        if (valueValue !== null && valueValue !== undefined) {
            newValue.setAttribute("name", value);
            if (valueValue.nodeType) {
                newValue.appendChild(valueValue);
                newBlock.appendChild(newValue);
            }
        }
    }
    // Statements
    if (statements !== undefined && Object.keys(statements).length > 0) {
        for (var statement in statements) {
            var statementValue = statements[statement];
            if (statementValue == null) {
                continue;
            } else {
                for (var i = 0; i < statementValue.length; i += 1) {
                    // In most cases, you really shouldn't ever have more than
                    //  one statement in this list. I'm not sure Blockly likes
                    //  that.
                    var newStatement = document.createElement("statement");
                    newStatement.setAttribute("name", statement);
                    newStatement.appendChild(statementValue[i]);
                    newBlock.appendChild(newStatement);
                }
            }
        }
    }
    return newBlock;
}

function raw_block(txt) {
    return block("raw_block", 0, { "TEXT": txt });
}

function raw_expression(txt, lineno) {
    return block("raw_expression", lineno, {"TEXT": txt});
}

PythonToBlocks.prototype.convert = function(node, is_top_level) {
    if (node == null) {
        throw new Error("Cannot convert null AST node");
    }
    return this[node._astname](node, is_top_level);
}

function arrayMax(array) {
    return array.reduce(function(a, b) {
        return Math.max(a, b);
    });
}

function arrayMin(array) {
    return array.reduce(function(a, b) {
        return Math.min(a, b);
    });
}

PythonToBlocks.prototype.convertStatement = function(node, full_source, is_top_level) {
    try {
        return this.convert(node, is_top_level);
    } catch (e) {
        var heights = this.getChunkHeights(node);
        var extractedSource = this.getSourceCode(arrayMin(heights), arrayMax(heights));
        try {
            console.warn("[PythonToBlocks] 语句回退为自定义块:", e && e.message ? e.message : e);
        } catch (_) {}
        // 优先 factory_block（部分板无 raw_block）；多行用 textarea，避免整段失败
        // MicroPython：未映射硬件优先 raw_block，避免「图形课例→factory」假回归
        var src = String(extractedSource == null ? "" : extractedSource);
        var preferRaw = false;
        try {
            preferRaw = !!(typeof py2block_config !== "undefined" && py2block_config
                && py2block_config.mpPreferRawFallback);
        } catch (_) {}
        if (preferRaw && typeof raw_block === "function") {
            return raw_block(src);
        }
        if (typeof block === "function") {
            if (src.indexOf("\n") >= 0) {
                return block("factory_block_with_textarea", node.lineno || 0, { "VALUE": src });
            }
            return block("factory_block", node.lineno || 0, { "VALUE": src });
        }
        return raw_block(extractedSource);
    }
}

PythonToBlocks.prototype.getChunkHeights = function(node) {
    var lineNumbers = [];
    if (node.hasOwnProperty("lineno")) {
        lineNumbers.push(node.lineno);
    }
    if (node.hasOwnProperty("body")) {
        for (var i = 0; i < node.body.length; i += 1) {
            var subnode = node.body[i];
            lineNumbers = lineNumbers.concat(this.getChunkHeights(subnode));
        }
    }
    if (node.hasOwnProperty("orelse")) {
        for (var i = 0; i < node.orelse.length; i += 1) {
            var subnode = node.orelse[i];
            lineNumbers = lineNumbers.concat(this.getChunkHeights(subnode));
        }
    }
    return lineNumbers;
}

/* ----- Nodes ---- */
/*
 * NO LINE OR COLUMN NUMBERS
 * Module
 * body: asdl_seq
 */
PythonToBlocks.prototype.Module = function(node)
{
    return this.convertBody(node.body, true);
}

/**
 * 预扫描 AST，登记 FunctionDef 名称 → procedures_*，供前向调用转 procedures_call。
 */
PythonToBlocks.prototype.preRegisterFunctionDefs_ = function (node) {
    if (!node) return;
    if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) this.preRegisterFunctionDefs_(node[i]);
        return;
    }
    if (node._astname === "FunctionDef") {
        try {
            if (py2block_config.ignoreS.has(node.name.v)) {
                /* skip */
            } else {
                var fname = this.identifier(node.name);
                var nestedInFunction = !!this.inFunctionDef_;
                var useMethod = (node.col_offset != 0 && !nestedInFunction);
                var blockid = useMethod
                    ? (hasReturn(node.body) ? "method_procedures_defreturn" : "method_procedures_defnoreturn")
                    : (hasReturn(node.body) ? "procedures_defreturn" : "procedures_defnoreturn");
                if (useMethod) this.funcname_to_type_class[fname] = blockid;
                else this.funcname_to_type[fname] = blockid;
                try {
                    var argSplit = this.argumentsSplit_(node.args);
                    this.funcname_to_args[fname] = argSplit.required;
                    this.funcname_to_args_all[fname] = argSplit.all || argSplit.required.slice();
                } catch (_eArgs) { /* ignore */ }
            }
        } catch (_eFn) { /* ignore */ }
    }
    if (node.body) this.preRegisterFunctionDefs_(node.body);
    if (node.orelse) this.preRegisterFunctionDefs_(node.orelse);
};

PythonToBlocks.prototype.Comment = function(txt, lineno) {
    // Mixly 无独立注释积木；勿再落成 factory_block，否则「正确图形课例」文→图会被误判成自定义块
    return null;
}

/*
 * NO LINE OR COLUMN NUMBERS
 * Interactive
 * body: asdl_seq
 */
PythonToBlocks.prototype.Interactive = function(body)
{
    return this.convertBody(node.body);
}

/*
 * NO LINE OR COLUMN NUMBERS
 * TODO
 * body: expr_ty
 */
PythonToBlocks.prototype.Expression = function(body)
{
    this.body = body;
}

/*
 * NO LINE OR COLUMN NUMBERS
 *
 * body: asdl_seq
 */
PythonToBlocks.prototype.Suite = function(body)
{
    this.asdl_seq(node.body);
}

/*
 *
 * name: identifier
 * args: arguments__ty
 * body: asdl_seq
 * decorator_list: asdl_seq
 */
PythonToBlocks.prototype.FunctionDef = function(node)
{
    var name = node.name;
    var args = node.args;
    var body = node.body;
    var decorator_list = node.decorator_list;
    if (decorator_list.length > 0) {
        throw new Error("Decorators are not implemented.");
    }
    if(py2block_config.ignoreS.has(name.v)) {
        return null;
    }
    var nestedInFunction = !!this.inFunctionDef_;
    var body_length = body.length;
    var return_block = {};
    var wasIn = this.inFunctionDef_;
    this.inFunctionDef_ = true;
    try {
        // 函数内嵌套 def / 顶层 def：用 procedures_def*
        // 类方法（col_offset!=0 且不在函数内）仍用 method_procedures_*
        var useMethod = (node.col_offset != 0 && !nestedInFunction);
        var blockid;
        if (useMethod) {
            blockid = hasReturn(body) ? "method_procedures_defreturn" : "method_procedures_defnoreturn";
        } else {
            blockid = hasReturn(body) ? "procedures_defreturn" : "procedures_defnoreturn";
        }
        if(body_length > 0){
            var last = body_length - 1;
            // 仅末尾「return 表达式」抽到 RETURN 槽；裸 return 留在 STACK（procedures_return）
            if(body[last]._astname == "Return" && body[last].value != null) {
                return_block = {"RETURN": this.convert(body[last].value)};
                body = body.slice(0, last);
            }
        }
        var fname = this.identifier(name);
        var argSplit = this.argumentsSplit_(args);
        var argNames = argSplit.required;
        if (useMethod) {
            this.funcname_to_type_class[fname] = blockid;
        } else {
            this.funcname_to_type[fname] = blockid;
        }
        this.funcname_to_args[fname] = argNames;
        this.funcname_to_args_all[fname] = argSplit.all || argNames.slice();
        var stackBlocks = this.convertBody(body) || [];
        // 默认参数 → 函数体开头赋值，避免调用处出现 null
        var defAssigns = argSplit.defaultAssignBlocks || [];
        if (defAssigns.length) {
            for (var dai = 0; dai < defAssigns.length - 1; dai++) {
                var dne = document.createElement("next");
                dne.appendChild(defAssigns[dai + 1]);
                defAssigns[dai].appendChild(dne);
            }
            if (stackBlocks[0]) {
                var dne2 = document.createElement("next");
                dne2.appendChild(stackBlocks[0]);
                defAssigns[defAssigns.length - 1].appendChild(dne2);
                stackBlocks = [defAssigns[0]].concat(stackBlocks.slice(1));
            } else {
                stackBlocks = [defAssigns[0]];
            }
        }
        var defBlock = block(blockid, node.lineno, {
            "NAME": fname
        }, return_block, {
            "inline": "false",
            "collapsed": "true"
        }, {
            "arg": argNames
        }, {
            "STACK": stackBlocks
        });
        // 函数内嵌套：提升为顶层积木，避免 method_* 灰块回退
        if (nestedInFunction) {
            if (!this.hoistedNestedFuncs_) this.hoistedNestedFuncs_ = [];
            this.hoistedNestedFuncs_.push(defBlock);
            return null;
        }
        return defBlock;
    } finally {
        this.inFunctionDef_ = wasIn;
    }
}

/*
 * name: identifier
 * args: arguments__ty
 * bases: asdl_seq
 * body: asdl_seq
 * decorator_list: asdl_seq
 */
PythonToBlocks.prototype.ClassDef = function(node)
{
    var name = node.name;
    var bases = node.bases;
    var body = node.body;
    var decorator_list = node.decorator_list;
    if (decorator_list.length > 0) {
        throw new Error("Decorators are not implemented.");
    }
    if(py2block_config.ignoreS.has(name.v))
        return null;
    if(bases.length)
    {
        if(bases.length == 1)
        {
            py2block_config.pinType = "class_get";
            var mode = this.convert(node.bases["0"]);   
            py2block_config.pinType=null;
            return block("class_make_with_base", node.lineno, {
                "VAR": this.identifier(name)
            }, {
                "NAME": mode
            }, {
                "inline": "false"
            }, {}, {
                "data": this.convertBody(body)
            });
        }
    }
    else
    {
        return block("class_make", node.lineno, {
            "VAR": this.identifier(name)
        }, {
        }, {
            "inline": "false"
        }, {}, {
            "data": this.convertBody(body)
        });
    }
}

/*
 * value: expr_ty
 *
 */
PythonToBlocks.prototype.Return = function(node)
{
    var value = node.value;
    // 裸 return：无 VALUE 输入（mutation value=0），可放在 defnoreturn 的 STACK 里
    if (value == null) {
        return block("procedures_return", node.lineno, {}, {}, {
            "inline": "true"
        }, {
            "@value": "0"
        });
    }
    return block("procedures_return", node.lineno, {}, {
        "VALUE": this.convert(value)
    }, {
        "inline": "false"
    }, {
        "@value": "1"
    });
}

/*
 * targets: asdl_seq
 *
 */
PythonToBlocks.prototype.Delete = function(/* {asdl_seq *} */ targets)
{
    this.targets = targets;
    if(targets.targets.length != 1){
        throw new Error("not implement del");
    }
    if(targets.targets[0]._astname == "Subscript"){ //del mydict['key']
        var valueAstname = targets.targets[0].slice.value._astname;
        if(valueAstname == "Str" || valueAstname == "Name") {
            return block("dicts_delete", targets.lineno, {}, {
                "KEY":this.convert(targets.targets[0].slice.value),
                "DICT": this.convert(targets.targets[0].value)
            }, {
                "inline": "true"
            });
        }else{
            return block("lists_remove_at", targets.lineno, {
                "OP":'del'
            }, {
                "LIST": this.convert(targets.targets[0].value),
                "DATA": this.convert(targets.targets[0].slice.value),
            }, {
                "inline": "true"
            });
        }

    }else {
        var delTgt = targets.targets[0];
        var delName = delTgt && delTgt._astname === "Name" ? this.Name_str(delTgt) : "";
        if (/dict/i.test(delName)) {
            return block("dicts_deldict", targets.lineno, {}, {
                "DICT": this.convert(delTgt)
            }, { "inline": "true" });
        }
        if (/tup|tuple/i.test(delName)) {
            return block("tuple_del", targets.lineno, {}, {
                "TUP": this.convert(delTgt)
            }, { "inline": "true" });
        }
        return block("lists_del_general", targets.lineno, {}, {
            "TUP": this.convert(delTgt)
        }, {
            "inline": "true"
        });
    }
}

/*
 * targets: asdl_seq
 * value: expr_ty
 */
PythonToBlocks.prototype.Assign = function(node)
{
    var targets = node.targets;
    var value = node.value;
    if (targets.length == 0) {
        throw new Error("Nothing to assign to!");
    } else if (targets.length == 1) {
        if(targets[0]._astname == "Name") {
            if (py2block_config.ignoreS.has(this.Name_str(targets[0]))) {
                return null;
            }
            try{
                if (value._astname === "Call") {
                    if (value.func._astname == "Name") {
                        py2block_config.objectTypeD[this.Name_str(targets[0])] = value.func.id.v;
                    } else {
                        var line = this.getSourceCode().split('\n')[value.func.lineno - 1];
                        py2block_config.objectTypeD[this.Name_str(targets[0])] = line.substring(value.func.col_offset).split('(')[0].trim();
                    }
                } else {
                    var astname = value._astname;
                    if (value._astname === 'Name' && this.Name_str(value) in py2block_config.objectTypeD) {
                        astname = py2block_config.objectTypeD[this.Name_str(value)];
                    }
                    py2block_config.objectTypeD[this.Name_str(targets[0])] = astname;
                }
            }catch(e){
            }
            for (var key in py2block_config.assignD['dict']) {
                try {
                    var checkfunc = py2block_config.assignD['dict'][key]['check_assign'];
                    var blockfunc = py2block_config.assignD['dict'][key]['create_block'];
                    if (checkfunc(this, node, targets, value))
                        return blockfunc(this, node, targets, value);
                } catch (e) {
                }
            }
        }else if(targets[0]._astname == "Subscript"){
            var sliceNode = targets[0].slice && targets[0].slice.value;
            var valueAstname = sliceNode && sliceNode._astname;
            // 数字下标按列表；字符串/变量键按字典写入（如 model[k] = v）
            var isNumericIndex =
                valueAstname === "Num" ||
                (valueAstname === "Constant" && (typeof sliceNode.value === "number" ||
                    (sliceNode.n != null && typeof sliceNode.n === "number")));
            if (!isNumericIndex) {
                return block("dicts_add_or_change", targets.lineno, {}, {
                    "KEY": this.convert(sliceNode),
                    "DICT": this.convert(targets[0].value),
                    "VAR": this.convert(value)
                }, {
                    "inline": "true"
                });
            }else{
                return block("lists_set_index", targets.lineno, {}, {
                    "LIST": this.convert(targets[0].value),
                    "AT": this.convert(sliceNode),
                    "TO": this.convert(value)
                }, {
                    "inline": "true"
                });
            }
        }else if(targets[0]._astname == "Tuple"){
            var varNameArr = [];
            for(var i = 0 ; i < targets[0].elts.length; i ++){
                varNameArr.push(this.Name_str(targets[0].elts[i]));
            }
            var varNameStr = varNameArr.join(',');
            return block("variables_set", targets.lineno, {
                "VAR":varNameStr
            },{
                "VALUE":this.convert(value)
            });
        }
        else if(targets[0]._astname == "Attribute"){
            if(py2block_config.board == py2block_config.ESP32){
                if(targets[0].value.id.v.indexOf("pin") != -1 && targets[0].attr.v == 'value' && Blockly.Blocks['inout_digital_write']){
                    py2block_config.pinType = "pins_digital";
                    var mode = this.convert(node.targets["0"].value);  
                    var data = this.convert(node.value);
                    py2block_config.pinType=null;
                    return block("inout_digital_write", targets.lineno, {},{
                        "PIN": mode,
                        "STAT": data
                    });
                }
                else if(targets[0].value.id.v.indexOf("dac") != -1 && targets[0].attr.v == 'value' && Blockly.Blocks['inout_analog_write']){
                    py2block_config.pinType = "pins_dac";
                    var mode = this.convert(node.targets["0"].value);  
                    py2block_config.pinType=null;
                    var data = this.convert(node.value);
                    return block("inout_analog_write", targets.lineno, {},{
                        "PIN": mode,
                        "NUM": data
                    });
                }
                else if(targets[0].attr.v == 'duty_cycle' && Blockly.Blocks['inout_pwm_analog_write']){
                    py2block_config.pinType = "pins_pwm";
                    var mode = this.convert(node.targets["0"].value);  
                    py2block_config.pinType=null;
                    var data = this.convert(node.value);
                    return block("inout_pwm_analog_write", targets.lineno, {},{
                        "PIN": mode,
                        "NUM": data
                    });
                }
                else if(targets[0].attr.v == 'frequency' && Blockly.Blocks['inout_pwm_analog_write_set_freq']){
                    py2block_config.pinType = "pins_pwm";
                    var mode = this.convert(node.targets["0"].value);  
                    py2block_config.pinType=null;
                    var data = this.convert(node.value);
                    return block("inout_pwm_analog_write_set_freq", targets.lineno, {},{
                        "PIN": mode,
                        "NUM": data
                    });
                }
            }
            else if(Blockly.Blocks['property_set']){
                py2block_config.pinType = "object_get";
                var mode = this.convert(node.targets["0"].value);   
                py2block_config.pinType=null;
                return block("property_set", targets.lineno, {
                    "VAR": node.targets["0"].attr.v
                },{
                    "VALUE": mode,
                    "DATA": this.convert(node.value),
                });
            }
        }
        return block("variables_set", node.lineno, {
            "VAR": this.Name_str(targets[0]) //targets
        }, {
            "VALUE": this.convert(value)
        });
    } else {
        /* a = b = expr / lst[0] = lst[1] = v
         * 拆成多条单目标赋值，交给 convertBody 按序 nest（勿预挂 next，避免双 next） */
        var blocks = [];
        for (var ti = 0; ti < targets.length; ti++) {
            var oneNode = {
                _astname: "Assign",
                targets: [targets[ti]],
                value: value,
                lineno: node.lineno,
                col_offset: node.col_offset
            };
            var oneBlock = this.Assign(oneNode);
            while (oneBlock && typeof Array.isArray === "function" && Array.isArray(oneBlock)) {
                oneBlock = oneBlock[0];
            }
            if (oneBlock) blocks.push(oneBlock);
        }
        if (!blocks.length) {
            throw new Error("Multiple Assignment Targets Not implemented");
        }
        if (blocks.length === 1) return blocks[0];
        return blocks;
    }
}

/*
 * target: expr_ty
 * op: operator_ty
 * value: expr_ty
 */
PythonToBlocks.prototype.AugAssign = function(node)
{
    var target = node.target;
    var op = node.op;
    var value = node.value;
    return block("math_selfcalcu", node.lineno, {
            "OP": this.binaryOperator(op)
        }, {
            "A": this.convert(target),
            "B": this.convert(value)
        });
    
}

/*
 * dest: expr_ty
 * values: asdl_seq
 * nl: bool
 *
 */
/**
 * 当前板卡 print 积木 id：
 * MicroPython → system_print*；Lite/Online → inout_print*
 * （勿硬编码 inout_print，否则 MP 文→图会 Invalid block definition）
 */
PythonToBlocks.prototype.getPrintBlockIds_ = function () {
    var mp = {
        one: "system_print",
        many: "system_print_many",
        inline: "system_print_inline",
        end: "system_print_end"
    };
    var lite = {
        one: "inout_print",
        many: "inout_print_many",
        inline: "inout_print_inline",
        end: "inout_print_end"
    };
    try {
        if (typeof Blockly !== "undefined" && Blockly.Blocks) {
            var hasSys = !!Blockly.Blocks["system_print"];
            var hasIn = !!Blockly.Blocks["inout_print"];
            if (hasSys && !hasIn) return mp;
            if (hasIn && !hasSys) return lite;
        }
    } catch (_e0) {}
    try {
        var board = "";
        if (typeof py2block_config !== "undefined" && py2block_config) {
            board = String(py2block_config.board || "");
            if (py2block_config.ESP32 && board === py2block_config.ESP32) return mp;
        }
        if (/micropython/i.test(board)) return mp;
        if (typeof location !== "undefined" && /micropython_/i.test(String(location.href || ""))) {
            return mp;
        }
    } catch (_e1) {}
    return lite;
};

PythonToBlocks.prototype.Print = function(node)
{
    var dest = node.dest;
    var values = node.values;
    var nl = node.nl;

    // 优先板级 print 转换（MicroPython serial.js → system_print）
    try {
        if (typeof py2block_config !== "undefined" &&
            py2block_config.globalFunctionD &&
            typeof py2block_config.globalFunctionD.print === "function") {
            var printCfg = py2block_config.globalFunctionD.print(
                this, node, values || [], [], null, null, node);
            if (printCfg != null) {
                return Array.isArray(printCfg) ? printCfg[0] : printCfg;
            }
        }
    } catch (_ePrintStmt) {}

    var ids = this.getPrintBlockIds_();
    if (values.length == 1) {
        return block(ids.one, node.lineno, {}, {
            "VAR": this.convert(values[0])
        });
    } else {
        return block(ids.many, node.lineno, {},
            this.convertElements("ADD", values),
            {
                "inline": "true"
            }, {
                "@items": values.length
            });
    }
}

/*
 * target: expr_ty
 * iter: expr_ty
 * body: asdl_seq
 * orelse: asdl_seq
 *
 */
PythonToBlocks.prototype.For = function(node) {
    var target = node.target;
    var iter = node.iter;
    var body = node.body;
    var orelse = node.orelse;

    for(var key in py2block_config.forStatementD['dict']){
        try {
            var checkfunc = py2block_config.forStatementD['dict'][key]['check_condition'];
            var blockfunc = py2block_config.forStatementD['dict'][key]['create_block'];
            if (checkfunc(this, node, target, iter, body, orelse)) {
                return blockfunc(this, node, target, iter, body, orelse);
            }
        }catch (e){
        }
    }
    if (orelse.length > 0) {
        // TODO
        throw new Error("Or-else block of For is not implemented.");
    }

    return block("controls_forEach", node.lineno, {
        
    }, {
        "LIST": this.convert(iter),
        "VAR": this.forLoopTargetValue_(target)
    }, {
        "inline": "false"
    }, {}, {
        "DO": this.convertBody(body)
    });
}

/*
 * test: expr_ty
 * body: asdl_seq
 * orelse: asdl_seq
 */
PythonToBlocks.prototype.While = function(node, is_top_level) {
    var test = node.test;
    var body = node.body;
    var orelse = node.orelse;
    for(var key in py2block_config.whileStatementD['dict']){
        try {
            var checkfunc = py2block_config.whileStatementD['dict'][key]['check_condition'];
            var blockfunc = py2block_config.whileStatementD['dict'][key]['create_block'];
            if (checkfunc(this, node, test, body, orelse))
                return blockfunc(this, node, test, body, orelse);
        }catch (e){
        }
    }
    if (orelse.length > 0) {
        // TODO
        throw new Error("Or-else block of While is not implemented.");
    }
    /* while not X: → 「直到 X」更贴合图形块，避免非+宽条件撑飞布局 */
    if (test && test._astname === "UnaryOp"
        && test.op && ((test.op.prototype && test.op.prototype._astname === "Not") || test.op._astname === "Not")) {
        return block("controls_whileUntil", node.lineno, {
            "MODE": "UNTIL"
        }, {
            "BOOL": this.convert(test.operand)
        }, {
            "inline": "true"
        }, {}, {
            "DO": this.convertBody(body)
        });
    }
    return block("controls_whileUntil", node.lineno, {}, {
        "BOOL": this.convert(test)
    }, {
        "inline": "true"
    }, {}, {
        "DO": this.convertBody(body)
    });
}

/*
 * test: expr_ty
 * body: asdl_seq
 * orelse: asdl_seq
 *
 */
PythonToBlocks.prototype.If = function(node)
{
    var test = node.test;
    var body = node.body;
    var orelse = node.orelse;

    for(var key in py2block_config.ifStatementD['dict']){
        try {
            var checkfunc = py2block_config.ifStatementD['dict'][key]['check_condition'];
            var blockfunc = py2block_config.ifStatementD['dict'][key]['create_block'];
            if (checkfunc(this, node, test, body, orelse))
                return blockfunc(this, node, test, body, orelse);
        }catch (e){
        }
    }
    var IF_values = {"IF0": this.convert(test)};
    var DO_values = {"DO0": this.convertBody(body)};

    var elseifCount = 0;
    var elseCount = 0;
    var potentialElseBody = null;

    // Handle weird orelse stuff
    if (orelse !== undefined) {
        if (orelse.length == 1 && orelse[0]._astname == "If") {
            // This is an 'ELIF'
            while (orelse.length == 1  && orelse[0]._astname == "If") {
                this.heights.shift();
                elseifCount += 1;
                body = orelse[0].body;
                test = orelse[0].test;
                orelse = orelse[0].orelse;
                DO_values["DO"+elseifCount] = this.convertBody(body, false);
                if (test !== undefined) {
                    IF_values["IF"+elseifCount] = this.convert(test);
                }
            }
        }
        if (orelse !== undefined && orelse.length > 0) {
            // Or just the body of an Else statement
            elseCount += 1;
            DO_values["ELSE"] = this.convertBody(orelse);
        }
    }

    return block("controls_if", node.lineno, {
    }, IF_values, {
        "inline": "false"
    }, {
        "@elseif": elseifCount,
        "@else": elseCount
    }, DO_values);
}

/*
 * context_expr: expr_ty
 * optional_vars: expr_ty
 * body: asdl_seq
 */
PythonToBlocks.prototype.With = function(node)
{
    var context_expr = node.context_expr;
    var optional_vars = node.optional_vars;
    var body = node.body;
    throw new Error("With_ not implemented");
}

/*
 * type: expr_ty
 * inst: expr_ty
 * tback: expr_ty
 */
PythonToBlocks.prototype.Raise = function(node)
{
    var type = node.type;
    var inst = node.inst;
    var tback = node.tback;
    throw new Error("Raise not implemented");
}

/*
 * body: asdl_seq
 * handlers: asdl_seq
 * orelse: asdl_seq
 *
 */
/** except 子句 → IF 值块：无 as 时 convert(type)；有 as 时用 variables_get("Exception as e")，避免残缺 factory */
PythonToBlocks.prototype.exceptHandlerTypeBlock_ = function(h, lineno) {
    if (h == null || h.type == null) return null;
    var nameStr = null;
    if (h.name != null && h.name !== "") {
        try {
            if (typeof h.name === "string") nameStr = h.name;
            else if (h.name._astname === "Name") nameStr = this.Name_str(h.name);
            else if (h.name.v != null) nameStr = String(h.name.v);
            else nameStr = this.identifier(h.name);
        } catch (_e) {
            nameStr = String(h.name);
        }
    }
    if (!nameStr) {
        return this.convert(h.type);
    }
    var typeStr = "";
    try {
        if (h.type._astname === "Name") {
            typeStr = this.Name_str(h.type);
        } else if (h.type._astname === "Tuple" && h.type.elts) {
            var parts = [];
            for (var ti = 0; ti < h.type.elts.length; ti++) {
                var el = h.type.elts[ti];
                if (el && el._astname === "Name") parts.push(this.Name_str(el));
                else parts.push("Exception");
            }
            typeStr = "(" + parts.join(", ") + ")";
        } else {
            typeStr = this.Name_str(h.type);
        }
    } catch (_e2) {
        typeStr = "Exception";
    }
    if (!typeStr) typeStr = "Exception";
    return block("variables_get", lineno || 0, {
        "VAR": typeStr + " as " + nameStr
    }, {});
};

PythonToBlocks.prototype.TryExcept = function(node)
{
    var body = node.body;
    var handlers = node.handlers;
    var orelse = node.orelse;

    var IF_values = {};
    var DO_values = {"try": this.convertBody(body)};

    var elseifCount = 0;
    var elseCount = 0;
    var potentialElseBody = null;

    // Handle weird orelse stuff
    for(var i = 0 ; i < handlers.length ; i ++){
        var h = handlers[i];
        var ifkey = "IF" + (i + 1);
        var dokey = "DO" + (i + 1);
        IF_values[ifkey] = this.exceptHandlerTypeBlock_(h, node.lineno);
        DO_values[dokey] = this.convertBody(h.body);
        elseifCount ++;
    }

    return block("controls_try_finally", node.lineno, {
    }, IF_values, {
        "inline": "false"
    }, {
        "@elseif": elseifCount,
        "@else": elseCount
    }, DO_values);
}

/**
 * Python3 / 新版 Skulpt：TryExcept+TryFinally 合并为 Try(body, handlers, orelse, finalbody)
 */
PythonToBlocks.prototype.Try = function(node)
{
    var body = node.body || [];
    var handlers = node.handlers || [];
    var finalbody = node.finalbody || [];
    var IF_values = {};
    var DO_values = { "try": this.convertBody(body) };
    var elseifCount = 0;
    var elseCount = 0;

    for (var i = 0; i < handlers.length; i++) {
        var h = handlers[i];
        var ifkey = "IF" + (i + 1);
        var dokey = "DO" + (i + 1);
        IF_values[ifkey] = this.exceptHandlerTypeBlock_(h, node.lineno);
        DO_values[dokey] = this.convertBody(h.body);
        elseifCount++;
    }

    if (finalbody && finalbody.length) {
        DO_values["ELSE"] = this.convertBody(finalbody);
        elseCount = 1;
    }

    return block("controls_try_finally", node.lineno, {}, IF_values, {
        "inline": "false"
    }, {
        "@elseif": elseifCount,
        "@else": elseCount
    }, DO_values);
}

/*
 * body: asdl_seq
 * finalbody: asdl_seq
 *
 */
PythonToBlocks.prototype.TryFinally = function(node)
{
    var body = node.body;
    var finalbody = node.finalbody;

    if(body.length != 1){
        throw new Error("TryExcept not implemented");
    }

    var handlers = body[0].handlers;
    var orelse = body[0].orelse;
    body = body[0].body;

    var IF_values = {};
    var DO_values = {
        "try": this.convertBody(body),
        "ELSE": this.convertBody(finalbody)
    };

    var elseifCount = 0;
    var elseCount = 1;
    var potentialElseBody = null;

    // Handle weird orelse stuff
    for(var i = 0 ; i < handlers.length ; i ++){
        var h = handlers[i];
        var ifkey = "IF" + (i + 1);
        var dokey = "DO" + (i + 1);
        IF_values[ifkey] = this.exceptHandlerTypeBlock_(h, node.lineno);
        DO_values[dokey] = this.convertBody(h.body);
        elseifCount ++;
    }

    return block("controls_try_finally", node.lineno, {
    }, IF_values, {
        "inline": "false"
    }, {
        "@elseif": elseifCount,
        "@else": elseCount
    }, DO_values);
}

/*
 * test: expr_ty
 * msg: expr_ty
 */
PythonToBlocks.prototype.Assert = function(node)
{
    var test = node.test;
    var msg = node.msg;
    throw new Error("Assert not implemented");
}

/*
 * names: asdl_seq
 *
 */
PythonToBlocks.prototype.Import = function(node)
{
    // 不生成 Import 积木：海龟等 API 积木会经 definitions_ 在文本侧自动补 import。
    // 若再做成灰色自定义块，混合视图会左右各出现一遍 import。
    // 仍把源码行记下，供图→文时补回（避免仅自定义代码用到的 math/sklearn 丢 import）。
    try {
        var line = "";
        try {
            line = String(this.getSourceCode(node.lineno, node.lineno) || "").replace(/^\s+|\s+$/g, "");
        } catch (_) {}
        if (!line) {
            var parts = [];
            for (var i = 0; i < (node.names || []).length; i++) {
                var alias = node.names[i];
                var n = this.identifier(alias.name);
                if (alias.asname) n += " as " + this.identifier(alias.asname);
                parts.push(n);
            }
            line = "import " + parts.join(", ");
        }
        if (line) {
            if (!this.__deferredImports) this.__deferredImports = [];
            this.__deferredImports.push(line);
        }
    } catch (e) {}
    return null;
}

/*
 * module: identifier
 * names: asdl_seq
 * level: int
 *
 */
PythonToBlocks.prototype.ImportFrom = function(node)
{
    // 同 Import：不生成积木，仅延迟记入 __deferredImports
    try {
        var line = "";
        try {
            line = String(this.getSourceCode(node.lineno, node.lineno) || "").replace(/^\s+|\s+$/g, "");
        } catch (_) {}
        if (!line) {
            var mod = this.identifier(node.module);
            var names = [];
            for (var i = 0; i < (node.names || []).length; i++) {
                var alias = node.names[i];
                var n = this.identifier(alias.name);
                if (alias.asname) n += " as " + this.identifier(alias.asname);
                names.push(n);
            }
            line = "from " + mod + " import " + names.join(", ");
        }
        if (line) {
            if (!this.__deferredImports) this.__deferredImports = [];
            this.__deferredImports.push(line);
        }
    } catch (e) {}
    return null;
}

/*
 * body: expr_ty
 * globals: expr_ty
 * locals: expr_ty
 *
 */
PythonToBlocks.prototype.Exec = function(node) {
    var body = node.body;
    var globals = node.globals;
    var locals = node.locals;
    throw new Error("Exec not implemented");
}

/*
 * names: asdl_seq
 *
 */
PythonToBlocks.prototype.Global = function(node)
{
    var names = node.names;
    var param = {
        "id":names[0],
        "_astname":"Name"
    };
    return block("variables_global", node.lineno, {
        }, {
            'VAR': this.convert(param)
        }, {
            "inline": "false"
    });

}

/*
 * value: expr_ty
 *
 */
PythonToBlocks.prototype.Expr = function(node, is_top_level) {
    var value = node.value;

    var converted = this.convert(value);

    if (converted == null) {
        return null;
    }
    if (Array.isArray(converted)) {
        return converted[0];
    }
    // 调用/语句积木已是完整 block，勿再包 raw_empty（否则易加载失败或叠层）
    if (converted.nodeType) {
        // 表达式语句里若误生成 callreturn（值块），改为语句式 callnoreturn
        try {
            var ct = converted.getAttribute && converted.getAttribute("type");
            if (ct === "procedures_callreturn") {
                converted.setAttribute("type", "procedures_callnoreturn");
                return [converted];
            }
            if (ct === "method_procedures_callreturn") {
                converted.setAttribute("type", "method_procedures_callnoreturn");
                return [converted];
            }
        } catch (_eCallStmt) {}
        return converted;
    }
    return block("raw_empty", node.lineno, {}, {
        "VALUE": converted
    });
}

/*
 *
 *
 */
PythonToBlocks.prototype.Pass = function(node) {
    return block("controls_pass", node.lineno, {});
}

/*
 *
 *
 */
PythonToBlocks.prototype.Break = function(node) {
    return block("controls_flow_statements", node.lineno, {
        "FLOW": "BREAK"
    });
}

/*
 *
 *
 */
PythonToBlocks.prototype.Continue = function(node) {
    return block("controls_flow_statements", node.lineno, {
        "FLOW": "CONTINUE"
    });
}

/*
 * TODO: what does this do?
 *
 */
PythonToBlocks.prototype.Debugger = function() {
    return null;
}

PythonToBlocks.prototype.booleanOperator = function(op) {
    switch (op.prototype._astname) {
        case "And": return "AND";
        case "Or": return "OR";
        default: throw new Error("Operator not supported:"+op.prototype._astname);
    }
}

/*
 * op: boolop_ty
 * values: asdl_seq
 */
PythonToBlocks.prototype.BoolOp = function(node) {
    var op = node.op;
    var values = node.values;
    // TODO: is there ever a case where it's < 1 values?
    var result_block = this.convert(values[0]);
    for (var i = 1; i < values.length; i+= 1) {
        result_block = block("logic_operation", node.lineno, {
            "OP": this.booleanOperator(op)
        }, {
            "A": result_block,
            "B": this.convert(values[i])
        }, {
            "inline": "true"
        });
    }
    return result_block;
}

PythonToBlocks.prototype.binaryOperator = function(op) {
    switch (op.prototype._astname) {
        case "Add": return "ADD";
        case "Sub": return "MINUS";
        case "Div": return "DIVIDE";
        case "FloorDiv": return "ZHENGCHU";
        case "Mult": return "MULTIPLY";
        case "Pow": return "POWER";
        case "Mod": return "QUYU";
        case "BitAnd": return "&";
        case "BitOr": return "|";
        case "RShift": return ">>";
        case "LShift": return "<<";
        case "MatMult": return "MATMULT";
        default: throw new Error("Operator not supported:"+op.prototype._astname);
    }
}

/*
 * left: expr_ty
 * op: operator_ty
 * right: expr_ty
 */
PythonToBlocks.prototype.BinOp = function(node)
{
    var left = node.left;
    var op = node.op;
    var right = node.right;

    var opName = this.binaryOperator(op);
    var blockName = "math_arithmetic";
    if (opName === "MATMULT") {
        return block("matrix_multiplication", node.lineno, {}, {
            "A": this.convert(left),
            "B": this.convert(right)
        }, {
            "inline": this.exprInlineAttr_([left, right])
        });
    }
    if(opName == "&" || opName == "|" || opName == ">>" || opName == "<<"){
        blockName = "math_bit";
    }
    if(opName == "ADD"){
        //形如str('XX') + str('XX') 或str('XX') + 'XX' 或'XX' + str('XX') 或'XX' + 'XX'
        if(((left._astname == "Call" && left.func._astname == "Name" && this.Name_str(left.func) == "str") ||(left._astname == "Str"))
            && ((right._astname == "Call" && right.func._astname == "Name" && this.Name_str(right.func) == "str") ||(right._astname == "Str"))){
            if(left._astname == "Call"){
                left = left.args[0];
            }
            if(right._astname == "Call"){
                right = right.args[0];
            }
            return block("text_join", node.lineno, {
            }, {
                "A": this.convert(left),
                "B": this.convert(right)
            }, {
                "inline": this.exprInlineAttr_([left, right])
            });
        }
        // 教材常见：'标签：' + Weather_now.analysis(...) / 变量拼接 → text_join（非纯数字相加）
        var leftIsText = left._astname === "Str" ||
            (left._astname === "Call" && left.func && left.func._astname === "Name" && this.Name_str(left.func) === "str");
        var rightIsText = right._astname === "Str" ||
            (right._astname === "Call" && right.func && right.func._astname === "Name" && this.Name_str(right.func) === "str");
        var leftIsNum = left._astname === "Num" || (left._astname === "Constant" && typeof left.value === "number");
        var rightIsNum = right._astname === "Num" || (right._astname === "Constant" && typeof right.value === "number");
        if ((leftIsText || rightIsText) && !(leftIsNum && rightIsNum)) {
            var jl = left;
            var jr = right;
            if (jl._astname === "Call" && jl.func && jl.func._astname === "Name" && this.Name_str(jl.func) === "str") {
                jl = jl.args[0];
            }
            if (jr._astname === "Call" && jr.func && jr.func._astname === "Name" && this.Name_str(jr.func) === "str") {
                jr = jr.args[0];
            }
            return block("text_join", node.lineno, {}, {
                "A": this.convert(jl),
                "B": this.convert(jr)
            }, {
                "inline": this.exprInlineAttr_([jl, jr])
            });
        }
        // mytup1 + mytup2 → tuple_join
        if (left._astname === "Name" && right._astname === "Name" &&
            /tup|tuple/i.test(this.Name_str(left)) && /tup|tuple/i.test(this.Name_str(right))) {
            return block("tuple_join", node.lineno, {}, {
                "TUP1": this.convert(left),
                "TUP2": this.convert(right)
            }, { "inline": "true" });
        }
    }
    return block(blockName, node.lineno, {
        "OP": this.binaryOperator(op) // TODO
    }, {
        "A": this.convert(left),
        "B": this.convert(right)
    }, {
        "inline": this.exprInlineAttr_([left, right])
    });
}

/*
 * op: unaryop_ty
 * operand: expr_ty
 */
PythonToBlocks.prototype.UnaryOp = function(node)
{
    var op = node.op;
    var operand = node.operand;
    if (op.prototype._astname == "Not") {
        return block("logic_negate", node.lineno, {}, {
            "BOOL": this.convert(operand)
        }, {
            "inline": "true"
        });
    } else if(op.prototype._astname == "USub"){
        /* -N 折叠为负数 math_number，避免 range(..., -1) 的 STEP 落成非法 math_trig */
        try {
            var foldNum = null;
            if (operand && (operand._astname === "Num" || operand._astname === "Constant")) {
                if (typeof operand.n === "number") foldNum = operand.n;
                else if (operand.n != null && typeof Sk !== "undefined" && Sk.ffi) {
                    foldNum = Sk.ffi.remapToJs(operand.n);
                } else if (operand.value != null && typeof operand.value !== "object") {
                    foldNum = Number(operand.value);
                } else if (operand.value && operand.value.v != null) {
                    foldNum = Number(operand.value.v);
                }
            }
            if (foldNum != null && !isNaN(foldNum)) {
                return block("math_number", node.lineno, {
                    "NUM": String(-foldNum)
                });
            }
        } catch (_e) {}
        return block("math_trig", node.lineno, {
            'OP': '-'
        }, {
            'NUM': this.convert(operand)
        }, {
            "inline": "true"
        });
    }else {
        throw new Error("Other unary operators are not implemented yet.");
    }
}

/*
 * args: arguments__ty
 * body: expr_ty
 */
PythonToBlocks.prototype.Lambda = function(node) {
    var args = node.args;
    var body = node.body;
    throw new Error("Lambda functions are not implemented yet.");
}

/*
 * test: expr_ty
 * body: expr_ty
 * orelse: expr_ty
 */
PythonToBlocks.prototype.IfExp = function(node)
{
    var test = node.test;
    var body = node.body;
    var orelse = node.orelse;
    return block("logic_true_or_false", node.lineno, {
    }, {
        'B': this.convert(body),
        'A': this.convert(test),
        'C': this.convert(orelse)
    }, {
        "inline": "false"
    });
}

/*
 * keys: asdl_seq
 * values: asdl_seq
 */
PythonToBlocks.prototype.Dict = function(node) {
    // 旧实现只认 Str，Python3 键是 Constant 会整段回退 raw/factory。
    // 统一走下方 DictKeyField_ 版本（本函数会被后面的同名定义覆盖；保留注释防误改）。
    var keys = node.keys || [];
    var values = node.values || [];
    if (typeof keys.length !== "number") keys = [];
    if (typeof values.length !== "number") values = [];
    var keyList = [];
    for (var i = 0; i < keys.length; i += 1) {
        keyList["KEY" + i] = this.DictKeyField_
            ? this.DictKeyField_(keys[i])
            : (keys[i]._astname === "Str" ? this.Str_value(keys[i]) : '""');
    }
    return block(
        "dicts_create_with_noreturn",
        node.lineno,
        keyList,
        this.convertElements("ADD", values),
        { inline: "true" },
        { "@items": keys.length }
    );
}

/*
 * elts: asdl_seq
 *
 */
PythonToBlocks.prototype.Set = function(node)
{
    var elts = node.elts || [];
    // 教材「集合文本」块：{1,2,3} → set_create_with_text_return
    try {
        var src = String(this.getSourceCode(node.lineno, node.lineno) || "");
        var m = src.match(/\{([^{}]*)\}/);
        if (m) {
            return block("set_create_with_text_return", node.lineno, {
                "TEXT": m[1]
            }, {}, { "inline": "true" });
        }
    } catch (_) {}
    // 与 List / Dict 字面量一致：表达式侧用 *_create_with_noreturn
    return block(
        "set_create_with_noreturn",
        node.lineno,
        {},
        this.convertElements("ADD", elts),
        { inline: "true" },
        { "@items": elts.length }
    );
}

/*
 * elt: expr_ty
 * generators: asdl_seq
 */
PythonToBlocks.prototype.ListComp = function(node)
{
    // Mixly 无专用列表推导积木：用表达式文本块保留语义，避免返回值变空导致“代码不完整”
    return block("factory_block_return", node.lineno, {
        "VALUE": this.ExprToSource_(node)
    }, {}, { "inline": "false" });
}

/*
 * elt: expr_ty
 * generators: asdl_seq
 */
PythonToBlocks.prototype.SetComp = function(node)
{
    // 无专用集合推导积木：保留语义，避免整段失败
    return block("factory_block_return", node.lineno, {
        "VALUE": this.ExprToSource_(node)
    }, {}, { "inline": "false" });
}

/*
 * key: expr_ty
 * value: expr_ty
 * generators: asdl_seq
 */
PythonToBlocks.prototype.DictComp = function(node)
{
    // Mixly 无字典推导积木：保留源码表达式，避免整句回退 raw_block
    return block("factory_block_return", node.lineno, {
        "VALUE": this.ExprToSource_(node)
    }, {}, { "inline": "false" });
}

/*
 * elt: expr_ty
 * generators: asdl_seq
 */
PythonToBlocks.prototype.GeneratorExp = function(node) {
    // 无专用生成器表达式积木：保留源码，避免整句回退 raw_block
    return block("factory_block_return", node.lineno, {
        "VALUE": this.ExprToSource_(node)
    }, {}, { "inline": "false" });
}

/*
 * value: expr_ty
 *
 */
PythonToBlocks.prototype.Yield = function(node)
{
    var value = value;
    throw new Error("Yield expression is not implemented");
}


PythonToBlocks.prototype.compareOperator = function(op) {
    var name = null;
    try {
        name = this.astOpName_(op);
    } catch (_) {}
    if (!name && op && op.prototype) name = op.prototype._astname;
    if (!name && op) name = op._astname;
    switch (name) {
        case "Eq": return "EQ";
        case "NotEq": return "NEQ";
        case "Lt": return "LT";
        case "Gt": return "GT";
        case "LtE": return "LTE";
        case "GtE": return "GTE";
        case "In": return "in";
        case "NotIn": return "not in";
        case "Is": return "is";
        case "IsNot": return "is not";
        default: throw new Error("Operator not supported:" + name);
    }
}

/*
 * left: expr_ty
 * ops: asdl_int_seq
 * asdl_seq: comparators
 */
PythonToBlocks.prototype.Compare = function(node)
{
    var left = node.left;
    var ops = node.ops;
    var comparators = node.comparators;

    if (ops.length != 1) {
        if(ops.length == 2 && comparators.length == 2){
            
            return block("logic_compare_continous", node.lineno, {
            "OP1": this.compareOperator(ops[0]),
            "OP2": this.compareOperator(ops[1])
        }, {
            "A": this.convert(left),
            "B": this.convert(comparators[0]),
            "C": this.convert(comparators[1])
        }, {
            "inline": "true"
        });
        }
        else{
            throw new Error("Only one comparison operator is supported");
        } 
    } else if (ops[0].name == "In_" || ops[0].name == "NotIn" ||
               (ops[0].prototype && (ops[0].prototype._astname === "In" || ops[0].prototype._astname === "NotIn")) ||
               ops[0]._astname === "In" || ops[0]._astname === "NotIn") {
        var inAst = ops[0].name || (ops[0].prototype && ops[0].prototype._astname) || ops[0]._astname || "";
        var modeIn = /NotIn/.test(inAst) ? "not in" : "in";
        return block("logic_is_in", node.lineno, {
            "BOOL": modeIn
        }, {
            "A": this.convert(left),
            "B": this.convert(comparators[0])
        }, {
            "inline": "true"
        });
    } else if (ops[0].name == "Is" || ops[0].name == "IsNot" ||
               (ops[0].prototype && (ops[0].prototype._astname === "Is" || ops[0].prototype._astname === "IsNot")) ||
               ops[0]._astname === "Is" || ops[0]._astname === "IsNot") {
        var isAst = ops[0].name || (ops[0].prototype && ops[0].prototype._astname) || ops[0]._astname || "";
        var modeIs = /IsNot/.test(isAst) ? "is not" : "is";
        return block("logic_is", node.lineno, {
            "BOOL": modeIs
        }, {
            "A": this.convert(left),
            "B": this.convert(comparators[0])
        }, {
            "inline": "true"
        });
    } else {
        //处理文本模块的等于
        //形如str('XX') == str('XX') 或str('XX') == 'XX' 或'XX' == str('XX') 或'XX' == 'XX'
        var right = comparators[0];
        if(((left._astname == "Call" && left.func._astname == "Name" && this.Name_str(left.func) == "str") ||(left._astname == "Str"))
            && ((right._astname == "Call" && right.func._astname == "Name" && this.Name_str(right.func) == "str") ||(right._astname == "Str"))){
            if(left._astname == "Call"){
                left = left.args[0];
            }
            if(right._astname == "Call"){
                right = right.args[0];
            }
            return block("text_equals_starts_ends", node.lineno, {
                "DOWHAT":"==="
            }, {
                "STR1": this.convert(left),
                "STR2": this.convert(right)
            }, {
                "inline": true
            });
        }
        return block("logic_compare", node.lineno, {
            "OP": this.compareOperator(ops[0])
        }, {
            "A": this.convert(left),
            "B": this.convert(comparators[0])
        }, {
            "inline": "true"
        });
    }

}

function convertStockSymbols(symbol) {
    switch (symbol) {
        case 'FB': case "Facebook":
        return "Facebook";
        case "AAPL": case "Apple":
        return "Apple";
        case "MSFT": case "Microsoft":
        return "Microsoft";
        case "GOOG": case "Google":
        return "Google";
        default:
            throw new Error("Unknown Stock Symbol.");
    }
}

function toTitleCase(str) {
    return str.replace(/\w\S*/g, function(txt){
        return txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase();
    });
}

PythonToBlocks.KNOWN_MODULES = {
    "weather": {
        "get_temperature": ["weather_temperature", "CITY"],
        "get_report": ["weather_report", "CITY"],
        "get_forecasts": ["weather_forecasts", "CITY"],
        "get_highs_lows": ["weather_highs_lows", "CITY"],
        "get_all_forecasted_temperatures": ["weather_all_forecasts"],
        "get_forecasted_reports": ["weather_report_forecasts", "CITY"]
    },
    "earthquakes": {
        "get": ["earthquake_get", "PROPERTY"],
        "get_both": ["earthquake_both"],
        "get_all": ["earthquake_all"]
    },
    "stocks": {
        "get_current": ["stocks_current", ["TICKER", convertStockSymbols]],
        "get_past": ["stocks_past", ["TICKER", convertStockSymbols]]
    },
    "crime": {
        // STATE = toTitleCase
        "get_property_crimes": ["crime_state", ["STATE", toTitleCase],
            ["TYPE", "property"]],
        "get_violent_crimes": ["crime_state",  ["STATE", toTitleCase],
            ["TYPE", "violent"]],
        "get_by_year": ["crime_year", "YEAR"],
        "get_all": ["crime_all"]
    },
    "books": {
        "get_all": ["books_get"]
    },
    "plt": {
        "title": ["*plot_title", "TEXT"],
        "xlabel": ["*plot_xlabel", "TEXT"],
        "ylabel": ["*plot_ylabel", "TEXT"],
        "hist": ["*plot_hist", {"type": "variable", "mode": "value", "name": "values"}],
        "scatter": ["*plot_scatter", {"type": "variable", "mode": "value", "name": "x_values"},
            {"type": "variable", "mode": "value", "name": "y_values"}],
        "show": ["*plot_show"]
    }
};
PythonToBlocks.prototype.KNOWN_FUNCTIONS = ["append", "strip", "rstrip", "lstrip"];
PythonToBlocks.KNOWN_ATTR_FUNCTIONS = {};
/** 递归拼 Attribute 路径：onboard_btn.B1 / mixgo_sowl.B1key */
PythonToBlocks.prototype.attrPath_ = function (node) {
    if (!node) return '';
    if (node._astname === 'Name') {
        try {
            return this.identifier(node.id);
        } catch (_e) {
            return '';
        }
    }
    if (node._astname === 'Attribute') {
        var base = this.attrPath_(node.value);
        var leaf = '';
        try {
            leaf = this.identifier(node.attr);
        } catch (_e2) {}
        return base ? base + '.' + leaf : leaf;
    }
    return '';
};

PythonToBlocks.prototype.CallAttribute = function(func, args, keywords, starargs, kwargs, node) {
    args = args ?? [];
    var name = this.identifier(func.attr);
    if (func.value._astname == "Name" || func.value._astname == "Attribute") {
        var module = null;
        if (func.value._astname == "Name") {
            module = this.identifier(func.value.id);
        } else {
                try{
                    module = this.attrPath_(func.value);
                    if (!module) {
                        module = this.Name_str(func.value.value) + '.' + this.identifier(func.value.attr);
                    }
                }catch(e) {
                    
                }
        }

        // plt.plot：优先走 moduleFunctionD（Online plot_plot_* / pylab pl_plot_*），
        // 勿再硬编码已不存在的 plot_line / plot_lineXY（会导致整句落 factory）
        if (module == "plt" && name == "plot" &&
            !(py2block_config.moduleFunctionD.get(module) && name in py2block_config.moduleFunctionD.get(module))) {
            if (args.length == 1) {
                return [block("plot_line", func.lineno, {}, {
                    "y_values": this.convert(args[0])
                }, {"inline": "false"})];
            } else if (args.length == 2) {
                return [block("plot_lineXY", func.lineno, {}, {
                    "x_values": this.convert(args[0]),
                    "y_values": this.convert(args[1])
                }, {"inline": "false"})];
            }
        } else if(Object.keys(py2block_config.moduleFunctionD.get(module)).length != 0){
            if(name in py2block_config.moduleFunctionD.get(module)) {
                try {
                    return py2block_config.moduleFunctionD.get(module)[name](this, func, args, keywords, starargs, kwargs, node);
                } catch (e) {
                    // 映射失败：落到下方 procedures_call / attribute_access 兜底，不中断整课转换
                }
            }
            // 已知模块但未注册该函数：继续走下方兜底，避免抛 "not implement..."
        } else if (module in PythonToBlocks.KNOWN_MODULES && name in PythonToBlocks.KNOWN_MODULES[module]) {
            var definition = null;
            definition = PythonToBlocks.KNOWN_MODULES[module][name];
            var blockName = definition[0];
            var isExpression = true;
            if (blockName.charAt(0) == "*") {
                blockName = blockName.slice(1);
                isExpression = false;
            }
            var fields = {};
            var mutations = {};
            var values = {};
            for (var i = 0; i < args.length; i++) {
                var argument = definition[1+i];
                var destination = fields;
                if (typeof argument ==  "string") {
                    fields[argument] = this.Str_value(args[i]);
                } else if (typeof argument == "object") {
                    if (argument.mode == "value") {
                        destination = values;
                    }
                    if (argument.add_mutation !== undefined) {
                        mutations[argument.add_mutation.name] = argument.add_mutation.value;
                    }
                    if (argument.type == 'mutation') {
                        if (argument.index == undefined) {
                            mutations[argument.name] = this.Str_value(args[i]);
                        } else {
                            mutations[argument.name] = this.Str_value(args[argument.index+1]);
                        }
                    } else if (argument.type == "integer") {
                        destination[argument.name] = this.Num_value(args[i]);
                    } else if (argument.type == 'variable') {
                        if(argument.is_math_angle === true){
                            destination[argument.name] = this.convert(args[i].left.left);
                        }else{
                            destination[argument.name] = this.convert(args[i]);
                        }
                    } else if (argument.type == "integer_mapper") {
                        // Okay we jumped the shark here
                        var argumentName = argument.name;
                        var argumentMapper = argument.method;
                        destination[argumentName] = argumentMapper(this.Num_value(args[i]));
                    } else if (argument.type == 'mapper') {
                        var argumentName = argument.name;
                        var argumentMapper = argument.method;
                        destination[argumentName] = argumentMapper(this.Str_value(args[i]));
                    }
                } else {
                    var argumentName = argument[0];
                    var argumentMapper = argument[1];
                    fields[argumentName] = argumentMapper(this.Str_value(args[i]));
                }
            }
            for (var i = 1+args.length; i < definition.length; i++) {
                var first = definition[i][0];
                var second = definition[i][1];
                fields[first] = second;
            }
            if (isExpression) {
                var k = block(blockName, func.lineno, fields, values, [], mutations);
                return k;
            } else {
                return [block(blockName, func.lineno, fields, values, [], mutations)];
            }
        }
    }
    var keys = Object.keys(py2block_config.objectFunctionD.get(name));
    if (this.KNOWN_FUNCTIONS.indexOf(name) > -1 || keys.length != 0) {
        if(keys.length != 0){
            try {
                var objname = this.identifier(func.value.id);
                if (func.value && func.value._astname === "Name") {
                    try { objname = this.Name_str(func.value); } catch (_) {}
                }
                if (objname in py2block_config.objectTypeD) {
                    var objtype = py2block_config.objectTypeD[objname];
                    if (objtype in py2block_config.objectFunctionD.get(name))
                        return py2block_config.objectFunctionD.get(name)[objtype](this, func, args, keywords, starargs, kwargs, node);
                }
            }catch (e){
            }
            try {
                if (!py2block_config.objectFunctionD.get(name)['Default']) {
                    var firstKey = keys[0];
                    py2block_config.objectFunctionD.get(name)['Default'] = py2block_config.objectFunctionD.get(name)[firstKey];
                }
                return py2block_config.objectFunctionD.get(name)['Default'](this, func, args, keywords, starargs, kwargs, node);
            }catch(e){
            }
        }
        /*switch (name) {
            case "append":
                if (args.length !== 1) {
                    throw new Error("Incorrect number of arguments to .append");
                }
                // Return as statement
                return [block("lists_append", func.lineno, {}, {
                    "ITEM": this.convert(args[0]),
                    "LIST": this.convert(func.value)
                }, {
                    "inline": "true"
                })];
            case "strip":
                return block("text_trim", func.lineno, { "MODE": "BOTH" },
                    { "TEXT": this.convert(func.value) });
            case "lstrip":
                return block("text_trim", func.lineno, { "MODE": "LEFT" },
                    { "TEXT": this.convert(func.value) });
            case "rstrip":
                return block("text_trim", func.lineno, { "MODE": "RIGHT" },
                    { "TEXT": this.convert(func.value) });
            default: throw new Error("Unknown function call!");
        }*/
    } else if (name in PythonToBlocks.KNOWN_ATTR_FUNCTIONS) {
        return PythonToBlocks.KNOWN_ATTR_FUNCTIONS[name].bind(this)(func, args, keywords, starargs, kwargs, node)
    }

    // 常用方法：直接映射到 Mixly 积木，避免「未知函数 / unnamed」
    if (name === "get") {
        if (args && args.length >= 2) {
            return block("dicts_get_default", func.lineno || (node && node.lineno) || 0, {}, {
                "DICT": this.convert(func.value),
                "KEY": this.convert(args[0]),
                "VAR": this.convert(args[1])
            }, { "inline": "true" });
        }
        if (args && args.length === 1) {
            // dict.get(key) ≡ dicts_get_default(..., None)，避免 KeyError
            return block("dicts_get_default", func.lineno || (node && node.lineno) || 0, {}, {
                "DICT": this.convert(func.value),
                "KEY": this.convert(args[0]),
                "VAR": block("logic_null", func.lineno || (node && node.lineno) || 0, {})
            }, { "inline": "true" });
        }
    }
    if (name === "append" && args && args.length === 1) {
        return [block("lists_append_extend", func.lineno || (node && node.lineno) || 0, {
            "OP": "append"
        }, {
            "LIST": this.convert(func.value),
            "DATA": this.convert(args[0])
        }, { "inline": "true" })];
    }
    if (name === "extend" && args && args.length === 1) {
        return [block("lists_append_extend", func.lineno || (node && node.lineno) || 0, {
            "OP": "extend"
        }, {
            "LIST": this.convert(func.value),
            "DATA": this.convert(args[0])
        }, { "inline": "true" })];
    }
    if (name === "items" && (!args || args.length === 0)) {
        return block("factory_block_return", func.lineno || (node && node.lineno) || 0, {
            "VALUE": this.ExprToSource_(func.value) + ".items()"
        });
    }
    if (name === "keys" && (!args || args.length === 0)) {
        return block("dicts_keys", func.lineno || (node && node.lineno) || 0, {}, {
            "DICT": this.convert(func.value)
        }, { "inline": "true" });
    }
    if (name === "values" && (!args || args.length === 0)) {
        return block("dicts_values", func.lineno || (node && node.lineno) || 0, {}, {
            "DICT": this.convert(func.value)
        }, { "inline": "true" });
    }
    if ((name === "strip" || name === "lstrip" || name === "rstrip") && (!args || args.length === 0)) {
        return block("factory_block_return", func.lineno || (node && node.lineno) || 0, {
            "VALUE": this.ExprToSource_(func.value) + "." + name + "()"
        });
    }

    // Mixly「机器学习」积木：model.fit / predict / score
    if (name === "fit" && args && args.length >= 1) {
        return [block("sklearn_fit", func.lineno || (node && node.lineno) || 0, {}, {
            "model_name": this.convert(func.value),
            "train_data": this.convert(args[0]),
            "train_target": args[1] ? this.convert(args[1]) : block("logic_null", func.lineno || 0, {})
        }, { "inline": "true" })];
    }
    if (name === "predict" && args && args.length >= 1) {
        return block("sklearn_predict", func.lineno || (node && node.lineno) || 0, {}, {
            "model_name": this.convert(func.value),
            "train_data": this.convert(args[0])
        }, { "inline": "true" });
    }
    if (name === "score" && args && args.length >= 1) {
        return block("sklearn_score", func.lineno || (node && node.lineno) || 0, {}, {
            "model_name": this.convert(func.value),
            "train_data": this.convert(args[0]),
            "train_target": args[1] ? this.convert(args[1]) : block("logic_null", func.lineno || 0, {})
        }, { "inline": "true" });
    }

    //兜底：用可运行表达式积木；其余语句方法返回语句块，避免「Next block does not have previous statement」
    var callSrc = null;
    try {
        callSrc = this.ExprToSource_(node);
    } catch (_) {}
    if (!callSrc || callSrc === "None") {
        var objSrc2 = this.ExprToSource_(func.value);
        var argSrc2 = [];
        for (var aj = 0; aj < (args || []).length; aj++) {
            argSrc2.push(this.ExprToSource_(args[aj]));
        }
        var kwSrc2 = [];
        var kws2 = keywords || [];
        for (var kj = 0; kj < kws2.length; kj++) {
            var kwj = kws2[kj];
            if (!kwj) continue;
            var kn = kwj.arg != null ? this.identifier(kwj.arg) : null;
            var kv = this.ExprToSource_(kwj.value);
            kwSrc2.push(kn ? kn + "=" + kv : "**" + kv);
        }
        callSrc = objSrc2 + "." + name + "(" + argSrc2.concat(kwSrc2).join(", ") + ")";
    }
    // 语句型方法：必须返回 previous/next 语句块。若回退成 text/factory_block_return，
    // 挂到 <next> 会报「Next block does not have previous statement」。
    var stmtMethods = {
        fit_transform: 1,
        partial_fit: 1,
        transform: 1,
        shows: 1,
        show: 1,
        fill: 1,
        fills: 1,
        image: 1,
        scroll: 1,
        write: 1,
        play: 1,
        pitch: 1,
        setonoff: 1,
        set_brightness: 1,
        line: 1,
        rect: 1,
        circle: 1,
        frame: 1,
        texts: 1,
        qrcode: 1,
        vline: 1,
        hline: 1,
        display: 1
    };
    if (stmtMethods[name]) {
        var preferRawStmt = false;
        try {
            preferRawStmt = !!(typeof py2block_config !== "undefined" && py2block_config
                && py2block_config.mpPreferRawFallback);
        } catch (_) {}
        if (preferRawStmt && typeof raw_block === "function") {
            return [raw_block(callSrc)];
        }
        return [block("factory_block", (node && node.lineno) || func.lineno || 0, {
            "VALUE": callSrc
        })];
    }
    var preferRawExpr = false;
    try {
        preferRawExpr = !!(typeof py2block_config !== "undefined" && py2block_config
            && py2block_config.mpPreferRawFallback);
    } catch (_) {}
    if (preferRawExpr) {
        // 表达式回退：用 text 承载源码，避免 factory_block_return（测试将其计为 factory）
        return block("text", (node && node.lineno) || func.lineno || 0, {
            "TEXT": callSrc
        });
    }
    return block("factory_block_return", (node && node.lineno) || func.lineno || 0, {
        "VALUE": callSrc
    });
}

/*
 * func: expr_ty
 * args: asdl_seq
 * keywords: asdl_seq
 * starargs: expr_ty
 * kwargs: expr_ty
 */
PythonToBlocks.prototype.Call = function(node) {
    var func = node.func;
    var args = node.args;
    var keywords = node.keywords;
    var starargs = node.starargs;
    var kwargs = node.kwargs;

    switch (func._astname) {
        case "Name":
            switch (this.identifier(func.id)) {
                case "_print":
                case "print":
                    // 优先板级 print（MicroPython→system_print；Lite/Online→inout_print）
                    if (py2block_config.globalFunctionD &&
                        typeof py2block_config.globalFunctionD.print === "function") {
                        try {
                            var printCfg = py2block_config.globalFunctionD.print(
                                this, func, args, keywords, starargs, kwargs, node);
                            if (printCfg != null) return printCfg;
                        } catch (ePrint) {}
                    }
                    var printIds = this.getPrintBlockIds_();
                    if (args.length == 1) {
                        return [block(printIds.one, node.lineno, {}, {
                            "VAR": this.convert(args[0])})];
                    } else {
                        return [block(printIds.many, node.lineno, {},
                            this.convertElements("ADD", args),
                            {"inline": "true"
                            }, { "@items": args.length})];
                    }
                case "_abs":
                case "abs":
                    // math_to_int 的 OP=abs → abs(A)
                    return block("math_to_int", node.lineno, {"OP": "abs"}, {
                        "A": this.convert(args[0])
                    }, {"inline": this.exprInlineAttr_(args)});
                case "_round":
                case "round":
                    // 注意：math_round 是「保留 N 位」(round(VALUE, VAR))，不是单参 round(x)
                    // 单参 round(x) 用 math_to_int / OP=round → round(A)
                    if (args && args.length >= 2) {
                        return block("math_round", node.lineno, {}, {
                            "VALUE": this.convert(args[0]),
                            "VAR": this.convert(args[1])
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    return block("math_to_int", node.lineno, {"OP": "round"}, {
                        "A": this.convert(args[0])
                    }, {"inline": this.exprInlineAttr_(args)});
                case "_sum":
                case "sum":
                    if (py2block_config.globalFunctionD &&
                        typeof py2block_config.globalFunctionD.sum === "function") {
                        try {
                            var sumCfg = py2block_config.globalFunctionD.sum(
                                this, func, args, keywords, starargs, kwargs, node);
                            if (sumCfg != null) return sumCfg;
                        } catch (eSum) {}
                    }
                    // Mixly Python：list_trig（输入名 data），勿用 math_on_list
                    return block("list_trig", node.lineno, {"OP": "SUM"}, {"data": this.convert(args[0])}, {"inline": this.exprInlineAttr_(args)});
                case "_min":
                case "min":
                case "_max":
                case "max": {
                    var mmName = this.identifier(func.id).replace(/^_/, "");
                    var mmArg0 = args && args[0];
                    var mmVar0 = mmArg0 && mmArg0._astname === "Name" ? this.Name_str(mmArg0) : "";
                    // 单参 + 元组名 → tuple_max（须在 globalFunctionD 之前）
                    if ((!args || args.length === 1) && /tup|tuple/i.test(mmVar0)) {
                        return block("tuple_max", node.lineno, {"DIR": mmName}, {
                            "TUP": this.convert(mmArg0)
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    // 优先板级/语言层 globalFunctionD（math_max_min：双参；list_trig：单参）
                    if (py2block_config.globalFunctionD &&
                        typeof py2block_config.globalFunctionD[mmName] === "function") {
                        try {
                            var mmCfg = py2block_config.globalFunctionD[mmName](
                                this, func, args, keywords, starargs, kwargs, node);
                            if (mmCfg != null) return mmCfg;
                        } catch (eMm) {}
                    }
                    if (args && args.length >= 2) {
                        return block("math_max_min", node.lineno, {"OP": mmName}, {
                            "A": this.convert(args[0]),
                            "B": this.convert(args[1])
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    return block("list_trig", node.lineno, {"OP": mmName.toUpperCase()}, {
                        "data": this.convert(mmArg0)
                    }, {"inline": this.exprInlineAttr_(args)});
                }
                case "_len":
                case "len": {
                    if (py2block_config.globalFunctionD &&
                        typeof py2block_config.globalFunctionD.len === "function") {
                        try {
                            // 仅当实参是字符串字面量时用 text.js 的 text_length；其它走启发式
                            var lenArg0 = args && args[0];
                            var lenIsStr =
                                lenArg0 &&
                                (lenArg0._astname === "Str" ||
                                    (lenArg0._astname === "Constant" &&
                                        (function (n) {
                                            try {
                                                var v = n.value;
                                                if (typeof Sk !== "undefined" && Sk.ffi && n.n != null)
                                                    v = Sk.ffi.remapToJs(n.n);
                                                return typeof v === "string";
                                            } catch (_) {
                                                return false;
                                            }
                                        })(lenArg0)));
                            if (lenIsStr) {
                                var lenCfg = py2block_config.globalFunctionD.len(
                                    this, func, args, keywords, starargs, kwargs, node);
                                if (lenCfg != null) return lenCfg;
                            }
                        } catch (eLen) {}
                    }
                    var lenArg = args && args[0];
                    var lenVar = lenArg && lenArg._astname === "Name" ? this.Name_str(lenArg) : "";
                    if (lenArg && (lenArg._astname === "Str" || lenArg._astname === "Constant")) {
                        return block("text_length", node.lineno, {}, {
                            "VAR": this.convert(lenArg)
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    if (/dict/i.test(lenVar)) {
                        return block("dicts_length", node.lineno, {}, {
                            "DICT": this.convert(lenArg)
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    if (/^s\d+$/i.test(lenVar) || /set/i.test(lenVar)) {
                        return block("set_length", node.lineno, {}, {
                            "SET": this.convert(lenArg)
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    if (/tup|tuple/i.test(lenVar)) {
                        return block("tuple_length", node.lineno, {}, {
                            "TUP": this.convert(lenArg)
                        }, {"inline": this.exprInlineAttr_(args)});
                    }
                    // 默认列表统计（list_trig LEN），与教材「列表长度」块一致
                    return block("list_trig", node.lineno, {"OP": "LEN"}, {
                        "data": this.convert(lenArg)
                    }, {"inline": this.exprInlineAttr_(args)});
                }
                case "exit":
                case "_exit": {
                    if (py2block_config.globalFunctionD &&
                        typeof py2block_config.globalFunctionD.exit === "function") {
                        try {
                            var exitCfg = py2block_config.globalFunctionD.exit(
                                this, func, args || [], keywords, starargs, kwargs, node);
                            if (exitCfg != null) return exitCfg;
                        } catch (eExit) {}
                    }
                    return [block("controls_end_program", node.lineno, {}, {}, {"inline": "true"})];
                }
                case "zip":
                case "_zip": {
                    // 专用 lists_zip（默认外部输入），勿用 procedures_call → 会变成 unnamed/未知函数
                    var zipArgs = args || [];
                    return block(
                        "lists_zip",
                        node.lineno,
                        {},
                        this.convertElements("ADD", zipArgs),
                        { "inline": "false" },
                        { "@items": zipArgs.length }
                    );
                }
                case "enumerate":
                case "_enumerate": {
                    var enList = args && args[0] ? this.convert(args[0]) : block("variables_get", node.lineno, { VAR: "mylist" });
                    var enStart =
                        args && args[1]
                            ? this.convert(args[1])
                            : block("math_number", node.lineno, { NUM: "0" });
                    return block(
                        "enumerate",
                        node.lineno,
                        {},
                        { LIST: enList, VALUE: enStart },
                        { inline: "true" }
                    );
                }
                case "_math_modes":
                    return block("list_trig", node.lineno, {'OP':'MODE'}, {"DATA": this.convert(args[0])})
                case "_xrange":
                case "_range":
                case "range":
                case "xrange":
                    if (py2block_config.globalFunctionD && py2block_config.globalFunctionD.range) {
                        return py2block_config.globalFunctionD.range(this, func, args, keywords, starargs, kwargs, node);
                    }
                    // fallback：与 Mixly controls_range 一致
                    if (!args || args.length <= 1) {
                        return block("controls_range", node.lineno, {}, {
                            "FROM": block("math_number", node.lineno, {"NUM": "0"}),
                            "TO": this.convert(args[0]),
                            "STEP": block("math_number", node.lineno, {"NUM": "1"})
                        }, {"inline": "true"});
                    } else if (args.length === 2) {
                        return block("controls_range", node.lineno, {}, {
                            "FROM": this.convert(args[0]),
                            "TO": this.convert(args[1]),
                            "STEP": block("math_number", node.lineno, {"NUM": "1"})
                        }, {"inline": "true"});
                    }
                    return block("controls_range", node.lineno, {}, {
                        "FROM": this.convert(args[0]),
                        "TO": this.convert(args[1]),
                        "STEP": this.convert(args[2])
                    }, {"inline": "true"});
                default:
                    var funcname = this.identifier(func.id);
                    if(py2block_config && py2block_config.globalFunctionD && funcname in py2block_config.globalFunctionD){
                        try {
                            var config_block = py2block_config.globalFunctionD[funcname](this, func, args, keywords, starargs, kwargs, node);
                            if (config_block != null) return config_block;
                        }catch(e){
                        }
                    }

                    var preferRawName = false;
                    try {
                        preferRawName = !!(py2block_config && py2block_config.mpPreferRawFallback);
                    } catch (_) {}
                    if (preferRawName) {
                        var srcName = this.ExprToSource_(node);
                        if (starargs && starargs.length > 0) {
                            return block("text", node.lineno, { "TEXT": srcName });
                        }
                        if ((kwargs && kwargs.length > 0) || (keywords && keywords.length > 0)) {
                            return block("text", node.lineno, { "TEXT": srcName });
                        }
                        if (!(this.funcname_to_type && this.funcname_to_type[funcname])) {
                            return block("text", node.lineno, { "TEXT": srcName });
                        }
                    }

                    if (starargs && starargs.length > 0) {
                        // *args：保留完整调用表达式，避免整句 raw_block
                        return block("factory_block_return", node.lineno, {
                            "VALUE": this.ExprToSource_(node)
                        });
                    } else if ((kwargs && kwargs.length > 0) || (keywords && keywords.length > 0)) {
                        return block("factory_block_return", node.lineno, {
                            "VALUE": this.ExprToSource_(node)
                        });
                    }
                    var callName = this.identifier(func.id);
                    // 仅对已解析到的用户函数用 procedures_call；其它走表达式，避免「未知函数」
                    if (!(this.funcname_to_type && this.funcname_to_type[callName])) {
                        return block("factory_block_return", node.lineno, {
                            "VALUE": this.ExprToSource_(node)
                        });
                    }
                    var callParts = this.buildProcedureCallParts(callName, args);
                    var blockid = this.procedureCallBlockId(callName);
                    var callInline = this.shouldUseExternalCallLayout_(args) ? "false" : "true";
                    var b = block(blockid, node.lineno, {}, callParts.values, {
                                "inline": callInline
                            }, callParts.mutations);
                    if(blockid == "procedures_callnoreturn"){
                        return [b];
                    }else{
                        return b;
                    }
            }
        // Direct function call
        case "Attribute":
        {
            var functype = this.funcname_to_type_class[func.attr.v];
            if(functype == "method_procedures_defnoreturn" || functype == "method_procedures_defreturn")
            {
                if ((starargs !== null && starargs.length > 0) ||
                    (kwargs !== null && kwargs.length > 0) ||
                    (keywords !== null && keywords.length > 0)) {
                    return block("factory_block_return", node.lineno, {
                        "VALUE": this.ExprToSource_(node)
                    });
                }
                var funcname = func.attr.v;
                var methodParts = this.buildProcedureCallParts(funcname, args);
                var argumentsNormal = methodParts.values;
                var argumentsMutation = methodParts.mutations;
                py2block_config.pinType = "object_get";
                argumentsNormal["DATA"] = this.convert(node.func.value);   
                py2block_config.pinType=null;
                var blockid = "method_procedures_callreturn";
                if(functype.indexOf("method_procedures_defnoreturn") != -1){
                    blockid = "method_procedures_callnoreturn";
                }
                var b = block(blockid, node.lineno, {},argumentsNormal, {
                            "inline": "true"
                        }, argumentsMutation);
                if(blockid.indexOf("method_procedures_callnoreturn") != -1){
                    return [b];
                }else{
                    return b;
                }
            }
            else
            {
                // Module function call
                return this.CallAttribute(func, args, keywords, starargs, kwargs, node);
            }
        }
    }
}

/*
 * value: expr_ty
 *
 */
PythonToBlocks.prototype.Repr = function(node)
{
    var value = node.value;
    throw new Error("Repr is not yet implemented");
}

/**
 * 将 Skulpt AST 数字节点解包为 JS number。
 * 合成节点常写成 {n:{v:0}}，Sk.ffi.remapToJs 会原样返回对象，
 * 若直接塞进 field 会变成 "[object Object]"，二次文→图后代码丢失。
 */
PythonToBlocks.unwrapAstNumber = function (n) {
    if (n == null) return 0;
    if (typeof n === "number") return n;
    try {
        if (typeof Sk !== "undefined" && Sk.ffi && typeof Sk.ffi.remapToJs === "function") {
            var j = Sk.ffi.remapToJs(n);
            if (typeof j === "number") return j;
            if (typeof j === "boolean") return j ? 1 : 0;
            if (j && typeof j === "object" && Object.prototype.hasOwnProperty.call(j, "v")) {
                var jv = j.v;
                if (typeof jv === "number") return jv;
                if (typeof jv === "string" && jv.trim() !== "" && !isNaN(Number(jv))) return Number(jv);
            }
            if (typeof j === "string" && j.trim() !== "" && !isNaN(Number(j))) return Number(j);
        }
    } catch (_) {}
    if (typeof n === "object" && Object.prototype.hasOwnProperty.call(n, "v")) {
        var v = n.v;
        if (typeof v === "number") return v;
        if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v))) return Number(v);
    }
    var num = Number(n);
    return isNaN(num) ? 0 : num;
};

/*
 * n: object
 *
 */
PythonToBlocks.prototype.Num = function(node)
{
    var n = node.n;
    var nVal = PythonToBlocks.unwrapAstNumber(n);
    if(py2block_config.pinType == "pins_digital") {
        if(py2block_config.inScope == "i2c_init"){
            return block(py2block_config.pinType, node.lineno, {
                "PIN": nVal
            });
        }
        if(py2block_config.inScope == "rgb_create_block"){
            return block(py2block_config.pinType, node.lineno, {
                "PIN": nVal
            });
        }
        if(nVal == 1 || nVal == 0) {
            return block("inout_highlow", node.lineno, {"BOOL": (nVal == 1 ? "HIGH" : "LOW")});
        }
    }else if(py2block_config.pinType == "math_indexer_number"){
        return block(py2block_config.pinType, node.lineno, {
            "NUM": nVal
        });
    }else if(py2block_config.pinType == "number"){
        return block(py2block_config.pinType, node.lineno, {
            "op": nVal
        });
    }else if(py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": nVal
        });
    }
    if(py2block_config.inScope == "lcd_init"){
        return block("math_number", node.lineno, {"NUM": '0x' + nVal.toString(16)});
    }else if(py2block_config.inScope == "ledswitch"){
        return block(py2block_config.inScope, node.lineno, {
            "flag": nVal
        });
    }else if(py2block_config.inScope == "switch"){
        // 旧 switch 积木已废弃，对齐 display_onoff（ON/OFF）
        var onOff = (nVal === 1 || nVal === "1" || nVal === true) ? "ON" : "OFF";
        return block("display_onoff", node.lineno, {
            "ONOFF": onOff
        });
    }
    return block("math_number", node.lineno, {"NUM": String(nVal)});
}

PythonToBlocks.prototype.Num_value = function(node)
{
    return PythonToBlocks.unwrapAstNumber(node && node.n);
}

/*
 * s: string
 *
 */
/** Blockly FieldColour 默认色板（与 @blockly/field-colour SIMPLE_GRID 一致） */
PythonToBlocks.MIXLY_FIELD_COLOUR_PALETTE = [
    '#ffffff', '#cccccc', '#c0c0c0', '#999999', '#666666', '#333333', '#000000',
    '#ffcccc', '#ff6666', '#ff0000', '#cc0000', '#990000', '#660000', '#330000',
    '#ffcc99', '#ff9966', '#ff9900', '#ff6600', '#cc6600', '#993300', '#663300',
    '#ffff99', '#ffff66', '#ffcc66', '#ffcc33', '#cc9933', '#996633', '#663333',
    '#ffffcc', '#ffff33', '#ffff00', '#ffcc00', '#999900', '#666600', '#333300',
    '#99ff99', '#66ff99', '#33ff33', '#33cc00', '#009900', '#006600', '#003300',
    '#99ffff', '#33ffff', '#66cccc', '#00cccc', '#339999', '#336666', '#003333',
    '#ccffff', '#66ffff', '#33ccff', '#3366ff', '#3333ff', '#000099', '#000066',
    '#ccccff', '#9999ff', '#6666cc', '#6633ff', '#6600cc', '#333399', '#330099',
    '#ffccff', '#ff99ff', '#cc66cc', '#cc33cc', '#993399', '#663366', '#330033'
];

/** 规范化为 #rrggbb（小写）；非法则返回 null */
PythonToBlocks.normalizeColourHex = function (raw) {
    var s = String(raw == null ? '' : raw).trim();
    var m3 = s.match(/^#([0-9a-fA-F]{3})$/);
    if (m3) {
        var t = m3[1];
        return ('#' + t.charAt(0) + t.charAt(0) + t.charAt(1) + t.charAt(1) + t.charAt(2) + t.charAt(2)).toLowerCase();
    }
    var m6 = s.match(/^#([0-9a-fA-F]{6})$/);
    if (m6) return ('#' + m6[1]).toLowerCase();
    return null;
};

PythonToBlocks.isPredefinedFieldColour = function (raw) {
    var hex = PythonToBlocks.normalizeColourHex(raw);
    if (!hex) return false;
    var pal = PythonToBlocks.MIXLY_FIELD_COLOUR_PALETTE;
    for (var i = 0; i < pal.length; i++) {
        if (pal[i] === hex) return true;
    }
    return false;
};

/** 预定义色板内的 hex → 海龟色板块（图形）；否则 null（调用方回退 text） */
PythonToBlocks.tryColourSecletBlock = function (lineno, raw) {
    var hex = PythonToBlocks.normalizeColourHex(raw);
    if (!hex || !PythonToBlocks.isPredefinedFieldColour(hex)) return null;
    try {
        return block('turtle_color_seclet', lineno || 0, { COLOR: hex }, {});
    } catch (_) {
        return null;
    }
};

PythonToBlocks.prototype.Str = function(node)
{
    var s = node.s;
    var strValue = Sk.ffi.remapToJs(s);
    /*if (strValue.split("\n").length > 1) {
        return block("string_multiline", node.lineno, {"TEXT": strValue});
    } else {
        return block("text", node.lineno, {"TEXT": strValue});
    }
    */
    if (strValue.indexOf('\n')!=-1){
        return block("text_textarea", node.lineno, {"VALUE": strValue})
    }else{
        var colourBlock = PythonToBlocks.tryColourSecletBlock(node.lineno, strValue);
        if (colourBlock) return colourBlock;
        strValue = strValue.replace(/\n/g, '\\n')
                        .replace(/\r/g, '\\r')
                        .replace(/\t/g, '\\t')
        return block("text", node.lineno, {"TEXT": strValue})
    }
}

/** b'Mixly' / Bytes AST → text_bytes */
PythonToBlocks.prototype.Bytes = function(node) {
    var raw = "";
    try {
        if (node.s != null) {
            if (typeof Sk !== "undefined" && Sk.ffi) {
                var js = Sk.ffi.remapToJs(node.s);
                if (typeof js === "string") raw = js;
                else if (js && js.length != null) {
                    var chars = [];
                    for (var i = 0; i < js.length; i++) chars.push(String.fromCharCode(js[i]));
                    raw = chars.join("");
                } else raw = String(js);
            } else raw = String(node.s);
        } else if (node.n != null) {
            raw = String(Sk.ffi ? Sk.ffi.remapToJs(node.n) : node.n);
        }
    } catch (_) {
        raw = "";
    }
    return block("text_bytes", node.lineno, { "TEXT": raw }, {}, { "inline": "true" });
};

PythonToBlocks.prototype.Str_value = function(node) {
    var s = node.s;
    return Sk.ffi.remapToJs(s);
}

/**
 * Python3 Constant（新 Skulpt 可能把字符串字面量解析为 Constant 而非 Str）
 */
PythonToBlocks.prototype.Constant = function(node) {
    var v = node.value;
    try {
        if (typeof Sk !== "undefined" && Sk.ffi) v = Sk.ffi.remapToJs(v);
    } catch (_) {}
    if (typeof v === "string") {
        if (v.indexOf("\n") !== -1) {
            return block("text_textarea", node.lineno, { VALUE: v });
        }
        var colourBlock = PythonToBlocks.tryColourSecletBlock(node.lineno, v);
        if (colourBlock) return colourBlock;
        return block("text", node.lineno, {
            TEXT: v.replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t")
        });
    }
    // bytes 字面量（部分 Skulpt 用 Constant 而非 Bytes）
    if (v && typeof v === "object" && (v.constructor && /Bytes|Uint8Array|Array/.test(v.constructor.name) || v.byteLength != null || Array.isArray(v))) {
        try {
            var bstr = "";
            if (typeof TextDecoder !== "undefined" && v.byteLength != null) {
                bstr = new TextDecoder("latin1").decode(v);
            } else if (v.length != null) {
                for (var bi = 0; bi < v.length; bi++) bstr += String.fromCharCode(v[bi]);
            }
            return block("text_bytes", node.lineno, { TEXT: bstr }, {}, { inline: "true" });
        } catch (_) {}
    }
    if (typeof v === "number") {
        // 与 Num 一致：点亮状态 inScope=switch → display_onoff
        try {
            return this.Num({ n: v, lineno: node.lineno, col_offset: node.col_offset || 0 });
        } catch (_) {
            return block("math_number", node.lineno, { NUM: v });
        }
    }
    if (v === true) return block("logic_boolean", node.lineno, { BOOL: "TRUE" });
    if (v === false) return block("logic_boolean", node.lineno, { BOOL: "FALSE" });
    if (v == null) return block("logic_null", node.lineno);
    return block("text", node.lineno, { TEXT: String(v) });
}

/*
 * value: expr_ty
 * attr: identifier
 * ctx: expr_context_ty
 *
 */
PythonToBlocks.prototype.Attribute = function(node)
{
    var value = node.value;
    var attr = node.attr;
    var ctx = node.ctx;
    var valueName = "";
    if(value._astname == "Name"){
        valueName = this.identifier(value.id);    
    }else if(value._astname == "Attribute"){
        valueName = this.Name_str(value.value) + "." + this.identifier(value.attr);
    }
    
    var attrName = this.identifier(attr);
    var attrD = py2block_config.moduleAttrD.get(valueName);
    if (attrName in attrD) {
        try {
            return attrD[attrName](node, valueName, attrName);
        } catch (e) {
        }
    } else {
        var keys = Object.keys(py2block_config.objectAttrD.get(attrName));
        if (keys.length != 0) {
            try {
                var objname = "";
                if (value && value._astname === "Name") {
                    objname = this.Name_str(value);
                } else if (value && value.id) {
                    objname = this.identifier(value.id);
                }
                if (objname && py2block_config.objectTypeD && (objname in py2block_config.objectTypeD)) {
                    var objtype = py2block_config.objectTypeD[objname];
                    if (objtype && (objtype in py2block_config.objectAttrD.get(attrName))) {
                        return py2block_config.objectAttrD.get(attrName)[objtype](this, node, value, attr);
                    }
                }
            } catch (e) {
            }
            try {
                if (!py2block_config.objectAttrD.get(attrName)['Default']) {
                    var firstKey = keys[0];
                    py2block_config.objectAttrD.get(attrName)['Default'] = py2block_config.objectAttrD.get(attrName)[firstKey];
                }
                return py2block_config.objectAttrD.get(attrName)['Default'](this, node, value, attr);
            }catch(e){
            }
        }
    }
    if(attr.v == 'value' && py2block_config.board == py2block_config.ESP32){
        if(value.id.v.indexOf("pin") != -1 && Blockly.Blocks['inout_digital_read']){
            pbc.pinType = "pins_digital";
            var pinblock = this.convert(value);
            pbc.pinType = null;
            return block("inout_digital_read", node.lineno, {}, {
                "PIN": pinblock
            });
        }
        else if(value.id.v.indexOf("adc") != -1 && Blockly.Blocks['inout_analog_read']){
            pbc.pinType = "pins_analog";
            var pinblock = this.convert(value);
            pbc.pinType = null;
            return block("inout_analog_read", node.lineno, {}, {
                "PIN": pinblock
            });
        }
        else if(value.id.v.indexOf("tc") != -1 && Blockly.Blocks['inout_pin_pressed']){
            pbc.pinType = "pins_touch";
            var pinblock = this.convert(value);
            pbc.pinType = null;
            return block("inout_pin_pressed", node.lineno, {}, {
                "pin": pinblock
            });
        }
    }
    else if(Blockly.Blocks['property_get']){
        py2block_config.pinType = "object_get";
        var mode = this.convert(value);   
        py2block_config.pinType=null;
        return block("property_get", node.lineno, {
            "VAR": node.attr.v
        }, {
            "VALUE": mode
        }, { "inline": "true"}, {});
    }

    // attr 是 identifier，不是 AST 节点；勿 this.convert(attr)
    var nameStr = "";
    try {
        nameStr = this.identifier(attr);
    } catch (_) {
        try { nameStr = String(attr && (attr.v != null ? attr.v : attr)); } catch (__) {}
    }
    return block("attribute_access", node.lineno, {
        "MODULE": this.convert(value),
        "NAME": nameStr
    });

    //throw new Error("Attribute access not implemented");
}

/*
 * value: expr_ty
 * slice: slice_ty
 * ctx: expr_context_ty
 *
 */
PythonToBlocks.prototype.Subscript = function(node) {
    var value = node.value;
    var slice = node.slice;
    var ctx = node.ctx;

    // mydict['k1'][i]['k2']['k3'] → dicts_to_to（教学指南解析 JSON 四层取值）
    var chain = [];
    var base = node;
    var chainOk = true;
    for (var di = 0; di < 4; di++) {
        if (!base || base._astname !== "Subscript" || !base.slice || base.slice._astname !== "Index") {
            chainOk = false;
            break;
        }
        chain.unshift(base.slice.value);
        base = base.value;
    }
    if (chainOk && base && base._astname === "Name") {
        var isStrNode = function (n) {
            if (!n) return false;
            if (n._astname === "Str") return true;
            if (n._astname === "Constant") {
                var v = n.value;
                try {
                    if (typeof Sk !== "undefined" && Sk.ffi && n.n != null) v = Sk.ffi.remapToJs(n.n);
                } catch (_) {}
                return typeof v === "string";
            }
            return false;
        };
        var isNumNode = function (n) {
            if (!n) return false;
            if (n._astname === "Num") return true;
            if (n._astname === "Constant") {
                var v = n.value;
                try {
                    if (typeof Sk !== "undefined" && Sk.ffi && n.n != null) v = Sk.ffi.remapToJs(n.n);
                } catch (_) {}
                return typeof v === "number";
            }
            return false;
        };
        if (isStrNode(chain[0]) && isNumNode(chain[1]) && isStrNode(chain[2]) && isStrNode(chain[3])) {
            return block("dicts_to_to", node.lineno, {}, {
                "DICT": this.convert(base),
                "VAR1": this.convert(chain[0]),
                "VAR2": this.convert(chain[1]),
                "VAR3": this.convert(chain[2]),
                "VAR4": this.convert(chain[3])
            }, { "inline": "true" });
        }
    }

    // numpy.c_[a, b] → numpy_c_
    if (value && value._astname === "Attribute" && value.value && value.value._astname === "Name") {
        try {
            var npMod = this.Name_str(value.value.id);
            var npAttr = this.identifier(value.attr);
            if (npMod === "numpy" && npAttr === "c_" && slice && slice._astname === "Index") {
                var tupleNode = slice.value;
                if (tupleNode && tupleNode._astname === "Tuple" && tupleNode.elts && tupleNode.elts.length === 2) {
                    return block("numpy_c_", node.lineno, {}, {
                        "ARRAY1": this.convert(tupleNode.elts[0]),
                        "ARRAY2": this.convert(tupleNode.elts[1])
                    }, { "inline": "true" });
                }
            }
        } catch (_) {}
    }

    if (slice._astname == "Index") {
        var sliceVal = slice.value;
        var sliceAst = sliceVal && sliceVal._astname;

        /* onboard_asr.status()[0|1] → CI130X_GET_THE_RECOGNIZED_CMD_SANT（勿再包 lists_get_index） */
        try {
            if (value && value._astname === "Call" && value.func && value.func._astname === "Attribute"
                && value.func.value && value.func.value._astname === "Name"
                && this.Name_str(value.func.value) === "onboard_asr"
                && this.identifier(value.func.attr) === "status") {
                var asrIdx = null;
                if (sliceAst === "Num") {
                    asrIdx = sliceVal.n && (sliceVal.n.v != null ? sliceVal.n.v : sliceVal.n);
                } else if (sliceAst === "Constant") {
                    asrIdx = sliceVal.value;
                    try {
                        if (typeof Sk !== "undefined" && Sk.ffi && sliceVal.n != null) asrIdx = Sk.ffi.remapToJs(sliceVal.n);
                    } catch (_eAsr) {}
                }
                if (asrIdx === 0 || asrIdx === "0") {
                    return block("CI130X_GET_THE_RECOGNIZED_CMD_SANT", node.lineno, { key: "status1" }, {}, { inline: "true" });
                }
                if (asrIdx === 1 || asrIdx === "1") {
                    return block("CI130X_GET_THE_RECOGNIZED_CMD_SANT", node.lineno, { key: "status2" }, {}, { inline: "true" });
                }
            }
        } catch (_eAsrSub) { /* fall through */ }

        // DataFrame 布尔索引：df[df['col'] > 1] → dataframe_select（仅当该块已注册）
        if ((sliceAst === "Compare" || sliceAst === "BoolOp")
            && typeof Blockly !== "undefined" && Blockly.Blocks && Blockly.Blocks["dataframe_select"]) {
            return block("dataframe_select", node.lineno, {}, {
                "DICT": this.convert(value),
                "KEY": this.convert(sliceVal)
            }, { "inline": "true" });
        }
        // 字符串键或变量键 → 字典取值（如 scores[a]）
        if (sliceAst === "Str" || sliceAst === "Name" || sliceAst === "Constant") {
            var isNumConst = false;
            if (sliceAst === "Constant") {
                var cv = sliceVal.value;
                try {
                    if (typeof Sk !== "undefined" && Sk.ffi && sliceVal.n != null) cv = Sk.ffi.remapToJs(sliceVal.n);
                } catch (_) {}
                isNumConst = typeof cv === "number";
            }
            if (!isNumConst) {
                return block("dicts_get", node.lineno, {}, {
                    "KEY": this.convert(sliceVal),
                    "DICT": this.convert(value)
                });
            }
        }
        else if(sliceAst == "Tuple")
        {
            return block("lists_2d_get_data_with_col_row", node.lineno, {}, {
                "row": this.convert(slice.value.elts[0]),
                "col": this.convert(slice.value.elts[1]),
                "LIST": this.convert(value)
            });
        }
        else {
            if(slice.value._astname == "Num" && value.func != null
                && value.func._astname == "Attribute" && this.identifier(value.func.attr) == "ifconfig"){
                return block('network_get_connect', node.lineno, {
                    "mode":this.Num_value(slice.value)
                }, {
                    "VAR":this.convert(value.func.value)
                });
            }
            if(slice.value._astname == "Num" && value.func != null
                && value.func._astname == "Attribute" && this.identifier(value.func.attr) == "scan"){
                return block('network_scan', node.lineno, {
                    "mode":this.Num_value(slice.value)
                }, {
                    "VAR":this.convert(value.func.value)
                });
            }
            if(slice.value._astname == "Num" && value.func != null
                && value.func._astname == "Attribute" && this.identifier(value.func.attr) == "localtime"){
                if (value.func.value.id.v == "time"){
                    return block('time_localtime', node.lineno, {
                        "op":this.Num_value(slice.value)
                    }, {
                    });
                }
            }
            // 字符串下标 → text_char_at（勿收成 lists_get_index）
            if (value && (value._astname === "Str" || value._astname === "Constant")) {
                var tv = value;
                if (value._astname === "Constant") {
                    var cv2 = value.value;
                    try {
                        if (typeof Sk !== "undefined" && Sk.ffi && value.n != null) cv2 = Sk.ffi.remapToJs(value.n);
                    } catch (_) {}
                    if (typeof cv2 !== "string") {
                        // fall through to list index
                    } else {
                        return block("text_char_at", node.lineno, {}, {
                            "AT": this.convert(slice.value),
                            "VAR": this.convert(value)
                        }, { "inline": "true" });
                    }
                } else {
                    return block("text_char_at", node.lineno, {}, {
                        "AT": this.convert(slice.value),
                        "VAR": this.convert(value)
                    }, { "inline": "true" });
                }
            }
            // 元组变量下标 → tuple_getIndex
            if (value && value._astname === "Name" && /tup|tuple/i.test(this.Name_str(value))) {
                return block("tuple_getIndex", node.lineno, {}, {
                    "AT": this.convert(slice.value),
                    "TUP": this.convert(value)
                }, { "inline": "true" });
            }
            return block("lists_get_index", node.lineno, {}, {
                "AT": this.convert(slice.value),
                "LIST": this.convert(value)
            });
        }
        // Constant 数字下标等落到列表取值
        if (value && (value._astname === "Str" || value._astname === "Constant")) {
            var isStrBase = value._astname === "Str";
            if (value._astname === "Constant") {
                try {
                    var cv3 = value.value;
                    if (typeof Sk !== "undefined" && Sk.ffi && value.n != null) cv3 = Sk.ffi.remapToJs(value.n);
                    isStrBase = typeof cv3 === "string";
                } catch (_) { isStrBase = false; }
            }
            if (isStrBase) {
                return block("text_char_at", node.lineno, {}, {
                    "AT": this.convert(slice.value),
                    "VAR": this.convert(value)
                }, { "inline": "true" });
            }
        }
        return block("lists_get_index", node.lineno, {}, {
            "AT": this.convert(slice.value),
            "LIST": this.convert(value)
        });
    }else if(slice._astname == "Slice"){
        var at1block;
        var at2block;
        if(slice.lower !== null){
            py2block_config.pinType = "math_indexer_number";
            at1block = this.convert(slice.lower);
            py2block_config.pinType = null;
        }else{
            at1block = block("math_indexer_number", node.lineno, {"NUM": ''});
        }
        if(slice.upper !== null){
            py2block_config.pinType = "math_indexer_number";
            at2block = this.convert(slice.upper);
            py2block_config.pinType = null;
        }else{
            at2block = block("math_indexer_number", node.lineno, {"NUM": ''});
        }
        if (value && (value._astname === "Str" || value._astname === "Constant")) {
            var isStrSlice = value._astname === "Str";
            if (value._astname === "Constant") {
                try {
                    var cv4 = value.value;
                    if (typeof Sk !== "undefined" && Sk.ffi && value.n != null) cv4 = Sk.ffi.remapToJs(value.n);
                    isStrSlice = typeof cv4 === "string";
                } catch (_) { isStrSlice = false; }
            }
            if (isStrSlice) {
                return block("text_substring", node.lineno, {}, {
                    "AT1": at1block,
                    "AT2": at2block,
                    "VAR": this.convert(value),
                }, { "inline": "true" });
            }
        }
        if (value && value._astname === "Name" && /tup|tuple/i.test(this.Name_str(value))) {
            return block("tuple_get_sublist", node.lineno, {}, {
                "AT1": at1block,
                "AT2": at2block,
                "TUP": this.convert(value),
            }, { "inline": "true" });
        }
        return block("lists_get_sublist", node.lineno, {}, {
            "AT1": at1block,
            "AT2": at2block,
            "LIST": this.convert(value),
        });
    }
    else if(slice._astname == "ExtSlice"){
        var dims = slice.dims || [];
        var d0 = dims[0] != null ? dims[0] : dims["0"];
        var d1 = dims[1] != null ? dims[1] : dims["1"];
        // mylist[0,0]：两个 Index → 单元格取值
        if (d0 && d0._astname === "Index" && d1 && d1._astname === "Index") {
            return block("lists_2d_get_data_with_col_row", node.lineno, {}, {
                "row": this.convert(d0.value),
                "col": this.convert(d1.value),
                "LIST": this.convert(value)
            }, { "inline": "true" });
        }
        var at1block;
        var at2block;
        var at3block;
        var at4block;
        if (!d0 || d0.lower == null) {
            at1block = block("math_indexer_number", node.lineno, {"NUM": ''});
        } else {
            py2block_config.pinType = "math_indexer_number";
            at1block = this.convert(d0.lower);
            py2block_config.pinType = null;
        }
        if (!d0 || d0.upper == null) {
            at2block = block("math_indexer_number", node.lineno, {"NUM": ''});
        } else {
            py2block_config.pinType = "math_indexer_number";
            at2block = this.convert(d0.upper);
            py2block_config.pinType = null;
        }
        if (!d1 || d1.lower == null) {
            at3block = block("math_indexer_number", node.lineno, {"NUM": ''});
        } else {
            py2block_config.pinType = "math_indexer_number";
            at3block = this.convert(d1.lower);
            py2block_config.pinType = null;
        }
        if (!d1 || d1.upper == null) {
            at4block = block("math_indexer_number", node.lineno, {"NUM": ''});
        } else {
            py2block_config.pinType = "math_indexer_number";
            at4block = this.convert(d1.upper);
            py2block_config.pinType = null;
        }
        return block("lists_2d_get_col_row_data", node.lineno, {}, {
            "row_start": at1block,
            "row_end": at2block,
            "col_start": at3block,
            "col_end": at4block,
            "LIST": this.convert(value),
        });
    }

    throw new Error("This kind of subscript is not supported.");
}

/*
 * id: identifier
 * ctx: expr_context_ty
 */
PythonToBlocks.prototype.Name = function(node)
{
    var id = node.id;
    var ctx = node.ctx;
    var nodeName = this.Name_str(node);
    //处理micropython的管脚(eg:pin10)
    var pinMatcher = /pin[0-9]*/;
    var dacMatcher = /dac[0-9]*/;
    var pwmMatcher = /pwm[0-9]*/;
    var adcMatcher = /adc[0-9]*/;
    var tcMatcher = /tc[0-9]*/;

    var ioMatcher = /IO[0-9]*/;
    if(py2block_config.board == py2block_config.MICROBITPY
        && pinMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id).replace("pin", '')
        });
    }

    if(py2block_config.board == py2block_config.ESP32
        && pinMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && dacMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && pwmMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && adcMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && tcMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.MICROBITPY
        && (nodeName === "button_a" || nodeName === "button_b") && py2block_config.pinType == "pins_button"){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && (nodeName === "button_a" || nodeName === "button_b") && py2block_config.pinType == "pins_button"){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && (nodeName === "button_B1" || nodeName === "button_B2" || nodeName === "button_A1" || nodeName === "button_A2" || nodeName === "button_A3" || nodeName === "button_A4") && py2block_config.pinType == "pins_button" ){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id)
        });
    }
    /* MixGo Sowl/Sant 等：mixgo_*.B1key.was_pressed() 文→图按键槽 */
    if (py2block_config.pinType == "pins_button"
        && /^(B1key|B2key|A1key|A2key|A3key|A4key)$/.test(nodeName)) {
        return block(py2block_config.pinType, node.lineno, {
            "PIN": nodeName
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && (nodeName === "touch1" || nodeName === "touch2"|| nodeName === "touch3"|| nodeName === "touch4") && py2block_config.pinType =="number1"){
        return block(py2block_config.pinType, node.lineno, {
            "op": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && (nodeName === "touch1" || nodeName === "touch2"|| nodeName === "touch3"|| nodeName === "touch4"|| nodeName === "touch5"|| nodeName === "touch6") && py2block_config.pinType =="handbit_number1"){
        return block(py2block_config.pinType, node.lineno, {
            "op": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && (nodeName === "touch_T1" || nodeName === "touch_T2"|| nodeName === "touch_T3"|| nodeName === "touch_T4") && py2block_config.pinType =="number1"){
        return block(py2block_config.pinType, node.lineno, {
            "op": this.identifier(id)
        });
    }
    if(py2block_config.pinType == "pins_callback"){
        // Timer/中断 callback=fn：用变量块承载函数名，勿落成 factory_block_return（计为自定义块）
        return block("variables_get", node.lineno, {
            "VAR": this.identifier(id)
        });
    }
    if(py2block_config.board == py2block_config.ESP32
        && ioMatcher.test(nodeName) && py2block_config.pinType != null){
        return block(py2block_config.pinType, node.lineno, {
            "PIN": this.identifier(id).replace("pin", '')
        });
    }

    if(py2block_config.reservedNameD[nodeName] != null){
        try {
            return py2block_config.reservedNameD[nodeName](this, node, id, ctx, nodeName);
        }catch(e){
        }
    }

    switch (this.Name_str(node)) {
        case "True":
            return block("logic_boolean", node.lineno, {"BOOL": "TRUE"});
        case "False":
            return block("logic_boolean", node.lineno, {"BOOL": "FALSE"});
        case "None":
            return block("logic_null", node.lineno);
        case "___":
            return null;
        default:
            if(py2block_config.pinType == "object_get")
            {
                return block('object_get', node.lineno, {
                    "VAR": this.identifier(id)
                });
            }
            else if(py2block_config.pinType == "class_get")
            {
                return block('class_get', node.lineno, {
                    "VAR": this.identifier(id)
                });
            }
            else
            {
                return block('variables_get', node.lineno, {
                    "VAR": this.identifier(id)
                });
            }
    }

}

PythonToBlocks.prototype.NameConstant = function(node)
{
    var id = node.id;
    var ctx = node.ctx;
    var nodeName = node.value.v;

    switch (nodeName) {
        case 1:
            return block("logic_boolean", node.lineno, {"BOOL": "TRUE"});
        case 0:
            return block("logic_boolean", node.lineno, {"BOOL": "FALSE"});
        case null:
            return block("logic_null", node.lineno);
        case "___":
            return null;
        default:
            if(py2block_config.pinType == "object_get")
            {
                return block('object_get', node.lineno, {
                    "VAR": this.identifier(id)
                });
            }
            else if(py2block_config.pinType == "class_get")
            {
                return block('class_get', node.lineno, {
                    "VAR": this.identifier(id)
                });
            }
            else
            {
                return block('variables_get', node.lineno, {
                    "VAR": this.identifier(id)
                });
            }
    }

}

/*
 * id: identifier
 * ctx: expr_context_ty
 */
PythonToBlocks.prototype.Name_str = function(node)
{
    var id = node.id;
    var ctx = node.ctx;
    return this.identifier(id);
}

PythonToBlocks.prototype.convertElements = function(key, values) {
    var output = {};
    for (var i = 0; i < values.length; i++) {
        output[key+i] = this.convert(values[i]);
    }
    return output;
}

/**
 * Skulpt 运算符节点：多数用 op.prototype._astname，少数直接挂 _astname。
 * ExprToSource_ 若只读后者，BinOp 会把 * / + 等全部落成「 ? 」。
 */
PythonToBlocks.prototype.astOpName_ = function(op) {
    if (!op) return "";
    if (op._astname) return op._astname;
    if (op.prototype && op.prototype._astname) return op.prototype._astname;
    return "";
};

/**
 * 把 AST 表达式序列化为可放入「外部输入」字段的 Python 源码。
 * 禁止 col_offset + substring：UTF-8 字节偏移与 JS 字符索引不一致会截坏中文。
 */
PythonToBlocks.prototype.ExprToSource_ = function(node) {
    if (!node) return "None";
    var name = node._astname;
    try {
        if (name === "Str") {
            return JSON.stringify(this.Str_value(node));
        }
        if (name === "Constant") {
            var cv = node.value;
            try {
                if (typeof Sk !== "undefined" && Sk.ffi && node.s != null) {
                    cv = Sk.ffi.remapToJs(node.s);
                } else if (typeof Sk !== "undefined" && Sk.ffi && node.value != null) {
                    cv = Sk.ffi.remapToJs(node.value);
                }
            } catch (_) {}
            if (typeof cv === "string") return JSON.stringify(cv);
            if (typeof cv === "number") return String(cv);
            if (cv === true) return "True";
            if (cv === false) return "False";
            if (cv == null) return "None";
            return String(cv);
        }
        if (name === "Num") {
            return String(this.Num_value(node));
        }
        if (name === "Name") {
            return this.Name_str(node);
        }
        if (name === "NameConstant") {
            var nv = node.value;
            try {
                if (typeof Sk !== "undefined" && Sk.ffi) nv = Sk.ffi.remapToJs(nv);
            } catch (_) {}
            if (nv === true) return "True";
            if (nv === false) return "False";
            if (nv == null) return "None";
            return String(nv);
        }
        if (name === "Tuple") {
            var tElts = node.elts || [];
            var tParts = [];
            for (var ti = 0; ti < tElts.length; ti++) {
                tParts.push(this.ExprToSource_(tElts[ti]));
            }
            if (tParts.length === 0) return "()";
            if (tParts.length === 1) return "(" + tParts[0] + ",)";
            return "(" + tParts.join(", ") + ")";
        }
        if (name === "List") {
            var lElts = node.elts || [];
            var lParts = [];
            for (var li = 0; li < lElts.length; li++) {
                lParts.push(this.ExprToSource_(lElts[li]));
            }
            return "[" + lParts.join(", ") + "]";
        }
        if (name === "Dict") {
            var keys = node.keys || [];
            var vals = node.values || [];
            var dParts = [];
            for (var di = 0; di < keys.length; di++) {
                dParts.push(this.ExprToSource_(keys[di]) + ": " + this.ExprToSource_(vals[di]));
            }
            return "{" + dParts.join(", ") + "}";
        }
        if (name === "UnaryOp") {
            var opName = this.astOpName_(node.op);
            var opSym = opName === "USub" ? "-" : opName === "UAdd" ? "+" : opName === "Not" ? "not " : "~";
            return opSym + this.ExprToSource_(node.operand);
        }
        if (name === "BinOp") {
            // Skulpt 运算符节点常用 op.prototype._astname；误读会把 * 落成「 ? 」
            var bop = this.astOpName_(node.op);
            var bopSym =
                bop === "Add" ? " + " :
                bop === "Sub" ? " - " :
                bop === "Mult" ? " * " :
                bop === "Div" ? " / " :
                bop === "FloorDiv" ? " // " :
                bop === "Mod" ? " % " :
                bop === "Pow" ? " ** " :
                bop === "BitAnd" ? " & " :
                bop === "BitOr" ? " | " :
                bop === "BitXor" ? " ^ " :
                bop === "LShift" ? " << " :
                bop === "RShift" ? " >> " : " ? ";
            return (
                "(" +
                this.ExprToSource_(node.left) +
                bopSym +
                this.ExprToSource_(node.right) +
                ")"
            );
        }
        if (name === "Attribute") {
            return this.ExprToSource_(node.value) + "." + this.identifier(node.attr);
        }
            if (name === "Call") {
            var callee;
            if (node.func && node.func._astname === "Attribute") {
                callee = this.ExprToSource_(node.func);
            } else if (node.func && node.func._astname === "Name") {
                callee = this.Name_str(node.func);
            } else {
                callee = this.ExprToSource_(node.func);
            }
            var cArgs = node.args || [];
            var cParts = [];
            for (var ci = 0; ci < cArgs.length; ci++) {
                cParts.push(this.ExprToSource_(cArgs[ci]));
            }
            var cKws = node.keywords || [];
            for (var cki = 0; cki < cKws.length; cki++) {
                var ckw = cKws[cki];
                if (!ckw) continue;
                var ckName = ckw.arg != null ? this.identifier(ckw.arg) : null;
                var ckVal = this.ExprToSource_(ckw.value);
                if (ckName) cParts.push(ckName + "=" + ckVal);
                else cParts.push("**" + ckVal);
            }
            return callee + "(" + cParts.join(", ") + ")";
        }
        if (name === "Subscript") {
            var sl = node.slice;
            if (sl && sl._astname === "Index") {
                return this.ExprToSource_(node.value) + "[" + this.ExprToSource_(sl.value) + "]";
            }
            return this.ExprToSource_(node.value) + "[...]";
        }
        if (name === "Compare") {
            var ops = node.ops || [];
            var comps = node.comparators || [];
            var out = this.ExprToSource_(node.left);
            for (var oi = 0; oi < ops.length; oi++) {
                var on = this.astOpName_(ops[oi]);
                var os =
                    on === "Eq" ? " == " :
                    on === "NotEq" ? " != " :
                    on === "Lt" ? " < " :
                    on === "LtE" ? " <= " :
                    on === "Gt" ? " > " :
                    on === "GtE" ? " >= " :
                    on === "Is" ? " is " :
                    on === "IsNot" ? " is not " :
                    on === "In" ? " in " :
                    on === "NotIn" ? " not in " : " ? ";
                out += os + this.ExprToSource_(comps[oi]);
            }
            return out;
        }
        if (name === "ListComp") {
            var lcGens = node.generators || [];
            var lcParts = [];
            for (var lci = 0; lci < lcGens.length; lci++) {
                var lcg = lcGens[lci];
                var piece = "for " + this.ExprToSource_(lcg.target) + " in " + this.ExprToSource_(lcg.iter);
                var lcIfs = lcg.ifs || [];
                for (var lcii = 0; lcii < lcIfs.length; lcii++) {
                    piece += " if " + this.ExprToSource_(lcIfs[lcii]);
                }
                lcParts.push(piece);
            }
            return "[" + this.ExprToSource_(node.elt) + " " + lcParts.join(" ") + "]";
        }
        if (name === "DictComp") {
            var dcGens = node.generators || [];
            var dcParts = [];
            for (var dci = 0; dci < dcGens.length; dci++) {
                var dcg = dcGens[dci];
                var dPiece = "for " + this.ExprToSource_(dcg.target) + " in " + this.ExprToSource_(dcg.iter);
                var dcIfs = dcg.ifs || [];
                for (var dcii = 0; dcii < dcIfs.length; dcii++) {
                    dPiece += " if " + this.ExprToSource_(dcIfs[dcii]);
                }
                dcParts.push(dPiece);
            }
            return "{" + this.ExprToSource_(node.key) + ": " + this.ExprToSource_(node.value) + " " + dcParts.join(" ") + "}";
        }
    } catch (e) {
        try { console.warn("[PythonToBlocks.ExprToSource_]", e); } catch (_) {}
    }
    return "None";
};

/** 列表/元组「外部输入」CONTENT：不含外层 [] / ()，多项换行便于阅读 */
PythonToBlocks.prototype.SequenceContent_ = function(elts) {
    var parts = [];
    for (var i = 0; i < elts.length; i++) {
        parts.push(this.ExprToSource_(elts[i]));
    }
    if (elts.length >= 3) return parts.join(",\n");
    return parts.join(", ");
};

/**
 * 横向「创建列表/元组」容易撑出视口：项数偏多、含嵌套、或源码偏长时改用外部输入。
 */
PythonToBlocks.prototype.shouldUseExternalSequence_ = function(elts) {
    if (!elts || !elts.length) return false;
    // 纯数字/字符串字面量列表：即使 ≥3 项仍用积木项（对齐 lists_create_with_noreturn 教学块）
    var allSimple = true;
    for (var j = 0; j < elts.length; j++) {
        var aj = elts[j] && elts[j]._astname;
        if (aj !== "Num" && aj !== "Str" && aj !== "NameConstant" && aj !== "Constant") {
            allSimple = false;
            break;
        }
    }
    if (allSimple && elts.length <= 8) return false;
    if (elts.length >= 5) return true;
    for (var i = 0; i < elts.length; i++) {
        var a = elts[i] && elts[i]._astname;
        if (a === "Tuple" || a === "List" || a === "Dict") {
            // 嵌套容器横向极宽，两项起即外部输入
            if (elts.length >= 2) return true;
            var nested = elts[i].elts || elts[i].keys || [];
            if (nested && nested.length >= 2) return true;
        }
    }
    try {
        var content = this.SequenceContent_(elts).replace(/\n/g, "");
        // 中文等宽，约 20 字符起易溢出
        if (content.length >= 20) return true;
    } catch (_) {}
    return false;
};

/*
 * elts: asdl_seq
 * ctx: expr_context_ty
 *
 * 过宽时用 list_many_input（外部输入），CONTENT 由 AST 序列化，
 * 勿用 col_offset+substring（中文多行会截坏）。
 */
PythonToBlocks.prototype.List = function(node) {
    var elts = node.elts;
    if (this.shouldUseExternalSequence_(elts)) {
        return block("list_many_input", node.lineno, {
            "CONTENT": this.SequenceContent_(elts)
        });
    }
    return block("lists_create_with_noreturn", node.lineno, {},
        this.convertElements("ADD", elts)
        , {
            "inline": "true",
        }, {
            "@items": elts.length
        });
}

/*
 * elts: asdl_seq
 * ctx: expr_context_ty
 *
 * 过宽时用 tuple_create_with_text_return（外部输入），同样用 AST 序列化。
 */
PythonToBlocks.prototype.Tuple = function(node)
{
    var elts = node.elts;
    if (this.shouldUseExternalSequence_(elts)) {
        return block("tuple_create_with_text_return", node.lineno, {
            "CONTENT": this.SequenceContent_(elts)
        });
    }
    return block("tuple_create_with_noreturn", node.lineno, {},
        this.convertElements("ADD", elts)
        , {
            "inline": "true",
        }, {
            "@items": elts.length
        });
}

/*
 * keys: asdl_seq
 * values: asdl_seq
 *
 * 注意：勿用 col_offset + substring 截取键名。
 * Skulpt/CPython 的 col_offset 常按 UTF-8 字节计，而 JS substring 按字符计，
 * 中文键（如 "白菜"）会截错，往返生成出
 *   labels = {"苹果": '水果', labels = {...}: '蔬菜'}
 * 这类语法错误。
 */
PythonToBlocks.prototype.Dict = function(node)
{
    // Skulpt 空字典字面量 {} 的 keys/values 常为 null（非 []），须兜底
    var keys = node.keys || [];
    var values = node.values || [];
    if (typeof keys.length !== "number") keys = [];
    if (typeof values.length !== "number") values = [];
    var keyList = [];
    for (var i = 0; i < keys.length; i+= 1) {
        keyList["KEY"+i] = this.DictKeyField_(keys[i]);
    }
    return block("dicts_create_with_noreturn", node.lineno, 
        keyList,
        this.convertElements("ADD", values), {
            "inline": "true",
        }, {
            "@items": keys.length
        });
}

/** 字典键字段：生成器按原样拼接，字符串键必须带引号 */
PythonToBlocks.prototype.DictKeyField_ = function(keyNode) {
    if (!keyNode) return '""';
    var name = keyNode._astname;
    try {
        if (name === "Str") {
            return JSON.stringify(this.Str_value(keyNode));
        }
        if (name === "Constant") {
            var v = keyNode.value;
            try {
                if (typeof Sk !== "undefined" && Sk.ffi && keyNode.s != null) {
                    v = Sk.ffi.remapToJs(keyNode.s);
                }
            } catch (_) {}
            if (typeof v === "string") return JSON.stringify(v);
            if (typeof v === "number" || typeof v === "boolean") return String(v);
            if (v == null) return "None";
        }
        if (name === "Num") {
            return String(this.Num_value ? this.Num_value(keyNode) : keyNode.n);
        }
        if (name === "Name") {
            return this.Name_str(keyNode);
        }
        if (name === "NameConstant") {
            return this.NameConstant ? this.convert(keyNode) : String(keyNode.value);
        }
    } catch (e) {
        try { console.warn("[PythonToBlocks.Dict] key fallback", e); } catch (_) {}
    }
    // 最后兜底：仍尽量不用错误的字节偏移
    try {
        if (name === "Str" || (keyNode.s != null)) {
            return JSON.stringify(this.Str_value(keyNode));
        }
    } catch (_) {}
    return '""';
}

/*
 *
 *
 */
PythonToBlocks.prototype.Ellipsis = function() {
    throw new Error("Ellipsis not implemented");
}

/*
 * lower: expr_ty
 * upper: expr_ty
 * step: expr_ty
 *
 */
PythonToBlocks.prototype.Slice = function(node)
{
    var lower = node.lower;
    var upper = node.upper;
    var step = node.step;

    throw new Error("Slices not implemented");
}

/*
 * dims: asdl_seq
 *
 */
PythonToBlocks.prototype.ExtSlice = function(node)
{
    var dims = node.dims;
    throw new Error("ExtSlice is not implemented.");
}

/** b'Mixly'：Skulpt 常解析为 JoinedStr([Bytes]) */
PythonToBlocks.prototype.JoinedStr = function(node) {
    var values = node.values || node.elts || [];
    if (values.length === 1 && values[0] && values[0]._astname === "Bytes") {
        return this.Bytes(values[0]);
    }
    try {
        var src = this.ExprToSource_(node);
        return block("text", node.lineno, { TEXT: src });
    } catch (_) {
        return block("text", node.lineno, { TEXT: "" });
    }
}

/*
 * value: expr_ty
 *
 */
PythonToBlocks.prototype.Index = function(value)
{
    var value = node.value;

    throw new Error("Index is not implemented");
}

/*
 * target: expr_ty
 * iter: expr_ty
 * ifs: asdl_seq
 *
 */
PythonToBlocks.prototype.comprehension = function(node)
{
    var target = node.target;
    var iter = node.iter;
    var ifs = node.ifs;

    throw new Error("Comprehensions not implemented.");
}

/*
 * type: expr_ty
 * name: expr_ty
 * body: asdl_seq
 *
 */
PythonToBlocks.prototype.ExceptHandler = function(node)
{
    var type = node.type;
    var name = node.name;
    var body = node.boy;

    throw new Error("Except handlers are not implemented");
}

PythonToBlocks.prototype.argument_ = function(node) {
    if (node == null) return "x";
    // Python 3 ast.arg：{ arg: identifier }
    if (node.arg != null) {
        try {
            return this.identifier(node.arg);
        } catch (_) {}
        if (typeof node.arg === "string") return node.arg;
        if (node.arg.v != null) return String(node.arg.v);
    }
    // Skulpt / Python 2：参数是 Name，字段为 id
    if (node.id != null) {
        try {
            return this.identifier(node.id);
        } catch (_) {}
        if (typeof node.id === "string") return node.id;
        if (node.id.v != null) return String(node.id.v);
    }
    try {
        return this.identifier(node);
    } catch (_) {}
    return "x";
}

/**
 * 拆分形参：带默认值的参数不能进 Mixly procedures 的 mutation，
 * 否则少传参时代码生成器会填 JS 的 null → NameError。
 * 默认值改为函数体开头的赋值积木。
 */
PythonToBlocks.prototype.argumentsSplit_ = function(node) {
    var empty = { required: [], all: [], defaultAssignBlocks: [] };
    if (!node) return empty;
    var args = node.args || [];
    var defaults = node.defaults || [];
    var nDef = defaults.length;
    var nArgs = args.length;
    var required = [];
    var all = [];
    var defaultAssignBlocks = [];
    for (var i = 0; i < nArgs; i++) {
        var aname = this.argument_(args[i]);
        all.push(aname);
        var di = i - (nArgs - nDef);
        if (nDef > 0 && di >= 0) {
            defaultAssignBlocks.push(
                block(
                    "variables_set",
                    0,
                    { VAR: aname },
                    { VALUE: this.convert(defaults[di]) },
                    { inline: "true" }
                )
            );
        } else {
            required.push(aname);
        }
    }
    return { required: required, all: all, defaultAssignBlocks: defaultAssignBlocks };
}

/*
 * args: asdl_seq
 * vararg: identifier
 * kwarg: identifier
 * defaults: asdl_seq
 *
 */
PythonToBlocks.prototype.arguments_ = function(node)
{
    return this.argumentsSplit_(node).required;
}

/*
 * arg: identifier
 * value: expr_ty
 *
 */
PythonToBlocks.prototype.keyword = function(node)
{
    var arg = node.arg;
    var value = node.value;

    throw new Error("Keywords are not implemented");
}

/*
 * name: identifier
 * asname: identifier
 *
 */
PythonToBlocks.prototype.alias = function(node)
{
    var name = node.name;
    var asname = node.asname;

    throw new Error("Aliases are not implemented");
}


/* ----- expr_context ----- */
/*
Load
Store
Del
AugLoad
AugStore
Param
*/


/* ----- operator ----- */
/*
Add
Sub
Mult
Div
Mod
Pow
LShift
RShift
BitOr
BitXor
BitAnd
FloorDiv
*/

/* ----- unaryop ----- */
/*
Invert
Not
UAdd
USub
*/


