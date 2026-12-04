/** MixGo Zero WebUSB Router — embedded in Mixly status bar (CH584). */
(function (global) {
  "use strict";

  /** @param {HTMLElement} root */
  function mountUsbBridge(root) {
    if (!root) throw new Error("MixlyUsbBridge: root element required");

      /* 面板文案：优先 Mixly.Msg（zh-hans / zh-hant / en）；无 Msg 时回退简体默认 */
      const UI_DEFAULTS = {
        hubHead: "WebUSB / Hub",
        linked: "\u7f51\u6865\u5df2\u8fde\u63a5",
        unlinked: "\u7f51\u6865\u672a\u8fde\u63a5",
        simLinked: "\u4eff\u771f\u7f51\u6865\uff08\u672a\u8fde\u8def\u7531\uff09",
        connect: "\u8fde\u63a5\u8bbe\u5907",
        disconnect: "\u65ad\u5f00",
        refresh: "\u5237\u65b0",
        term: "\u7ec8\u7aef",
        hubMac: "\u8def\u7531 MAC",
        fwVer: "\u56fa\u4ef6\u7248\u672c",
        ch: "\u4fe1\u9053\u9891\u6bb5",
        pwr: "\u53d1\u5c04\u529f\u7387",
        nodes: "\u7ec8\u7aef\u8282\u70b9",
        log: "\u65e5\u5fd7",
        logOn: "\u5f00\u542f",
        verbose: "\u8be6\u7ec6",
        clear: "\u6e05\u65e5\u5fd7",
        hint: "\u7ec8\u7aef\u914d\u7f6e\u5fc5\u987b\u4e0e\u672c\u914d\u7f6e\u4e00\u81f4",
        emptyLine1: "\u7b49\u5f85\u7ec8\u7aef\u4e0a\u7ebf",
        emptyLine2: "Hub \u8f6e\u8be2 <code>?|mac</code> / <code>N|0|1</code>",
        cfgCh: "\u4fe1\u9053",
        cfgPwr: "\u529f\u7387",
        applyRf: "\u5e94\u7528",
        applied: "\u5df2\u4e0b\u53d1 C|",
        needLink: "\u8bf7\u5148\u8fde\u63a5\u8bbe\u5907",
        s1: "\u4e0a\u884c / \u4e0b\u884c",
        s2: "HTTP \u6210\u529f\u00b7\u5931\u8d25",
        s3: "\u5728\u7ebf\u8282\u70b9 / \u4e0a\u9650",
        s4: "\u8fde\u63a5\u65f6\u957f",
        ready: "\u8def\u7531\u5c31\u7eea READY",
        readBreak: "\u8bfb\u4e2d\u65ad ",
        noWebusb: "\u5f53\u524d\u6d4f\u89c8\u5668\u4e0d\u652f\u6301 WebUSB\uff0c\u8bf7\u7528 Chrome/Edge\u3002",
        noIface: "\u672a\u627e\u5230 WebUSB bulk \u63a5\u53e3",
        connected: "\u5df2\u8fde\u63a5 ",
        fail: "\u8fde\u63a5\u5931\u8d25 ",
        closed: "\u5df2\u65ad\u5f00",
        boot: "\u6253\u5f00\u672c\u9875\u540e\u70b9\u300c\u8fde\u63a5\u8bbe\u5907\u300d\u3002\u987b https \u6216 localhost\u3002",
        mixioNotStarted: "MixIO \u672a\u542f\u52a8",
        mixioLocalHub: "MixIO \u672c\u5730\u67a2\u7ebd",
      };
      const UI_MSG_KEYS = {
        hubHead: "statusbar.usbBridge.hubHead",
        linked: "statusbar.usbBridge.linked",
        unlinked: "statusbar.usbBridge.unlinked",
        connect: "statusbar.usbBridge.connect",
        disconnect: "statusbar.usbBridge.disconnect",
        refresh: "statusbar.usbBridge.refresh",
        term: "statusbar.usbBridge.term",
        hubMac: "statusbar.usbBridge.hubMac",
        fwVer: "statusbar.usbBridge.fwVer",
        ch: "statusbar.usbBridge.ch",
        pwr: "statusbar.usbBridge.pwr",
        nodes: "statusbar.usbBridge.nodes",
        log: "statusbar.usbBridge.log",
        logOn: "statusbar.usbBridge.logOn",
        verbose: "statusbar.usbBridge.verbose",
        clear: "statusbar.usbBridge.clear",
        hint: "statusbar.usbBridge.hint",
        emptyLine1: "statusbar.usbBridge.emptyLine1",
        emptyLine2: "statusbar.usbBridge.emptyLine2",
        cfgCh: "statusbar.usbBridge.cfgCh",
        cfgPwr: "statusbar.usbBridge.cfgPwr",
        applyRf: "statusbar.usbBridge.applyRf",
        applied: "statusbar.usbBridge.applied",
        needLink: "statusbar.usbBridge.needLink",
        s1: "statusbar.usbBridge.s1",
        s2: "statusbar.usbBridge.s2",
        s3: "statusbar.usbBridge.s3",
        s4: "statusbar.usbBridge.s4",
        ready: "statusbar.usbBridge.ready",
        readBreak: "statusbar.usbBridge.readBreak",
        noWebusb: "statusbar.usbBridge.noWebusb",
        noIface: "statusbar.usbBridge.noIface",
        connected: "statusbar.usbBridge.connected",
        fail: "statusbar.usbBridge.fail",
        closed: "statusbar.usbBridge.closed",
        boot: "statusbar.usbBridge.boot",
        mixioNotStarted: "statusbar.usbBridge.mixioNotStarted",
        mixioLocalHub: "statusbar.usbBridge.mixioLocalHub",
      };
      const UI = {};
      function resolveUiStrings() {
        let msgGet = null;
        try {
          const M = (typeof global !== "undefined" && global.Mixly && global.Mixly.Msg)
            || (typeof window !== "undefined" && window.Mixly && window.Mixly.Msg);
          if (M && typeof M.get === "function") msgGet = M.get.bind(M);
        } catch (_eMsg) { /* ignore */ }
        Object.keys(UI_DEFAULTS).forEach((k) => {
          const fallback = UI_DEFAULTS[k];
          let v = fallback;
          if (msgGet) {
            try {
              const got = msgGet(UI_MSG_KEYS[k], fallback);
              if (got != null && String(got) !== "") v = String(got);
            } catch (_eGet) { /* ignore */ }
          }
          UI[k] = v;
        });
      }
      function applyUiStrings() {
        resolveUiStrings();
        const setTxt = (sel, text) => {
          try {
            const el = typeof sel === "string" ? root.querySelector(sel) : sel;
            if (el) el.textContent = text;
          } catch (_eSet) { /* ignore */ }
        };
        setTxt("#hubHeadTitle", UI.hubHead);
        setTxt("#btnConnect", UI.connect);
        setTxt("#btnDisconnect", UI.disconnect);
        setTxt("#btnRefresh", UI.refresh);
        setTxt("#lblTerm", UI.term);
        setTxt("#lblHubMac", UI.hubMac);
        setTxt("#lblFwDate", UI.fwVer);
        setTxt("#lblCh", UI.ch);
        setTxt("#lblPwr", UI.pwr);
        setTxt("#tNodes", UI.nodes);
        setTxt("#tLog", UI.log);
        setTxt("#lblLogOn", UI.logOn);
        setTxt("#lblVerbose", UI.verbose);
        setTxt("#btnClearLog", UI.clear);
        setTxt("#logFoot", UI.boot);
        setTxt("#hintLine", UI.hint);
        setTxt("#lblCfgCh", UI.cfgCh);
        setTxt("#lblCfgPwr", UI.cfgPwr);
        setTxt("#btnApplyRf", UI.applyRf);
        setTxt("#s1l", UI.s1);
        setTxt("#s2l", UI.s2);
        setTxt("#s3l", UI.s3);
        setTxt("#s4l", UI.s4);
        /* 连接态文案由 setLink 维护；此处按当前连接状态刷新 */
        try {
          const on = !!(device && epOut) || !!simHubMode;
          setTxt("#linkText", on ? UI.linked : UI.unlinked);
        } catch (_eLink) {
          setTxt("#linkText", UI.unlinked);
        }
      }
    
      const VID = 0x1A86;
      const PID = 0xFE14;
      const MAGIC = "#!";
      const HOST = "#>";
      const CHUNK = 104; /* fewer R frames (was 96; RF text still fits ~110) */
      const HTTP_MAX_DL = 8192;
      const HTTP_BUF_STALE_MS = 8000;
      const PULSE_MS = 480;
      const ASK_MS = 200; /* yellow "?" while hub is asking */
      const NODE_CAP = 20; /* classroom soft cap shown in stats */
      /* After real MQTT/HTTP traffic: grey at 30s silence, drop at 60s if hub also lost peer. */
      const STALE_MS = 30000;
      const OFFLINE_MS = 60000;
      let lastHubPeers = [];
    
      let device = null;
      let iface = null;
      let epIn = null;
      let epOut = null;
      let reading = false;
      let rxBuf = "";
      let hubMac = "";
      let hubMacLocked = false; /* 真机首次有效 B| 后锁定，防轮询噪声改字 */
      let hubFwDate = ""; /* 固件版本（B| 第 4 段 YYYY-MM-DD 编译日） */
      let hubRadio = { channel: "", txpower: "" };
      let rfFormDirty = false; /* user editing selects — do not yank back from B| poll */
      let pollTimer = null;
      let httpBuf = new Map();
      let recentQCommit = new Map(); /* key -> ts: suppress dup empty Q|! */
      let connectAt = 0;
      let nodeList = [];
      const termTouch = new Map();
      /* MixGo Zero 仿真终端：无 RF，直接走本页 MQTT/HTTP 代理（与实机 T| 协议一致） */
      const virtualPeers = new Map();
      let simHubMode = false; /* 仿真运行：无物理 WebUSB 时仍显示已连接 + Hub MAC 全 F */
      const SIM_HUB_MAC_DISP = "ffffffffffff"; /* 仿真 UI：12 位全 F，位数不变 */
      const simHolders = new Set(); /* 双切分：左右各占一份，全停才恢复未连 */
      /* 仿真停止后：禁止 touchNode / 异步 C|D 把已释放终端重新加回列表 */
      const releasedSimMacs = new Set();
      let lastRfPushSig = "";
      let lastRfPushAt = 0;
      let ensureReadyGate = null;
    
      const stats = { up: 0, down: 0, httpOk: 0, httpFail: 0 };
      applyUiStrings();
    
      const $ = (id) => root.querySelector("#" + id);
      const logEl = $("log");
      const nodesEl = $("nodes");

      function emptyNodesHtml() {
        return (
          '<div class="empty-stack">' +
          '<div class="empty-hint">' + UI.emptyLine1 + "</div>" +
          '<div class="empty-hint">' + UI.emptyLine2 + "</div>" +
          "</div>"
        );
      }

      function renderEmptyNodes() {
        nodesEl.innerHTML = emptyNodesHtml();
      }
      const POWERS = [-20, -15, -10, -8, -5, -3, -1, 0, 1, 2, 3, 4];
    
      const HUB_PLACEHOLDER = "----";

      function clearRfDispPlaceholders() {
        try {
          $("dispChannel").value = HUB_PLACEHOLDER;
          $("dispTxPower").value = HUB_PLACEHOLDER;
        } catch (_eClrRf) { /* ignore */ }
      }

      function syncRfForm(_ch, _pwr) {
        /* 信道/功率永不被轮询回写；仅「应用」与初始化写入显示 */
      }

      function snapRfDispFromSelects(opts) {
        opts = opts || {};
        try {
          const ch = String($("selChannel").value || "16");
          const pwr = String($("selPower").value || "4");
          hubRadio.channel = ch;
          hubRadio.txpower = pwr;
          /* 未连接时保持 ----，不把下拉默认值写进显示框 */
          if (opts.paint) {
            $("dispChannel").value = ch;
            $("dispTxPower").value = pwr;
          }
        } catch (_eSnap) { /* ignore */ }
      }

      (function fillRfSelects() {
        const sc = $("selChannel");
        for (let i = 0; i <= 39; i++) {
          const o = document.createElement("option");
          o.value = String(i);
          o.textContent = String(i);
          if (i === 16) o.selected = true;
          sc.appendChild(o);
        }
        const sp = $("selPower");
        for (const p of POWERS) {
          const o = document.createElement("option");
          o.value = String(p);
          o.textContent = String(p);
          if (p === 4) o.selected = true;
          sp.appendChild(o);
        }
        const markDirty = () => { rfFormDirty = true; };
        sc.addEventListener("change", markDirty);
        sc.addEventListener("input", markDirty);
        sp.addEventListener("change", markDirty);
        sp.addEventListener("input", markDirty);
        snapRfDispFromSelects({ paint: false });
      })();
    
      async function applyRf(opts) {
        opts = opts || {};
        const ch = parseInt($("selChannel").value, 10);
        const pwr = parseInt($("selPower").value, 10);
        if (Number.isNaN(ch) || Number.isNaN(pwr)) return;
        if (simHubMode && !(device && epOut)) {
          hubRadio.channel = String(ch);
          hubRadio.txpower = String(pwr);
          $("dispChannel").value = hubRadio.channel;
          $("dispTxPower").value = hubRadio.txpower;
          rfFormDirty = false;
          lastRfPushSig = ch + "|" + pwr;
          lastRfPushAt = Date.now();
          log(UI.applied + ch + "|" + pwr + " (sim)", "ok");
          if (opts.toast) toast(UI.applied + ch + "|" + pwr, "ok");
          return;
        }
        if (!device || !epOut) {
          if (opts.toast) toast(UI.needLink, "warn");
          return;
        }
        try {
          await usbWriteLine(HOST + "C|" + ch + "|" + pwr, { prio: 3 });
          hubRadio.channel = String(ch);
          hubRadio.txpower = String(pwr);
          $("dispChannel").value = hubRadio.channel;
          $("dispTxPower").value = hubRadio.txpower;
          rfFormDirty = false;
          lastRfPushSig = ch + "|" + pwr;
          lastRfPushAt = Date.now();
          log(UI.applied + ch + "|" + pwr, "ok");
          if (opts.toast) toast(UI.applied + ch + "|" + pwr, "ok");
          await sleep(80);
          await pollHub();
        } catch (e) {
          log("C| " + e, "err");
          if (opts.toast) toast(String(e.message || e), "err");
        }
      }
    
      function toast(msg, kind) {
        const el = document.createElement("div");
        el.className = "toast" + (kind ? " " + kind : "");
        el.textContent = msg;
        $("toasts").appendChild(el);
        setTimeout(() => { el.style.opacity = "0"; }, 2200);
        setTimeout(() => { el.remove(); }, 2600);
      }
    
      function log(msg, cls) {
        if (!$("chkLog").checked) return;
        if (cls === "verbose" && !$("chkLogVerbose").checked) return;
        const t = new Date();
        const ts = [t.getHours(), t.getMinutes(), t.getSeconds()]
          .map((x) => String(x).padStart(2, "0")).join(":");
        const tag = cls === "err" ? " !" : (cls === "ok" ? " +" : "  ");
        logEl.value += "[" + ts + "]" + tag + " " + msg + "\n";
        if (logEl.value.length > 120000) logEl.value = logEl.value.slice(-90000);
        logEl.scrollTop = logEl.scrollHeight;
      }
    
      function fmtUptime(ms) {
        if (ms == null || ms < 0) return "-";
        const s = Math.floor(ms / 1000);
        const m = Math.floor(s / 60);
        const h = Math.floor(m / 60);
        if (h > 0) return h + "h " + (m % 60) + "m";
        if (m > 0) return m + "m " + (s % 60) + "s";
        return s + "s";
      }
    
      function normalizeHubMac(mac) {
        let m = String(mac || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12);
        /* 位数不足时用全 F（仿真占位），禁止回落成某个「示例」真机 MAC */
        if (m.length !== 12) m = SIM_HUB_MAC_DISP;
        return m;
      }

      function isRealHubMac(mac) {
        const m = String(mac || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12);
        return m.length === 12 && m !== SIM_HUB_MAC_DISP;
      }

      function parseHubMacField(raw) {
        const m = String(raw || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12);
        return m.length === 12 ? m : "";
      }

      /** 固件编译日期：YYYY-MM-DD（与 Router bin 中 %04d-%02d-%02d 一致） */
      function parseFwDateField(raw) {
        const s = String(raw == null ? "" : raw).trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return "";
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return "";
        return m[1] + "-" + m[2] + "-" + m[3];
      }

      function paintHubMacDisp() {
        try {
          const shown = isRealHubMac(hubMac) ? hubMac : HUB_PLACEHOLDER;
          $("hubMacDisp").value = shown;
          $("hubMacDisp").title = isRealHubMac(hubMac) ? hubMac : "";
        } catch (_ePaint) { /* ignore */ }
      }

      function setFwDateDisp(raw) {
        const d = parseFwDateField(raw);
        if (!d) return;
        hubFwDate = d;
        try {
          $("dispFwDate").value = d;
          $("dispFwDate").title = d;
        } catch (_eFd) { /* ignore */ }
      }

      function clearFwDateDisp() {
        hubFwDate = "";
        try {
          $("dispFwDate").value = "----";
          $("dispFwDate").title = "";
        } catch (_eClrFd) { /* ignore */ }
      }

      /** 信道/功率必须是短整数；拒绝把 MAC 片段写进「信道」框 */
      function parseRfIntField(raw, lo, hi) {
        const s = String(raw == null ? "" : raw).trim();
        if (!/^\d{1,3}$/.test(s)) return null;
        const n = Number(s);
        if (!Number.isFinite(n) || n < lo || n > hi) return null;
        return String(n);
      }

      function setHubMacDisp(mac, opts) {
        opts = opts || {};
        const raw = parseHubMacField(mac);
        /* 已锁定的真机 MAC：忽略后续 B| 噪声与仿真覆盖 */
        if (hubMacLocked && isRealHubMac(hubMac) && !opts.unlock) {
          if (raw && raw !== hubMac) {
            /* 偶发错包（如末位 0↔b），保持不动 */
            return;
          }
          paintHubMacDisp();
          return;
        }
        /* 物理已报真 MAC 时，禁止被仿真/代码 hub= 覆盖 */
        if (!opts.force && isRealHubMac(hubMac) && (device && epOut) &&
            (!raw || raw === SIM_HUB_MAC_DISP || raw !== hubMac)) {
          paintHubMacDisp();
          return;
        }
        if (!raw) {
          hubMac = "";
          hubMacLocked = false;
          paintHubMacDisp();
          return;
        }
        hubMac = raw;
        if (opts.lock || (opts.force && isRealHubMac(raw) && device && epOut)) {
          hubMacLocked = true;
        }
        paintHubMacDisp();
      }

      function applyHubRadioDisp(chRaw, pwrRaw) {
        const ch = parseRfIntField(chRaw, 0, 100);
        const pwr = parseRfIntField(pwrRaw, 0, 20);
        if (ch != null) {
          hubRadio.channel = ch;
          try { $("dispChannel").value = ch; } catch (_eCh) { /* ignore */ }
        }
        if (pwr != null) {
          hubRadio.txpower = pwr;
          try { $("dispTxPower").value = pwr; } catch (_ePw) { /* ignore */ }
        }
        if (ch != null || pwr != null) {
          syncRfForm(hubRadio.channel, hubRadio.txpower);
        }
      }

      function setLink(on) {
        $("linkDot").className = "dot " + (on ? "on" : "off");
        const phys = !!(device && epOut);
        if (on && simHubMode && !phys) {
          $("linkText").textContent = UI.simLinked || UI.linked;
        } else {
          $("linkText").textContent = on ? UI.linked : UI.unlinked;
        }
        /* 仅仿真态：必须能点「连接设备」挂上真路由，否则真机终端无 RF */
        $("btnConnect").disabled = on && phys;
        if (on && simHubMode && !phys) $("btnConnect").disabled = false;
        $("btnDisconnect").disabled = !on;
        $("btnRefresh").disabled = !on || (!phys && !simHubMode);
        $("btnApplyRf").disabled = !on || (!phys && !simHubMode);
        if (on) connectAt = Date.now();
        else connectAt = 0;
      }

      function enterSimHubMode(opts) {
        opts = opts || {};
        const holder = String(opts.holder || opts.termMac || "*");
        simHolders.add(holder);
        simHubMode = true;
        /*
         * 仿真：绝不改 Hub MAC / 信道 / 功率。
         * 无真机时清掉上次残留的 B| 显示，避免仍像「已连路由」。
         */
        let ch = 16;
        let pwr = 4;
        try {
          ch = parseInt($("selChannel").value, 10);
          pwr = parseInt($("selPower").value, 10);
          if (Number.isNaN(ch)) ch = 16;
          if (Number.isNaN(pwr)) pwr = 4;
        } catch (_eRf) { /* ignore */ }
        if (!(device && epOut)) {
          hubMac = "";
          hubMacLocked = false;
          clearFwDateDisp();
          try {
            paintHubMacDisp();
            clearRfDispPlaceholders();
          } catch (_eUi) { /* ignore */ }
        }
        setLink(true);
        renderStats();
        const shown = isRealHubMac(hubMac) ? hubMac : "";
        log("SIM hub ready (no USB) ch=" + ch + " pwr=" + pwr +
            " — 真机请点「连接设备」", "ok");
        return { linked: true, hubMac: shown, channel: ch, txpower: pwr, sim: !(device && epOut) };
      }

      function clearSimVirtualPeers() {
        const macs = [...virtualPeers.keys()];
        if (!macs.length) return;
        virtualPeers.clear();
        for (const m of macs) {
          try { termTouch.delete(m); } catch (_eT) { /* ignore */ }
        }
        nodeList = nodeList.filter(function (m) { return macs.indexOf(m) < 0; });
        try { renderNodes(); } catch (_eR) { /* ignore */ }
        try { renderStats(); } catch (_eS) { /* ignore */ }
      }

      /** 仿真停止：释放占位；全部释放且无物理 WebUSB 时恢复「网桥未连接」默认 UI */
      function leaveSimHubMode(opts) {
        opts = opts || {};
        const holder = String(opts.holder || opts.termMac || "*");
        /*
         * 切分双开：绝不能 force 清掉另一侧的 holder / virtual peer。
         * force 仅表示「本侧强释」；只有 holder==='*' 才允许全清（显式全局释放）。
         */
        if (opts.force && holder === "*") {
          const allMacs = [...virtualPeers.keys()];
          simHolders.clear();
          for (const m of allMacs) {
            releasedSimMacs.add(m);
            try { closeTcpSessionsForMac(m); } catch (_eC) { /* ignore */ }
          }
        } else {
          simHolders.delete(holder);
          const m = normMac12(holder);
          if (m.length === 12) {
            releasedSimMacs.add(m);
            try { closeTcpSessionsForMac(m); } catch (_eC2) { /* ignore */ }
            try { virtualPeers.delete(m); } catch (_eVp) { /* ignore */ }
            try { termTouch.delete(m); } catch (_eT) { /* ignore */ }
            nodeList = nodeList.filter(function (x) { return x !== m; });
            try { renderNodes(); } catch (_eRn) { /* ignore */ }
          }
        }
        if (simHolders.size === 0) {
          /* 仿真停后清掉虚拟终端，避免「只有一台真机却显示 2 个节点」 */
          for (const m of [...virtualPeers.keys()]) {
            releasedSimMacs.add(m);
            try { closeTcpSessionsForMac(m); } catch (_eC3) { /* ignore */ }
          }
          clearSimVirtualPeers();
        }
        if (simHolders.size > 0) {
          return { linked: true, sim: true, kept: true, holders: simHolders.size };
        }
        if (device && epOut) {
          simHubMode = false;
          return { linked: true, physical: true };
        }
        simHubMode = false;
        hubMac = "";
        hubMacLocked = false;
        clearFwDateDisp();
        rfFormDirty = false;
        try {
          /* 无真机离开仿真：恢复未连接占位 */
          paintHubMacDisp();
          clearRfDispPlaceholders();
        } catch (_eUi) { /* ignore */ }
        setLink(false);
        renderStats();
        log("SIM hub released", "ok");
        return { linked: false, sim: false };
      }
    
      function renderStats() {
        $("stUpDown").textContent = stats.up + " / " + stats.down;
        $("stHttp").textContent = stats.httpOk + " \u00b7 " + stats.httpFail;
        $("stNodes").textContent = nodeList.length + " / " + NODE_CAP;
        $("stUptime").textContent = connectAt ? fmtUptime(Date.now() - connectAt) : "-";
        $("termBadge").textContent = String(nodeList.length);
      }
    
      function scheduleLedClear(ms) {
        setTimeout(() => { if (device) renderNodes(); }, (ms || 0) + 30);
      }
    
      function touchNode(mac, dir, via) {
        if (!mac || mac.length < 12) return;
        const m = String(mac).toLowerCase().slice(0, 12);
        /*
         * 仿真已 release：忽略迟到的 MQTT C|/D|/A| 触发的 touch，避免终端「消失后又出现」。
         * 真机 N| 表或重新 registerVirtualPeer 后会清掉 released 标记。
         */
        if (releasedSimMacs.has(m) && !virtualPeers.has(m) &&
            lastHubPeers.indexOf(m) < 0) {
          return;
        }
        let st = termTouch.get(m);
        if (!st) {
          st = { at: 0, aliveAt: 0, commAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "", pollIcon: "?", pollWant: false };
          termTouch.set(m, st);
        }
        const now = Date.now();
        st.at = now;
        /* ask/poll/rx/tx = RF presence; keep UI peer. Do not use N|0 for this. */
        if (dir === "poll" || dir === "rx" || dir === "tx" || dir === "ask") {
          st.aliveAt = now;
        }
        if (via) st.via = via;
        if (via === "Q") st.reqKind = "HTTP";
        if (via === "O" || via === "D") st.reqKind = "MQTT";
        /* Real traffic only — idle N|0 / ASK must not freeze ago at 0s. */
        if (via === "Q" || via === "O" || via === "D" || via === "P" || dir === "tx") {
          st.commAt = now;
        }
        if (dir === "tx") {
          st.txUntil = now + PULSE_MS;
          st.pulseUntil = now + PULSE_MS;
          scheduleLedClear(PULSE_MS);
        }
        if (dir === "rx") {
          st.rxUntil = now + PULSE_MS;
          st.pulseUntil = now + PULSE_MS;
          scheduleLedClear(PULSE_MS);
        }
        if (dir === "poll") {
          st.pollUntil = now + PULSE_MS;
          if (st.pollWant) st.pulseUntil = now + PULSE_MS;
          scheduleLedClear(PULSE_MS);
        }
        if (dir === "ask") {
          /* Yellow "?" only for ask window; cancel sticky check so idle stays silent. */
          st.askUntil = now + ASK_MS;
          st.pollUntil = 0;
          st.pollWant = false;
          st.pollIcon = "?";
          scheduleLedClear(ASK_MS);
        }
        if (!nodeList.includes(m)) {
          nodeList = nodeList.concat([m]);
        }
        renderNodes();
      }

      /** 安静关闭某仿真 MAC 上残留 MQTT/TCP，不 sendDownTcp（避免 touch 复活终端） */
      function closeTcpSessionsForMac(mac) {
        const m = normMac12(mac);
        if (m.length !== 12) return;
        const keys = Array.from(tcpSessions.keys());
        for (const k of keys) {
          const s = tcpSessions.get(k);
          if (!s || normMac12(s.mac) !== m) continue;
          closeTcpSession(k, { sendClose: false, orphanIfOpen: false });
        }
        try {
          tcpEarlyD.forEach(function (ev, ek) {
            if (!ev) return;
            if (normMac12(ev.mac) === m || String(ek).indexOf(m) === 0) {
              if (ev.kickTimer) {
                try { clearTimeout(ev.kickTimer); } catch (_eT) { /* ignore */ }
              }
              tcpEarlyD.delete(ek);
            }
          });
        } catch (_eEarly) { /* ignore */ }
        try { tcpRecentClose.delete(m); } catch (_eRc) { /* ignore */ }
      }
    
      function markRequest(mac, kind) {
        if (!mac || mac.length < 12) return;
        const m = String(mac).toLowerCase().slice(0, 12);
        let st = termTouch.get(m);
        if (!st) {
          st = { at: 0, aliveAt: 0, commAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "", pollIcon: "?", pollWant: false };
          termTouch.set(m, st);
        }
        st.reqAt = Date.now();
        st.reqKind = kind || "HTTP";
        st.at = st.reqAt;
        st.aliveAt = st.reqAt;
        st.commAt = st.reqAt;
        if (!nodeList.includes(m)) nodeList = nodeList.concat([m]);
        renderNodes();
      }

      /** 终端当前 MQTT 目标主机（mixio.local / mixio.mixly.cn …），供节点卡片展示 */
      function setTermMqttHost(mac, host) {
        if (!mac || mac.length < 12) return;
        const m = String(mac).toLowerCase().slice(0, 12);
        let st = termTouch.get(m);
        if (!st) {
          st = { at: 0, aliveAt: 0, commAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "", pollIcon: "?", pollWant: false };
          termTouch.set(m, st);
        }
        let h = String(host || "").toLowerCase().replace(/\.$/, "");
        if (h === "mixio") h = "mixio.local";
        st.mqttHost = h;
        if (!nodeList.includes(m)) nodeList = nodeList.concat([m]);
        renderNodes();
      }
    
      function lastKeepAt(st) {
        if (!st) return 0;
        return Math.max(st.commAt || 0, st.aliveAt || 0);
      }

      function normMac12(mac) {
        return String(mac || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12);
      }

      /* Hub may briefly empty N|; keep peer until 60s after last msg / last hub sighting. */
      function syncNodeListFromHub(list) {
        const now = Date.now();
        lastHubPeers = list.slice();
        const keep = [];
        for (const [m, st] of termTouch) {
          if (list.indexOf(m) >= 0) continue;
          if (virtualPeers.has(m)) {
            keep.push(m);
            continue;
          }
          if (lastKeepAt(st) && (now - lastKeepAt(st)) < OFFLINE_MS) {
            keep.push(m);
          } else if (st) {
            termTouch.delete(m);
          }
        }
        for (const m of virtualPeers.keys()) {
          if (list.indexOf(m) < 0 && keep.indexOf(m) < 0) keep.push(m);
        }
        nodeList = list.concat(keep);
        for (const m of list) {
          let st = termTouch.get(m);
          if (!st) {
            termTouch.set(m, { at: now, aliveAt: now, commAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "", pollIcon: "?", pollWant: false });
          } else {
            /* Still in hub peer table — refresh RF presence, not business-message clock. */
            st.aliveAt = now;
            st.at = now;
          }
        }
      }

      function pruneExpiredNodes() {
        const now = Date.now();
        const hub = lastHubPeers;
        const next = [];
        let changed = false;
        for (const m of nodeList) {
          if (hub.indexOf(m) >= 0 || virtualPeers.has(m)) {
            next.push(m);
            continue;
          }
          const st = termTouch.get(m);
          if (st && lastKeepAt(st) && (now - lastKeepAt(st)) < OFFLINE_MS) {
            next.push(m);
          } else {
            termTouch.delete(m);
            changed = true;
          }
        }
        if (changed || next.length !== nodeList.length) nodeList = next;
      }

      function renderNodes() {
        pruneExpiredNodes();
        const now = Date.now();
        if (!nodeList.length) {
          renderEmptyNodes();
          renderStats();
          return;
        }
        nodesEl.innerHTML = "";
        for (const mac of nodeList) {
          const st = termTouch.get(mac) || {};
          const div = document.createElement("div");
          const pulse = st.pulseUntil && st.pulseUntil > now;
          /* Had MQTT/HTTP then silent ≥30s → grey; still counted until 60s offline grace. */
          const stale = !!(st.commAt && (now - st.commAt) >= STALE_MS);
          div.className = "node" + (pulse ? " pulse" : "") + (stale ? " stale" : "");
          const txOn = st.txUntil && st.txUntil > now ? " on" : "";
          const rxOn = st.rxUntil && st.rxUntil > now ? " on" : "";
          const pollLit = st.pollUntil && st.pollUntil > now;
          const askLit = st.askUntil && st.askUntil > now;
          /* √ only while answer pulse is live; otherwise always silent "?" */
          const showCheck = !!(pollLit && st.pollWant);
          const pIcon = showCheck ? "\u221a" : "?";
          let pollCls = "led poll";
          if (showCheck) {
            pollCls += " on ok";
          } else if (askLit) {
            pollCls += " ask on";
          }
          /* else: silent muted "?" — no yellow / no green */
          let tag = "";
          let proto = "";
          if (macBusy.has(mac)) proto = "HTTP";
          else if (st.reqKind === "HTTP" || st.reqKind === "MQTT") proto = st.reqKind;
          if (proto && (rxOn || macBusy.has(mac))) {
            tag = ' <span class="proto-tag' + (rxOn ? " flash" : "") + '">' + proto + "</span>";
          }
          let meta = "-";
          const last = st.commAt || st.reqAt || 0;
          if (last) {
            /* MQTT：前缀当前 MixIO/Broker 主机，如 mixio.local MQTT 30s ago */
            const host = (st.reqKind === "MQTT" && st.mqttHost) ? (String(st.mqttHost) + " ") : "";
            const kind = st.reqKind ? (st.reqKind + " ") : "";
            meta = host + kind + fmtUptime(now - last) + " ago";
          }
          div.innerHTML =
            '<div><span class="dot-live"></span><span class="mac">' + mac + "</span>" +
            '<span class="traf">' +
            '<span class="' + pollCls + '">' + pIcon + "</span>" +
            '<span class="led tx' + txOn + '">TX</span>' +
            '<span class="led rx' + rxOn + '">RX</span></span>' + tag + "</div>" +
            '<div class="meta">' + meta + "</div>";
          nodesEl.appendChild(div);
        }
        renderStats();
      }
    
      function key(mac, sid) { return mac + "|" + sid; }
    
      function hexToBytes(hex) {
        /* Strip USB framing junk (e.g. glued #!.) so MQTT bytes stay intact. */
        const s = String(hex || "").replace(/[^0-9a-fA-F]/g, "");
        const u8 = new Uint8Array(Math.floor(s.length / 2));
        for (let i = 0; i < u8.length; i++) {
          u8[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16) || 0;
        }
        return u8;
      }
    
      function sanitizeHostPort(host, port) {
        const h = String(host || "").replace(/[^a-zA-Z0-9._\-]/g, "");
        const p = String(port || "").replace(/[^0-9].*$/, "") || "1883";
        return { host: h, port: p };
      }

      /* mixio / mixio.local → webpage MixIO (not DNS / mixio.mixly.cn). */
      function isMixioLocalHost(host) {
        const h = String(host || "").toLowerCase().replace(/\.$/, "");
        return h === "mixio" || h === "mixio.local";
      }

      function isMixioLocalHttpUrl(url) {
        try {
          const u = new URL(String(url || ""), "https://mixio.local/");
          const h = String(u.hostname || "").toLowerCase();
          if (h === "mixio.mixly.cn" || /\.mixly\.(cn|org)$/i.test(h)) return false;
          return h === "mixio.local" || h === "mixio";
        } catch (_) {
          const s = String(url || "");
          if (/mixio\.mixly\.(cn|org)/i.test(s)) return false;
          return /(?:^|\/\/)mixio(?:\.local)?(?=[:/]|$)/i.test(s);
        }
      }

      /* Mixly 状态栏 iframe 的 parent/top 是 Mixly，MixIO Broker 在 MixVM 子 iframe。
       * 须向下遍历 frames，否则 mixio.local MQTT 找不到枢纽 → 仿真有 RX、页面无数据。 */
      function walkMixioShellWins() {
        const list = [];
        const seen = typeof WeakSet !== "undefined" ? new WeakSet() : null;
        function push(w) {
          if (!w) return;
          try {
            if (seen) {
              if (seen.has(w)) return;
              seen.add(w);
            } else if (list.indexOf(w) >= 0) return;
          } catch (_) { return; }
          list.push(w);
        }
        function walk(w, depth) {
          if (!w || depth > 14) return;
          push(w);
          try {
            const frames = w.frames;
            if (frames) {
              for (let i = 0; i < frames.length; i++) {
                try { walk(frames[i], depth + 1); } catch (_) {}
              }
            }
          } catch (_) {}
          try {
            const doc = w.document;
            if (doc) {
              const iframes = doc.querySelectorAll("iframe");
              for (let j = 0; j < iframes.length; j++) {
                try { walk(iframes[j].contentWindow, depth + 1); } catch (_) {}
              }
            }
          } catch (_) {}
        }
        try { walk(global, 0); } catch (_) {}
        try { if (global.top) walk(global.top, 0); } catch (_) {}
        try { if (global.parent && global.parent !== global) walk(global.parent, 0); } catch (_) {}
        return list;
      }

      function mixioServiceRunningOn(w) {
        if (!w) return false;
        try {
          if (w.__mixvmMixioServiceRunning) return true;
          if (typeof w.mixvmIsMixioToolbarRunning === "function" &&
              w.mixvmIsMixioToolbarRunning()) return true;
          if (typeof w.mixvmMixioIsRunning === "function" &&
              w.mixvmMixioIsRunning()) return true;
          if (w.MixvmMixioService && typeof w.MixvmMixioService.isRunning === "function" &&
              w.MixvmMixioService.isRunning()) return true;
          if (w.MixioMqttBroker && typeof w.MixioMqttBroker.mixioServiceRunning === "function" &&
              w.MixioMqttBroker.mixioServiceRunning()) return true;
        } catch (_) {}
        return false;
      }

      function mixioWinHasRouter(w) {
        if (!w) return false;
        try {
          return !!(w.MixioHttpRouter || w.MixioMqttBroker ||
            typeof w.mixvmMixioDispatchRequest === "function" ||
            w.MixvmMixioService);
        } catch (_) {
          return false;
        }
      }

      function findMixioShellWin() {
        const list = walkMixioShellWins();
        let runningRouter = null;
        let runningAny = null;
        let fallback = null;
        for (let i = 0; i < list.length; i++) {
          const w = list[i];
          try {
            if (!w) continue;
            const running = mixioServiceRunningOn(w);
            const hasRouter = mixioWinHasRouter(w);
            /* 优先：已运行且带 Broker/Router 的壳（勿返回仅有 flag 的设计页） */
            if (running && hasRouter && !runningRouter) runningRouter = w;
            if (running && !runningAny) runningAny = w;
            if (hasRouter || typeof w.mixvmEnsureMixioServiceRunning === "function") {
              if (!fallback) fallback = w;
            }
          } catch (_) {}
        }
        return runningRouter || runningAny || fallback;
      }

      /*
       * 仅当工具栏已启动 MixIO 时放行 mixio.local。
       * 禁止在此静默 start：否则仿真里 MIXIO 按钮未点，USB 网桥仍可连上，体验不一致。
       */
      async function ensureMixioForUsb() {
        let shell = findMixioShellWin();
        if (mixioServiceRunningOn(shell) && mixioWinHasRouter(shell)) return shell;
        if (mixioServiceRunningOn(shell)) {
          /* 设计页只有 flag：再找带 Broker 的壳 */
          const wins = walkMixioShellWins();
          for (let i = 0; i < wins.length; i++) {
            if (mixioServiceRunningOn(wins[i]) && mixioWinHasRouter(wins[i])) {
              return wins[i];
            }
          }
          return shell;
        }
        const wins = walkMixioShellWins();
        for (let i = 0; i < wins.length; i++) {
          if (mixioServiceRunningOn(wins[i]) && mixioWinHasRouter(wins[i])) {
            return wins[i];
          }
        }
        for (let j = 0; j < wins.length; j++) {
          if (mixioServiceRunningOn(wins[j])) return wins[j];
        }
        throw new Error("mixio_off");
      }

      function mixioResToU8(body) {
        if (body == null) return new Uint8Array(0);
        if (body instanceof ArrayBuffer) return new Uint8Array(body);
        if (body instanceof Uint8Array) return body;
        if (ArrayBuffer.isView(body)) {
          return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
        }
        return new TextEncoder().encode(String(body));
      }

      async function dispatchMixioHttp(url, fo) {
        const shell = await ensureMixioForUsb();
        const abs = String(url || "");
        const init = {
          method: (fo && fo.method) || "GET",
          body: fo && fo.body,
          headers: fo && fo.headers
        };
        let p = null;
        try {
          if (typeof shell.mixvmMixioDispatchRequest === "function") {
            p = shell.mixvmMixioDispatchRequest(abs, "usbbridge", init, { skipWorkbenchFind: true });
          } else if (shell.MixioHttpRouter && typeof shell.MixioHttpRouter.dispatch === "function") {
            p = shell.MixioHttpRouter.dispatch(abs, init);
          }
        } catch (e) {
          throw e;
        }
        if (!p) throw new Error("mixio_router");
        const res = await p;
        try {
          if (typeof shell.mixvmMarkMixioConnected === "function") shell.mixvmMarkMixioConnected();
        } catch (_) {}
        const status = res && res.status != null ? res.status : 200;
        return { status: status, buf: mixioResToU8(res && res.body) };
      }

      function getMixioMqttBroker() {
        const wins = walkMixioShellWins();
        for (let i = 0; i < wins.length; i++) {
          try {
            const w = wins[i];
            if (!w || !w.MixioMqttBroker ||
                typeof w.MixioMqttBroker.createHubClient !== "function") continue;
            /* 必须 MixIO 已启动；禁止回退到未运行壳层的 Broker（会假连 CONNACK） */
            if (mixioServiceRunningOn(w) ||
                (typeof w.MixioMqttBroker.mixioServiceRunning === "function" &&
                 w.MixioMqttBroker.mixioServiceRunning())) {
              return w.MixioMqttBroker;
            }
          } catch (_) {}
        }
        return null;
      }
    
      function bytesToHex(u8) {
        let s = "";
        for (let i = 0; i < u8.length; i++) {
          s += u8[i].toString(16).padStart(2, "0");
        }
        return s;
      }
    
      /* Browser has no raw TCP. MixIO MQTT :1883 is bridged via WSS :8084/mqtt.
       * MQTT-over-WebSocket: ONE control packet per WS binary frame (do not chunk). */
      const tcpSessions = new Map();
      /* mac12 → { t, sid } after unexpected MixIO WSS close (wasOpen). */
      const tcpRecentClose = new Map();
      /* Opened MQTT sockets that lost the page/USB without a terminal C| — flush on reconnect. */
      const tcpOrphans = new Map();
      const tcpForceCloseAt = new Map(); /* rate-limit forced C| per mac|sid */
      const TCP_D_CHUNK = 110;
    
      function tcpKey(mac, sid) {
        return String(mac || "") + "|" + String(sid || "");
      }

      /* Hub may bump sid between CONNECT D and O (early sid=09, open sid=0a).
       * tcpEarlyD value: { buf:Uint8Array, firstAt:number, kicked:boolean } */
      function earlyBufOf(ev) {
        if (!ev) return new Uint8Array(0);
        if (ev instanceof Uint8Array) return ev;
        return ev.buf || new Uint8Array(0);
      }

      function earlyBufHasConnect(buf) {
        if (!buf || !buf.length) return false;
        for (let i = 0; i < buf.length; i++) {
          if ((buf[i] & 0xff) === 0x10) return true;
        }
        return false;
      }

      function takeEarlyD(mac, sid) {
        const k = tcpKey(mac, sid);
        const prefix = String(mac || "") + "|";
        const items = [];
        for (const [ek, ev] of tcpEarlyD) {
          const buf = earlyBufOf(ev);
          if (!buf.length && !(ev && ev.kickTimer)) continue;
          if (ek === k || ek.startsWith(prefix)) items.push([ek, buf, ev]);
        }
        for (const [ek, , ev] of items) {
          if (ev && ev.kickTimer) {
            try { clearTimeout(ev.kickTimer); } catch (_) {}
          }
          tcpEarlyD.delete(ek);
        }
        const withBuf = items.filter((it) => it[1] && it[1].length);
        if (!withBuf.length) return new Uint8Array(0);
        for (const [ek, buf] of withBuf) {
          if (ek !== k) {
            log("MQTT early remap sid " + ek.slice(prefix.length) + " -> " + sid +
                " " + buf.length + "B mac=" + mac8(mac), "warn");
          }
        }
        let out;
        if (withBuf.length === 1) {
          out = withBuf[0][1];
        } else {
          let n = 0;
          for (const item of withBuf) n += item[1].length;
          out = new Uint8Array(n);
          let off = 0;
          for (const item of withBuf) {
            out.set(item[1], off);
            off += item[1].length;
          }
        }
        /*
         * USB 重连后旧 sid 常先灌 32/34B 业务半包，无 CONNECT。
         * 若贴到新 O 会话会脏掉首包；丢弃，等板端随新 O 再发 CONNECT。
         */
        if (out.length && !earlyBufHasConnect(out)) {
          log("MQTT early drop pub-only " + out.length + "B mac=" + mac8(mac) +
              " (wait CONNECT)", "warn");
          return new Uint8Array(0);
        }
        return out;
      }

      function stashEarlyD(mac, sid, u8) {
        const k = tcpKey(mac, sid);
        const prefix = String(mac || "") + "|";
        let host = k;
        for (const ek of tcpEarlyD.keys()) {
          if (ek.startsWith(prefix)) {
            host = ek;
            break;
          }
        }
        const prevEnt = tcpEarlyD.get(host);
        const prev = earlyBufOf(prevEnt);
        const firstAt = (prevEnt && prevEnt.firstAt) || Date.now();
        let kicked = !!(prevEnt && prevEnt.kicked);
        let kickTimer = prevEnt && prevEnt.kickTimer;

        function kickNow(why) {
          if (kickTimer) {
            try { clearTimeout(kickTimer); } catch (_) {}
          }
          tcpEarlyD.delete(host);
          log("MQTT early " + why + " → force C| sid=" + sid +
              " mac=" + mac8(mac) + " (请等板端重发 O)", "warn");
          forceTcpPeerClose(mac, sid, why).catch(() => {});
        }

        const merged = new Uint8Array(prev.length + u8.length);
        merged.set(prev, 0);
        merged.set(u8, prev.length);
        const hasConn = earlyBufHasConnect(merged);
        /*
         * 僵尸会话：无 O 却持续 32/34B PUBLISH。5s 才踢会拖死重连。
         * 无 CONNECT 且已积压 ≥64B → 立即 C|；否则 600ms 快踢。
         */
        if (!hasConn && merged.length >= 64) {
          kickNow("early-pub-flood");
          return;
        }
        if (prev.length + u8.length > 512) {
          kickNow("early-overflow");
          return;
        }
        const recentClose = tcpRecentClose.get(String(mac || ""));
        const kickMs = !hasConn ? 600
          : ((recentClose && (Date.now() - recentClose.t) < 10000) ? 3000 : 5000);
        if (!kicked && !kickTimer) {
          const macCapture = mac;
          const sidCapture = String(sid || "");
          const hostCapture = host;
          kickTimer = setTimeout(function () {
            const cur = tcpEarlyD.get(hostCapture);
            if (!cur || cur.kicked) return;
            if (tcpSessions.has(hostCapture) ||
                tcpSessions.has(tcpKey(macCapture, sidCapture))) {
              return;
            }
            cur.kicked = true;
            cur.kickTimer = null;
            cur.buf = new Uint8Array(0);
            log("MQTT early stall → force C| sid=" + sidCapture +
                " mac=" + mac8(macCapture) + " (请等板端重发 O)", "warn");
            forceTcpPeerClose(macCapture, sidCapture, "early-stall").catch(() => {});
          }, kickMs);
        }
        tcpEarlyD.set(host, {
          buf: merged, firstAt: firstAt, kicked: kicked, kickTimer: kickTimer
        });
        log("MQTT UP early +" + u8.length + "B buf=" + merged.length +
            " sid=" + sid + " mac=" + mac8(mac) +
            (hasConn ? " (无O,有CONNECT)" : " (无O,远端未连)"), "warn");
      }

      function findTcpSession(mac, sid) {
        const k = tcpKey(mac, sid);
        const exact = tcpSessions.get(k);
        if (exact) return { k: k, s: exact };
        const prefix = String(mac || "") + "|";
        let liveK = null;
        let live = null;
        let n = 0;
        for (const [sk, sess] of tcpSessions) {
          if (!sk.startsWith(prefix) || !sess || !(sess.opened || sess.opening)) continue;
          n++;
          liveK = sk;
          live = sess;
        }
        if (n === 1 && live) {
          log("MQTT D remap sid " + sid + " -> " + live.sid + " mac=" + mac8(mac), "warn");
          return { k: liveK, s: live };
        }
        return { k: k, s: null };
      }

      /* Align with HTTP ok/fail lines: mac=xxxxxxxx */
      function mac8(mac) {
        return String(mac || "").slice(0, 8);
      }
    
      function rememberTcpOrphan(mac, sid) {
        const m = String(mac || "");
        const s = String(sid || "");
        if (!m || !s) return;
        tcpOrphans.set(tcpKey(m, s), { mac: m, sid: s });
      }
    
      function mqttWsUrl(host, port) {
        const h = String(host || "");
        const p = parseInt(port, 10) || 0;
        if (!h) return null;
        if (p === 1883 || p === 1884 || p === 8084) return "wss://" + h + ":8084/mqtt";
        if (p === 8083) return "ws://" + h + ":8083/mqtt";
        return null;
      }
    
      function mqttValidHead(b) {
        const t = b >> 4;
        if (t < 1 || t > 14) return false;
        if (t === 3) {
          /* 拒 DUP：真机 mixiot 不上报 DUP；ASCII '8'/'9'(0x38/0x39) 曾被当成 PUBLISH */
          if (((b >> 1) & 3) === 3) return false;
          if (b & 0x08) return false;
          return true;
        }
        if (t === 1) return b === 0x10;  /* CONNECT */
        if (t === 2) return b === 0x20;  /* CONNACK (DL only, defensive) */
        if (t === 8) return (b & 0x0f) === 0x02; /* SUBSCRIBE */
        if (t === 12) return b === 0xc0; /* PINGREQ */
        if (t === 14) return b === 0xe0; /* DISCONNECT */
        if (t === 4) return b === 0x40;  /* PUBACK */
        return true;
      }

      /*
       * 随机数 payload 是 ASCII 数字；半包后残留 '0'..'5' 恰好像 PUBLISH 头(0x30..0x35)。
       * 必须再看 remain + topic 长度高字节=0 + topic 含 '/'，否则会假同步丢十几秒数据。
       */
      function mqttLooksLikePublishAt(buf, off) {
        if (!buf || off >= buf.length) return false;
        const b = buf[off] & 0xff;
        if ((b >> 4) !== 3) return false;
        if (((b >> 1) & 3) === 3 || (b & 0x08)) return false;
        if (b !== 0x30 && b !== 0x31) return false;
        /* 至少要有 remain + topic 长度两字节，才认作 PUBLISH 头（避免 keep 1B 的 0x30 半头） */
        if (off + 2 >= buf.length) return false;
        const rl = mqttRemainLen(buf, off);
        if (!rl) return false;
        if (rl.value < 5 || rl.value > 400) return false;
        const hdr = off + 1 + rl.size;
        if (hdr + 2 > buf.length) return false;
        if (buf[hdr] !== 0) return false;
        const n = (buf[hdr] << 8) | buf[hdr + 1];
        if (n < 3 || n > 200) return false;
        if (hdr + 2 + n <= buf.length) {
          const topic = buf.subarray(hdr + 2, hdr + 2 + n);
          if (!mqttTopicBytesOk(topic)) return false;
          let slash = false;
          for (let i = 0; i < topic.length; i++) {
            if (topic[i] === 0x2f) { slash = true; break; }
          }
          if (!slash) return false;
        }
        return true;
      }

      /* RF 半包：已有 topic 长度字段、总长未齐，值得继续等后续 D| */
      function mqttCredibleIncompleteAt(buf, off) {
        if (!mqttLooksLikePublishAt(buf, off) && !mqttValidHead((buf[off] || 0) & 0xff)) {
          return false;
        }
        const b = buf[off] & 0xff;
        if (b === 0x10) {
          const rl = mqttRemainLen(buf, off);
          if (!rl) return (buf.length - off) < 256;
          const total = 1 + rl.size + rl.value;
          const have = buf.length - off;
          return have < total && total >= 10 && total <= 512;
        }
        if (b !== 0x30 && b !== 0x31) return false;
        if (!mqttLooksLikePublishAt(buf, off)) return false;
        const rl = mqttRemainLen(buf, off);
        if (!rl) return false;
        const total = 1 + rl.size + rl.value;
        const have = buf.length - off;
        return have < total && total <= 400;
      }

      /* 短 ASCII 数字片：随机数 payload 残片（可先于头片到达） */
      function mqttDigitPayloadFrag(u8) {
        if (!u8 || u8.length < 1 || u8.length > 4) return false;
        for (let i = 0; i < u8.length; i++) {
          const c = u8[i] & 0xff;
          if (c < 0x30 || c > 0x39) return false;
        }
        return true;
      }

      /* 弱前缀：1~3B 的假 PUBLISH 半头。纯数字短片是 payload，绝不能当弱头丢掉 */
      function mqttWeakPublishPrefix(buf) {
        if (!buf || !buf.length || buf.length > 3) return false;
        if (mqttDigitPayloadFrag(buf)) return false;
        const b = buf[0] & 0xff;
        if (b !== 0x30 && b !== 0x31) return false;
        if (buf.length === 1) return true;
        const rl = mqttRemainLen(buf, 0);
        if (!rl) return true;
        if (rl.value < 5 || rl.value > 180) return false;
        return (1 + rl.size + rl.value) > buf.length;
      }

      function mqttPublishNeedLen(buf) {
        if (!buf || buf.length < 2) return 0;
        const rl = mqttRemainLen(buf, 0);
        if (!rl) return 0;
        return 1 + rl.size + rl.value;
      }

      function mqttCompletePublishAt(buf, off) {
        if (!buf || off >= buf.length) return false;
        if ((buf[off] & 0xff) !== 0x30 && (buf[off] & 0xff) !== 0x31) return false;
        const rl = mqttRemainLen(buf, off);
        if (!rl) return false;
        const total = 1 + rl.size + rl.value;
        if (total < 8 || off + total > buf.length) return false;
        return mqttPublishStructOk(buf.subarray(off, off + total));
      }

      function mqttFrameStartOk(buf, off) {
        if (!buf || off >= buf.length) return false;
        const b = buf[off] & 0xff;
        if ((b >> 4) === 3) return mqttLooksLikePublishAt(buf, off);
        return mqttValidHead(b);
      }
    
      function mqttRemainLen(buf, off) {
        /* returns { value, size } or null if incomplete */
        let mul = 1, value = 0, i = 0;
        for (;;) {
          if (off + 1 + i >= buf.length) return null;
          const enc = buf[off + 1 + i];
          value += (enc & 0x7f) * mul;
          mul *= 128;
          i++;
          if ((enc & 0x80) === 0) return { value: value, size: i };
          if (i >= 4) return null;
        }
      }
    
      /* PUBLISH / SUBSCRIBE：尽量带上 topic，便于确认是否带 MQTT_USR_PRJ 前缀 */
      function logMqttPubSub(dir, pkt, mac) {
        if (!pkt || !pkt.length) return false;
        const t = pkt[0] >> 4;
        const kind = (t === 3) ? "pub" : ((t === 8) ? "sub" : null);
        if (!kind) return false;
        let extra = "";
        try {
          if (t === 3) {
            const pub = mqttParsePublish(pkt);
            if (pub && pub.topic) {
              const tp = String(pub.topic);
              extra = " topic=" + (tp.length > 48 ? (tp.slice(0, 24) + "…" + tp.slice(-16)) : tp);
            }
          }
        } catch (_eTp) { /* ignore */ }
        log("MQTT " + kind + " " + dir + " " + pkt.length + "B mac=" + mac8(mac) + extra, "ok");
        return true;
      }
    
      function mqttTopicBytesOk(u8) {
        /* Valid UTF-8 MQTT PUBLISH topic: no NUL/controls/wildcards. */
        if (!u8 || !u8.length || u8.length > 256) return false;
        let i = 0;
        while (i < u8.length) {
          const c = u8[i];
          if (c === 0x00 || c === 0x23 || c === 0x2b) return false; /* NUL # + */
          if (c < 0x80) {
            if (c < 0x20 || c === 0x7f) return false;
            i++;
            continue;
          }
          let need = 0;
          if ((c & 0xe0) === 0xc0) need = 1;
          else if ((c & 0xf0) === 0xe0) need = 2;
          else if ((c & 0xf8) === 0xf0) need = 3;
          else return false;
          if (i + need >= u8.length) return false;
          for (let j = 1; j <= need; j++) {
            if ((u8[i + j] & 0xc0) !== 0x80) return false;
          }
          i += 1 + need;
        }
        return true;
      }

      function mqttPublishStructOk(pkt) {
        if (!pkt || pkt.length < 4 || (pkt[0] >> 4) !== 3) return false;
        if (((pkt[0] >> 1) & 3) === 3) return false;
        if (pkt[0] & 0x08) return false;
        const rl = mqttRemainLen(pkt, 0);
        if (!rl) return false;
        if (1 + rl.size + rl.value !== pkt.length) return false;
        const off = 1 + rl.size;
        if (off + 2 > pkt.length) return false;
        if (pkt[off] !== 0) return false;
        const n = (pkt[off] << 8) | pkt[off + 1];
        if (n < 3 || n > 200) return false;
        const qos = (pkt[0] >> 1) & 3;
        const need = off + 2 + n + (qos > 0 ? 2 : 0);
        if (need > pkt.length) return false;
        const topic = pkt.subarray(off + 2, off + 2 + n);
        if (!mqttTopicBytesOk(topic)) return false;
        for (let i = 0; i < topic.length; i++) {
          if (topic[i] === 0x2f) return true;
        }
        return false;
      }

      /*
       * 只跳到「完整帧」或「可信半包(已有 topic 长)」；禁止停在 1B 的 0x30 上
       * （日志里 resync stray keep 1B → 下一包粘假头 → 丢数十几秒）。
       */
      function mqttResyncOffset(buf, from) {
        const start = Math.max(1, from | 0);
        for (let i = start; i < buf.length; i++) {
          if (mqttCompletePublishAt(buf, i)) return i;
          if (mqttCredibleIncompleteAt(buf, i)) return i;
          const b = buf[i] & 0xff;
          if (b === 0x10 || b === 0xc0 || b === 0xe0 || (b & 0xf0) === 0x80) {
            if (!mqttFrameStartOk(buf, i) && b !== 0x10) continue;
            const slice = buf.subarray(i);
            if (slice.length < 2) continue;
            const rl = mqttRemainLen(slice, 0);
            if (!rl) {
              if (b === 0x10) return i;
              continue;
            }
            const total = 1 + rl.size + rl.value;
            if (total < 2 || total > 512) continue;
            if (slice.length < total) {
              if (b === 0x10) return i;
              continue;
            }
            const cand = slice.subarray(0, total);
            const t = cand[0] >> 4;
            if (t === 3 && !mqttPublishStructOk(cand)) continue;
            if (t === 12 && !(cand.length === 2 && cand[0] === 0xc0 && cand[1] === 0)) continue;
            return i;
          }
        }
        return -1;
      }

      function mqttHeadHex(u8, n) {
        try {
          return bytesToHex(u8.subarray(0, Math.min(n || 12, u8.length)));
        } catch (_) {
          return "";
        }
      }

      function mqttTakePackets(sess) {
        /*
         * 扫描抽取完整 MQTT 控制包。前缀垃圾跳过；可信半包留在 upBuf 等 RF 续片；
         * 弱 1~3B 前缀直接丢弃，绝不 hang。
         */
        const out = [];
        const m = mac8(sess && sess.mac);
        let buf = sess.upBuf || new Uint8Array(0);
        let guard = 0;
        while (buf.length >= 1 && guard++ < 512) {
          let nul = 0;
          while (nul < buf.length && buf[nul] === 0) nul++;
          if (nul > 0) {
            log("MQTT strip NUL " + nul + "B mac=" + m, "warn");
            buf = buf.subarray(nul);
            if (!buf.length) break;
          }
          if (mqttWeakPublishPrefix(buf)) {
            log("MQTT UP drop weak prefix " + buf.length + "B head=0x" +
                (buf[0] & 0xff).toString(16) + " mac=" + m, "warn");
            buf = new Uint8Array(0);
            break;
          }
          if (mqttCredibleIncompleteAt(buf, 0)) {
            break; /* 等后续 D| */
          }
          if (mqttCompletePublishAt(buf, 0) ||
              (mqttFrameStartOk(buf, 0) && buf.length >= 2)) {
            const rl = mqttRemainLen(buf, 0);
            if (!rl) break;
            const total = 1 + rl.size + rl.value;
            if (total < 2 || total > 512) {
              buf = buf.subarray(1);
              continue;
            }
            if (buf.length < total) break;
            const candidate = buf.subarray(0, total);
            const t = candidate[0] >> 4;
            if (t === 3 && !mqttPublishStructOk(candidate)) {
              const nxt = mqttResyncOffset(buf, 1);
              const skip = nxt > 0 ? nxt : 1;
              if (skip !== 1 || nxt > 0) {
                log("MQTT bad publish " + total + "B head=" + mqttHeadHex(candidate, 14) +
                    " resync skip " + skip + "B mac=" + m, "warn");
              }
              buf = buf.subarray(skip);
              continue;
            }
            if (t === 12 && !(candidate.length === 2 && candidate[0] === 0xc0 && candidate[1] === 0)) {
              buf = buf.subarray(1);
              continue;
            }
            out.push(Uint8Array.from(candidate));
            buf = buf.subarray(total);
            continue;
          }
          /* 当前位置不像帧：跳到下一完整/可信半包 */
          const skip = mqttResyncOffset(buf, 1);
          if (skip > 0) {
            log("MQTT desync head=0x" + (buf[0] & 0xff).toString(16) +
                " resync skip " + skip + "B keep " + (buf.length - skip) +
                "B mac=" + m, "warn");
            buf = buf.subarray(skip);
            continue;
          }
          /* 无后续帧：纯数字短片挪到 pending，等头片；其它丢 1B 继续扫 */
          if (mqttDigitPayloadFrag(buf)) {
            sess._pendingDigitTail = Uint8Array.from(buf);
            sess._pendingDigitAt = Date.now();
            log("MQTT UP park digit " + buf.length + "B mac=" + m, "verbose");
            buf = new Uint8Array(0);
            break;
          }
          buf = buf.subarray(1);
        }
        sess.upBuf = buf;
        return out;
      }

      function mqttSkipRemain(buf) {
        let i = 1;
        for (let n = 0; n < 4; n++) {
          if (i >= buf.length) return -1;
          const enc = buf[i++];
          if ((enc & 0x80) === 0) return i;
        }
        return -1;
      }

      function mqttReadStr(buf, off) {
        if (off + 2 > buf.length) return null;
        const n = (buf[off] << 8) | buf[off + 1];
        if (n < 0 || off + 2 + n > buf.length) return null;
        let s = "";
        try { s = new TextDecoder().decode(buf.subarray(off + 2, off + 2 + n)); }
        catch (_) { s = ""; }
        return { s: s, next: off + 2 + n };
      }

      function mqttEncodeRemain(n) {
        const out = [];
        do {
          let enc = n % 128;
          n = Math.floor(n / 128);
          if (n > 0) enc |= 0x80;
          out.push(enc);
        } while (n > 0);
        return out;
      }

      function mqttConnack(rc) {
        return new Uint8Array([0x20, 0x02, 0x00, rc & 0xff]);
      }

      function mqttPidPkt(type, pid) {
        return new Uint8Array([type, 0x02, (pid >> 8) & 0xff, pid & 0xff]);
      }

      function mqttSuback(pid, codes) {
        const remain = 2 + codes.length;
        const rh = mqttEncodeRemain(remain);
        const out = new Uint8Array(1 + rh.length + remain);
        out[0] = 0x90;
        out.set(rh, 1);
        let o = 1 + rh.length;
        out[o++] = (pid >> 8) & 0xff;
        out[o++] = pid & 0xff;
        for (let i = 0; i < codes.length; i++) out[o++] = codes[i] & 0xff;
        return out;
      }

      function mqttPublishQos0(topic, payloadU8, retain) {
        const t = new TextEncoder().encode(String(topic || ""));
        const payload = payloadU8 instanceof Uint8Array
          ? payloadU8
          : new TextEncoder().encode(payloadU8 == null ? "" : String(payloadU8));
        const remain = 2 + t.length + payload.length;
        const rh = mqttEncodeRemain(remain);
        const out = new Uint8Array(1 + rh.length + remain);
        out[0] = retain ? 0x31 : 0x30;
        out.set(rh, 1);
        let o = 1 + rh.length;
        out[o++] = (t.length >> 8) & 0xff;
        out[o++] = t.length & 0xff;
        out.set(t, o);
        o += t.length;
        out.set(payload, o);
        return out;
      }

      function mqttParseConnect(pkt) {
        let off = mqttSkipRemain(pkt);
        if (off < 0) return null;
        const proto = mqttReadStr(pkt, off);
        if (!proto) return null;
        off = proto.next;
        if (off + 4 > pkt.length) return null;
        off += 1; /* protocol level */
        const flags = pkt[off++];
        off += 2; /* keepalive */
        const clientId = mqttReadStr(pkt, off);
        if (!clientId) return null;
        off = clientId.next;
        const out = {
          clientId: clientId.s,
          username: "",
          password: "",
          will: null
        };
        if (flags & 0x04) {
          const wt = mqttReadStr(pkt, off);
          if (!wt) return out;
          off = wt.next;
          const wl = mqttReadStr(pkt, off);
          if (!wl) return out;
          off = wl.next;
          out.will = {
            topic: wt.s,
            payload: wl.s,
            qos: (flags >> 3) & 0x03,
            retain: !!(flags & 0x20)
          };
        }
        if (flags & 0x80) {
          const u = mqttReadStr(pkt, off);
          if (!u) return out;
          off = u.next;
          out.username = u.s;
        }
        if (flags & 0x40) {
          const p = mqttReadStr(pkt, off);
          if (p) out.password = p.s;
        }
        return out;
      }

      function mqttParsePublish(pkt) {
        const qos = (pkt[0] >> 1) & 0x03;
        const retain = !!(pkt[0] & 0x01);
        let off = mqttSkipRemain(pkt);
        if (off < 0) return null;
        const topic = mqttReadStr(pkt, off);
        if (!topic) return null;
        off = topic.next;
        let pid = 0;
        if (qos > 0) {
          if (off + 2 > pkt.length) return null;
          pid = (pkt[off] << 8) | pkt[off + 1];
          off += 2;
        }
        const payload = pkt.subarray(off);
        let msg = "";
        try { msg = new TextDecoder().decode(payload); } catch (_) { msg = ""; }
        return { topic: topic.s, qos: qos, retain: retain, pid: pid, msg: msg };
      }

      function mqttParseSubscribe(pkt) {
        let off = mqttSkipRemain(pkt);
        if (off < 0 || off + 2 > pkt.length) return null;
        const pid = (pkt[off] << 8) | pkt[off + 1];
        off += 2;
        const topics = [];
        while (off + 2 <= pkt.length) {
          const t = mqttReadStr(pkt, off);
          if (!t) break;
          off = t.next;
          const qos = off < pkt.length ? (pkt[off] & 0x03) : 0;
          off += 1;
          topics.push({ topic: t.s, qos: qos });
        }
        return { pid: pid, topics: topics };
      }

      function mqttParseUnsubscribe(pkt) {
        let off = mqttSkipRemain(pkt);
        if (off < 0 || off + 2 > pkt.length) return null;
        const pid = (pkt[off] << 8) | pkt[off + 1];
        off += 2;
        const topics = [];
        while (off + 2 <= pkt.length) {
          const t = mqttReadStr(pkt, off);
          if (!t) break;
          off = t.next;
          topics.push(t.s);
        }
        return { pid: pid, topics: topics };
      }

      /* Fake MQTT WebSocket: board packets ↔ webpage MixioMqttBroker hub. */
      function createMixioLocalMqttSocket() {
        const sock = {
          readyState: 0,
          binaryType: "arraybuffer",
          onopen: null,
          onmessage: null,
          onerror: null,
          onclose: null,
          _hub: null,
          _hubReady: false,
          _pending: [],
          _gotDisconnect: false,
          _closed: false
        };

        function emitMsg(u8) {
          if (sock.readyState !== 1 || typeof sock.onmessage !== "function") return;
          try { sock.onmessage({ data: u8 }); } catch (_) {}
        }

        function finishClose(code) {
          if (sock._closed) return;
          sock._closed = true;
          sock.readyState = 3;
          sock._hubReady = false;
          sock._pending = [];
          try {
            if (sock._hub && typeof sock._hub.end === "function") {
              sock._hub.end(!!sock._gotDisconnect);
            }
          } catch (_) {}
          sock._hub = null;
          if (typeof sock.onclose === "function") {
            try { sock.onclose({ code: code || 1000 }); } catch (_) {}
          }
        }

        /* 分享码工程 will 为 user/project/…；米思齐码为 MixIO/key/default/… —— 两种都要能抽出前缀 */
        function projectPrefixFromWillTopic(wt) {
          const s = String(wt || "");
          const mixio = s.match(/^(MixIO\/[^/]+\/[^/]+\/)/);
          if (mixio) return mixio[1];
          const parts = s.split("/");
          if (parts.length >= 3) return parts[0] + "/" + parts[1] + "/";
          return "";
        }

        function dispatchToHub(hub, pkt) {
          const t = pkt[0] >> 4;
          if (t === 12) {
            emitMsg(new Uint8Array([0xd0, 0x00]));
            return;
          }
          if (t === 14) {
            sock._gotDisconnect = true;
            finishClose(1000);
            return;
          }
          if (!hub) return;
          if (t === 3) {
            const pub = mqttParsePublish(pkt);
            if (!pub) {
              log("MQTT local hub drop bad publish " + pkt.length + "B", "warn");
              return;
            }
            try {
              hub.publish(pub.topic, pub.msg, { qos: 0, retain: pub.retain });
            } catch (e) {
              log("MQTT local hub publish fail " + e, "err");
            }
            if (pub.qos === 1) emitMsg(mqttPidPkt(0x40, pub.pid));
            else if (pub.qos === 2) emitMsg(mqttPidPkt(0x50, pub.pid));
            return;
          }
          if (t === 6) {
            const off = mqttSkipRemain(pkt);
            if (off >= 0 && off + 2 <= pkt.length) {
              emitMsg(mqttPidPkt(0x70, (pkt[off] << 8) | pkt[off + 1]));
            }
            return;
          }
          if (t === 8) {
            const sub = mqttParseSubscribe(pkt);
            if (!sub) return;
            const codes = [];
            for (let i = 0; i < sub.topics.length; i++) {
              try { hub.subscribe(sub.topics[i].topic); } catch (_) {}
              codes.push(sub.topics[i].qos);
            }
            emitMsg(mqttSuback(sub.pid, codes));
            return;
          }
          if (t === 10) {
            const unsub = mqttParseUnsubscribe(pkt);
            if (!unsub) return;
            for (let i = 0; i < unsub.topics.length; i++) {
              try { hub.unsubscribe(unsub.topics[i]); } catch (_) {}
            }
            emitMsg(mqttPidPkt(0xb0, unsub.pid));
          }
        }

        function flushPending() {
          if (!sock._hub || !sock._hubReady || sock._flushing) return;
          sock._flushing = true;
          function step() {
            sock._flushing = false;
            if (!sock._hub || !sock._hubReady || sock._closed) {
              sock._pending = [];
              return;
            }
            /* 每帧最多刷 3 包，避免认证后积压同步打爆 MixIO 页 */
            let n = 0;
            while (n < 3 && sock._pending.length) {
              dispatchToHub(sock._hub, sock._pending.shift());
              n++;
            }
            if (sock._pending.length) {
              sock._flushing = true;
              setTimeout(step, 30);
            }
          }
          setTimeout(step, 0);
        }

        function attachHub(info) {
          const broker = getMixioMqttBroker();
          if (!broker) {
            emitMsg(mqttConnack(3));
            setTimeout(function () { finishClose(1011); }, 0);
            return;
          }
          /* 重复 CONNECT：先拆旧 hub；但其 close 不得 finishClose 整个 sock */
          const prevHub = sock._hub;
          sock._hub = null;
          sock._hubReady = false;
          if (prevHub) {
            try { prevHub.removeListener && prevHub.removeListener("close"); } catch (_eRl) { /* ignore */ }
            try { prevHub.on && prevHub.on("close", function () {}); } catch (_eOc) { /* ignore */ }
            try {
              if (typeof prevHub.end === "function") prevHub.end(true);
            } catch (_eOld) { /* ignore */ }
          }
          const opts = {
            clientId: (info && info.clientId) || ("usb_" + Math.random().toString(16).slice(2)),
            username: (info && info.username) || "",
            password: (info && info.password) || "",
            keepalive: 60
          };
          if (info && info.will && info.will.topic) {
            opts.will = info.will;
            const prefix = projectPrefixFromWillTopic(info.will.topic);
            if (prefix) opts.projectPrefix = prefix;
          }
          /*
           * Blockly MQTTClient 仅填账号时 will 可能无工程段；用 username/demo/ 兜底，
           * 否则 verifyMixioMqttAuth 空前缀 → CONNACK rc=5。
           */
          if (!opts.projectPrefix && opts.username &&
              String(opts.username).indexOf("/") < 0 &&
              opts.username !== "MixIO_public") {
            opts.projectPrefix = String(opts.username).replace(/\/+$/, "") + "/demo/";
            if (!opts.will || !opts.will.topic) {
              opts.will = {
                topic: opts.projectPrefix + "9d634e1a156dc0c1611eb4c3cff57276",
                payload: String(opts.clientId || ""),
                qos: 2,
                retain: false
              };
            }
          }
          if (!opts.projectPrefix) {
            log("MQTT local hub auth risk: empty projectPrefix client=" +
                String(opts.clientId).slice(0, 24), "warn");
          } else {
            log("MQTT local hub prefix=" + opts.projectPrefix +
                " user=" + String(opts.username || "").slice(0, 32) +
                " client=" + String(opts.clientId).slice(0, 24), "ok");
          }
          /* 保留认证前已排队的注册/业务包，勿清空 */
          const hub = broker.createHubClient(opts);
          sock._hub = hub;
          const hubGen = (sock._hubGen = (sock._hubGen || 0) + 1);
          hub.on("connect", function () {
            if (sock._hub !== hub || sock._hubGen !== hubGen) return;
            sock._hubReady = true;
            sock._connackSentAt = Date.now();
            /* RF 半双工：CONNACK 只发一帧；丢失则板端 OSError 116。紧跟短重发一次，
             * 间隔须小于板端 sock.read(4) 阻塞窗，且在业务上行前尽量完成。 */
            emitMsg(mqttConnack(0));
            setTimeout(function () {
              if (sock._hub !== hub || sock._hubGen !== hubGen || sock._closed) return;
              if (sock._connackConsumed) return;
              emitMsg(mqttConnack(0));
              log("MQTT local hub CONNACK retry client=" +
                  String(opts.clientId).slice(0, 24), "ok");
            }, 70);
            flushPending();
            log("MQTT local hub connected client=" +
                String(opts.clientId).slice(0, 24) +
                " prefix=" + String(opts.projectPrefix || ""), "ok");
          });
          hub.on("error", function (err) {
            if (sock._hub !== hub || sock._hubGen !== hubGen) return;
            log("MQTT local hub auth/connect fail " +
                ((err && err.message) || err || ""), "err");
            sock._pending = [];
            /* 先下发 CONNACK rc=5 并留足 RF 时间，勿 20ms 就 C|（真机会变 116） */
            emitMsg(mqttConnack(5));
            setTimeout(function () {
              if (sock._hub !== hub || sock._hubGen !== hubGen || sock._closed) return;
              emitMsg(mqttConnack(5));
            }, 80);
            setTimeout(function () { finishClose(1008); }, 600);
          });
          hub.on("message", function (topic, payload) {
            if (sock._hub !== hub || sock._hubGen !== hubGen) return;
            let u8;
            if (payload instanceof Uint8Array) u8 = payload;
            else if (payload && payload.buffer && payload.byteLength != null) {
              u8 = new Uint8Array(payload.buffer, payload.byteOffset || 0, payload.byteLength);
            } else {
              u8 = new TextEncoder().encode(payload == null ? "" : String(payload));
            }
            emitMsg(mqttPublishQos0(topic, u8, false));
          });
          hub.on("close", function () {
            /* 仅当前 hub 被对端关掉时才拆 sock；换 hub 时的旧 close 忽略 */
            if (sock._hub !== hub || sock._hubGen !== hubGen) return;
            if (!sock._closed && sock.readyState === 1) finishClose(1000);
          });
        }

        sock.send = function (data) {
          if (sock.readyState !== 1) return;
          let pkt;
          if (data instanceof Uint8Array) pkt = data;
          else if (data instanceof ArrayBuffer) pkt = new Uint8Array(data);
          else if (data && data.buffer) pkt = new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
          else return;
          if (!pkt.length) return;
          const t = pkt[0] >> 4;
          if (t === 1) {
            const info = mqttParseConnect(pkt);
            if (!info || !info.clientId) {
              log("MQTT local hub bad CONNECT " + pkt.length + "B", "err");
              emitMsg(mqttConnack(2));
              return;
            }
            attachHub(info);
            return;
          }
          /* 板端已在发业务/心跳：说明 CONNACK 已被消费，勿再重发 */
          if (t === 3 || t === 8 || t === 10 || t === 12) {
            sock._connackConsumed = true;
          }
          if (t === 12) {
            emitMsg(new Uint8Array([0xd0, 0x00]));
            return;
          }
          if (t === 14) {
            sock._gotDisconnect = true;
            finishClose(1000);
            return;
          }
          /* 认证完成前先排队：否则注册/业务 PUBLISH 会在 hub 未 connect 时被丢光 */
          if (!sock._hub || !sock._hubReady) {
            if (t === 3 || t === 8 || t === 10 || t === 6) {
              if (sock._pending.length > 64) sock._pending.shift();
              sock._pending.push(Uint8Array.from(pkt));
            }
            return;
          }
          dispatchToHub(sock._hub, pkt);
        };

        sock.close = function () {
          finishClose(1000);
        };

        /* 须在调用方绑好 onopen 后再 open；禁止只靠 setTimeout 抢跑（onopen 仍为 null 时会吞掉 open） */
        sock._openLocal = function () {
          if (sock.readyState !== 0 || sock._closed) return;
          sock.readyState = 1;
          if (typeof sock.onopen === "function") {
            try { sock.onopen({}); } catch (_) {}
          }
        };
        setTimeout(function () {
          try { sock._openLocal(); } catch (_) {}
        }, 0);
        return sock;
      }

      function sendMqttA0(sess, k, why) {
        if (!sess || !k) return Promise.resolve();
        if (tcpSessions.get(k) !== sess || !sess.opened) return Promise.resolve();
        if (sess.connectPkt) return Promise.resolve();
        const mac = sess.mac;
        const sid = sess.sid;
        sess._a0Try = (sess._a0Try || 0) + 1;
        log("MQTT A|0 " + why + " try=" + sess._a0Try +
            " sid=" + sid + " mac=" + mac8(mac), "ok");
        return sendDownTcp("T|" + mac + "|" + sid + "|A|0")
          .catch((e) => log("MQTT fail A| " + e + " mac=" + mac8(mac), "err"));
      }

      function scheduleMqttA0(sess, k) {
        if (!sess || !k) return;
        const mac = sess.mac;
        const sid = sess.sid;
        if (sess._a0Timers && sess._a0Timers.length) {
          sess._a0Timers.forEach(function (t) { try { clearTimeout(t); } catch (_) {} });
        }
        sess._a0Timers = [];
        sess._a0Try = 0;
        function once(why) {
          sendMqttA0(sess, k, why);
        }
        once("open");
        /* RF 半双工易丢 A|0：拉长重试；仍无 CONNECT 则拆会话让板端可再 O */
        [200, 500, 1000, 2000, 3500].forEach(function (ms) {
          sess._a0Timers.push(setTimeout(function () { once("retry"); }, ms));
        });
        sess._a0Timers.push(setTimeout(function () {
          if (tcpSessions.get(k) !== sess || !sess.opened || sess.connectPkt) return;
          log("MQTT A|0 give-up no CONNECT sid=" + sid +
              " mac=" + mac8(mac), "warn");
          try {
            forceTcpPeerClose(mac, sid, "no_connect");
          } catch (_eFc) { /* ignore */ }
          closeTcpSession(k, { sendClose: false, orphanIfOpen: false });
        }, 5500));
      }

      /** 重复 O：若还在等 CONNECT，立刻补发 A|0（勿静默忽略导致死等） */
      function onDupMqttOpen(existing, k, mac, sid) {
        log("MQTT ignore dup O sid=" + sid + " mac=" + mac8(mac), "warn");
        if (!existing) return;
        if (existing.opened && !existing.connectPkt) {
          sendMqttA0(existing, k, "reack");
        }
      }
    
      function closeTcpSession(k, opts) {
        const sendClose = !!(opts && opts.sendClose);
        const orphanIfOpen = !!(opts && opts.orphanIfOpen);
        const s = tcpSessions.get(k);
        if (!s) return;
        tcpSessions.delete(k);
        if (s._a0Timers && s._a0Timers.length) {
          s._a0Timers.forEach(function (t) { try { clearTimeout(t); } catch (_) {} });
          s._a0Timers = [];
        }
        if (s.kaTimer) {
          try { clearInterval(s.kaTimer); } catch (_) {}
          s.kaTimer = null;
        }
        if (typeof s.clearKaTimer === "function") {
          try { s.clearKaTimer(); } catch (_) {}
        }
        try { s.ws.onopen = s.ws.onmessage = s.ws.onerror = s.ws.onclose = null; } catch (_) {}
        try { if (s.ws.readyState <= 1) s.ws.close(); } catch (_) {}
        const wasLive = !!(s.opened || s.opening);
        if (!wasLive) return;
        if (sendClose && device && epOut) {
          sendDownTcp("T|" + s.mac + "|" + s.sid + "|C|").catch(() => {
            rememberTcpOrphan(s.mac, s.sid);
          });
        } else if (orphanIfOpen || sendClose) {
          /* USB already gone, or tear-down without notify — terminal still thinks online. */
          rememberTcpOrphan(s.mac, s.sid);
        }
      }
    
      async function closeAllTcp(opts) {
        const notify = !!(opts && opts.sendClose);
        const keys = Array.from(tcpSessions.keys());
        for (const k of keys) {
          const s = tcpSessions.get(k);
          if (notify && s && (s.opened || s.opening) && device && epOut) {
            try {
              await sendDownTcp("T|" + s.mac + "|" + s.sid + "|C|");
              log("MQTT force C| usb-down sid=" + s.sid + " mac=" + mac8(s.mac), "warn");
              closeTcpSession(k, { sendClose: false, orphanIfOpen: false });
            } catch (_) {
              closeTcpSession(k, { sendClose: false, orphanIfOpen: true });
            }
          } else {
            closeTcpSession(k, { sendClose: false, orphanIfOpen: true });
          }
        }
        tcpEarlyD.forEach(function (ev) {
          if (ev && ev.kickTimer) {
            try { clearTimeout(ev.kickTimer); } catch (_) {}
          }
        });
        tcpEarlyD.clear();
      }
    
      async function flushTcpOrphans() {
        if (!device || !epOut || !tcpOrphans.size) return;
        const items = Array.from(tcpOrphans.values());
        tcpOrphans.clear();
        for (const o of items) {
          try {
            await sendDownTcp("T|" + o.mac + "|" + o.sid + "|C|");
            log("MQTT orphan C| sid=" + o.sid + " mac=" + mac8(o.mac), "warn");
          } catch (_) {
            rememberTcpOrphan(o.mac, o.sid);
            log("MQTT fail orphan C| sid=" + o.sid + " mac=" + mac8(o.mac), "err");
          }
          await sleep(25);
        }
      }
    
      async function forceTcpPeerClose(mac, sid, why) {
        const k = tcpKey(mac, sid);
        const now = Date.now();
        const last = tcpForceCloseAt.get(k) || 0;
        if (now - last < 1500) return;
        tcpForceCloseAt.set(k, now);
        tcpOrphans.delete(k);
        if (!device || !epOut) {
          rememberTcpOrphan(mac, sid);
          return;
        }
        try {
          await sendDownTcp("T|" + mac + "|" + sid + "|C|");
          log("MQTT force C| " + why + " sid=" + sid + " mac=" + mac8(mac), "warn");
        } catch (_) {
          rememberTcpOrphan(mac, sid);
        }
      }

      function mqttCacheUpPkt(sess, pkt) {
        if (!sess || !pkt || !pkt.length) return;
        const t = pkt[0] >> 4;
        if (t === 1) {
          sess.connectPkt = Uint8Array.from(pkt);
          sess.regPkt = null;
          /* CONNECT 已到：取消后续 A|0 重试，避免半双工上与首包 PUBLISH 撞车 */
          if (sess._a0Timers && sess._a0Timers.length) {
            sess._a0Timers.forEach(function (tm) { try { clearTimeout(tm); } catch (_) {} });
            sess._a0Timers = [];
          }
        } else if (t === 3 && !sess.regPkt) {
          /* First PUBLISH after CONNECT = MixIO ADDITIONAL_TOPIC registration. */
          sess.regPkt = Uint8Array.from(pkt);
        }
      }

      /* MixIO cloud：业务 ≤2/s；握手包完全插队；控制包排队优先但仍守 2/s。 */
      function mqttPktType(pkt) {
        return pkt && pkt.length ? (pkt[0] >> 4) : 0;
      }

      /* CONNECT / 首注册 PUBLISH / 首 SUBSCRIBE：可突破限流，否则云端握手会被业务堵死 */
      function mqttIsHandshakePriority(sess, pkt) {
        const t = mqttPktType(pkt);
        if (t === 1) return true;
        if (t === 8 && sess && !sess._subPriorityDone) return true;
        if (t === 3 && sess && !sess._regPriorityDone) return true;
        return false;
      }

      /* PUBACK..PUBCOMP / SUB/UNSUB / PING / DISCONNECT：插队到业务前，但仍计 2/s */
      function mqttIsControlPriority(pkt) {
        const t = mqttPktType(pkt);
        return t === 4 || t === 5 || t === 6 || t === 7 ||
          t === 8 || t === 10 || t === 12 || t === 14;
      }

      function mqttIsPriorityPkt(sess, pkt) {
        return mqttIsHandshakePriority(sess, pkt) || mqttIsControlPriority(pkt);
      }

      function mqttNoteSend(sess, pkt) {
        const now = Date.now();
        sess._lastSendAt = now;
        if (!sess._sendTimes) sess._sendTimes = [];
        sess._sendTimes.push(now);
        sess._sendTimes = sess._sendTimes.filter(function (t) { return now - t < 1000; });
        sess.lastUpAt = now;
        const t = mqttPktType(pkt);
        if (t === 3) sess._regPriorityDone = true;
        if (t === 8) sess._subPriorityDone = true;
      }

      function mqttCanSendNow(sess, pkt) {
        /* 仅握手突破限流；控制包/业务仍限流 */
        if (mqttIsHandshakePriority(sess, pkt)) return true;
        /* 本地枢纽内存投递：1Hz 业务无需节流（节流叠 RF 半包会放大丢数） */
        if (sess && isMixioLocalHost(sess.host)) return true;
        const now = Date.now();
        if (sess._holdUpUntil && now < sess._holdUpUntil) return false;
        /* 云端 MixIO：≤2/s（520ms），防 1005 */
        const minGap = 520;
        const maxPerSec = 2;
        if (sess._lastSendAt && (now - sess._lastSendAt) < minGap) return false;
        if (!sess._sendTimes) sess._sendTimes = [];
        sess._sendTimes = sess._sendTimes.filter(function (t) { return now - t < 1000; });
        return sess._sendTimes.length < maxPerSec;
      }

      function mqttPumpOut(sess) {
        if (!sess || sess._pumpScheduled) return;
        sess._pumpScheduled = true;
        function tick() {
          sess._pumpScheduled = false;
          if (!sess.opened || !sess.ws || sess.ws.readyState !== 1) return;
          if (!sess.prioQ) sess.prioQ = [];
          if (!sess.outQ) sess.outQ = [];
          if (!sess.prioQ.length && !sess.outQ.length) return;
          const fromPrio = sess.prioQ.length > 0;
          const p = fromPrio ? sess.prioQ[0] : sess.outQ[0];
          if (!mqttCanSendNow(sess, p)) {
            const now = Date.now();
            const localWait = isMixioLocalHost(sess.host);
            const gapWait = localWait ? 0 : 520;
            let wait = 80;
            if (sess._holdUpUntil && sess._holdUpUntil > now) {
              wait = Math.max(wait, sess._holdUpUntil - now + 10);
            } else if (sess._lastSendAt) {
              wait = Math.max(wait, gapWait - (now - sess._lastSendAt) + 10);
            } else if (sess._sendTimes && sess._sendTimes.length) {
              wait = Math.max(80, 1000 - (now - sess._sendTimes[0]) + 30);
            }
            sess._pumpScheduled = true;
            setTimeout(tick, wait);
            return;
          }
          if (fromPrio) sess.prioQ.shift();
          else sess.outQ.shift();
          const mac = sess.mac;
          try {
            sess.ws.send(p);
            mqttNoteSend(sess, p);
            if (mqttPktType(p) === 1) {
              log("MQTT CONNECT up " + p.length + "B mac=" + mac8(mac), "ok");
            } else if (!logMqttPubSub("up", p, mac)) {
              log("MQTT UP pkt " + p.length + "B mac=" + mac8(mac), "verbose");
            }
          } catch (e) {
            log("MQTT fail send " + e + " mac=" + mac8(mac), "err");
          }
          if (sess.prioQ.length || sess.outQ.length) {
            sess._pumpScheduled = true;
            const next = sess.prioQ[0] || sess.outQ[0];
            let gap = isMixioLocalHost(sess.host) ? 0 : 520;
            if (mqttIsHandshakePriority(sess, next)) gap = 0;
            setTimeout(tick, gap);
          }
        }
        setTimeout(tick, 0);
      }

      function mqttSameBytes(a, b) {
        if (!a || !b || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
          if (a[i] !== b[i]) return false;
        }
        return true;
      }

      /* 仅 QoS0 PUBLISH 可按 topic 合并；QoS1/2 与控制包绝不合并 */
      function mqttQos0TopicKey(pkt) {
        if (mqttPktType(pkt) !== 3) return null;
        if (((pkt[0] >> 1) & 0x03) !== 0) return null;
        try {
          const p = mqttParsePublish(pkt);
          return (p && p.topic) ? String(p.topic) : null;
        } catch (_e) {
          return null;
        }
      }

      function mqttEnqueueUp(sess, pkt) {
        if (!sess || !pkt || !pkt.length) return;
        mqttCacheUpPkt(sess, pkt);
        /*
         * USB/RF redelivers the same MQTT PUBLISH. Also skip identical PINGREQ
         * bursts. Sending both in one second trips MixIO → 1005.
         */
        const t = pkt[0] >> 4;
        const now = Date.now();
        /* 全包去重窗口缩短：1Hz 同 topic 不同 payload 绝不能被 3s 误杀 */
        if ((t === 3 || t === 8 || t === 12) && sess._lastEnqPkt && sess._lastEnqAt &&
            (now - sess._lastEnqAt) < 600 && mqttSameBytes(sess._lastEnqPkt, pkt)) {
          log("MQTT skip dup " +
              (t === 3 ? "pub" : (t === 8 ? "sub" : "ping")) + " " + pkt.length +
              "B mac=" + mac8(sess.mac), "warn");
          return;
        }
        sess._lastEnqPkt = Uint8Array.from(pkt);
        sess._lastEnqAt = now;
        if (!sess.outQ) sess.outQ = [];
        if (!sess.prioQ) sess.prioQ = [];
        const copy = Uint8Array.from(pkt);
        if (mqttIsPriorityPkt(sess, copy)) {
          if (sess.prioQ.length > 12) sess.prioQ.shift();
          sess.prioQ.push(copy);
        } else {
          const topic = mqttQos0TopicKey(copy);
          if (topic) {
            /* 同 topic 最新覆盖旧的，避免限流时堆一串过期遥测 */
            for (let i = sess.outQ.length - 1; i >= 0; i--) {
              if (mqttQos0TopicKey(sess.outQ[i]) === topic) {
                sess.outQ.splice(i, 1);
                break;
              }
            }
          }
          if (sess.outQ.length >= 32) {
            let dropIdx = -1;
            for (let i = 0; i < sess.outQ.length; i++) {
              if (mqttQos0TopicKey(sess.outQ[i])) {
                dropIdx = i;
                break;
              }
            }
            if (dropIdx < 0) dropIdx = 0;
            sess.outQ.splice(dropIdx, 1);
            log("MQTT outQ drop " + (dropIdx === 0 && !topic ? "oldest" : "qos0") +
                " mac=" + mac8(sess.mac), "warn");
          }
          sess.outQ.push(copy);
        }
        mqttPumpOut(sess);
      }

      function mqttSendUpPkts(sess, ws, mac) {
        const pkts = mqttTakePackets(sess);
        for (const p of pkts) {
          mqttEnqueueUp(sess, p);
          /* 记录已抽走包的首片，供短时忽略 RF 迟重传（勿用「开始收包」时刻） */
          try {
            /* 整包指纹：随机数场景前 32B（头+topic）每包相同，不能只存前缀 */
            sess._lastDonePkt = Uint8Array.from(p);
            sess._lastDoneAt = Date.now();
            sess._bufStartAt = 0;
          } catch (_eDone) { /* ignore */ }
        }
        /*
         * Soft desync: drop only. C| only if stream keeps breaking (board TX junk)
         * — a single RF pad/glitch must not tear down MixIO.
         */
        if (sess && sess._frameSoftDesync) {
          const n = sess._frameSoftDesync;
          sess._frameSoftDesync = 0;
          const now = Date.now();
          if (!sess._desyncTimes) sess._desyncTimes = [];
          sess._desyncTimes.push(now);
          sess._desyncTimes = sess._desyncTimes.filter(function (t) { return now - t < 15000; });
          /* 阈值提高：偶发 RF 噪声不该拆 WSS；拆链后 early-stall 连锁 → 板端 OSError -1 */
          if (sess._desyncTimes.length >= 8) {
            const k = tcpKey(sess.mac, sess.sid);
            tcpRecentClose.set(String(sess.mac || ""), {
              t: Date.now(),
              sid: String(sess.sid || "")
            });
            log("MQTT frame fatal (desync x" + sess._desyncTimes.length +
                ") → C| sid=" + sess.sid + " mac=" + mac8(sess.mac), "warn");
            sess._desyncTimes = [];
            closeTcpSession(k, { sendClose: true, orphanIfOpen: false });
          } else {
            log("MQTT desync soft #" + n + " keep WSS mac=" + mac8(sess.mac), "warn");
          }
        }
      }

      function bindMqttLiveHandlers(sess, k) {
        const mac = sess.mac;
        const sid = sess.sid;
        const ws = sess.ws;
        if (!ws) return;
        function clearKaTimer() {
          if (sess.kaTimer) {
            try { clearInterval(sess.kaTimer); } catch (_) {}
            sess.kaTimer = null;
          }
        }
        function armKaTimer() {
          clearKaTimer();
          /* MixIO cloud ≤2 pkt/s — do not inject PINGREQ while board is publishing.
           * Only ping when truly idle, and count it in the rate window. */
          sess.kaTimer = setInterval(function () {
            if (tcpSessions.get(k) !== sess || !sess.opened || sess.ws !== ws) {
              clearKaTimer();
              return;
            }
            if (ws.readyState !== 1) return;
            const idle = Date.now() - (sess.lastUpAt || sess.openAt || 0);
            if (idle < 45000) return;
            if (!mqttCanSendNow(sess)) return;
            try {
              ws.send(new Uint8Array([0xc0, 0x00]));
              mqttNoteSend(sess);
              log("MQTT ka PINGREQ sid=" + sid + " mac=" + mac8(mac), "verbose");
            } catch (e) {
              log("MQTT fail ka " + e + " mac=" + mac8(mac), "warn");
            }
          }, 20000);
        }
        sess.clearKaTimer = clearKaTimer;
        sess.armKaTimer = armKaTimer;
        armKaTimer();
        ws.onmessage = function (ev) {
          if (tcpSessions.get(k) !== sess || sess.ws !== ws) return;
          try {
            let u8;
            if (ev.data instanceof ArrayBuffer) u8 = new Uint8Array(ev.data);
            else if (typeof ev.data === "string") u8 = new TextEncoder().encode(ev.data);
            else u8 = new Uint8Array(ev.data);
            if (u8 && u8.length) {
              /* Reply PINGREQ here; do NOT forward to board — mixiot.wait_msg
               * does not consume 0xC0 and leaves 0x00 → board RX desync. */
              if (u8.length >= 2 && u8[0] === 0xc0 && u8[1] === 0x00) {
                try {
                  ws.send(new Uint8Array([0xd0, 0x00]));
                  /* 不应占业务 2/s 名额，否则 1Hz publish 会被 PINGRESP 挤成稀疏上报 */
                  sess.lastUpAt = Date.now();
                  log("MQTT auto PINGRESP sid=" + sid + " mac=" + mac8(mac), "verbose");
                } catch (_) {}
                return;
              }
              if (!logMqttPubSub("dl", u8, mac)) {
                log("MQTT DL " + u8.length + "B mac=" + mac8(mac), "verbose");
              }
              tcpDownD(mac, sid, u8)
                .catch((e) => log("MQTT fail DL " + e + " mac=" + mac8(mac), "err"));
            }
          } catch (e) {
            log("MQTT fail DL " + e + " mac=" + mac8(mac), "err");
          }
        };
        ws.onerror = function () {
          if (tcpSessions.get(k) === sess && sess.ws === ws) {
            log("MQTT fail ws sid=" + sid + " mac=" + mac8(mac), "err");
          }
        };
        ws.onclose = function (ev) {
          const cur = tcpSessions.get(k);
          if (cur !== sess || sess.ws !== ws) {
            log("MQTT close ignored sid=" + sid + " mac=" + mac8(mac), "verbose");
            return;
          }
          clearKaTimer();
          const wasOpen = sess.opened;
          const code = (ev && ev.code) || 0;
          const reason = (ev && ev.reason) ? String(ev.reason) : "";
          if (!wasOpen) {
            tcpSessions.delete(k);
            log("MQTT fail open code=" + code + " sid=" + sid + " mac=" + mac8(mac), "err");
            sendDownTcp("T|" + mac + "|" + sid + "|A|E|ws_fail").catch(() => {});
            return;
          }
          log("MQTT close code=" + code +
              (reason ? (" reason=" + reason) : "") +
              " sid=" + sid + " mac=" + mac8(mac), "warn");
          sess.opened = false;
          sess.opening = true;
          sess._resyncGotConnack = false;
          /*
           * MixIO: 1 connection per board. Silent WSS replay races the cloud and
           * often poisons the next pubs. Always C| so the board/mixiot opens cleanly.
           */
          tcpSessions.delete(k);
          tcpRecentClose.set(String(mac || ""), { t: Date.now(), sid: String(sid || "") });
          log("MQTT peer close → C| sid=" + sid + " mac=" + mac8(mac), "warn");
          sendDownTcp("T|" + mac + "|" + sid + "|C|").catch(() => {});
        };
      }
    
      /* Early CONNECT D before O/sess; MixIO WSS open queue per terminal MAC
       * (cloud: 1 connection per board; different boards = different connections). */
      const tcpEarlyD = new Map();
      const mqttOpenChainByMac = new Map();
    
      function mqttDlIsControl(u8) {
        if (!u8 || !u8.length) return false;
        const t = u8[0] >> 4;
        /* CONNACK / PUBACK.. / SUBACK / UNSUBACK / PINGRESP */
        return t === 2 || t === 4 || t === 5 || t === 6 || t === 7 ||
          t === 9 || t === 11 || t === 13;
      }

      async function tcpDownD(mac, sid, u8) {
        /*
         * 仿真：二进制直通。真机：
         * - 跨 MAC：不等 HTTP（由 USB 公平队列穿插）
         * - 同 MAC 且 HTTP 进行中：等到 R 突发间隙（mqttDlYield），控制包优先
         * 线协议仍为 T|…|D|hex，不变。
         */
        const macN = normMac12(mac);
        const vp = macN ? virtualPeers.get(macN) : null;
        if (vp && typeof vp.onDownlinkBinary === "function") {
          if (!(releasedSimMacs.has(macN) && !vp)) touchNode(macN, "tx");
          try {
            vp.onDownlinkBinary(String(sid || "00"), u8 instanceof Uint8Array ? u8 : new Uint8Array(u8 || []));
          } catch (_eBin) { /* ignore */ }
          stats.down += 1;
          renderStats();
          return;
        }
        const bytes = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8 || []);
        const ctrl = mqttDlIsControl(bytes);
        mqttDlPending += 1;
        try {
          const stickyN = normMac12(dlStickyMac || "");
          const sameMacHttp = !!(dlActive && stickyN && stickyN === macN);
          if (sameMacHttp) {
            const maxWait = ctrl ? 40 : 50; /* ×8ms */
            for (let i = 0; i < maxWait && dlActive && !mqttDlYield; i++) {
              await sleep(8);
            }
          }
          /* 跨 MAC 或无 HTTP：直接进入 USB 队列，不空等 dlActive */
          const prio = ctrl ? 10 : 5;
          const gap = (ctrl || bytes.length <= 16) ? 8 : 6;
          for (let off = 0; off < bytes.length; off += TCP_D_CHUNK) {
            const slice = bytes.subarray(off, Math.min(off + TCP_D_CHUNK, bytes.length));
            const line = "T|" + mac + "|" + sid + "|D|" + bytesToHex(slice);
            await sendDownTcp(line, { prio: prio });
            if (off + TCP_D_CHUNK < bytes.length) await sleep(gap);
          }
        } finally {
          mqttDlPending = Math.max(0, mqttDlPending - 1);
        }
      }
    
      async function handleTcpOpen(mac, sid, host, port) {
        const k = tcpKey(mac, sid);
        const now = Date.now();
        const existing = tcpSessions.get(k);
        /* RF/USB often triples O; replacing WS mid-handshake kills CONNACK path. */
        if (existing && (existing.opening || existing.opened) &&
            existing.openAt && (now - existing.openAt) < 10000) {
          onDupMqttOpen(existing, k, mac, sid);
          return;
        }
        /* Serialize WSS opens per MAC only — each terminal keeps its own connection. */
        const macKey = String(mac || "");
        const prev = mqttOpenChainByMac.get(macKey) || Promise.resolve();
        let release;
        const gate = new Promise((r) => { release = r; });
        mqttOpenChainByMac.set(macKey, gate);
        await prev.catch(() => {});
        try {
          /* 虚拟终端无需等 RF 间隙；真机半双工仍稍作间隔 */
          if (!virtualPeers.has(normMac12(mac))) await sleep(80);
          await handleTcpOpenBody(mac, sid, host, port, k);
        } finally {
          release();
          if (mqttOpenChainByMac.get(macKey) === gate) mqttOpenChainByMac.delete(macKey);
        }
      }
    
      /*
       * Soft reboot / 再次 init_MQTT：板端常换新 sid 且不发旧连接 C|。
       * 若不拆掉同 MAC 旧会话，TCP 能开但 CONNACK 易丢 → 板端 OSError 116。
       */
      function closeStaleMqttSessionsForMac(mac, keepSid) {
        const prefix = String(mac || "") + "|";
        const keep = tcpKey(mac, keepSid);
        const stale = [];
        for (const [sk, sess] of tcpSessions) {
          if (!sk.startsWith(prefix) || sk === keep) continue;
          if (!sess) continue;
          stale.push([sk, sess]);
        }
        for (const [sk, sess] of stale) {
          log("MQTT drop stale sid=" + (sess && sess.sid) + " → new=" + keepSid +
              " mac=" + mac8(mac), "warn");
          /* 真机：通知板端关旧 sid，避免半开套接字拖死新握手 */
          closeTcpSession(sk, {
            sendClose: !!(device && epOut),
            orphanIfOpen: false
          });
          tcpOrphans.delete(sk);
        }
        /* 清同 MAC 的 early D，避免挂到已废弃 sid */
        for (const ek of Array.from(tcpEarlyD.keys())) {
          if (ek === keep || ek.startsWith(prefix)) {
            const ev = tcpEarlyD.get(ek);
            if (ev && ev.kickTimer) {
              try { clearTimeout(ev.kickTimer); } catch (_) {}
            }
            if (ek !== keep) tcpEarlyD.delete(ek);
          }
        }
      }

      async function handleTcpOpenBody(mac, sid, host, port, k) {
        const now = Date.now();
        const existing = tcpSessions.get(k);
        if (existing && (existing.opening || existing.opened) &&
            existing.openAt && (now - existing.openAt) < 10000) {
          onDupMqttOpen(existing, k, mac, sid);
          return;
        }
        closeStaleMqttSessionsForMac(mac, sid);
        closeTcpSession(k, { sendClose: false, orphanIfOpen: false });
        tcpOrphans.delete(k);
        const hp = sanitizeHostPort(host, port);
        host = hp.host;
        port = hp.port;
        markRequest(mac, "MQTT");
        setTermMqttHost(mac, host);
        let ws;
        if (isMixioLocalHost(host)) {
          try {
            await ensureMixioForUsb();
          } catch (_) {
            log("MQTT fail mixio.local " + UI.mixioNotStarted + " mac=" + mac8(mac), "err");
            await sendDownTcp("T|" + mac + "|" + sid + "|A|E|mixio_off");
            return;
          }
          log("MQTT " + mac + " O " + host + ":" + port + " -> " + UI.mixioLocalHub);
          ws = createMixioLocalMqttSocket();
        } else {
          const url = mqttWsUrl(host, port);
          if (!url) {
            log("MQTT fail unsupported " + host + ":" + port + " mac=" + mac8(mac), "err");
            await sendDownTcp("T|" + mac + "|" + sid + "|A|E|no_tcp_proxy");
            return;
          }
          /* Same shape as HTTP start: MQTT <mac12> … */
          log("MQTT " + mac + " O " + host + ":" + port + " -> " + url);
          try {
            ws = new WebSocket(url, ["mqtt"]);
            ws.binaryType = "arraybuffer";
          } catch (e) {
            log("MQTT fail ws_create sid=" + sid + " mac=" + mac8(mac), "err");
            await sendDownTcp("T|" + mac + "|" + sid + "|A|E|ws_create");
            return;
          }
        }
        const early = takeEarlyD(mac, sid);
        const sess = {
          ws: ws, mac: mac, sid: sid, opened: false, opening: true,
          openAt: now, upBuf: early, host: host, port: port,
          lastUpAt: 0, kaTimer: null, connectPkt: null,
          outQ: [], prioQ: [],
          _regPriorityDone: false, _subPriorityDone: false,
          _resyncing: false, _resyncGotConnack: false, _lastResyncAt: 0
        };
        tcpSessions.set(k, sess);
        if (early.length) {
          log("MQTT UP early attach " + early.length + "B mac=" + mac8(mac), "verbose");
          let scan = early;
          while (scan.length >= 2) {
            if (!mqttFrameStartOk(scan, 0)) break;
            const rl = mqttRemainLen(scan, 0);
            if (!rl) break;
            const total = 1 + rl.size + rl.value;
            if (total < 2 || scan.length < total) break;
            mqttCacheUpPkt(sess, scan.subarray(0, total));
            scan = scan.subarray(total);
          }
        }
        ws.onopen = () => {
          if (tcpSessions.get(k) !== sess) return;
          tcpRecentClose.delete(String(mac || ""));
          bindMqttLiveHandlers(sess, k);
          sess.opening = false;
          sess.opened = true;
          sess.lastUpAt = Date.now();
          sess._frameDirty = false;
          sess.outQ = [];
          sess.prioQ = [];
          sess._regPriorityDone = false;
          sess._subPriorityDone = false;
          sess._sendTimes = [];
          log("MQTT ok open sid=" + sid + " mac=" + mac8(mac), "ok");
          /* 真机 RF 易丢单次 A|0：开链后短重试，直到看到 CONNECT 上行 */
          scheduleMqttA0(sess, k);
          mqttSendUpPkts(sess, ws, mac);
        };
        ws.onerror = () => {
          if (tcpSessions.get(k) === sess) {
            log("MQTT fail ws sid=" + sid + " mac=" + mac8(mac), "err");
          }
        };
        ws.onclose = (ev) => {
          const cur = tcpSessions.get(k);
          if (cur !== sess) {
            log("MQTT close ignored sid=" + sid + " mac=" + mac8(mac), "verbose");
            return;
          }
          /* Pre-open failure — live handlers not bound yet. */
          if (!sess.opened) {
            tcpSessions.delete(k);
            const code = (ev && ev.code) || 0;
            log("MQTT fail open code=" + code + " sid=" + sid + " mac=" + mac8(mac), "err");
            sendDownTcp("T|" + mac + "|" + sid + "|A|E|ws_fail").catch(() => {});
          }
          /* After open, bindMqttLiveHandlers owns onclose (peer close → C|). */
        };
        /* 本地假 WS：绑完 handler 立刻 open，避免 setTimeout 与赋值时序吞掉 onopen */
        if (typeof ws._openLocal === "function") {
          try { ws._openLocal(); } catch (_) {}
        }
      }
    
      function appendTcpUpBytes(mac, sid, u8) {
        if (!u8 || !u8.length) return;
        const found = findTcpSession(mac, sid);
        const s = found.s;
        if (!s) {
          /*
           * Multi-peer: CONNECT D often races ahead of O/sess. Buffer it — do NOT
           * force C| (that was mixiot OSError 104 / ECONNRESET on read CONNACK).
           */
          stashEarlyD(mac, sid, u8);
          return;
        }
        const now = Date.now();
        if (!s.upBuf) s.upBuf = new Uint8Array(0);
        let buf = s.upBuf;
        /*
         * 禁止「800ms 内 lastUp 相同就丢」：同 topic 连续 PUBLISH 首片常同 32B，
         * 误杀会导致 desync → 云端稀疏上报。
         * 规则：
         * 1) 组装中：仅去 upBuf 尾部真重传
         * 2) 空闲：整包抽走后短时忽略「已完成包的首片」迟重传（按完成时刻，不按开始时刻）
         * 3) 半包过久且新片像新 MQTT 头：丢弃半包再收，避免粘脏
         */
        /*
         * 同 topic 时「头+topic」32B 每包相同：半包等待中若再来相同 32B，
         * 只当重传忽略，不要当「新头」清空；真正新值靠随后的数字 payload 片完成。
         */
        if (buf.length > 0 && buf.length === u8.length && s.lastUpAt &&
            (now - s.lastUpAt) < 1500 && mqttSameBytes(buf, u8) &&
            mqttCredibleIncompleteAt(buf, 0)) {
          log("MQTT UP skip dup half " + u8.length + "B mac=" + mac8(mac), "verbose");
          return;
        }
        if (buf.length > u8.length && s.lastUpAt && (now - s.lastUpAt) < 800) {
          const tail = buf.subarray(buf.length - u8.length);
          if (mqttSameBytes(tail, u8)) {
            log("MQTT UP skip dup tail " + u8.length + "B mac=" + mac8(mac), "verbose");
            return;
          }
        }
        /*
         * RF：PUBLISH = 32B(头+topic) + 1~3B(数字 payload)，且 payload 片可能先到。
         * 数字短片先暂存；头片到达后按 need 拼上。
         */
        if (buf.length === 0 && mqttDigitPayloadFrag(u8)) {
          s._pendingDigitTail = Uint8Array.from(u8);
          s._pendingDigitAt = now;
          log("MQTT UP hold digit frag " + u8.length + "B mac=" + mac8(mac), "verbose");
          return;
        }
        if (buf.length > 0 && mqttWeakPublishPrefix(buf)) {
          log("MQTT UP drop weak stub " + buf.length + "B mac=" + mac8(mac), "warn");
          s.upBuf = new Uint8Array(0);
          buf = s.upBuf;
        } else if (buf.length > 0 && mqttCredibleIncompleteAt(buf, 0)) {
          const need = mqttPublishNeedLen(buf);
          const miss = need > buf.length ? need - buf.length : 0;
          /* 数字续片：正好补齐半包 */
          if (miss > 0 && mqttDigitPayloadFrag(u8) && u8.length === miss) {
            /* fall through to merge */
          } else if (mqttLooksLikePublishAt(u8, 0) || mqttCompletePublishAt(u8, 0)) {
            /* 仅当新片是「另一完整/可信头」且不是与半包相同的 32B 重传 */
            if (!(u8.length === buf.length && mqttSameBytes(buf, u8))) {
              log("MQTT UP abandon half " + buf.length + "B (new header " +
                  u8.length + "B) mac=" + mac8(mac), "warn");
              s.upBuf = new Uint8Array(0);
              buf = s.upBuf;
            } else {
              return;
            }
          } else {
            const waited = s._bufStartAt ? (now - s._bufStartAt) : 0;
            if (waited > 1500) {
              log("MQTT UP clear stale half " + buf.length + "B mac=" + mac8(mac), "warn");
              s.upBuf = new Uint8Array(0);
              buf = s.upBuf;
            }
          }
        } else if (buf.length > 0 && !mqttCredibleIncompleteAt(buf, 0) &&
            !mqttFrameStartOk(buf, 0) && !mqttDigitPayloadFrag(buf)) {
          log("MQTT UP drop junk stub " + buf.length + "B head=0x" +
              (buf[0] & 0xff).toString(16) + " mac=" + mac8(mac), "warn");
          s.upBuf = new Uint8Array(0);
          buf = s.upBuf;
        } else if (buf.length > 0 && s.lastUpAt && (now - s.lastUpAt) > 2000) {
          log("MQTT UP clear idle incomplete " + buf.length + "B mac=" + mac8(mac), "warn");
          s.upBuf = new Uint8Array(0);
          buf = s.upBuf;
        }
        if (buf.length === 0 && s._lastDonePkt && s._lastDoneAt &&
            (now - s._lastDoneAt) < 400 && u8.length === s._lastDonePkt.length &&
            mqttSameBytes(s._lastDonePkt, u8)) {
          log("MQTT UP skip dup done-pkt " + u8.length + "B mac=" + mac8(mac), "verbose");
          return;
        }
        if (buf.length === 0) {
          if (mqttCompletePublishAt(u8, 0) || mqttCredibleIncompleteAt(u8, 0) ||
              mqttFrameStartOk(u8, 0)) {
            /* keep header/incomplete */
          } else if (mqttDigitPayloadFrag(u8)) {
            s._pendingDigitTail = Uint8Array.from(u8);
            s._pendingDigitAt = now;
            log("MQTT UP hold digit frag " + u8.length + "B mac=" + mac8(mac), "verbose");
            return;
          } else {
            const nxt = u8.length > 1 ? mqttResyncOffset(u8, 1) : -1;
            if (nxt > 0 && (mqttCompletePublishAt(u8, nxt) ||
                mqttCredibleIncompleteAt(u8, nxt))) {
              log("MQTT UP resync stray skip " + nxt + "B keep " + (u8.length - nxt) +
                  "B mac=" + mac8(mac), "warn");
              u8 = u8.subarray(nxt);
            } else {
              log("MQTT UP drop stray head=0x" + (u8[0] & 0xff).toString(16) +
                  " " + u8.length + "B mac=" + mac8(mac), "warn");
              return;
            }
          }
        }
        /* 头片到达：若有先到的数字 payload，按缺口拼接 */
        if (buf.length === 0 && mqttCredibleIncompleteAt(u8, 0) &&
            s._pendingDigitTail && s._pendingDigitAt &&
            (now - s._pendingDigitAt) < 800) {
          const need = mqttPublishNeedLen(u8);
          const miss = need > u8.length ? need - u8.length : 0;
          if (miss > 0 && s._pendingDigitTail.length === miss) {
            const glued = new Uint8Array(u8.length + s._pendingDigitTail.length);
            glued.set(u8, 0);
            glued.set(s._pendingDigitTail, u8.length);
            log("MQTT UP glue digit " + s._pendingDigitTail.length + "B + hdr " +
                u8.length + "B mac=" + mac8(mac), "ok");
            u8 = glued;
            s._pendingDigitTail = null;
          }
        }
        if (buf.length === 0) s._bufStartAt = now;
        s.lastUp = Uint8Array.from(u8);
        s.lastUpAt = now;
        const merged = new Uint8Array(buf.length + u8.length);
        merged.set(buf, 0);
        merged.set(u8, buf.length);
        s.upBuf = merged;
        log("MQTT UP +" + u8.length + "B buf=" + s.upBuf.length +
            " mac=" + mac8(mac), "verbose");
        if (!s.opened || !s.ws || s.ws.readyState !== 1) {
          return;
        }
        mqttSendUpPkts(s);
      }

      async function handleTcpUpD(mac, sid, hex) {
        const u8 = hexToBytes(hex);
        if (!u8.length) {
          log("MQTT UP empty sid=" + sid + " mac=" + mac8(mac), "warn");
          return;
        }
        appendTcpUpBytes(mac, sid, u8);
      }

      /* 仿真直通：二进制上行，跳过 hex 编解码与 96B 分片 */
      function injectUplinkBinary(mac, sid, bytes) {
        const m = normMac12(mac);
        if (m.length !== 12) return;
        if (releasedSimMacs.has(m) && !virtualPeers.has(m)) return;
        const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
        if (!u8.length) return;
        touchNode(m, "rx", "V");
        stats.up += 1;
        renderStats();
        appendTcpUpBytes(m, sid, u8);
      }
    
      function handleTcpUpC(mac, sid) {
        const found = findTcpSession(mac, sid);
        const k = found.k;
        tcpOrphans.delete(k);
        tcpOrphans.delete(tcpKey(mac, sid));
        log("MQTT C sid=" + sid + " mac=" + mac8(mac), "verbose");
        closeTcpSession(k, { sendClose: false, orphanIfOpen: false });
      }
    
      let dlQuiet = false;
      let dlWaiters = [];
      const dlRecent = {};
      let mWaiters = [];
      const mRecent = {}; /* mac|sid -> missHex */
      let dlQueue = [];
      let dlActive = false;
      let lastDlMac = "";
      let dlStickyMac = ""; /* finish H->R->Z for one MAC before switching */
      const macBusy = new Set();
      let fetchInflight = 0;
      const MAX_FETCH = 1; /* one PC fetch at a time; RF may pipeline another uplink */
      const MAX_DL_JOBS = 12;
      /* MQTT 下行待发计数；HTTP R 突发间置位，让同 MAC 的 CONNACK/业务 D 插入 */
      let mqttDlPending = 0;
      let mqttDlYield = false;
      /* USB 写出：优先级 + 按 MAC 轮转，避免单机 HTTP 饿死另一台 MQTT */
      let usbFairQ = [];
      let usbFairPumping = false;
      let usbFairLastMac = "";
    
      function notifyDl(body) {
        const parts = String(body).split("|");
        const kind = parts[0] || "";
        const op = parts[1] || "";
        const ok = parts.indexOf("ok") >= 0;
        const mac = (parts.length >= 4 && parts[2] && parts[2].length >= 12) ? parts[2] : "";
        dlRecent[kind + "|" + op] = { ok, t: Date.now(), mac };
        if (mac) dlRecent[kind + "|" + op + "|" + mac] = { ok, t: Date.now(), mac };
        for (const w of dlWaiters.slice()) {
          if (w.kind === kind && w.op === op) {
            if (!w.mac || !mac || w.mac === mac) w.resolve(ok);
          }
        }
      }
    
      function notifyM(mac, sid, hexBits) {
        const k = String(mac || "") + "|" + String(sid || "");
        mRecent[k] = { hex: String(hexBits || ""), t: Date.now() };
        for (const w of mWaiters.slice()) {
          if ((!w.mac || w.mac === mac) && (!w.sid || w.sid === sid)) {
            w.resolve(mRecent[k].hex);
          }
        }
      }

      function waitM(ms, mac, sid) {
        const k = String(mac || "") + "|" + String(sid || "");
        const hit = mRecent[k];
        if (hit && Date.now() - hit.t < 10000) {
          delete mRecent[k];
          return Promise.resolve(hit.hex);
        }
        return new Promise((resolve, reject) => {
          const w = { mac: mac || "", sid: sid || "", resolve: null };
          const timer = setTimeout(() => {
            mWaiters = mWaiters.filter((x) => x !== w);
            reject(new Error("timeout wait M"));
          }, ms);
          w.resolve = (hex) => {
            clearTimeout(timer);
            mWaiters = mWaiters.filter((x) => x !== w);
            delete mRecent[k];
            resolve(hex);
          };
          mWaiters.push(w);
        });
      }

      function missSlotsFromHex(hex, nChunks) {
        const u8 = hexToBytes(hex);
        const offs = [];
        for (let i = 0; i < nChunks; i++) {
          const byte = u8[i >> 3] || 0;
          if (byte & (1 << (i & 7))) {
            offs.push(i * CHUNK);
          }
        }
        return offs;
      }

      function waitDl(kind, op, ms, mac) {
        const k = mac ? (kind + "|" + op + "|" + mac) : (kind + "|" + op);
        const hit = dlRecent[k] || dlRecent[kind + "|" + op];
        if (hit && Date.now() - hit.t < 5000 && (!mac || !hit.mac || hit.mac === mac)) {
          delete dlRecent[k];
          delete dlRecent[kind + "|" + op];
          return Promise.resolve(hit.ok);
        }
        return new Promise((resolve, reject) => {
          const w = { kind, op, mac: mac || "", resolve: null };
          const timer = setTimeout(() => {
            dlWaiters = dlWaiters.filter((x) => x !== w);
            reject(new Error("timeout wait " + k));
          }, ms);
          w.resolve = (ok) => {
            clearTimeout(timer);
            dlWaiters = dlWaiters.filter((x) => x !== w);
            delete dlRecent[k];
            delete dlRecent[kind + "|" + op];
            resolve(ok);
          };
          dlWaiters.push(w);
        });
      }
    
      function usbFairPickIndex() {
        if (!usbFairQ.length) return -1;
        let best = 0;
        for (let i = 1; i < usbFairQ.length; i++) {
          const a = usbFairQ[i];
          const b = usbFairQ[best];
          if (a.prio !== b.prio) {
            if (a.prio > b.prio) best = i;
            continue;
          }
          /* 同优先级：尽量换 MAC，避免一台连写饿死另一台 */
          if (usbFairLastMac && a.mac && a.mac !== usbFairLastMac &&
              b.mac === usbFairLastMac) {
            best = i;
          }
        }
        return best;
      }

      function pumpUsbFair() {
        if (usbFairPumping) return;
        usbFairPumping = true;
        (async function () {
          try {
            while (usbFairQ.length) {
              const idx = usbFairPickIndex();
              if (idx < 0) break;
              const job = usbFairQ.splice(idx, 1)[0];
              try {
                await job.run();
                if (job.mac) usbFairLastMac = job.mac;
                job.resolve();
              } catch (e) {
                try { job.reject(e); } catch (_eRj) { /* ignore */ }
              }
            }
          } finally {
            usbFairPumping = false;
            if (usbFairQ.length) pumpUsbFair();
          }
        })();
      }

      function usbWriteLine(text, opts) {
        opts = opts || {};
        const mac = normMac12(opts.mac || "");
        const prio = Number(opts.prio) || 0;
        return new Promise(function (resolve, reject) {
          usbFairQ.push({
            mac: mac,
            prio: prio,
            resolve: resolve,
            reject: reject,
            run: async function () {
              if (!device || !epOut) throw new Error("no device");
              let body = String(text);
              if (!body.endsWith("\n")) body += "\n";
              const data = new TextEncoder().encode(body);
              await device.transferOut(epOut.endpointNumber, data);
              stats.down += 1;
              renderStats();
            }
          });
          pumpUsbFair();
        });
      }

      function sendDownTcpPrio(body) {
        const op = String(body || "").split("|")[3] || "";
        if (op === "A" || op === "C" || op === "Y") return 8; /* 开链/关链/NTP */
        if (op === "D") return 5; /* 默认 MQTT D；控制包由 tcpDownD 显式抬到 10 */
        if (op === "H" || op === "R" || op === "Z") return 1; /* HTTP 低于 MQTT */
        return 2;
      }
    
      async function sendDownTcp(body, opts) {
        opts = opts || {};
        const mac = normMac12(String(body).split("|")[1] || "");
        const vp = mac ? virtualPeers.get(mac) : null;
        /* 已 release 的仿真 MAC：不再 touch，避免停止后终端复活 */
        if (!(releasedSimMacs.has(mac) && !vp)) {
          touchNode(mac, "tx");
        }
        log("TX " + body.slice(0, 48), "verbose");
        if (vp && typeof vp.onDownlink === "function") {
          try { vp.onDownlink(String(body)); } catch (_eVp) { /* ignore */ }
          stats.down += 1;
          renderStats();
          return;
        }
        if (releasedSimMacs.has(mac) && !(device && epOut)) {
          return;
        }
        const prio = opts.prio != null ? Number(opts.prio) : sendDownTcpPrio(body);
        await usbWriteLine(HOST + body, { mac: mac, prio: prio });
      }
    
      /* socket.ntp(): reply with this PC's local clock (not UDP NTP). */
      async function handleNtp(mac, sid) {
        const d = new Date();
        const y = d.getFullYear();
        const mo = d.getMonth() + 1;
        const day = d.getDate();
        const h = d.getHours();
        const mi = d.getMinutes();
        const s = d.getSeconds();
        const line = "T|" + mac + "|" + (sid || "00") + "|Y|" +
          y + "|" + mo + "|" + day + "|" + h + "|" + mi + "|" + s;
        log("NTP " + mac + " " + y + "-" + mo + "-" + day +
            " " + h + ":" + mi + ":" + s);
        touchNode(mac, "tx");
        await sendDownTcp(line);
      }
    
      function sleep(ms) {
        return new Promise((r) => setTimeout(r, ms));
      }
    
      function pickDlJob() {
        if (!dlQueue.length) return null;
        /*
         * Never interleave two peers' R streams. Stick to one MAC until H->R->Z.
         * When starting a new job: oldest queuedAt first (who finished fetch /
         * errored first) - stops later uploads starving earlier H/Z.
         */
        if (dlStickyMac) {
          const i = dlQueue.findIndex((j) => j.mac === dlStickyMac);
          if (i >= 0) return dlQueue.splice(i, 1)[0];
          dlStickyMac = "";
        }
        let best = 0;
        for (let i = 1; i < dlQueue.length; i++) {
          const a = dlQueue[i].queuedAt || dlQueue[i].t0 || 0;
          const b = dlQueue[best].queuedAt || dlQueue[best].t0 || 0;
          if (a && (!b || a < b)) best = i;
        }
        const j = dlQueue.splice(best, 1)[0];
        dlStickyMac = (j && j.mac) || "";
        return j;
      }
    
      function releaseMac(mac) {
        if (mac) macBusy.delete(mac);
        renderNodes();
      }
    
      function enqueueDl(job) {
        if (!job.phase) {
          job.phase = job.errMsg ? "E" : "H";
          job.off = 0;
          job.nR = 0;
          job.zArmed = false;
          job.queuedAt = Date.now();
        }
        if (dlQueue.length >= MAX_DL_JOBS && !job.errMsg) {
          job.errMsg = "queue_full";
          job.phase = "E";
          job.buf = null;
        }
        dlQueue.push(job);
        renderStats();
        pumpDlQueue();
      }
    
      async function runDlStep(job) {
        const mac = job.mac;
        const sid = job.sid;
        const t0 = job.t0 || Date.now();
        /* Others may wait in queue, but we still finish this stream atomically. */
        /* 8ms was tight on half-duplex: last R often lost -> terminal short_body (e.g. 384/460).
         * 18ms still dropped the last 80B of 8KB pages (8168/8192). */
        const rGap = 24;
    
        if (job.phase === "E") {
          await sendDownTcp("T|" + mac + "|" + sid + "|H|E|" + job.errMsg);
          stats.httpFail += 1;
          log("HTTP fail " + job.errMsg + " mac=" + String(mac).slice(0, 8), "err");
          toast("HTTP " + job.errMsg, "err");
          renderStats();
          /* Must send Z: hub http_hold clears on Z (and H|E). Skipping Z left the
           * peer un-polled for up to ~90s -> qack timeout / one node stuck. */
          try {
            await sendDownTcp("T|" + mac + "|" + sid + "|Z|");
          } catch (_) {}
          if (!job.holdBusy) releaseMac(mac);
          return true;
        }
    
        if (job.phase === "H") {
          delete dlRecent["GOT|H"];
          delete dlRecent["GOT|Z"];
          delete dlRecent["DL|Z"];
          if (mac) {
            delete dlRecent["GOT|H|" + mac];
            delete dlRecent["DL|Z|" + mac];
          }
          const blen = job.buf ? job.buf.length : 0;
          await sendDownTcp("T|" + mac + "|" + sid + "|H|0|" + job.status + "|" + blen);
          await sleep(rGap);
          try {
            await sendDownTcp("T|" + mac + "|" + sid + "|H|0|" + job.status + "|" + blen);
          } catch (_) {}
          try {
            await waitDl("GOT", "H", 1200, mac);
          } catch (e) {
            log("GOT|H soft-miss " + e.message + " mac=" + String(mac).slice(0, 8), "err");
          }
          await sleep(rGap);
          job.phase = "R";
          return false;
        }
    
        if (job.phase === "R") {
          const out = job.buf || new Uint8Array(0);
          if (job.off >= out.length) {
            job.phase = "Z";
            return false;
          }
          /*
           * 同 MAC 的 H→R→Z 仍粘连；有 MQTT 待发时缩小突发并在间隙置 mqttDlYield，
           * 让 CONNACK/下行 D 插入，且不拆开单条 R 的内容。
           */
          const burst = mqttDlPending > 0 ? 1 : 3;
          for (let b = 0; b < burst && job.off < out.length; b++) {
            await sendDownTcp(
              "T|" + mac + "|" + sid + "|R|" + job.off + "|" +
                bytesToHex(out.slice(job.off, job.off + CHUNK))
            );
            job.off += CHUNK;
            job.nR += 1;
            if (job.off < out.length || mqttDlPending > 0) {
              mqttDlYield = true;
              try {
                await sleep(rGap);
              } finally {
                mqttDlYield = false;
              }
            }
          }
          return false;
        }
    
        if (job.phase === "Z") {
          const out = job.buf || new Uint8Array(0);
          if (!job.zArmed) {
            job.zArmed = true;
            /* Small JSON (seniverse / tinydb): resend the whole body. Larger pages: last 4. */
            if (out.length > 0 && job.nR > 0) {
              const nChunks = Math.ceil(out.length / CHUNK);
              const from = (nChunks <= 8 ? 0 : Math.max(0, nChunks - 4)) * CHUNK;
              for (let off = from; off < out.length; off += CHUNK) {
                await sleep(rGap);
                await sendDownTcp(
                  "T|" + mac + "|" + sid + "|R|" + off + "|" +
                    bytesToHex(out.slice(off, Math.min(off + CHUNK, out.length)))
                );
                job.nR += 1;
              }
            }
            await sleep(rGap);
          }
          delete dlRecent["GOT|Z"];
          delete dlRecent["DL|Z"];
          if (mac) {
            delete dlRecent["GOT|Z|" + mac];
            delete dlRecent["DL|Z|" + mac];
          }
          delete mRecent[mac + "|" + sid];
          await sendDownTcp("T|" + mac + "|" + sid + "|Z|");
          await sleep(rGap);
          try {
            await sendDownTcp("T|" + mac + "|" + sid + "|Z|");
          } catch (_) {}
          /* Do not wait GOT/DL here — that held macBusy and the next Q was dropped. */
          stats.httpOk += 1;
          log(
            "HTTP ok " + job.status + " " + (job.buf ? job.buf.length : 0) +
              "B Rx" + job.nR + " fetch=" + (Date.now() - t0) + "ms mac=" +
              String(mac).slice(0, 8),
            "ok"
          );
          renderStats();
          releaseMac(mac);
          return true;
        }
        return true;
      }
    
      async function pumpDlQueue() {
        if (dlActive) return;
        dlActive = true;
        dlQuiet = true;
        stopPoll();
        try {
          while (dlQueue.length) {
            const now = Date.now();
            for (let i = dlQueue.length - 1; i >= 0; i--) {
              const j = dlQueue[i];
              if (j.phase !== "E" && j.queuedAt && now - j.queuedAt > 35000) {
                j.errMsg = "peer_wait";
                j.phase = "E";
                j.buf = null;
              }
            }
            const job = pickDlJob();
            if (!job) break;
            if (job.mac) lastDlMac = job.mac;
            let done = false;
            try {
              done = await runDlStep(job);
            } catch (e) {
              stats.httpFail += 1;
              const msg = String(e.message || e).replace(/\|/g, "/").slice(0, 80);
              try {
                await sendDownTcp("T|" + job.mac + "|" + job.sid + "|H|E|" + msg);
              } catch (_) {}
              try {
                await sendDownTcp("T|" + job.mac + "|" + job.sid + "|Z|");
              } catch (_) {}
              log("HTTP fail " + e, "err");
              toast(String(e.message || e).slice(0, 60), "err");
              renderStats();
              releaseMac(job.mac);
              done = true;
            }
            if (!done) {
              dlQueue.unshift(job); /* front: sticky continues next iteration */
            } else {
              dlStickyMac = "";
            }
            renderStats();
          }
        } finally {
          dlActive = false;
          dlQuiet = false;
          dlStickyMac = "";
          startPoll();
        }
        if (dlQueue.length) pumpDlQueue();
      }
    
      async function readLoop() {
        reading = true;
        const dec = new TextDecoder();
        while (device && reading) {
          try {
            const r = await device.transferIn(epIn.endpointNumber, 64);
            if (r.status === "babble") continue;
            if (!r.data || r.data.byteLength === 0) continue;
            rxBuf += dec.decode(r.data, { stream: true });
            for (;;) {
              const n = rxBuf.indexOf("\n");
              if (n < 0) break;
              let line = rxBuf.slice(0, n);
              rxBuf = rxBuf.slice(n + 1);
              if (line.endsWith("\r")) line = line.slice(0, -1);
              onLine(line.trim());
            }
          } catch (e) {
            if (reading) log(UI.readBreak + e, "err");
            break;
          }
        }
        reading = false;
      }
    
      function onLine(line) {
        if (!line) return;
        if (!line.startsWith(MAGIC)) {
          log("RAW " + line.slice(0, 80), "verbose");
          return;
        }
        stats.up += 1;
        renderStats();
        const body = line.slice(MAGIC.length);
        if (body === ".") return;
        if (body.startsWith("B|")) {
          const p = body.split("|");
          const mac = parseHubMacField(p[1]);
          /* 真机首次有效 MAC 后锁定；错包不再改字 */
          if (mac) setHubMacDisp(mac, { force: true, lock: true });
          /* 固件编译日期：B|mac|ch|pwr|YYYY-MM-DD */
          if (p.length >= 5) setFwDateDisp(p[4]);
          /* 信道/功率：永不被 B| 改写（只信界面下拉 +「应用」） */
          startPoll();
          return;
        }
        if (body.startsWith("N|")) {
          const list = (body.slice(2).split("|")[0] || "").split(",").filter(Boolean)
            .map((m) => m.toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12))
            .filter((m) => m.length === 12 && m !== SIM_HUB_MAC_DISP);
          /*
           * Hub peer table is authoritative while listed. If briefly empty, keep UI peer
           * for OFFLINE_MS after last MQTT/HTTP (commAt) or last hub sighting (aliveAt).
           * Do not refresh keep clock on X|POLL|…|0 (poll miss) — that caused ghosts.
           */
          syncNodeListFromHub(list);
          renderNodes();
          return;
        }
        if (body === "X|READY" || body.startsWith("X|READY")) {
          log(UI.ready, "ok");
          return;
        }
        if (body.startsWith("X|HC|")) return;
        if (body.startsWith("X|ASK|")) {
          /* Hub is querying this MAC — yellow "?" only during ask window. */
          const p = body.split("|");
          const mac = (p[2] || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12);
          if (mac.length === 12) touchNode(mac, "ask");
          return;
        }
        if (body.startsWith("X|POLL|")) {
          /* X|POLL|<mac>|<1|0|->  hub poll result: node icon only, no log */
          const p = body.split("|");
          const mac = (p[2] || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 12);
          const ans = p[3] || "-";
          if (mac.length === 12) {
            let st = termTouch.get(mac);
            if (!st) {
              st = { at: 0, aliveAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "", pollIcon: "?", pollWant: false };
              termTouch.set(mac, st);
            }
            st.askUntil = 0; /* answer/miss → clear yellow ask plate */
            if (ans === "1") {
              /* N|1: brief green √ pulse, then back to silent "?" */
              st.pollWant = true;
              st.pollIcon = "\u221a";
              st.aliveAt = Date.now();
              touchNode(mac, "rx", "want");
              touchNode(mac, "poll", "poll");
            } else if (ans === "0") {
              /* N|0: silent "?" — do not touch aliveAt (would fake 60s keep). */
              st.pollWant = false;
              st.pollUntil = 0;
              st.pollIcon = "?";
              renderNodes();
            } else {
              /* miss: silent "?" */
              st.pollWant = false;
              st.pollUntil = 0;
              st.pollIcon = "?";
              renderNodes();
            }
          }
          return;
        }
        if (body.startsWith("X|GOT|") || body.startsWith("X|DL|")) {
          const rest = body.slice(2);
          log("RF " + rest, "verbose");
          notifyDl(rest);
          return;
        }
        if (body.startsWith("T|")) {
          processTerminalUp(body);
          return;
        }
        log("UP " + body.slice(0, 120), "verbose");
      }

      function processTerminalUp(body) {
        const tp = String(body || "").split("|");
        const op = tp[3] || "";
        const macUp = normMac12(tp[1] || "");
        /* 仿真已停止：丢弃迟到上行，避免 MQTT 半包拼进下一轮（脏 payload 如 "0$"） */
        if (macUp.length === 12 && releasedSimMacs.has(macUp) && !virtualPeers.has(macUp)) {
          log("SIM drop late UP " + op + " mac=" + mac8(macUp), "verbose");
          return;
        }
        const via = op === "P" ? "P" : (op === "Q" ? "Q" : (op === "O" || op === "D" ? op : (op === "Y" ? "Y" : "")));
        touchNode(tp[1], "rx", via || "V");
        if (op === "Q") {
          handleHttpQ(tp[1], tp[2], tp.slice(4)).catch((e) => log("HTTP q " + e, "err"));
        } else if (op === "O") {
          handleTcpOpen(tp[1], tp[2], tp[4] || "", tp[5] || "1883")
            .catch((e) => log("MQTT fail O " + e + " mac=" + mac8(tp[1]), "err"));
        } else if (op === "D") {
          handleTcpUpD(tp[1], tp[2], tp[4] || "")
            .catch((e) => log("MQTT fail D " + e + " mac=" + mac8(tp[1]), "err"));
        } else if (op === "C") {
          handleTcpUpC(tp[1], tp[2]);
        } else if (op === "M") {
          notifyM(tp[1], tp[2], tp[4] || "");
        } else if (op === "Y") {
          handleNtp(tp[1], tp[2] || "00").catch((e) => log("NTP fail " + e + " mac=" + mac8(tp[1]), "err"));
        } else if (op === "P") {
          log("HB " + String(tp[1] || "").slice(0, 12) + " " + (tp[4] || "") + "s", "verbose");
        } else if (op === "N") {
          /* virtual / RF N|want — ignore for proxy */
        } else {
          log("UP " + String(body).slice(0, 100), "verbose");
        }
      }

      function injectUplink(body) {
        let b = String(body || "").trim();
        if (!b) return;
        if (b.startsWith(MAGIC)) b = b.slice(MAGIC.length);
        stats.up += 1;
        renderStats();
        if (b.startsWith("T|")) processTerminalUp(b);
        else log("SIM UP " + b.slice(0, 100), "verbose");
      }
    
      async function handleHttpQ(mac, sid, args) {
        const k = key(mac, sid);
        const sub = args[0] || "";
        const now = Date.now();
        for (const [kk, st] of httpBuf) {
          if (now - st.t > HTTP_BUF_STALE_MS) httpBuf.delete(kk);
        }
    
        function ensureSt() {
          let st = httpBuf.get(k);
          if (!st) {
            st = { slots: {}, n: 0, t: now, bytes: 0 };
            httpBuf.set(k, st);
          }
          st.t = now;
          return st;
        }
    
        function putSlot(st, i, u8, n) {
          if (!u8 || !u8.length) return;
          if (n > 0) st.n = n;
          /* Dedup: keep first (or longer) copy of each index. */
          const prev = st.slots[i];
          if (!prev || u8.length >= prev.length) st.slots[i] = u8;
        }
    
        function assemble(st) {
          const idxs = Object.keys(st.slots).map((x) => parseInt(x, 10)).sort((a, b) => a - b);
          if (!idxs.length) return new Uint8Array(0);
          let total = 0;
          for (const i of idxs) total += st.slots[i].length;
          const u8 = new Uint8Array(total);
          let off = 0;
          for (const i of idxs) {
            u8.set(st.slots[i], off);
            off += st.slots[i].length;
          }
          return u8;
        }
    
        function isComplete(st, needN, needBytes) {
          const u8 = assemble(st);
          if (needBytes > 0 && u8.length >= needBytes) return true;
          if (needN > 0) {
            for (let i = 0; i < needN; i++) {
              if (!st.slots[i]) return false;
            }
            return true;
          }
          return u8.length >= 8;
        }
    
        if (sub === "*") {
          const u8 = hexToBytes(args[1] || "");
          if (!u8.length) return;
          const st = ensureSt();
          putSlot(st, 0, u8, 1);
          return;
        }
        if (sub === ">") {
          let i = 0, n = 0, hex = "";
          if (args.length >= 4 && /^\d+$/.test(args[1]) && /^\d+$/.test(args[2])) {
            i = parseInt(args[1], 10) || 0;
            n = parseInt(args[2], 10) || 0;
            hex = args[3] || "";
          } else {
            /* legacy Q|>|<hex> */
            hex = args[1] || "";
            const st0 = ensureSt();
            const next = Object.keys(st0.slots).length;
            putSlot(st0, next, hexToBytes(hex), 0);
            return;
          }
          putSlot(ensureSt(), i, hexToBytes(hex), n);
          return;
        }
        if (sub !== "!") return;
    
        const needN = parseInt(args[1] || "0", 10) || 0;
        const needBytes = parseInt(args[2] || "0", 10) || 0;
        let st = httpBuf.get(k);
        /* Late RF/USB chunks: wait before incomplete_q (multi-terminal pipeline). */
        for (let w = 0; w < 20; w++) {
          st = httpBuf.get(k);
          if (st && isComplete(st, needN, needBytes)) break;
          await sleep(100);
        }
        st = httpBuf.get(k);
        if (st && !isComplete(st, needN, needBytes) && Object.keys(st.slots || {}).length > 0) {
          /* Partial present - one more second for late Q|> on USB. */
          for (let w = 0; w < 10; w++) {
            st = httpBuf.get(k);
            if (st && isComplete(st, needN, needBytes)) break;
            await sleep(100);
          }
          st = httpBuf.get(k);
        }
        /* Previous job may still hold macBusy; wait — do not drop this Q. */
        for (let w = 0; w < 40; w++) {
          if (!macBusy.has(mac) && !dlQueue.some((j) => j.mac === mac)) break;
          await sleep(50);
        }
        if (macBusy.has(mac) || dlQueue.some((j) => j.mac === mac)) {
          enqueueDl({ mac, sid, t0: Date.now(), errMsg: "busy" });
          httpBuf.delete(k);
          return;
        }
        httpBuf.delete(k);
        const partsMap = (st && st.slots) ? st.slots : {};
        const partCount = Object.keys(partsMap).length;
        if (fetchInflight >= MAX_FETCH) {
          enqueueDl({ mac, sid, t0: Date.now(), errMsg: "busy", holdBusy: true });
          return;
        }
    
        if (!st || !isComplete(st, needN, needBytes)) {
          const got = st ? assemble(st).length : 0;
          const lastOk = recentQCommit.get(k) || 0;
          /* Dup Q|! after buffer already consumed (missed K -> terminal re-sends !). */
          if (partCount === 0 && lastOk && (Date.now() - lastOk) < 8000) {
            log("HTTP ignore dup empty Q|! mac=" + String(mac).slice(0, 8), "verbose");
            return;
          }
          log("HTTP incomplete_q mac=" + String(mac).slice(0, 8) +
              " parts=" + partCount + "/" + (needN || "?") +
              " bytes=" + got + "/" + (needBytes || "?"), "err");
          enqueueDl({ mac, sid, t0: Date.now(), errMsg: "incomplete_q" });
          return;
        }
        recentQCommit.set(k, Date.now());
        let u8 = assemble(st);
        if (needBytes > 0 && u8.length > needBytes) u8 = u8.slice(0, needBytes);
    
        let text;
        try { text = new TextDecoder().decode(u8); }
        catch (_) {
          enqueueDl({ mac, sid, t0: Date.now(), errMsg: "bad_request" });
          return;
        }
        const sep = text.indexOf("\n\n");
        const head = sep < 0 ? text : text.slice(0, sep);
        const reqBody = sep < 0 ? "" : text.slice(sep + 2);
        const lines = head.split("\n");
        let method = (lines[0] || "GET").trim().toUpperCase();
        let url = (lines[1] || "").trim();
        if (!url || url.indexOf("://") < 0) {
          log("HTTP empty_url parts=" + partCount + " head=" +
              head.slice(0, 48).replace(/\n/g, "/"), "err");
          enqueueDl({ mac, sid, t0: Date.now(), errMsg: "empty_url" });
          return;
        }
        if (/^http:\/\//i.test(url)) url = "https://" + url.slice(7);
        const writeMethod = method === "POST" || method === "PUT" || method === "PATCH";
    
        log("HTTP " + mac + " " + method + " " + url.slice(0, 72) +
            (reqBody ? " body=" + reqBody.length : "") +
            " parts=" + partCount);
        const t0 = Date.now();
        markRequest(mac, "HTTP");
        macBusy.add(mac);
        renderNodes();
        fetchInflight += 1;
        renderStats();
        const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
        const fetchMs = 12000;
        let to = null;
        if (ac) {
          to = setTimeout(() => {
            try { ac.abort(); } catch (_) {}
          }, fetchMs);
        }
        try {
          /* credentials omit: mixio.mixly.cn sends Set-Cookie + ACAO *;
           * a credentialed fetch then fails with TypeError "Failed to fetch".
           * No extra headers on GET (preflight hangs Mixly tinydb POST). */
          const fo = {
            method: writeMethod ? method : "GET",
            mode: "cors",
            credentials: "omit",
            cache: "no-store",
            redirect: "follow",
            signal: ac ? ac.signal : undefined
          };
          if (writeMethod && reqBody) {
            fo.body = reqBody;
            fo.headers = { "Content-Type": "application/x-www-form-urlencoded" };
          }
          let buf;
          let status;
          if (isMixioLocalHttpUrl(url)) {
            /* Webpage MixIO (MixioHttpRouter), not DNS / mixio.mixly.cn. */
            const mx = await dispatchMixioHttp(url, fo);
            status = mx.status;
            buf = mx.buf;
            log("HTTP mixio.local " + UI.mixioLocalHub + " " + method + " status=" + status, "ok");
          } else {
            /* Cloud TinyWebDB etc.: Mixly iframe patches fetch for mixio.local;
             * must hit the real host like standalone index(1).html. */
            const doFetch = (typeof global.__mixlyOrigFetch === "function")
              ? global.__mixlyOrigFetch
              : fetch;
            const resp = await doFetch(url, fo);
            status = resp.status;
            buf = new Uint8Array(await resp.arrayBuffer());
          }
          const out = buf.length > HTTP_MAX_DL ? buf.slice(0, HTTP_MAX_DL) : buf;
          enqueueDl({ mac, sid, t0, status: status, buf: out });
        } catch (e) {
          const raw = String((e && e.name === "AbortError") ? "pc_timeout" : (e.message || e));
          const msg = raw.replace(/\|/g, "/").slice(0, 80);
          /* Always enqueue H|E so hub clears http_hold promptly. */
          enqueueDl({ mac, sid, t0, errMsg: msg });
        } finally {
          if (to) clearTimeout(to);
          fetchInflight -= 1;
          renderStats();
        }
      }
    
      function findWebUsbInterface(dev) {
        for (const cfg of dev.configurations) {
          for (const i of cfg.interfaces) {
            for (const alt of i.alternates) {
              if (alt.interfaceClass === 0xff && alt.endpoints.length >= 2) {
                let inn = null, out = null;
                for (const ep of alt.endpoints) {
                  if (ep.type === "bulk" && ep.direction === "in") inn = ep;
                  if (ep.type === "bulk" && ep.direction === "out") out = ep;
                }
                if (inn && out) {
                  return { configuration: cfg, iface: i, alt, epIn: inn, epOut: out };
                }
              }
            }
          }
        }
        return null;
      }
    
      async function pollHub() {
        if (!device || !epOut || dlQuiet) return;
        try {
          await usbWriteLine(HOST + "P");
        } catch (e) {
          log("P " + e, "err");
        }
      }
    
      function startPoll() {
        stopPoll();
        pollTimer = setInterval(() => {
          if (!device) return;
          pollHub();
          renderNodes();
          renderStats();
        }, 1000);
      }
    
      function stopPoll() {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }
    
      async function openClaimedDevice(dev) {
        device = dev;
        await device.open();
        const found = findWebUsbInterface(device);
        if (!found) throw new Error(UI.noIface);
        if (device.configuration === null ||
            device.configuration.configurationValue !== found.configuration.configurationValue) {
          await device.selectConfiguration(found.configuration.configurationValue);
        }
        iface = found.iface;
        await device.claimInterface(iface.interfaceNumber);
        if (found.alt.alternateSetting !== 0) {
          await device.selectAlternateInterface(iface.interfaceNumber, found.alt.alternateSetting);
        }
        epIn = found.epIn;
        epOut = found.epOut;
        try {
          await device.clearHalt("in", epIn.endpointNumber);
          await device.clearHalt("out", epOut.endpointNumber);
        } catch (_) {}
        simHubMode = false;
        /* 等 B| 上报真 MAC；勿用默认示例 MAC 占位（会「乱动」） */
        if (!isRealHubMac(hubMac)) {
          hubMac = "";
          hubMacLocked = false;
          clearFwDateDisp();
          try {
            paintHubMacDisp();
          } catch (_eMac) { /* ignore */ }
        }
        lastHubPeers = [];
        for (const m of virtualPeers.keys()) {
          if (nodeList.indexOf(m) < 0) nodeList.push(m);
          if (!termTouch.has(m)) {
            termTouch.set(m, { at: Date.now(), aliveAt: Date.now(), commAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "V", pollIcon: "?", pollWant: false });
          }
        }
        setLink(true);
        snapRfDispFromSelects({ paint: true });
        renderNodes();
        log(UI.connected + (device.productName || "device") +
            " IF" + iface.interfaceNumber +
            " IN=0x" + (0x80 | epIn.endpointNumber).toString(16) +
            " OUT=0x" + epOut.endpointNumber.toString(16), "ok");
        toast(UI.linked, "ok");
        readLoop();
        await sleep(40);
        await pollHub();
        await sleep(80);
        await pollHub();
        startPoll();
        await sleep(60);
        /* USB 重插：清掉无 O 的 early 脏缓冲，避免旧 sid 32/34B 灌满再等 5s stall */
        try {
          tcpEarlyD.forEach(function (ev) {
            if (ev && ev.kickTimer) {
              try { clearTimeout(ev.kickTimer); } catch (_) {}
            }
          });
          tcpEarlyD.clear();
        } catch (_eEarly) { /* ignore */ }
        await flushTcpOrphans();
        return true;
      }

      async function connectAuto() {
        if (device && epOut) return true;
        if (!navigator.usb) return false;
        try {
          const list = await navigator.usb.getDevices();
          const d = (list || []).find((x) => x.vendorId === VID && x.productId === PID);
          if (!d) return false;
          return await openClaimedDevice(d);
        } catch (e) {
          log(UI.fail + e, "err");
          await disconnect();
          return false;
        }
      }

      async function connect() {
        if (!navigator.usb) {
          log(UI.noWebusb, "err");
          toast(UI.noWebusb, "err");
          return;
        }
        try {
          const picked = await navigator.usb.requestDevice({
            filters: [{ vendorId: VID, productId: PID }],
          });
          await openClaimedDevice(picked);
        } catch (e) {
          log(UI.fail + e, "err");
          toast(UI.fail + e, "err");
          await disconnect();
        }
      }
    
      async function disconnect() {
        reading = false;
        stopPoll();
        /* Notify terminals BEFORE releasing USB so MQTT does not keep a zombie socket. */
        try {
          await closeAllTcp({ sendClose: true });
        } catch (_) {
          await closeAllTcp({ sendClose: false });
        }
        try {
          if (device && iface != null) await device.releaseInterface(iface.interfaceNumber);
        } catch (_) {}
        try { if (device) await device.close(); } catch (_) {}
        device = iface = epIn = epOut = null;
        simHubMode = false;
        try { simHolders.clear(); } catch (_eH) { /* ignore */ }
        lastRfPushSig = "";
        lastRfPushAt = 0;
        hubMac = "";
        hubMacLocked = false;
        clearFwDateDisp();
        rfFormDirty = false;
        lastHubPeers = [];
        /* 仿真虚拟终端在断 USB 后仍可走本页代理 */
        const keepVirt = [...virtualPeers.keys()];
        termTouch.clear();
        nodeList = keepVirt.slice();
        for (const m of keepVirt) {
          termTouch.set(m, { at: Date.now(), aliveAt: Date.now(), commAt: 0, reqAt: 0, reqKind: "", mqttHost: "", txUntil: 0, rxUntil: 0, pollUntil: 0, askUntil: 0, pulseUntil: 0, via: "V", pollIcon: "?", pollWant: false });
        }
        if (nodeList.length) renderNodes();
        else renderEmptyNodes();
        renderStats();
        paintHubMacDisp();
        clearRfDispPlaceholders();
        setLink(false);
        log(UI.closed);
      }
    
      $("btnConnect").onclick = () => connect();
      $("btnDisconnect").onclick = () => disconnect();
      $("btnRefresh").onclick = () => pollHub();
      $("btnApplyRf").onclick = () => applyRf({ toast: true });
      $("btnClearLog").onclick = () => { logEl.value = ""; };
      $("chkLog").onchange = () => {
        $("logPanel").classList.toggle("disabled", !$("chkLog").checked);
      };
    /* disconnect listener registered below */
    
      renderStats();
      renderNodes();
    

    let usbDisconnectHandler = null;
    if (navigator.usb) {
      usbDisconnectHandler = (e) => { if (e.device === device) disconnect(); };
      navigator.usb.addEventListener("disconnect", usbDisconnectHandler);
    }

      function readySnapshot(ch, pwr, holder) {
        const linkedPhys = !!(device && epOut);
        return {
          linked: linkedPhys || !!simHubMode,
          hubMac: isRealHubMac(hubMac) ? hubMac : "",
          channel: ch,
          txpower: pwr,
          virtualOk: true,
          sim: !linkedPhys
        };
      }

      async function ensureReadyBody(opts) {
        opts = opts || {};
        const holder = String(opts.holder || opts.termMac || "*");
        /* 信道/功率：绝不被 socket.config / 仿真改写；只读当前下拉 */
        let ch = 16;
        let pwr = 4;
        try {
          ch = parseInt($("selChannel").value, 10);
          pwr = parseInt($("selPower").value, 10);
          if (Number.isNaN(ch)) ch = 16;
          if (Number.isNaN(pwr)) pwr = 4;
          hubRadio.channel = String(ch);
          hubRadio.txpower = String(pwr);
          $("dispChannel").value = String(ch);
          $("dispTxPower").value = String(pwr);
        } catch (_eSel) { /* ignore */ }
        let linked = !!(device && epOut);
        /*
         * 默认绝不 connectAuto：仿真/状态栏打开网桥不得静默占 Router。
         * 真机路由只由用户点「连接设备」，或显式 opts.autoUsb === true。
         */
        if (!linked && opts.autoUsb === true && !opts.noAutoUsb && !opts.simOnly) {
          linked = !!(await connectAuto());
        }
        if (linked) {
          /*
           * 切分双开：左右会频繁 ensureReady。
           * 本会话已成功下发过同信道功率则跳过 C|，避免 USB 堵死。
           */
          const sig = ch + "|" + pwr;
          const now = Date.now();
          const needRf = !!opts.forceRf ||
            (!opts.skipRf && (
              rfFormDirty ||
              !lastRfPushSig ||
              (sig !== lastRfPushSig && (now - lastRfPushAt) > 500) ||
              (now - lastRfPushAt) > 60000
            ));
          if (needRf) {
            /* 先占位，防止并发 ensureReady 连打 C| */
            lastRfPushSig = sig;
            lastRfPushAt = now;
            try {
              await applyRf();
              lastRfPushAt = Date.now();
            } catch (_eRf) { /* ignore */ }
          }
          simHolders.add(holder);
          return readySnapshot(ch, pwr, holder);
        }
        /* 无物理网桥：仿真本地代理；UI 标明未连路由 */
        return enterSimHubMode({ holder: holder });
      }

      async function ensureReady(opts) {
        opts = opts || {};
        const holder = String(opts.holder || opts.termMac || "*");
        if (ensureReadyGate) {
          try { await ensureReadyGate; } catch (_eWait) { /* ignore */ }
          simHolders.add(holder);
          let ch = 16;
          let pwr = 4;
          try {
            ch = parseInt($("selChannel").value, 10);
            pwr = parseInt($("selPower").value, 10);
            if (Number.isNaN(ch)) ch = 16;
            if (Number.isNaN(pwr)) pwr = 4;
          } catch (_e) { /* ignore */ }
          return readySnapshot(ch, pwr, holder);
        }
        ensureReadyGate = ensureReadyBody(opts).finally(function () {
          ensureReadyGate = null;
        });
        return ensureReadyGate;
      }

      const api = {
      async destroy() {
        try {
          for (const m of [...virtualPeers.keys()]) virtualPeers.delete(m);
        } catch (_eClr) { /* ignore */ }
        if (global.MixlyUsbBridge && global.MixlyUsbBridge._active === api) {
          global.MixlyUsbBridge._active = null;
        }
        try {
          const topWin = global.top || global;
          if (topWin && topWin.__mixvmSharedUsbBridge === api) {
            topWin.__mixvmSharedUsbBridge = null;
          }
        } catch (_eShareClr) { /* ignore */ }
        if (usbDisconnectHandler && navigator.usb) {
          navigator.usb.removeEventListener("disconnect", usbDisconnectHandler);
          usbDisconnectHandler = null;
        }
        await disconnect();
      },
      isLinked() { return !!(device && epOut) || !!simHubMode; },
      getHubMac() { return hubMac || ""; },
      getRadio() { return { channel: hubRadio.channel, txpower: hubRadio.txpower }; },
      applyLang() {
        applyUiStrings();
        try {
          if (nodeList.length) renderNodes();
          else renderEmptyNodes();
        } catch (_eRn) { /* ignore */ }
      },
      connect,
      connectAuto,
      disconnect,
      applyRf,
      injectUplink,
      injectUplinkBinary,
      enterSimHubMode,
      leaveSimHubMode,
      registerVirtualPeer(mac, hooks) {
        const m = normMac12(mac);
        if (m.length !== 12) throw new Error("virtual peer mac");
        releasedSimMacs.delete(m);
        virtualPeers.set(m, hooks || {});
        touchNode(m, "rx", "V");
        log("SIM peer " + m, "ok");
        return {
          mac: m,
          injectUplink,
          injectUplinkBinary,
          unregister() {
            releasedSimMacs.add(m);
            try { closeTcpSessionsForMac(m); } catch (_eUc) { /* ignore */ }
            virtualPeers.delete(m);
            try { termTouch.delete(m); } catch (_eUt) { /* ignore */ }
            nodeList = nodeList.filter(function (x) { return x !== m; });
            try { renderNodes(); } catch (_eUr) { /* ignore */ }
          }
        };
      },
      ensureReady
    };
    if (global.MixlyUsbBridge) global.MixlyUsbBridge._active = api;
    /* 切分：左右设计页共用顶层指针，避免各 iframe 各挂一份 Hub */
    try {
      const topWin = global.top || global;
      topWin.__mixvmSharedUsbBridge = api;
      if (typeof topWin.__mixvmSharedUsbBridgeEpoch !== "number") {
        topWin.__mixvmSharedUsbBridgeEpoch = 0;
      }
      topWin.__mixvmSharedUsbBridgeEpoch += 1;
    } catch (_eShare) { /* ignore */ }
    return api;
  }

  global.MixlyUsbBridge = {
    mount: mountUsbBridge,
    getActive: function () { return this._active || null; },
    getShared: function () {
      try {
        const topWin = global.top || global;
        const hub = topWin && topWin.__mixvmSharedUsbBridge;
        if (hub && typeof hub.injectUplink === "function") return hub;
      } catch (_e) { /* ignore */ }
      return this._active || null;
    },
    _active: null,
    /* 仅作缺省占位：仿真全 F；真机以 B| 为准 */
    DEFAULT_HUB_MAC: "ffffffffffff",
    DEFAULT_CHANNEL: 16,
    DEFAULT_TXPOWER: 4
  };
})(typeof window !== "undefined" ? window : globalThis);
