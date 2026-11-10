/*
 * Virtual time for frame-exact capture, injected before any page script runs. Until enable() the page
 * runs on real time; after it, performance.now, Date.now and requestAnimationFrame only move when the
 * capture calls step(ms), and CSS animations are paused and advanced by the same amount. The game's
 * fixed 60 Hz clock then sees exactly the elapsed time of each captured frame, so motion is smooth.
 */
(() => {
  const realNow = performance.now.bind(performance);
  const realDateNow = Date.now.bind(Date);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCancel = window.cancelAnimationFrame.bind(window);
  /** Ids handed out while virtual, far above any real rAF id so the two never collide. */
  const VIRTUAL_ID_BASE = 1e9;
  const clock = { on: false, now: 0, dateOffset: 0, nextId: VIRTUAL_ID_BASE, queue: new Map() };

  performance.now = () => (clock.on ? clock.now : realNow());
  Date.now = () => (clock.on ? Math.floor(clock.dateOffset + clock.now) : realDateNow());
  window.requestAnimationFrame = (callback) => {
    if (!clock.on) return realRaf(callback);
    const id = clock.nextId++;
    clock.queue.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (clock.queue.delete(id)) return;
    realCancel(id);
  };

  /** Pauses every page animation and moves it on by ms, so CSS keeps pace with virtual time. */
  function advanceAnimations(ms) {
    for (const animation of document.getAnimations()) {
      if (animation.playState === 'finished') continue;
      if (animation.playState !== 'paused') animation.pause();
      const current = Number(animation.currentTime ?? 0);
      animation.currentTime = current + ms;
    }
  }

  window.__vt = {
    /** Switches to virtual time, starting from the real clock so nothing jumps. */
    enable() {
      if (clock.on) return;
      clock.now = realNow();
      clock.dateOffset = realDateNow() - clock.now;
      clock.on = true;
    },
    /** Back to real time; queued frames go to the real scheduler. */
    disable() {
      if (!clock.on) return;
      clock.on = false;
      const pending = [...clock.queue.values()];
      clock.queue.clear();
      for (const callback of pending) realRaf(callback);
    },
    /** Moves virtual time on by ms and runs every frame callback queued before this call. */
    step(ms) {
      clock.now += ms;
      advanceAnimations(ms);
      const due = [...clock.queue.values()];
      clock.queue.clear();
      for (const callback of due) callback(clock.now);
      return due.length;
    },
    isOn: () => clock.on,
  };
})();
