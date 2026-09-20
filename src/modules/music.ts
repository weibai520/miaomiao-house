/* ===========================================================
   music.ts —— 音乐厅
   ---------------------------------------------------------------
   这里的声音全部由 Web Audio 实时合成：没有 mp3、没有采样、
   没有任何音频文件。所以它不会"循环"，你也不会听腻——
   因为每次播放的内容都不一样。
   =========================================================== */

import { el } from '@/core/dom';
import { readColor } from '@/core/token';
import { currentVolume, player, setVolume, clickTick } from '@/ui/audio-store';
import { load, loadBool, save } from '@/core/store';
import { moodPresets, trackForHour, tracks, type Mood, type Track } from '@/data/tracks';
import { SCALES } from '@/core/audio/scales';
import { toast } from '@/ui/toast';
import type { RouteContext } from '@/core/router';
import type { GenerativePlayer } from '@/core/audio/generative';
import type { AudioEngine } from '@/core/audio/engine';

type ViewMode = 'spray' | 'scope' | 'off';

const MOODS: Mood[] = ['静', '缓', '明', '沉'];

export function createMusicModule(p: GenerativePlayer, engine: AudioEngine) {
  return {
    render(ctx: RouteContext): void {
      const { root, onCleanup } = ctx;

      /* ---------------- 状态 ---------------- */
      let currentTrack: Track = tracks[0] as Track;
      let playing = p.status.state === 'playing';
      let viewMode: ViewMode = load<ViewMode>('music-view', 'spray');
      let followClock = loadBool('music-follow-clock', false);
      let recording: MediaRecorder | null = null;
      let recordTimer = 0;

      if (followClock) {
        const auto = trackForHour(new Date().getHours());
        currentTrack = auto;
      }

      /* ---------------- 结构 ---------------- */
      const playGlyph = el('span', { class: 'music__play-glyph' }, '▶');
      const playButton = el('button', {
        type: 'button',
        class: 'music__play',
        'data-playing': String(playing),
        'aria-label': '开始演奏',
      });
      playButton.append(playGlyph);

      const nowName = el('div', { class: 'music__now-name' }, currentTrack.name);
      const nowScene = el('div', { class: 'music__now-scene' }, currentTrack.scene);
      const meterFill = el('div', { class: 'music__meter-fill' });
      const statusBar = el('div', { class: 'music__status' });

      const nowBlock = el(
        'div',
        { class: 'music__now' },
        nowName,
        nowScene,
        el('div', { class: 'music__meter' }, meterFill),
        statusBar,
      );

      const volumeInput = el('input', {
        type: 'range',
        class: 'slider',
        min: '0',
        max: '100',
        step: '1',
        value: String(Math.round(currentVolume() * 100)),
        'aria-label': '总音量',
      });
      volumeInput.value = String(Math.round(currentVolume() * 100));
      const volumeLabel = el('span', { class: 'music__volume-label' }, `${volumeInput.value}%`);
      const volumeBlock = el(
        'div',
        { class: 'music__volume' },
        el('span', { class: 'music__volume-label' }, '音量'),
        el('div', { class: 'music__volume-track' }, volumeInput),
        volumeLabel,
      );

      /* ---------------- 曲目选择 ---------------- */
      const trackButtons = new Map<string, HTMLButtonElement>();
      const trackList = el('div', { class: 'music__tracks', role: 'group', 'aria-label': '曲目选择' });
      for (const t of tracks) {
        const b = el('button', {
          type: 'button',
          class: 'music__track',
          'aria-pressed': String(t.id === currentTrack.id),
          title: t.scene,
        }, t.name);
        b.addEventListener('click', () => {
          clickTick();
          void chooseTrack(t, true);
        });
        b.addEventListener('mouseenter', () => {
          nowScene.textContent = t.scene;
        });
        b.addEventListener('mouseleave', () => {
          nowScene.textContent = currentTrack.scene;
        });
        trackButtons.set(t.id, b);
        trackList.append(b);
      }

      /* ---------------- 情绪 ---------------- */
      const moodRow = el('div', { class: 'segment', role: 'group', 'aria-label': '情绪' });
      for (const m of MOODS) {
        const b = el('button', {
          type: 'button',
          class: 'segment__item',
          'aria-pressed': String(currentTrack.mood === m),
          title: `换成「${m}」这一类的声音`,
        }, m);
        b.addEventListener('click', () => {
          clickTick();
          const id = moodPresets[m];
          const target = tracks.find((t) => t.id === id);
          if (target) void chooseTrack(target, true);
        });
        moodRow.append(b);
      }

      /* ---------------- 跟随时间 / 显示方式 ---------------- */
      const clockButton = el('button', {
        type: 'button',
        class: 'btn',
        'aria-pressed': String(followClock),
        title: '按当前时间段自动挑一首：早上明亮，深夜低沉',
      }, '跟随时间');
      clockButton.addEventListener('click', () => {
        clickTick();
        followClock = !followClock;
        save('music-follow-clock', followClock);
        clockButton.setAttribute('aria-pressed', String(followClock));
        if (followClock) {
          const auto = trackForHour(new Date().getHours());
          void chooseTrack(auto, playing);
          toast(`现在是 ${new Date().getHours()} 点，换成了《${auto.name}》。`);
        }
      });

      const viewRow = el('div', { class: 'segment', role: 'group', 'aria-label': '可视化方式' });
      const viewOptions: Array<{ id: ViewMode; label: string }> = [
        { id: 'spray', label: '声纹水墨' },
        { id: 'scope', label: '示波器' },
        { id: 'off', label: '关闭' },
      ];
      for (const v of viewOptions) {
        const b = el('button', {
          type: 'button',
          class: 'segment__item',
          'aria-pressed': String(viewMode === v.id),
        }, v.label);
        b.addEventListener('click', () => {
          clickTick();
          viewMode = v.id;
          save('music-view', viewMode);
          viewRow.querySelectorAll<HTMLElement>('.segment__item').forEach((item, i) => {
            item.setAttribute('aria-pressed', String(viewOptions[i]?.id === viewMode));
          });
        });
        viewRow.append(b);
      }

      /* ---------------- 录制 ---------------- */
      const recordButton = el('button', { type: 'button', class: 'btn' }, '录一段');
      recordButton.addEventListener('click', () => {
        clickTick();
        if (recording) {
          recording.stop();
          return;
        }
        if (!engine.isUnlocked) {
          toast('先点一下播放按钮，浏览器才允许出声。');
          return;
        }
        const rec = p.createRecorder();
        const chunks: Blob[] = [];
        rec.addEventListener('dataavailable', (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        });
        rec.addEventListener('stop', () => {
          window.clearInterval(recordTimer);
          recording = null;
          recordButton.textContent = '录一段';
          recordButton.setAttribute('aria-pressed', 'false');
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          const a = el('a', { href: url, download: `妙妙屋-${currentTrack.name}-${Date.now()}.webm` });
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          toast(`录好了，${(blob.size / 1024).toFixed(0)} KB。就这一段，不会再有第二次一样的。`);
        });
        rec.start();
        recording = rec;
        recordButton.textContent = '停止录制';
        recordButton.setAttribute('aria-pressed', 'true');

        let secs = 0;
        recordTimer = window.setInterval(() => {
          secs++;
          recordButton.textContent = `停止录制 ${secs}s`;
          if (secs >= 300) rec.stop(); // 五分钟上限，避免录出一个巨文件
        }, 1000);
        toast('正在录当前演奏。');
      });

      /* ---------------- 画布 ---------------- */
      const canvas = el('canvas', { class: 'music__canvas' }) as HTMLCanvasElement;
      const hint = el('div', { class: 'music__canvas-hint' });
      const canvasWrap = el('div', { class: 'music__canvas-wrap' }, canvas, hint);
      if (viewMode === 'off') canvasWrap.style.display = 'none';

      /* ---------------- 说明 ---------------- */
      const note = el(
        'p',
        { class: 'music__note' },
        el('strong', null, '这里没有音频文件。'),
        ' 你听到的每一个音都是浏览器现场算出来的：振荡器 + 噪声 + 包络 + 滤波器，' +
          '混响的空间感也是用一段随机衰减的噪声现做的。所以同样的曲目，每次听都不一样——' +
          '旋律走的是随机游走，节奏有 ±40ms 的呼吸抖动。',
      );

      /* ---------------- 装配 ---------------- */
      const transport = el(
        'div',
        { class: 'music__transport' },
        playButton,
        nowBlock,
        volumeBlock,
      );

      const controls = el(
        'div',
        { class: 'music' },
        el('div', { class: 'music__row' }, el('span', { class: 'music__row-label' }, '曲目'), trackList),
        el('div', { class: 'music__row' }, el('span', { class: 'music__row-label' }, '情绪'), moodRow),
        el(
          'div',
          { class: 'music__row' },
          el('span', { class: 'music__row-label' }, '设置'),
          clockButton,
          viewRow,
          recordButton,
        ),
      );

      const panel = el('div', { class: 'panel music__panel' }, transport, controls);

      const inner = el(
        'div',
        { class: 'room__inner' },
        el(
          'header',
          { class: 'room__head' },
          el('div', { class: 'room__kicker' }, 'MUSIC HALL'),
          el('h1', { class: 'room__title' }, '音乐厅'),
          el('p', { class: 'room__lede' },
            '一间会自己作曲的屋子。按下播放，它就开始现场演一段，没有两遍是一样的。'),
        ),
        panel,
        canvasWrap,
        note,
      );

      root.append(inner);

      /* ---------------- 交互逻辑 ---------------- */

      function updateTrackUI(): void {
        nowName.textContent = currentTrack.name;
        nowScene.textContent = currentTrack.scene;
        trackButtons.forEach((b, id) => b.setAttribute('aria-pressed', String(id === currentTrack.id)));
        moodRow.querySelectorAll<HTMLElement>('.segment__item').forEach((item, i) => {
          item.setAttribute('aria-pressed', String(MOODS[i] === currentTrack.mood));
        });
        hint.textContent =
          viewMode === 'spray'
            ? '声纹水墨：点的浓淡是音量，笔触粗细是低频'
            : viewMode === 'scope'
              ? '示波器：这条线就是此刻的波形'
              : '可视化已关闭';
      }

      async function chooseTrack(t: Track, keepPlaying: boolean): Promise<void> {
        const wasPlaying = p.status.state === 'playing';
        currentTrack = t;
        updateTrackUI();
        if (wasPlaying) {
          await p.switchTo(t);
        } else if (keepPlaying) {
          await p.play(t);
          syncPlayUI();
        }
      }

      function syncPlayUI(): void {
        playing = p.status.state === 'playing' || p.status.state === 'switching';
        playButton.dataset.playing = String(playing);
        playGlyph.textContent = playing ? '❚❚' : '▶';
        playButton.setAttribute('aria-label', playing ? '暂停' : '开始演奏');
      }

      playButton.addEventListener('click', async () => {
        clickTick();
        if (p.status.state === 'playing') {
          p.pause();
        } else {
          // 第一次交互就在这里发生：AudioContext 此刻才会被唤醒
          await p.play(currentTrack);
          if (!engine.isUnlocked) toast('这台浏览器不给声音，看看地址栏的权限图标。');
        }
        syncPlayUI();
        updateTrackUI();
      });

      volumeInput.addEventListener('input', () => {
        const v = Number(volumeInput.value) / 100;
        setVolume(v);
        volumeLabel.textContent = `${volumeInput.value}%`;
      });

      /* ---------------- 状态轮询（8Hz，够用且不浪费） ---------------- */
      const statusTimer = window.setInterval(() => {
        const s = p.status;
        if (s.state !== 'playing' || !s.track) {
          statusBar.textContent = s.state === 'paused' ? '暂停中' : '没在演奏';
          return;
        }
        const beatsPerBar = 4;
        const beatSec = 60 / s.track.bpm;
        const barSec = beatSec * beatsPerBar;
        const loopBars = s.track.progression.length;
        const totalSec = barSec * loopBars;
        const progress = (s.elapsed % totalSec) / totalSec;
        meterFill.style.width = `${(progress * 100).toFixed(1)}%`;
        const mm = Math.floor(s.elapsed / 60);
        const ss = Math.floor(s.elapsed % 60);
        statusBar.textContent = `第 ${(s.bar % loopBars) + 1}/${loopBars} 小节 · ${mm}:${String(ss).padStart(2, '0')} · ${s.track.bpm} BPM · ${SCALES[s.track.scale].label}`;
      }, 125);

      /* ---------------- 画布绘制 ---------------- */
      const context2d = canvas.getContext('2d');
      let raf = 0;
      let stopped = false;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);

      function resizeCanvas(): void {
        if (!context2d) return;
        const rect = canvas.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
        context2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      /* 令牌色一律走 readColor：
         tokens.css 用 light-dark() 写两套主题，直接 getPropertyValue
         拿到的是未解析的函数字符串，canvas 会静默拒绝，
         表现是"墨点全变成黑色/上一笔的颜色"，而且控制台不报错。 */
      const readVar = (name: string, fallback: string): string => readColor(name, fallback);

      function drawSpray(w: number, h: number, data: Uint8Array): void {
        if (!context2d) return;
        // 缓慢变淡，让墨迹有沉积感，但不会越叠越黑
        context2d.globalCompositeOperation = 'destination-out';
        context2d.fillStyle = 'rgba(0,0,0,0.035)';
        context2d.fillRect(0, 0, w, h);
        context2d.globalCompositeOperation = 'source-over';

        const inkC = readVar('--ink', '#1b1712');
        const sealC = readVar('--seal', '#c0392b');

        const bins = Math.min(data.length, 320);
        for (let i = 0; i < bins; i++) {
          const mag = (data[i] as number) / 255;
          if (mag < 0.06) continue;
          const x = (i / bins) * w;
          // 低频决定笔触粗细，高频决定点的密集程度
          const lowBias = 1 - i / bins;
          const r = (0.6 + mag * 3.2) * (0.7 + lowBias * 1.5);
          const y = h - Math.random() * h * 0.92;
          context2d.fillStyle = Math.random() < 0.06 + mag * 0.12 ? sealC : inkC;
          context2d.globalAlpha = 0.03 + mag * 0.3;
          context2d.beginPath();
          context2d.arc(x, y, r, 0, Math.PI * 2);
          context2d.fill();
        }
        context2d.globalAlpha = 1;
      }

      function drawIdle(w: number, h: number, t: number): void {
        if (!context2d) return;
        context2d.globalCompositeOperation = 'destination-out';
        context2d.fillStyle = 'rgba(0,0,0,0.02)';
        context2d.fillRect(0, 0, w, h);
        context2d.globalCompositeOperation = 'source-over';

        const inkC = readVar('--ink', '#1b1712');
        context2d.fillStyle = inkC;
        // 没播放的时候也不是死画面：极慢漂移的墨点
        for (let i = 0; i < 26; i++) {
          const seed = i * 12.9898;
          const x = ((Math.sin(seed) * 43758.5453) % 1 + 1) % 1;
          const y = ((Math.sin(seed * 1.7) * 24634.6345) % 1 + 1) % 1;
          const drift = t * 0.00004 * (1 + (i % 5) * 0.4);
          const px = (((x + drift) % 1) + 1) % 1;
          const py = (((y + drift * 0.6) % 1) + 1) % 1;
          context2d.globalAlpha = 0.05 + (i % 4) * 0.02;
          context2d.beginPath();
          context2d.arc(px * w, py * h, 0.8 + (i % 3) * 0.5, 0, Math.PI * 2);
          context2d.fill();
        }
        context2d.globalAlpha = 1;
      }

      function drawScope(w: number, h: number): void {
        if (!context2d) return;
        context2d.clearRect(0, 0, w, h);
        const wave = engine.waveform();
        const sealC = readVar('--seal', '#c0392b');
        context2d.strokeStyle = sealC;
        context2d.lineWidth = 1.4;
        context2d.beginPath();
        const step = Math.max(1, Math.floor(wave.length / w));
        for (let x = 0; x < w; x++) {
          const v = ((wave[x * step] as number) - 128) / 128;
          const y = h / 2 + v * h * 0.4;
          if (x === 0) context2d.moveTo(x, y);
          else context2d.lineTo(x, y);
        }
        context2d.stroke();
      }

      function loop(t: number): void {
        if (stopped) return;
        raf = requestAnimationFrame(loop);
        if (!context2d || viewMode === 'off') return;
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;

        if (viewMode === 'scope') {
          drawScope(w, h);
          return;
        }
        if (p.status.state === 'playing') {
          drawSpray(w, h, engine.spectrum());
        } else {
          drawIdle(w, h, t);
        }
      }

      // 画布尺寸用 ResizeObserver 跟，比监听 window.resize 更准
      const ro = new ResizeObserver(() => {
        resizeCanvas();
      });
      ro.observe(canvas);
      resizeCanvas();
      raf = requestAnimationFrame(loop);

      /* ---------------- 清理 ---------------- */
      onCleanup(() => {
        stopped = true;
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.clearInterval(statusTimer);
        window.clearInterval(recordTimer);
        if (recording && recording.state !== 'inactive') recording.stop();
        // 注意：不停音乐。用户切到别的房间时，音乐应该继续——
        // 这是"一间屋子"该有的行为，不是"一个页面"。
      });

      syncPlayUI();
      updateTrackUI();

      // 带 ?autoplay 进来就直接演奏（命令面板里点曲目会用到）
      if (ctx.params.has('autoplay')) {
        void p.play(currentTrack).then(() => {
          syncPlayUI();
          updateTrackUI();
        });
      }
    },
  };
}

/** 供命令面板使用：切到某一首并开始播放 */
export async function playTrackById(trackId: string, navigate: boolean): Promise<void> {
  const p = await player();
  const target = tracks.find((t) => t.id === trackId);
  if (!target) {
    await p.toggle();
    return;
  }
  const s = p.status;
  if (s.state === 'playing') {
    await p.switchTo(target);
  } else {
    await p.play(target);
  }
  if (navigate && !window.location.hash.startsWith('#/music')) {
    window.location.hash = '#/music';
  }
}
