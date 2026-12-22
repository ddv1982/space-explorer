import { afterEach, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
mock.module('../src/utils/warmShader', () => ({ warmShader: () => () => false }));

const { createSignatureLight } = await import('../src/scenes/gameScene/spectacle/signatureLight');
const { SHIP_HULL_IDS } = await import('../src/config/shipHulls');

const realWindow = globalThis.window;
afterEach(() => {
  globalThis.window = realWindow;
});

function light(hullId: (typeof SHIP_HULL_IDS)[number]) {
  const uniforms: Record<string, number[]> = {};
  const quad = {
    visible: true,
    setOrigin: () => quad,
    setDepth: () => quad,
    setPosition: () => quad,
    setScale: () => quad,
    setVisible(on: boolean) {
      quad.visible = on;
      return quad;
    },
    setUniform(name: string, value: number[]) {
      uniforms[name] = [...value];
      return quad;
    },
    destroy: mock(),
  };
  const shader = mock((_config: { fragmentSource: string }, ..._place: number[]) => quad);
  const scene = { add: { shader }, scale: { width: 800, height: 600 }, cameras: { main: { scrollX: 0, scrollY: 0 } } };
  const hull = { x: 300, y: 500, engineTint: 0xff8040, hullId, variant: false };
  return { it: createSignatureLight(scene as never, hull), quad, uniforms, shader };
}

test('every hull has a light of its own that is over within 900 ms', () => {
  const paints = SHIP_HULL_IDS.map((id) => {
    const { it, quad, uniforms, shader } = light(id);
    it.update(16);
    expect(quad.visible).toBe(false);
    it.fire();
    it.update(300);
    expect(quad.visible).toBe(true);
    expect(uniforms.uBeat[1]).toBeGreaterThan(0);
    expect(uniforms.uSpan).toEqual([800, 600, 300, 100]);
    it.update(600);
    expect(quad.visible).toBe(false);
    return shader.mock.calls[0][0].fragmentSource;
  });
  expect(new Set(paints).size).toBe(SHIP_HULL_IDS.length);
});

test('reduced motion holds one pose that swells and fades', () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) } as never;
  const { it, uniforms } = light('vanguard');
  it.fire();
  const beats = Array.from({ length: 5 }, () => {
    it.update(100);
    return uniforms.uBeat;
  });
  expect(new Set(beats.map(([at]) => at)).size).toBe(1);
  expect(Math.max(...beats.map(([, strength]) => strength))).toBeLessThan(0.43);
  expect(beats[0][1]).toBeLessThan(beats[2][1]);
});
