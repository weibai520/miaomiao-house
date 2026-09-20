/* ===========================================================
   stub.ts —— 还没建的房间的统一占位
   ---------------------------------------------------------------
   设计决定：宁可诚实地写"这个房间还没建"，
   也不要放一堆假数据和假截图充数。
   占位里写清"建好之后会有什么"，这样它本身也是有用的信息。
   =========================================================== */

import { el } from '@/core/dom';
import type { RouteContext, RoomDefinition } from '@/core/router';
import { toast } from '@/ui/toast';

export interface StubSpec {
  kicker: string;
  title: string;
  lede: string;
  /** 建好之后会有的东西，每条写具体一点 */
  plans: string[];
  /** 一句话说明为什么要做这个房间 */
  why: string;
}

export function renderStub(ctx: RouteContext, spec: StubSpec): void {
  const { root } = ctx;

  const plans = el('ul');
  for (const p of spec.plans) plans.append(el('li', null, p));

  const stub = el(
    'div',
    { class: 'stub' },
    el('span', { class: 'stub__label' }, '还没建'),
    el('p', null, '这个房间是空的。下面是它建好之后会有的东西——先写下来，免得做成一个没有主张的页面。'),
    plans,
    el('div', { class: 'stub__hint' }, spec.why),
  );

  const inner = el(
    'div',
    { class: 'room__inner' },
    el(
      'header',
      { class: 'room__head' },
      el('div', { class: 'room__kicker' }, spec.kicker),
      el('h1', { class: 'room__title' }, spec.title),
      el('p', { class: 'room__lede' }, spec.lede),
    ),
    stub,
  );

  root.append(inner);
}

/**
 * 造一个占位房间定义。
 * 阶段 1、2 只需要"能进去、能出来、能搜到"，
 * 内容留给对应的阶段去填。
 */
export function makeStubRoom(
  base: Omit<RoomDefinition, 'view'>,
  spec: StubSpec,
): RoomDefinition {
  return {
    ...base,
    view: (ctx) => {
      renderStub(ctx, spec);
      if (ctx.params.has('debug')) toast('带 debug 参数进来的，方便调试。');
    },
  };
}
