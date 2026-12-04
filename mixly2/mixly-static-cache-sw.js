/**
 * Mixly 静态资源 Service Worker（纯客户端，适配任意静态服务器部署）
 *
 * 板卡切换会重载 boards/index.html；本地 static-server 常发 max-age=0，浏览器会全量再拉。
 * 本 SW 对 Mixly /common、/boards 大文件（含 mixly/wasm 编译器 .tar）与 MixVM 跨板共用 bundle
 * 做 cache-first。命中键为「完整 URL」：pathname + search（?v= / 文件名里的 hash）。
 *
 * NW.js 桌面包：不要注册本 SW（见 common/mixly-sw-register.js）。本地盘已有完整资源，
 * SW 再写入 nw_cache 无收益，且大 .tar 易导致第二次启动闪退。
 *
 * 版本校验：
 * - 缓存库名 CACHE_VERSION：发版 bump 后 activate 会删掉全部旧 mixly-static-* 库
 * - 请求 URL 必须与缓存条目完全一致才命中；?v= 不同或 hash 文件名不同则重新 fetch
 * - 同 pathname、不同 search 的旧条目会被 prune，避免锁死旧包 / Cache Storage 膨胀
 *
 * Ctrl+F5 不会清空 Cache Storage；发版请 bump HTML/?v= 或本文件 CACHE_VERSION。
 *
 * 部署：置于站点根（与 boards/、mixvm/、common/ 平级）。子路径部署时按
 * registration.scope 去掉前缀再匹配规则。
 */
'use strict';

/** bump 此版本可在发版后丢弃整库旧缓存（与 ?v= 失效互补） */
var CACHE_VERSION = 'mixly-static-v61';
var CACHE_NAME = CACHE_VERSION;
/** 壳层与 iframe 同时请求同一 pathname 时合并为一次网络 fetch */
var _inflightFetch = Object.create(null);

/** 相对站点根的 pathname：命中则 cache-first（同 path 用 search / 文件 hash 区分版本） */
var CACHE_FIRST_RULES = [
    /* Mixly 壳与 wasm 工具链：跨包切板 URL 不变时走本地命中；版本靠 ?v= 或文件名 hash */
    /^\/common\/modules\/web-modules\/mixly\/.+/,
    /^\/common\/modules\/web-modules\/mixly\/styles\/.+/,
    /^\/common\/blockly-core\//,
    /^\/common\/modules\/web-modules\/lazyload\.js$/,
    /^\/common\/modules\/web-modules\/jquery\//,
    /^\/common\/main\.js$/,
    /^\/common\/css\//,
    /^\/common\/font\//,
    /^\/common\/ui\//,
    /^\/common\/js\//,
    /^\/common\/usbbridge\//,
    /^\/files\//,
    /^\/boards\/default\/[^/]+\/(media|css|js)\//,
    /^\/boards\/default\/[^/]+\/main\.bundle\./,
    /^\/boards\/default\/[^/]+\/styles\//,
    /^\/boards\/default\/micropython\/build\/HZK[^/]+\.bin$/i,
    /* MixVM 跨板共用包（仅固定 pathname；不含板卡专用 design.js / AI 权重） */
    /^\/mixvm\/mixgo\/common\/bundles\/mixgo_periph_(dupont|typec|common|boot)_bundle\.js$/,
    /^\/mixvm\/mixgo\/common\/bundles\/mixgo_skulpt_shared_bundle\.js$/,
    /^\/mixvm\/mixgo\/common\/design\/mixgo_design_runtime_bundle_(core|tail|wire)\.js$/,
    /^\/mixvm\/mixgo\/common\/design\/mixgo_tft_renderer\.js$/,
    /^\/mixvm\/mixgo\/common\/design\/st7789_typec_sim\.js$/,
    /^\/mixvm\/mixgo\/common\/modules\/peripheral-script-loader\.js$/
];

/**
 * 板卡定义类资源（index.xml / block / generator）：改积木后必须立刻生效，
 * 不能吃任何一层缓存。这里强制向服务器验证（no-cache，命中 304 依然极快），
 * 且不写入 Cache Storage，避免旧版本被锁死。
 */
var ALWAYS_NETWORK_RULES = [
    /^\/index\.html$/,
    /^\/$/,
    /^\/boards\/default\/[^/]+\/index\.xml$/,
    /^\/boards\/default\/[^/]+\/board\.json$/,
    /^\/boards\/default\/[^/]+\/block\/.+\.js$/,
    /^\/boards\/default\/[^/]+\/generator\/.+\.js$/,
    /^\/boards\/boards\.json$/
];

function pathnameOf(request) {
    try {
        return new URL(request.url).pathname;
    } catch (_e) {
        return '';
    }
}

function searchOf(urlOrRequest) {
    try {
        var u = typeof urlOrRequest === 'string' ? urlOrRequest : urlOrRequest.url;
        return new URL(u).search || '';
    } catch (_eS) {
        return '';
    }
}

function scopePrefix() {
    try {
        var p = new URL(self.registration.scope).pathname || '/';
        return p.charAt(p.length - 1) === '/' ? p : p + '/';
    } catch (_eS) {
        return '/';
    }
}

/** 去掉子路径部署前缀，使规则始终按 /common、/boards、/mixvm 匹配 */
function siteRelativePath(pathname) {
    var scope = scopePrefix();
    if (scope && scope !== '/' && pathname.indexOf(scope) === 0) {
        return '/' + pathname.slice(scope.length);
    }
    return pathname;
}

function shouldCacheFirst(pathname) {
    var rel = siteRelativePath(pathname);
    if (!rel) return false;
    if (rel.indexOf('/common/') !== 0 &&
        rel.indexOf('/files/') !== 0 &&
        rel.indexOf('/boards/default/') !== 0 &&
        rel.indexOf('/mixvm/mixgo/common/') !== 0) {
        return false;
    }
    for (var i = 0; i < CACHE_FIRST_RULES.length; i++) {
        if (CACHE_FIRST_RULES[i].test(rel)) return true;
    }
    return false;
}

/** 删除同 pathname、不同 search 的旧条目，避免旧 ?v= 残留 */
function pruneSamePathOtherSearch(cache, request) {
    var path = pathnameOf(request);
    var want = searchOf(request);
    return cache.keys().then(function (keys) {
        return Promise.all(keys.map(function (req) {
            if (pathnameOf(req) === path && searchOf(req) !== want) {
                return cache.delete(req);
            }
            return undefined;
        }));
    }).catch(function () { /* ignore */ });
}

var FONT_RE = /\.(?:woff2?|ttf|otf|eot)$/i;
var HTML_PATH_RE = /\.html?$/i;

function isFontPath(pathname) {
    return FONT_RE.test(pathname || '');
}

/** woff2 / woff / TrueType / OpenType / EOT 文件头 */
function looksLikeFont(buf) {
    if (!buf || buf.byteLength < 4) return false;
    var b = new Uint8Array(buf, 0, Math.min(buf.byteLength, 36));
    var tag = String.fromCharCode(b[0], b[1], b[2], b[3]);
    if (tag === 'wOF2' || tag === 'wOFF' || tag === 'OTTO' || tag === 'true' || tag === 'ttcf') return true;
    if (b[0] === 0x00 && b[1] === 0x01 && b[2] === 0x00 && b[3] === 0x00) return true;
    /* EOT：偏移 34 处为魔数 0x504C（小端） */
    return b.length >= 36 && b[34] === 0x4C && b[35] === 0x50;
}

/**
 * 只缓存「内容可信」的响应：静态服务器兜底页、网关拦截页等 200 HTML 一旦进了 cache-first
 * 就会被永久命中（文件名带 hash，URL 不会变），典型症状是全部图标字体 OTS 解析失败。
 */
function isCacheableResponse(request, response) {
    if (!response || !response.ok || response.type !== 'basic') return false;
    var type = String(response.headers.get('content-type') || '').toLowerCase();
    if (type.indexOf('text/html') !== -1 && !HTML_PATH_RE.test(pathnameOf(request))) return false;
    return true;
}

function putIfValid(cache, request, response) {
    if (!isCacheableResponse(request, response)) return Promise.resolve();
    var copy = response.clone();
    if (!isFontPath(pathnameOf(request))) {
        return cache.put(request, copy).then(function () {
            return pruneSamePathOtherSearch(cache, request);
        });
    }
    return copy.arrayBuffer().then(function (buf) {
        if (!looksLikeFont(buf)) return undefined;
        return cache.put(request, new Response(buf, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers
        })).then(function () {
            return pruneSamePathOtherSearch(cache, request);
        });
    });
}

/** 旧版本可能已缓存坏字体：命中时校验，不合法就删掉走网络 */
function validCachedResponse(cache, request, cached) {
    if (!cached) return Promise.resolve(null);
    if (searchOf(cached.url) !== searchOf(request) ||
        pathnameOf({ url: cached.url }) !== pathnameOf(request)) {
        return Promise.resolve(null);
    }
    if (!isFontPath(pathnameOf(request))) return Promise.resolve(cached);
    return cached.clone().arrayBuffer().then(function (buf) {
        if (looksLikeFont(buf)) return cached;
        return cache.delete(request).then(function () { return null; });
    }, function () {
        return null;
    });
}

/**
 * cache-first：只接受「完整 URL」命中（pathname + search 都一致）。
 * 不用 ignoreSearch，避免误把旧 ?v= 当新版本返回。
 */
function cacheFirst(event, request) {
    event.respondWith(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.match(request).then(function (cached) {
                return validCachedResponse(cache, request, cached);
            }).then(function (hit) {
                if (hit) return hit;
                var key = pathnameOf(request) + '\0' + searchOf(request);
                var inflight = _inflightFetch[key];
                if (!inflight) {
                    inflight = fetch(request).then(function (response) {
                        putIfValid(cache, request, response).catch(function () { /* ignore quota */ });
                        return response;
                    }).finally(function () {
                        delete _inflightFetch[key];
                    });
                    _inflightFetch[key] = inflight;
                }
                return inflight.then(function (response) {
                    try { return response.clone(); } catch (_eCl) { return response; }
                });
            });
        }).catch(function () {
            return fetch(request);
        })
    );
}

self.addEventListener('install', function (event) {
    self.skipWaiting();
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (key) {
                if (key !== CACHE_NAME && key.indexOf('mixly-static-') === 0) {
                    return caches.delete(key);
                }
                return undefined;
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return;
    var pathname = pathnameOf(request);
    var rel = siteRelativePath(pathname);
    for (var i = 0; i < ALWAYS_NETWORK_RULES.length; i++) {
        if (ALWAYS_NETWORK_RULES[i].test(rel)) {
            event.respondWith(fetch(request, { cache: 'no-cache' }).catch(function () {
                return fetch(request);
            }));
            return;
        }
    }
    if (!shouldCacheFirst(pathname)) return;
    cacheFirst(event, request);
});
