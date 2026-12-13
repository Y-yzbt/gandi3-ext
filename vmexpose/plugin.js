/*
 * 控制台 VM 暴露插件
 * 把 setup(ctx) 里的底层对象挂到 window，方便在控制台直接操作编辑器 VM。
 *
 * 依据（Gandi 3.0 文档）：
 *  - plugin-dev：setup(ctx) 的 ctx.vm 就是编辑器的虚拟机（scratch-vm）
 *  - 插件和编辑器在同一页面运行，是受信任 JS，可读写 window
 *  - plugin-editor-api 2.3：插件不是安全沙箱
 *
 * 装法：设置 → 插件 → 安装插件 → 填本文件的 URL。
 * 用法：控制台里 scratch.vm / vm / window.gandi 均可。
 */
(function () {
    'use strict';

    var MOUNTS = [
        ['vm', 'ctx.vm'],
        ['editor', 'ctx.editor'],
        ['engine', 'ctx.engine'],
        ['blockly', 'ctx.blockly'],
        ['workspace', 'ctx.workspace']
    ];

    function setup(ctx) {
        var gandi = {};
        MOUNTS.forEach(function (pair) {
            var key = pair[0];
            var value = ctx[key];
            if (value !== undefined && value !== null) {
                gandi[key] = value;
            }
        });

        // 主入口：window.gandi.vm —— 和插件自身的 window 全局不冲突
        window.gandi = gandi;
        // 控制台常用别名
        window.scratch = window.scratch || {};
        window.scratch.vm = gandi.vm;
        window.vm = gandi.vm;

        if (gandi.vm && window.console && console.info) {
            console.info(
                '[vm-expose] 已挂载：window.gandi.vm、window.scratch.vm、window.vm。' +
                '角色数 ' + ((gandi.vm.runtime && gandi.vm.runtime.targets || []).length)
            );
        }

        // 卸载时摘掉我们挂上的东西；如果别处改过这些别名，就不动它们。
        return function dispose() {
            if (window.gandi === gandi) delete window.gandi;
            if (window.scratch && window.scratch.vm === gandi.vm) delete window.scratch.vm;
            if (window.vm === gandi.vm) delete window.vm;
        };
    }

    window.GandiVmExposePlugin = {
        id: 'yzbt.vm-expose',
        name: '控制台 VM',
        description: '把 ctx.vm 挂到 window.gandi.vm / window.scratch.vm，方便控制台调试',
        setup: setup
    };
})();
