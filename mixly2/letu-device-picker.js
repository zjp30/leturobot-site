/* LetuRobot 设备选择弹窗
 * 1) 包住 navigator.serial.requestPort：点「添加设备」先弹自己的「选择连接方式」框
 * 2) 选「串口设备」→ 放行给浏览器原生端口列表（授权保留，插拔后自动重连，行为不变）
 * 3) 选「蓝牙设备」→ 在编辑器内弹「连接蓝牙小车」，自动扫描并自动连接，不跳转页面
 *    连接成功后交回一个"虚拟串口"给 Mixly，积木照常写
 * 不改动 mixly.min.js / main.bundle.js。
 */
(function () {
  'use strict';
  if (window.__letuDevicePicker) return;
  window.__letuDevicePicker = true;

  var NUS_SVC = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  var NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';   // 网页写入（发给板子）
  var NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';   // 板子通知（网页接收）
  var ALLOW = false;
  var styleInjected = false;
  var VER = "v32";           // 版本号只在这里改
  /* 只有用户点“添加设备”时才弹本框；初始化固件/上传选串口必须直接走浏览器原生，
     否则会把原来的“初始化固件”对话框顶掉，看起来像“没有下拉菜单”。 */
  var PICK_NEXT = false;
  var pickArmTimer = null;
  function armPick() {
    PICK_NEXT = true;
    try { clearTimeout(pickArmTimer); } catch (e) {}
    pickArmTimer = setTimeout(function () { PICK_NEXT = false; }, 4000);
  }
  function isAddDeviceTarget(t) {
    var el = t && (t.nodeType === 1 ? t : t.parentElement);
    if (!el || !el.closest) return false;
    var b = el.closest("button,a,[role=button],.layui-btn,.mixly-btn");
    if (!b) return false;
    var txt = (b.textContent || "").replace(/\s+/g, "");
    if (txt.indexOf("添加设备") !== -1) return true;
    var id = (b.id || "") + " " + (b.className || "");
    return /addDevice|add-device|adddevice/i.test(id);
  }
  if (document && document.addEventListener) {
    document.addEventListener("pointerdown", function (e) { if (isAddDeviceTarget(e.target)) armPick(); }, true);
    document.addEventListener("click", function (e) { if (isAddDeviceTarget(e.target)) armPick(); }, true);
  }
  var activePort = null;                                  // 当前虚拟串口
  var activeName = 'LETU';                                // 当前设备名（广播名，含 MAC 后四位）

  /* ---------------- 调试（只进控制台，不占界面） ---------------- */
  function hex(b) {
    var s = "";
    for (var i = 0; i < b.length && i < 24; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16) + " ";
    return s.trim() + (b.length > 24 ? " ..." : "");
  }
  function dbg(msg) {
    try { console.log("[LETU-BLE] " + msg); } catch (e) {}
  }
  /* 启动横幅：一打开页面就能确认拿到的是哪一版，省得靠猜缓存。 */
  try { dbg('picker build 1203-S26 已加载 <<<'); } catch (e) {}

  /* ---------------- 样式 ---------------- */
  function injectStyle() {
    if (styleInjected) return;
    styleInjected = true;
    var css = ''
      + '#letuDpMask{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(2px);z-index:2147483000;display:flex;align-items:center;justify-content:center;font:14px/1.5 "Microsoft YaHei",system-ui,sans-serif}'
      + '#letuDpBox{width:520px;max-width:94vw;background:#fff;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.35);padding:22px 24px 18px;box-sizing:border-box}'
      + '#letuDpBox h3{margin:0;font-size:17px;color:#111827;font-weight:700}'
      + '.letuDpRow{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0 14px}'
      + '.letuDpItem{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;padding:14px 6px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;cursor:pointer;text-align:center;transition:.15s}'
      + '.letuDpItem:hover{border-color:#2f7cf6;background:#f4f8ff;transform:translateY(-1px)}'
      + '.letuDpItem.off{opacity:.45;cursor:not-allowed}'
      + '.letuDpItem.off:hover{border-color:#e5e7eb;background:#fff;transform:none}'
      + '.letuDpIco{width:38px;height:38px;flex:0 0 38px;border-radius:9px;background:#eef4ff;display:flex;align-items:center;justify-content:center}'
      + '.letuDpTxt{min-width:0}'
      + '.letuDpTxt b{display:block;font-size:14px;color:#111827;font-weight:600;white-space:nowrap}'
      + '#letuDpCancel{width:100%;padding:9px 0;border:1px solid #e5e7eb;border-radius:9px;background:#f9fafb;color:#374151;font-size:13.5px;cursor:pointer}'
      + '#letuDpCancel:hover{background:#f3f4f6}'
      /* 第二个框：连接蓝牙小车 */
      + '.letuScanWrap{display:flex;align-items:center;gap:13px;padding:13px 14px;border:1px solid #e5e7eb;border-radius:11px;background:#fafbfd;margin-bottom:12px}'
      + '.letuSpinner{width:26px;height:26px;flex:0 0 26px;border-radius:50%;border:2px solid #e5e7eb;border-top-color:#2f7cf6;animation:letuSpin .9s linear infinite}'
      + '.letuSpinner.off{animation:none;border-top-color:#e5e7eb}'
      + '.letuSpinner.ok{animation:none;border-color:#22c55e}'
      + '@keyframes letuSpin{to{transform:rotate(360deg)}}'
      + '.letuScanTxt{flex:1;min-width:0}'
      + '.letuScanTxt b{display:block;font-size:14px;color:#111827;font-weight:600}'
      + '.letuScanTxt span{display:block;font-size:12px;color:#6b7280;margin-top:2px}'
      + '.letuErr{color:#dc2626;font-size:12.5px;margin:0 0 10px}'
      + '.letuActions{display:flex;gap:10px;margin:0}'
      + '.letuActions button{flex:1;padding:9px 0;border-radius:9px;font-size:13.5px;cursor:pointer}'
      + '#letuRescan{border:1px solid #2f7cf6;background:#f4f8ff;color:#2f7cf6;font-weight:600}'
      + '#letuRescan:hover{background:#e9f1ff}'
      + '.letuTip{font-size:12px;color:#9ca3af;margin:12px 0 0}'
      /* 常驻“已连接”条：点它才断开，不点就一直连着 */
      + '#letuBleBar{position:fixed;left:50%;bottom:38px;transform:translateX(-50%);z-index:2147483050;display:flex;align-items:center;gap:11px;padding:9px 14px;background:rgba(254,226,226,.93);backdrop-filter:blur(6px);border:1px solid rgba(248,113,113,.5);border-radius:10px;box-shadow:0 8px 26px rgba(220,38,38,.16);font:13px/1.4 "Microsoft YaHei",system-ui,sans-serif;cursor:pointer;user-select:none;transition:.15s}'
      + '#letuBleBar:hover{border-color:#f87171;background:rgba(254,202,202,.97);transform:translateX(-50%) translateY(-1px)}'
      + '#letuBleBar .dot{width:8px;height:8px;flex:0 0 8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18)}'
      + '#letuBleBar .txt{color:#7f1d1d;white-space:nowrap}'
      + '#letuBleBar .txt b{font-weight:600}'
      + '#letuBleBar .act{color:#dc2626;font-weight:700;letter-spacing:.5px;padding-left:11px;border-left:1px solid rgba(248,113,113,.4);white-space:nowrap}'
      + '#letuBleBar .sub{color:#b91c1c;font-size:12px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '#letuBleBar .sub:empty{display:none}'
      + '@media (max-width:560px){#letuDpBox{padding:16px}.letuDpRow{grid-template-columns:repeat(2,1fr)}}';
    var s = document.createElement('style');
    s.id = 'letuDpStyle';
    s.textContent = css;
    document.head.appendChild(s);
  }

  var ICON = {
    serial: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2f7cf6" stroke-width="1.8"><path d="M4 7h16v6H4z"/><path d="M7 13v6m4-6v6m4-6v6" stroke-linecap="round"/><path d="M8 7V4h8v3" stroke-linecap="round"/></svg>',
    usb: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#22a06b" stroke-width="1.8"><path d="M12 21V7"/><path d="M9 4h6l-3-2-3 2z"/><circle cx="7" cy="8" r="1.6"/></svg>',
    hid: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h1m2 0h1m2 0h1m2 0h1M7 14h10" stroke-linecap="round"/></svg>',
    ble: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2f7cf6" stroke-width="1.8"><path d="M8 6.5 16 17.5 12 20V4l4 2.5L8 17.5" stroke-linejoin="round" stroke-linecap="round"/></svg>'
  };

  function toast(msg) {
    var t = document.createElement('div');
    t.style.cssText = 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:2147483100;'
      + 'background:#111827;color:#fff;padding:10px 16px;border-radius:8px;font:13px/1.4 "Microsoft YaHei",sans-serif;'
      + 'box-shadow:0 8px 24px rgba(0,0,0,.35);max-width:80vw;text-align:center';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2800);
  }

  /* 状态消息一律走底部这条，不再单独弹一个居中的黑色浮框 */
  var statEl = null;
  function barMsg(msg) {
    try {
      if (barEl) {
        var sub = barEl.querySelector('.sub');
        if (sub) {
          sub.textContent = msg;
          clearTimeout(sub._t);
          sub._t = setTimeout(function () { sub.textContent = ''; }, 4000);
          return;
        }
      }
      if (!statEl) {
        statEl = document.createElement('div');
        statEl.id = 'letuBleStat';
        statEl.style.cssText = 'position:fixed;left:50%;bottom:38px;transform:translateX(-50%);z-index:2147483049;'
          + 'background:rgba(254,226,226,.93);backdrop-filter:blur(6px);border:1px solid rgba(248,113,113,.5);border-radius:10px;'
          + 'box-shadow:0 8px 26px rgba(220,38,38,.16);'
          + 'padding:9px 14px;font:13px/1.4 "Microsoft YaHei",system-ui,sans-serif;color:#7f1d1d;white-space:nowrap;'
          + 'max-width:80vw;overflow:hidden;text-overflow:ellipsis';
        document.body.appendChild(statEl);
      }
      statEl.textContent = msg;
      statEl.style.display = '';
      clearTimeout(statEl._t);
      statEl._t = setTimeout(function () { if (statEl) statEl.style.display = 'none'; }, 4000);
    } catch (e) { toast(msg); }
  }

  /* ---------------- 常驻“已连接”条：点击才断开，不点不断 ---------------- */
  var barEl = null;
  function hideBleBar() {
    if (barEl && barEl.parentNode) barEl.parentNode.removeChild(barEl);
    barEl = null;
  }
  function showBleBar(name, onCut) {
    hideBleBar();
    injectStyle();
    var el = document.createElement('div');
    el.id = 'letuBleBar';
    el.title = '点击断开蓝牙连接';
    el.innerHTML = '<span class="dot"></span><span class="txt">蓝牙已连接 <b></b></span><span class="sub"></span><span class="act">断开</span>';
    var nb = el.querySelector('b');
    if (nb) nb.textContent = name || 'LETU';
    var fired = false;
    function doCut(ev) {
      try { if (ev) { ev.stopPropagation(); ev.preventDefault(); } } catch (e) {}
      if (fired) return;
      fired = true;
      try { if (onCut) onCut(); } catch (e) {}
      setTimeout(function () { fired = false; }, 600);
    }
    el.addEventListener('mousedown', doCut, true);
    el.addEventListener('click', doCut, true);
    document.body.appendChild(el);
    barEl = el;
    if (statEl) { statEl.style.display = 'none'; }
  }

  /* ---------------- 虚拟串口：把 BLE 当 SerialPort 交给 Mixly ---------------- */
  function makePort(transport, label) {
    var self = {};
    var listeners = {};
    var ctrl = null, rs = null, ws = null;
    var _userClosed = false;   /* 用户点 × 主动关掉监视器 */

    function fire(type, detail) {
      var ev = { type: type, target: self, port: self, detail: detail };
      (listeners[type] || []).forEach(function (fn) { try { fn(ev); } catch (e) {} });
    }

    function feed(bytes) {
      if (!ctrl) {
        /* 读到一半被 cancel（关掉串口监视器、或 Mixly 换了 reader）时 ctrl 会被清空。
           这时候如果直接 return，数据就被静默丢掉 —— 控制台一直打印"<- 收到"、
           串口监视器却一个字没有，就是这里。重建一次流再喂。 */
        dbg('!! feed: ctrl 为空，重建读流');
        try { ensureStreams(); } catch (e) {}
      }
      if (!ctrl) { dbg('!! feed: 重建后仍无 ctrl，丢弃 ' + bytes.length + 'B'); return; }
      try { ctrl.enqueue(bytes); }
      catch (e) { dbg('!! feed: enqueue 失败 ' + bytes.length + 'B :: ' + String(e && e.message || e)); }
      ensureDisplay();
      restartReader();
      kickDisplay();
      kickOnData();
    }

    /* 收到数据 = 串口一定是开着的。如果这时 tab 还是黄点（dirty/negative），
       说明有人绕过了 onOpen 那条路把读循环跑起来了，面板却没人点亮。
       每轮上传只兜一次，补发 onOpen 把绿点和"开启"提示补上。 */
    var _onOpenKicked = false;
    function kickOnData() {
      if (_onOpenKicked) return;
      _onOpenKicked = true;
      setTimeout(function () {
        if (!self._alive) return;
        try {
          var mgr = getStatusMgr();
          var sb = mgr && mgr.getStatusBarById ? mgr.getStatusBarById(label) : null;
          if (!sb) return;
          var d = null;
          try {
            var w = findMixlyWin(), dd = (w && w.document) || document;
            d = dd.querySelector('.chrome-tab[data-tab-type="serial"]');
          } catch (e) {}
          var bad = d ? /dirty|negative|pending|warning/.test(String(d.className || '')) : true;
          if (bad) {
            dbg('!! 已有数据但 tab 仍是黄点，兜底补发 onOpen');
            kickSerialOnOpen(sb);
          }
        } catch (e) {}
      }, 500);
    }

    /* 收到字节时顺手点一下面板。不做长时间轮询：只补两次（600ms/1200ms），
       过了这个窗口还没建出 tab，说明得靠上传收尾那一下去点按钮。 */
    var _kickAt = 0, _kickTimer = null;
    function kickDisplay() {
      _kickAt = Date.now() + 1300;
      if (_kickTimer) return;
      var run = function () {
        try {
          if (!self._alive) { clearInterval(_kickTimer); _kickTimer = null; return; }
          ensureDisplay();
          restartReader(true);
        } catch (e) {}
        if (Date.now() > _kickAt) { clearInterval(_kickTimer); _kickTimer = null; }
      };
      _kickTimer = setInterval(run, 600);
      run();
    }

    /* 这条端口的串口 tab 还不存在时，只能走官方入口：点一次工具栏的「串口」。
       tab 建好后会一直留在状态栏，再上传就直接点亮，不会反复打扰用户。 */
    var _nudgePanelAt = 0;
    function openSerialPanelOnce(force) {
      /* 已经有 tab 就绝不再点：点一次会走 open()，里面发 Ctrl-C/Ctrl-D，
         会把正在跑的板子打断。以前因为检测不到 tab 反复点，才出现"总重启"。
         force=true 时跳过这个判断（上传收尾用：那次本来就要让 Mixly 完整
         open 一遍，读取循环才会启动，监视器才有数据）。 */
      if (!force && serialTabInDom()) return;
      if (Date.now() - _nudgePanelAt < 3000) return;   /* 限流，别连环点 */
      /* Mixly 的工具栏按钮不是监听 click，而是走 mousedown/pointerdown 那一套；
         直接 el.click() 在它身上等于没点。这里按完整事件序列派发一遍，
         pointer 事件浏览器不支持时退回 mouse 事件。 */
      function realClick(el) {
        try {
          var r = el.getBoundingClientRect();
          var doc = el.ownerDocument || document;
          var view = doc.defaultView || window;
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          /* 按钮上面盖着一个 <a class="icon-usb">，真实点击命中的是它。
             Mixly 的事件委托在 document 上、按 target 判断该执行哪条命令，
             所以这里用坐标取真实命中元素，再沿祖先链派发。 */
          var target = el;
          try { var hit = doc.elementFromPoint(cx, cy); if (hit) target = hit; } catch (e) {}
          var chain = [], n = target;
          for (var d = 0; n && d < 4; d++) {
            chain.push(n);
            if (n.classList && n.classList.contains('mixly-nav')) break;
            n = n.parentElement;
          }
          if (chain.indexOf(el) < 0) chain.push(el);
          var opt = {
            bubbles: true, cancelable: true, view: view, button: 0,
            clientX: cx, clientY: cy
          };
          var seq = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
          for (var c = 0; c < chain.length; c++) {
            for (var s = 0; s < seq.length; s++) {
              var t = seq[s], ev;
              try {
                if (t.indexOf('pointer') === 0 && typeof PointerEvent === 'function' && view.PointerEvent) {
                  ev = new view.PointerEvent(t, opt);
                } else {
                  ev = new view.MouseEvent(t, opt);
                }
              } catch (e2) {
                ev = new view.MouseEvent(t.replace('pointer', 'mouse'), opt);
              }
              try { chain[c].dispatchEvent(ev); } catch (e3) {}
            }
          }
          return true;
        } catch (e) { return false; }
      }
      /* 按钮可能不在当前文档：Mixly 有时把工具栏放在 iframe 里，遍历一遍。 */
      var wins = [];
      try { wins.push(window); } catch (e) {}
      try { if (window.top && window.top !== window) wins.push(window.top); } catch (e) {}
      try { for (var a = 0; a < window.frames.length; a++) wins.push(window.frames[a]); } catch (e) {}
      for (var k = 0; k < wins.length; k++) {
        try {
          var doc = wins[k].document;
          if (!doc) continue;
          var btns = doc.querySelectorAll('button,[role=button],.mixly-btn,a');
          for (var i = 0; i < btns.length; i++) {
            var txt = (btns[i].textContent || '').replace(/\s+/g, '');
            if (txt === '串口' || txt === '串口监视器') {
              _nudgePanelAt = Date.now();
              dbg('!! 串口 tab 还没建，替用户点一次「串口」');
              if (!realClick(btns[i])) { try { btns[i].click(); } catch (e3) {} }
              /* 点完之后再报一次实况：tab 建出来没有、面板有没有高度 */
              setTimeout(function () { diagLink('after-click'); }, 900);
              return;
            }
          }
        } catch (e) {}
      }
      dbg('!! 没找到「串口」按钮');
    }

    /* Mixly 的串口读取循环（#jt/#MT）只在 open() 时启动一次：它拿到 readable 后
       一直 read，一旦读到 done 就退出，而且退出后不会自己重启 —— 只有再走一次
       open() 才会重新 getReader()。上传走的是 esptool 那条通道，它收尾时只调
       close()、不再调 open()，于是循环读到 done 就死了；之后 feed() 又会建一条
       新流，字节全进了没人读的流 —— 表现就是标签标题的计数一直涨、监视器永远空白。
       这里在「这个端口的 tab 开着、但没人正在读、而且最近没有在写」的时候，
       把它的读取循环重新拉起来。
       只动 manager（getSerial()），绝不调状态栏的 open()：后者在 ctrlCBtn=true 时
       会发 Ctrl-C、清空监视器再复位板子，会把正在跑的程序打断。 */
    var _lastTx = 0, _nudgeAt = 0;
    function restartReader(force) {
      if (rs && rs.locked) return;                  /* 有人正在读，不用管 */
      if (!force && Date.now() - _lastTx < 1500) return;   /* 正在上传/写入，别插手 */
      if (Date.now() - _nudgeAt < 800) return;      /* 限流 */
      _nudgeAt = Date.now();
      try {
        var w = findMixlyWin();
        var tabs = w && w.Mixly && w.Mixly.mainStatusBarTabs;
        var sb = tabs && tabs.getStatusBarById && tabs.getStatusBarById(label);
        var mgr = sb && sb.getSerial && sb.getSerial();
        if (!mgr || typeof mgr.open !== 'function') return;
        dbg('!! 监视器读取循环没在跑，重新拉起 ' + label);
        Promise.resolve()
          .then(function () { return (typeof mgr.close === 'function') ? mgr.close() : null; })
          .then(function () { return mgr.open(115200); })
          .catch(function (e) { dbg('!! 重拉失败：' + String(e && e.message || e)); });
      } catch (e) {}
    }

    /* 面板空白的真正原因在这里：Mixly 的串口面板内部有一个“显示开关”（ESC 里是
       #dm，初始 false），只有在它自己的 open() 里才会被 startRead() 打开；
       而 open() 在 ctrlCBtn=true 时会先发 Ctrl-C、清屏、复位板子，所以绝对不能调。
       结果：字节一路走到 onChar，却因为开关是 false 只累加到 #tm，addValue 永不执行
       —— 标签标题的计数一直涨、监视器一个字都不显示。
       setStatus(true) / startRead() 都是公开方法，只影响显示态，不碰串口也不复位。 */
    var _dispAt = 0;
    function ensureDisplay() {
      if (Date.now() - _dispAt < 500) return;   /* 限流，别每包都查 */
      _dispAt = Date.now();
      try {
        var w = findMixlyWin();
        var tabs = w && w.Mixly && w.Mixly.mainStatusBarTabs;
        var sb = tabs && tabs.getStatusBarById && tabs.getStatusBarById(label);
        if (!sb) return;
        if (typeof sb.isOpened === 'function' && !sb.isOpened() && typeof sb.setStatus === 'function') {
          sb.setStatus(true);
          dbg('!! 面板显示开关未打开，已置为已开启（只改显示，不发 Ctrl-C）');
        }
        if (typeof sb.startRead === 'function') sb.startRead();
      } catch (e) { dbg('!! ensureDisplay 失败：' + String(e && e.message || e)); }
    }

    var _txBytes = 0;
    var _suppressCC = false;   /* 面板打开期间拦截 Ctrl-C/Ctrl-D，避免板子软复位 */
    function ensureStreams() {
      if (!rs) {
        rs = new ReadableStream({
          start: function (c) { ctrl = c; },
          cancel: function () { ctrl = null; rs = null; }
        });
      }
      if (!ws) {
        ws = new WritableStream({
          write: function (chunk) {
            var b = (chunk instanceof Uint8Array) ? chunk : new Uint8Array(chunk);
            /* 打开面板时 Mixly 会调 interrupt()/reset()：0x03 中断、0x04 软复位。
               USB 板上无所谓，蓝牙板上 04 会把协议栈一起重启 → 断连重连循环。
              10/13 是顺带的回车换行，一起吞掉，保证拦干净。 */
            if (_suppressCC) {
              var onlyCtrl = b.length > 0;
              for (var i = 0; i < b.length; i++) {
                var v = b[i];
                if (v !== 3 && v !== 4 && v !== 10 && v !== 13) { onlyCtrl = false; break; }
              }
              if (onlyCtrl) {
                dbg('!! 面板打开期间拦截 Ctrl-C/Ctrl-D（' + hex(b) + '），避免板子软复位');
                return Promise.resolve();
              }
            }
            _lastTx = Date.now();          /* 有写入就不去动读取循环 */
            _txBytes += b.length;          /* 用来区分"上传收尾的 close"和"用户点 X 关的 close" */
            if (_txBytes > 800) { _panelOnce = false; _onOpenKicked = false; }   /* 新的一轮上传开始了，解锁面板处理 */
            dbg('-> 写入 ' + b.length + 'B  ' + hex(b));
            return Promise.resolve(transport.send(b)).catch(function (e) {
              dbg('写入失败：' + String(e && e.message || e));
              throw e;
            });
          }
        });
      }
    }

    var _rxTotal = 0, _rxDec = null, _lastKick = 0;
    try { _rxDec = new TextDecoder('utf-8'); } catch (e) { _rxDec = null; }
    transport.onData(function (bytes) {
      _rxTotal += bytes.length;
      dbg('<- 收到 ' + bytes.length + 'B  ' + hex(bytes));
      /* 标签页标题当计数器：串口监视器空白时，看它涨不涨就知道字节到底有没有到这一层。 */
      try { document.title = 'LETU 收 ' + _rxTotal + 'B'; } catch (e) {}
      /* 上传完成的可靠信号是板子回的"任务已入槽"。不依赖 esptool 是否调 close()，
         听到就主动把面板拉起来；tab 已经在的话 panelReady 只点亮、不会重复点。 */
      var txt = '';
      try { txt = _rxDec ? _rxDec.decode(bytes, { stream: true }) : ''; } catch (e) {}
      if (/已入槽/.test(txt) && Date.now() - _lastKick > 2000) {
        _lastKick = Date.now();
        dbg('!! 检测到上传完成信号，开始点亮串口面板');
        setTimeout(function () { try { self._requestPanel(); } catch (e) {} }, 300);
      }
      feed(bytes);
    });
    ensureStreams();
    self._alive = true;

    self.getInfo = function () { return { usbVendorId: 0x303a, usbProductId: 0x1001, letuLabel: label }; };
    /* 原生 SerialPort 是 EventTarget：Mixly 建串口 tab 时会往上挂 disconnect 等监听，
       我们这个是手写的普通对象，没有 addEventListener，一调就抛 TypeError，于是
       tab 建不出来（手动点也开不了）。第二次上传能开，是因为 esptool 走过一次
       port.open()，内部顺手把状态栏建好了。这里把接口补齐，让它跟真串口一致。 */
    var _et = null;
    try { _et = new EventTarget(); } catch (e) { _et = null; }
    self.addEventListener = function (t, fn, o) { try { _et && _et.addEventListener(t, fn, o); } catch (e) {} };
    self.removeEventListener = function (t, fn, o) { try { _et && _et.removeEventListener(t, fn, o); } catch (e) {} };
    self.dispatchEvent = function (ev) { try { return _et ? _et.dispatchEvent(ev) : true; } catch (e) { return true; } };
    self.forget = function () { return Promise.resolve(); };
    try {
      Object.defineProperty(self, 'connected', { get: function () { return true; }, configurable: true });
    } catch (e) {}
    /* 流必须在创建时就存在且不为 null：
       Mixly 的 open() 用 #NT() 判断 readable/writable，两个都为 null 时它会走
       “super.open + 跳过 #jt()” 的分支，读取循环永远不启动 —— 这正是编辑器里
       写进去没反应、等 '>>>' 超时（中断失败）的根因。 */
    self.open = function () { _userClosed = false; ensureStreams(); return Promise.resolve(); };
    self.close = function () {
      try { dbg('!! port.close() 被调用 ← ' + String((new Error().stack || '').split('\n')[2] || '').trim().slice(0, 90)); } catch (e) {}
      /* 区分两种 close：
         - 上传收尾（esptool 只 close 不再 open）→ 传完要把面板开起来；
         - 用户点串口面板左下角的 × 主动关闭 → 必须真的关掉，绝不能自动再开。
         靠"刚才有没有大量写入"判断：上传前一定连着写了几千字节。 */
      var wasUpload = (_txBytes > 800) && (Date.now() - _lastTx < 4000);
      _txBytes = 0;
      try { if (ctrl) ctrl.close(); } catch (e) {}
      ctrl = null; rs = null; ws = null;
      ensureStreams();          /* 立刻换成新流，但仍然不 disconnect GATT */
      if (!wasUpload) {
        _userClosed = true;
        dbg('!! 用户主动关闭串口，不自动重开');
        return Promise.resolve();
      }
      /* 上传收尾走的就是这里（esptool 只 close、不再 open）。
         必须等 esptool 真正收尾（板子收到结束帧、退出下载模式、响一声）之后再动面板：
         以前是立刻拔插，结果把还在收尾的写入一起掐了 —— 浏览器进度条到 100%，
         板子却卡在下载界面不退出、不响、不运行。1.5 秒是留出来的余量。 */
      setTimeout(function () {
        if (self._simOut) return;   /* 假拔插过程里 Mixly 也会 close 一次，别在这里再触发一轮 */
        /* 万一还有零星写入，再往后让一让，绝不和 esptool 抢端口 */
        if (Date.now() - _lastTx < 700) { setTimeout(self._requestPanel.bind(self, true), 700); return; }
        try { self._requestPanel(); } catch (e) { setTimeout(function () { panelReady(0); }, 0); }
      }, 1500);
      return Promise.resolve();
    };

    /* 拿状态栏管理器。官方源码里它是 StatusBarsManager 的**静态** getMain()：
         static { this.getMain = function(){ ... managersRegistry.getItem(first) } }
       以前在 Mixly 上找 getMain，永远是 undefined，所以一直拿不到。 */
    function getStatusMgr(explicitWin) {
      try {
        var w = explicitWin || findMixlyWin();
        var M = w && w.Mixly && w.Mixly.StatusBarsManager;
        if (M && typeof M.getMain === 'function') {
          var m = M.getMain();
          if (m) return m;
        }
      } catch (e) {}
      return null;
    }

    /* 走米思齐自己的官方入口：main.getStatusBarsManager().openSelectedPort()。
       它就是工具栏「串口」按钮背后的那一下（先 show() 展开面板，再 add + changeTo
       + open）。唯一的坑是它只认底部下拉框里"选中"的端口，所以先把下拉框选到
       我们这条蓝牙口上，再调它 —— 这就是"原来能自动开"的那条路。 */
    function openViaOfficial() {
      var w = findMixlyWin();
      if (!w || !w.Mixly) return false;
      var main = null, mgr = null;
      try { main = (typeof w.Mixly.getMain === 'function') ? w.Mixly.getMain() : null; } catch (e) {}
      try { if (!mgr) mgr = getStatusMgr(w); } catch (e) {}
      if (!mgr && main) {
        try {
          mgr = (typeof main.getStatusBarsManager === 'function') ? main.getStatusBarsManager() : null;
        } catch (e) {}
      }
      if (!mgr || typeof mgr.openSelectedPort !== 'function') return false;
      /* ⓪ 像"第二次上传"那样把端口列表重刷一遍。
         米思齐的下拉框只有在 renderSelectBox() 重建时，才会把当前端口选中
         并 trigger('change')；第一次刚连上时这一步从没发生过，下拉是空的，
         于是点「串口」只弹一句"无设备"。第二次上传前 esptool 会重新取端口，
         顺带把列表刷了一遍 —— 这正是"第二次才正常"的由来。这里手动补上。 */
      try {
        var S0 = w.Mixly.Serial;
        if (S0 && typeof S0.refreshPorts === 'function') {
          S0.refreshPorts();
          dbg('!! 已 refreshPorts()，模拟第二次上传前的状态刷新');
        }
      } catch (e) {}
      /* ① 把下拉框选到这条口。选项里没有它就没法走官方入口，直接返回 false。 */
      try {
        var sel = (typeof main.getPortSelector === 'function') ? main.getPortSelector() : null;
        if (sel && sel.length) {
          if (sel.val() !== label) {
            var found = false;
            try {
              sel.find('option').each(function () { if (this.value === label) found = true; });
            } catch (e) {}
            if (!found) { dbg('!! 下拉框里没有 ' + label); return false; }
            sel.val(label);
            try { sel.trigger('change'); } catch (e) {}
          }
        }
      } catch (e) {}
      /* ② 确认选中的确实是这条口，再点官方那一下。 */
      try {
        var S = w.Mixly.Serial;
        var cur = (S && typeof S.getSelectedPortName === 'function') ? S.getSelectedPortName() : null;
        if (cur !== label) { dbg('!! 下拉选中仍是 ' + String(cur)); return false; }
      } catch (e) { return false; }
      try {
        mgr.openSelectedPort();
        dbg('!! 已走官方 openSelectedPort()');
        return true;
      } catch (e) {
        dbg('!! openSelectedPort 抛错：' + String(e && e.message || e));
        return false;
      }
    }

    /* 直接让 Mixly 自己把串口 tab 建出来。
       点工具栏「串口」最后落到的是 openSelectedPort()，它先读下拉框里选中的端口名，
       读不到就只弹一句"无设备"然后返回 —— 这正是"点了没反应"的原因：这个蓝牙
       虚拟口没被选进下拉框。真正建 tab 的动作是 onSelectMenu 里的
       manager.add("serial", 端口名) + changeTo + open()，这里直接走这一步，
       不经过下拉框。 */
    function ensureSerialTab() {
      var w = findMixlyWin();
      if (!w || !w.Mixly) return false;
      var tabs = w.Mixly.mainStatusBarTabs;
      if (!tabs || typeof tabs.add !== 'function') return false;
      /* openSelectedPort() 是 this.show() 之后再建 tab：那个 show() 是把底部
         整个状态栏面板展开。少了这一步，tab 建出来了但面板还是收起/高度 0，
         从外面看就是"点了没反应、板子却响了"。这里先展开面板。 */
      try { if (typeof tabs.show === 'function') tabs.show(); } catch (e) {}
      var sb = null;
      try { sb = tabs.getStatusBarById(label); } catch (e) {}
      if (!sb) {
        try {
          tabs.add('serial', label);
          dbg('!! 直接 manager.add("serial", ' + label + ')');
        } catch (e) {
          dbg('!! add 失败：' + String(e && e.message || e));
          return false;
        }
        try { sb = tabs.getStatusBarById(label); } catch (e) {}
      }
      if (!sb) return false;
      try { if (typeof tabs.changeTo === 'function') tabs.changeTo(label); } catch (e) {}
      try { if (typeof tabs.show === 'function') tabs.show(); } catch (e) {}
      try { if (typeof sb.show === 'function') sb.show(); } catch (e) {}
      try { if (typeof sb.setStatus === 'function') sb.setStatus(true); } catch (e) {}
      try { if (typeof sb.startRead === 'function') sb.startRead(); } catch (e) {}
      try {
        if (typeof sb.isInited === 'function' && sb.isInited() &&
            typeof sb.isOpened === 'function' && !sb.isOpened() &&
            typeof sb.open === 'function') {
          var p = sb.open();
          if (p && p.catch) p.catch(function () {});
        }
      } catch (e) {}
      return true;
    }

    /* 上传收尾后的面板处理，立即执行：
       - tab 已存在 → 打开显示开关 + 重拉读取循环（force 绕过 1.5 秒写保护）
       - tab 不存在 → 先直接 manager.add("serial", 端口名) 建一个；
         建不出来再退回点「串口」按钮。建完 400/800/1200ms 各补点亮一次。 */
    /* 状态栏里到底有没有串口 tab —— 只看 DOM。这台机器拿不到 tab 管理器，
       靠它判断会永远误报"没建"，然后反复点串口，把板子 Ctrl-C/Ctrl-D 打断。
       只认 data-tab-type=serial：以前拿标题里有没有 LETU 兜底，会把别的 tab 误判成已建。 */
    function serialTabDomList() {
      try {
        var w = findMixlyWin();
        var d = (w && w.document) || document;
        if (!d) return [];
        var out = [], ts = d.querySelectorAll('.chrome-tab');
        for (var i = 0; i < ts.length; i++) {
          out.push((ts[i].getAttribute('data-tab-type') || '?') + ':' +
                   (ts[i].getAttribute('title') || ts[i].textContent || '').replace(/\s+/g, ' ').slice(0, 24));
        }
        return out;
      } catch (e) { return []; }
    }
    function serialTabInDom() {
      try {
        var w = findMixlyWin();
        var d = (w && w.document) || document;
        if (!d) return false;
        return !!d.querySelector('.chrome-tab[data-tab-type="serial"]');
      } catch (e) { return false; }
    }

    /* open() 本身只是"把串口打开"，面板变绿、打印"==串口 X 开启=="、
       启动读取渲染，全都挂在内层 Serial 的 onOpen 回调上：
         statusbar-serial: this.#serial_.bind('onOpen', () => { setStatus(true); setValue(...) })
       这条回调只有在 web 层的 Serial 自己 open 成功时才会跑；我们直接调
       statusBar.open() 是绕过去的，所以必须手动把 onOpen 通知出去。 */
    function kickSerialOnOpen(sb) {
      var ser = null;
      try { ser = (typeof sb.getSerial === 'function') ? sb.getSerial() : null; } catch (e) {}
      dbg('!! getSerial=' + (ser ? 'Y' : 'N') + ' onOpen=' + (ser && typeof ser.onOpen === 'function' ? 'Y' : 'N'));
      if (ser && typeof ser.onOpen === 'function') {
        try {
          ser.onOpen();
          dbg('!! 已补发 serial.onOpen()：点亮面板 + 打印开启提示');
        } catch (e) { dbg('!! onOpen 抛错：' + String(e && e.message || e)); }
      } else {
        dbg('!! 拿不到内层 Serial，onOpen 补发不了');
      }
      try { sb.setStatus(true); } catch (e) {}
      try { if (typeof sb.startRead === 'function') sb.startRead(); } catch (e) {}
      /* 状态机有可能已经认为"开着"（setStatus 里 isOpened()===true 就直接 return，
         什么都不改），于是黄点一直留着。这里绕过状态机，直接往面板写一行、
         并把 DOM 上的标记改成已连接样式。 */
      try {
        var cur = (typeof sb.getValue === 'function') ? (sb.getValue() || '') : '';
        if (cur.indexOf('开启') < 0) {
          if (typeof sb.setValue === 'function') {
            sb.setValue('==' + MsgPort() + ' ' + label + ' 开启==\n');
            dbg('!! 直接写入开启提示');
          }
        }
      } catch (e) { dbg('!! setValue 失败：' + String(e && e.message || e)); }
      try { paintTabPositive(); } catch (e) {}
      /* 刚点亮又被某个 onClose 抹掉的情况（"先绿一下马上变黄"），补一次 */
      setTimeout(function () {
        try { if (self._alive) paintTabPositive(); } catch (e) {}
      }, 1200);
    }

    function MsgPort() {
      try {
        var w = findMixlyWin();
        var L = w && w.Mixly && w.Mixly.Msg && w.Mixly.Msg.Lang;
        var s = L && L['statusbar.serial.port'];
        if (s) return s;
      } catch (e) {}
      return '串口';
    }

    /* 黄点/绿点只是 tab 上的一个小圆点。拿不到 setMarkStatus 的落点时，
       直接按 DOM 把 tab 上的状态标记改成"已连接"那一档。 */
    function paintTabPositive() {
      var w = findMixlyWin();
      var d = (w && w.document) || document;
      var st = d.querySelector('.chrome-tab[data-tab-type="serial"]');
      if (!st) return;
      st.classList.remove('dirty');
      var marks = st.querySelectorAll('[class*="mark"],[class*="status"],[class*="point"],[class*="dot"]');
      for (var i = 0; i < marks.length; i++) {
        var el = marks[i];
        el.className = String(el.className)
          .replace(/negative|red|warning|pending/g, 'positive');
        if (!/positive/.test(el.className)) el.className += ' positive';
      }
      dbg('!! 已把 tab 标记刷成已连接（DOM 兜底）');
    }

    /* 官方 StatusBarSerial.open() 里：
         if (SELECTED_BOARD?.serial?.ctrlCBtn) { interrupt(); reset(); } else { startRead(); }
       这个字段是运行时读的，所以就"开面板这一下"临时关掉 —— 既不会发
       Ctrl-C/Ctrl-D（蓝牙不会断、板子不复位），又不影响上传流程
       （上传需要 ctrlCBtn=true 才会先发中断进 raw REPL）。
       注意：open() 里有好几个 await 之后才读这个字段，所以必须等它整个跑完
       再还原，不能同步 finally。 */
    function noCtrlCOpen(sb, done) {
      var b = null;
      try { b = (typeof SELECTED_BOARD !== 'undefined') ? SELECTED_BOARD : null; } catch (e) {}
      var cs = (b && b.serial) ? b.serial : null;
      var old = cs ? cs.ctrlCBtn : null;
      dbg('!! noCtrlCOpen: SELECTED_BOARD=' + (b ? 'Y' : 'N') + ' ctrlCBtn=' + String(old));
      if (cs) { try { cs.ctrlCBtn = false; } catch (e) {} }
      /* 不管那个开关拿没拿到，出口一律拦 03/04 —— 这是唯一可靠的一道保险 */
      _suppressCC = true;
      var finish = function () {
        _suppressCC = false;
        if (cs && old !== null) { try { cs.ctrlCBtn = old; } catch (e) {} }
        kickSerialOnOpen(sb);
        if (done) { try { done(); } catch (e) {} }
      };
      try {
        Promise.resolve(sb.open()).then(finish, function (e) {
          dbg('!! sb.open 失败：' + String(e && e.message || e));
          finish();
        });
      } catch (e) { dbg('!! sb.open 抛错：' + String(e && e.message || e)); finish(); }
    }

    var _lastPanelAt = 0;
    function panelReady(depth) {
      if (!self._alive) return;
      if (depth === 0) {
        /* close() 和"已入槽"信号可能前后脚都来，限流一下别做两遍 */
        if (Date.now() - _lastPanelAt < 200) return;
        _lastPanelAt = Date.now();
      }
      var has = false, tabs = null, mgr = null, sb = null;
      try {
        var w = findMixlyWin();
        tabs = w && w.Mixly && w.Mixly.mainStatusBarTabs;
        has = !!(tabs && tabs.getStatusBarById && tabs.getStatusBarById(label));
      } catch (e) {}
      /* 正式路径：静态 getMain() 拿管理器，再按 id 取状态栏对象 */
      try { mgr = getStatusMgr(); } catch (e) {}
      if (mgr) {
        try { sb = mgr.getStatusBarById ? mgr.getStatusBarById(label) : null; } catch (e) {}
        if (sb) has = true;
        if (!tabs) tabs = mgr;
      }
      if (!has) has = serialTabInDom();
      if (depth === 0) {
        diagLink('panel');
        /* 不管走哪个分支都把 DOM 实况报出来：tab 清单 + 那个 serial tab 到底可不可见 */
        var st = null, stv = 'none', act = '?';
        try {
          var dw = findMixlyWin(), dd = (dw && dw.document) || document;
          st = dd.querySelector('.chrome-tab[data-tab-type="serial"]');
          if (st) {
            var rr = st.getBoundingClientRect();
            stv = (st.offsetParent ? 'vis' : 'hidden') + '/' +
                  (rr.width | 0) + 'x' + (rr.height | 0) +
                  '/disp=' + (st.style.display || '-') +
                  '/cls=' + (st.className || '').replace(/\s+/g, '.').slice(0, 40);
          }
          var at = dd.querySelector('.chrome-tab.active') || dd.querySelector('.chrome-tab[data-active="true"]');
          if (at) act = (at.getAttribute('data-tab-type') || '?') + ':' +
                        (at.getAttribute('title') || at.textContent || '').replace(/\s+/g, ' ').slice(0, 20);
        } catch (e) {}
        dbg('!!diag[dom] serialTab=' + (has ? 'Y' : 'N') + ' ' + stv +
            ' act=' + act + ' list=' + serialTabDomList().join(' | '));
        /* 管理器/状态栏对象到底拿没拿到 —— 这是能不能真正打开的关键 */
        var inf = 'mgr=' + (mgr ? 'Y' : 'N') + ' sb=' + (sb ? 'Y' : 'N');
        if (sb) {
          try { inf += ' inited=' + (typeof sb.isInited === 'function' ? (sb.isInited() ? 'Y' : 'N') : '?'); } catch (e) {}
          try { inf += ' opened=' + (typeof sb.isOpened === 'function' ? (sb.isOpened() ? 'Y' : 'N') : '?'); } catch (e) {}
        }
        dbg('!!diag[sb] ' + inf);
      }
      if (has) {
        /* tab 已经在：只点亮，绝不再点串口 —— 那会发 Ctrl-C/Ctrl-D 打断板子 */
        try { if (tabs && typeof tabs.show === 'function') tabs.show(); } catch (e) {}
        try { if (tabs && typeof tabs.changeTo === 'function') tabs.changeTo(label); } catch (e) {}
        /* 拿到状态栏对象就走正路：changeTo 切过去 + 干净 open（不中断、不复位）。
           官方那边的判断是 isInited() && !isOpened() 才 open，我们这个口子
           经常卡在未初始化，所以这里不依赖它，直接开。 */
        if (mgr && sb) {
          dbg('!! 走状态栏对象直接打开（不中断、不复位）');
          try { if (typeof mgr.show === 'function') mgr.show(); } catch (e) {}
          try { if (typeof mgr.changeTo === 'function') mgr.changeTo(label); } catch (e) {}
          try { sb.setStatus(true); } catch (e) {}
          try { if (typeof sb.startRead === 'function') sb.startRead(); } catch (e) {}
          try {
            /* 官方 web/serialport.js 的读循环：reader 读到 done 就 finally → close() → onClose。
               我们上传收尾 close 过一次流，它就把端口关了、读循环永久退出；再想开时
               open() 里 `if (this.isOpened()) resolve()` 又直接返回，读循环不会重建。
               所以只有"读循环确实死了"才关闭重开；它还活着（readable 被 reader 持锁）
               就只做切换 —— 否则每点一次串口，板子都会响两声/闪两下。 */
            var serX = null;
            try { serX = (typeof sb.getSerial === 'function') ? sb.getSerial() : null; } catch (e) {}
            var loopAlive = false;
            try { loopAlive = !!(rs && rs.locked); } catch (e) {}
            var needReopen = !!(serX && typeof serX.isOpened === 'function' && serX.isOpened());
            if (needReopen && loopAlive) {
              dbg('!! 读循环仍在（readable 已锁），只切换不重开，不打扰板子');
              /* 只 setStatus(true) 是不够的：状态机认为"已开"时会直接 return，
                 DOM 上的黄点和"==串口 X 开启=="那行都不会出现（数据却在刷）。
                 所以这里同样要补发一次 onOpen，把面板点亮、把提示写出来。 */
              kickSerialOnOpen(sb);
            } else if (needReopen && typeof serX.close === 'function') {
              dbg('!! 内层 Serial 标记已开但读循环已死，关闭后完整重开');
              try { Promise.resolve(serX.close()).catch(function () {}); } catch (e) {}
              setTimeout(function () { try { noCtrlCOpen(sb); } catch (e) {} }, 150);
            } else {
              noCtrlCOpen(sb);
            }
          } catch (e) {}
          return;
        }
        try {
          var dw3 = findMixlyWin(), dd3 = (dw3 && dw3.document) || document;
          var V3 = dd3.defaultView || window;
          function tapTab(el) {
            if (!el) return;
            var r3 = el.getBoundingClientRect();
            var o3 = { bubbles: true, cancelable: true, view: V3, button: 0,
                       clientX: r3.left + r3.width / 2, clientY: r3.top + r3.height / 2 };
            el.dispatchEvent(new V3.MouseEvent('mousedown', o3));
            el.dispatchEvent(new V3.MouseEvent('mouseup', o3));
            el.dispatchEvent(new V3.MouseEvent('click', o3));
          }
          /* 主 tab 先把面板切到串口，再点一次"监视器"子 tab，让渲染区挂上去 */
          tapTab(dd3.querySelector('.chrome-tab[data-tab-type="serial"]'));
          setTimeout(function () {
            try { tapTab(dd3.querySelector('.chrome-tab[data-tab-type="serial_output"]')); } catch (e) {}
          }, 250);
        } catch (e) {}
        ensureDisplay();
        restartReader(true);
        return;
      }
      /* 没有 tab 才去开。openSerialPanelOnce 自带限流，多轮最多点一次。 */
      dbg('!!diag[dom] serialTab=' + (has ? 'Y' : 'N') + ' list=' + serialTabDomList().join(' | '));
      openSerialPanelOnce();
      if (depth < 3) {
        setTimeout(function () { panelReady(depth + 1); }, 700);
      }
    }
    /* 彻底作废：通知 Mixly 这个“串口”已经没了，让它把 serialN 从下拉里摘掉 */
    self._retire = function () {
      self._alive = false;
      /* 先给板子发一条"用户主动断开"的暗号，板子收到才真正关蓝牙。
         网页自己断开重连（上传完脚本再打开串口监视器）不会发这条，
         板子就不会误以为用户要关，服务线程继续留着等重连 —— 否则
         程序一上传完连接就没了，监视器挂上去一个字都收不到。 */
      var old = ctrl;
      try {
        if (transport && transport.send) {
          transport.send(new TextEncoder().encode('\r\n#LETU-BYEBYE\r\n'));
        }
      } catch (e) {}
      ctrl = null; rs = null; ws = null;
      /* 留 90ms 让上面那包写出去，再关读流 */
      setTimeout(function () { try { if (old) old.close(); } catch (e) {} }, 90);
      /* 两路通知：Mixly 的串口封装有的版本听自定义 listeners，有的听 DOM 事件。
         两边都发一次，确保 serialN 从下拉里摘掉，不留下"幽灵端口"。 */
      try { fire('disconnect'); } catch (e) {}
      /* 顺手把 Mixly 上挂着的串口 tab 关掉，否则下次连接会从 serial1 变成 serial2 */
      try { closeBleTabOnly(); } catch (e) {}
      try { if (typeof activeName !== 'undefined') activeName = null; } catch (e) {}
      /* 再从 Mixly 的端口注册表里把这个虚拟口摘掉，否则下拉里一直留着一个死端口 */
      try {
        var _w = findMixlyWin();
        var _ws = _w && _w.Mixly && _w.Mixly.Web && _w.Mixly.Web.Serial;
        if (_ws) {
          /* 先让它忘掉当前选中的端口：否则它随后自己去 close 这个已经被
             摘掉的端口，就是 null.close —— 上传时报“上传失败”的元凶。 */
          /* 只有当它当前选中的就是这条蓝牙端口时才清掉。
             以前无条件置 null，会把用户已经选好的 USB 串口一起清空，
             之后用 USB 上传就报 null。 */
          try { if (_ws.currentPort === self) _ws.currentPort = null; } catch (e) {}
          if (typeof _ws.removePort === 'function') _ws.removePort(self);
        }
      } catch (e) {}
      /* Web Serial 标准事件：Mixly 的串口列表就是靠 ondisconnect 把条目摘掉的。
         只发自定义事件的话它不认识，端口就一直挂在列表里，重连再叠一个 SERIAL2。 */
      try {
        if (typeof self.ondisconnect === 'function') {
          self.ondisconnect({ type: 'disconnect', target: self, port: self });
        }
      } catch (e) {}
      try {
        if (typeof Event === 'function') self.dispatchEvent(new Event('disconnect'));
      } catch (e) {}
    };
    self.forget = function () {
      /* 模拟拔插期间 Mixly 可能顺手调 forget()：那会真的关掉蓝牙链路。
         这时候必须忽略，只当"从列表里摘掉"。 */
      if (self._simOut) return Promise.resolve();
      try { transport.close(); } catch (e) {}
      return self.close();
    };    /* 网页侧"假拔插"：只发事件、不动 GATT 链路，板子不重启、任务不中断。
       USB 上传完之所以能自动开面板，是因为端口经历了一次"消失→重新出现"，
       Mixly 按新端口重新 open() 一遍，顺手把 statusbar 建出来。蓝牙这边链路
       一直不断，这个动作从没发生过 —— 手动点「串口」时它看见旧 tab 还在，
       就只 changeTo，永远不开。这里补上这一次拔插。 */
    self._simOut = false;
    self._simBusy = false;
    self._simReplug = function (done) {
      if (self._simBusy) { if (done) setTimeout(function () { try { done(); } catch (e) {} }, 120); return; }
      self._simBusy = true;
      var api2 = navigator.serial;
      function say(kind) {
        try { self.dispatchEvent({ type: kind, target: self, port: self }); } catch (e) {}
        try { if (typeof self['on' + kind] === 'function') self['on' + kind]({ type: kind, target: self, port: self }); } catch (e) {}
        try { if (api2 && typeof api2.dispatchEvent === 'function') api2.dispatchEvent({ type: kind, target: api2, port: self }); } catch (e) {}
        try { if (api2 && typeof api2['on' + kind] === 'function') api2['on' + kind]({ type: kind, target: api2, port: self }); } catch (e) {}
      }
      function poke() {
        try {
          var w = findMixlyWin();
          var S = w && w.Mixly && w.Mixly.Serial;
          if (S && typeof S.refreshPorts === 'function') S.refreshPorts();
        } catch (e) {}
        try {
          var w2 = findMixlyWin();
          var ws = w2 && w2.Mixly && w2.Mixly.Web && w2.Mixly.Web.Serial;
          if (ws && typeof ws.refreshPorts === 'function') ws.refreshPorts();
        } catch (e) {}
      }
      dbg('!! 模拟拔插：先摘掉 ' + label);
      self._simOut = true;
      try { activePort = null; } catch (e) {}
      say('disconnect');
      poke();
      setTimeout(function () {
        dbg('!! 模拟拔插：放回 ' + label);
        try { activePort = self; } catch (e) {}
        self._simOut = false;
        say('connect');
        poke();
        setTimeout(function () {
          self._simBusy = false;
          if (done) { try { done(); } catch (e) {} }
        }, 200);
      }, 550);
    };
    /* 统一入口：上传收尾 → 处理面板。
       一次上传只处理一轮：close() 和板子回的"已入槽"会前后脚都来，
       以前各自跑一遍，于是面板关→开→关→开，看起来"开两次、重启两次"。
       另外，假拔插会给 navigator.serial 发 disconnect + connect，Mixly 会把这条口
       当成"消失又出现"，有可能重跑一遍上传 —— 于是板子收到两遍保存命令、
       打印两遍"任务已入槽"。所以 tab 已经在的时候，绝不拔插。 */
    var _panelOnce = false;
    self._requestPanel = function (force) {
      if (force) {
        if (_panelOnce) { dbg('!! 本轮上传已开过面板，跳过重复触发'); return; }
        _panelOnce = true;
      }
      var run = function () {
        if (force) {
          dbg('!! 上传收尾：走完整 open，起读取循环');
          openSerialPanelOnce(true);
          setTimeout(function () { panelReady(0); }, 900);
        } else {
          panelReady(0);
        }
      };
      var needReplug = false;
      try { needReplug = !serialTabInDom(); } catch (e) {}
      if (needReplug) {
        dbg('!! 还没有串口 tab，先假拔插一次把它建出来');
        self._simReplug(run);
      } else {
        dbg('!! 串口 tab 已存在，跳过假拔插（避免 Mixly 重跑上传）');
        run();
      }
    };
    self.addEventListener = function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); };
    self.removeEventListener = function (type, fn) {
      if (listeners[type]) listeners[type] = listeners[type].filter(function (x) { return x !== fn; });
    };
    self.dispatchEvent = function (ev) { fire(ev && ev.type, ev); return true; };
    /* Mixly 的串口封装会调这些控制线接口，蓝牙没有这些，全部当空操作 */
    self.setSignals = function () { return Promise.resolve(); };
    self.getSignals = function () { return Promise.resolve({ dataTerminalReady: false, requestToSend: false, break: false, clearToSend: true, dataSetReady: true, dataCarrierDetect: true, ringIndicator: false }); };
    self.setDTRAndRTS = function () { return Promise.resolve(); };
    self.setDTR = function () { return Promise.resolve(); };
    self.setRTS = function () { return Promise.resolve(); };
    self.setBreak = function () { return Promise.resolve(); };
    self.sendBreak = function () { return Promise.resolve(); };
    self.getBaudRate = function () { return 115200; };
    self.getPortName = function () { return label; };
    /* 取值时就保证流是活的：Mixly 关掉串口监视器会 cancel 读流，
       旧实现把 rs 留成已作废的对象，之后不管取多少次都读到那条死流 ——
       控制台一直在收、监视器一片空白。这里每次取值先补建。 */
    Object.defineProperty(self, 'readable', { get: function () { try { ensureStreams(); } catch (e) {} return rs; } });
    Object.defineProperty(self, 'writable', { get: function () { try { ensureStreams(); } catch (e) {} return ws; } });
    self._fire = fire;
    /* Mixly 的 devicesRegistry.getHandler() 是按 constructor.name 分派的：
       "SerialPort"===e.constructor.name 才走真串口处理器并被登记成 serialN。
       普通对象 constructor 是 Object，会被判成“不支持的设备”直接丢掉，
       于是 Mixly 拿到的是它内部的软串口桩（sendBuffer 是空实现）——
       一个字都发不出去，等 '>>>' 自然超时，报“中断失败”。
       这里给原型换一个名字就叫 SerialPort 的构造器，骗过那一步分派。 */
    Object.setPrototypeOf(self, SerialPort.prototype);
    return self;
  }

  function SerialPort() {}

  function bleTransport(device) {
    var ondata = null, rx = null, tx = null, closed = false, tries = 0, reconnecting = false;
    var handler = function (e) {
      var dv = e.target.value;
      if (!ondata || !dv) return;
      ondata(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
    };
    function attach(svc) {
      return Promise.all([svc.getCharacteristic(NUS_RX), svc.getCharacteristic(NUS_TX)])
        .then(function (list) {
          rx = list[0]; tx = list[1];
          try { tx.removeEventListener('characteristicvaluechanged', handler); } catch (e) {}
          tx.addEventListener('characteristicvaluechanged', handler);
          /* Windows 会缓存"这个特征值已经订阅过"的状态：重连时直接跳过、不再写 CCCD，
             而板子那边（重启或服务重新注册之后）CCCD 其实是 0。两边就这样错开 ——
             浏览器以为订阅着，板子以为没人订，gatts_notify 全部静默丢弃，
             表现就是"连着、PEND 有数、但一个字节都收不到"。
             先显式退订再订阅，逼它重写一遍 CCCD=1；未订阅时退订会 reject，吞掉即可。 */
          var reopen = function () { return tx.startNotifications(); };
          return (tx.stopNotifications ? tx.stopNotifications().catch(function () {}) : Promise.resolve())
            .then(reopen)
            .then(function () { dbg('已订阅通知（CCCD 应为 1）'); return tx; })
            .catch(function (e) { dbg('订阅失败：' + String(e && e.message || e)); throw e; });
        });
    }
    function link() {
      return device.gatt.connect()
        .then(function (g) { return g.getPrimaryService(NUS_SVC); })
        .then(attach);
    }
    /* Windows 在首次连接时会弹系统配对框，点确定的那一下会把当前 GATT 链路掐断，
       板子那边就是 “BLE 已断开，重新广播”。这里自动重连并重新订阅通知。 */
    device.addEventListener('gattserverdisconnected', function () {
      if (closed) return;
      rx = null; tx = null;
      dbg('!! GATT 断开（系统配对/链路重置），自动重连中…');
      if (reconnecting) return;
      reconnecting = true; tries = 0;
      var attempt = function () {
        if (closed) return;
        link().then(function () {
          reconnecting = false; tries = 0;
          dbg('!! 重连成功，已重新订阅通知');
        }).catch(function (e) {
          if (++tries > 25) {
            reconnecting = false;
            dbg('!! 重连放弃：' + String(e && e.message || e));
            /* 板子被复位/断电后旧配对信息已经对不上了，清掉，下次重新配对 */
            try { if (typeof device.forget === 'function') device.forget(); } catch (_e2) {}
            return;
          }
          setTimeout(attempt, 300 + tries * 250);
        });
      };
      setTimeout(attempt, 300);
    });
    /* 带响应写入是"一问一答"的，同一时刻只能有一个 GATT 操作在飞。
       米思齐可能不等上一包回来就调下一次 send，所以这里必须全局串行排队，
       否则后面那些包会以 GATT operation already in progress 报错。 */
    var _sendChain = Promise.resolve();
    var transport = {
      onData: function (cb) { ondata = cb; },
      send: function (bytes) {
        var p = _sendChain.then(function () { return doSend(bytes); });
        _sendChain = p.catch(function () {});
        return p;
      },
      close: function () {
        closed = true;
        try { tx && tx.removeEventListener('characteristicvaluechanged', handler); } catch (e) {}
        try { device.gatt.disconnect(); } catch (e) {}
      }
    };
    function doSend(bytes) {
        /* 两条铁律，缺一不可：
           1) 链路没就绪就等，绝不静默丢弃。以前这里是
              "if (!rx) return Promise.resolve()" —— 假装发完，
              Windows 上蓝牙偶发断连的那一瞬间，包就这么凭空消失了。
              日志里的证据：file = open('/main.py', 'wb') 共 28 字节，
              板子只收到 20 字节，后面 8 字节（y', 'wb')）没了，
              而 \x04 结束符却完整到达，于是执行了一条残缺命令。
           2) 带响应写入，确认送达才前进。Write Command 无确认无流控，
              发失败也当成功，指针一前进这段数据就永久丢失。
           慢一点没关系，传得完整才是第一位的。 */
        var CH = 20, sent = 0;
        var t0 = Date.now();

        function waitRx() {
          return new Promise(function (resolve, reject) {
            (function tick() {
              if (rx) return resolve();
              if (Date.now() - t0 > 15000) return reject(new Error('蓝牙链路未就绪'));
              setTimeout(tick, 20);
            })();
          });
        }

        /* 写入一包，返回实际送达的字节数。失败时先降级包长、再重试同一位置，
           指针由调用方按"实际送达长度"前进，所以既不会重复也不会缺字节。

           提速：板端 NUS 的 RX 特征同时声明了 WRITE_NO_RESPONSE，所以可以用
           无回执写入 —— 省掉"每包等一个连接事件拿 ATT 回执"的往返。
           代价是没有链路层流控，必须靠包间间隔让板子的 REPL 输入缓冲消化掉；
           间隔给到 10ms（20 字节/10ms ≈ 2KB/s），MicroPython 的 REPL 处理能力远高于此。
           若特征不支持无回执写入，自动退回带回执写入，正确性不变。 */
        var useNoResp = true;
        function writePart(tries) {
          var part = bytes.slice(sent, sent + CH);
          if (!part.length) return Promise.resolve(0);
          var p;
          try {
            p = (useNoResp && rx.writeValueWithoutResponse)
              ? rx.writeValueWithoutResponse(part)
              : rx.writeValue(part);
          } catch (e) {
            p = Promise.reject(e);
          }
          return p.then(function () {
            return part.length;
          }).catch(function (e) {
            /* 无回执写入被特征拒绝时，整轮退回带回执模式，不要一直撞同一堵墙 */
            if (useNoResp) {
              useNoResp = false;
              dbg('无回执写入不可用，退回带回执：' + String(e && e.message || e));
              if (tries > 0) return writePart(tries);
            }
            if (part.length > 20) { CH = 20; }
            if (tries > 0) {
              return new Promise(function (r) { setTimeout(r, 25); })
                .then(function () { return writePart(tries - 1); });
            }
            throw e;
          });
        }

        function step() {
          if (sent >= bytes.length) return Promise.resolve();
          return waitRx()
            .then(function () { return writePart(3); })
            .then(function (n) {
              sent += n;                 /* 确认写成功才前进 */
              return new Promise(function (r) { setTimeout(r, 4); });
            })
            .then(step);
        }
        return step();
    }
    return link().then(function () { return transport; });
  }

  /* ---------------- 第一个框：选择连接方式 ---------------- */
  function showPicker(cb) {
    injectStyle();
    var mask = document.createElement('div');
    mask.id = 'letuDpMask';
    mask.innerHTML = ''
      + '<div id="letuDpBox">'
      + '  <h3>选择连接方式</h3>'
      + '  <div class="letuDpRow">'
      + '  <button type="button" class="letuDpItem" data-k="serial" title="USB 数据线 + CH343 串口"><div class="letuDpIco">' + ICON.serial + '</div><div class="letuDpTxt"><b>串口设备</b></div></button>'
      + '  <button type="button" class="letuDpItem" data-k="ble" title="浏览器蓝牙框直连，不跳页"><div class="letuDpIco">' + ICON.ble + '</div><div class="letuDpTxt"><b>蓝牙设备</b></div></button>'
      + '  <button type="button" class="letuDpItem off" data-k="usb" disabled title="暂不支持"><div class="letuDpIco">' + ICON.usb + '</div><div class="letuDpTxt"><b>USB 设备</b></div></button>'
      + '  <button type="button" class="letuDpItem off" data-k="hid" disabled title="暂不支持"><div class="letuDpIco">' + ICON.hid + '</div><div class="letuDpTxt"><b>HID 设备</b></div></button>'
      + '  </div>'
      + '  <button type="button" id="letuDpCancel">取消</button>'
      + '</div>';
    document.body.appendChild(mask);

    function close() { if (mask.parentNode) mask.parentNode.removeChild(mask); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') { close(); cb(null); } }
    mask.addEventListener('click', function (e) {
      var item = e.target.closest ? e.target.closest('.letuDpItem') : null;
      if (item && !item.classList.contains('off')) { close(); cb(item.getAttribute('data-k')); return; }
      if (e.target.id === 'letuDpCancel' || e.target === mask) { close(); cb(null); }
    });
    document.addEventListener('keydown', onKey);
  }

  /* ---------------- 蓝牙：直接用浏览器自带的蓝牙选择框，连上就静默交给 Mixly ---------------- */
  function connectBle() {
    dbg('== ' + VER + '：开始连接蓝牙…');
    /* 重连前先作废上一个虚拟串口，否则 Mixly 的下拉里会一直累加
       serial1 / serial2 / serial3 —— 断开后旧条目也不会自己消失。 */
    if (activePort) {
      try { activePort._retire(); } catch (e) {}
      activePort = null;
      hideBleBar();
    }
    if (!navigator.bluetooth) {
      barMsg('这个浏览器没有蓝牙接口，请用新版 Chrome / Edge');
      return Promise.reject(new Error('NO_BLUETOOTH'));
    }
    /* 同一个设备不该每连一次就多出一个串口（SER1、SER2…）：
       新建连接之前先把上一次的虚拟串口退休掉，保证列表里始终只有一个。 */
    if (activePort) {
      try { activePort._retire(); } catch (e) {}
      activePort = null;
      hideBleBar();
    }
    var dev = null;
    return navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'LETU' }, { namePrefix: 'Letu' }, { namePrefix: 'letu' }],
      optionalServices: [NUS_SVC]
    }).then(function (d) {
      dev = d;
      barMsg('找到 ' + (d.name || 'LETU') + '，正在连接…');
      return bleTransport(d).then(function (t) {
        var port = makePort(t, d.name || 'LETU');   // 显示名用广播名 LETU-xxxx
        activePort = port;
        activeName = d.name || 'LETU';              // 三处显示统一用这个名字
        barMsg('已连接 ' + (d.name || 'LETU'));
        /* 连上后挂一条常驻提示，点它才主动断开；不点就一直连着 */
        showBleBar(d.name || 'LETU', function () {
          /* 先发暗号让板子收摊，再延迟关连接：立刻 close 会把还没来得及
             写出去的暗号一起丢掉，板子就会一直广播、进不了菜单那步。 */
          try { t.send(new TextEncoder().encode('\r\n#LETU-BYEBYE\r\n')); } catch (e) {}
          setTimeout(function () {
            try { t.close(); } catch (e) {}      /* transport.close → tx 退订 + gatt.disconnect */
            try { if (d.gatt && d.gatt.connected) { d.gatt.disconnect(); } } catch (e) {}
            try { port._retire(); } catch (e) {}  /* 通知 Mixly 摘掉 serialN，别留在下拉里 */
            /* 顺手把系统里的配对记录删掉：下次连是全新配对，不会拿 Windows 缓存的
               GATT 服务表去连（服务表一变就找不到 NUS，表现为点不动串口/再连失败）。 */
            try { if (typeof d.forget === 'function') d.forget(); } catch (e) {}
            try { if (activePort === port) activePort = null; } catch (e) {}
            hideBleBar();
            barMsg('蓝牙已断开');
          }, 120);
        });
        dbg('== ' + VER + '：虚拟串口已交给 Mixly，端口名 ' + port.getPortName());
        /* 连上就报一次链路实况：不用等上传，一眼看出 Mixly 那边能不能找到 */
        setTimeout(function () { diagLink('link'); }, 1500);
        return port;
      });
    }).catch(function (e) {
      var name = (e && e.name) || '';
      if (name === 'NotFoundError') return Promise.reject(e);            // 用户自己关掉了，不吵
      if (name === 'SecurityError' || name === 'NotAllowedError') {
        barMsg('蓝牙被系统拒绝了，检查权限');
      } else if (dev) {
        barMsg('连接失败：' + (e.message || name));
      } else {
        barMsg('没找到设备：' + (e.message || name));
      }
      return Promise.reject(e);
    });
  }

  /* ---------------- 包住 requestPort ---------------- */
  var api = navigator.serial;
  var orig = (api && typeof api.requestPort === 'function') ? api.requestPort.bind(api) : null;
  if (!orig) return;

  // getPorts 里带上虚拟端口，Mixly 刷新设备列表时也能看到它
  var origGetPorts = (typeof api.getPorts === 'function') ? api.getPorts.bind(api) : null;
  api.getPorts = function () {
    var base = origGetPorts ? origGetPorts() : Promise.resolve([]);
    return base.then(function (list) { return activePort ? list.concat([activePort]) : list; });
  };

  // 注意：WebSerial 选串口的接口是 navigator.serial.requestPort()（不是 requestDevice）
  api.requestPort = function (filters) {
    if (ALLOW) { ALLOW = false; return orig(filters); }
    // 不是从“添加设备”进来的（初始化固件、上传选串口等）→ 直接交给浏览器原生
    if (!PICK_NEXT) { return orig(filters); }
    PICK_NEXT = false;
    try { clearTimeout(pickArmTimer); } catch (e) {}
    return new Promise(function (resolve, reject) {
      showPicker(function (k) {
        if (k === 'serial') {
          ALLOW = true;
          try { orig(filters).then(resolve, reject); } catch (err) { ALLOW = false; reject(err); }
        } else if (k === 'ble') {
          // 直接用浏览器自带的蓝牙选择框（必须在这次点击的手势里调用）
          connectBle().then(resolve, reject);
        } else {
          reject(new Error('DEVICE_PICK_CANCELLED'));
        }
      });
    });
  };

  /* 链路实况一行：Mixly 在哪、tab 管理器在不在、下拉框里有没有这条口。
     只在控制台打，不占界面 —— 排查"点了没反应"全靠这一行。 */
  function diagLink(tag) {
    try {
      var w = findMixlyWin();
      var M = w && w.Mixly;
      var main = null;
      try { main = (M && typeof M.getMain === 'function') ? M.getMain() : (M && M.main); } catch (e) {}
      var mgr = null;
      try { mgr = (main && typeof main.getStatusBarsManager === 'function') ? main.getStatusBarsManager() : null; } catch (e) {}
      var tabs = M && M.mainStatusBarTabs;
      var S = M && M.Serial;
      var ports = 'n/a', sel = 'n/a', exists = 'N';
      try { ports = (S && typeof S.getCurrentPortsName === 'function') ? S.getCurrentPortsName().join('|') : 'n/a'; } catch (e) {}
      try { sel = (S && typeof S.getSelectedPortName === 'function') ? String(S.getSelectedPortName()) : 'n/a'; } catch (e) {}
      try { exists = (tabs && tabs.getStatusBarById && tabs.getStatusBarById(activeName)) ? 'Y' : 'N'; } catch (e) {}
      /* 面板到底在不在看得见的区域：容器存不存在、多高、里面有几个 tab */
      var dom = 'n/a';
      try {
        var doc = w ? w.document : document;
        var bars = doc.querySelector('.statusbars');
        var items = bars ? bars.querySelectorAll('*').length : -1;
        var h = bars ? bars.offsetHeight : -1;
        var par = bars && bars.parentElement;
        var ph = par ? par.offsetHeight : -1;
        var pd = par ? (par.isConnected ? 1 : 0) : 0;
        dom = 'barsH=' + h + ' parH=' + ph + ' live=' + pd + ' nodes=' + items;
      } catch (e) { dom = 'err'; }
      dbg('!!diag[' + tag + '] win=' + (w ? 'Y' : 'N') + ' Mixly=' + (M ? 'Y' : 'N') +
          ' tabs=' + (tabs ? 'Y' : 'N') + ' main=' + (main ? 'Y' : 'N') + ' mgr=' + (mgr ? 'Y' : 'N') +
          ' Serial=' + (S ? 'Y' : 'N') + ' tabExists=' + exists +
          ' sel=' + sel + ' ports=' + ports + ' ' + dom);
    } catch (e) {}
  }

  /* 找挂着 Mixly 的那个 window。以前要求 Mixly.Serial 必须存在，太窄：
     Mixly 4.0 的全局对象上不一定挂 Serial（名字被压缩过），一旦不挂这里就
     永远返回 null，后面所有"点亮面板 / 重拉读取 / 走官方入口"全部空转 ——
     这正是"点了没反应、板子却响"的隐藏原因。现在只要有 Mixly 就认。 */
  function findMixlyWin() {
    var cands = [];
    try { cands.push(window); } catch (e) {}
    try { if (window.top) cands.push(window.top); } catch (e) {}
    try { for (var a = 0; a < window.frames.length; a++) cands.push(window.frames[a]); } catch (e) {}
    try {
      if (window.parent && window.parent !== window) {
        cands.push(window.parent);
        for (var b = 0; b < window.parent.frames.length; b++) cands.push(window.parent.frames[b]);
      }
    } catch (e) {}
    var fallback = null;
    for (var k = 0; k < cands.length; k++) {
      try {
        var M = cands[k] && cands[k].Mixly;
        if (!M) continue;
        if (M.mainStatusBarTabs) return cands[k];
        if (!fallback) fallback = cands[k];
      } catch (e) {}
    }
    return fallback;
  }

  /* 只关蓝牙自己那个串口 tab。绝不能遍历所有 portsName 去关 ——
     真实 USB 串口也叫 serial1，一起关掉的话，插着 USB 的机器会发现
     串口标签被顺手关了。 */
  function closeBleTabOnly() {
    var w = findMixlyWin();
    if (!w || !activeName || activeName === 'LETU') return;
    try {
      var tabs = w.Mixly.mainStatusBarTabs;
      var sb = tabs && tabs.getStatusBarById && tabs.getStatusBarById(activeName);
      if (sb && typeof sb.close === 'function') sb.close();
    } catch (e) {}
  }

  try { window.letuCloseBleTabOnly = closeBleTabOnly; } catch (e) {}
})();
