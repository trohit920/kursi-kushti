// Fair treatment on camera, checked from the capture log (capture/log.json, written by capture/run.mjs):
// every featured fighter of the three fights lands and takes a clean hit, screen time is even, and no
// clip ends on a knockout or a fighter down.
import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

interface FighterSummary {
	landed: number;
	taken: number;
	landedFrames: number[];
	takenFrames: number[];
	secondsOnScreen: number;
}

interface ClipLog {
	clip: string;
	featured: string[];
	frameCount: number;
	summary: {
		fighters: Record<string, FighterSummary>;
		endsInKo: boolean;
		lastFrame: {phase: string | null; actions: string[]; health: number[]} | null;
	};
}

interface CaptureLog {
	fps: number;
	clips: Record<string, ClipLog>;
}

const LOG_PATH = new URL('../capture/log.json', import.meta.url);
const FIGHTS = ['fight-classic', 'fight-tlc', 'fight-nomans'];
const SIX = ['mody', 'rahool', 'shaw', 'kejri', 'akhil', 'maya'];
const DOWN_ACTIONS = ['ko'];
/** Most the six fighters' fight screen time may differ by, in seconds. */
const SCREEN_TIME_TOLERANCE_S = 1;

const log: CaptureLog | null = existsSync(LOG_PATH)
	? (JSON.parse(readFileSync(LOG_PATH, 'utf8')) as CaptureLog)
	: null;

describe('capture fairness', () => {
	it('has a capture log with the three fights', () => {
		expect(log).not.toBeNull();
		for (const fight of FIGHTS) expect(log?.clips[fight], fight).toBeDefined();
	});

	it('features all six fighters across the three fights, each in exactly one', () => {
		const featured = FIGHTS.flatMap((fight) => log?.clips[fight]?.featured ?? []);
		expect([...featured].sort()).toEqual([...SIX].sort());
	});

	it.each(FIGHTS)('%s: every featured fighter lands and takes at least one clean hit', (fight) => {
		const clip = log?.clips[fight];
		expect(clip).toBeDefined();
		for (const id of clip?.featured ?? []) {
			const fighter = clip?.summary.fighters[id];
			expect(fighter, `${fight} ${id}`).toBeDefined();
			expect(fighter?.landed, `${fight} ${id} landed`).toBeGreaterThanOrEqual(1);
			expect(fighter?.taken, `${fight} ${id} taken`).toBeGreaterThanOrEqual(1);
			expect(fighter?.landedFrames.length).toBe(fighter?.landed);
		}
	});

	it('gives the six fighters even screen time in the fights', () => {
		const seconds = FIGHTS.flatMap((fight) => {
			const clip = log?.clips[fight];
			return (clip?.featured ?? []).map((id) => clip?.summary.fighters[id]?.secondsOnScreen ?? 0);
		});
		expect(seconds).toHaveLength(SIX.length);
		expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThanOrEqual(SCREEN_TIME_TOLERANCE_S);
	});

	it('ends no clip on a knockout or a fighter down', () => {
		for (const clip of Object.values(log?.clips ?? {})) {
			expect(clip.summary.endsInKo, clip.clip).toBe(false);
			const last = clip.summary.lastFrame;
			if (last === null || last.phase === null) continue;
			expect(['roundEnd', 'matchEnd'], clip.clip).not.toContain(last.phase);
			for (const action of last.actions) expect(DOWN_ACTIONS, clip.clip).not.toContain(action);
			for (const health of last.health) expect(health, clip.clip).toBeGreaterThan(0);
		}
	});
});
