/*
 * 多版本管理 · Gandi 3.0 扩展（原型）
 *
 * 只有一块 C 型积木：「对于 [版本] 中可用」。
 * 版本用逗号分隔，例如「完美版,兼容版」。
 * 运行时的当前版本从全局变量 __当前版本 读；没有这个变量或值为空时，一律执行（方便直接打开源作品）。
 *
 * 导出时由插件按版本裁剪，这个扩展本身不参与导出后的作品。
 */
(function (Scratch) {
    'use strict';

    const VERSION_VARIABLE = '__当前版本';

    function parse(raw) {
        return String(raw == null ? '' : raw)
            .split(/[,，、]/)
            .map(item => item.trim())
            .filter(Boolean);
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
                        text: '对于 [VERSIONS] 中可用',
                        arguments: {
                            VERSIONS: {
                                type: Scratch.ArgumentType.STRING,
                                defaultValue: '完美版,兼容版'
                            }
                        }
                    }
                ]
            };
        }

        forVersions(args, util) {
            const versions = parse(args.VERSIONS);
            let current = '';
            try {
                const variable = util.target.lookupVariableByNameAndType(VERSION_VARIABLE, '');
                current = variable ? String(variable.value == null ? '' : variable.value).trim() : '';
            } catch (error) {
                current = '';
            }
            if (!current || versions.includes(current)) {
                util.startBranch(1, false);
            }
        }
    }

    Scratch.extensions.register(new MultiVersion());
})(Scratch);
