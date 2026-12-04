(() => {
    const scriptUrl = new URL(document.currentScript.src);
    const { href } = scriptUrl;
    const commonDirPath = href.substring(0, href.lastIndexOf('/'));
    window.COMMON_DIR_PATH = commonDirPath;
    window.VIEW = scriptUrl.searchParams.get('view') || 'board';
    /* boards/index.html ?mixlyCore= 须与下方默认一致；SW 按 pathname+search 缓存 main.js */
    window.MIXLY_CORE_ASSET_V = scriptUrl.searchParams.get('mixlyCore')
        || '20260927-esptool-070e';
    let config = {};
    try {
        config = JSON.parse(localStorage.getItem('mixly3.0') ?? '{}');
    } catch (error) {
        console.log(error);
    }
    const html = document.getElementsByTagName('html')[0];
    let { theme = 'light' } = config?.user ?? {};
    const themeAuto = theme === 'auto' || Boolean(config?.user?.themeAuto);
    const resolveTheme = () => {
        const forced = String(window.__mixlySystemTheme || '').toLowerCase();
        if (forced === 'light' || forced === 'dark') return forced;
        try {
            return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        } catch (e) {
            return 'dark';
        }
    };
    if (theme === 'auto' || themeAuto) {
        theme = resolveTheme();
    }
    html.setAttribute('data-bs-theme', theme);
    if (themeAuto) {
        const apply = () => {
            const next = resolveTheme();
            html.setAttribute('data-bs-theme', next);
            try {
                document.body?.classList?.remove('dark', 'light');
                document.body?.classList?.add(next);
            } catch (e2) {}
        };
        try {
            const media = window.matchMedia('(prefers-color-scheme: light)');
            if (typeof media.addEventListener === 'function') media.addEventListener('change', apply);
            else if (typeof media.addListener === 'function') media.addListener(apply);
        } catch (e3) {}
        window.addEventListener('mixly-system-theme', apply);
        window.__mixlyApplySystemTheme = (t) => {
            const v = String(t || '').toLowerCase();
            window.__mixlySystemTheme = (v === 'light' || v === 'dark') ? v : 'auto';
            apply();
        };
    }
})();

LazyLoad.js([
    COMMON_DIR_PATH + '/blockly-core/base.js',
    COMMON_DIR_PATH + '/modules/web-modules/jquery/jquery-3.7.1.min.js'
], function () {
    /**
      * 当前视图
      * @type {string} 主页面 home | 板卡页面 board | 板卡页面 board-module
      */
    goog.VIEW = VIEW;

    /**
      * 当前环境
      * @type {string} electron | web
      */
    goog.NOW_ENV = window?.process?.versions?.electron ? 'electron' : 'web';

    /**
      * 检测当前环境
      * @type {boolean} true - mixly Client; false - mixly Web
      */
    goog.isElectron = goog.NOW_ENV === 'electron' ? true : false;

    /**
      * @function 根据当前环境执行对应函数
      * @param type {string} 目标环境，electron | web | common
      * @param func {function} 需要在目标环境下执行的函数
      * @return {void}
      */
    goog.loadJs = (type, func) => {
        if (type !== goog.NOW_ENV && type !== 'common') {
            return;
        }
        func();
    }

    /**
      * mixly文件夹相对于base.js的路径
      * @type {string}
      */
    goog.MIXLY_DIR_PATH = ['../', '../modules/mixly-modules'];
    if (goog.VIEW === 'home') {
        goog.MIXLY_DIR_PATH.push('../../mixly-sw/mixly-modules');
    }

    /**
      * 所有模块的信息所构成的列表，其中模块路径为其相对于blockly-core目录的相对路径
      * @type {array}
      */
    goog.DEPENDENCIES = [];

    /**
      * 缓存已请求成功的文本数据，防止重复请求
      * @type {object}
      */
    goog.files = {};

    goog.platform = () => {
        const userAgent = navigator.userAgent;
        if (!navigator.hid) return 'mobile';
        if (userAgent.indexOf('Windows NT') !== -1) return 'win32';
        if (userAgent.indexOf('Mac') !== -1) return 'darwin';
        if (userAgent.indexOf('X11') !== -1) return 'linux';
        if (userAgent.indexOf('Linux') !== -1) return 'linux';
        return 'unknown';
    }

    goog.fullPlatform = () => {
        const userAgent = navigator.userAgent;
        const platform = navigator.platform.toLowerCase();
        let os = 'unknown';
        if (platform.includes('win')) {
            if (userAgent.indexOf('Windows NT 10.0') != -1) os = 'win10';
            else if (userAgent.indexOf('Windows NT 6.3') != -1) os = 'win8.1';
            else if (userAgent.indexOf('Windows NT 6.2') != -1) os = 'win8';
            else if (userAgent.indexOf('Windows NT 6.1') != -1) os = 'win7';
            else if (userAgent.indexOf('Windows NT 6.0') != -1) os = 'winvista';
            else if (userAgent.indexOf('Windows NT 5.1') != -1) os = 'winxp';
        } else if (!navigator.hid) {
            os = 'android';
        } else if (platform.includes('iphone') || platform.includes('ipad') || platform.includes('ipod')) {
            os = 'ios';
        } else if (platform.includes('mac')) {
            os = 'darwin';
        } else if (platform.includes('linux')) {
            os = 'linux';
        }
        return os;
    }

    /**
     * @function 根据传入的相对路径异步获取文件数据
     * @param filePath {string} 文件所在的相对路径
     * @return {string | null} 请求成功返回请求文本，请求失败或请求超时时返回null
     **/
    goog.readFile = async (filePath) => {
        let str;
        if (goog.files[filePath]) {
            return goog.files[filePath];
        }
        if (typeof nw === 'object') {
            const fs = require('fs').promises;
            const path = require('path');
            if (filePath.indexOf(window.location.origin) !== -1) {
                filePath = filePath.replace(window.location.origin, nw.__dirname);
            } else if (!filePath.indexOf('/')) {
                filePath = path.resolve(nw.__dirname, './' + filePath);
            } else {
                let dirPath;
                if (await fs.exists(nw.__filename) && await fs.stat(nw.__filename).isFile()) {
                    dirPath = path.resolve(nw.__filename, '../');
                } else {
                    dirPath = nw.__filename;
                }
                filePath = path.resolve(dirPath, './' + filePath);
            }
            str = await fs.readFile(filePath, 'utf-8');
        } else {
            str = await new Promise((resolve, reject) => {
                $.get(filePath, (data) => {
                    resolve(data);
                }, 'text').fail(() => {
                    reject(`${filePath}获取失败`);
                });
            });
        }
        goog.files[filePath] = str;
        return str;
    }

    /**
     * @function 根据传入的相对路径同步获取文件数据
     * @param filePath {string} 文件所在的相对路径
     * @return {string | null} 请求成功返回请求文本，请求失败或请求超时时返回null
     **/
    goog.readFileSync = (filePath) => {
        let str;
        if (goog.files[filePath]) {
            return goog.files[filePath];
        }
        if (typeof nw === 'object') {
            const fs = require('fs');
            const path = require('path');
            if (filePath.indexOf(window.location.origin) !== -1) {
                filePath = filePath.replace(window.location.origin, nw.__dirname);
            } else if (!filePath.indexOf('/')) {
                filePath = path.resolve(nw.__dirname, './' + filePath);
            } else {
                let dirPath;
                if (fs.existsSync(nw.__filename) && fs.statSync(nw.__filename).isFile()) {
                    dirPath = path.resolve(nw.__filename, '../');
                } else {
                    dirPath = nw.__filename;
                }
                filePath = path.resolve(dirPath, './' + filePath);
            }
            str = fs.readFileSync(filePath, 'utf-8');
        } else {
            $.ajaxSettings.async = false;
            $.get(filePath, (data) => {
                str = data;
            }, 'text').fail(() => {
                console.log(filePath, '获取失败');
            });
            $.ajaxSettings.async = true;
        }
        goog.files[filePath] = str;
        return str;
    }

    /**
     * @function 异步获取对应路径下JSON数据
     * @param filePath {string} JSON文件的相对路径
     * @param defaultConfig {object} 默认的JSON配置信息
     * @return {object | null} 当对应路径下文件不存在时将返回null
     **/
    goog.readJson = async (filePath, defaultValue = {}) => {
        let jsonStr = await goog.readFile(filePath) ?? '';
        try {
            // 去除JSON字符串中的注释
            jsonStr = jsonStr.replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (m, g) => g ? '' : m);
            return { ...defaultValue, ...JSON.parse(jsonStr) };
        } catch (error) {
            console.log(error);
        }
        return defaultValue;
    }

    /**
     * @function 同步获取对应路径下JSON数据
     * @param filePath {string} JSON文件的相对路径
     * @param defaultConfig {object} 默认的JSON配置信息
     * @return {object | null} 当对应路径下文件不存在时将返回null
     **/
    goog.readJsonSync = (filePath, defaultValue = {}) => {
        let jsonStr = goog.readFileSync(filePath) ?? '';
        try {
            // 去除JSON字符串中的注释
            jsonStr = jsonStr.replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (m, g) => g ? '' : m);
            return { ...defaultValue, ...JSON.parse(jsonStr) };
        } catch (error) {
            console.log(error);
        }
        return defaultValue;
    }

    goog.get = goog.readFileSync;
    goog.getJSON = goog.readJsonSync;

    /* bump ?v= 以免 Service Worker 按 pathname cache-first 锁死旧 mixly.min.js */
    var MIXLY_CORE_ASSET_V = window.MIXLY_CORE_ASSET_V || '20260927-esptool-070e';
    if (goog.VIEW === 'home') {
        LazyLoad.js([
            COMMON_DIR_PATH + '/modules/web-modules/mixly/mixly-home.min.js?v=' + MIXLY_CORE_ASSET_V
        ]);
    } else {
        LazyLoad.js([
            COMMON_DIR_PATH + '/modules/web-modules/mixly/mixly.min.js?v=' + MIXLY_CORE_ASSET_V
        ]);
    }
});