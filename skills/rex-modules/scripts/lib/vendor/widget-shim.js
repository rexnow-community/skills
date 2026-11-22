// Generated from Rex WidgetShim.swift; do not hand edit.
        // Optional CommonJS export declarations; entry points remain global.
        var module = { exports: {} };
        var exports = module.exports;
        var Widget = {};
        // 同步调用 Swift 方法
        Widget.callSync = function(methodName, params) {
            return callSwiftSync(methodName, params || {});
        };

        // Resolve a user-visible runtime string from this file's WidgetMetadata.i18n map.
        Widget.i18n = function(value) {
            if (typeof value !== 'string') return value;
            const localized = Widget.callSync('i18n', {value: value});
            return typeof localized === 'string' ? localized : value;
        };

        // 异步调用 Swift 方法
        Widget.callAsync = function(methodName, params) {
            return new Promise(function(resolve, reject) {
                callSwiftAsync(methodName, params || {}, function(result) {
                    resolve(result);
                });
            }).then(function(result) {
                var decoded = result;
                if (typeof result === 'string') {
                    try {
                        decoded = JSON.parse(result);
                    } catch (error) {
                        decoded = result;
                    }
                }
                if (decoded && decoded.error) {
                    throw new Error(decoded.error);
                }
                return decoded;
            });
        };
        
        (function() {
            console = {
                log: function(...args) {
                    _nativeLog('info', args);
                },
                info: function(...args) {
                    _nativeLog('info', args);
                },
                debug: function(...args) {
                    _nativeLog('debug', args);
                },
                warn: function(...args) {
                    _nativeLog('warn', args);
                },
                error: function(...args) {
                    _nativeLog('error', args);
                }
            };
        })();

        // 存储方法 - 使用 UserDefaults 实现的键值存储
        Widget.storage = {
            // 获取存储项
            get: function(key) {
                const result = Widget.callSync('storage.getItem', {key: key});
                return result;
            },

            // 设置存储项
            set: function(key, value) {
                Widget.callSync('storage.setItem', {key: key, value: value});
            },

            // 删除存储项
            remove: function(key) {
                Widget.callSync('storage.removeItem', {key: key});
            },

            // 清除所有存储项
            clear: function() {
                Widget.callSync('storage.clear', {});
            },

            // 获取所有键
            keys: function() {
                const result = Widget.callSync('storage.keys', {});
                return result || [];
            },
        };

        // 共享缓存方法 - 跨模块/脚本的显式命名空间键值缓存。
        // 不做自动过期；设置里的"模块缓存"清理会一起删除。
        Widget.sharedCache = {
            get: function(namespace, key) {
                const result = Widget.callSync('sharedCache.getItem', {namespace: namespace, key: key});
                return result;
            },

            set: function(namespace, key, value) {
                Widget.callSync('sharedCache.setItem', {namespace: namespace, key: key, value: value});
            },

            remove: function(namespace, key) {
                Widget.callSync('sharedCache.removeItem', {namespace: namespace, key: key});
            },

            keys: function(namespace) {
                const result = Widget.callSync('sharedCache.keys', {namespace: namespace});
                return result || [];
            },
        };

        // 网络请求方法
        Widget.http = {
            // GET 请求
            get: async function(url, options) {
                options = options || {};
                return await Widget.callAsync('request', {
                    url: url,
                    method: 'GET',
                    headers: options.headers,
                    allow_redirects: options.allow_redirects,
                    params: options.params,
                    zlibMode: options.zlibMode || false,
                    decodable: options.decodable || true,
                    base64Data: options.base64Data || false,
                });
            },

            // POST 请求
            post: async function(url, data, options) {
                options = options || {};
                return await Widget.callAsync('request', {
                    url: url,
                    method: 'POST',
                    headers: options.headers,
                    allow_redirects: options.allow_redirects,
                    data: data,
                    params: options.params,
                    zlibMode: options.zlibMode || false,
                    decodable: options.decodable || true,
                    base64Data: options.base64Data || false,
                });
            },

            // PUT 请求
            put: async function(url, data, options) {
                options = options || {};
                return await Widget.callAsync('request', {
                    url: url,
                    method: 'PUT',
                    headers: options.headers,
                    allow_redirects: options.allow_redirects,
                    data: data,
                    params: options.params,
                    decodable: options.decodable || true,
                    base64Data: options.base64Data || false,
                });
            },

            // DELETE 请求
            delete: async function(url, options) {
                options = options || {};
                return await Widget.callAsync('request', {
                    url: url,
                    method: 'DELETE',
                    headers: options.headers,
                    allow_redirects: options.allow_redirects,
                    params: options.params,
                    decodable: options.decodable || true,
                    base64Data: options.base64Data || false,
                });
            },

            // 自定义请求
            request: async function(options) {
                return await Widget.callAsync('request', options);
            }
        };


        // 网络请求方法
        Widget.tmdb = {
            // GET 请求
            get: async function(api, options) {
                options = options || {};
                return await Widget.callAsync('tmdb', {
                    api: api,
                    params: options.params || {},
                });
            },
        };


        Widget.html = {
            // 获取存储项
            load: function(html) {
                _loadCheerio();
                const result = cheerio.load(html);
                return result;
            },
        };
