/** One rating write per problem at a time, shared by every view for the lifetime of the plugin. */
export class RatingLocks {
  private writing = new Set<string>()
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  busy(id: string) { return this.writing.has(id) }

  /** Runs `save` unless a write for the same problem is in progress. Resolves whether it ran. */
  async run(id: string, save: () => Promise<void>) {
    if (this.writing.has(id)) return false
    this.writing.add(id)
    this.notify()
    try {
      await save()
      return true
    } finally {
      this.writing.delete(id)
      this.notify()
    }
  }

  private notify() { for (const listener of this.listeners) listener() }
}
