// Prefer sending the last displayed move with the next save. The timer covers
// quiet tables and builders who only watch their partner.
export class ReplayReceipts {
  private displayed = 0;
  private confirmed = 0;
  private sending = 0;
  private paused = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly send: (seq: number) => Promise<number>) {}

  get next() {
    if (!this.paused && this.displayed > this.confirmed) return this.displayed;
    return undefined;
  }

  saw(seq: number) {
    if (seq <= this.displayed) return;
    this.displayed = seq;
    if (this.next === undefined) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 1000);
  }

  confirm(seq: number) {
    this.confirmed = Math.max(seq, this.confirmed);
    if (this.next === undefined) clearTimeout(this.timer);
  }

  pause() {
    this.paused = true;
    clearTimeout(this.timer);
  }

  finish(seq: number) {
    this.paused = false;
    this.displayed = Math.max(seq, this.displayed);
    this.flush();
  }

  flush() {
    clearTimeout(this.timer);
    const seq = this.next;
    if (seq === undefined || seq <= this.sending) return;
    this.sending = seq;
    this.send(seq).then(saved => this.confirm(saved), () => {
      // Keep the unsaved sequence for the next move or reconnect.
    }).finally(() => {
      if (this.sending === seq) this.sending = 0;
    });
  }
}
