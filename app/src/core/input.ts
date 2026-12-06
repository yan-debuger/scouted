/**
 * Low-latency pointer input.
 * - Positions come from `pointerrawupdate` when available (fires at the device's native rate,
 *   not coalesced to frames), falling back to `pointermove` + getCoalescedEvents().
 * - Presses are timestamped with event.timeStamp (same clock as performance.now() and rAF time),
 *   so reaction times are measured from the frame the stimulus was drawn, not from when JS ran.
 * - Presses are dispatched immediately (not queued until the next frame).
 */
export interface Press { x: number; y: number; t: number; button: number }

export class Input {
  x = -1;
  y = -1;
  down = false;
  rawEvents = 0; // for the debug overlay: position samples per second
  hasRaw = false;
  lastMoveT = 0; // event.timeStamp of the latest position sample
  onDown: (p: Press) => void = () => {};
  onUp: (p: Press) => void = () => {};
  onMove: (x: number, y: number, t: number) => void = () => {};
  onWheel: (dy: number) => void = () => {};

  constructor(el: HTMLElement) {
    const opts = { passive: true } as AddEventListenerOptions;
    this.hasRaw = 'onpointerrawupdate' in window;
    if (this.hasRaw) {
      el.addEventListener('pointerrawupdate' as 'pointermove', (e) => this.move(e as PointerEvent), opts);
    }
    el.addEventListener('pointermove', (e) => { if (!this.hasRaw) this.moveCoalesced(e); }, opts);
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this.x = e.clientX; this.y = e.clientY; this.down = true;
      this.onDown({ x: e.clientX, y: e.clientY, t: e.timeStamp, button: e.button });
    });
    const up = (e: PointerEvent) => {
      if (!this.down) return;
      this.down = false;
      this.onUp({ x: e.clientX, y: e.clientY, t: e.timeStamp, button: e.button });
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('wheel', (e) => this.onWheel(Math.sign(e.deltaY)), opts);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { if (this.down) { this.down = false; this.onUp({ x: this.x, y: this.y, t: performance.now(), button: 0 }); } });
  }

  private move(e: PointerEvent) {
    // Button released outside the window without an up event: don't leave it stuck for the next player.
    if (this.down && e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      this.down = false;
      this.onUp({ x: e.clientX, y: e.clientY, t: e.timeStamp, button: 0 });
    }
    this.x = e.clientX; this.y = e.clientY; this.rawEvents++; this.lastMoveT = e.timeStamp;
    this.onMove(this.x, this.y, e.timeStamp);
  }

  private moveCoalesced(e: PointerEvent) {
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    if (list.length) for (const c of list) this.move(c); else this.move(e);
  }
}
