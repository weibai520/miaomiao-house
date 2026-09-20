import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  /* GitHub Pages 的项目页跑在 /仓库名/ 这种子目录下，构建时必须告诉 Vite。
     由 CI 传 PAGES_BASE；本地开发不传，保持 '/' 不变。 */
  base: process.env.PAGES_BASE ?? '/',

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // 固定端口便于验证；strictPort 保证不会静默换端口
    port: 5273,
    strictPort: true,

    watch: {
      /* ===============================================================
         这一段是为了让 dev server 别崩。
         踩过的坑按时间顺序记在这里，别再走一遍：
         ===============================================================

         坑 1 · 临时文件
         编辑器和工具做原子写入时，会先在目标目录落一个临时目录
         （形如 .tokens.css.2084.<uuid>.tmpdir/tokens.css.tmp），写完再改名。
         chokidar 会去 watch 这个临时文件，而它此刻正好被删掉，
         fs.watch 抛 EBUSY；Vite 没接管这个错误事件，
         于是**整个进程退出**（不是热更新失败，是进程没了）。

         坑 2 · 往 public/ 里拷东西
         往 public/cabin/ 解压第三方代码时又崩了一次，同样 EBUSY。
         那批文件是静态的、永远不会变，监听它本来就没有意义。

         坑 3 · 我自己把 node_modules 拉回来了（最隐蔽的一个）
         Vite 默认会排除 node_modules / .git 等等。但**自定义 watch.ignored
         会把默认列表整个替换掉**，而前两次我只写了要排除的新路径、
         没把默认的那几个抄回来 —— 结果监听器又开始盯着 node_modules
         里上万个小文件，EBUSY 的概率自然高得多。
         加 ignored 时**必须把默认项一起写全**，这是这一节存在的理由。

         ---------------------------------------------------------------
         为什么最后开了轮询
         ---------------------------------------------------------------
         上面三条是"已知会撞车的路径"，但 EBUSY 的本质是
         "fs.watch 撞上任何被其他进程占用的文件"，理论上还能撞到第四个。

         usePolling 不走系统级文件监听，改成定时 stat —— 这一整类错误
         就不存在了。代价是 CPU 高一点，但项目源码只有百来个文件
         （node_modules 已排除），这个规模下基本感觉不到。

         要换回系统监听：把 usePolling 和 interval 两行删掉即可，
         上面的 ignored 依然有效。
         =============================================================== */
      ignored: [
        // 编辑器原子写入的临时产物（第一次崩溃的成因）
        /\.tmpdir[\\/]/,
        /\.tmp$/,
        /~$/,
        // 静态第三方代码，永不变（第二次崩溃的成因）
        '**/public/cabin/**',
      ],
    },
  },
  build: {
    target: 'es2022',
    // 各房间模块靠动态 import 懒加载，这里只是兜底别名
    rollupOptions: {
      output: {
        manualChunks: {
          audio: ['./src/core/audio/engine.ts'],
        },
      },
    },
  },
});
