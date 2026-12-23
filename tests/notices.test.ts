import { afterAll, beforeAll, expect, mock, test } from 'bun:test';

mock.module('../src/systems/AudioManager', () => ({ audioManager: { speech: { stop() {}, speaking: false } } }));
mock.module('../src/scenes/cinematics/radio', () => ({
  receiver: () => ({ node: { hidden: true, append() {} }, speak() {} }),
}));
const { notices } = await import('../src/scenes/surface/notices');

const saved = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ setAttribute() {}, append() {} }) } as never;
});
afterAll(() => {
  globalThis.document = saved;
});
function row() {
  const panel = { hidden: true, toggleAttribute() {}, replaceChildren() {} };
  return notices({ append() {} } as never, panel as never);
}

test('points always show, also over a Journal line and beside a local hint', () => {
  const messages = row();
  messages.recorded('Listening hole');
  expect(messages.guidance(false)).toBe('Journal · Listening hole');
  expect(messages.guidance(true)).toBe('');
  messages.receipt('Wave rider · +300 pts');
  messages.recorded('Full circuit');
  for (const local of [false, true]) expect(messages.guidance(local)).toBe('Wave rider · +300 pts');
  messages.tick(2);
  expect(messages.guidance(false)).toBe('');
  expect(messages.quiet).toBe(true);
});
