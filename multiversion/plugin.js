/* Gandi 3.0 多版本导出插件（原型）· 由 build.mjs 生成，勿直接编辑 */
// ---- src/zip.js ----
/*
 * 最小 zip 读写器：只处理 sb3 用得到的 stored / deflate-raw。
 * 浏览器与 Node 22 都提供 DecompressionStream / CompressionStream。
 * 同时挂到 globalThis.MVZip 和 module.exports，便于插件内联与 Node 测试共用一份实现。
 */
(function (root) {
    'use strict';

    const CRC_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            table[n] = c >>> 0;
        }
        return table;
    })();

    function crc32(bytes) {
        let c = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    }

    async function inflateRaw(bytes) {
        const stream = new DecompressionStream('deflate-raw');
        const writer = stream.writable.getWriter();
        writer.write(bytes);
        writer.close();
        return new Uint8Array(await new Response(stream.readable).arrayBuffer());
    }

    async function deflateRaw(bytes) {
        const stream = new CompressionStream('deflate-raw');
        const writer = stream.writable.getWriter();
        writer.write(bytes);
        writer.close();
        return new Uint8Array(await new Response(stream.readable).arrayBuffer());
    }

    const utf8 = new TextDecoder('utf-8');
    const encoder = new TextEncoder();

    async function readZip(buffer) {
        const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

        let eocd = -1;
        const floor = Math.max(0, bytes.length - 65557);
        for (let i = bytes.length - 22; i >= floor; i--) {
            if (view.getUint32(i, true) === 0x06054b50) {
                eocd = i;
                break;
            }
        }
        if (eocd < 0) throw new Error('不是有效的 zip：找不到中央目录结尾');

        const count = view.getUint16(eocd + 10, true);
        let pointer = view.getUint32(eocd + 16, true);
        const entries = new Map();

        for (let i = 0; i < count; i++) {
            if (view.getUint32(pointer, true) !== 0x02014b50) throw new Error('中央目录项损坏');
            const method = view.getUint16(pointer + 10, true);
            const expectedCrc = view.getUint32(pointer + 16, true);
            const compressedSize = view.getUint32(pointer + 20, true);
            const uncompressedSize = view.getUint32(pointer + 24, true);
            const nameLength = view.getUint16(pointer + 28, true);
            const extraLength = view.getUint16(pointer + 30, true);
            const commentLength = view.getUint16(pointer + 32, true);
            const localOffset = view.getUint32(pointer + 42, true);
            const name = utf8.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength));

            if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('本地文件头损坏：' + name);
            const localNameLength = view.getUint16(localOffset + 26, true);
            const localExtraLength = view.getUint16(localOffset + 28, true);
            const dataStart = localOffset + 30 + localNameLength + localExtraLength;

            let data = bytes.subarray(dataStart, dataStart + compressedSize);
            if (method === 8) data = await inflateRaw(data);
            else if (method !== 0) throw new Error('不支持的压缩方式 ' + method + '：' + name);

            if (data.length !== uncompressedSize) throw new Error('解压后长度不符：' + name);
            if (crc32(data) !== expectedCrc) throw new Error('CRC 校验失败：' + name);

            entries.set(name, data);
            pointer += 46 + nameLength + extraLength + commentLength;
        }
        return entries;
    }

    async function writeZip(entries) {
        const chunks = [];
        const central = [];
        let offset = 0;

        for (const [name, raw] of entries) {
            const data = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
            const nameBytes = encoder.encode(name);
            const crc = crc32(data);

            let body = data;
            let method = 0;
            // 本来就是压缩格式的，再压一遍只是白费 CPU（批量导出时里面套着 sb3）
            const alreadyCompressed = /\.(sb3|zip|png|jpe?g|gif|webp|mp3|wav|ogg|m4a)$/i.test(name);
            if (!alreadyCompressed) {
                const deflated = await deflateRaw(data);
                if (deflated.length < data.length) {
                    body = deflated;
                    method = 8;
                }
            }

            const local = new Uint8Array(30 + nameBytes.length);
            const localView = new DataView(local.buffer);
            localView.setUint32(0, 0x04034b50, true);
            localView.setUint16(4, 20, true);
            localView.setUint16(6, 0x0800, true);
            localView.setUint16(8, method, true);
            localView.setUint32(14, crc, true);
            localView.setUint32(18, body.length, true);
            localView.setUint32(22, data.length, true);
            localView.setUint16(26, nameBytes.length, true);
            local.set(nameBytes, 30);

            chunks.push(local, body);
            central.push({ nameBytes, crc, compressedSize: body.length, size: data.length, method, offset });
            offset += local.length + body.length;
        }

        const centralStart = offset;
        for (const item of central) {
            const header = new Uint8Array(46 + item.nameBytes.length);
            const view = new DataView(header.buffer);
            view.setUint32(0, 0x02014b50, true);
            view.setUint16(4, 20, true);
            view.setUint16(6, 20, true);
            view.setUint16(8, 0x0800, true);
            view.setUint16(10, item.method, true);
            view.setUint32(16, item.crc, true);
            view.setUint32(20, item.compressedSize, true);
            view.setUint32(24, item.size, true);
            view.setUint16(28, item.nameBytes.length, true);
            view.setUint32(42, item.offset, true);
            header.set(item.nameBytes, 46);
            chunks.push(header);
            offset += header.length;
        }

        const eocd = new Uint8Array(22);
        const eocdView = new DataView(eocd.buffer);
        eocdView.setUint32(0, 0x06054b50, true);
        eocdView.setUint16(8, central.length, true);
        eocdView.setUint16(10, central.length, true);
        eocdView.setUint32(12, offset - centralStart, true);
        eocdView.setUint32(16, centralStart, true);
        chunks.push(eocd);

        const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
        const out = new Uint8Array(total);
        let cursor = 0;
        for (const chunk of chunks) {
            out.set(chunk, cursor);
            cursor += chunk.length;
        }
        return out;
    }

    const api = { crc32, readZip, writeZip };
    root.MVZip = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

// ---- src/transform.js ----
/*
 * sb3 按版本裁剪。
 * 输入是 project.json 的对象，输出是新对象（不改原对象）。
 *
 * 规则：
 *  - C 型积木的版本列表包含目标版本 -> 去掉外壳，口内积木接回原来的链
 *  - 不包含 -> 连同口内积木整段删除，后继接回前驱
 *  - 最后清掉 extensions 里的扩展 id 和它的 extensionStorage
 */
(function (root) {
    'use strict';

    const EXT_ID = 'multiVersion';
    const OPCODE = 'multiVersion_forVersions';
    const FIELD = 'VERSIONS';

    function parseVersions(raw) {
        return String(raw == null ? '' : raw)
            .split(/[,，、]/)
            .map(item => item.trim())
            .filter(Boolean);
    }

    /*
     * 版本参数有三种序列化形态，按新到旧：
     *   1. 可扩展参数（当前）：inputs.VERSION1 / VERSION2 …，每格一个版本名
     *   2. 单个文本参数：inputs.VERSIONS = [1, [10, "完美版,兼容版"]]
     *   3. 下拉字段：fields.VERSIONS = ["完美版,兼容版", null]
     * 某格被拖进 reporter（[3, "blockId", ...]）时版本名不是静态的，
     * 返回 dynamic，由调用方中止导出，而不是猜一个。
     */
    function readSlotValue(slot, blocks) {
        if (!Array.isArray(slot)) return { value: null, dynamic: true };
        const head = slot[1];
        if (typeof head === 'string') {
            const shadow = blocks[head];
            const text = shadow && shadow.fields && shadow.fields.TEXT;
            if (text) return { value: text[0], dynamic: false };
            return { value: null, dynamic: true };
        }
        if (Array.isArray(head)) return { value: head[1], dynamic: false };
        return { value: null, dynamic: true };
    }

    function versionsOf(block, blocks) {
        const inputs = block.inputs || {};

        // 1. 可扩展参数：VERSION1, VERSION2, …
        const slots = Object.keys(inputs).filter(key => /^VERSION\d+$/.test(key));
        if (slots.length) {
            const versions = [];
            let dynamic = false;
            for (const key of slots) {
                const read = readSlotValue(inputs[key], blocks);
                if (read.dynamic) dynamic = true;
                else versions.push(...parseVersions(read.value));
            }
            return { versions, dynamic };
        }

        // 3. 下拉字段（最老）
        if (block.fields && block.fields[FIELD]) {
            return { versions: parseVersions(block.fields[FIELD][0]), dynamic: false };
        }

        // 2. 单个文本参数
        if (inputs[FIELD]) {
            const read = readSlotValue(inputs[FIELD], blocks);
            return { versions: parseVersions(read.value), dynamic: read.dynamic };
        }

        return { versions: [], dynamic: false };
    }

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function substackId(block) {
        const input = block && block.inputs && block.inputs.SUBSTACK;
        if (!Array.isArray(input)) return null;
        return typeof input[1] === 'string' ? input[1] : null;
    }

    // 列出积木所有输入里引用的子积木 id（含 shadow 位置上的真实积木）
    // 只有字符串才是积木 id；[10, "文本"] 这类是原始值，别误判
    function inputBlockIds(block) {
        const found = [];
        const inputs = block.inputs || {};
        for (const key of Object.keys(inputs)) {
            const slot = inputs[key];
            if (!Array.isArray(slot)) continue;
            for (let index = 1; index < slot.length; index++) {
                if (typeof slot[index] === 'string') found.push({ key, index, id: slot[index] });
            }
        }
        return found;
    }

    function chainTail(blocks, firstId) {
        let current = firstId;
        let tail = null;
        const seen = new Set();
        while (current && blocks[current] && !seen.has(current)) {
            seen.add(current);
            tail = current;
            current = blocks[current].next || null;
        }
        return tail;
    }

    // 把 id 从父级上摘下来，并让 successor 顶替它的位置
    function detach(target, id, successorId) {
        const blocks = target.blocks;
        const block = blocks[id];
        if (!block) return;
        const parentId = block.parent || null;
        const parent = parentId ? blocks[parentId] : null;
        const nextId = successorId === undefined ? (block.next || null) : successorId;
        const next = nextId ? blocks[nextId] : null;

        if (!parent) {
            if (next) {
                next.parent = null;
                next.topLevel = true;
                next.x = typeof block.x === 'number' ? block.x : 0;
                next.y = typeof block.y === 'number' ? block.y : 0;
            }
            return;
        }

        if (parent.next === id) {
            parent.next = nextId;
            if (next) next.parent = parentId;
            return;
        }

        const inputs = parent.inputs || {};
        for (const key of Object.keys(inputs)) {
            const slot = inputs[key];
            if (!Array.isArray(slot) || slot[1] !== id) continue;
            if (next) {
                slot[1] = nextId;
                next.parent = parentId;
            } else {
                delete inputs[key];
            }
            return;
        }
    }

    function unwrap(target, id) {
        const blocks = target.blocks;
        const block = blocks[id];
        if (!block) return;

        const bodyId = substackId(block);
        const nextId = block.next || null;
        const tailId = bodyId ? chainTail(blocks, bodyId) : null;

        if (bodyId && tailId && nextId && blocks[nextId]) {
            blocks[tailId].next = nextId;
            blocks[nextId].parent = tailId;
        }

        if (!bodyId) {
            detach(target, id, nextId);
            delete blocks[id];
            return;
        }

        const parentId = block.parent || null;
        const parent = parentId ? blocks[parentId] : null;

        if (!parent) {
            blocks[bodyId].parent = null;
            blocks[bodyId].topLevel = true;
            blocks[bodyId].x = typeof block.x === 'number' ? block.x : 0;
            blocks[bodyId].y = typeof block.y === 'number' ? block.y : 0;
        } else if (parent.next === id) {
            parent.next = bodyId;
            blocks[bodyId].parent = parentId;
        } else {
            const inputs = parent.inputs || {};
            for (const key of Object.keys(inputs)) {
                const slot = inputs[key];
                if (Array.isArray(slot) && slot[1] === id) {
                    slot[1] = bodyId;
                    break;
                }
            }
            blocks[bodyId].parent = parentId;
        }

        delete blocks[id];
    }

    // 收集要删的整棵子树。
    // root 的 next 不属于它（那是外层脚本的后续），所以第一层不跟 next；
    // 一旦进入输入（尤其是 SUBSTACK），那一叠里的 next 链都要跟着删。
    function collectSubtree(blocks, id, bag, followNext) {
        if (!id || !blocks[id] || bag.has(id)) return;
        bag.add(id);
        if (followNext && blocks[id].next) collectSubtree(blocks, blocks[id].next, bag, true);
        for (const ref of inputBlockIds(blocks[id])) collectSubtree(blocks, ref.id, bag, true);
    }

    function removeTree(target, id) {
        const blocks = target.blocks;
        if (!blocks[id]) return;
        const bag = new Set();
        collectSubtree(blocks, id, bag, false);
        detach(target, id, blocks[id].next || null);

        for (const removedId of bag) {
            delete blocks[removedId];
            const comments = target.comments || {};
            for (const commentId of Object.keys(comments)) {
                if (comments[commentId] && comments[commentId].blockId === removedId) delete comments[commentId];
            }
        }
    }

    function transformProject(project, version, options) {
        const config = options || {};
        const strip = config.stripVariables || ['__当前版本', '__版本'];
        const output = clone(project);
        const report = { version, removed: 0, unwrapped: 0, dynamic: [], stripped: [], targets: [] };

        for (const target of output.targets || []) {
            const blocks = target.blocks;
            if (!blocks) continue;

            const candidates = Object.keys(blocks).filter(id => blocks[id] && blocks[id].opcode === OPCODE);
            let removed = 0;
            let unwrapped = 0;

            for (const id of candidates) {
                const block = blocks[id];
                if (!block) continue; // 可能已随外层一起删掉
                const { versions, dynamic } = versionsOf(block, blocks);
                if (dynamic) {
                    report.dynamic.push({ target: target.name, block: id });
                    continue; // 判断不了就不动它，由调用方中止
                }
                if (versions.includes(version)) {
                    unwrap(target, id);
                    unwrapped++;
                } else {
                    removeTree(target, id);
                    removed++;
                }
            }

            report.targets.push({ name: target.name, removed, unwrapped });
            report.removed += removed;
            report.unwrapped += unwrapped;
        }

        output.extensions = (output.extensions || []).filter(id => id !== EXT_ID);
        if (output.extensionURLs && typeof output.extensionURLs === 'object') {
            delete output.extensionURLs[EXT_ID];
            if (Object.keys(output.extensionURLs).length === 0) delete output.extensionURLs;
        }

        for (const target of output.targets || []) {
            if (!target.extensionStorage || typeof target.extensionStorage !== 'object') continue;
            delete target.extensionStorage[EXT_ID];
            if (Object.keys(target.extensionStorage).length === 0) delete target.extensionStorage;
        }

        // 这两个名字只服务于「多版本管理」本身，裁剪后没人用了，一并摘掉，
        // 免得导出的作品里留着一个看不出用途的全局变量
        // 注意：变量在 variables，列表在 lists，两处都要清
        for (const target of output.targets || []) {
            const droppedIds = new Set();
            for (const key of ['variables', 'lists']) {
                const table = target[key];
                if (!table) continue;
                for (const [id, entry] of Object.entries(table)) {
                    const name = Array.isArray(entry) ? entry[0] : null;
                    if (!strip.includes(name)) continue;
                    delete table[id];
                    droppedIds.add(id);
                    report.stripped.push(name);
                }
            }
            if (droppedIds.size && Array.isArray(output.monitors)) {
                output.monitors = output.monitors.filter(monitor => {
                    const params = (monitor && monitor.params) || {};
                    return !droppedIds.has(params.VARIABLE) && !droppedIds.has(params.LIST);
                });
            }
        }

        return { project: output, report };
    }

    // 每个扩展还剩多少块积木：{ jsAudio: 120, pen: 3 }
    function extensionUsage(project) {
        const known = new Set(project.extensions || []);
        const usage = {};
        for (const target of project.targets || []) {
            for (const block of Object.values(target.blocks || {})) {
                if (!block || !block.opcode) continue;
                const ext = block.opcode.split('_')[0];
                if (!known.has(ext)) continue;
                usage[ext] = (usage[ext] || 0) + 1;
            }
        }
        return usage;
    }

    // ---- 版本数据存在舞台注释里 ----
    const VERSION_LINE = '版本：';
    const VERSION_MARKER = '_mvconfig_';

    function formatVersionComment(names) {
        return '多版本管理配置\n' +
            '可以移动、缩放和最小化这条注释，但请勿手动修改。删除这条注释即可清除版本数据。\n' +
            JSON.stringify({ versions: names }) + ' // ' + VERSION_MARKER;
    }

    function parseVersionComment(text) {
        const lines = String(text == null ? '' : text).split(/\r?\n/);

        // 新格式：末行是 {"versions":[...]} // _mvconfig_
        const marked = lines.find(item => item.includes('// ' + VERSION_MARKER));
        if (marked) {
            try {
                const json = marked.slice(0, marked.indexOf('// ' + VERSION_MARKER)).trim();
                const data = JSON.parse(json);
                const versions = Array.isArray(data) ? data : data.versions;
                if (Array.isArray(versions)) {
                    return versions.map(item => String(item).trim()).filter(Boolean);
                }
                if (typeof versions === 'string') return parseVersions(versions);
            } catch (error) {
                console.warn('[多版本导出] 版本注释里的 JSON 解析失败', error);
            }
            return [];
        }

        // 旧格式：版本：完美版，兼容版
        const line = lines.find(item => item.trim().startsWith(VERSION_LINE));
        if (!line) return [];
        return parseVersions(line.slice(line.indexOf(VERSION_LINE) + VERSION_LINE.length));
    }

    // 结构自检：下载前跑一遍，有错就不产出文件
    function validateProject(project) {
        const errors = [];

        if ((project.extensions || []).includes(EXT_ID)) errors.push('extensions 里仍有 ' + EXT_ID);

        for (const target of project.targets || []) {
            const name = target.name || '(未命名)';
            const blocks = target.blocks || {};

            for (const [id, block] of Object.entries(blocks)) {
                if (!block) {
                    errors.push(name + '：积木 ' + id + ' 是空值');
                    continue;
                }
                if (block.opcode === OPCODE) errors.push(name + '：残留 C 型积木 ' + id);

                if (block.next) {
                    const next = blocks[block.next];
                    if (!next) errors.push(name + '：' + id + '.next 指向不存在的 ' + block.next);
                    else if (next.parent !== id) errors.push(name + '：' + block.next + '.parent 应为 ' + id + '，实际 ' + next.parent);
                }
                if (!block.topLevel && !block.parent) errors.push(name + '：' + id + ' 不是顶层却没有 parent');
                if (block.parent && !blocks[block.parent]) errors.push(name + '：' + id + '.parent 指向不存在的 ' + block.parent);

                // 反向核对：父级必须真的引用它，否则就是没人挂的孤儿
                if (block.parent && blocks[block.parent]) {
                    const parent = blocks[block.parent];
                    const referenced = parent.next === id || inputBlockIds(parent).some(ref => ref.id === id);
                    if (!referenced) errors.push(name + '：' + id + ' 声称父级是 ' + block.parent + '，但父级没有引用它');
                }

                for (const ref of inputBlockIds(block)) {
                    if (!blocks[ref.id]) {
                        errors.push(name + '：' + id + '.inputs.' + ref.key + ' 指向不存在的 ' + ref.id);
                    } else if (blocks[ref.id].parent !== id) {
                        errors.push(name + '：' + ref.id + '.parent 应为 ' + id + '，实际 ' + blocks[ref.id].parent);
                    }
                }
            }

            // next 链不能成环
            for (const id of Object.keys(blocks)) {
                let current = id;
                let steps = 0;
                while (current && steps <= Object.keys(blocks).length) {
                    current = blocks[current] ? blocks[current].next : null;
                    steps++;
                }
                if (steps > Object.keys(blocks).length) {
                    errors.push(name + '：next 链成环（从 ' + id + ' 出发）');
                    break;
                }
            }
        }

        return errors;
    }

    function topLevelStacks(project, targetName) {
        const target = (project.targets || []).find(item => item.name === targetName);
        if (!target) return [];
        const blocks = target.blocks || {};
        return Object.keys(blocks)
            .filter(id => blocks[id] && blocks[id].topLevel)
            .map(id => {
                const opcodes = [];
                let current = id;
                const seen = new Set();
                while (current && blocks[current] && !seen.has(current)) {
                    seen.add(current);
                    opcodes.push(blocks[current].opcode);
                    current = blocks[current].next || null;
                }
                return opcodes.join(' > ');
            })
            .sort();
    }

    const api = { EXT_ID, OPCODE, FIELD, parseVersions, versionsOf, transformProject, validateProject, topLevelStacks, extensionUsage, formatVersionComment, parseVersionComment };
    root.MVTransform = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

// ---- src/plugin-main.js ----
/*
 * 多版本导出 · 编辑器插件（原型）
 * 依赖同目录内联的 MVZip 与 MVTransform（build.mjs 会把三份拼成一个文件）。
 *
 * 三个功能：
 *   1. 版本列表存在舞台的一条注释里，插件读它、也能写回去
 *   2. 一次导出所有版本：外层 zip 里放 N 个 sb3 + versions.json + 源作品
 *   3. 标为「纯原版」的版本，导出后若还带扩展积木就拒绝产出
 */
(function () {
    'use strict';

    const VERSION_VARIABLE = '__当前版本';
    const LIST_VARIABLE = '__版本';
    const EXTENSION_ID = 'multiVersion';
    const DEFAULT_EXTENSION_URL = 'https://y-yzbt.github.io/gandi3-ext/multiversion/extension.js';
    const encoder = new TextEncoder();

    function download(bytes, filename) {
        const blob = new Blob([bytes], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    function safeName(name) {
        return String(name).replace(/[\\/:*?"<>|]/g, '_').trim() || '未命名';
    }

    // 短 id：实测长 id（23 字符）写进 target 后 Blockly 不收，TurboWarp 的配置注释也用短 id
    const VERSION_COMMENT_ID = 'mvver';

    function stageTarget(ctx) {
        try {
            return ctx.vm.runtime.getTargetForStage();
        } catch (error) {
            return null;
        }
    }

    // 版本数据放在舞台的一条浮动注释里：跟着作品走、人也能直接看和改
    function findVersionComment(stage) {
        const comments = stage && stage.comments;
        if (!comments) return null;
        for (const id of Object.keys(comments)) {
            const comment = comments[id];
            if (!comment || comment.blockId) continue;
            if (typeof comment.text === 'string' &&
                (comment.text.includes('_mvconfig_') || comment.text.includes('版本：'))) return comment;
        }
        return null;
    }

    function readVersionList(ctx) {
        try {
            const stage = stageTarget(ctx);
            const comment = findVersionComment(stage);
            if (comment) {
                const list = MVTransform.parseVersionComment(comment.text);
                if (list.length) return list;
            }
            // 兼容旧版：早先把版本放在列表变量 __版本 里
            const legacy = stage && typeof stage.lookupVariableByNameAndType === 'function'
                ? stage.lookupVariableByNameAndType(LIST_VARIABLE, 'list')
                : null;
            if (legacy && Array.isArray(legacy.value)) {
                const list = legacy.value.map(item => String(item)).filter(Boolean);
                if (list.length) return list;
            }
        } catch (error) {
            console.warn('[多版本导出] 读取版本注释失败', error);
        }
        return null;
    }

    function commentObject(id, text, existing) {
        return {
            id,
            blockId: null,
            x: existing && typeof existing.x === 'number' ? existing.x : 20,
            y: existing && typeof existing.y === 'number' ? existing.y : 20,
            width: existing && typeof existing.width === 'number' ? existing.width : 360,
            height: existing && typeof existing.height === 'number' ? existing.height : 130,
            minimized: false,
            text
        };
    }

    /*
     * createComment 的参数顺序各宿主不一样（踩过一次 text 变成 "20"）。
     * 这里读函数签名找到 text 的位置，按名传参；验证写进去的确实是文本才算成功。
     */
    function createCommentByApi(stage, id, text) {
        if (typeof stage.createComment !== 'function') return null;

        let names = null;
        try {
            const source = Function.prototype.toString.call(stage.createComment);
            const match = source.match(/\(([^)]*)\)/);
            if (match) {
                names = match[1].split(',')
                    .map(part => part.trim().split('=')[0].trim())
                    .filter(Boolean);
            }
        } catch (error) {
            console.warn('[多版本导出] 读 createComment 签名失败', error);
        }
        if (!names || names.indexOf('text') < 0) return null;

        const geometry = { id, blockId: null, x: 20, y: 20, width: 360, height: 130, minimized: false, text };
        const args = names.map(name => Object.prototype.hasOwnProperty.call(geometry, name) ? geometry[name] : undefined);
        try {
            stage.createComment.apply(stage, args);
            const written = stage.comments && stage.comments[id];
            if (written && String(written.text) === text) return 'api(' + names.join(',') + ')';
        } catch (error) {
            console.warn('[多版本导出] createComment 调用失败', error);
        }
        return null;
    }

    function writeVersionList(ctx, names) {
        const stage = stageTarget(ctx);
        if (!stage) throw new Error('找不到舞台，写不了版本注释');

        const text = MVTransform.formatVersionComment(names);

        // 舞台工作区没打开就不写：写了也不会显示，只会在存盘重载后才出现
        const currentWorkspaces = ctx.editor.workspaces && typeof ctx.editor.workspaces.list === 'function'
            ? ctx.editor.workspaces.list() : [];
        if (!currentWorkspaces.some(item => item.targetId === stage.id && item.workspace)) {
            throw new Error('请先点右侧角色树里的「舞台」，打开舞台工作区，再点「写回舞台注释」');
        }

        // 先删掉 VM 里所有旧的版本注释，避免和新的重复
        if (stage.comments) {
            for (const key of Object.keys(stage.comments)) {
                if (isVersionCommentText(commentTextOf(stage.comments[key]))) delete stage.comments[key];
            }
        }

        let method = 'workspace-xml';
        if (!writeWorkspaceComment(ctx, stage, text)) {
            const id = VERSION_COMMENT_ID;
            method = createCommentByApi(stage, id, text);
            if (!method) {
                if (!stage.comments) stage.comments = {};
                stage.comments[id] = commentObject(id, text, null);
                method = 'direct';
            }
        }
        console.info('[多版本导出] 版本注释写入方式：' + method);

        // 重画工作区：注释要显示出来，积木上的动态菜单也要重算
        try {
            if (typeof ctx.vm.emitWorkspaceUpdate === 'function') ctx.vm.emitWorkspaceUpdate();
            else if (typeof ctx.vm.emit === 'function') ctx.vm.emit('workspaceUpdate');
        } catch (error) {
            console.warn('[多版本导出] 刷新工作区失败（注释已经写入）', error);
        }
        try {
            if (ctx.vm.runtime && typeof ctx.vm.runtime.emit === 'function') {
                ctx.vm.runtime.emit('WORKSPACE_UPDATE_NEEDED');
                ctx.vm.runtime.emit('TOOLBOX_EXTENSIONS_NEED_UPDATE');
            }
        } catch (error) { /* 宿主不认这个事件 */ }

        console.info('[多版本导出] 注释写入后状态', {
            target: stage.getName && stage.getName(),
            comment: findVersionComment(stage),
            workspaceCount: (ctx.editor.workspaces && ctx.editor.workspaces.list && ctx.editor.workspaces.list().length) || 'n/a'
        });

        // 诊断：把每个工作区里跟注释有关的方法列出来，下一步就知道该走哪条 Blockly 接口
        try {
            const list = ctx.editor.workspaces && typeof ctx.editor.workspaces.list === 'function'
                ? ctx.editor.workspaces.list() : [];
            console.info('[多版本导出] 工作区注释接口', list.map(item => ({
                targetId: item.targetId,
                isStage: item.targetId === stage.id,
                methods: commentMethodsOf(item.workspace),
                refreshMethods: commentMethodsOf(item.workspace, /refresh|rebuild|sync|reload|render/i)
            })));
        } catch (error) {
            console.warn('[多版本导出] 列工作区失败', error);
        }
    }

    function commentMethodsOf(workspace, pattern) {
        const matcher = pattern || /comment/i;
        const names = new Set();
        let cursor = workspace;
        while (cursor && names.size < 200) {
            for (const name of Object.getOwnPropertyNames(cursor)) {
                if (matcher.test(name)) names.add(name);
            }
            cursor = Object.getPrototypeOf(cursor);
        }
        return Array.from(names);
    }

    function commentTextOf(comment) {
        if (!comment) return '';
        const candidates = [
            typeof comment.getText === 'function' ? comment.getText() : null,
            typeof comment.getValue === 'function' ? comment.getValue() : null,
            comment.text_,
            typeof comment.text === 'string' ? comment.text : null,
            comment.text && typeof comment.text.getText === 'function' ? comment.text.getText() : null,
            comment.text && typeof comment.text.getValue === 'function' ? comment.text.getValue() : null,
            comment.text && comment.text.text_
        ];
        for (const value of candidates) {
            if (typeof value === 'string' && value) return value;
        }
        return '';
    }

    function isVersionCommentText(text) {
        return text.includes('_mvconfig_') || text.includes('版本：');
    }

    // 工作区里所有版本注释（重复写入时可能不止一条）
    function findWorkspaceComments(ws, stage) {
        if (!ws) return [];

        let list = [];
        try {
            list = typeof ws.getTopComments === 'function' ? ws.getTopComments() : [];
        } catch (error) { list = []; }
        if (!list || !list.length) list = Array.from(ws.topComments_ || []);
        if (!list.length && ws.commentDB_) list = Object.values(ws.commentDB_);

        // getTopComments 可能返回的是 id
        list = list.map(item => (typeof item === 'string' && ws.commentDB_) ? ws.commentDB_[item] : item).filter(Boolean);

        // 再按 VM 里记着的 id 找一遍
        if (stage && stage.comments && typeof ws.getCommentById === 'function') {
            for (const id of Object.keys(stage.comments)) {
                try {
                    const found = ws.getCommentById(id);
                    if (found) list.push(found);
                } catch (error) { /* 没有这条 */ }
            }
        }

        const seen = new Set();
        return list.filter(item => {
            if (seen.has(item)) return false;
            seen.add(item);
            return isVersionCommentText(commentTextOf(item));
        });
    }

    function escapeXml(text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    /*
     * 实测 Gandi 的 Blockly 工作区有 createComment_ / addTopComment / getTopComments，
     * 没有公开的 createComment。先试 addTopComment，再退回 XML 插入。
     */
    function writeWorkspaceComment(ctx, stage, text) {
        const list = ctx.editor.workspaces && typeof ctx.editor.workspaces.list === 'function'
            ? ctx.editor.workspaces.list() : [];

        for (const item of list) {
            if (item.targetId !== stage.id || !item.workspace) continue;
            const ws = item.workspace;

            // 已有就原地更新并清掉多余的，保证舞台上只有一条
            const existingList = findWorkspaceComments(ws, stage);
            console.info('[多版本导出] 工作区现有版本注释数', existingList.length,
                existingList.map(item => commentTextOf(item).slice(0, 40)));
            if (existingList.length) {
                const keep = existingList[0];
                if (typeof keep.setText === 'function') keep.setText(text);
                else if (keep.text && typeof keep.text.setText === 'function') keep.text.setText(text);
                else keep.text = text;

                for (const duplicate of existingList.slice(1)) {
                    try {
                        if (typeof ws.removeTopComment === 'function') ws.removeTopComment(duplicate);
                        else {
                            const index = (ws.topComments_ || []).indexOf(duplicate);
                            if (index >= 0) ws.topComments_.splice(index, 1);
                        }
                    } catch (error) {
                        console.warn('[多版本导出] 删多余注释失败', error);
                    }
                }

                const id = keep.id || (typeof keep.getId === 'function' ? keep.getId() : VERSION_COMMENT_ID);
                if (!stage.comments) stage.comments = {};
                for (const key of Object.keys(stage.comments)) {
                    if (isVersionCommentText(commentTextOf(stage.comments[key]))) delete stage.comments[key];
                }
                stage.comments[id] = commentObject(id, text, null);
                console.info('[多版本导出] 已覆盖舞台上的版本注释', id, '多余', existingList.length - 1);
                return true;
            }

            // 路线 1：工作区自己的注释接口
            try {
                if (typeof ws.createComment_ === 'function' && typeof ws.addTopComment === 'function') {
                    const source = Function.prototype.toString.call(ws.createComment_);
                    const match = source.match(/\(([^)]*)\)/);
                    const names = match ? match[1].split(',').map(part => part.trim().split('=')[0].trim()).filter(Boolean) : [];
                    const values = {
                        id: VERSION_COMMENT_ID, blockId: null, x: 20, y: 20,
                        width: 360, height: 130, minimized: false, text
                    };
                    const args = names.map(name => Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined);
                    const comment = ws.createComment_.apply(ws, args);
                    if (comment) {
                        if (typeof comment.setText === 'function') comment.setText(text);
                        else comment.text = text;
                        if (typeof comment.setXY === 'function') comment.setXY(20, 20);
                        if (typeof comment.setSize === 'function') comment.setSize(360, 130);
                        ws.addTopComment(comment);
                        if (!stage.comments) stage.comments = {};
                        stage.comments[VERSION_COMMENT_ID] = commentObject(VERSION_COMMENT_ID, text, null);
                        console.info('[多版本导出] 已用 addTopComment 写入舞台注释', names);
                        return true;
                    }
                }
            } catch (error) {
                console.warn('[多版本导出] addTopComment 失败，改用 XML', error);
            }

            // 路线 2：标准 <comment> XML
            try {
                const blockly = ctx.blockly || window.Blockly;
                if (!blockly || !blockly.Xml || typeof blockly.Xml.textToDom !== 'function' ||
                    typeof blockly.Xml.appendDomToWorkspace !== 'function') continue;
                const xml = '<xml xmlns="https://developers.google.com/blockly/xml">' +
                    '<comment pinned="true" x="20" y="20" h="130" w="360">' + escapeXml(text) + '</comment>' +
                    '</xml>';
                blockly.Xml.appendDomToWorkspace(blockly.Xml.textToDom(xml), ws);
                const created = (ws.topComments_ || []).find(comment => {
                    const value = comment && comment.text;
                    const raw = value && typeof value.getText === 'function' ? value.getText() : value;
                    const content = String(raw == null ? '' : raw);
                    return content.includes('_mvconfig_') || content.includes('版本：');
                });
                if (created) {
                    const newId = created.id || (typeof created.getId === 'function' ? created.getId() : VERSION_COMMENT_ID);
                    if (!stage.comments) stage.comments = {};
                    stage.comments[newId] = commentObject(newId, text, null);
                }
                console.info('[多版本导出] 已通过 Blockly XML 写入工作区注释', created && created.id);
                return true;
            } catch (error) {
                console.warn('[多版本导出] Blockly XML 写入失败', error);
            }
        }
        return false;
    }

    async function readProject(api) {
        const blob = await api.project.snapshot();
        const entries = await MVZip.readZip(await blob.arrayBuffer());
        const raw = entries.get('project.json');
        if (!raw) throw new Error('sb3 里没有 project.json');
        return { entries, raw, project: JSON.parse(new TextDecoder().decode(raw)) };
    }

    function extensionLoaded(ctx) {
        // 最可靠的证据：运行时已经为这个扩展建了 blockInfo（积木栏就是照它画的）
        try {
            const info = ctx.vm.runtime._blockInfo;
            if (Array.isArray(info) && info.some(item => item && item.id === EXTENSION_ID)) return true;
        } catch (error) { /* 继续往下看 */ }

        try {
            if (window.Blockly && window.Blockly.Blocks && window.Blockly.Blocks['multiVersion_forVersions']) return true;
        } catch (error) { /* 继续看扩展管理器 */ }

        try {
            const manager = ctx.vm.runtime.extensionManager;
            if (manager) {
                if (typeof manager.isExtensionLoaded === 'function' && manager.isExtensionLoaded(EXTENSION_ID)) return true;
                const loaded = manager._loadedExtensions;
                if (loaded && typeof loaded.has === 'function' && loaded.has(EXTENSION_ID)) return true;
                if (loaded && typeof loaded === 'object' && loaded[EXTENSION_ID]) return true;
            }
        } catch (error) {
            console.warn('[多版本导出] 检查扩展状态失败，退回本地标记', error);
        }
        return window.__mvExtensionLoaded === true;
    }

    // 让积木栏重新读一遍扩展列表
    function refreshToolbox(ctx) {
        for (const target of [ctx.vm, ctx.vm && ctx.vm.runtime]) {
            try {
                if (target && typeof target.emit === 'function') target.emit('TOOLBOX_EXTENSIONS_NEED_UPDATE');
            } catch (error) { /* 有的宿主不认这个事件 */ }
        }
        try {
            if (typeof ctx.vm.emitWorkspaceUpdate === 'function') ctx.vm.emitWorkspaceUpdate();
        } catch (error) { /* 同上 */ }
    }

    /*
     * 扩展放在 GitHub Pages 上，插件只负责调用编辑器自己的加载入口。
     * 不能直接插 <script>：Gandi 只允许在它自己的加载流程里 extensions.register。
     */
    async function loadExtension(ctx) {
        if (extensionLoaded(ctx)) return false;

        const manager = ctx.vm && ctx.vm.extensionManager;
        if (!manager || typeof manager.loadExtensionURL !== 'function') {
            throw new Error('这个编辑器没有提供 loadExtensionURL，装不了扩展');
        }

        // 先试设置里的地址，失败再退回默认地址（比如旧配置还指着已经关掉的本地服务）
        const configured = String(ctx.settings.get('extensionUrl', '') || '').trim();
        const candidates = [...new Set([configured, DEFAULT_EXTENSION_URL].filter(Boolean))];
        const failures = [];

        for (const url of candidates) {
            try {
                await manager.loadExtensionURL(url);
            } catch (error) {
                failures.push(url + '：' + (error && error.message ? error.message : error));
                console.warn('[多版本导出] 从 ' + url + ' 加载失败', error);
                continue;
            }

            if (!extensionLoaded(ctx)) {
                failures.push(url + '：地址能打开，但扩展没注册上');
                continue;
            }

            window.__mvExtensionLoaded = true;
            refreshToolbox(ctx);
            if (url === DEFAULT_EXTENSION_URL && configured && configured !== url) {
                console.info('[多版本导出] 设置里的地址不可用，已改用默认地址');
            }
            return true;
        }

        console.error('[多版本导出] 扩展加载失败：', failures);
        throw new Error('扩展加载失败：\n' + failures.join('\n'));
    }

    function unloadExtension(ctx) {
        const api = ctx.editor && ctx.editor.extensions;
        if (!api || typeof api.uninstall !== 'function') throw new Error('这个编辑器没有提供卸载扩展的接口');
        const removed = api.uninstall(EXTENSION_ID);
        if (removed === false) throw new Error('作品里还有它的积木，编辑器拒绝卸载');
    }

    // 只做检查与裁剪，产物由调用方序列化（每个版本的项目内容不同，不能共用同一份 entries）
    function prepareVersion(project, version, pureVersions) {
        const result = MVTransform.transformProject(project, version);

        if (result.report.dynamic.length) {
            const list = result.report.dynamic.map(item => item.target + ' / ' + item.block).join('\n');
            console.error('[多版本导出] 版本参数不是固定文字', result.report.dynamic);
            throw new Error('有 ' + result.report.dynamic.length + ' 块 C 型积木的版本参数被换成了积木，判断不了它属于哪个版本：\n' + list);
        }

        const errors = MVTransform.validateProject(result.project);
        if (errors.length) {
            console.error('[多版本导出] 结构自检未通过，共 ' + errors.length + ' 条：', errors);
            throw new Error('「' + version + '」裁剪后结构有问题（共 ' + errors.length + ' 条，详情见控制台）：\n' + errors.slice(0, 8).join('\n'));
        }

        const usage = MVTransform.extensionUsage(result.project);
        const used = Object.keys(usage);
        if (pureVersions.includes(version) && used.length) {
            const detail = used.map(id => id + '（' + usage[id] + ' 块）').join('、');
            console.error('[多版本导出] 纯原版校验未通过', usage);
            throw new Error('「' + version + '」标为纯原版，但导出后仍有扩展积木：' + detail + '\n把这些积木也放进「对于 […] 中可用」里，或把这个版本从「纯原版版本」里去掉。');
        }

        return { version, project: result.project, report: result.report, usage };
    }

    async function packVersion(entries, prepared) {
        entries.set('project.json', encoder.encode(JSON.stringify(prepared.project)));
        return MVZip.writeZip(entries);
    }

    window.GandiMultiVersionPlugin = {
        id: 'yzbt.multiversion',
        name: '多版本导出',
        description: '按版本裁掉不属于它的积木，导出成普通 sb3',
        setup(ctx) {
            if (typeof MVZip === 'undefined' || typeof MVTransform === 'undefined') {
                throw new Error('这个文件不完整：请安装 dist/plugin.js（它把 zip 与裁剪逻辑一起打包了），不要装 src/plugin-main.js');
            }

            const api = ctx.editor;
            if (!api || !api.project || typeof api.project.snapshot !== 'function') {
                throw new Error('当前编辑器没有 project.snapshot，无法读取 sb3');
            }

            const state = {
                versions: ctx.settings.get('versions', '完美版,兼容版'),
                current: ctx.settings.get('current', '完美版'),
                pure: ctx.settings.get('pure', '兼容版'),
                prefix: ctx.settings.get('prefix', '作品'),
                loadExtension: ctx.settings.get('loadExtension', true),
                extensionUrl: ctx.settings.get('extensionUrl', DEFAULT_EXTENSION_URL),
                source: '面板草稿',
                busy: false
            };

            const versionList = () => MVTransform.parseVersions(state.versions);
            const pureList = () => MVTransform.parseVersions(state.pure);
            let lastExtensionError = '';

            async function applyExtension(value) {
                state.loadExtension = value;
                try {
                    if (value) {
                        const loaded = await loadExtension(ctx);
                        console.info('[多版本导出] 扩展' + (loaded ? '已加载' : '此前已加载'));
                    } else {
                        unloadExtension(ctx);
                        console.info('[多版本导出] 扩展已卸载');
                    }
                    lastExtensionError = '';
                } catch (error) {
                    const message = String(error && error.message ? error.message : error);
                    // 之前用网址装过同一个扩展时，重复注册会抛 already registered，这不算失败
                    if (/already/i.test(message)) {
                        window.__mvExtensionLoaded = true;
                        lastExtensionError = '';
                        console.info('[多版本导出] 扩展此前已由别处加载，直接用');
                        return;
                    }
                    // 卸载没成功就不能把开关留在「关」，否则下次启动又不加载
                    if (!value) state.loadExtension = true;
                    lastExtensionError = message;
                    console.error('[多版本导出] 扩展加载 / 卸载失败', error);
                    if (ctx.notifications && typeof ctx.notifications.error === 'function') {
                        ctx.notifications.error('多版本管理扩展：' + message);
                    }
                }
            }

            ctx.registerSettings('多版本导出', [
                {
                    key: 'loadExtension',
                    label: '加载多版本管理扩展',
                    hint: '打开编辑器时从下面的地址自动加载「多版本管理」',
                    type: 'switch',
                    value: state.loadExtension,
                    onChange: value => { applyExtension(value); }
                },
                {
                    key: 'extensionUrl',
                    label: '扩展地址',
                    hint: '默认指向 GitHub Pages 上的 extension.js；换地址时改这里',
                    type: 'text',
                    value: state.extensionUrl
                },
                { key: 'versions', label: '版本列表（逗号分隔）', type: 'text', value: state.versions },
                { key: 'current', label: '当前版本', type: 'text', value: state.current },
                { key: 'pure', label: '纯原版版本（导出后不允许有扩展积木）', type: 'text', value: state.pure },
                { key: 'prefix', label: '导出文件名前缀', type: 'text', value: state.prefix }
            ]);

            ctx.registerEntry({
                id: 'open',
                label: '多版本导出',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h7l2 2h7v9H4z"/><path d="M4 7V5h6l2 2"/></svg>',
                onClick: () => ctx.openPanel('main', true)
            });

            function renderPanel(host) {
                host.innerHTML = '';

                const wrap = document.createElement('div');
                wrap.style.cssText = 'display:flex;flex-direction:column;gap:9px;padding:12px;font-size:12px;color:var(--g-text);';

                const note = document.createElement('div');
                note.style.cssText = 'color:var(--g-text-dim);line-height:1.6;';
                note.textContent = '扩展负责积木，这个面板负责按版本裁剪。导出的都是普通 sb3。';
                wrap.appendChild(note);

                const label = text => {
                    const element = document.createElement('label');
                    element.textContent = text;
                    return element;
                };
                const field = value => {
                    const input = document.createElement('input');
                    input.value = value;
                    input.style.cssText = 'padding:6px 8px;border:1px solid var(--g-line);border-radius:6px;background:var(--g-panel);color:var(--g-text);';
                    return input;
                };
                const button = (text, primary) => {
                    const element = document.createElement('button');
                    element.textContent = text;
                    element.style.cssText = 'padding:6px 10px;border:1px solid var(--g-line);border-radius:6px;cursor:pointer;' +
                        (primary ? 'background:var(--g-accent);color:#fff;' : 'background:transparent;color:var(--g-text);');
                    return element;
                };

                const extLine = document.createElement('div');
                extLine.style.cssText = 'color:var(--g-text-dim);';
                const loadButton = button('加载扩展');
                const extRow = document.createElement('div');
                extRow.style.cssText = 'display:flex;gap:8px;align-items:center;';
                extRow.append(loadButton, extLine);

                function renderExtensionState() {
                    const loaded = extensionLoaded(ctx);
                    let text = '扩展：' + (loaded ? '已加载' : '未加载');
                    if (!state.loadExtension) text += '（设置里的开关已关）';
                    if (!loaded && lastExtensionError) text += ' · ' + lastExtensionError;
                    extLine.textContent = text;
                    extLine.style.color = (!loaded && lastExtensionError) ? '#d9534f' : 'var(--g-text-dim)';
                    loadButton.style.display = loaded ? 'none' : '';
                }

                loadButton.addEventListener('click', async () => {
                    await applyExtension(true);
                    renderExtensionState();
                    setStatus(extensionLoaded(ctx) ? '扩展已加载，积木栏会多出「多版本管理」' : '扩展没加载成功，详情见控制台', !extensionLoaded(ctx));
                });

                const versionsInput = field(state.versions);
                versionsInput.addEventListener('input', () => {
                    state.versions = versionsInput.value;
                    state.source = '面板草稿';
                    ctx.settings.set('versions', state.versions);
                    renderSource();
                    renderCurrent();
                });

                const sourceLine = document.createElement('div');
                sourceLine.style.cssText = 'color:var(--g-text-dim);';
                function renderSource() {
                    sourceLine.textContent = '来源：' + state.source;
                }

                const readButton = button('从作品读取');
                const writeButton = button('写回舞台注释');
                const sourceRow = document.createElement('div');
                sourceRow.style.cssText = 'display:flex;gap:8px;';
                sourceRow.append(readButton, writeButton);

                const currentSelect = document.createElement('select');
                currentSelect.style.cssText = versionsInput.style.cssText;
                currentSelect.addEventListener('change', () => {
                    state.current = currentSelect.value;
                    ctx.settings.set('current', state.current);
                });

                function renderCurrent() {
                    const list = versionList();
                    currentSelect.innerHTML = '';
                    for (const name of list) {
                        const option = document.createElement('option');
                        option.value = name;
                        option.textContent = name;
                        currentSelect.appendChild(option);
                    }
                    if (list.includes(state.current)) currentSelect.value = state.current;
                    else if (list.length) {
                        state.current = list[0];
                        currentSelect.value = list[0];
                    }
                }

                const pureInput = field(state.pure);
                pureInput.addEventListener('input', () => {
                    state.pure = pureInput.value;
                    ctx.settings.set('pure', state.pure);
                });

                const prefixInput = field(state.prefix);
                prefixInput.addEventListener('input', () => {
                    state.prefix = prefixInput.value || '作品';
                    ctx.settings.set('prefix', state.prefix);
                });

                const status = document.createElement('div');
                status.style.cssText = 'white-space:pre-wrap;line-height:1.6;color:var(--g-text-dim);min-height:18px;';
                function setStatus(text, isError) {
                    status.textContent = text;
                    status.style.color = isError ? '#d9534f' : 'var(--g-text-dim)';
                }

                const exportOne = button('导出当前版本', true);
                const exportAll = button('导出所有版本', true);
                const exportSource = button('导出源作品');
                const setCurrent = button('设为运行版本');
                const buttons = [readButton, writeButton, exportOne, exportAll, exportSource, setCurrent];
                const row = document.createElement('div');
                row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
                row.append(exportOne, exportAll, exportSource, setCurrent);

                async function withBusy(task) {
                    if (state.busy) return;
                    state.busy = true;
                    buttons.forEach(item => { item.disabled = true; });
                    try {
                        await task();
                    } catch (error) {
                        console.error('[多版本导出]', error);
                        setStatus(String(error && error.message ? error.message : error), true);
                    } finally {
                        state.busy = false;
                        buttons.forEach(item => { item.disabled = false; });
                    }
                }

                readButton.addEventListener('click', () => {
                    const list = readVersionList(ctx);
                    if (!list) {
                        setStatus('舞台上还没有版本注释。点「写回舞台注释」建一条。', true);
                        return;
                    }
                    state.versions = list.join(',');
                    versionsInput.value = state.versions;
                    state.source = '舞台注释';
                    ctx.settings.set('versions', state.versions);
                    renderSource();
                    renderCurrent();
                    setStatus('已读取 ' + list.length + ' 个版本');
                });

                writeButton.addEventListener('click', () => {
                    try {
                        const list = versionList();
                        if (!list.length) throw new Error('版本列表为空');
                        writeVersionList(ctx, list);
                        state.source = '舞台注释';
                        renderSource();
                        setStatus('已写入舞台注释：' + list.join('、'));
                    } catch (error) {
                        console.error('[多版本导出]', error);
                        setStatus(String(error && error.message ? error.message : error), true);
                    }
                });

                exportOne.addEventListener('click', () => withBusy(async () => {
                    const version = currentSelect.value;
                    if (!version) throw new Error('先填版本列表');
                    setStatus('正在读取作品…');
                    const { entries, project } = await readProject(api);
                    const prepared = prepareVersion(project, version, pureList());
                    const bytes = await packVersion(entries, prepared);
                    download(bytes, safeName(state.prefix) + '-' + safeName(version) + '.sb3');
                    console.info('[多版本导出] 已导出', version, prepared.report);
                    const used = Object.keys(prepared.usage);
                    setStatus('已导出 ' + version + '.sb3\n移除 ' + prepared.report.removed + ' 段，拆壳 ' + prepared.report.unwrapped + ' 段' +
                        (used.length ? '\n仍带扩展：' + used.map(id => id + '×' + prepared.usage[id]).join('、') : ''));
                }));

                exportAll.addEventListener('click', () => withBusy(async () => {
                    const list = versionList();
                    if (!list.length) throw new Error('先填版本列表');
                    setStatus('正在读取作品…');
                    const { entries, raw, project } = await readProject(api);

                    const prefix = safeName(state.prefix);
                    const outer = new Map();
                    const built = [];

                    for (const version of list) {
                        setStatus('正在裁剪「' + version + '」…');
                        const prepared = prepareVersion(project, version, pureList());
                        // 每个版本都要用自己那份 project.json 打包，entries 里的资源可以共用
                        const bytes = await packVersion(entries, prepared);
                        outer.set(prefix + '-' + safeName(version) + '.sb3', bytes);
                        built.push(prepared);
                    }

                    entries.set('project.json', raw);
                    outer.set(prefix + '-源作品.sb3', await MVZip.writeZip(entries));

                    const manifest = {
                        project: prefix,
                        exportedAt: new Date().toISOString(),
                        source: prefix + '-源作品.sb3',
                        versions: built.map(item => ({
                            name: item.version,
                            file: prefix + '-' + safeName(item.version) + '.sb3',
                            removed: item.report.removed,
                            unwrapped: item.report.unwrapped,
                            extensions: item.usage
                        }))
                    };
                    outer.set('versions.json', encoder.encode(JSON.stringify(manifest, null, 2)));

                    const zipBytes = await MVZip.writeZip(outer);
                    download(zipBytes, prefix + '-版本包.zip');
                    console.info('[多版本导出] 已导出全部版本', manifest);
                    setStatus('已导出 ' + built.length + ' 个版本 + 源作品（' + Math.round(zipBytes.length / 1024) + ' KB）\n' +
                        built.map(item => '· ' + item.version + '：移除 ' + item.report.removed + '，拆壳 ' + item.report.unwrapped).join('\n'));
                }));

                exportSource.addEventListener('click', () => withBusy(async () => {
                    setStatus('正在读取作品…');
                    const { entries } = await readProject(api);
                    const bytes = await MVZip.writeZip(entries);
                    download(bytes, safeName(state.prefix) + '-源作品.sb3');
                    setStatus('已导出源作品.sb3（带扩展，可继续编辑）');
                }));

                setCurrent.addEventListener('click', () => {
                    const version = currentSelect.value;
                    try {
                        const stage = ctx.vm.runtime.getTargetForStage();
                        let variable = stage.lookupVariableByNameAndType(VERSION_VARIABLE, '');
                        if (!variable) {
                            stage.createVariable('__currentVersion', VERSION_VARIABLE, '');
                            variable = stage.lookupVariableByNameAndType(VERSION_VARIABLE, '');
                            if (ctx.vm.emitWorkspaceUpdate) ctx.vm.emitWorkspaceUpdate();
                        }
                        if (!variable) throw new Error('没能创建变量 ' + VERSION_VARIABLE);
                        variable.value = version;
                        setStatus('运行版本已设为「' + version + '」');
                    } catch (error) {
                        console.error('[多版本导出]', error);
                        setStatus('设置失败：' + (error && error.message ? error.message : error), true);
                    }
                });

                wrap.append(
                    extRow,
                    versionsInput, sourceRow, sourceLine,
                    label('当前版本（导出用）'), currentSelect,
                    label('纯原版版本（导出后不允许有扩展积木）'), pureInput,
                    label('文件名前缀'), prefixInput,
                    row, status
                );
                host.appendChild(wrap);

                const fromProject = readVersionList(ctx);
                if (fromProject && fromProject.length) {
                    state.versions = fromProject.join(',');
                    versionsInput.value = state.versions;
                    state.source = '舞台注释';
                }
                renderSource();
                renderCurrent();
                renderExtensionState();
                return () => {};
            }

            ctx.registerPanel('main', '多版本导出', renderPanel);

            // 开关默认开着：插件装上后自动加载扩展。
            // 插件 setup 往往早于编辑器就绪，第一次多半加载不了，所以带退避重试。
            let autoLoadTimer = null;
            let autoTries = 0;

            function autoLoad() {
                autoLoadTimer = null;
                if (!state.loadExtension || extensionLoaded(ctx)) return;
                loadExtension(ctx)
                    .then(loaded => {
                        autoTries = 0;
                        if (loaded) console.info('[多版本导出] 扩展已自动加载');
                    })
                    .catch(error => {
                        autoTries++;
                        lastExtensionError = String(error && error.message ? error.message : error);
                        console.warn('[多版本导出] 自动加载第 ' + autoTries + ' 次没成功', error);
                        if (autoTries < 8) autoLoadTimer = setTimeout(autoLoad, 800 + autoTries * 700);
                    });
            }

            if (state.loadExtension) autoLoadTimer = setTimeout(autoLoad, 500);

            return () => {
                if (autoLoadTimer) clearTimeout(autoLoadTimer);
            };
        }
    };
})();
