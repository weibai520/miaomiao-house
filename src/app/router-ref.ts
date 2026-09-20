/* ===========================================================
   router-ref.ts —— 路由的全局引用
   ---------------------------------------------------------------
   首页房间目录、命令面板都需要"跳到某个房间"这个动作，
   但它们不应该 import main.ts（会形成循环引用）。
   所以这里只放一个引用槽，由 main 注入。
   =========================================================== */

import type { Router } from '@/core/router';

export const routerRef: { current: Router | null } = { current: null };

/** 命令面板的打开函数，同样避免循环引用 */
export const paletteRef: { current: (() => void) | null } = { current: null };
