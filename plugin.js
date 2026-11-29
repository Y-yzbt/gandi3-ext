/* Gandi 3.0 本地背包插件 v1.0 · 由 build.mjs 生成，勿直接编辑 */
(function () {
'use strict';
var GBP = {};
// ---- src/util.js ----
/*
 * 本地背包 · 通用小工具
 * 这里不放任何和编辑器强耦合的东西，方便在 Node 里单测。
 */
(function () {
    'use strict';

    let counter = 0;

    GBP.uid = function (prefix) {
        counter = (counter + 1) % 1679616;
        let random = '';
        try {
            if (window.crypto && typeof window.crypto.randomUUID === 'function') {
                random = window.crypto.randomUUID().replace(/-/g, '').slice(0, 6);
            } else if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
                const buffer = new Uint8Array(4);
                window.crypto.getRandomValues(buffer);
                random = Array.prototype.map.call(buffer, b => b.toString(36)).join('').slice(0, 6);
            }
        } catch (error) {
            random = '';
        }
        if (!random) random = Math.random().toString(36).slice(2, 8);
        return String(prefix || 'id') + '_' + Date.now().toString(36) + '_' +
            counter.toString(36) + random;
    };

    GBP.clampText = function (text, max) {
        const value = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!max || value.length <= max) return value;
        return value.slice(0, Math.max(1, max - 1)) + '…';
    };

    GBP.escapeHtml = function (text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    GBP.mimeOf = function (dataFormat) {
        const format = String(dataFormat || '').toLowerCase();
        const table = {
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            gif: 'image/gif',
            bmp: 'image/bmp',
            svg: 'image/svg+xml',
            wav: 'audio/wav',
            wave: 'audio/wav',
            mp3: 'audio/mpeg',
            ogg: 'audio/ogg',
            oga: 'audio/ogg',
            m4a: 'audio/mp4',
            aac: 'audio/aac',
            flac: 'audio/flac',
            webm: 'audio/webm'
        };
        return table[format] || 'application/octet-stream';
    };

    GBP.extOf = function (dataFormat) {
        const format = String(dataFormat || '').toLowerCase();
        if (format === 'jpeg') return 'jpg';
        if (format === 'wave') return 'wav';
        return format || 'bin';
    };

    GBP.safeFileName = function (name, dataFormat) {
        const base = String(name == null ? '' : name)
            .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
            .replace(/^\.+/, '')
            .trim() || '未命名';
        const ext = GBP.extOf(dataFormat);
        return base.toLowerCase().endsWith('.' + ext) ? base : base + '.' + ext;
    };

    GBP.toUint8 = function (data) {
        if (data == null) return null;
        if (data instanceof Uint8Array) return new Uint8Array(data);
        if (data instanceof ArrayBuffer) return new Uint8Array(data.slice(0));
        if (ArrayBuffer.isView(data)) {
            return new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
        }
        if (typeof data === 'string') return new TextEncoder().encode(data);
        return null;
    };

    GBP.bytesFromDataUri = function (uri) {
        const text = String(uri || '');
        const comma = text.indexOf(',');
        if (comma < 0) throw new Error('素材数据格式不对');
        const header = text.slice(0, comma);
        const body = text.slice(comma + 1);
        if (!/;base64/i.test(header)) return new TextEncoder().encode(decodeURIComponent(body));
        const binary = atob(body);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        return bytes;
    };

    GBP.formatBytes = function (bytes) {
        const value = Number(bytes) || 0;
        if (value < 1024) return value + ' B';
        if (value < 1024 * 1024) return (value / 1024).toFixed(value < 10240 ? 1 : 0) + ' KB';
        return (value / 1024 / 1024).toFixed(1) + ' MB';
    };

    GBP.formatRelative = function (time) {
        const stamp = Number(time) || 0;
        if (!stamp) return '';
        const delta = Date.now() - stamp;
        if (delta < 60 * 1000) return '刚刚';
        if (delta < 60 * 60 * 1000) return Math.floor(delta / 60000) + ' 分钟前';
        if (delta < 24 * 60 * 60 * 1000) return Math.floor(delta / 3600000) + ' 小时前';
        if (delta < 7 * 24 * 60 * 60 * 1000) return Math.floor(delta / 86400000) + ' 天前';
        const date = new Date(stamp);
        return (date.getMonth() + 1) + '月' + date.getDate() + '日';
    };

    GBP.eventPoint = function (event) {
        if (event && typeof event.clientX === 'number' && typeof event.clientY === 'number') {
            if (event.clientX || event.clientY) return {x: event.clientX, y: event.clientY};
        }
        const touch = event && event.changedTouches && event.changedTouches[0];
        if (touch) return {x: touch.clientX, y: touch.clientY};
        const touch2 = event && event.touches && event.touches[0];
        if (touch2) return {x: touch2.clientX, y: touch2.clientY};
        return {x: 0, y: 0};
    };

    GBP.pointInRect = function (rect, x, y, padding) {
        if (!rect) return false;
        const pad = Number(padding) || 0;
        return x >= rect.left - pad && x <= rect.right + pad &&
            y >= rect.top - pad && y <= rect.bottom + pad;
    };

    GBP.debounce = function (fn, wait) {
        let timer = null;
        return function debounced() {
            const args = arguments;
            const self = this;
            if (timer) clearTimeout(timer);
            timer = setTimeout(function () {
                timer = null;
                fn.apply(self, args);
            }, wait || 100);
        };
    };

    GBP.nextFrame = function () {
        return new Promise(function (resolve) {
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { resolve(); });
            else setTimeout(resolve, 16);
        });
    };
})();

// ---- src/store.js ----
/*
 * 本地背包 · IndexedDB 存储
 *
 * items 只放元数据和积木 XML，二进制素材单独放 blobs。
 * 这样打开面板时不用把所有音频/图片读进内存；拖出时再按 key 取。
 *
 * 浏览器禁用 IndexedDB 时退化成内存存储（本次会话有效），
 * 面板会明确提示；绝不静默丢数据。
 */
(function () {
    'use strict';

    const DB_NAME = 'gandi3-backpack';
    const DB_VERSION = 1;
    const ITEMS = 'items';
    const BLOBS = 'blobs';

    function requestToPromise(request) {
        return new Promise(function (resolve, reject) {
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error || new Error('IndexedDB 操作失败')); };
        });
    }

    function transactionDone(tx) {
        return new Promise(function (resolve, reject) {
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { reject(tx.error || new Error('IndexedDB 事务失败')); };
            tx.onabort = function () { reject(tx.error || new Error('IndexedDB 事务中止')); };
        });
    }

    function MemoryBackend() {
        this.items = new Map();
        this.blobs = new Map();
    }

    MemoryBackend.prototype.list = function () {
        return Array.from(this.items.values());
    };
    MemoryBackend.prototype.get = function (id) {
        return this.items.get(id) || null;
    };
    MemoryBackend.prototype.getBytes = function (key) {
        const record = this.blobs.get(key);
        return record ? new Uint8Array(record.bytes) : null;
    };
    MemoryBackend.prototype.put = function (item, blobs) {
        this.items.set(item.id, item);
        (blobs || []).forEach(record => {
            this.blobs.set(record.key, {key: record.key, bytes: record.bytes.slice(0)});
        });
    };
    MemoryBackend.prototype.remove = function (id) {
        const item = this.items.get(id);
        if (!item) return;
        this.items.delete(id);
        (item.assets || []).forEach(asset => {
            if (asset && asset.key) this.blobs.delete(asset.key);
        });
    };
    MemoryBackend.prototype.clear = function () {
        this.items.clear();
        this.blobs.clear();
    };

    function Store(name) {
        this.name = name || DB_NAME;
        this.db = null;
        this.memory = null;
        this.persistent = false;
        this.opening = null;
        this.lastError = null;
    }

    Store.prototype.open = function () {
        if (this.db || this.memory) return Promise.resolve(this);
        if (this.opening) return this.opening;

        const self = this;
        this.opening = new Promise(function (resolve) {
            let request;
            try {
                request = window.indexedDB.open(self.name, DB_VERSION);
            } catch (error) {
                self.lastError = error;
                self.memory = new MemoryBackend();
                resolve(self);
                return;
            }
            request.onupgradeneeded = function () {
                const db = request.result;
                if (!db.objectStoreNames.contains(ITEMS)) {
                    const items = db.createObjectStore(ITEMS, {keyPath: 'id'});
                    items.createIndex('createdAt', 'createdAt', {unique: false});
                }
                if (!db.objectStoreNames.contains(BLOBS)) {
                    db.createObjectStore(BLOBS, {keyPath: 'key'});
                }
            };
            request.onsuccess = function () {
                self.db = request.result;
                self.persistent = true;
                self.db.onversionchange = function () {
                    try { self.db.close(); } catch (error) { /* ignore */ }
                    self.db = null;
                    self.persistent = false;
                };
                resolve(self);
            };
            request.onerror = function () {
                self.lastError = request.error || new Error('无法打开本地数据库');
                self.memory = new MemoryBackend();
                resolve(self);
            };
            request.onblocked = function () {
                self.lastError = new Error('本地数据库被另一个标签页占用');
                self.memory = new MemoryBackend();
                resolve(self);
            };
        }).then(function () {
            self.opening = null;
            return self;
        });
        return this.opening;
    };

    Store.prototype.list = async function () {
        await this.open();
        if (this.memory) {
            return this.memory.list().slice().sort(function (a, b) {
                return (b.createdAt || 0) - (a.createdAt || 0);
            });
        }
        const tx = this.db.transaction(ITEMS, 'readonly');
        const rows = await requestToPromise(tx.objectStore(ITEMS).getAll());
        return rows.sort(function (a, b) {
            return (b.createdAt || 0) - (a.createdAt || 0);
        });
    };

    Store.prototype.get = async function (id) {
        await this.open();
        if (this.memory) return this.memory.get(id);
        const tx = this.db.transaction(ITEMS, 'readonly');
        return (await requestToPromise(tx.objectStore(ITEMS).get(id))) || null;
    };

    Store.prototype.getBytes = async function (key) {
        await this.open();
        if (!key) return null;
        if (this.memory) return this.memory.getBytes(key);
        const tx = this.db.transaction(BLOBS, 'readonly');
        const record = await requestToPromise(tx.objectStore(BLOBS).get(key));
        if (!record || !record.bytes) return null;
        return new Uint8Array(record.bytes);
    };

    Store.prototype.put = async function (item, blobs) {
        await this.open();
        if (!item || !item.id) throw new Error('背包条目缺少 id');
        if (this.memory) {
            this.memory.put(item, blobs);
            return item;
        }
        const tx = this.db.transaction([ITEMS, BLOBS], 'readwrite');
        tx.objectStore(ITEMS).put(item);
        (blobs || []).forEach(function (record) {
            if (!record || !record.key || !record.bytes) return;
            tx.objectStore(BLOBS).put({key: record.key, bytes: record.bytes});
        });
        await transactionDone(tx);
        return item;
    };

    Store.prototype.remove = async function (id) {
        await this.open();
        if (this.memory) {
            this.memory.remove(id);
            return;
        }
        const tx = this.db.transaction([ITEMS, BLOBS], 'readwrite');
        const items = tx.objectStore(ITEMS);
        const blobs = tx.objectStore(BLOBS);
        const request = items.get(id);
        request.onsuccess = function () {
            const item = request.result;
            if (!item) return;
            items.delete(id);
            (item.assets || []).forEach(function (asset) {
                if (asset && asset.key) blobs.delete(asset.key);
            });
        };
        await transactionDone(tx);
    };

    Store.prototype.clear = async function () {
        await this.open();
        if (this.memory) {
            this.memory.clear();
            return;
        }
        const tx = this.db.transaction([ITEMS, BLOBS], 'readwrite');
        tx.objectStore(ITEMS).clear();
        tx.objectStore(BLOBS).clear();
        await transactionDone(tx);
    };

    Store.prototype.close = function () {
        if (this.db) {
            try { this.db.close(); } catch (error) { /* ignore */ }
        }
        this.db = null;
        this.persistent = false;
    };

    GBP.Store = Store;
})();

// ---- src/blocks.js ----
/*
 * 本地背包 · 积木序列化 / 粘贴
 *
 * 关键点：
 *   - 存的是 Blockly XML，粘回去还是用 Blockly 自己的 domToWorkspace，
 *     这样积木的输入、C 型嵌套、影子块都保持原样。
 *   - 存之前必须把 block/shadow 的 id 去掉，否则粘第二次会和已有积木撞 id。
 *   - 变量、列表、广播的 id 在目标作品里不存在，粘之前按“名字 + 类型”重新绑定；
 *     找不到就在目标角色/舞台上创建，再把字段 id 改成新的。
 *   - 素材字段（COSTUME / BACKDROP / SOUND_MENU）按导入后的实际名字改写，
 *     因为目标里可能已经有同名素材，编辑器会把新素材改名。
 */
(function () {
    'use strict';

    const FIELD_KINDS = {
        COSTUME: 'costume',
        BACKDROP: 'costume',
        SOUND_MENU: 'sound'
    };

    function blockly() {
        return (typeof window !== 'undefined' && window.Blockly) || null;
    }

    function parseXml(text) {
        const source = String(text || '');
        const wrapped = /^\s*<xml[\s>]/i.test(source) ? source : '<xml>' + source + '</xml>';
        const doc = new DOMParser().parseFromString(wrapped, 'text/xml');
        if (!doc || !doc.documentElement) throw new Error('积木数据为空');
        if (doc.getElementsByTagName('parsererror').length) throw new Error('积木数据不是有效的 XML');
        return doc;
    }

    function serializeDocument(doc) {
        return new XMLSerializer().serializeToString(doc.documentElement);
    }

    function topBlocks(doc) {
        const root = doc.documentElement;
        if (root.tagName.toLowerCase() === 'block') return [root];
        return Array.prototype.filter.call(root.children || [], function (child) {
            return child.tagName && child.tagName.toLowerCase() === 'block';
        });
    }

    // 去掉会撞车的 id；坐标归零，粘的时候再按落点摆
    function normalizeXml(text) {
        const doc = parseXml(text);
        const tops = topBlocks(doc);
        Array.prototype.forEach.call(doc.getElementsByTagName('block'), function (block) {
            block.removeAttribute('id');
            block.removeAttribute('x');
            block.removeAttribute('y');
        });
        Array.prototype.forEach.call(doc.getElementsByTagName('shadow'), function (shadow) {
            shadow.removeAttribute('id');
            shadow.removeAttribute('x');
            shadow.removeAttribute('y');
        });
        tops.forEach(function (block, index) {
            block.setAttribute('x', '0');
            block.setAttribute('y', String(index * 96));
        });
        return serializeDocument(doc);
    }

    function serializeBlock(block) {
        const B = blockly();
        if (!B || !B.Xml) throw new Error('积木库还没准备好');
        let dom;
        if (typeof B.Xml.blockToDomWithXY === 'function') dom = B.Xml.blockToDomWithXY(block);
        else dom = B.Xml.blockToDom(block);
        let text;
        if (typeof B.Xml.domToText === 'function') text = B.Xml.domToText(dom);
        else text = new XMLSerializer().serializeToString(dom);
        return normalizeXml(text);
    }

    function previewOf(block) {
        const lines = [];
        let current = block;
        let guard = 0;
        while (current && guard < 40 && lines.length < 3) {
            let text = '';
            try {
                text = String(current.toString(26) || '').split('\n')[0].trim();
            } catch (error) {
                text = '';
            }
            if (!text) text = String(current.type || '');
            if (text && lines.indexOf(text) < 0) lines.push(text);
            current = typeof current.getNextBlock === 'function' ? current.getNextBlock() : null;
            guard += 1;
        }
        if (!lines.length) lines.push('代码堆');
        return lines;
    }

    /*
     * 沿「下一块 + 语句输入」往下走，只数真正串在代码堆里的积木。
     * 塞在值输入里的菜单块（换造型、播放声音这类下拉）和嵌进去的表达式不算，
     * 否则「换造型 [造型1]」一根积木会被算成两块。
     */
    function statementChildren(block) {
        const list = [];
        const B = blockly();
        const valueType = B && typeof B.INPUT_VALUE === 'number' ? B.INPUT_VALUE : 1;
        try {
            (block.inputList || []).forEach(function (input) {
                if (!input || input.type === valueType) return;
                const connection = input.connection;
                if (!connection || typeof connection.targetBlock !== 'function') return;
                const target = connection.targetBlock();
                if (!target) return;
                if (typeof target.isShadow === 'function' && target.isShadow()) return;
                list.push(target);
            });
        } catch (error) {
            // 忽略
        }
        try {
            const connection = block.nextConnection;
            const next = connection && typeof connection.targetBlock === 'function' ? connection.targetBlock() : null;
            if (next) list.push(next);
        } catch (error) {
            // 忽略
        }
        return list;
    }

    function countOf(block) {
        if (!block) return 0;
        const walkable = Array.isArray(block.inputList) && 'nextConnection' in block;
        if (!walkable) {
            // 老版本 Blockly 没有 inputList，退回按后代数粗算
            try {
                const children = block.getDescendants ? block.getDescendants(false) : [];
                return 1 + children.filter(function (child) {
                    return !(child && typeof child.isShadow === 'function' && child.isShadow());
                }).length;
            } catch (error) {
                return 1;
            }
        }
        let count = 0;
        const stack = [block];
        while (stack.length && count < 5000) {
            const current = stack.pop();
            if (!current) continue;
            count += 1;
            statementChildren(current).forEach(function (child) { stack.push(child); });
        }
        return count;
    }

    function colorOf(block) {
        try {
            if (typeof block.getColour === 'function') return block.getColour();
            if (typeof block.getHue === 'function') return 'hsl(' + block.getHue() + ', 65%, 55%)';
        } catch (error) {
            // ignore
        }
        return '';
    }

    /*
     * 从积木（含影子块）里找引用的造型 / 声音名字。
     * 先扫 XML（影子块也包含在内），再扫活积木兜底。
     */
    function assetRefs(block, xml) {
        const refs = [];
        const seen = {};
        const add = function (kind, name) {
            const value = String(name == null ? '' : name).trim();
            if (!value) return;
            const key = kind + '\u0000' + value;
            if (seen[key]) return;
            seen[key] = true;
            refs.push({kind: kind, name: value});
        };

        if (xml) {
            try {
                const doc = parseXml(xml);
                Array.prototype.forEach.call(doc.getElementsByTagName('field'), function (field) {
                    const kind = FIELD_KINDS[field.getAttribute('name')];
                    if (kind) add(kind, field.textContent);
                });
            } catch (error) {
                console.warn('[本地背包] 读取积木素材字段失败', error);
            }
        }

        const list = [block];
        try {
            if (block && typeof block.getDescendants === 'function') {
                block.getDescendants(false).forEach(function (child) { list.push(child); });
            }
        } catch (error) {
            // ignore
        }
        list.forEach(function (item) {
            if (!item) return;
            Object.keys(FIELD_KINDS).forEach(function (field) {
                try {
                    const value = item.getFieldValue(field);
                    if (value != null && value !== '') add(FIELD_KINDS[field], value);
                } catch (error) {
                    // 没有这个字段，正常
                }
            });
        });
        return refs;
    }

    function rewriteAssetNames(xml, map) {
        if (!map) return xml;
        const doc = parseXml(xml);
        Array.prototype.forEach.call(doc.getElementsByTagName('field'), function (field) {
            const kind = FIELD_KINDS[field.getAttribute('name')];
            if (!kind) return;
            const table = map[kind];
            if (!table) return;
            const oldName = String(field.textContent || '').trim();
            if (Object.prototype.hasOwnProperty.call(table, oldName)) {
                field.textContent = table[oldName];
            }
        });
        return serializeDocument(doc);
    }

    function unknownTypes(xml) {
        const B = blockly();
        const known = (B && B.Blocks) || {};
        const missing = [];
        const seen = {};
        try {
            const doc = parseXml(xml);
            Array.prototype.forEach.call(doc.getElementsByTagName('block'), function (node) {
                const type = node.getAttribute('type');
                if (!type || seen[type]) return;
                seen[type] = true;
                if (!known[type]) missing.push(type);
            });
        } catch (error) {
            return [];
        }
        return missing;
    }

    function lookupVariable(target, name, type) {
        if (!target) return null;
        try {
            if (typeof target.lookupVariableByNameAndType === 'function') {
                return target.lookupVariableByNameAndType(name, type, false);
            }
        } catch (error) {
            // ignore
        }
        try {
            const table = target.variables || {};
            for (const id of Object.keys(table)) {
                const variable = table[id];
                if (variable && variable.name === name && (variable.type || '') === (type || '')) return variable;
            }
        } catch (error) {
            // ignore
        }
        return null;
    }

    function variableId(variable) {
        if (!variable) return null;
        if (typeof variable.id === 'string') return variable.id;
        if (typeof variable.getId === 'function') return variable.getId();
        return null;
    }

    function ensureWorkspaceVariable(workspace, name, type, id) {
        if (!workspace || !id) return;
        try {
            const map = typeof workspace.getVariableMap === 'function' ? workspace.getVariableMap() : null;
            if (map && typeof map.getVariableById === 'function' && map.getVariableById(id)) return;
            if (typeof workspace.createVariable === 'function') workspace.createVariable(name, type, id);
        } catch (error) {
            console.warn('[本地背包] 注册工作区变量失败', name, error);
        }
    }

    /*
     * 把所有 variable 字段按名字重新绑定到目标作品。
     * 返回新的 XML 字符串。
     */
    function bindVariables(xml, workspace, target, stage) {
        const doc = parseXml(xml);
        const fields = Array.prototype.slice.call(doc.getElementsByTagName('field'));
        fields.forEach(function (field) {
            if (!field.getAttribute) return;
            const name = String(field.textContent || '').trim();
            if (!name) return;
            const type = field.getAttribute('variabletype');
            if (type == null && !field.getAttribute('id')) return;

            const isList = type === 'list';
            const isBroadcast = type === 'broadcast_msg';
            const owner = isBroadcast ? stage : target;
            if (!owner) return;

            let variable = lookupVariable(owner, name, type || '');
            if (!variable) {
                const id = GBP.uid(isList ? 'list' : isBroadcast ? 'msg' : 'var');
                try {
                    owner.createVariable(id, name, type || '');
                    variable = {id: id, name: name, type: type || ''};
                } catch (error) {
                    console.warn('[本地背包] 创建变量失败', name, error);
                    return;
                }
            }
            const id = variableId(variable);
            if (!id) return;
            field.setAttribute('id', id);
            ensureWorkspaceVariable(workspace, name, type || '', id);
        });
        return serializeDocument(doc);
    }

    function wrapForPaste(xml) {
        const text = String(xml || '').trim();
        if (/^<xml[\s>]/i.test(text)) return text;
        return '<xml>' + text + '</xml>';
    }

    function paste(workspace, xml, point) {
        const B = blockly();
        if (!B || !B.Xml || typeof B.Xml.domToWorkspace !== 'function') {
            throw new Error('这个编辑器没有提供积木粘贴接口');
        }
        const doc = parseXml(wrapForPaste(xml));
        const tops = topBlocks(doc);
        const x = Math.round(point && point.x ? point.x : 0);
        const y = Math.round(point && point.y ? point.y : 0);
        tops.forEach(function (block, index) {
            block.setAttribute('x', String(x));
            block.setAttribute('y', String(y + index * 96));
        });
        const ids = B.Xml.domToWorkspace(doc.documentElement, workspace);
        return Array.isArray(ids) ? ids : [];
    }

    /*
     * 把屏幕坐标换成工作区坐标。
     * 用 SVG 的 bounding rect + metrics.viewLeft/viewTop，字缩放时也对。
     */
    function clientToWorkspace(workspace, clientX, clientY) {
        let svg = null;
        try {
            svg = workspace.getParentSvg ? workspace.getParentSvg() : null;
        } catch (error) {
            svg = null;
        }
        const rect = svg && svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
        const scale = Number(workspace.scale) || 1;
        let viewLeft = 0;
        let viewTop = 0;
        try {
            const metrics = workspace.getMetrics ? workspace.getMetrics() : null;
            if (metrics) {
                viewLeft = Number(metrics.viewLeft) || 0;
                viewTop = Number(metrics.viewTop) || 0;
            }
        } catch (error) {
            // ignore
        }
        if (rect) {
            return {
                x: (clientX - rect.left) / scale + viewLeft,
                y: (clientY - rect.top) / scale + viewTop
            };
        }
        return {x: clientX, y: clientY};
    }

    function findWorkspaceForHost(host) {
        const B = blockly();
        if (!B) return null;
        const table = (B.Workspace && B.Workspace.WorkspaceDB_) || {};
        for (const key of Object.keys(table)) {
            const workspace = table[key];
            if (!workspace || workspace.isFlyout || !workspace.rendered) continue;
            let injection = null;
            try {
                injection = workspace.getInjectionDiv ? workspace.getInjectionDiv() : null;
            } catch (error) {
                injection = null;
            }
            if (injection && host.contains(injection)) return workspace;
        }
        return null;
    }

    function workspaceAt(clientX, clientY) {
        const element = document.elementFromPoint(clientX, clientY);
        if (!element) return null;
        if (element.closest && element.closest('.blocklyFlyout, .blocklyToolboxDiv, .blocklyWidgetDiv, .blocklyDropDownDiv')) {
            return null;
        }
        const host = element.closest ? element.closest('.blocks-host') : null;
        if (!host) return null;
        const workspace = findWorkspaceForHost(host);
        if (!workspace) return null;
        return {
            workspace: workspace,
            point: clientToWorkspace(workspace, clientX, clientY)
        };
    }

    function targetName(ctx, targetId) {
        try {
            const list = ctx.editor.targets.list();
            const target = list.find(function (item) { return item.id === targetId; });
            if (target) return target.isStage ? '舞台' : target.name;
        } catch (error) {
            // ignore
        }
        return '';
    }

    function workspaceInfo(ctx, workspace) {
        let targetId = null;
        try {
            const list = ctx.editor.workspaces.list();
            const entry = list.find(function (item) { return item.workspace === workspace; });
            if (entry) targetId = entry.targetId;
        } catch (error) {
            // ignore
        }
        if (!targetId) {
            try {
                targetId = ctx.editor.targets.currentId();
            } catch (error) {
                targetId = null;
            }
        }
        return {
            workspace: workspace,
            targetId: targetId,
            targetName: targetName(ctx, targetId)
        };
    }

    function isVisible(workspace) {
        try {
            const injection = workspace.getInjectionDiv ? workspace.getInjectionDiv() : null;
            if (!injection) return false;
            const rect = injection.getBoundingClientRect();
            return rect.width > 40 && rect.height > 40;
        } catch (error) {
            return false;
        }
    }

    function activeWorkspace(ctx) {
        const B = blockly();
        let workspace = null;
        try {
            if (B && typeof B.keyboardWorkspace_ === 'function') workspace = B.keyboardWorkspace_();
        } catch (error) {
            workspace = null;
        }
        if (workspace && !workspace.isFlyout && isVisible(workspace)) {
            return workspaceInfo(ctx, workspace);
        }
        try {
            const currentId = ctx.editor.targets.currentId();
            const list = ctx.editor.workspaces.list();
            const exact = list.find(function (item) {
                return item.targetId === currentId && item.workspace && isVisible(item.workspace);
            });
            if (exact) return workspaceInfo(ctx, exact.workspace);
            const any = list.find(function (item) {
                return item.workspace && isVisible(item.workspace);
            });
            if (any) return workspaceInfo(ctx, any.workspace);
        } catch (error) {
            // ignore
        }
        if (B && typeof B.getMainWorkspace === 'function') {
            const main = B.getMainWorkspace();
            if (main && !main.isFlyout) return workspaceInfo(ctx, main);
        }
        return null;
    }

    function centerPoint(workspace) {
        try {
            const metrics = workspace.getMetrics ? workspace.getMetrics() : null;
            const scale = Number(workspace.scale) || 1;
            if (metrics) {
                return {
                    x: (Number(metrics.viewLeft) || 0) + ((Number(metrics.viewWidth) || 600) / scale) * 0.35,
                    y: (Number(metrics.viewTop) || 0) + ((Number(metrics.viewHeight) || 400) / scale) * 0.25
                };
            }
        } catch (error) {
            // ignore
        }
        return {x: 24, y: 24};
    }

    GBP.Blocks = {
        FIELD_KINDS: FIELD_KINDS,
        parseXml: parseXml,
        normalizeXml: normalizeXml,
        serializeBlock: serializeBlock,
        previewOf: previewOf,
        countOf: countOf,
        colorOf: colorOf,
        assetRefs: assetRefs,
        rewriteAssetNames: rewriteAssetNames,
        unknownTypes: unknownTypes,
        bindVariables: bindVariables,
        paste: paste,
        clientToWorkspace: clientToWorkspace,
        workspaceAt: workspaceAt,
        workspaceInfo: workspaceInfo,
        activeWorkspace: activeWorkspace,
        centerPoint: centerPoint,
        targetName: targetName
    };
})();

// ---- src/thumb.js ----
/*
 * 积木缩略图
 *
 * 不去自己画积木（帽子、C 形口、缺口、下拉框、图标，画多少都差一点），
 * 而是把工作区里已经渲染好的积木 SVG 复制一份：
 *   1. 去掉根节点的 translate（那是它在工作区里的位置）
 *   2. 文字颜色/字体来自外层 CSS，克隆出去会丢，逐个压成内联 style
 *   3. 用 getBBox 算一个紧贴内容的 viewBox
 * 结果是一张独立 SVG：只留 viewBox，不带宽高，插到哪儿就按容器大小缩放
 * （卡片里当缩略图、弹窗里放大都用同一份，矢量不会糊）。
 */
(function () {
    'use strict';

    // 只挑影响外观的属性。fill 单独处理：说明文字跟主题走，输入参数保留原色。
    const TEXT_STYLES = [
        'font-family', 'font-size', 'font-weight', 'font-style',
        'letter-spacing', 'text-anchor', 'dominant-baseline'
    ];
    /*
     * 积木上的说明文字（"当/被点击/移动/步"这些）用编辑器主题里的文字颜色。
     * 编辑器当前就是 --g-text；万一以后有了专门的积木文字变量，会优先用它。
     */
    const LABEL_FILL = 'var(--g-block-text, var(--g-text, #ffffff))';
    const MAX_BLOCKS = 80;
    const MAX_CHARS = 400 * 1024;
    const PAD = 3;

    /* 输入参数（数字、文字、下拉）的文本在 g.blocklyEditableText 里，其余都是说明文字 */
    function isInputText(node, root) {
        let parent = node.parentNode;
        while (parent && parent !== root) {
            const cls = parent.getAttribute ? parent.getAttribute('class') : '';
            if (cls && cls.indexOf('blocklyEditableText') >= 0) return true;
            parent = parent.parentNode;
        }
        return false;
    }

    /*
     * 注意：不能按「标签 + class」缓存样式。
     * 积木里所有文字都是 text.blocklyText，但颜色并不一样——
     * 说明文字是白的、输入参数是深色的，缓存会让它们互相污染。
     */
    function textStyle(node, win, isLabel) {
        let css = '';
        try {
            const computed = win.getComputedStyle(node);
            TEXT_STYLES.forEach(function (name) {
                const value = computed.getPropertyValue(name);
                if (value) css += name + ':' + value + ';';
            });
            if (isLabel) {
                css += 'fill:' + LABEL_FILL + ';';
            } else {
                const fill = computed.getPropertyValue('fill');
                if (fill) css += 'fill:' + fill + ';';
                const alpha = computed.getPropertyValue('fill-opacity');
                if (alpha && alpha !== '1') css += 'fill-opacity:' + alpha + ';';
            }
        } catch (error) {
            css = '';
        }
        return css;
    }

    /*
     * block: 已经渲染在工作区里的 Blockly 积木
     * 返回 SVG 源码；拿不到就返回空串，调用方退回文字预览。
     */
    function blockSvg(block, options) {
        const opts = options || {};
        if (!block || typeof block.getSvgRoot !== 'function') return '';

        let root = null;
        let box = null;
        try {
            const limit = Number(opts.maxBlocks) || MAX_BLOCKS;
            const children = typeof block.getDescendants === 'function' ? block.getDescendants(false) : [];
            if (children.length > limit) return '';
            root = block.getSvgRoot();
            if (!root) return '';
            box = typeof root.getBBox === 'function' ? root.getBBox() : null;
        } catch (error) {
            return '';
        }
        if (!box || !(box.width > 2) || !(box.height > 2)) return '';

        const doc = root.ownerDocument;
        const win = doc && doc.defaultView;
        if (!doc || !win || typeof win.XMLSerializer !== 'function') return '';

        let clone = null;
        try {
            clone = root.cloneNode(true);
            clone.removeAttribute('transform');
            clone.removeAttribute('style');
            clone.removeAttribute('data-id');
        } catch (error) {
            return '';
        }

        const sources = Array.prototype.slice.call(root.querySelectorAll('text,tspan'));
        const targets = Array.prototype.slice.call(clone.querySelectorAll('text,tspan'));
        for (let i = 0; i < sources.length; i += 1) {
            if (!targets[i]) continue;
            const css = textStyle(sources[i], win, !isInputText(sources[i], root));
            if (css) targets[i].setAttribute('style', css);
        }

        // 图标可能是相对路径，换成绝对地址，脱离原位置后还能找到图
        const images = clone.querySelectorAll('image');
        for (let j = 0; j < images.length; j += 1) {
            ['href', 'xlink:href'].forEach(function (name) {
                const href = images[j].getAttribute(name);
                if (!href || /^data:/i.test(href) || /^https?:/i.test(href)) return;
                try {
                    images[j].setAttribute(name, new URL(href, doc.baseURI).href);
                } catch (error) {
                    // 换不了就留着原样
                }
            });
        }

        let inner = '';
        try {
            inner = new win.XMLSerializer().serializeToString(clone);
        } catch (error) {
            return '';
        }
        // 去掉可能带出来的 XML 声明，免得外面再包一层时冲突
        inner = inner.replace(/^<\?xml[^>]*>\s*/i, '');

        const x = Math.floor(box.x - PAD);
        const y = Math.floor(box.y - PAD);
        const width = Math.ceil(box.width + PAD * 2);
        const height = Math.ceil(box.height + PAD * 2);

        // 不带 width/height：交给外面的 CSS 撑满，卡片里当缩略图、弹窗里放大都用同一份
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
            'viewBox="' + x + ' ' + y + ' ' + width + ' ' + height + '" ' +
            'preserveAspectRatio="xMidYMid meet">' +
            inner +
            '</svg>';

        if (svg.length > (Number(opts.maxChars) || MAX_CHARS)) return '';
        return svg;
    }

    /*
     * 渲染时再刷一遍说明文字的颜色。
     * 这样即使是以前存下来的老缩略图（那时候颜色写错了），也能跟着主题走；
     * 换主题后重新打开面板也会立刻跟着变。
     */
    function applyThemeText(svg) {
        if (!svg || typeof svg.querySelectorAll !== 'function') return svg;
        const nodes = svg.querySelectorAll('text,tspan');
        for (let i = 0; i < nodes.length; i += 1) {
            const node = nodes[i];
            if (isInputText(node, svg)) continue;
            const style = String(node.getAttribute('style') || '').replace(/fill:[^;]*;?/g, '');
            node.setAttribute('style', style + 'fill:' + LABEL_FILL + ';');
        }
        return svg;
    }

    GBP.Thumb = {
        blockSvg: blockSvg,
        applyThemeText: applyThemeText
    };
})();

// ---- src/assets.js ----
/*
 * 本地背包 · 素材读取与导入
 *
 * 读：从 scratch-vm 的 costume/sound 对象上取字节，绝不修改原对象。
 * 写：优先走编辑器 SDK 的 assets.import（带权限、撤销、协作保护），
 *     它接受一个 File，返回实际使用的名字（重名时编辑器会改名）。
 */
(function () {
    'use strict';

    function costumesOf(target) {
        if (!target) return [];
        try {
            if (typeof target.getCostumes === 'function') return target.getCostumes();
            if (target.sprite && Array.isArray(target.sprite.costumes)) return target.sprite.costumes;
            if (Array.isArray(target.costumes)) return target.costumes;
        } catch (error) {
            // ignore
        }
        return [];
    }

    function soundsOf(target) {
        if (!target) return [];
        try {
            if (typeof target.getSounds === 'function') return target.getSounds();
            if (target.sprite && Array.isArray(target.sprite.sounds)) return target.sprite.sounds;
            if (Array.isArray(target.sounds)) return target.sounds;
        } catch (error) {
            // ignore
        }
        return [];
    }

    function describeCostume(costume, isBackdrop) {
        return {
            kind: 'costume',
            name: String(costume.name || '造型'),
            dataFormat: String(costume.dataFormat || 'png').toLowerCase(),
            bitmapResolution: Number(costume.bitmapResolution) || 1,
            rotationCenterX: Number(costume.rotationCenterX) || 0,
            rotationCenterY: Number(costume.rotationCenterY) || 0,
            isBackdrop: !!isBackdrop
        };
    }

    function describeSound(sound) {
        return {
            kind: 'sound',
            name: String(sound.name || '声音'),
            dataFormat: String(sound.dataFormat || 'wav').toLowerCase(),
            rate: Number(sound.rate) || 0,
            sampleCount: Number(sound.sampleCount) || 0
        };
    }

    async function readBytes(asset) {
        if (!asset) throw new Error('这个素材没有数据');
        let data = asset.data;
        if (data == null && typeof asset.encodeDataURI === 'function') {
            const uri = await asset.encodeDataURI();
            return GBP.bytesFromDataUri(uri);
        }
        const bytes = GBP.toUint8(data);
        if (!bytes) throw new Error('这个素材的格式读不出来');
        return bytes;
    }

    /*
     * 解析拖放载荷。编辑器里有两套原生拖放：
     *   application/x-gandi-asset        资源库 / 部分素材面板，JSON 直接放在这个类型里
     *   application/x-gandi-tree         角色栏拖动，JSON 放在基础类型里
     *   application/x-gandi-tree-costume 只是标记类型，值是 "1"
     *   application/x-gandi-tree-sound   同上
     * 真正的内容都是 {kind, fromTargetId, index, name}。
     */
    const ASSET_MIMES = [
        'application/x-gandi-asset',
        'application/x-gandi-tree'
    ];

    function typeList(dataTransfer) {
        try {
            return Array.prototype.map.call(dataTransfer.types || [], function (type) {
                return String(type).toLowerCase();
            });
        } catch (error) {
            return [];
        }
    }

    function hasAssetPayload(dataTransfer) {
        if (!dataTransfer) return false;
        const types = typeList(dataTransfer);
        return types.indexOf('application/x-gandi-asset') >= 0 ||
            types.indexOf('application/x-gandi-tree-costume') >= 0 ||
            types.indexOf('application/x-gandi-tree-sound') >= 0;
    }

    function readAssetPayload(dataTransfer) {
        if (!dataTransfer) return null;
        for (const mime of ASSET_MIMES) {
            let raw = '';
            try {
                raw = dataTransfer.getData(mime);
            } catch (error) {
                raw = '';
            }
            if (!raw) continue;
            try {
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed.fromTargetId !== 'string') continue;
                let kind = parsed.kind;
                if (kind !== 'costume' && kind !== 'sound') continue;
                return {
                    kind: kind,
                    fromTargetId: parsed.fromTargetId,
                    index: Number(parsed.index),
                    name: String(parsed.name || '')
                };
            } catch (error) {
                // 换下一种 mime
            }
        }
        return null;
    }

    function resolveAsset(ctx, payload) {
        if (!payload || !payload.fromTargetId) return null;
        let target = null;
        try {
            target = ctx.vm.runtime.getTargetById(payload.fromTargetId);
        } catch (error) {
            target = null;
        }
        if (!target) return null;
        const list = payload.kind === 'sound' ? soundsOf(target) : costumesOf(target);
        let item = Number.isInteger(payload.index) ? list[payload.index] : null;
        if (!item && payload.name) {
            item = list.find(function (entry) { return entry.name === payload.name; }) || null;
        }
        if (!item) return null;
        return {
            kind: payload.kind,
            target: target,
            item: item,
            meta: payload.kind === 'sound'
                ? describeSound(item)
                : describeCostume(item, !!target.isStage)
        };
    }

    function fileFrom(asset) {
        const bytes = asset.bytes instanceof Uint8Array ? asset.bytes : GBP.toUint8(asset.bytes);
        const name = GBP.safeFileName(asset.name, asset.dataFormat);
        const type = GBP.mimeOf(asset.dataFormat);
        try {
            return new File([bytes], name, {type: type});
        } catch (error) {
            // 极老的浏览器没有 File 构造器
            const blob = new Blob([bytes], {type: type});
            blob.name = name;
            return blob;
        }
    }

    async function importAsset(ctx, targetId, asset) {
        if (!targetId) throw new Error('没有选中要放进去的角色');
        if (!asset) throw new Error('背包条目缺少素材');
        const api = ctx.editor;
        if (!api || !api.assets || typeof api.assets.import !== 'function') {
            throw new Error('当前编辑器不支持导入素材（assets.import 不可用）');
        }
        const file = fileFrom(asset);
        const name = await api.assets.import(targetId, asset.kind, file);
        return String(name || asset.name || '素材');
    }

    function targetLabel(ctx, targetId) {
        try {
            const target = ctx.editor.targets.list().find(function (entry) { return entry.id === targetId; });
            if (target) return target.isStage ? '舞台' : '「' + target.name + '」';
        } catch (error) {
            // ignore
        }
        return '当前角色';
    }

    GBP.Assets = {
        costumesOf: costumesOf,
        soundsOf: soundsOf,
        describeCostume: describeCostume,
        describeSound: describeSound,
        readBytes: readBytes,
        hasAssetPayload: hasAssetPayload,
        readAssetPayload: readAssetPayload,
        resolveAsset: resolveAsset,
        importAsset: importAsset,
        targetLabel: targetLabel
    };
})();

// ---- src/panel.js ----
/*
 * 本地背包 · 面板 UI
 *
 * 只用原生 DOM，不依赖 React。面板里所有拖放都用 HTML5 原生 DnD：
 *   - 往外拖：card[draggable] 触发 dragstart，带 application/x-gandi-backpack-item
 *   - 往里拖：捕获 dragover/drop，读 application/x-gandi-* 或 Files
 * 面板外的落点由 plugin.js 的 document 级监听处理。
 */
(function () {
    'use strict';

    const MIME_ITEM = 'application/x-gandi-backpack-item';

    const ICONS = {
        backpack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 8V6a4 4 0 0 1 8 0v2"/><path d="M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><path d="M9 13h6"/><path d="M9 17h4"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 12h10l1-12"/><path d="M10 11v5M14 11v5"/></svg>',
        pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m5 19 1-4L16 5l3 3L9 18l-4 1Z"/><path d="m14 7 3 3"/></svg>',
        blocks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="6" rx="1.6"/><rect x="6" y="14" width="8" height="6" rx="1.6"/><path d="M11 7h5a3 3 0 0 1 3 3v4"/></svg>',
        costume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4a3 3 0 0 0-3 3v1L5 9v4h2v7h10v-7h2V9l-4-1V7a3 3 0 0 0-3-3Z"/></svg>',
        sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6L8 10H4Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6 18 18"/><path d="M18 6 6 18"/></svg>',
        expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H5a1 1 0 0 0-1 1v4"/><path d="M15 20h4a1 1 0 0 0 1-1v-4"/><path d="M4 15v4a1 1 0 0 0 1 1h4"/><path d="M20 9V5a1 1 0 0 0-1-1h-4"/></svg>',
        empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 8V6a4 4 0 0 1 8 0v2"/><path d="M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><path d="M9 16h6"/></svg>'
    };

    const STYLE_ID = 'gbp-panel-style';

    // 主题变量要在两处生效：面板本身、以及挂到 body 上的放大预览层
    const THEME = [
        '--gbp-bg:var(--g-panel,#23252b);',
        '--gbp-text:var(--g-text,#e8e8ea);',
        '--gbp-dim:var(--g-text-dim,#9aa0a6);',
        '--gbp-line:var(--g-line,#35383f);',
        '--gbp-accent:var(--g-accent,#ffe600);'
    ].join('');

    function icon(name, size) {
        const svg = ICONS[name] || ICONS.blocks;
        return svg.replace('<svg ', '<svg width="' + (size || 14) + '" height="' + (size || 14) + '" ');
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    const KIND_LABEL = {blocks: '代码堆', costume: '造型', sound: '声音'};

    function soundSeconds(asset) {
        const rate = Number(asset && asset.rate) || 0;
        const count = Number(asset && asset.sampleCount) || 0;
        if (!rate || !count) return 0;
        return count / rate;
    }

    function soundLength(asset) {
        const seconds = soundSeconds(asset);
        if (!seconds) return '';
        if (seconds >= 60) return (seconds / 60).toFixed(1) + ' 分';
        return seconds.toFixed(seconds < 10 ? 2 : 1) + ' 秒';
    }

    function soundSummary(asset) {
        if (!asset) return '';
        const format = String(asset.dataFormat || '').toUpperCase();
        const length = soundLength(asset);
        return [format, length].filter(Boolean).join(' · ') || '声音';
    }

    function makeStyle() {
        return [
            '.gbp-root{',
            THEME,
            'display:flex;flex-direction:column;height:100%;min-height:240px;min-width:0;',
            'background:var(--gbp-bg);color:var(--gbp-text);font-size:12px;line-height:1.45;',
            'user-select:none;-webkit-user-select:none;overflow:hidden;',
            '}',
            '.gbp-head{display:flex;flex-direction:column;gap:8px;padding:10px 10px 9px;border-bottom:1px solid var(--gbp-line);flex:none;}',
            '.gbp-title-row{display:flex;align-items:center;gap:7px;min-height:20px;}',
            '.gbp-title{display:flex;align-items:center;gap:6px;font-weight:600;font-size:13px;letter-spacing:.2px;}',
            '.gbp-title .gbp-ico{display:inline-flex;color:var(--gbp-accent);}',
            '.gbp-count{color:var(--gbp-dim);font-size:11px;}',
            '.gbp-spacer{flex:1;}',
            '.gbp-iconbtn{width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;',
            'border:1px solid transparent;border-radius:6px;background:transparent;color:var(--gbp-dim);cursor:pointer;padding:0;}',
            '.gbp-iconbtn:hover{background:rgba(255,255,255,.07);color:var(--gbp-text);border-color:var(--gbp-line);}',
            '.gbp-search{position:relative;display:flex;align-items:center;}',
            '.gbp-search svg{position:absolute;left:8px;color:var(--gbp-dim);pointer-events:none;}',
            '.gbp-search input{width:100%;height:28px;padding:0 8px 0 27px;border-radius:7px;border:1px solid var(--gbp-line);',
            'background:rgba(0,0,0,.16);color:var(--gbp-text);font-size:12px;outline:none;box-sizing:border-box;user-select:text;}',
            '.gbp-search input:focus{border-color:var(--gbp-accent);}',
            '.gbp-tabs{display:flex;gap:5px;flex-wrap:wrap;}',
            '.gbp-tab{border:1px solid transparent;background:transparent;color:var(--gbp-dim);border-radius:999px;',
            'padding:2px 8px;font-size:11px;cursor:pointer;line-height:1.7;}',
            '.gbp-tab:hover{color:var(--gbp-text);background:rgba(255,255,255,.06);}',
            '.gbp-tab.is-on{color:var(--gbp-text);background:rgba(255,255,255,.1);border-color:var(--gbp-line);}',
            '.gbp-scroll{flex:1;min-height:0;overflow:auto;padding:10px;}',
            '.gbp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:8px;}',
            '.gbp-card{position:relative;display:flex;flex-direction:column;gap:6px;min-width:0;padding:7px;',
            'border:1px solid var(--gbp-line);border-radius:8px;background:rgba(255,255,255,.035);cursor:grab;',
            'transition:border-color .12s,background .12s,transform .12s;outline:none;}',
            '.gbp-card:hover{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.22);}',
            '.gbp-card:focus-visible{border-color:var(--gbp-accent);}',
            '.gbp-card:active{cursor:grabbing;}',
            '.gbp-card.is-drag{opacity:.45;}',
            '.gbp-card.is-over{border-color:var(--gbp-accent);box-shadow:0 0 0 1px var(--gbp-accent);background:rgba(255,230,0,.08);}',
            '.gbp-thumb{position:relative;height:64px;border-radius:6px;overflow:hidden;background:rgba(0,0,0,.22);',
            'display:flex;align-items:center;justify-content:center;flex:none;}',
            '.gbp-thumb img{max-width:100%;max-height:100%;object-fit:contain;display:block;user-select:none;-webkit-user-drag:none;}',
            '.gbp-thumb .gbp-fallback{color:var(--gbp-dim);display:flex;align-items:center;justify-content:center;}',
            '.gbp-kind-blocks .gbp-thumb{height:84px;}',
            '.gbp-code{padding:5px 6px;align-items:stretch;justify-content:flex-start;border-left:3px solid var(--gbp-code-color,#4c97ff);}',
            '.gbp-code.has-shot{padding:5px 7px;align-items:center;justify-content:center;}',
            '.gbp-code.has-shot .gbp-shot{width:100%;height:100%;display:block;}',
            '.gbp-code-lines{display:flex;flex-direction:column;gap:2px;overflow:hidden;width:100%;}',
            '.gbp-code-line{font-size:9px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;',
            'color:rgba(255,255,255,.88);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}',
            '.gbp-audio{color:var(--gbp-dim);flex-direction:column;gap:3px;font-size:10px;}',
            '.gbp-info{min-width:0;display:flex;flex-direction:column;gap:1px;}',
            '.gbp-name{font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.5;}',
            '.gbp-sub{font-size:9.5px;color:var(--gbp-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
            '.gbp-tags{display:flex;gap:3px;flex-wrap:wrap;margin-top:1px;}',
            '.gbp-tag{font-size:9px;line-height:1.5;padding:0 4px;border-radius:4px;background:rgba(255,255,255,.09);color:var(--gbp-dim);}',
            '.gbp-actions{position:absolute;top:4px;right:4px;display:flex;gap:2px;opacity:0;transition:opacity .12s;}',
            '.gbp-card:hover .gbp-actions,.gbp-card:focus-within .gbp-actions{opacity:1;}',
            '.gbp-actions .gbp-iconbtn{width:22px;height:22px;background:rgba(12,14,18,.72);border-color:rgba(255,255,255,.12);color:rgba(255,255,255,.82);}',
            '.gbp-actions .gbp-iconbtn:hover{background:rgba(12,14,18,.95);color:#fff;}',
            '.gbp-rename{width:100%;box-sizing:border-box;font-size:11.5px;font-weight:600;padding:1px 4px;border-radius:4px;',
            'border:1px solid var(--gbp-accent);background:rgba(0,0,0,.35);color:var(--gbp-text);outline:none;user-select:text;}',
            '.gbp-empty{border:1px dashed var(--gbp-line);border-radius:10px;padding:26px 14px;text-align:center;color:var(--gbp-dim);',
            'display:flex;flex-direction:column;align-items:center;gap:8px;}',
            '.gbp-empty .gbp-ico{opacity:.5;}',
            '.gbp-empty b{color:var(--gbp-text);font-weight:600;font-size:12px;}',
            '.gbp-empty span{font-size:10.5px;line-height:1.7;}',
            '.gbp-loading{padding:28px 10px;text-align:center;color:var(--gbp-dim);font-size:11px;}',
            '.gbp-foot{flex:none;padding:7px 10px;border-top:1px solid var(--gbp-line);color:var(--gbp-dim);font-size:9.5px;',
            'display:flex;align-items:center;gap:6px;justify-content:space-between;}',
            '.gbp-foot .gbp-warn{color:#e5a23c;}',
            '.gbp-root.is-drop{box-shadow:inset 0 0 0 2px var(--gbp-accent);}',
            '.gbp-root.is-drop .gbp-scroll{background:rgba(255,230,0,.03);}',
            '.gbp-scroll::-webkit-scrollbar{width:8px;height:8px;}',
            '.gbp-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.14);border-radius:4px;}',
            '@media (max-width:260px){.gbp-grid{grid-template-columns:1fr;}}',

            /* ---- 放大预览 ---- */
            '.gbp-view{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;',
            'padding:24px;background:rgba(5,7,11,.66);opacity:0;transition:opacity .14s;',
            THEME,
            'font-family:inherit;font-size:12px;line-height:1.5;color:var(--gbp-text);',
            'user-select:none;-webkit-user-select:none;}',
            '.gbp-view.is-on{opacity:1;}',
            '.gbp-view-box{width:min(760px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;',
            'border:1px solid var(--gbp-line);border-radius:12px;background:var(--gbp-bg);',
            'box-shadow:0 26px 70px rgba(0,0,0,.6);transform:translateY(8px) scale(.99);transition:transform .16s;}',
            '.gbp-view.is-on .gbp-view-box{transform:none;}',
            '.gbp-view-head{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid var(--gbp-line);flex:none;}',
            '.gbp-view-title{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}',
            '.gbp-view-badge{font-size:10px;padding:1px 7px;border-radius:999px;background:rgba(255,255,255,.1);color:var(--gbp-dim);flex:none;}',
            '.gbp-view-name{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
            '.gbp-view-nameinput{flex:1;min-width:0;font-size:13px;font-weight:600;padding:2px 6px;border-radius:5px;',
            'border:1px solid var(--gbp-accent);background:rgba(0,0,0,.35);color:var(--gbp-text);outline:none;user-select:text;}',
            '.gbp-view-stage{position:relative;flex:none;height:min(56vh,440px);min-height:200px;overflow:hidden;',
            'cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;',
            'background:repeating-conic-gradient(rgba(255,255,255,.028) 0% 25%,transparent 0% 50%) 50%/16px 16px;}',
            '.gbp-view-stage.is-panning{cursor:grabbing;}',
            '.gbp-view-canvas{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform-origin:0 0;}',
            '.gbp-view-canvas .gbp-shot{width:100%;height:100%;display:block;}',
            '.gbp-view-canvas img{max-width:100%;max-height:100%;object-fit:contain;display:block;}',
            '.gbp-zoom{position:absolute;right:10px;bottom:10px;display:flex;align-items:center;gap:2px;padding:4px;',
            'border-radius:8px;background:rgba(10,12,18,.78);border:1px solid var(--gbp-line);}',
            '.gbp-zoom button{width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:var(--gbp-text);',
            'font-size:13px;line-height:1;cursor:pointer;padding:0;}',
            '.gbp-zoom button:hover{background:rgba(255,255,255,.14);}',
            '.gbp-zoom span{min-width:42px;text-align:center;font-size:10.5px;color:var(--gbp-dim);}',
            '.gbp-zoom .gbp-zoom-fit{width:auto;padding:0 8px;font-size:11px;}',
            '.gbp-view-lines{display:flex;flex-direction:column;gap:6px;align-self:flex-start;width:100%;}',
            '.gbp-view-line{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.6;',
            'padding:7px 10px;border-radius:0 6px 6px 0;background:rgba(255,255,255,.06);',
            'border-left:3px solid var(--gbp-code-color,#4c97ff);}',
            '.gbp-view-sound{display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--gbp-dim);}',
            '.gbp-view-sound .gbp-big{color:var(--gbp-text);opacity:.8;line-height:0;}',
            '.gbp-view-meta{display:grid;grid-template-columns:auto 1fr;gap:5px 14px;margin:0;padding:10px 14px;',
            'border-top:1px solid var(--gbp-line);font-size:11px;flex:none;}',
            '.gbp-view-meta dt{color:var(--gbp-dim);white-space:nowrap;}',
            '.gbp-view-meta dd{margin:0;color:var(--gbp-text);word-break:break-word;}',
            '.gbp-view-foot{display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--gbp-line);flex:none;}',
            '.gbp-view-foot .gbp-hint{color:var(--gbp-dim);font-size:10px;flex:1;min-width:0;}',
            '.gbp-btn{height:26px;padding:0 11px;border-radius:6px;border:1px solid var(--gbp-line);background:rgba(255,255,255,.06);',
            'color:var(--gbp-text);font-size:11px;cursor:pointer;white-space:nowrap;}',
            '.gbp-btn:hover{background:rgba(255,255,255,.13);}',
            '.gbp-btn.is-danger{color:#ff9a9a;border-color:rgba(255,120,120,.32);}',
            '.gbp-btn.is-danger:hover{background:rgba(255,80,80,.16);}'
        ].join('');
    }

    function Panel(app) {
        this.app = app;
        this.host = null;
        this.grid = null;
        this.empty = null;
        this.count = null;
        this.tabs = null;
        this.search = null;
        this.status = null;
        this.filter = 'all';
        this.query = '';
        this.items = [];
        this.urls = [];
        this.thumbs = {};
        this.shots = {};
        this.hydrating = {};
        this.loadingNode = null;
        this.closed = false;
        this.preview = null;
        this.previewKey = null;
        this.audio = null;
        this.skipClick = false;
        this.onSearchInput = GBP.debounce(this.applySearch.bind(this), 110);
    }

    Panel.prototype.mount = function (host) {
        this.host = host;
        host.classList.add('gbp-root');
        host.style.height = '100%';
        host.innerHTML = '';
        if (!document.getElementById(STYLE_ID)) {
            const style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = makeStyle();
            document.head.appendChild(style);
        }
        this.build();
        this.bindPanelDrops();
        this.setItems(this.app.state.items, this.app.state.ready);
    };

    Panel.prototype.unmount = function () {
        this.closed = true;
        this.closePreview();
        this.urls.forEach(function (url) {
            try { URL.revokeObjectURL(url); } catch (error) { /* ignore */ }
        });
        this.urls = [];
        if (this.host) {
            this.host.innerHTML = '';
            this.host.classList.remove('gbp-root', 'is-drop');
        }
        this.host = null;
    };

    Panel.prototype.build = function () {
        const self = this;
        const host = this.host;

        const head = element('div', 'gbp-head');
        const titleRow = element('div', 'gbp-title-row');
        const title = element('div', 'gbp-title');
        const titleIcon = element('span', 'gbp-ico');
        titleIcon.innerHTML = icon('backpack', 15);
        title.appendChild(titleIcon);
        title.appendChild(document.createTextNode('本地背包'));
        this.count = element('span', 'gbp-count', '');
        titleRow.appendChild(title);
        titleRow.appendChild(this.count);
        titleRow.appendChild(element('div', 'gbp-spacer'));

        const clear = element('button', 'gbp-iconbtn');
        clear.type = 'button';
        clear.title = '清空背包';
        clear.innerHTML = icon('trash', 14);
        clear.addEventListener('click', function () { self.app.clearAll(); });
        titleRow.appendChild(clear);
        head.appendChild(titleRow);

        const search = element('div', 'gbp-search');
        search.innerHTML = icon('search', 13);
        this.search = document.createElement('input');
        this.search.type = 'search';
        this.search.placeholder = '搜索背包';
        this.search.spellcheck = false;
        this.search.addEventListener('input', function () {
            self.onSearchInput(self.search.value);
        });
        search.appendChild(this.search);
        head.appendChild(search);

        this.tabs = element('div', 'gbp-tabs');
        this.tabButtons = {};
        [['all', '全部'], ['blocks', '积木'], ['costume', '造型'], ['sound', '声音']].forEach(function (entry) {
            const button = element('button', 'gbp-tab' + (entry[0] === 'all' ? ' is-on' : ''), entry[1]);
            button.type = 'button';
            button.dataset.filter = entry[0];
            button.addEventListener('click', function () {
                self.filter = entry[0];
                Object.keys(self.tabButtons).forEach(function (key) {
                    self.tabButtons[key].classList.toggle('is-on', key === entry[0]);
                });
                self.renderGrid();
            });
            self.tabButtons[entry[0]] = button;
            self.tabs.appendChild(button);
        });
        head.appendChild(this.tabs);
        host.appendChild(head);

        const scroll = element('div', 'gbp-scroll');
        this.grid = element('div', 'gbp-grid');
        this.empty = element('div', 'gbp-empty');
        this.loading = element('div', 'gbp-loading', '正在读取本地背包…');
        this.loading.style.display = 'none';
        scroll.appendChild(this.loading);
        scroll.appendChild(this.grid);
        scroll.appendChild(this.empty);
        host.appendChild(scroll);
        this.scroll = scroll;

        const foot = element('div', 'gbp-foot');
        this.status = element('span', 'gbp-status', '拖入即复制 · 拖出也是复制');
        const version = element('span', '', 'v1.3');
        foot.appendChild(this.status);
        foot.appendChild(version);
        host.appendChild(foot);

        this.grid.addEventListener('dragstart', this.onCardDragStart.bind(this));
        this.grid.addEventListener('dragend', this.onCardDragEnd.bind(this));
        this.grid.addEventListener('click', this.onGridClick.bind(this));
        this.grid.addEventListener('keydown', function (event) {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const card = event.target.closest ? event.target.closest('.gbp-card') : null;
            if (!card) return;
            event.preventDefault();
            const item = self.app.itemById(card.dataset.id);
            if (item) self.openPreview(item);
        });
    };

    Panel.prototype.setItems = function (items, ready) {
        this.items = Array.isArray(items) ? items : [];
        this.ready = ready !== false;
        if (!this.host) return;
        this.count.textContent = this.items.length ? String(this.items.length) : '';
        this.updateTabs();
        this.renderGrid();
    };

    Panel.prototype.setReady = function (ready) {
        this.ready = !!ready;
        if (this.host) this.renderGrid();
    };

    Panel.prototype.setStatus = function (text, kind) {
        if (!this.status) return;
        this.status.textContent = text;
        this.status.className = 'gbp-status' + (kind === 'warn' ? ' gbp-warn' : '');
    };

    Panel.prototype.updateTabs = function () {
        if (!this.tabButtons) return;
        const counts = {all: this.items.length, blocks: 0, costume: 0, sound: 0};
        this.items.forEach(function (item) {
            if (counts[item.kind] != null) counts[item.kind] += 1;
        });
        Object.keys(this.tabButtons).forEach(function (key) {
            const button = this.tabButtons[key];
            const base = key === 'all' ? '全部' : key === 'blocks' ? '积木' : key === 'costume' ? '造型' : '声音';
            button.textContent = base + (counts[key] ? ' ' + counts[key] : '');
        }, this);
    };

    Panel.prototype.applySearch = function (value) {
        this.query = String(value || '').trim().toLowerCase();
        this.renderGrid();
    };

    Panel.prototype.visibleItems = function () {
        const self = this;
        return this.items.filter(function (item) {
            if (self.filter !== 'all' && item.kind !== self.filter) return false;
            if (!self.query) return true;
            const haystack = [
                item.name,
                item.source,
                item.kind === 'blocks' ? '积木 代码堆' : item.kind === 'costume' ? '造型 背景' : '声音',
                (item.preview || []).join(' '),
                (item.assets || []).map(function (asset) { return asset.name; }).join(' ')
            ].join(' ').toLowerCase();
            return haystack.indexOf(self.query) >= 0;
        });
    };

    Panel.prototype.renderGrid = function () {
        if (!this.grid || this.closed) return;
        const items = this.visibleItems();
        this.grid.innerHTML = '';
        this.empty.innerHTML = '';

        if (!this.ready) {
            this.loading.style.display = '';
            this.grid.style.display = 'none';
            this.empty.style.display = 'none';
            return;
        }
        this.loading.style.display = 'none';
        this.grid.style.display = '';
        this.empty.style.display = '';

        if (!items.length) {
            const big = element('div', 'gbp-ico');
            big.innerHTML = icon('empty', 28);
            this.empty.appendChild(big);
            if (this.query) {
                this.empty.appendChild(element('b', '', '没有找到'));
                this.empty.appendChild(element('span', '', '换个关键词，或切到「全部」看看。'));
            } else {
                this.empty.appendChild(element('b', '', '背包还是空的'));
                this.empty.appendChild(element('span', '', '把工作区里的积木堆、造型、声音拖进来。'));
                this.empty.appendChild(element('span', '', '拖入只存副本，原对象不会消失。'));
            }
            this.empty.style.display = '';
            return;
        }
        this.empty.style.display = 'none';

        items.forEach(function (item) {
            this.grid.appendChild(this.buildCard(item));
        }, this);
    };

    Panel.prototype.buildCard = function (item) {
        const card = element('div', 'gbp-card gbp-kind-' + item.kind);
        card.dataset.id = item.id;
        card.dataset.kind = item.kind;
        card.setAttribute('draggable', 'true');
        card.tabIndex = 0;
        card.title = this.cardTitle(item);

        const thumb = element('div', 'gbp-thumb');
        if (item.kind === 'blocks') {
            thumb.classList.add('gbp-code');
            if (item.color) thumb.style.setProperty('--gbp-code-color', item.color);
            if (item.thumb) {
                // 拖进来时抄下来的真实积木样子
                thumb.classList.add('has-shot');
                if (!this.mountShot(thumb, item)) {
                    thumb.classList.remove('has-shot');
                    thumb.appendChild(this.buildCodeLines(item));
                }
            } else {
                // 老条目没有缩略图，退回三行文字预览
                thumb.appendChild(this.buildCodeLines(item));
            }
        } else if (item.kind === 'costume') {
            const fallback = element('div', 'gbp-fallback');
            fallback.innerHTML = icon('costume', 24);
            thumb.appendChild(fallback);
            const img = document.createElement('img');
            img.alt = '';
            img.draggable = false;
            img.style.display = 'none';
            img.addEventListener('load', function () { img.style.display = ''; fallback.style.display = 'none'; });
            thumb.appendChild(img);
            this.hydrateCostume(card, item, img);
        } else {
            thumb.classList.add('gbp-audio');
            const glyph = element('div', '');
            glyph.innerHTML = icon('sound', 22);
            thumb.appendChild(glyph);
            thumb.appendChild(element('span', '', String(item.assets && item.assets[0] ? item.assets[0].dataFormat : 'audio').toUpperCase()));
        }
        card.appendChild(thumb);

        const info = element('div', 'gbp-info');
        const name = element('div', 'gbp-name', item.name || '未命名');
        name.title = item.name || '';
        info.appendChild(name);
        info.appendChild(element('div', 'gbp-sub', this.subtitle(item)));
        const tags = this.tags(item);
        if (tags.length) {
            const tagRow = element('div', 'gbp-tags');
            tags.forEach(function (tag) { tagRow.appendChild(element('span', 'gbp-tag', tag)); });
            info.appendChild(tagRow);
        }
        card.appendChild(info);

        const actions = element('div', 'gbp-actions');
        const rename = element('button', 'gbp-iconbtn');
        rename.type = 'button';
        rename.dataset.act = 'rename';
        rename.title = '重命名';
        rename.innerHTML = icon('pencil', 13);
        const remove = element('button', 'gbp-iconbtn');
        remove.type = 'button';
        remove.dataset.act = 'delete';
        remove.title = '从背包删除';
        remove.innerHTML = icon('trash', 13);
        actions.appendChild(rename);
        actions.appendChild(remove);
        card.appendChild(actions);

        return card;
    };

    Panel.prototype.cardTitle = function (item) {
        const lines = [item.name || '未命名'];
        if (item.kind === 'blocks') lines.push((item.count || 0) + ' 块积木');
        if (item.source) lines.push('来自 ' + item.source);
        const assets = item.assets || [];
        if (item.kind === 'blocks' && assets.length) {
            lines.push('连带素材：' + assets.map(function (asset) { return asset.name; }).join('、'));
        }
        lines.push('拖到工作区或角色上即可复制');
        return lines.join('\n');
    };

    Panel.prototype.subtitle = function (item) {
        if (item.kind === 'blocks') {
            return '积木 · ' + (item.count || 0) + ' 块' + (item.source ? ' · ' + item.source : '');
        }
        if (item.kind === 'costume') {
            const format = item.assets && item.assets[0] ? String(item.assets[0].dataFormat || '').toUpperCase() : '';
            const backdrop = item.assets && item.assets[0] && item.assets[0].isBackdrop;
            return (backdrop ? '背景' : '造型') + (format ? ' · ' + format : '') + (item.source ? ' · ' + item.source : '');
        }
        const format = item.assets && item.assets[0] ? String(item.assets[0].dataFormat || '').toUpperCase() : '';
        return '声音' + (format ? ' · ' + format : '') + (item.source ? ' · ' + item.source : '');
    };

    Panel.prototype.tags = function (item) {
        const tags = [];
        if (item.kind === 'blocks') {
            const costumes = (item.assets || []).filter(function (asset) { return asset.kind === 'costume'; }).length;
            const sounds = (item.assets || []).filter(function (asset) { return asset.kind === 'sound'; }).length;
            if (costumes) tags.push('含 ' + costumes + ' 造型');
            if (sounds) tags.push('含 ' + sounds + ' 声音');
        } else if (item.createdAt) {
            tags.push(GBP.formatRelative(item.createdAt));
        }
        return tags;
    };

    /*
     * 积木缩略图存的是 SVG 源码。这里解析成 DOM 再插进去（不是 <img>）：
     * 字体、图标都用当前页面的上下文，和拖进来时长得一模一样；
     * 只留 viewBox，容器多大就画多大，弹窗里放大也是矢量。
     */
    function parseShot(text) {
        const holder = document.createElement('div');
        holder.innerHTML = String(text || '')
            .replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
        const svg = holder.querySelector('svg');
        if (!svg) return null;
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.removeAttribute('id');
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        svg.classList.add('gbp-shot');
        // 老缩略图里颜色是写死的，这里按当前主题刷一遍说明文字
        GBP.Thumb.applyThemeText(svg);
        return svg;
    }

    Panel.prototype.mountShot = function (container, item) {
        if (!container || !item || !item.thumb) return false;
        let template = this.shots[item.id];
        if (template === undefined) {
            template = parseShot(item.thumb);
            this.shots[item.id] = template;
        }
        if (!template) return false;
        container.appendChild(template.cloneNode(true));
        return true;
    };

    Panel.prototype.buildCodeLines = function (item) {
        const lines = element('div', 'gbp-code-lines');
        (item.preview && item.preview.length ? item.preview : ['代码堆']).slice(0, 3).forEach(function (line) {
            lines.appendChild(element('div', 'gbp-code-line', line));
        });
        return lines;
    };

    /* 造型/声音的二进制取出来转成 object URL，卡片和放大预览共用一份 */
    Panel.prototype.loadAssetUrl = function (item) {
        const self = this;
        if (this.thumbs[item.id]) return Promise.resolve(this.thumbs[item.id]);
        if (this.hydrating[item.id]) return this.hydrating[item.id];
        const asset = item.assets && item.assets[0];
        if (!asset || !asset.key) return Promise.resolve('');
        const task = this.app.store.getBytes(asset.key).then(function (bytes) {
            if (!bytes || self.closed) return '';
            const blob = new Blob([bytes], {type: GBP.mimeOf(asset.dataFormat)});
            const url = URL.createObjectURL(blob);
            self.urls.push(url);
            self.thumbs[item.id] = url;
            return url;
        }).catch(function (error) {
            console.warn('[本地背包] 读取素材数据失败', error);
            return '';
        });
        this.hydrating[item.id] = task;
        return task;
    };

    Panel.prototype.hydrateCostume = function (card, item, img) {
        const self = this;
        const asset = item.assets && item.assets[0];
        if (!asset || !asset.key) return;
        this.loadAssetUrl(item).then(function (url) {
            if (!url || self.closed) return;
            if (img.isConnected) img.src = url;
        });
    };

    /* ---------- 放大预览 ---------- */

    /*
     * 点卡片 → 在页面正中放大显示。
     * 层挂在 document.body 上（不能挂面板里，会被 overflow 裁掉），
     * 点遮罩、按 Esc、点关闭都能关；重命名和删除也能在这里做。
     */
    Panel.prototype.openPreview = function (item) {
        if (!item || !document.body) return;
        if (this.preview && this.preview.dataset.id === item.id) return;
        this.closePreview();

        const self = this;
        const root = element('div', 'gbp-view');
        root.dataset.id = item.id;

        const box = element('div', 'gbp-view-box');

        const head = element('div', 'gbp-view-head');
        const title = element('div', 'gbp-view-title');
        title.appendChild(element('span', 'gbp-view-badge', KIND_LABEL[item.kind] || '条目'));
        title.appendChild(element('span', 'gbp-view-name', item.name || '未命名'));
        head.appendChild(title);

        const rename = element('button', 'gbp-iconbtn');
        rename.type = 'button';
        rename.title = '重命名';
        rename.innerHTML = icon('pencil', 14);
        rename.addEventListener('click', function () { self.previewRename(item); });
        head.appendChild(rename);

        const close = element('button', 'gbp-iconbtn');
        close.type = 'button';
        close.title = '关闭（Esc）';
        close.innerHTML = icon('close', 15);
        close.addEventListener('click', function () { self.closePreview(); });
        head.appendChild(close);
        box.appendChild(head);

        const stage = element('div', 'gbp-view-stage');
        if (item.color) stage.style.setProperty('--gbp-code-color', item.color);
        const canvas = this.fillPreviewStage(stage, item);
        box.appendChild(stage);
        if (item.kind !== 'sound') {
            this.setupViewport(stage, canvas);
            stage.appendChild(this.buildZoomBar());
        }

        box.appendChild(this.previewMeta(item));

        const foot = element('div', 'gbp-view-foot');
        foot.appendChild(element('span', 'gbp-hint', item.kind === 'sound'
            ? '拖到角色上即可复制一份，背包里的这条不会消失'
            : '滚轮缩放 · 拖动平移 · 双击复位'));
        const remove = element('button', 'gbp-btn is-danger', '删除');
        remove.type = 'button';
        remove.addEventListener('click', function () {
            self.closePreview();
            self.app.removeItem(item);
        });
        foot.appendChild(remove);
        box.appendChild(foot);

        root.appendChild(box);
        root.addEventListener('click', function (event) {
            if (event.target === root) self.closePreview();
        });
        document.body.appendChild(root);
        this.preview = root;

        this.previewKey = function (event) {
            if (event.target && event.target.tagName === 'INPUT') return;
            if (event.key === 'Escape') {
                event.stopPropagation();
                self.closePreview();
                return;
            }
            if (!self.viewport) return;
            if (event.key === '+' || event.key === '=') {
                event.preventDefault();
                self.zoomBy(1.25);
            } else if (event.key === '-' || event.key === '_') {
                event.preventDefault();
                self.zoomBy(1 / 1.25);
            } else if (event.key === '0') {
                event.preventDefault();
                self.resetView();
            }
        };
        document.addEventListener('keydown', this.previewKey, true);

        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(function () { root.classList.add('is-on'); });
        } else {
            root.classList.add('is-on');
        }
    };

    Panel.prototype.closePreview = function () {
        if (this.previewKey) {
            document.removeEventListener('keydown', this.previewKey, true);
            this.previewKey = null;
        }
        this.viewport = null;
        if (this.audio) {
            try { this.audio.pause(); } catch (error) { /* ignore */ }
        }
        const node = this.preview;
        this.preview = null;
        if (!node) return;
        node.classList.remove('is-on');
        setTimeout(function () {
            if (node.parentNode) node.parentNode.removeChild(node);
        }, 140);
    };

    Panel.prototype.fillPreviewStage = function (stage, item) {
        const canvas = element('div', 'gbp-view-canvas');
        stage.appendChild(canvas);

        if (item.kind === 'blocks') {
            if (item.thumb && this.mountShot(canvas, item)) return canvas;
            const lines = element('div', 'gbp-view-lines');
            (item.preview && item.preview.length ? item.preview : ['代码堆']).forEach(function (line) {
                lines.appendChild(element('div', 'gbp-view-line', line));
            });
            canvas.appendChild(lines);
            return canvas;
        }

        if (item.kind === 'costume') {
            const img = document.createElement('img');
            img.alt = item.name || '';
            img.draggable = false;
            canvas.appendChild(img);
            this.hydrateCostume(null, item, img);
            return canvas;
        }

        const wrap = element('div', 'gbp-view-sound');
        const glyph = element('div', 'gbp-big');
        glyph.innerHTML = icon('sound', 54);
        wrap.appendChild(glyph);
        const asset = item.assets && item.assets[0];
        wrap.appendChild(element('div', '', soundSummary(asset)));
        const play = element('button', 'gbp-btn', '试听');
        play.type = 'button';
        const self = this;
        play.addEventListener('click', function () { self.playSound(item, play); });
        wrap.appendChild(play);
        canvas.appendChild(wrap);
        return canvas;
    };

    /* ---------- 预览里的缩放 / 平移 ---------- */

    /* 把偏移限制在合理范围，别把画面拖丢 */
    function clampAxis(value, contentSize, viewSize) {
        if (contentSize <= viewSize) {
            // 内容比视口小：固定居中
            return (viewSize - contentSize) / 2;
        }
        return Math.min(0, Math.max(viewSize - contentSize, value));
    }

    Panel.prototype.setupViewport = function (stage, canvas) {
        const self = this;
        const view = {
            stage: stage,
            canvas: canvas,
            scale: 1,
            x: 0,
            y: 0,
            min: 0.4,
            max: 8,
            label: null
        };
        this.viewport = view;

        // 滚轮缩放（触控板捏合会带 ctrlKey，给更大的步长）
        stage.addEventListener('wheel', function (event) {
            event.preventDefault();
            const rect = stage.getBoundingClientRect();
            const step = event.ctrlKey ? 0.008 : 0.0016;
            const factor = Math.exp(-event.deltaY * step);
            self.zoomAt(event.clientX - rect.left, event.clientY - rect.top, factor);
        }, {passive: false});

        let dragging = false;
        let startX = 0;
        let startY = 0;
        let fromX = 0;
        let fromY = 0;

        stage.addEventListener('pointerdown', function (event) {
            if (event.button !== 0) return;
            dragging = true;
            startX = event.clientX;
            startY = event.clientY;
            fromX = view.x;
            fromY = view.y;
            stage.classList.add('is-panning');
            try { stage.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
            event.preventDefault();
        });

        stage.addEventListener('pointermove', function (event) {
            if (!dragging) return;
            view.x = fromX + (event.clientX - startX);
            view.y = fromY + (event.clientY - startY);
            self.clampView();
            self.applyView();
        });

        const stop = function (event) {
            if (!dragging) return;
            dragging = false;
            stage.classList.remove('is-panning');
            try { stage.releasePointerCapture(event.pointerId); } catch (error) { /* ignore */ }
        };
        stage.addEventListener('pointerup', stop);
        stage.addEventListener('pointercancel', stop);

        stage.addEventListener('dblclick', function (event) {
            event.preventDefault();
            self.resetView();
        });

        this.applyView();
    };

    Panel.prototype.buildZoomBar = function () {
        const self = this;
        const bar = element('div', 'gbp-zoom');

        const out = element('button', '', '−');
        out.type = 'button';
        out.title = '缩小';
        out.addEventListener('click', function () { self.zoomBy(1 / 1.3); });

        const label = element('span', '', '100%');

        const into = element('button', '', '+');
        into.type = 'button';
        into.title = '放大';
        into.addEventListener('click', function () { self.zoomBy(1.3); });

        const fit = element('button', 'gbp-zoom-fit', '适应');
        fit.type = 'button';
        fit.title = '复位（双击画面也行）';
        fit.addEventListener('click', function () { self.resetView(); });

        bar.appendChild(out);
        bar.appendChild(label);
        bar.appendChild(into);
        bar.appendChild(fit);
        if (this.viewport) this.viewport.label = label;
        this.applyView();
        return bar;
    };

    Panel.prototype.applyView = function () {
        const view = this.viewport;
        if (!view) return;
        view.canvas.style.transform = 'translate(' + view.x.toFixed(1) + 'px, ' + view.y.toFixed(1) + 'px) ' +
            'scale(' + view.scale.toFixed(3) + ')';
        if (view.label) view.label.textContent = Math.round(view.scale * 100) + '%';
    };

    Panel.prototype.clampView = function () {
        const view = this.viewport;
        if (!view) return;
        const width = view.stage.clientWidth || 1;
        const height = view.stage.clientHeight || 1;
        view.x = clampAxis(view.x, width * view.scale, width);
        view.y = clampAxis(view.y, height * view.scale, height);
    };

    Panel.prototype.zoomAt = function (px, py, factor) {
        const view = this.viewport;
        if (!view) return;
        const next = Math.min(view.max, Math.max(view.min, view.scale * factor));
        if (Math.abs(next - view.scale) < 0.0005) return;
        const ratio = next / view.scale;
        // 让光标下的那个点保持不动
        view.x = px - (px - view.x) * ratio;
        view.y = py - (py - view.y) * ratio;
        view.scale = next;
        this.clampView();
        this.applyView();
    };

    Panel.prototype.zoomBy = function (factor) {
        const view = this.viewport;
        if (!view) return;
        this.zoomAt((view.stage.clientWidth || 0) / 2, (view.stage.clientHeight || 0) / 2, factor);
    };

    Panel.prototype.resetView = function () {
        const view = this.viewport;
        if (!view) return;
        view.scale = 1;
        view.x = 0;
        view.y = 0;
        this.applyView();
    };

    Panel.prototype.playSound = function (item, button) {
        const self = this;
        this.loadAssetUrl(item).then(function (url) {
            if (!url) {
                button.textContent = '读不到音频';
                return;
            }
            let audio = self.audio;
            if (!audio) {
                audio = new Audio();
                self.audio = audio;
            }
            audio.onended = function () { button.textContent = '试听'; };
            audio.src = url;
            button.textContent = '播放中…';
            const played = audio.play();
            if (played && typeof played.catch === 'function') {
                played.catch(function () {
                    button.textContent = '无法播放';
                });
            }
        });
    };

    Panel.prototype.previewMeta = function (item) {
        const list = element('dl', 'gbp-view-meta');
        const add = function (name, value) {
            if (!value) return;
            list.appendChild(element('dt', '', name));
            list.appendChild(element('dd', '', value));
        };
        const assets = item.assets || [];
        if (item.kind === 'blocks') {
            add('块数', (item.count || 0) + ' 块');
            if (assets.length) {
                add('连带素材', assets.map(function (asset) { return asset.name; }).join('、'));
            }
        } else if (assets[0]) {
            add('格式', String(assets[0].dataFormat || '').toUpperCase());
            if (item.kind === 'sound') add('时长', soundLength(assets[0]));
            if (assets[0].isBackdrop) add('类型', '背景');
        }
        add('来源', item.source || '');
        if (item.createdAt) {
            const when = new Date(item.createdAt);
            add('存入时间', when.toLocaleString());
        }
        return list;
    };

    Panel.prototype.previewRename = function (item) {
        const self = this;
        if (!this.preview) return;
        const title = this.preview.querySelector('.gbp-view-title');
        const nameNode = title && title.querySelector('.gbp-view-name');
        if (!title || !nameNode || title.querySelector('.gbp-view-nameinput')) return;

        const input = document.createElement('input');
        input.className = 'gbp-view-nameinput';
        input.value = item.name || '';
        input.maxLength = 80;
        nameNode.replaceWith(input);
        input.focus();
        input.select();

        let done = false;
        const finish = function (commit) {
            if (done) return;
            done = true;
            const value = input.value.trim();
            input.replaceWith(nameNode);
            if (!commit || !value || value === item.name) return;
            nameNode.textContent = value;
            nameNode.title = value;
            self.app.renameItem(item, value);
        };
        input.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                finish(true);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                finish(false);
            }
        });
        input.addEventListener('blur', function () { finish(true); });
    };

    /* ---------- 卡片拖出 ---------- */

    Panel.prototype.onCardDragStart = function (event) {
        const card = event.target.closest ? event.target.closest('.gbp-card') : null;
        if (!card) return;
        const item = this.app.itemById(card.dataset.id);
        if (!item) return;
        try {
            event.dataTransfer.setData(MIME_ITEM, item.id);
            event.dataTransfer.setData('text/plain', item.name || '背包条目');
            event.dataTransfer.effectAllowed = 'copy';
            event.dataTransfer.setDragImage(card, 24, 24);
        } catch (error) {
            console.warn('[本地背包] 设置拖放数据失败', error);
        }
        card.classList.add('is-drag');
        this.skipClick = true;
        this.app.beginDrag(item);
    };

    Panel.prototype.onCardDragEnd = function (event) {
        const card = event.target.closest ? event.target.closest('.gbp-card') : null;
        if (card) card.classList.remove('is-drag');
        this.app.endDrag();
        this.clearDropMarks();
        // 拖完浏览器有时还会补一个 click，别让它顺手把预览打开
        const self = this;
        setTimeout(function () { self.skipClick = false; }, 260);
    };

    Panel.prototype.onGridClick = function (event) {
        const button = event.target.closest ? event.target.closest('[data-act]') : null;
        if (button) {
            const owner = button.closest('.gbp-card');
            const item = owner ? this.app.itemById(owner.dataset.id) : null;
            if (!item) return;
            if (button.dataset.act === 'delete') this.app.removeItem(item);
            if (button.dataset.act === 'rename') this.startRename(owner, item);
            return;
        }
        if (event.target.closest && event.target.closest('.gbp-rename')) return;
        if (this.skipClick) return;
        const card = event.target.closest ? event.target.closest('.gbp-card') : null;
        if (!card) return;
        const item = this.app.itemById(card.dataset.id);
        if (item) this.openPreview(item);
    };

    Panel.prototype.startRename = function (card, item) {
        if (card.querySelector('.gbp-rename')) return;
        const nameNode = card.querySelector('.gbp-name');
        if (!nameNode) return;
        card.setAttribute('draggable', 'false');
        const input = document.createElement('input');
        input.className = 'gbp-rename';
        input.value = item.name || '';
        input.maxLength = 80;
        nameNode.replaceWith(input);
        input.focus();
        input.select();
        let done = false;
        const finish = function (commit) {
            if (done) return;
            done = true;
            const value = input.value.trim();
            input.replaceWith(nameNode);
            card.setAttribute('draggable', 'true');
            if (commit && value && value !== item.name) this.app.renameItem(item, value);
        }.bind(this);
        input.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') { event.preventDefault(); finish(true); }
            if (event.key === 'Escape') { event.preventDefault(); finish(false); }
            event.stopPropagation();
        });
        input.addEventListener('blur', function () { finish(true); });
        input.addEventListener('click', function (event) { event.stopPropagation(); });
        input.addEventListener('dblclick', function (event) { event.stopPropagation(); });
    };

    /* ---------- 拖入面板 ---------- */

    Panel.prototype.bindPanelDrops = function () {
        const self = this;
        const host = this.host;
        host.addEventListener('dragenter', function (event) {
            if (!self.canAccept(event.dataTransfer, event.target)) return;
            event.preventDefault();
            event.stopPropagation();
        }, true);
        host.addEventListener('dragover', function (event) {
            const card = self.cardUnder(event.target);
            const mode = self.canAccept(event.dataTransfer, event.target);
            if (!mode) {
                self.clearDropMarks();
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            try { event.dataTransfer.dropEffect = 'copy'; } catch (error) { /* ignore */ }
            host.classList.add('is-drop');
            if (mode === 'attach' && card) {
                if (self.overCard !== card) {
                    self.clearCardMarks();
                    card.classList.add('is-over');
                    self.overCard = card;
                }
            } else {
                self.clearCardMarks();
            }
        }, true);
        host.addEventListener('dragleave', function (event) {
            if (event.target === host && !host.contains(event.relatedTarget)) {
                self.clearDropMarks();
            }
        }, true);
        host.addEventListener('drop', function (event) {
            const mode = self.canAccept(event.dataTransfer, event.target);
            if (!mode) return;
            event.preventDefault();
            event.stopPropagation();
            const card = self.cardUnder(event.target);
            self.clearDropMarks();
            self.handleDrop(event.dataTransfer, mode, card);
        }, true);
    };

    Panel.prototype.cardUnder = function (target) {
        return target && target.closest ? target.closest('.gbp-card') : null;
    };

    Panel.prototype.canAccept = function (dataTransfer, target) {
        if (!dataTransfer) return null;
        let types = [];
        try {
            types = Array.prototype.map.call(dataTransfer.types || [], function (type) { return String(type).toLowerCase(); });
        } catch (error) {
            return null;
        }
        const card = this.cardUnder(target);
        const isBlockCard = card && card.dataset.kind === 'blocks';
        if (types.indexOf(MIME_ITEM) >= 0) return isBlockCard ? 'attach' : null;
        if (GBP.Assets.hasAssetPayload(dataTransfer)) return 'asset';
        if (types.indexOf('files') >= 0) return 'files';
        return null;
    };

    Panel.prototype.clearCardMarks = function () {
        if (this.overCard) {
            this.overCard.classList.remove('is-over');
            this.overCard = null;
        }
        if (this.grid) {
            Array.prototype.forEach.call(this.grid.querySelectorAll('.gbp-card.is-over'), function (card) {
                card.classList.remove('is-over');
            });
        }
    };

    Panel.prototype.clearDropMarks = function () {
        if (this.host) this.host.classList.remove('is-drop');
        this.clearCardMarks();
    };

    Panel.prototype.handleDrop = function (dataTransfer, mode, card) {
        const blockId = card && card.dataset.kind === 'blocks' ? card.dataset.id : null;
        if (mode === 'attach') {
            const sourceId = dataTransfer.getData(MIME_ITEM);
            const source = this.app.itemById(sourceId);
            if (source && (source.kind === 'costume' || source.kind === 'sound')) {
                this.app.attachAsset(blockId, source);
            }
            return;
        }
        if (mode === 'asset') {
            const payload = GBP.Assets.readAssetPayload(dataTransfer);
            if (payload) this.app.addExternalAsset(payload, blockId);
            else this.app.notify('没有认出这个素材，换一个拖法试试', 'warn');
            return;
        }
        if (mode === 'files') {
            const files = Array.prototype.slice.call(dataTransfer.files || []).filter(function (file) {
                return /^image\//i.test(file.type) || /^audio\//i.test(file.type) ||
                    /\.(png|jpe?g|gif|bmp|svg|wav|mp3|ogg|m4a|aac|flac)$/i.test(file.name || '');
            });
            if (files.length) this.app.addFiles(files, blockId);
        }
    };

    GBP.Panel = Panel;
    GBP.MIME_ITEM = MIME_ITEM;
})();

// ---- src/plugin.js ----
/*
 * 本地背包 · 插件入口
 *
 * 拖入（工作区/角色栏 → 背包）：
 *   积木靠接管 Blockly.BlockDragger.endBlockDrag 判断落点；拖到面板上时，
 *   先在原地把积木序列化成副本，再让积木库自己把这次拖动撤销掉。
 *   造型、声音靠面板上的原生 drop 事件读 application/x-gandi-tree-* / x-gandi-asset。
 *
 * 拖出（背包 → 工作区/角色）：
 *   积木用 Blockly.Xml.domToWorkspace 粘到鼠标下的工作区；造型、声音用
 *   editor.assets.import 放进目标角色。两边都只读背包条目，不删不改。
 */
(function () {
    'use strict';

    const MIME_ITEM = GBP.MIME_ITEM;
    const PANEL_ID = 'main';
    const VERSION = '1.3.0';

        function errorText(error) {
            if (!error) return '未知错误';
            return String(error.message || error);
        }

        /*
         * 读开关类设置。
         * 不缓存、不依赖 onChange：编辑器的设置回调是异步的，
         * 用户刚拨完开关就拖东西时，读缓存会拿到旧值。
         */
        function flagSetting(api, key, fallback) {
            try {
                const value = api.settings.get(key, fallback);
                if (value === undefined || value === null) return fallback;
                return value !== false;
            } catch (error) {
                return fallback;
            }
        }

    function setup(ctx) {
        const editor = ctx && ctx.editor;
        if (!editor) throw new Error('这个编辑器没有提供 editor SDK，装不了本地背包');
        if (!ctx.vm || !ctx.vm.runtime) throw new Error('这个编辑器没有提供虚拟机，装不了本地背包');

        const store = new GBP.Store('gandi3-backpack');
        const state = {
            items: [],
            ready: false,
            persistent: false,
            includeAssets: true,
            importAssets: true,
            dragging: null,
            blockDrag: null,
            patch: null,
            disposed: false,
            busy: false,
            refreshToken: 0
        };
        let panel = null;
        let patchTimer = null;
        let outlineHost = null;
        let outlinePrevious = '';
        let loadingId = null;

        /* ---------- 小工具 ---------- */

        function notify(text, kind) {
            const api = ctx.notifications;
            const method = kind === 'success' ? 'success'
                : kind === 'warn' ? 'warn'
                    : kind === 'error' ? 'error' : 'info';
            if (api && typeof api[method] === 'function') {
                try {
                    api[method](text);
                    return;
                } catch (error) {
                    // 落到 console
                }
            }
            if (method === 'error') console.error('[本地背包]', text);
            else console.log('[本地背包]', text);
        }

        function startLoading(text) {
            if (loadingId) return loadingId;
            const api = ctx.notifications;
            if (api && typeof api.loading === 'function') {
                try {
                    loadingId = api.loading(text);
                    return loadingId;
                } catch (error) {
                    loadingId = null;
                }
            }
            return null;
        }

        function stopLoading() {
            const api = ctx.notifications;
            if (loadingId && api && typeof api.dismiss === 'function') {
                try { api.dismiss(loadingId); } catch (error) { /* ignore */ }
            }
            loadingId = null;
        }

        function getTarget(id) {
            if (!id) return null;
            try {
                return ctx.vm.runtime.getTargetById(id) || null;
            } catch (error) {
                return null;
            }
        }

        function getStage() {
            try {
                return ctx.vm.runtime.getTargetForStage() || null;
            } catch (error) {
                return null;
            }
        }

        function targetName(id) {
            const target = getTarget(id);
            if (!target) return '';
            try {
                return target.isStage ? '舞台' : String(target.getName ? target.getName() : target.sprite && target.sprite.name || '');
            } catch (error) {
                return '';
            }
        }

        function itemById(id) {
            return state.items.find(function (item) { return item.id === id; }) || null;
        }

        function itemMeta(asset) {
            const copy = Object.assign({}, asset);
            delete copy.bytes;
            return copy;
        }

        function findAssetByName(target, kind, name) {
            if (!target) return null;
            const list = kind === 'sound' ? GBP.Assets.soundsOf(target) : GBP.Assets.costumesOf(target);
            return list.find(function (entry) { return entry.name === name; }) || null;
        }

        async function refresh() {
            const token = ++state.refreshToken;
            const items = await store.list();
            if (token !== state.refreshToken || state.disposed) return;
            state.items = items;
            state.ready = true;
            if (panel) panel.setItems(items, true);
        }

        async function saveItem(item, assets) {
            const blobs = (assets || []).map(function (asset) {
                return {key: asset.key, bytes: asset.bytes};
            });
            await store.put(item, blobs);
            await refresh();
        }

        async function createItem(spec) {
            const assets = spec.assets || [];
            const item = {
                id: GBP.uid('item'),
                kind: spec.kind,
                name: String(spec.name || (spec.kind === 'blocks' ? '代码堆' : '素材')).slice(0, 80),
                createdAt: Date.now(),
                source: spec.source || '',
                assets: assets.map(itemMeta)
            };
            if (spec.kind === 'blocks') {
                item.xml = spec.xml;
                item.preview = spec.preview || ['代码堆'];
                item.count = spec.count || 1;
                item.color = spec.color || '';
                if (spec.thumb) item.thumb = spec.thumb;
            }
            await saveItem(item, assets);
            return item;
        }

        /* ---------- 确认框 ---------- */

        async function confirmAction(title, body, okLabel) {
            const api = ctx.notifications;
            if (api && typeof api.confirm === 'function') {
                try {
                    return await api.confirm({title: title, body: body, okLabel: okLabel || '确定', danger: true});
                } catch (error) {
                    return false;
                }
            }
            return window.confirm(title + '\n' + body);
        }

        /* ---------- 背包条目操作 ---------- */

        async function addBlockItem(payload) {
            if (state.disposed) return;
            startLoading('正在存入背包…');
            try {
                const target = getTarget(payload.sourceTargetId);
                const assets = [];
                const missing = [];
                for (const ref of payload.refs || []) {
                    const found = findAssetByName(target, ref.kind, ref.name);
                    if (!found || !found.asset) {
                        missing.push(ref.name);
                        continue;
                    }
                    const bytes = await GBP.Assets.readBytes(found.asset);
                    const meta = ref.kind === 'sound'
                        ? GBP.Assets.describeSound(found)
                        : GBP.Assets.describeCostume(found, !!(target && target.isStage));
                    assets.push(Object.assign({}, meta, {key: GBP.uid('a'), bytes: bytes}));
                }

                await createItem({
                    kind: 'blocks',
                    name: payload.name,
                    source: payload.sourceName,
                    xml: payload.xml,
                    preview: payload.preview,
                    count: payload.count,
                    color: payload.color,
                    thumb: payload.thumb,
                    assets: assets
                });

                let text = '已存入背包：' + payload.name + '（' + payload.count + ' 块）';
                if (assets.length) text += '，连带 ' + assets.length + ' 个素材';
                notify(text + '。工作区里的原积木没有动。', 'success');
                if (missing.length) notify('有素材没找到，没有一起存：' + missing.join('、'), 'warn');
            } catch (error) {
                console.error('[本地背包] 存入积木失败', error);
                notify('存入失败：' + errorText(error), 'error');
            } finally {
                stopLoading();
            }
        }

        async function addExternalAsset(payload, blockId) {
            if (state.disposed) return;
            startLoading('正在读素材…');
            try {
                const found = GBP.Assets.resolveAsset(ctx, payload);
                if (!found) throw new Error('这个素材已经不在作品里了');
                const bytes = await GBP.Assets.readBytes(found.item.asset);
                const asset = Object.assign({}, found.meta, {key: GBP.uid('a'), bytes: bytes});
                if (blockId) {
                    await attachAssetToBlock(blockId, asset);
                    return;
                }
                await createItem({
                    kind: asset.kind,
                    name: asset.name,
                    source: found.target.isStage ? '舞台' : targetName(found.target.id),
                    assets: [asset]
                });
                notify('已存入背包：' + (asset.isBackdrop ? '背景' : asset.kind === 'sound' ? '声音' : '造型') +
                    '「' + asset.name + '」。原素材没有动。', 'success');
            } catch (error) {
                console.error('[本地背包] 存入素材失败', error);
                notify('存入素材失败：' + errorText(error), 'error');
            } finally {
                stopLoading();
            }
        }

        function formatOfFile(file) {
            const name = String(file.name || '');
            const dot = name.lastIndexOf('.');
            let ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
            if (ext === 'jpeg') ext = 'jpg';
            const mime = String(file.type || '').toLowerCase();
            if (!ext) {
                if (mime === 'image/png') ext = 'png';
                else if (mime === 'image/jpeg') ext = 'jpg';
                else if (mime === 'image/svg+xml') ext = 'svg';
                else if (mime === 'image/gif') ext = 'gif';
                else if (mime === 'audio/wav' || mime === 'audio/x-wav') ext = 'wav';
                else if (mime === 'audio/mpeg') ext = 'mp3';
                else if (mime === 'audio/ogg') ext = 'ogg';
            }
            return ext || 'bin';
        }

        function isImageFile(file) {
            const format = formatOfFile(file);
            return /^image\//i.test(file.type || '') || /^(png|jpe?g|gif|bmp|svg|webp)$/i.test(format);
        }

        async function addFiles(files, blockId) {
            if (!files || !files.length) return;
            startLoading('正在读文件…');
            try {
                let added = 0;
                for (const file of files.slice(0, 12)) {
                    if (file.size > 64 * 1024 * 1024) {
                        notify('「' + file.name + '」超过 64 MB，跳过了', 'warn');
                        continue;
                    }
                    const buffer = await file.arrayBuffer();
                    const bytes = new Uint8Array(buffer);
                    const dataFormat = formatOfFile(file);
                    const kind = isImageFile(file) ? 'costume' : 'sound';
                    const baseName = String(file.name || '').replace(/\.[^.]+$/, '') || (kind === 'costume' ? '造型' : '声音');
                    const meta = kind === 'costume'
                        ? {kind: 'costume', name: baseName, dataFormat: dataFormat, bitmapResolution: 1, rotationCenterX: 0, rotationCenterY: 0, isBackdrop: false}
                        : {kind: 'sound', name: baseName, dataFormat: dataFormat, rate: 0, sampleCount: 0};
                    const asset = Object.assign({}, meta, {key: GBP.uid('a'), bytes: bytes});
                    if (blockId) {
                        await attachAssetToBlock(blockId, asset);
                    } else {
                        await createItem({
                            kind: kind,
                            name: baseName,
                            source: '本机文件',
                            assets: [asset]
                        });
                    }
                    added += 1;
                }
                if (added) notify('已存入背包 ' + added + ' 个文件', 'success');
            } catch (error) {
                console.error('[本地背包] 读取本机文件失败', error);
                notify('读取文件失败：' + errorText(error), 'error');
            } finally {
                stopLoading();
            }
        }

        async function attachAsset(blockId, sourceItem) {
            if (!sourceItem || !sourceItem.assets || !sourceItem.assets.length) return;
            const asset = sourceItem.assets[0];
            try {
                const bytes = await store.getBytes(asset.key);
                if (!bytes) throw new Error('背包里的素材数据缺失');
                await attachAssetToBlock(blockId, Object.assign({}, asset, {bytes: bytes, key: GBP.uid('a')}));
            } catch (error) {
                notify('附加素材失败：' + errorText(error), 'error');
            }
        }

        async function attachAssetToBlock(blockId, asset) {
            const item = itemById(blockId);
            if (!item || item.kind !== 'blocks') return;
            const exists = (item.assets || []).some(function (entry) {
                return entry.kind === asset.kind && entry.name === asset.name;
            });
            if (exists) {
                notify('这个代码堆已经带有「' + asset.name + '」了', 'warn');
                return;
            }
            item.assets = (item.assets || []).concat([itemMeta(asset)]);
            await saveItem(item, [asset]);
            notify('已把' + (asset.kind === 'sound' ? '声音' : '造型') + '「' + asset.name + '」附加到代码堆', 'success');
        }

        async function removeItem(item) {
            if (!item) return;
            const ok = await confirmAction(
                '从背包删除「' + item.name + '」？',
                '只删除背包里的这一份。工作区里的原积木、造型、声音不受影响。'
            );
            if (!ok) return;
            try {
                await store.remove(item.id);
                await refresh();
                notify('已从背包删除「' + item.name + '」', 'info');
            } catch (error) {
                notify('删除失败：' + errorText(error), 'error');
            }
        }

        async function clearAll() {
            if (!state.items.length) {
                notify('背包已经是空的', 'info');
                return;
            }
            const ok = await confirmAction(
                '清空背包里的 ' + state.items.length + ' 个条目？',
                '只影响背包。工作区里的积木、造型、声音不会被删除。'
            );
            if (!ok) return;
            try {
                await store.clear();
                await refresh();
                notify('背包已清空', 'info');
            } catch (error) {
                notify('清空失败：' + errorText(error), 'error');
            }
        }

        async function renameItem(item, name) {
            const value = String(name || '').trim().slice(0, 80);
            if (!item || !value || value === item.name) return;
            try {
                item.name = value;
                await saveItem(item, []);
            } catch (error) {
                notify('重命名失败：' + errorText(error), 'error');
            }
        }

        /* ---------- 从背包拖出 ---------- */

        function clearOutline() {
            if (!outlineHost) return;
            try { outlineHost.style.outline = outlinePrevious; } catch (error) { /* ignore */ }
            outlineHost = null;
            outlinePrevious = '';
        }

        function markWorkspace(workspace) {
            let host = null;
            try {
                const injection = workspace.getInjectionDiv ? workspace.getInjectionDiv() : null;
                host = injection && injection.closest ? injection.closest('.blocks-host') : injection;
            } catch (error) {
                host = null;
            }
            if (host === outlineHost) return;
            clearOutline();
            if (!host) return;
            outlineHost = host;
            outlinePrevious = host.style.outline || '';
            host.style.outline = '2px solid var(--g-accent, #ffe600)';
            host.style.outlineOffset = '-2px';
        }

        function targetAtPoint(x, y) {
            const element = document.elementFromPoint(x, y);
            if (!element || !element.closest) return null;
            const node = element.closest('[data-target-id],[data-id]');
            if (!node) return null;
            const id = node.getAttribute('data-target-id') || node.getAttribute('data-id');
            if (!id) return null;
            try {
                const target = editor.targets.list().find(function (entry) { return entry.id === id; });
                if (target) return target.id;
            } catch (error) {
                // ignore
            }
            return null;
        }

        async function dropBlocks(item, hit) {
            if (!hit || !hit.workspace) {
                notify('把积木拖到工作区里再松手', 'warn');
                return;
            }
            if (state.busy) {
                notify('上一个操作还没结束，稍等一下', 'warn');
                return;
            }
            state.busy = true;
            startLoading('正在复制积木…');
            try {
                const info = GBP.Blocks.workspaceInfo(ctx, hit.workspace);
                const target = getTarget(info.targetId);
                if (!target) throw new Error('找不到要放进去的角色，先切换一下角色再试');

                const missing = GBP.Blocks.unknownTypes(item.xml);
                if (missing.length) {
                    throw new Error('这个代码堆用到未安装的扩展积木：' + missing.join('、') + '。先在作品里装好对应扩展。');
                }

                const assets = item.assets || [];
                const importAssets = flagSetting(ctx, 'importAssets', true);
                const renameMap = {costume: {}, sound: {}};
                let imported = 0;
                if (importAssets) {
                    for (const asset of assets) {
                        const bytes = await store.getBytes(asset.key);
                        if (!bytes) throw new Error('背包里的素材数据缺失：' + asset.name);
                        const actual = await GBP.Assets.importAsset(ctx, info.targetId, Object.assign({}, asset, {bytes: bytes}));
                        const table = renameMap[asset.kind] || renameMap.costume;
                        table[asset.name] = actual;
                        imported += 1;
                    }
                }

                // 只有真的导入了素材，字段名才对得上新名字；没导入就保持原样
                let xml = imported ? GBP.Blocks.rewriteAssetNames(item.xml, renameMap) : item.xml;
                xml = GBP.Blocks.bindVariables(xml, hit.workspace, target, getStage());
                GBP.Blocks.paste(hit.workspace, xml, hit.point);

                let done = '已复制 ' + (item.count || 1) + ' 块积木到' +
                    (info.targetName ? '「' + info.targetName + '」' : '工作区');
                if (imported) done += '，连带 ' + imported + ' 个素材';
                notify(done, 'success');

                if (!importAssets && assets.length) {
                    notify('按设置没有导入 ' + assets.length + ' 个关联素材。目标角色里要是没有同名的造型/声音，换造型、播放声音这些积木会指向空。', 'warn');
                }
            } catch (error) {
                console.error('[本地背包] 拖出积木失败', error);
                notify('拖出积木失败：' + errorText(error), 'error');
            } finally {
                state.busy = false;
                stopLoading();
            }
        }

        async function dropAsset(item, targetId) {
            if (state.busy) {
                notify('上一个操作还没结束，稍等一下', 'warn');
                return;
            }
            const asset = item && item.assets && item.assets[0];
            if (!asset) {
                notify('这个条目没有素材数据', 'error');
                return;
            }
            if (!targetId) {
                notify('先选中一个角色，再把素材拖出来', 'warn');
                return;
            }
            state.busy = true;
            startLoading('正在复制素材…');
            try {
                const bytes = await store.getBytes(asset.key);
                if (!bytes) throw new Error('背包里的素材数据缺失');
                const name = await GBP.Assets.importAsset(ctx, targetId, Object.assign({}, asset, {bytes: bytes}));
                notify('已复制' + (asset.kind === 'sound' ? '声音' : asset.isBackdrop ? '背景' : '造型') +
                    '「' + name + '」到' + GBP.Assets.targetLabel(ctx, targetId), 'success');
            } catch (error) {
                console.error('[本地背包] 拖出素材失败', error);
                notify('拖出素材失败：' + errorText(error), 'error');
            } finally {
                state.busy = false;
                stopLoading();
            }
        }

        function onDocumentDragOver(event) {
            const item = state.dragging;
            if (!item || state.disposed) return;
            if (panel && panel.host && panel.host.contains(event.target)) return;
            const point = GBP.eventPoint(event);
            if (item.kind === 'blocks') {
                const hit = GBP.Blocks.workspaceAt(point.x, point.y);
                if (!hit) {
                    clearOutline();
                    return;
                }
                event.preventDefault();
                try { event.dataTransfer.dropEffect = 'copy'; } catch (error) { /* ignore */ }
                markWorkspace(hit.workspace);
            } else {
                event.preventDefault();
                try { event.dataTransfer.dropEffect = 'copy'; } catch (error) { /* ignore */ }
                clearOutline();
            }
        }

        function onDocumentDrop(event) {
            const item = state.dragging;
            if (!item || state.disposed) return;
            if (panel && panel.host && panel.host.contains(event.target)) return;
            const point = GBP.eventPoint(event);
            event.preventDefault();
            event.stopPropagation();
            clearOutline();
            state.dragging = null;
            if (item.kind === 'blocks') {
                let hit = GBP.Blocks.workspaceAt(point.x, point.y);
                if (!hit) {
                    const active = GBP.Blocks.activeWorkspace(ctx);
                    if (!active) {
                        notify('把积木拖到积木工作区里再松手', 'warn');
                        return;
                    }
                    hit = {workspace: active.workspace, point: GBP.Blocks.centerPoint(active.workspace)};
                }
                dropBlocks(item, hit);
            } else {
                const targetId = targetAtPoint(point.x, point.y) || (function () {
                    try { return editor.targets.currentId(); } catch (error) { return null; }
                })();
                dropAsset(item, targetId);
            }
        }

        function onDocumentDragEnd() {
            state.dragging = null;
            clearOutline();
        }

        function beginDrag(item) {
            state.dragging = item;
        }

        function endDrag() {
            state.dragging = null;
            clearOutline();
        }

        /* ---------- 拖入：接管 Blockly 的拖动结束 ---------- */

        function panelRect() {
            if (!panel || !panel.host || !panel.host.isConnected) return null;
            const rect = panel.host.getBoundingClientRect();
            if (rect.width < 2 || rect.height < 2) return null;
            return rect;
        }

        function isOverPanel(event) {
            const rect = panelRect();
            if (!rect) return false;
            const point = GBP.eventPoint(event);
            return GBP.pointInRect(rect, point.x, point.y, 3);
        }

        function captureBlockDrag(dragger) {
            const block = dragger && dragger.draggingBlock_;
            if (!block) return null;
            try {
                if (typeof block.isShadow === 'function' && block.isShadow()) return null;
                if (block.isInsertionMarker_ || (typeof block.isInsertionMarker === 'function' && block.isInsertionMarker())) return null;
            } catch (error) {
                // ignore
            }
            const xml = GBP.Blocks.serializeBlock(block);
            const refs = flagSetting(ctx, 'includeAssets', true) ? GBP.Blocks.assetRefs(block, xml) : [];
            const info = GBP.Blocks.workspaceInfo(ctx, block.workspace || dragger.workspace_);
            const preview = GBP.Blocks.previewOf(block);
            let thumb = '';
            try {
                // 趁积木还渲染着，把它的样子抄一份存进背包
                thumb = GBP.Thumb.blockSvg(block);
            } catch (error) {
                console.warn('[本地背包] 生成积木缩略图失败', error);
                thumb = '';
            }
            let start = null;
            try {
                const point = block.getRelativeToSurfaceXY ? block.getRelativeToSurfaceXY() : null;
                if (point) start = {x: Math.round(point.x), y: Math.round(point.y)};
            } catch (error) {
                start = null;
            }
            return {
                xml: xml,
                preview: preview,
                count: GBP.Blocks.countOf(block),
                color: GBP.Blocks.colorOf(block),
                thumb: thumb,
                name: GBP.clampText(preview[0], 20) || '代码堆',
                refs: refs,
                sourceTargetId: info.targetId,
                sourceName: info.targetName,
                blockId: block.id || '',
                start: start
            };
        }

        /*
         * 拖进面板之后，保证工作区里的原积木一根不少、位置不变。
         * 不同版本的 Blockly 收尾方式不一样，这里按三种情况兜住：
         *   1. 积木被删掉了 → 按原坐标补回一份（宁可多一份副本，也不能让用户丢代码）
         *   2. 积木只是被挪了位置 → 把这一次拖动 undo 掉
         *   3. 积木原地没动（比如本来就拖回原处）→ 什么都不做，免得撤掉用户上一步操作
         */
        function keepOriginalBlock(workspace, payload, outside) {
            if (state.disposed || !workspace) return;
            let block = null;
            try {
                block = payload.blockId && typeof workspace.getBlockById === 'function'
                    ? workspace.getBlockById(payload.blockId)
                    : null;
            } catch (error) {
                block = null;
            }

            if (!block) {
                try {
                    GBP.Blocks.paste(workspace, payload.xml, payload.start || {x: 24, y: 24});
                    notify('这段积木已经进背包了。编辑器刚才想删掉原来那份，已按原样放回工作区。', 'warn');
                } catch (error) {
                    console.error('[本地背包] 放回原积木失败', error);
                    notify('积木已进背包，但放回工作区失败，详情见控制台', 'error');
                }
                return;
            }

            if (outside || !payload.start) return;

            let now = null;
            try {
                const point = block.getRelativeToSurfaceXY ? block.getRelativeToSurfaceXY() : null;
                if (point) now = {x: point.x, y: point.y};
            } catch (error) {
                now = null;
            }
            if (!now) return;

            const moved = Math.abs(now.x - payload.start.x) > 1 || Math.abs(now.y - payload.start.y) > 1;
            if (!moved) return;
            try {
                workspace.undo();
            } catch (error) {
                console.warn('[本地背包] 还原积木位置失败', error);
            }
        }

        function installDraggerPatch() {
            if (state.patch) return true;
            const Blockly = (typeof window !== 'undefined' && window.Blockly) || ctx.blockly;
            const proto = Blockly && Blockly.BlockDragger && Blockly.BlockDragger.prototype;
            if (!proto || typeof proto.endBlockDrag !== 'function') return false;
            if (proto.__gbpPatched) return true;

            const originalStart = proto.startBlockDrag;
            const originalEnd = proto.endBlockDrag;
            const wrappedStart = function () {
                if (state.disposed) return originalStart.apply(this, arguments);
                try {
                    state.blockDrag = {workspace: this.workspace_, block: this.draggingBlock_};
                } catch (error) {
                    state.blockDrag = null;
                }
                return originalStart.apply(this, arguments);
            };
            const wrappedEnd = function (event) {
                if (state.disposed) return originalEnd.apply(this, arguments);
                let payload = null;
                const over = isOverPanel(event);
                if (over) {
                    try {
                        payload = captureBlockDrag(this);
                    } catch (error) {
                        console.error('[本地背包] 读取拖出的积木失败', error);
                        notify('读取这块积木失败，详情见控制台', 'error');
                    }
                }
                let outside = false;
                try {
                    outside = !!(this.workspace_ && typeof this.workspace_.isInsideBlocksArea === 'function'
                        ? !this.workspace_.isInsideBlocksArea(event)
                        : this.wasOutside_);
                } catch (error) {
                    outside = !!this.wasOutside_;
                }
                const result = originalEnd.apply(this, arguments);
                state.blockDrag = null;
                if (panel && panel.host) panel.host.classList.remove('is-drop');
                if (payload) {
                    const workspace = this.workspace_;
                    setTimeout(function () {
                        keepOriginalBlock(workspace, payload, outside);
                    }, 0);
                    setTimeout(function () { addBlockItem(payload); }, 0);
                }
                return result;
            };
            proto.startBlockDrag = wrappedStart;
            proto.endBlockDrag = wrappedEnd;
            proto.__gbpPatched = true;
            state.patch = {
                proto: proto,
                originalStart: originalStart,
                originalEnd: originalEnd,
                wrappedStart: wrappedStart,
                wrappedEnd: wrappedEnd
            };
            return true;
        }

        function ensureDraggerPatch() {
            if (installDraggerPatch() || state.disposed) return;
            if (patchTimer) return;
            let tries = 0;
            patchTimer = setInterval(function () {
                tries += 1;
                if (installDraggerPatch() || state.disposed || tries > 120) {
                    clearInterval(patchTimer);
                    patchTimer = null;
                }
            }, 250);
        }

        function onPointerMove(event) {
            if (!state.blockDrag || !panel || !panel.host || state.disposed) return;
            const rect = panelRect();
            if (!rect) return;
            const point = GBP.eventPoint(event);
            const over = GBP.pointInRect(rect, point.x, point.y, 3);
            panel.host.classList.toggle('is-drop', over);
        }

        /* ---------- 面板 / 入口 / 设置 ---------- */

        function renderPanel(host) {
            if (panel) {
                try { panel.unmount(); } catch (error) { /* ignore */ }
                panel = null;
            }
            panel = new GBP.Panel(app);
            panel.mount(host);
            if (state.ready && !state.persistent) {
                panel.setStatus('本地存储不可用，关闭后会清空', 'warn');
            }
            return function cleanupPanel() {
                if (panel) {
                    panel.unmount();
                    panel = null;
                }
            };
        }

        const app = {
            ctx: ctx,
            store: store,
            state: state,
            itemById: itemById,
            notify: notify,
            beginDrag: beginDrag,
            endDrag: endDrag,
            refresh: refresh,
            removeItem: removeItem,
            clearAll: clearAll,
            renameItem: renameItem,
            addExternalAsset: addExternalAsset,
            addFiles: addFiles,
            attachAsset: attachAsset
        };

        // 排查用入口：不改动行为，只在插件对象上挂内部引用，方便在控制台或自检脚本里复现问题。
        app.__debug = {
            captureBlockDrag: captureBlockDrag,
            keepOriginalBlock: keepOriginalBlock,
            addBlockItem: addBlockItem,
            dropBlocks: dropBlocks,
            dropAsset: dropAsset,
            isOverPanel: isOverPanel,
            panelRect: panelRect
        };
        window.GandiBackpackPlugin.__app = app;

        state.includeAssets = ctx.settings.get('includeAssets', true) !== false;
        state.importAssets = ctx.settings.get('importAssets', true) !== false;

        ctx.registerSettings('本地背包', [
            {
                key: 'includeAssets',
                label: '（拖入）连带收集关联素材',
                hint: '把代码堆拖进背包时，一并复制它引用的造型和声音',
                type: 'switch',
                value: state.includeAssets,
                onChange: function (value) {
                    state.includeAssets = !!value;
                }
            },
            {
                key: 'importAssets',
                label: '（拖出积木）带资产导入',
                hint: '把代码堆拖回工作区时，顺带把它的造型、声音也复制进目标角色。关掉就只贴积木，引用的素材不会跟过去。',
                type: 'switch',
                value: state.importAssets,
                onChange: function (value) {
                    state.importAssets = !!value;
                }
            }
        ]);

        ctx.registerPanel(PANEL_ID, '本地背包', renderPanel);

        ctx.registerEntry({
            id: 'open',
            label: '本地背包',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 8V6a4 4 0 0 1 8 0v2"/><path d="M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><path d="M9 13h6"/><path d="M9 17h4"/></svg>',
            onClick: function () {
                ctx.openPanel(PANEL_ID);
            }
        });

        ensureDraggerPatch();
        document.addEventListener('dragover', onDocumentDragOver, true);
        document.addEventListener('drop', onDocumentDrop, true);
        document.addEventListener('dragend', onDocumentDragEnd, true);
        document.addEventListener('pointermove', onPointerMove, true);

        store.open().then(function () {
            state.persistent = store.persistent;
            if (!state.persistent) {
                notify('浏览器不允许本地存储，背包只在本次会话有效；关了编辑器会丢', 'warn');
                if (panel) panel.setStatus('本地存储不可用，关闭后会清空', 'warn');
            }
            return refresh();
        }).catch(function (error) {
            console.error('[本地背包] 打开本地存储失败', error);
            state.ready = true;
            if (panel) {
                panel.setItems([], true);
                panel.setStatus('本地存储打不开：' + errorText(error), 'warn');
            }
            notify('本地存储打不开：' + errorText(error), 'error');
        });

        console.info('[本地背包] 已加载 v' + VERSION);

        return function cleanup() {
            state.disposed = true;
            if (patchTimer) {
                clearInterval(patchTimer);
                patchTimer = null;
            }
            if (state.patch) {
                const patch = state.patch;
                try {
                    if (patch.proto.startBlockDrag === patch.wrappedStart) patch.proto.startBlockDrag = patch.originalStart;
                    if (patch.proto.endBlockDrag === patch.wrappedEnd) patch.proto.endBlockDrag = patch.originalEnd;
                    if (patch.proto.startBlockDrag === patch.originalStart && patch.proto.endBlockDrag === patch.originalEnd) {
                        delete patch.proto.__gbpPatched;
                    }
                } catch (error) {
                    console.warn('[本地背包] 还原拖动接管失败', error);
                }
                state.patch = null;
            }
            document.removeEventListener('dragover', onDocumentDragOver, true);
            document.removeEventListener('drop', onDocumentDrop, true);
            document.removeEventListener('dragend', onDocumentDragEnd, true);
            document.removeEventListener('pointermove', onPointerMove, true);
            clearOutline();
            if (panel) {
                try { panel.unmount(); } catch (error) { /* ignore */ }
                panel = null;
            }
            stopLoading();
            store.close();
        };
    }

    window.GandiBackpackPlugin = {
        id: 'yzbt.backpack',
        name: '本地背包',
        description: '把积木堆、造型、声音拖进本地背包，换个作品再拖出来。拖入拖出都是复制，原对象不动；数据存在这台浏览器里。',
        setup: setup
    };
})();

window.GBP = GBP;
})();
