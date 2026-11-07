/**
 * The game's way of talking to the small script at the top of index.html, which holds the diagnostic
 * panel so it still works when the bundle does not. This reports the stage of boot and any failure, and
 * does nothing if the script is not there, as in tests. Nothing here leaves the page.
 */

/** What the inline script offers. */
interface BootChannel {
  /** True when the page was opened with ?diag=1. */
  diagnosticsWanted: boolean;
  stage(name: string): void;
  fail(kind: string, error: unknown, sentence?: string): void;
  provide(key: string, read: () => string): void;
}

/** The inline script's channel, if it is there. */
function channel(): BootChannel | undefined {
  return (globalThis as { __netaBoot?: BootChannel }).__netaBoot;
}

/** Says how far the game has got. */
export function reportStage(name: string): void {
  channel()?.stage(name);
}

/** Says something failed, which opens the panel; the sentence is the plain cause, if known. */
export function reportFailure(kind: string, error: unknown, sentence?: string): void {
  console.error(error);
  channel()?.fail(kind, error, sentence);
}

/** Adds a line to the panel, read each time it draws. */
export function provideFact(key: string, read: () => string): void {
  channel()?.provide(key, read);
}

/** Whether the page was opened with ?diag=1. */
export function diagnosticsWanted(): boolean {
  return channel()?.diagnosticsWanted === true;
}
