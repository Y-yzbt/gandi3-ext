/*
 * 多版本管理 · Gandi 3.0 扩展
 *
 * 一块 C 型积木：「对于 [版本]、[版本] 中可用」。
 * 版本是可扩展输入项（➕ 可加槽），每个槽是下拉菜单，选项来自舞台注释里那一行「版本：…」。
 * 槽也能塞 reporter —— 注释不在、或者临时想试一个名字时照样能用。
 *
 * 运行时的当前版本从全局变量 __当前版本 读；没有这个变量或值为空时一律执行，
 * 这样直接打开源作品不会卡住。
 *
 * 导出时由插件按版本裁剪，扩展本身不进导出的作品。
 */
(function (Scratch) {
    'use strict';

    const VERSION_VARIABLE = '__当前版本';
    const MARK = '版本：';
    const MARKER = '_mvconfig_';
    const DEFAULT_VERSIONS = ['完美版', '兼容版'];

    // 加载器装完扩展后会把 Scratch.vm 清成 null，但已经拿到的 runtime 对象仍然有效，
    // 所以在这里先抓一次，之后在积木调用里再刷新。
    let runtimeRef = null;
    try {
        if (Scratch.vm && Scratch.vm.runtime) runtimeRef = Scratch.vm.runtime;
    } catch (error) {
        runtimeRef = null;
    }

    function captureRuntime(util) {
        if (util && util.runtime) runtimeRef = util.runtime;
        return runtimeRef;
    }

    function parseVersions(raw) {
        return String(raw == null ? '' : raw)
            .split(/[,，、]/)
            .map(item => item.trim())
            .filter(Boolean);
    }

    /*
     * 版本列表存在舞台的一条注释里，格式是：
     *   多版本管理（由插件维护，改「版本：」这一行即可）
     *   版本：完美版，兼容版
     * 只认 blockId 为空的那条浮动注释，避免误读积木上的注释。
     */
    function readVersionList(runtime) {
        if (!runtime) return [];
        try {
            const stage = runtime.getTargetForStage();
            const comments = stage && stage.comments;
            if (!comments) return [];
            for (const id of Object.keys(comments)) {
                const comment = comments[id];
                if (!comment || comment.blockId) continue;
                const text = String(comment.text == null ? '' : comment.text);
                const lines = text.split(/\r?\n/);

                // 新格式：{"versions":[...]} // _mvconfig_
                const marked = lines.find(item => item.includes('// ' + MARKER));
                if (marked) {
                    try {
                        const data = JSON.parse(marked.slice(0, marked.indexOf('// ' + MARKER)).trim());
                        const values = Array.isArray(data) ? data : data.versions;
                        if (Array.isArray(values)) {
                            const names = values.map(item => String(item).trim()).filter(Boolean);
                            if (names.length) return names;
                        }
                    } catch (error) {
                        console.warn('[多版本管理] 注释里的 JSON 解析失败', error);
                    }
                    continue;
                }

                // 旧格式：版本：完美版，兼容版
                const line = lines.find(item => item.trim().startsWith(MARK));
                if (!line) continue;
                const list = parseVersions(line.slice(line.indexOf(MARK) + MARK.length));
                if (list.length) return list;
            }
        } catch (error) {
            console.warn('[多版本管理] 读舞台注释失败', error);
        }
        return [];
    }

    class MultiVersion {
        getInfo() {
            return {
                id: 'multiVersion',
                name: '多版本管理',
                color1: '#5C6BC0',
                color2: '#4A58A8',
                color3: '#3F4B8F',
                blocks: [
                    {
                        opcode: 'forVersions',
                        blockType: Scratch.BlockType.CONDITIONAL,
                        text: '对于 [EXPAND] 中可用',
                        expandable: {
                            slot: [{
                                name: 'VERSION',
                                type: Scratch.ArgumentType.STRING,
                                menu: 'versions',
                                defaultValue: '完美版'
                            }],
                            between: '、',
                            min: 1,
                            max: 32,
                            start: 1,
                            addTooltip: '再加一个版本',
                            removeTooltip: '少一个版本'
                        }
                    },
                    {
                        // 积木栏里的按钮，不是可拖的积木；func 必须稳定，点击调用同名方法
                        func: 'REFRESH_VERSIONS',
                        blockType: Scratch.BlockType.BUTTON,
                        text: '刷新版本列表'
                    }
                ],
                menus: {
                    // acceptReporters 必须为 true：可扩展参数的槽要求菜单能接收 reporter，
                    // 否则它在积木上是下拉字段，按 input 增删的机制处理不了
                    versions: {
                        acceptReporters: true,
                        items: 'getVersionMenu'
                    }
                }
            };
        }

        // 积木栏里的「刷新版本列表」：改完舞台注释后不用重载页面
        REFRESH_VERSIONS() {
            const runtime = captureRuntime(null);
            const emit = (target, event) => {
                try {
                    if (target && typeof target.emit === 'function') target.emit(event);
                } catch (error) { /* 宿主不认就算了 */ }
            };

            try {
                const manager = runtime && runtime.extensionManager;
                if (manager && typeof manager.refreshBlocks === 'function') manager.refreshBlocks();
                else if (runtime && typeof runtime.refreshBlocks === 'function') runtime.refreshBlocks();
            } catch (error) {
                console.warn('[多版本管理] 刷新积木定义失败', error);
            }

            emit(runtime, 'TOOLBOX_EXTENSIONS_NEED_UPDATE');
            emit(runtime, 'WORKSPACE_UPDATE_NEEDED');
        }

        getVersionMenu() {
            const list = readVersionList(runtimeRef);
            const items = list.length ? list : DEFAULT_VERSIONS;
            return items.map(name => ({ text: name, value: name }));
        }

        forVersions(args, util) {
            const runtime = captureRuntime(util);

            // 先看注释里有没有更新过（用户可能刚在注释里加了版本）
            const known = readVersionList(runtime);
            let current = '';
            try {
                const variable = util.target.lookupVariableByNameAndType(VERSION_VARIABLE, '');
                current = variable ? String(variable.value == null ? '' : variable.value).trim() : '';
            } catch (error) {
                current = '';
            }

            const picked = Scratch.expandedValues(args, 'VERSION')
                .flatMap(value => parseVersions(value));
            const allowed = picked.length ? picked : known;

            // 没设当前版本、或没写任何版本时一律执行
            if (!current || !allowed.length || allowed.includes(current)) {
                util.startBranch(1, false);
            }
        }
    }

    Scratch.extensions.register(new MultiVersion());
})(Scratch);
