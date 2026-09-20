/* ===========================================================
   photos.ts —— 照片墙
   ---------------------------------------------------------------
   没有真实照片时，用程序化渐变占位，并且明说"待填"。
   放假图片比留空更糟：它让人以为这里已经有内容了。
   =========================================================== */

import { el, clear } from '@/core/dom';
import { albumById, albumGradient, albumTags, albums, photoCount } from '@/data/photos';
import { navById } from '@/app/nav';
import { clickTick } from '@/ui/audio-store';
import type { RouteContext } from '@/core/router';

/** 从 hash 取相册 id：#/photos/a-daily → 'a-daily' */
function albumFromHash(): string | null {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const parts = raw.split('?')[0]?.split('/') ?? [];
  if (parts[0] !== 'photos') return null;
  return parts[1] ? decodeURIComponent(parts[1]) : null;
}

export function createPhotosModule() {
  return {
    render(ctx: RouteContext): void {
      const { root, onCleanup } = ctx;
      const host = el('div', { class: 'room__inner page' });
      root.append(host);
      let tagFilter: string | null = null;

      function paintAlbums(): void {
        clear(host);
        const nav = navById('photos');
        const tags = albumTags();
        const list = tagFilter ? albums.filter((a) => a.tags.includes(tagFilter as string)) : albums;

        const tagBox = el('div', { class: 'quotes__tags' });
        const allButton = el('button', {
          type: 'button',
          class: 'quotes__tag',
          'aria-pressed': String(tagFilter === null),
        }, '全部');
        allButton.addEventListener('click', () => {
          clickTick();
          tagFilter = null;
          paintAlbums();
        });
        tagBox.append(allButton);
        for (const t of tags) {
          const b = el('button', {
            type: 'button',
            class: 'quotes__tag',
            'aria-pressed': String(tagFilter === t.tag),
          });
          b.append(document.createTextNode(t.tag), el('span', { class: 'quotes__tag-count' }, String(t.count)));
          b.addEventListener('click', () => {
            clickTick();
            tagFilter = tagFilter === t.tag ? null : t.tag;
            paintAlbums();
          });
          tagBox.append(b);
        }

        const grid = el('div', { class: 'album-grid' });
        for (const a of list) {
          const card = el('button', { type: 'button', class: 'album' });
          const cover = el('div', { class: 'album__cover' });
          cover.style.background = albumGradient(a.id);
          cover.dataset.label = `${a.photos.length} 张`;
          card.append(
            cover,
            el(
              'div',
              { class: 'album__body' },
              el('span', { class: 'album__name' }, a.name),
              el('span', { class: 'album__desc' }, a.desc),
              el(
                'span',
                { class: 'post-item__meta' },
                el('time', { datetime: a.date }, a.date),
                ...a.tags.map((t) => el('span', { class: 'tag' }, t)),
              ),
            ),
          );
          card.addEventListener('click', () => {
            clickTick();
            window.location.hash = `#/photos/${encodeURIComponent(a.id)}`;
          });
          grid.append(card);
        }

        host.append(
          el(
            'header',
            { class: 'page__head' },
            el('h1', { class: 'page__title' }, nav?.label ?? '照片墙'),
            el('p', { class: 'page__lede' }, nav?.lede ?? ''),
            el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
            el('div', { class: 'page__count' }, `${albums.length} 个相册 · ${photoCount()} 张`),
          ),
          el(
            'p',
            { class: 'page__lede' },
            '现在这里没有真实照片，封面是程序化生成的渐变占位——' +
              '放一张假图比留空更糟，它会让人以为这里已经有内容了。真照片放在 public/photos/ 之后，改一下 data/photos.ts 里的 src 就显示出来了。',
          ),
          tagBox,
          grid,
        );
      }

      function paintAlbum(id: string): void {
        clear(host);
        const album = albumById(id);
        if (!album) {
          paintAlbums();
          return;
        }

        const back = el('button', { type: 'button', class: 'toc__item' }, '← 回到相册列表');
        back.addEventListener('click', () => {
          clickTick();
          window.location.hash = '#/photos';
        });

        const grid = el('div', { class: 'photo-grid' });
        for (const p of album.photos) {
          const tile = el('figure', { class: 'photo' });
          const img = el('div', { class: 'photo__tile' });
          if (p.src) {
            // 有真图就用真图；背景图方式可以保持比例，不会因为尺寸不一而跳动
            img.style.backgroundImage = `url("${p.src}")`;
            img.dataset.label = '';
          } else {
            img.style.background = albumGradient(p.id);
            img.dataset.label = '待填';
          }
          tile.append(img, el('figcaption', { class: 'photo__cap' }, p.caption));
          grid.append(tile);
        }

        host.append(
          el(
            'header',
            { class: 'page__head' },
            back,
            el('h1', { class: 'page__title' }, album.name),
            el('p', { class: 'page__lede' }, album.desc),
            el('div', { class: 'page__count' }, `${album.photos.length} 张 · ${album.date}`),
          ),
          grid,
        );
        root.scrollTo({ top: 0 });
      }

      function paint(): void {
        const id = albumFromHash();
        if (id) paintAlbum(id);
        else paintAlbums();
      }

      paint();
      const onHash = (): void => {
        if (window.location.hash.startsWith('#/photos')) paint();
      };
      window.addEventListener('hashchange', onHash);
      onCleanup(() => window.removeEventListener('hashchange', onHash));
    },
  };
}
