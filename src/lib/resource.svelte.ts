/**
 * Loading/error/data state for one API read. Only the latest load wins, so switching club or page
 * quickly never shows stale data from an earlier request.
 */
export class Resource<T> {
  data = $state<T | null>(null);
  error = $state<unknown>(null);
  loading = $state(false);
  #seq = 0;

  constructor(private readonly fn: () => Promise<T>) {}

  async load(opts: { keepData?: boolean } = {}) {
    const seq = ++this.#seq;
    this.loading = true;
    this.error = null;
    if (!opts.keepData) this.data = null;
    try {
      const data = await this.fn();
      if (seq === this.#seq) this.data = data;
    } catch (err) {
      if (seq === this.#seq) this.error = err;
    } finally {
      if (seq === this.#seq) this.loading = false;
    }
  }
}
