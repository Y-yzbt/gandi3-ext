/* Gandi 3.0 多版本导出插件（原型）· 由 build.mjs 生成，勿直接编辑 */
// ---- extension.js（内嵌，供「加载多版本管理扩展」开关使用）----
window.__MV_EXTENSION_SOURCE = "/*\n * 多版本管理 · Gandi 3.0 扩展（原型）\n *\n * 只有一块 C 型积木：「对于 [版本] 中可用」。\n * 版本用逗号分隔，例如「完美版,兼容版」。\n * 运行时的当前版本从全局变量 __当前版本 读；没有这个变量或值为空时，一律执行（方便直接打开源作品）。\n *\n * 导出时由插件按版本裁剪，这个扩展本身不参与导出后的作品。\n */\n(function (Scratch) {\n    'use strict';\n\n    const VERSION_VARIABLE = '__当前版本';\n\n    function parse(raw) {\n        return String(raw == null ? '' : raw)\n            .split(/[,，、]/)\n            .map(item => item.trim())\n            .filter(Boolean);\n    }\n\n    class MultiVersion {\n        getInfo() {\n            return {\n                id: 'multiVersion',\n                name: '多版本管理',\n                color1: '#5C6BC0',\n                color2: '#4A58A8',\n                color3: '#3F4B8F',\n                blocks: [\n                    {\n                        opcode: 'forVersions',\n                        blockType: Scratch.BlockType.CONDITIONAL,\n                        text: '对于 [VERSIONS] 中可用',\n                        arguments: {\n                            VERSIONS: {\n                                type: Scratch.ArgumentType.STRING,\n                                defaultValue: '完美版,兼容版'\n                            }\n                        }\n                    }\n                ]\n            };\n        }\n\n        forVersions(args, util) {\n            const versions = parse(args.VERSIONS);\n            let current = '';\n            try {\n                const variable = util.target.lookupVariableByNameAndType(VERSION_VARIABLE, '');\n                current = variable ? String(variable.value == null ? '' : variable.value).trim() : '';\n            } catch (error) {\n                current = '';\n            }\n            if (!current || versions.includes(current)) {\n                util.startBranch(1, false);\n            }\n        }\n    }\n\n    Scratch.extensions.register(new MultiVersion());\n})(Scratch);\n";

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
     * 版本参数可能落在两个地方，取决于扩展把 VERSIONS 声明成
     * 字段（下拉菜单）还是文本参数（输入）：
     *   fields.VERSIONS = ["完美版,兼容版", null]
     *   inputs.VERSIONS = [1, [10, "完美版"]]
     * 文本参数里被拖进积木时（[3, "blockId", ...]）版本名就不是静态的了，
     * 这种情况返回 dynamic，由调用方中止导出，而不是猜一个。
     */
    function versionsOf(block, blocks) {
        if (block.fields && block.fields[FIELD]) {
            return { versions: parseVersions(block.fields[FIELD][0]), dynamic: false };
        }
        const input = block.inputs && block.inputs[FIELD];
        if (!input) return { versions: [], dynamic: false };

        const slot = input[1];
        if (typeof slot === 'string') {
            const shadow = blocks[slot];
            const text = shadow && shadow.fields && shadow.fields.TEXT;
            if (text) return { versions: parseVersions(text[0]), dynamic: false };
            return { versions: [], dynamic: true };
        }
        if (Array.isArray(slot)) return { versions: parseVersions(slot[1]), dynamic: false };
        return { versions: [], dynamic: true };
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

    const api = { EXT_ID, OPCODE, FIELD, parseVersions, versionsOf, transformProject, validateProject, topLevelStacks, extensionUsage };
    root.MVTransform = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

// ---- src/plugin-main.js ----
/*
 * 多版本导出 · 编辑器插件（原型）
 * 依赖同目录内联的 MVZip 与 MVTransform（build.mjs 会把三份拼成一个文件）。
 *
 * 三个功能：
 *   1. 版本列表可以从作品里的列表变量 __版本 读，也能写回去
 *   2. 一次导出所有版本：外层 zip 里放 N 个 sb3 + versions.json + 源作品
 *   3. 标为「纯原版」的版本，导出后若还带扩展积木就拒绝产出
 */
(function () {
    'use strict';

    const VERSION_VARIABLE = '__当前版本';
    const LIST_VARIABLE = '__版本';
    const EXTENSION_ID = 'multiVersion';
    const EXTENSION_SOURCE = window.__MV_EXTENSION_SOURCE || '';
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

    function lookup(ctx, name, type) {
        const stage = ctx.vm.runtime.getTargetForStage();
        return stage ? stage.lookupVariableByNameAndType(name, type) : null;
    }

    function readVersionList(ctx) {
        try {
            const variable = lookup(ctx, LIST_VARIABLE, 'list');
            if (!variable || !Array.isArray(variable.value)) return null;
            return variable.value.map(item => String(item)).filter(Boolean);
        } catch (error) {
            console.warn('[多版本导出] 读取 ' + LIST_VARIABLE + ' 失败', error);
            return null;
        }
    }

    function writeVersionList(ctx, names) {
        const stage = ctx.vm.runtime.getTargetForStage();
        if (!stage) throw new Error('找不到舞台，无法写入版本列表');
        let variable = stage.lookupVariableByNameAndType(LIST_VARIABLE, 'list');
        if (!variable) {
            stage.createVariable('__versionList', LIST_VARIABLE, 'list');
            variable = stage.lookupVariableByNameAndType(LIST_VARIABLE, 'list');
            if (ctx.vm.emitWorkspaceUpdate) ctx.vm.emitWorkspaceUpdate();
        }
        if (!variable) throw new Error('创建列表 ' + LIST_VARIABLE + ' 失败');
        variable.value = names.slice();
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

    function injectScript(url) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('脚本被拦下了（页面可能不允许 blob: 脚本）'));
            document.head.appendChild(script);
        });
    }

    /*
     * 用 blob 脚本把内嵌的扩展注册进页面。
     * 关键：Gandi 只允许在「加载扩展的过程中」调 extensions.register，
     * 直接插一个 <script> 会报 all extensions.register too late，
     * 所以优先走编辑器自己的 extensionManager.loadExtensionURL。
     */
    // 把内嵌源码变成一个自包含的 data: URL（不依赖任何服务器）
    function dataUrl(source) {
        const bytes = new TextEncoder().encode(source);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        return 'data:text/javascript;base64,' + btoa(binary);
    }

    /*
     * 把内嵌的扩展注册进页面。
     * Gandi 只认它认识的地址：blob 会被拒（Extension not found），http(s) 和 data 可以试。
     */
    async function loadExtension(ctx) {
        if (extensionLoaded(ctx)) return false;
        if (!EXTENSION_SOURCE) throw new Error('插件里没有内嵌扩展源码');

        const url = URL.createObjectURL(new Blob([EXTENSION_SOURCE], { type: 'text/javascript' }));
        const manager = ctx.vm && ctx.vm.extensionManager;
        const editorExtensions = ctx.editor && ctx.editor.extensions;
        const attempts = [];
        let lastError = null;

        const succeed = () => {
            URL.revokeObjectURL(url);
            window.__mvExtensionLoaded = true;
            refreshToolbox(ctx);
            return true;
        };

        const tryURL = async (label, target) => {
            if (!target || !manager || typeof manager.loadExtensionURL !== 'function') return false;
            try {
                await manager.loadExtensionURL(target);
                if (extensionLoaded(ctx)) return true;
                attempts.push(label + '：走完但积木没注册上');
            } catch (error) {
                lastError = error;
                attempts.push(label + '：' + (error && error.message ? error.message : error));
                console.warn('[多版本导出] ' + label + ' 失败', error);
            }
            return false;
        };

        // 路线 0：用户配过扩展网址
        const configured = String(ctx.settings.get('extensionUrl', '') || '').trim();
        if (configured && await tryURL('网址加载', configured)) return succeed();

        // 路线 1：内嵌源码 → data URL（自包含，不需要服务器）
        if (await tryURL('内嵌 data URL', dataUrl(EXTENSION_SOURCE))) return succeed();

        // 路线 2：编辑器自己的安装入口
        if (editorExtensions && typeof editorExtensions.install === 'function') {
            try {
                await editorExtensions.install(EXTENSION_ID, url);
                if (extensionLoaded(ctx)) return succeed();
                attempts.push('install：走完但积木没注册上');
            } catch (error) {
                lastError = error;
                attempts.push('install：' + (error && error.message ? error.message : error));
                console.warn('[多版本导出] extensions.install 失败', error);
            }
        }

        // 路线 2：走扩展管理器的加载流程，它会先把「加载中」状态打开
        if (manager && typeof manager.loadExtensionURL === 'function') {
            try {
                await manager.loadExtensionURL(url);
                if (extensionLoaded(ctx)) return succeed();
                attempts.push('loadExtensionURL：走完但积木没注册上');
            } catch (error) {
                lastError = error;
                attempts.push('loadExtensionURL：' + (error && error.message ? error.message : error));
                console.warn('[多版本导出] loadExtensionURL 失败', error);
            }
        }

        // 路线 3：临时打开管理器上的「加载中」标记，再注入脚本（碰内部字段，取不到就跳过）
        const saved = [];
        try {
            if (manager) {
                for (const key of ['_loadingExtension', '_isLoadingExtension', '_extensionLoading']) {
                    if (key in manager) {
                        saved.push([key, manager[key]]);
                        manager[key] = true;
                    }
                }
            }
            await injectScript(url);
        } catch (error) {
            lastError = error;
            attempts.push('脚本注入：' + (error && error.message ? error.message : error));
        } finally {
            if (manager) {
                for (const [key, value] of saved) manager[key] = value;
            }
        }

        if (extensionLoaded(ctx)) return succeed();

        URL.revokeObjectURL(url);
        window.__mvExtensionLoaded = false;
        console.error('[多版本导出] 三条路都没成功：', attempts, lastError);
        throw new Error('扩展没注册上（' + attempts.join('；') + '）。把 extension.js 放到一个网址，填进设置里的「扩展网址」，之后就会自动加载');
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
                extensionUrl: ctx.settings.get('extensionUrl', ''),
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
                    hint: '打开编辑器时自动加载「多版本管理」。内嵌方式被浏览器挡下时，用下面的扩展网址',
                    type: 'switch',
                    value: state.loadExtension,
                    onChange: value => { applyExtension(value); }
                },
                {
                    key: 'extensionUrl',
                    label: '扩展网址（可选）',
                    hint: '把 extension.js 放到任意 https 地址后填在这里，每次开编辑器会自动加载它',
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

            ctx.registerPanel('main', '多版本导出', host => {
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
                const writeButton = button('写回作品');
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
                        setStatus('作品里没有列表变量 ' + LIST_VARIABLE + '。先点「写回作品」建一个。', true);
                        return;
                    }
                    state.versions = list.join(',');
                    versionsInput.value = state.versions;
                    state.source = '作品变量 ' + LIST_VARIABLE;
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
                        state.source = '作品变量 ' + LIST_VARIABLE;
                        renderSource();
                        setStatus('已写入 ' + LIST_VARIABLE + '：' + list.join('、'));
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
                    state.source = '作品变量 ' + LIST_VARIABLE;
                }
                renderSource();
                renderCurrent();
                renderExtensionState();
                return () => {};
            });

            // 开关默认开着：插件一装上就把扩展注册进编辑器，积木栏立刻多出「多版本管理」
            if (state.loadExtension) applyExtension(true);

            return () => {};
        }
    };
})();
