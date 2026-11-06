import { describe, expect, it } from 'vitest';
import { PAD_BUTTON, type PadSnapshot } from '../../src/input/gamepad';
import {
  createMenuPadState,
  MENU_REPEAT_FIRST_MS,
  MENU_REPEAT_MS,
  type MenuPress,
  stepMenuPad,
} from '../../src/input/padMenu';

const BUTTON_COUNT = 17;

function pad(axes: number[], pressed: number[] = []): PadSnapshot {
  return { axes, buttons: Array.from({ length: BUTTON_COUNT }, (_, i) => pressed.includes(i)) };
}

function run(
  state: ReturnType<typeof createMenuPadState>,
  snapshot: PadSnapshot,
  nowMs: number,
  emit = true,
): MenuPress[] {
  const out: MenuPress[] = [];
  stepMenuPad(state, snapshot, nowMs, emit, out);
  return out;
}

describe('stepMenuPad', () => {
  it('presses once on the edge of the d-pad', () => {
    const state = createMenuPadState();
    expect(run(state, pad([], [PAD_BUTTON.dpadDown]), 0)).toEqual([
      { control: 'down', repeat: false },
    ]);
    expect(run(state, pad([], [PAD_BUTTON.dpadDown]), 16)).toEqual([]);
  });

  it('reads the left stick like the d-pad, with a firmer dead zone', () => {
    const state = createMenuPadState();
    expect(run(state, pad([0.4, 0]), 0)).toEqual([]);
    expect(run(state, pad([0.8, 0]), 16)).toEqual([{ control: 'right', repeat: false }]);
  });

  it('lets only the dominant stick axis fire, and holds until the stick is clearly back', () => {
    const state = createMenuPadState();
    expect(run(state, pad([0.7, 0.65]), 0)).toEqual([{ control: 'right', repeat: false }]);
    expect(run(state, pad([0.45, 0.4]), 16)).toEqual([]);
    expect(run(state, pad([0.3, 0.0]), 32)).toEqual([]);
    expect(run(state, pad([0.7, 0.1]), 48)).toEqual([{ control: 'right', repeat: false }]);
    expect(run(state, pad([0.1, 0.7]), 64)).toEqual([{ control: 'down', repeat: false }]);
  });

  it('maps A to confirm, B to back and Start to start', () => {
    const state = createMenuPadState();
    expect(run(state, pad([], [PAD_BUTTON.a]), 0)).toEqual([{ control: 'confirm', repeat: false }]);
    expect(run(state, pad([], []), 16)).toEqual([]);
    expect(run(state, pad([], [PAD_BUTTON.b]), 32)).toEqual([{ control: 'back', repeat: false }]);
    expect(run(state, pad([], []), 48)).toEqual([]);
    expect(run(state, pad([], [PAD_BUTTON.start]), 64)).toEqual([
      { control: 'start', repeat: false },
    ]);
  });

  it('repeats a held direction after a delay, then steadily, and never repeats confirm', () => {
    const state = createMenuPadState();
    const held = pad([], [PAD_BUTTON.dpadDown, PAD_BUTTON.a]);
    run(state, held, 0);
    expect(run(state, held, MENU_REPEAT_FIRST_MS - 1)).toEqual([]);
    expect(run(state, held, MENU_REPEAT_FIRST_MS)).toEqual([{ control: 'down', repeat: true }]);
    expect(run(state, held, MENU_REPEAT_FIRST_MS + MENU_REPEAT_MS - 1)).toEqual([]);
    expect(run(state, held, MENU_REPEAT_FIRST_MS + MENU_REPEAT_MS)).toEqual([
      { control: 'down', repeat: true },
    ]);
  });

  it('does not fire a button that was already held when menus took over', () => {
    const state = createMenuPadState();
    const held = pad([], [PAD_BUTTON.a, PAD_BUTTON.dpadUp]);
    expect(run(state, held, 0, false)).toEqual([]);
    expect(run(state, held, 16)).toEqual([]);
    expect(run(state, held, 5000)).toEqual([]);
    expect(run(state, pad([]), 5016)).toEqual([]);
    expect(run(state, pad([], [PAD_BUTTON.a]), 5032)).toEqual([
      { control: 'confirm', repeat: false },
    ]);
  });

  it('does not repeat a direction held from the match when menus take over', () => {
    const state = createMenuPadState();
    const held = pad([], [PAD_BUTTON.dpadLeft]);
    run(state, held, 0, false);
    expect(run(state, held, MENU_REPEAT_FIRST_MS * 3)).toEqual([]);
  });

  it('releases every control when the pad goes missing', () => {
    const state = createMenuPadState();
    run(state, pad([], [PAD_BUTTON.a]), 0);
    expect(run(state, { axes: [], buttons: [] }, 16)).toEqual([]);
    expect(run(state, pad([], [PAD_BUTTON.a]), 32)).toEqual([
      { control: 'confirm', repeat: false },
    ]);
  });
});
