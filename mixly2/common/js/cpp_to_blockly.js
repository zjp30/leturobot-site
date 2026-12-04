/**
 * Arduino C/C++ 源码 → Blockly XML（ pragmatic 解析，无 clang ）
 * 转换规则由 boards/.../converters/*.js 注册到 cpp2block_config。
 */
(function (global) {
  "use strict";

  if (typeof global.xmlToString !== "function") {
    global.xmlToString = function xmlToString(xml) {
      return new XMLSerializer().serializeToString(xml);
    };
  }

  if (typeof global.block !== "function") {
    global.block = function block(
      type,
      lineNumber,
      fields,
      values,
      settings,
      mutations,
      statements
    ) {
      var newBlock = document.createElement("block");
      newBlock.setAttribute("type", type);
      newBlock.setAttribute("line_number", lineNumber == null ? 0 : lineNumber);
      settings = settings || {};
      for (var setting in settings) {
        newBlock.setAttribute(setting, settings[setting]);
      }
      if (mutations && Object.keys(mutations).length > 0) {
        var newMutation = document.createElement("mutation");
        for (var mutation in mutations) {
          var mutationValue = mutations[mutation];
          if (mutation.charAt(0) === "@") {
            newMutation.setAttribute(mutation.substr(1), mutationValue);
          } else if (Array.isArray(mutationValue)) {
            for (var mi = 0; mi < mutationValue.length; mi++) {
              var mutationNode = document.createElement(mutation);
              mutationNode.setAttribute("name", mutationValue[mi]);
              newMutation.appendChild(mutationNode);
            }
          } else if (mutationValue && mutationValue.nodeType) {
            var argNode = document.createElement("arg");
            argNode.setAttribute("name", mutation);
            argNode.appendChild(mutationValue);
            newMutation.appendChild(argNode);
          } else if (mutationValue != null) {
            var argNode2 = document.createElement("arg");
            argNode2.setAttribute("name", String(mutationValue));
            newMutation.appendChild(argNode2);
          }
        }
        newBlock.appendChild(newMutation);
      }
      fields = fields || {};
      for (var field in fields) {
        var newField = document.createElement("field");
        newField.setAttribute("name", field);
        newField.appendChild(document.createTextNode(fields[field]));
        newBlock.appendChild(newField);
      }
      values = values || {};
      for (var value in values) {
        var valueValue = values[value];
        if (valueValue == null || valueValue === undefined) continue;
        var newValue = document.createElement("value");
        newValue.setAttribute("name", value);
        if (valueValue.nodeType) {
          newValue.appendChild(valueValue);
          newBlock.appendChild(newValue);
        }
      }
      if (statements) {
        for (var statement in statements) {
          var statementValue = statements[statement];
          if (!statementValue) continue;
          var list = Array.isArray(statementValue) ? statementValue : [statementValue];
          for (var si = 0; si < list.length; si++) {
            if (!list[si]) continue;
            var newStatement = document.createElement("statement");
            newStatement.setAttribute("name", statement);
            newStatement.appendChild(list[si]);
            newBlock.appendChild(newStatement);
          }
        }
      }
      return newBlock;
    };
  }

  function CppToBlocks() {
    this.sourceLines = [];
    this.funcReturnTypes = {};
  }

  CppToBlocks.stripComments = function (code) {
    var s = String(code == null ? "" : code);
    var out = "";
    var i = 0;
    var inLine = false;
    var inBlock = false;
    var inStr = false;
    var strCh = "";
    while (i < s.length) {
      var ch = s[i];
      var next = s[i + 1];
      if (inLine) {
        if (ch === "\n") {
          inLine = false;
          out += ch;
        }
        i++;
        continue;
      }
      if (inBlock) {
        if (ch === "*" && next === "/") {
          inBlock = false;
          i += 2;
          continue;
        }
        if (ch === "\n") out += ch;
        i++;
        continue;
      }
      if (inStr) {
        out += ch;
        if (ch === "\\" && i + 1 < s.length) {
          out += s[i + 1];
          i += 2;
          continue;
        }
        if (ch === strCh) inStr = false;
        i++;
        continue;
      }
      if (ch === "/" && next === "/") {
        inLine = true;
        i += 2;
        continue;
      }
      if (ch === "/" && next === "*") {
        inBlock = true;
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        out += ch;
        i++;
        continue;
      }
      out += ch;
      i++;
    }
    return out;
  };

  CppToBlocks.prototype.lineOf = function (index) {
    if (index == null || index < 0) return 0;
    var n = 1;
    for (var i = 0; i < index && i < this._src.length; i++) {
      if (this._src.charAt(i) === "\n") n++;
    }
    return n;
  };

  CppToBlocks.findMatchingBrace = function (src, openIndex) {
    var depth = 0;
    var inStr = false;
    var strCh = "";
    for (var i = openIndex; i < src.length; i++) {
      var ch = src[i];
      if (inStr) {
        if (ch === "\\") {
          i++;
          continue;
        }
        if (ch === strCh) inStr = false;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  };

  CppToBlocks.splitStatements = function (body) {
    var stmts = [];
    var buf = "";
    var depth = 0;
    var paren = 0;
    var inStr = false;
    var strCh = "";
    for (var i = 0; i < body.length; i++) {
      var ch = body[i];
      if (inStr) {
        buf += ch;
        if (ch === "\\" && i + 1 < body.length) {
          buf += body[i + 1];
          i++;
          continue;
        }
        if (ch === strCh) inStr = false;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        buf += ch;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === "(") paren++;
      else if (ch === ")") paren--;
      if (ch === ";" && depth === 0 && paren === 0) {
        var piece = buf.trim();
        if (piece) stmts.push(piece);
        buf = "";
        continue;
      }
      buf += ch;
    }
    var tail = buf.trim();
    if (tail) stmts.push(tail);
    return stmts;
  };

  CppToBlocks.prototype.chainBlocks = function (blocks) {
    var list = blocks || [];
    if (!list.length) return null;
    for (var i = 0; i < list.length - 1; i++) {
      if (list[i] && list[i + 1]) {
        var next = document.createElement("next");
        next.appendChild(list[i + 1]);
        list[i].appendChild(next);
      }
    }
    return list[0];
  };

  CppToBlocks.prototype.factoryStmt = function (raw, lineNo) {
    return block("factory_block_with_textarea", lineNo || 0, {
      VALUE: String(raw == null ? "" : raw),
    });
  };

  CppToBlocks.prototype.factoryExpr = function (raw, lineNo) {
    return block("factory_block_return", lineNo || 0, {
      VALUE: String(raw == null ? "" : raw),
    });
  };

  CppToBlocks.prototype.makeNumber = function (num, lineNo) {
    return block("math_number", lineNo || 0, { NUM: String(num) });
  };

  CppToBlocks.prototype.makeText = function (txt, lineNo) {
    return block("text", lineNo || 0, { TEXT: String(txt) });
  };

  /** 解析表达式为简易 AST 节点 */
  CppToBlocks.prototype.parseExpression = function (expr) {
    expr = String(expr || "").replace(/^\s+|\s+$/g, "");
    if (!expr) return { type: "empty", raw: "" };
    try {
      return this._parseExpr(expr, 0).node;
    } catch (_) {
      return { type: "raw", raw: expr };
    }
  };

  CppToBlocks.prototype._parseExpr = function (src, pos) {
    return this._parseOr(src, pos);
  };

  CppToBlocks.prototype._skip = function (src, pos) {
    while (pos < src.length && /\s/.test(src.charAt(pos))) pos++;
    return pos;
  };

  CppToBlocks.prototype._parseOr = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseConditional(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.substr(pos, 2) === "||") {
        var right = this._parseConditional(src, pos + 2);
        node = { type: "binop", op: "||", left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseConditional = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseAnd(src, pos);
    pos = left.pos;
    var node = left.node;
    pos = this._skip(src, pos);
    if (src.charAt(pos) === "?") {
      var mid = this._parseOr(src, pos + 1);
      var midPos = mid && mid.pos;
      if (midPos == null || isNaN(midPos)) midPos = left.pos;
      pos = this._skip(src, midPos);
      if (src.charAt(pos) === ":") {
        var right = this._parseConditional(src, pos + 1);
        node = {
          type: "ternary",
          cond: node,
          whenTrue: mid.node,
          whenFalse: right.node,
        };
        pos = right.pos != null ? right.pos : pos;
      }
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseAnd = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseCompare(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.substr(pos, 2) === "&&") {
        var right = this._parseCompare(src, pos + 2);
        node = { type: "binop", op: "&&", left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseBitOr = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseBitXor(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.charAt(pos) === "|" && src.charAt(pos + 1) !== "|") {
        var right = this._parseBitXor(src, pos + 1);
        node = { type: "binop", op: "|", left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseBitXor = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseBitAnd(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.charAt(pos) === "^") {
        var right = this._parseBitAnd(src, pos + 1);
        node = { type: "binop", op: "^", left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseBitAnd = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseShift(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.charAt(pos) === "&" && src.charAt(pos + 1) !== "&") {
        var right = this._parseShift(src, pos + 1);
        node = { type: "binop", op: "&", left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseShift = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseAdd(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.substr(pos, 2) === "<<" || src.substr(pos, 2) === ">>") {
        var op = src.substr(pos, 2);
        var right = this._parseAdd(src, pos + 2);
        node = { type: "binop", op: op, left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseCompare = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseBitOr(src, pos);
    pos = left.pos;
    var node = left.node;
    var ops = ["==", "!=", "<=", ">=", "<", ">"];
    while (true) {
      pos = this._skip(src, pos);
      var matched = null;
      for (var oi = 0; oi < ops.length; oi++) {
        if (src.substr(pos, ops[oi].length) === ops[oi]) {
          matched = ops[oi];
          break;
        }
      }
      if (!matched) break;
      var right = this._parseAdd(src, pos + matched.length);
      node = { type: "compare", op: matched, left: node, right: right.node };
      pos = right.pos;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseAdd = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseMul(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      var ch = src.charAt(pos);
      if (ch === "+" || ch === "-") {
        var right = this._parseMul(src, pos + 1);
        node = { type: "binop", op: ch, left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseMul = function (src, pos) {
    pos = this._skip(src, pos);
    var left = this._parseUnary(src, pos);
    pos = left.pos;
    var node = left.node;
    while (true) {
      pos = this._skip(src, pos);
      var ch = src.charAt(pos);
      if (ch === "*" || ch === "/" || ch === "%") {
        var right = this._parseUnary(src, pos + 1);
        node = { type: "binop", op: ch, left: node, right: right.node };
        pos = right.pos;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._parseUnary = function (src, pos) {
    pos = this._skip(src, pos);
    if (src.charAt(pos) === "!") {
      var inner = this._parseUnary(src, pos + 1);
      return { node: { type: "unop", op: "!", arg: inner.node }, pos: inner.pos };
    }
    if (src.charAt(pos) === "-") {
      var inner2 = this._parseUnary(src, pos + 1);
      return {
        node: { type: "binop", op: "-", left: { type: "number", value: "0" }, right: inner2.node },
        pos: inner2.pos,
      };
    }
    return this._parsePostfix(src, pos);
  };

  CppToBlocks.prototype._parsePostfix = function (src, pos) {
    pos = this._skip(src, pos);
    var primary = this._parsePrimary(src, pos);
    pos = primary.pos;
    var node = primary.node;
    while (true) {
      pos = this._skip(src, pos);
      if (src.charAt(pos) === "(") {
        var close = this._findMatchingParen(src, pos);
        var argsSrc = src.substring(pos + 1, close);
        var args = this._splitCallArgs(argsSrc);
        if (node.type === "ident" || node.type === "member" || node.type === "scoped") {
          if (node.type === "member") {
            node = { type: "memberCall", obj: node.obj, method: node.method, args: args };
          } else if (node.type === "scoped") {
            node = { type: "scopedCall", scope: node.scope, method: node.member, args: args };
          } else {
            node = { type: "call", name: node.name, args: args };
          }
        } else {
          node = { type: "call", name: this.exprToSource(node), args: args, rawCall: true };
        }
        pos = close + 1;
      } else if (src.charAt(pos) === ".") {
        pos++;
        pos = this._skip(src, pos);
        var m = /^[A-Za-z_]\w*/.exec(src.substr(pos));
        if (!m) break;
        node = { type: "member", obj: this.exprToSource(node), method: m[0] };
        pos += m[0].length;
      } else if (node.type === "ident" && src.substr(pos, 2) === "::") {
        pos += 2;
        pos = this._skip(src, pos);
        var sm = /^[A-Za-z_]\w*/.exec(src.substr(pos));
        if (!sm) break;
        node = { type: "scoped", scope: node.name, member: sm[0] };
        pos += sm[0].length;
      } else if (src.charAt(pos) === "[") {
        var closeB = this._findMatchingBracket(src, pos);
        var idxSrc = src.substring(pos + 1, closeB);
        node = {
          type: "subscript",
          obj: this.exprToSource(node),
          index: idxSrc.replace(/^\s+|\s+$/g, ""),
        };
        pos = closeB + 1;
      } else break;
    }
    return { node: node, pos: pos };
  };

  CppToBlocks.prototype._findMatchingBracket = function (src, openPos) {
    var depth = 0;
    var inStr = false;
    var strCh = "";
    for (var i = openPos; i < src.length; i++) {
      var ch = src[i];
      if (inStr) {
        if (ch === "\\") {
          i++;
          continue;
        }
        if (ch === strCh) inStr = false;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        continue;
      }
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) return i;
      }
    }
    return src.length - 1;
  };

  CppToBlocks.prototype._findMatchingParen = function (src, openPos) {
    var depth = 0;
    var inStr = false;
    var strCh = "";
    for (var i = openPos; i < src.length; i++) {
      var ch = src[i];
      if (inStr) {
        if (ch === "\\") {
          i++;
          continue;
        }
        if (ch === strCh) inStr = false;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        continue;
      }
      if (ch === "(") depth++;
      else if (ch === ")") {
        depth--;
        if (depth === 0) return i;
      }
    }
    return src.length - 1;
  };

  CppToBlocks.prototype._splitCallArgs = function (argsSrc) {
    var args = [];
    var buf = "";
    var depth = 0;
    var inStr = false;
    var strCh = "";
    for (var i = 0; i < argsSrc.length; i++) {
      var ch = argsSrc[i];
      if (inStr) {
        buf += ch;
        if (ch === "\\" && i + 1 < argsSrc.length) {
          buf += argsSrc[i + 1];
          i++;
          continue;
        }
        if (ch === strCh) inStr = false;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        buf += ch;
        continue;
      }
      if (ch === "(" || ch === "{" || ch === "[") depth++;
      else if (ch === ")" || ch === "}" || ch === "]") depth--;
      if (ch === "," && depth === 0) {
        if (buf.trim()) args.push(buf.trim());
        buf = "";
        continue;
      }
      buf += ch;
    }
    if (buf.trim()) args.push(buf.trim());
    return args;
  };

  CppToBlocks.prototype._parsePrimary = function (src, pos) {
    pos = this._skip(src, pos);
    if (src.charAt(pos) === "(") {
      var close = this._findMatchingParen(src, pos);
      var inner = this._parseExpr(src, pos + 1);
      return { node: inner.node, pos: close + 1 };
    }
    var strM = /^("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/.exec(src.substr(pos));
    if (strM) {
      var raw = strM[0];
      var val = raw.charAt(0) === '"' ? raw.slice(1, -1) : raw.slice(1, -1);
      return { node: { type: "string", value: val, raw: raw }, pos: pos + raw.length };
    }
    var numM = /^(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(src.substr(pos));
    if (numM) {
      return { node: { type: "number", value: numM[1] }, pos: pos + numM[0].length };
    }
    var idM = /^[A-Za-z_]\w*/.exec(src.substr(pos));
    if (idM) {
      var name = idM[0];
      if (name === "HIGH" || name === "LOW" || name === "true" || name === "false") {
        return { node: { type: "literal", name: name }, pos: pos + name.length };
      }
      if (name === "INPUT" || name === "OUTPUT" || name === "INPUT_PULLUP") {
        return { node: { type: "literal", name: name }, pos: pos + name.length };
      }
      if (name === "NULL") {
        return { node: { type: "literal", name: "NULL" }, pos: pos + name.length };
      }
      if (name === "RISING" || name === "FALLING" || name === "CHANGE") {
        return { node: { type: "literal", name: name }, pos: pos + name.length };
      }
      if (name === "MSBFIRST" || name === "LSBFIRST") {
        return { node: { type: "literal", name: name }, pos: pos + name.length };
      }
      return { node: { type: "ident", name: name }, pos: pos + name.length };
    }
    return { node: { type: "raw", raw: src.substr(pos, 32) }, pos: src.length };
  };

  CppToBlocks.prototype.exprToSource = function (node) {
    if (!node) return "";
    if (typeof node === "string") return node;
    switch (node.type) {
      case "number":
        return String(node.value);
      case "string":
        return node.raw || '"' + node.value + '"';
      case "ident":
        return node.name;
      case "literal":
        return node.name;
      case "raw":
        return node.raw || "";
      case "binop":
        return (
          "(" +
          this.exprToSource(node.left) +
          " " +
          node.op +
          " " +
          this.exprToSource(node.right) +
          ")"
        );
      case "compare":
        return (
          this.exprToSource(node.left) +
          " " +
          node.op +
          " " +
          this.exprToSource(node.right)
        );
      case "unop":
        return "!" + this.exprToSource(node.arg);
      case "call":
        return node.name + "(" + (node.args || []).join(", ") + ")";
      case "member":
        return node.obj + "." + node.method;
      case "memberCall":
        return node.obj + "." + node.method + "(" + (node.args || []).join(", ") + ")";
      case "scoped":
        return node.scope + "::" + node.member;
      case "scopedCall":
        return node.scope + "::" + node.method + "(" + (node.args || []).join(", ") + ")";
      case "subscript":
        return node.obj + "[" + node.index + "]";
      case "ternary":
        return (
          "(" +
          this.exprToSource(node.cond) +
          "?" +
          this.exprToSource(node.whenTrue) +
          ":" +
          this.exprToSource(node.whenFalse) +
          ")"
        );
      default:
        return "";
    }
  };

  CppToBlocks.prototype.convertExpression = function (expr, lineNo) {
    if (typeof expr === "string") {
      var raw = String(expr || "").replace(/^\s+|\s+$/g, "");
      if (
        raw &&
        global.cpp2block_helpers &&
        global.cpp2block_helpers.tryExprPattern
      ) {
        var rawPat = global.cpp2block_helpers.tryExprPattern(this, raw, lineNo);
        if (rawPat) return rawPat;
      }
    }
    var ast = typeof expr === "string" ? this.parseExpression(expr) : expr;
    return this.convertAstExpr(ast, lineNo);
  };

  CppToBlocks.prototype.convertAstExpr = function (ast, lineNo) {
    if (!ast) return this.makeNumber(0, lineNo);
    var cfg = global.cpp2block_config;
    lineNo = lineNo || 0;

    var exprSrc = this.exprToSource(ast);
    if (global.cpp2block_helpers && global.cpp2block_helpers.tryExprPattern) {
      var patExpr = global.cpp2block_helpers.tryExprPattern(this, exprSrc, lineNo);
      if (patExpr) return patExpr;
    }

    var castTypes = {
      String: "String",
      int: "int",
      float: "float",
      byte: "byte",
      long: "long",
      word: "word",
      char: "char",
    };

    if (ast.type === "number") return this.makeNumber(ast.value, lineNo);
    if (ast.type === "string") {
      var raw = ast.raw || "";
      if (raw.charAt(0) === "'" && raw.length === 3) {
        return block("text_char", lineNo, { TEXT: ast.value });
      }
      return this.makeText(ast.value, lineNo);
    }
    if (ast.type === "ident") {
      return block("variables_get", lineNo, { VAR: ast.name });
    }
    if (ast.type === "literal") {
      if (ast.name === "HIGH" || ast.name === "LOW") {
        return block("inout_highlow", lineNo, { BOOL: ast.name });
      }
      if (ast.name === "true" || ast.name === "false") {
        return block("logic_boolean", lineNo, { BOOL: ast.name === "true" ? "TRUE" : "FALSE" });
      }
      if (ast.name === "NULL") {
        return block("logic_null", lineNo);
      }
      return block("variables_get", lineNo, { VAR: ast.name });
    }
    if (ast.type === "raw" || ast.type === "empty") {
      return this.factoryExpr(ast.raw || "", lineNo);
    }
    if (ast.type === "call") {
      var gHandler = cfg && cfg.globalFunctionD && cfg.globalFunctionD[ast.name];
      if (gHandler) {
        var gResult = gHandler(this, ast.args || [], { line: lineNo, expr: ast });
        if (gResult) return gResult;
      }
      if (castTypes[ast.name] && ast.args && ast.args.length === 1) {
        return block(
          "type_conversion",
          lineNo,
          { type: castTypes[ast.name] },
          { variable: this.convertExpression(ast.args[0], lineNo) },
          { inline: "true" }
        );
      }
      var trigOps = { sin: "SIN", cos: "COS", tan: "TAN" };
      if (trigOps[ast.name] && ast.args && ast.args.length === 1) {
        return block(
          "math_trig",
          lineNo,
          { OP: trigOps[ast.name] },
          { NUM: this.convertExpression(ast.args[0], lineNo) },
          { inline: "true" }
        );
      }
      return this.factoryExpr(this.exprToSource(ast), lineNo);
    }
    if (ast.type === "memberCall") {
      var mResult = this.tryMemberHandler(ast.obj, ast.method, ast.args || [], lineNo, ast);
      if (global.cpp2block_helpers && global.cpp2block_helpers.isSuppress(mResult)) {
        return this.factoryExpr(this.exprToSource(ast), lineNo);
      }
      if (mResult) return mResult;
      return this.factoryExpr(this.exprToSource(ast), lineNo);
    }
    if (ast.type === "scopedCall") {
      var scopedResult = this.tryScopedMember(ast.scope, ast.method, ast.args || [], lineNo, ast);
      if (scopedResult) {
        if (scopedResult.nodeType) return scopedResult;
        if (Array.isArray(scopedResult)) return scopedResult[0];
        return scopedResult;
      }
      return this.factoryExpr(this.exprToSource(ast), lineNo);
    }
    if (ast.type === "subscript") {
      var subResult = this.trySubscriptExpr(ast.obj, ast.index, lineNo);
      if (subResult) return subResult;
      return this.factoryExpr(this.exprToSource(ast), lineNo);
    }
    if (ast.type === "ternary") {
      return block(
        "logic_true_or_false",
        lineNo,
        {},
        {
          A: this.convertAstExpr(ast.cond, lineNo),
          B: this.convertAstExpr(ast.whenTrue, lineNo),
          C: this.convertAstExpr(ast.whenFalse, lineNo),
        },
        { inline: "true" }
      );
    }
    if (ast.type === "compare") {
      var opMap = {
        "==": "EQ",
        "!=": "NEQ",
        "<": "LT",
        "<=": "LTE",
        ">": "GT",
        ">=": "GTE",
      };
      return block(
        "logic_compare",
        lineNo,
        { OP: opMap[ast.op] || "EQ" },
        { A: this.convertAstExpr(ast.left, lineNo), B: this.convertAstExpr(ast.right, lineNo) },
        { inline: "true" }
      );
    }
    if (ast.type === "binop") {
      if (ast.op === "&&" || ast.op === "||") {
        return block(
          "logic_operation",
          lineNo,
          { OP: ast.op === "&&" ? "AND" : "OR" },
          {
            A: this.convertAstExpr(ast.left, lineNo),
            B: this.convertAstExpr(ast.right, lineNo),
          },
          { inline: "true" }
        );
      }
      if (ast.op === "+") {
        var joinParts = [];
        var joinOk = true;
        var walkPlus = function (node) {
          if (!node) return;
          if (node.type === "binop" && node.op === "+") {
            walkPlus(node.left);
            walkPlus(node.right);
            return;
          }
          if (node.type === "call" && node.name === "String" && node.args && node.args.length === 1) {
            joinParts.push(node.args[0]);
            return;
          }
          joinOk = false;
        };
        walkPlus(ast);
        if (joinOk && joinParts.length >= 2) {
          var joinValues = {};
          var joinMut = { "@items": String(joinParts.length) };
          for (var ji = 0; ji < joinParts.length; ji++) {
            joinValues["ADD" + ji] = this.convertExpression(joinParts[ji], lineNo);
          }
          return block("text_join2", lineNo, {}, joinValues, { inline: "true" }, joinMut);
        }
        var leftSrc = this.exprToSource(ast.left);
        var rightSrc = this.exprToSource(ast.right);
        var leftInner = this.unwrapStringExpr(leftSrc);
        var rightInner = this.unwrapStringExpr(rightSrc);
        if (leftInner && rightInner) {
          return block(
            "text_join",
            lineNo,
            {},
            {
              A: this.convertExpression(leftInner, lineNo),
              B: this.convertExpression(rightInner, lineNo),
            },
            { inline: "true" }
          );
        }
      }
      var arithMap = { "+": "ADD", "-": "MINUS", "*": "MULTIPLY", "/": "DIVIDE", "%": "MODULO" };
      if (arithMap[ast.op]) {
        return block(
          "math_arithmetic",
          lineNo,
          { OP: arithMap[ast.op] },
          {
            A: this.convertAstExpr(ast.left, lineNo),
            B: this.convertAstExpr(ast.right, lineNo),
          },
          { inline: "true" }
        );
      }
      var bitOps = { "&": "&", "|": "|", "^": "^", "<<": "<<", ">>": ">>" };
      if (bitOps[ast.op]) {
        return block(
          "math_bit",
          lineNo,
          { OP: bitOps[ast.op] },
          {
            A: this.convertAstExpr(ast.left, lineNo),
            B: this.convertAstExpr(ast.right, lineNo),
          },
          { inline: "true" }
        );
      }
    }
    if (ast.type === "unop" && ast.op === "!") {
      return block("logic_negate", lineNo, {}, { BOOL: this.convertAstExpr(ast.arg, lineNo) }, { inline: "true" });
    }
    return this.factoryExpr(this.exprToSource(ast), lineNo);
  };

  CppToBlocks.prototype.unwrapStringExpr = function (expr) {
    var m = /^\s*String\s*\(\s*([\s\S]+?)\s*\)\s*$/.exec(String(expr || ""));
    return m ? m[1] : null;
  };

  CppToBlocks.prototype.tryScopedMember = function (scope, method, args, lineNo, ast) {
    var cfg = global.cpp2block_config;
    if (!cfg || !cfg.scopedMemberD || !cfg.scopedMemberD[scope]) return null;
    var fn = cfg.scopedMemberD[scope][method];
    if (!fn) return null;
    return fn(this, args || [], { line: lineNo, expr: ast, scope: scope, method: method });
  };

  CppToBlocks.prototype.trySubscriptExpr = function (obj, indexExpr, lineNo) {
    var cfg = global.cpp2block_config;
    if (!cfg || !cfg.subscriptExprD) return null;
    var keys = Object.keys(cfg.subscriptExprD);
    for (var i = 0; i < keys.length; i++) {
      var r = cfg.subscriptExprD[keys[i]](this, obj, indexExpr, lineNo);
      if (r) return r;
    }
    return null;
  };

  CppToBlocks.prototype.trySubscriptAssign = function (obj, indexExpr, valueExpr, lineNo) {
    var cfg = global.cpp2block_config;
    if (!cfg || !cfg.subscriptAssignD) return null;
    var keys = Object.keys(cfg.subscriptAssignD);
    for (var i = 0; i < keys.length; i++) {
      var r = cfg.subscriptAssignD[keys[i]](this, obj, indexExpr, valueExpr, lineNo);
      if (r) return r;
    }
    return null;
  };

  CppToBlocks.prototype.tryMemberHandler = function (obj, method, args, lineNo, ast) {
    var cfg = global.cpp2block_config;
    if (global.cpp2block_helpers && global.cpp2block_helpers.tryMemberPattern) {
      var pat = global.cpp2block_helpers.tryMemberPattern(this, obj, method, args || [], {
        line: lineNo,
        obj: obj,
        expr: ast,
      });
      if (pat) {
        if (global.cpp2block_helpers && global.cpp2block_helpers.isSuppress(pat)) {
          return global.cpp2block_helpers.SUPPRESS;
        }
        return pat;
      }
    }
    if (!cfg || !cfg.memberFunctionD) return null;
    var types = [obj, "Serial", "SoftSerial", "mySerial"];
    var inner = this.unwrapStringExpr(obj);
    if (inner) types.unshift("String");
    for (var ti = 0; ti < types.length; ti++) {
      var bucket = cfg.memberFunctionD.get(types[ti]);
      if (bucket && bucket[method]) {
        var r = bucket[method](this, args, {
          line: lineNo,
          obj: obj,
          expr: ast,
          stringInner: inner,
        });
        if (r) return r;
      }
    }
    return null;
  };

  CppToBlocks.prototype.tryGlobalStmt = function (name, args, lineNo, raw) {
    var cfg = global.cpp2block_config;
    if (!cfg || !cfg.globalFunctionD || !cfg.globalFunctionD[name]) return null;
    var r = cfg.globalFunctionD[name](this, args, { line: lineNo, raw: raw });
    if (global.cpp2block_helpers && global.cpp2block_helpers.isSuppress(r)) {
      return global.cpp2block_helpers.SUPPRESS;
    }
    if (!r) return null;
    return Array.isArray(r) ? r[0] : r;
  };

  CppToBlocks.prototype._stmtSuppressOrBlock = function (blk) {
    if (global.cpp2block_helpers && global.cpp2block_helpers.isSuppress(blk)) return null;
    return blk || null;
  };

  CppToBlocks.prototype.convertStatement = function (stmt, lineNo) {
    stmt = String(stmt || "").replace(/^\s+|\s+$/g, "");
    if (!stmt) return null;
    lineNo = lineNo || 0;

    if (/^break\s*;?$/.test(stmt)) {
      return block("controls_flow_statements", lineNo, { FLOW: "BREAK" });
    }
    if (/^continue\s*;?$/.test(stmt)) {
      return block("controls_flow_statements", lineNo, { FLOW: "CONTINUE" });
    }
    if (/^while\s*\(\s*true\s*\)\s*;?\s*$/.test(stmt)) {
      return block("controls_end_program", lineNo);
    }
    if (/^interrupts\s*\(\s*\)\s*;?\s*$/.test(stmt)) {
      return block("controls_interrupts", lineNo);
    }
    if (/^noInterrupts\s*\(\s*\)\s*;?\s*$/.test(stmt)) {
      return block("controls_nointerrupts", lineNo);
    }

    var postfixMatch = /^([A-Za-z_]\w*)\s*(\+\+|--)\s*;?\s*$/.exec(stmt);
    if (postfixMatch) {
      return block(
        "math_auto_add_or_minus",
        lineNo,
        { math_auto_add_minus_type: postfixMatch[2] },
        { math_auto_add_minus_output: block("variables_get", lineNo, { VAR: postfixMatch[1] }) },
        { inline: "true" }
      );
    }

    if (/^do\s*\{/.test(stmt)) {
      return this.convertDoWhileStatement(stmt, lineNo);
    }

    if (/^switch\s*\(/.test(stmt)) {
      return this.convertSwitchStatement(stmt, lineNo);
    }

    var ifMatch = /^if\s*\(([\s\S]+)\)\s*\{/.exec(stmt);
    if (ifMatch) {
      return this.convertIfStatement(stmt, lineNo);
    }
    var whileMatch = /^while\s*\(([\s\S]+)\)\s*\{/.exec(stmt);
    if (whileMatch) {
      return this.convertWhileStatement(stmt, lineNo);
    }
    var forMatch = /^for\s*\(([\s\S]+)\)\s*\{/.exec(stmt);
    if (forMatch) {
      return this.convertForStatement(stmt, lineNo);
    }

    var assignMatch = /^((?:const\s+|volatile\s+)?(?:(?:unsigned|signed|long|short|static)\s+)*[A-Za-z_]\w*(?:\s*\*\s*)?)\s+([A-Za-z_]\w*)\s*=\s*([\s\S]+)$/.exec(
      stmt
    );
    if (assignMatch && assignMatch[3].indexOf("{") < 0) {
      var ctype = assignMatch[1].replace(/^\s+|\s+$/g, "");
      var vname = assignMatch[2];
      var vexpr = assignMatch[3].replace(/;\s*$/, "");
      return this.convertDeclareOrSet(ctype, vname, vexpr, lineNo, true);
    }

    var subAssignMatch = /^([A-Za-z_]\w*)\s*\[([\s\S]+)\]\s*=\s*([\s\S]+)$/.exec(stmt.replace(/;\s*$/, ""));
    if (subAssignMatch) {
      var subBlk = this.trySubscriptAssign(
        subAssignMatch[1],
        subAssignMatch[2],
        subAssignMatch[3],
        lineNo
      );
      if (subBlk) return subBlk;
    }

    var compoundMatch = /^([A-Za-z_]\w*)\s*=\s*\1\s*([+\-*\/])\s*([\s\S]+)$/.exec(stmt.replace(/;\s*$/, ""));
    if (compoundMatch) {
      var opMap = { "+": "+", "-": "-", "*": "*", "/": "/" };
      return block(
        "variables_operation",
        lineNo,
        { type: opMap[compoundMatch[2]] || "+" },
        {
          variables: block("variables_get", lineNo, { VAR: compoundMatch[1] }),
          data: this.convertExpression(compoundMatch[3], lineNo),
        },
        { inline: "true" }
      );
    }

    var setMatch = /^([A-Za-z_]\w*)\s*=\s*([\s\S]+)$/.exec(stmt.replace(/;\s*$/, ""));
    if (setMatch) {
      return block(
        "variables_set",
        lineNo,
        { VAR: setMatch[1] },
        { VALUE: this.convertExpression(setMatch[2], lineNo) },
        { inline: "true" }
      );
    }

    if (global.cpp2block_helpers && global.cpp2block_helpers.tryStmtPattern) {
      var patStmtEarly = global.cpp2block_helpers.tryStmtPattern(this, stmt, lineNo);
      if (patStmtEarly) {
        return this._stmtSuppressOrBlock(patStmtEarly);
      }
    }

    var callExpr = stmt.replace(/;\s*$/, "");
    var ast = this.parseExpression(callExpr);
    if (ast.type === "call") {
      var cfg = global.cpp2block_config;
      if (cfg && cfg.globalFunctionD && cfg.globalFunctionD[ast.name]) {
        var explicit = cfg.globalFunctionD[ast.name](this, ast.args || [], { line: lineNo, raw: stmt });
        if (explicit !== undefined) return this._stmtSuppressOrBlock(explicit);
      } else {
        var blk = this.tryGlobalStmt(ast.name, ast.args || [], lineNo, stmt);
        if (blk) return this._stmtSuppressOrBlock(blk);
      }
    }
    if (ast.type === "scopedCall") {
      var scopedBlk = this.tryScopedMember(ast.scope, ast.method, ast.args || [], lineNo, ast);
      if (scopedBlk) {
        if (global.cpp2block_helpers && global.cpp2block_helpers.isSuppress(scopedBlk)) return null;
        if (scopedBlk.nodeType) return scopedBlk;
        if (Array.isArray(scopedBlk)) return scopedBlk[0];
        return scopedBlk;
      }
    }
    if (ast.type === "memberCall") {
      var mblk = this.tryMemberHandler(ast.obj, ast.method, ast.args || [], lineNo, ast);
      if (mblk) {
        if (global.cpp2block_helpers && global.cpp2block_helpers.isSuppress(mblk)) return null;
        if (mblk.nodeType) return mblk;
        if (Array.isArray(mblk)) return mblk[0];
        return mblk;
      }
    }

    if (global.cpp2block_helpers && global.cpp2block_helpers.tryStmtPattern) {
      var patStmt = global.cpp2block_helpers.tryStmtPattern(this, stmt, lineNo);
      return this._stmtSuppressOrBlock(patStmt) || this.factoryStmt(stmt, lineNo);
    }

    return this.factoryStmt(stmt, lineNo);
  };

  CppToBlocks.prototype.convertDeclareOrSet = function (ctype, vname, vexpr, lineNo, isDeclare) {
    var typeMap = {
      int: "int",
      long: "long",
      float: "float",
      double: "double",
      char: "char",
      String: "String",
      bool: "boolean",
      boolean: "boolean",
      "unsigned long": "unsigned long",
      "unsigned int": "unsigned int",
    };
    var t = ctype.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    var mapped = typeMap[t] || t.split(/\s+/).pop() || "int";
    if (isDeclare) {
      return block(
        "variables_declare",
        lineNo,
        { variables_type: "global_variate", VAR: vname, TYPE: mapped },
        { VALUE: this.convertExpression(vexpr, lineNo) },
        { inline: "true" }
      );
    }
    return block(
      "variables_set",
      lineNo,
      { VAR: vname },
      { VALUE: this.convertExpression(vexpr, lineNo) },
      { inline: "true" }
    );
  };

  CppToBlocks.prototype.extractBlockBody = function (stmt) {
    var open = stmt.indexOf("{");
    if (open < 0) return "";
    var close = CppToBlocks.findMatchingBrace(stmt, open);
    if (close < 0) return "";
    return stmt.substring(open + 1, close);
  };

  CppToBlocks.prototype.convertDoWhileStatement = function (stmt, lineNo) {
    var open = stmt.indexOf("{");
    var close = CppToBlocks.findMatchingBrace(stmt, open);
    var body = stmt.substring(open + 1, close);
    var tail = stmt.substring(close + 1).replace(/^\s+/, "");
    var whileMatch = /^while\s*\(\s*(!)?\s*\(?([\s\S]*?)\)?\s*\)\s*;?\s*$/.exec(tail);
    if (!whileMatch) return this.factoryStmt(stmt, lineNo);
    var mode = whileMatch[1] ? "false" : "true";
    var cond = whileMatch[2].replace(/^\s+|\s+$/g, "");
    var bodyBlocks = this.convertStatementList(body, lineNo);
    return block(
      "do_while",
      lineNo,
      { type: mode },
      { select_data: this.convertExpression(cond, lineNo) },
      { inline: "true" },
      {},
      { input_data: bodyBlocks.length ? [this.chainBlocks(bodyBlocks)] : [] }
    );
  };

  CppToBlocks.prototype.convertSwitchStatement = function (stmt, lineNo) {
    var pStart = stmt.indexOf("(");
    var pEnd = this._findMatchingParen(stmt, pStart);
    var swExpr = stmt.substring(pStart + 1, pEnd).replace(/^\s+|\s+$/g, "");
    var open = stmt.indexOf("{", pEnd);
    var close = CppToBlocks.findMatchingBrace(stmt, open);
    var body = stmt.substring(open + 1, close);
    var cases = [];
    var re = /case\s+([\s\S]+?)\s*:\s*([\s\S]*?)(?=case\s+|default\s*:|$)/g;
    var m;
    while ((m = re.exec(body)) !== null) {
      cases.push({ val: m[1].replace(/^\s+|\s+$/g, ""), body: m[2].replace(/break\s*;?\s*$/i, "") });
    }
    var defaultMatch = /default\s*:\s*([\s\S]*?)(?=case\s+|$)/.exec(body);
    var mutations = {};
    var values = { IF0: this.convertExpression(swExpr, lineNo) };
    var statements = {};
    if (cases.length) {
      mutations["@elseif"] = String(cases.length);
      for (var ci = 0; ci < cases.length; ci++) {
        values["IF" + (ci + 1)] = this.convertExpression(cases[ci].val, lineNo);
        var cBlocks = this.convertStatementList(cases[ci].body, lineNo);
        statements["DO" + (ci + 1)] = cBlocks.length ? [this.chainBlocks(cBlocks)] : [];
      }
    }
    if (defaultMatch) {
      mutations["@else"] = "1";
      var dBlocks = this.convertStatementList(defaultMatch[1].replace(/break\s*;?\s*$/i, ""), lineNo);
      statements.ELSE = dBlocks.length ? [this.chainBlocks(dBlocks)] : [];
    }
    return block(
      "controls_switch_case",
      lineNo,
      {},
      values,
      { inline: "true" },
      mutations,
      statements
    );
  };

  CppToBlocks.prototype.convertIfStatement = function (stmt, lineNo) {
    var condStart = stmt.indexOf("(");
    var condEnd = this._findMatchingParen(stmt, condStart);
    var cond = stmt.substring(condStart + 1, condEnd);
    var afterCond = stmt.substring(condEnd + 1).replace(/^\s+/, "");
    var thenBody = "";
    var elseBody = "";
    if (afterCond.charAt(0) === "{") {
      var thenClose = CppToBlocks.findMatchingBrace(afterCond, 0);
      thenBody = afterCond.substring(1, thenClose);
      var rest = afterCond.substring(thenClose + 1).replace(/^\s+/, "");
      if (/^else\b/.test(rest)) {
        rest = rest.replace(/^else\s*/, "");
        if (rest.charAt(0) === "{") {
          var elseClose = CppToBlocks.findMatchingBrace(rest, 0);
          elseBody = rest.substring(1, elseClose);
        }
      }
    }
    var thenBlocks = this.convertStatementList(thenBody, lineNo);
    var mutations = {};
    var statements = { DO0: thenBlocks.length ? [this.chainBlocks(thenBlocks)] : [] };
    if (elseBody) {
      mutations["@else"] = "1";
      var elseBlocks = this.convertStatementList(elseBody, lineNo);
      statements.DO1 = elseBlocks.length ? [this.chainBlocks(elseBlocks)] : [];
    }
    return block(
      "controls_if",
      lineNo,
      {},
      { IF0: this.convertExpression(cond, lineNo) },
      { inline: "true" },
      mutations,
      statements
    );
  };

  CppToBlocks.prototype.convertWhileStatement = function (stmt, lineNo) {
    var condStart = stmt.indexOf("(");
    var condEnd = this._findMatchingParen(stmt, condStart);
    var cond = stmt.substring(condStart + 1, condEnd);
    var body = this.extractBlockBody(stmt);
    var bodyBlocks = this.convertStatementList(body, lineNo);
    return block(
      "controls_whileUntil",
      lineNo,
      { MODE: "WHILE" },
      { BOOL: this.convertExpression(cond, lineNo) },
      { inline: "true" },
      {},
      { DO: bodyBlocks.length ? [this.chainBlocks(bodyBlocks)] : [] }
    );
  };

  CppToBlocks.prototype.convertForStatement = function (stmt, lineNo) {
    var pStart = stmt.indexOf("(");
    var pEnd = this._findMatchingParen(stmt, pStart);
    var header = stmt.substring(pStart + 1, pEnd);
    var parts = header.split(";");
    if (parts.length >= 3) {
      var init = parts[0].replace(/^\s+|\s+$/g, "");
      var cond = parts[1].replace(/^\s+|\s+$/g, "");
      var step = parts[2].replace(/^\s+|\s+$/g, "");
      var varName = "i";
      var fromExpr = "0";
      var stepExpr = "1";
      var initAssign = init.match(/(?:int|long|byte|char|unsigned\s+\w+)\s+([A-Za-z_]\w*)\s*=\s*(.+)/);
      if (initAssign) {
        varName = initAssign[1];
        fromExpr = initAssign[2];
      } else {
        var simpleAssign = init.match(/^([A-Za-z_]\w*)\s*=\s*(.+)/);
        if (simpleAssign) {
          varName = simpleAssign[1];
          fromExpr = simpleAssign[2];
        }
      }
      var stepAssign = step.match(/^([A-Za-z_]\w*)\s*(\+\+|--|\+=\s*.+|-=\s*.+)$/);
      if (stepAssign) {
        if (stepAssign[2] === "++") stepExpr = "1";
        else if (stepAssign[2] === "--") stepExpr = "-1";
        else if (/^\+=/.test(stepAssign[2])) stepExpr = stepAssign[2].replace(/^\+=\s*/, "");
        else if (/^-=/.test(stepAssign[2])) stepExpr = "-" + stepAssign[2].replace(/^-=\s*/, "");
      }
      var body = this.extractBlockBody(stmt);
      var bodyBlocks = this.convertStatementList(body, lineNo);
      return block(
        "controls_for",
        lineNo,
        { VAR: varName },
        {
          FROM: this.convertExpression(fromExpr, lineNo),
          TO: this.convertExpression(cond, lineNo),
          STEP: this.convertExpression(stepExpr, lineNo),
        },
        { inline: "true" },
        {},
        { DO: bodyBlocks.length ? [this.chainBlocks(bodyBlocks)] : [] }
      );
    }
    return this.factoryStmt(stmt, lineNo);
  };

  CppToBlocks.prototype.convertStatementList = function (body, lineNo) {
    var stmts = CppToBlocks.splitStatements(body);
    var blocks = [];
    for (var i = 0; i < stmts.length; i++) {
      var piece = stmts[i].replace(/^\s+|\s+$/g, "");
      if (!piece) continue;
      if (/^\{[\s\S]*\}$/.test(piece)) {
        piece = piece.substring(1, piece.length - 1);
        var inner = this.convertStatementList(piece, lineNo);
        for (var j = 0; j < inner.length; j++) blocks.push(inner[j]);
        continue;
      }
      if (/^(if|while|for)\b/.test(piece)) {
        blocks.push(this.convertStatement(piece, lineNo));
        continue;
      }
      if (
        global.cpp2block_helpers &&
        global.cpp2block_helpers.tryStmtSeqPattern &&
        i + 1 < stmts.length
      ) {
        var nextPiece = stmts[i + 1].replace(/^\s+|\s+$/g, "");
        var peek = [];
        for (var pk = 2; pk <= 4 && i + pk < stmts.length; pk++) {
          peek.push(stmts[i + pk].replace(/^\s+|\s+$/g, ""));
        }
        var seqBlk = global.cpp2block_helpers.tryStmtSeqPattern(
          this,
          piece,
          nextPiece,
          lineNo,
          peek
        );
        if (seqBlk) {
          blocks.push(seqBlk);
          i++;
          var extra = (seqBlk && seqBlk._cpp2blockConsumeExtra) || 0;
          if (extra > 0) i += extra;
          continue;
        }
      }
      blocks.push(this.convertStatement(piece, lineNo));
    }
    return blocks.filter(Boolean);
  };

  CppToBlocks.prototype.parseFunctions = function (code) {
    var funcs = [];
    // 允许 void setup(){} void loop(){} 写在同一行（不要求行首）
    var re =
      /\b((?:void|int|long|float|double|bool|boolean|byte|char|String|unsigned\s+\w+|static\s+\w+)\s+)?([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{/g;
    var m;
    while ((m = re.exec(code)) !== null) {
      var ret = (m[1] || "void").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
      var name = m[2];
      var brace = code.indexOf("{", m.index + m[0].length - 1);
      if (brace < 0) continue;
      var close = CppToBlocks.findMatchingBrace(code, brace);
      if (close < 0) continue;
      funcs.push({
        name: name,
        ret: ret || "void",
        body: code.substring(brace + 1, close),
        index: m.index,
      });
      re.lastIndex = close + 1;
    }
    return funcs;
  };

  CppToBlocks.prototype.functionHasReturnValue = function (body) {
    return /\breturn\s+[^;]+;/.test(body);
  };

  CppToBlocks.prototype.convertPreamble = function (code) {
    var blocks = [];
    var H = global.cpp2block_helpers;
    if (!H || !H.tryPreamblePattern) return blocks;
    var body = String(code || "");
    var funcIdx = body.search(/\b(void|int|long|float|double|bool|boolean|byte|char|String|unsigned\s+\w+)\s+setup\s*\(/);
    if (funcIdx < 0) funcIdx = body.length;
    var head = body.substring(0, funcIdx);
    var lines = head.split("\n");
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, "");
      if (!line || /^#/.test(line)) continue;
      var blk = H.tryPreamblePattern(this, line, i + 1);
      if (blk) blocks.push(blk);
    }
    return blocks;
  };

  CppToBlocks.prototype.convertFunctionDef = function (fn, lineNo) {
    var hasRet =
      fn.ret !== "void" || this.functionHasReturnValue(fn.body);
    var type = hasRet ? "procedures_defreturn" : "procedures_defnoreturn";
    var bodyBlocks = this.convertStatementList(fn.body, lineNo);
    var fields = { NAME: fn.name };
    if (hasRet && fn.ret && fn.ret !== "void") fields.TYPE = fn.ret;
    return block(
      type,
      lineNo,
      fields,
      {},
      { inline: "true" },
      {},
      { STACK: bodyBlocks.length ? [this.chainBlocks(bodyBlocks)] : [] }
    );
  };

  CppToBlocks.prototype.convertSourceToCodeBlock = function (cpp_source) {
    var xml = document.createElement("xml");
    xml.appendChild(
      block("factory_block_with_textarea", 0, {
        VALUE: String(cpp_source == null ? "" : cpp_source),
      })
    );
    return global.xmlToString(xml);
  };

  CppToBlocks.prototype.convertSource = function (cpp_source) {
    var xml = document.createElement("xml");
    var src = String(cpp_source == null ? "" : cpp_source);
    this._src = src;
    this.sourceLines = src.split("\n");

    if (global.cpp2block_config && typeof global.cpp2block_config.reset === "function") {
      global.cpp2block_config.reset();
    }

    this._helperFuncs = Object.create(null);
    this._consumedHelperFuncs = [];
    this._specialtyPins = Object.create(null);
    this._hasUltrasonicSpecialty = false;

    if (!src.replace(/\s+/g, "")) {
      return { xml: global.xmlToString(xml), error: null };
    }

    var error = null;
    try {
      var cleaned = CppToBlocks.stripComments(src);
      var preambleBlocks = this.convertPreamble(cleaned);
      var funcs = this.parseFunctions(cleaned);
      var setupFn = null;
      var loopFn = null;
      var otherFuncs = [];
      for (var fi = 0; fi < funcs.length; fi++) {
        if (funcs[fi].name === "setup") setupFn = funcs[fi];
        else if (funcs[fi].name === "loop") loopFn = funcs[fi];
        else {
          otherFuncs.push(funcs[fi]);
          this._helperFuncs[funcs[fi].name] = funcs[fi].body;
        }
      }

      // 先识别超声波助手，再转 setup，才能抑制伴生 pinMode / Serial.begin
      if (global.cpp2block_helpers && global.cpp2block_helpers.premarkUltrasonicHelpers) {
        global.cpp2block_helpers.premarkUltrasonicHelpers(this);
      }

      // 先转 loop（消费 checkdistance 调用 → chaoshengbo2），再转 setup
      var loopBlocks = loopFn ? this.convertStatementList(loopFn.body, 1) : [];
      var setupBlocks = setupFn
        ? this.convertStatementList(setupFn.body, 1).filter(Boolean)
        : [];
      if (preambleBlocks.length) setupBlocks = preambleBlocks.concat(setupBlocks);

      if (setupFn) {
        // setup 为空时不生成 base_setup，除非 loop 也为空（纯骨架往返）
        if (setupBlocks.length || !loopBlocks.length) {
          var setupChain = setupBlocks.length ? this.chainBlocks(setupBlocks) : null;
          var setupBlock = block("base_setup", 1, {}, {}, { inline: "true" }, {}, {
            DO: setupChain ? [setupChain] : [],
          });
          xml.appendChild(setupBlock);
        }
      }

      if (loopBlocks.length) {
        // Mixly 惯例：loop 体为顶层语句链（用 next 串联），不是彼此漂浮
        xml.appendChild(this.chainBlocks(loopBlocks));
      }

      for (var oi = 0; oi < otherFuncs.length; oi++) {
        if (this._consumedHelperFuncs.indexOf(otherFuncs[oi].name) >= 0) continue;
        xml.appendChild(this.convertFunctionDef(otherFuncs[oi], this.lineOf(otherFuncs[oi].index)));
      }
    } catch (e) {
      error = e;
      xml = document.createElement("xml");
      xml.appendChild(
        block("factory_block_with_textarea", 0, { VALUE: src })
      );
    }

    return { xml: global.xmlToString(xml), error: error };
  };

  global.CppToBlocks = CppToBlocks;
})(typeof window !== "undefined" ? window : this);
