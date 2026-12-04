/**
 * 网页标签标题：产品名 + 版本号（version.json）。
 * 版本文件在站点根（与 index.html 同级），不在 mixvm/ 下。
 *
 * 冷启动时本地服务可能尚未就绪：失败不永久缓存空结果，并短重试。
 */
(function (global) {
    'use strict';

    function stripPrefix(ver, name) {
        ver = String(ver || '').trim();
        if (!ver) return '';
        var re = new RegExp('^' + String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+', 'i');
        return ver.replace(re, '');
    }

    function compose(name, ver) {
        name = String(name || '').trim() || 'Mixly';
        var s = stripPrefix(ver, name);
        if (!s) return name;
        return name + ' ' + s;
    }

    /** 规范化并去重；跳过 /mixvm/version.json（产品版本只在站点根） */
    function pushUrl(list, seen, href) {
        try {
            var abs = new URL(href, global.location && global.location.href).href;
            var path = new URL(abs).pathname.replace(/\\/g, '/');
            if (/\/mixvm\/version\.json$/i.test(path)) return;
            if (seen[abs]) return;
            seen[abs] = 1;
            list.push(abs);
        } catch (_e) { /* ignore */ }
    }

    function candidateUrls() {
        var out = [];
        var seen = Object.create(null);
        var loc = global.location;

        // 1) 本脚本在 common/：../version.json → 站点根（避免先打 mixvm/version.json 刷 404）
        try {
            var scripts = global.document && global.document.getElementsByTagName('script');
            if (scripts) {
                for (var i = scripts.length - 1; i >= 0; i--) {
                    var src = scripts[i] && scripts[i].src;
                    if (src && /mix-page-title\.js(\?|#|$)/i.test(src)) {
                        pushUrl(out, seen, new URL('../version.json', src).href);
                        break;
                    }
                }
            }
        } catch (_eSrc) { /* ignore */ }

        // 2) 相对当前页：先同目录（/mixly/version.json），再向上找
        try {
            var here = String(loc && loc.href || '').split('#')[0].split('?')[0];
            var dir = here.replace(/\/[^/]*$/, '/');
            pushUrl(out, seen, dir + 'version.json');
            pushUrl(out, seen, dir + '../version.json');
            pushUrl(out, seen, dir + '../../version.json');
            pushUrl(out, seen, dir + '../../../version.json');
            pushUrl(out, seen, dir + '../../../../version.json');
        } catch (_eDir) { /* ignore */ }

        // 3) http(s) 同源根（子路径部署时可能 404，放最后）
        try {
            if (loc && loc.protocol && loc.protocol !== 'file:' && loc.origin) {
                pushUrl(out, seen, loc.origin + '/version.json');
            }
        } catch (_eOri) { /* ignore */ }

        return out;
    }

    function delay(ms) {
        return new Promise(function (resolve) {
            setTimeout(resolve, ms);
        });
    }

    function fetchOnce() {
        var urls = candidateUrls();
        var i = 0;
        function next() {
            if (i >= urls.length) return Promise.resolve('');
            var u = urls[i++];
            return fetch(u, { cache: 'no-store' }).then(function (r) {
                if (!r.ok) return next();
                return r.json().then(function (j) {
                    var v = j && (j.version || j.mixlyVersion || j.mixcoVersion);
                    return v ? String(v) : next();
                });
            }).catch(function () {
                return next();
            });
        }
        return next();
    }

    var loadPromise = null;
    var MAX_ATTEMPTS = 5;

    function loadVersion() {
        if (global.__MIX_PRODUCT_VERSION) {
            return Promise.resolve(global.__MIX_PRODUCT_VERSION);
        }
        if (loadPromise) return loadPromise;

        loadPromise = (function attempt(n) {
            return fetchOnce().then(function (v) {
                if (v) return v;
                if (n + 1 >= MAX_ATTEMPTS) return '';
                return delay(120 * (n + 1)).then(function () {
                    return attempt(n + 1);
                });
            });
        })(0).then(function (v) {
            if (v) {
                global.__MIX_PRODUCT_VERSION = v;
            } else {
                // 空结果不永久缓存，便于后续 Config / 手动 setVersion 再试
                loadPromise = null;
            }
            return v || '';
        });

        return loadPromise;
    }

    function setVersion(ver) {
        ver = String(ver || '').trim();
        if (!ver) return;
        global.__MIX_PRODUCT_VERSION = ver;
        loadPromise = Promise.resolve(ver);
    }

    function apply(name, extra) {
        extra = extra || '';
        return loadVersion().then(function (ver) {
            var title = compose(name, ver) + extra;
            try {
                document.title = title;
            } catch (_e) {}
            return title;
        });
    }

    global.MixPageTitle = {
        compose: compose,
        loadVersion: loadVersion,
        setVersion: setVersion,
        apply: apply
    };
})(typeof window !== 'undefined' ? window : this);
