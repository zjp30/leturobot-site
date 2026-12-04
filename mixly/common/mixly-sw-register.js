/**
 * LetuRobot Mixly —— 不再使用 Service Worker 缓存
 *
 * 只做两件事：注销已注册的 SW、清空 mixly-static-* 缓存，然后自动刷新一次。
 * 这样每次打开都是服务器上的最新积木，不会再出现“改了代码页面还是旧块”的情况。
 */
(function () {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
    if (location.protocol === 'file:') return;

    var KEY = '__letu_sw_nuked__';
    try {
        if (localStorage.getItem('__letu_sw_off__')) return;
        localStorage.setItem('__letu_sw_off__', '1');
        var hadController = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.getRegistrations().then(function (rs) {
            return Promise.all((rs || []).map(function (r) {
                try { return r.unregister(); } catch (_e1) { return undefined; }
            }));
        }).then(function () {
            if (window.caches && caches.keys) {
                return caches.keys().then(function (ks) {
                    return Promise.all((ks || []).map(function (k) {
                        try { return caches.delete(k); } catch (_e2) { return undefined; }
                    }));
                });
            }
        }).then(function () {
            if (!hadController) return;
            if (sessionStorage.getItem(KEY)) return;
            sessionStorage.setItem(KEY, '1');
            location.reload();
        }).catch(function () { });
    } catch (_e) { }
})();