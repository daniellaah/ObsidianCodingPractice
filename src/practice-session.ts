/** One active write per problem at a time, shared by every view for the lifetime of the plugin. */
export class RatingLocks {
  private writing = new Set<string>()
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  busy(id: string) { return this.writing.has(id) }

  /** Reserve all affected problems until the write finishes. */
  async run(target: string | readonly string[], save: () => Promise<void>) {
    const ids = typeof target === 'string' ? [target] : target
    if (ids.some(id => this.writing.has(id))) return false
    for (const id of ids) this.writing.add(id)
    this.notify()
    try {
      await save()
      return true
    } finally {
      for (const id of ids) this.writing.delete(id)
      this.notify()
    }
  }

  private notify() { for (const listener of this.listeners) listener() }
}
