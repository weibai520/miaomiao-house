/* 写文章浮层（屋主专用，二次元风格与登录浮层一致） */
import { el } from '@/core/dom';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import { createArticle, publishArticle } from '@/core/article-api';

export function mountWriteBox(onPublished?: () => void): HTMLElement {
  const overlay = el('div', { class: 'login-overlay', role: 'dialog', 'aria-modal': 'true' });
  const card = el('div', { class: 'login-card write-card' });

  const title = el('h2', { class: 'login-card__title' }, '写一篇');
  const whisper = el('p', { class: 'login-card__whisper' }, '写清楚，发布后自动出现在文章列表。');

  const name = el('input', { type: 'text', class: 'login-field', placeholder: '标题', maxlength: '100' });
  const slug = el('input', { type: 'text', class: 'login-field', placeholder: 'slug（小写字母、数字、连字符，如 hello-world）', maxlength: '100' });
  const summary = el('input', { type: 'text', class: 'login-field', placeholder: '摘要（一句话）', maxlength: '500' });
  const tags = el('input', { type: 'text', class: 'login-field', placeholder: '标签，逗号分隔', maxlength: '255' });
  const content = el('textarea', { class: 'login-field write-field--area', placeholder: '正文（Markdown）', maxlength: '50000' });
  const hint = el('p', { class: 'login-hint' });
  const submit = el('button', { type: 'button', class: 'login-submit' }, '发布出去');
  const close = el('button', { type: 'button', class: 'login-close', 'aria-label': '关门' }, '');

  card.append(title, whisper, el('div', { class: 'login-fields' }, name, slug, summary, tags, content, hint, submit), close);
  overlay.append(card);
  document.body.append(overlay);

  close.addEventListener('click', () => { clickTick(); overlay.remove(); });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) { clickTick(); overlay.remove(); } });

  submit.addEventListener('click', () => {
    clickTick();
    const values = {
      name: name.value.trim(),
      slug: slug.value.trim(),
      summary: summary.value.trim(),
      tags: tags.value.trim(),
      content: content.value.trim(),
    };
    if (!values.name || !values.slug || !values.content) {
      hint.textContent = '标题、slug、正文都不能空。';
      return;
    }
    submit.disabled = true;
    submit.textContent = '发布中';
    void createArticle({ name: values.name, description: values.summary, slug: values.slug, content: values.content, tags: values.tags })
      .then((id) => publishArticle(id))
      .then(() => {
        toast('发布成功，文章已经出现在列表里。');
        overlay.remove();
        onPublished?.();
      })
      .catch((err: unknown) => {
        submit.disabled = false;
        submit.textContent = '发布出去';
        hint.textContent = err instanceof Error ? err.message : '发布失败';
      });
  });

  return overlay;
}