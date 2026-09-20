/* ===========================================================
   asset.ts —— 把写死的绝对路径变成跟随部署位置的路径
   ---------------------------------------------------------------
   为什么需要这个东西：

   本地开发时站点跑在 http://localhost:5273/，也就是**根目录**，
   所以 `/avatar/x.png` 这种写法没问题。

   但 GitHub Pages 的项目页跑在 https://用户名.github.io/仓库名/ ——
   **子目录**。这时候 `/avatar/x.png` 会被解析成
   https://用户名.github.io/avatar/x.png，直接 404。
   表现是首页所有图、头像、我的屋 iframe 全部加载失败，
   而控制台里只有一堆 404，很容易误以为是图片没传上去。

   Vite 提供 import.meta.env.BASE_URL：
     开发时是 '/'            → 拼出来还是 /avatar/x.png
     构建到项目页时是 '/仓库名/' → 拼出来是 /仓库名/avatar/x.png
   两边都对，所以开发不用改，部署也不用改。

   ---------------------------------------------------------------
   为什么要写这个 cast 而不是直接用 import.meta.env
   ---------------------------------------------------------------
   直接用需要 vite/client 的类型声明，而本项目的 tsconfig 没引它。
   加一行 /// <reference types="vite/client" /> 当然可以，
   但那样会把整个 Vite 客户端类型面暴露进来（包括一堆用不到的 HMR 类型）。
   这里只是读一个字符串，用最小的 cast 更划算。

   用法：所有指向 public/ 下资源的路径都过一遍 asset()
       asset('/avatar/weibai-192.png')   ✓
       '/avatar/weibai-192.png'          ✗ 部署到子目录就断
   =========================================================== */

/** 当前部署的基路径，保证以 / 结尾（Vite 的 BASE_URL 本来就带） */
const BASE: string = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

/**
 * 把 public/ 下的资源路径解析成**跟随部署位置**的路径。
 * 传入的 path 必须以 / 开头，风格和原来一致。
 */
export function asset(path: string): string {
  if (!path.startsWith('/')) return path;
  // BASE 自带结尾斜杠，path 自带开头斜杠，去掉一个避免出现 //
  return BASE.replace(/\/$/, '') + path;
}
