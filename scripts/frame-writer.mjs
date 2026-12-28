// Remotion awaits each callback before giving that tab another frame. Keep
// at most one frame per tab here, and feed the encoder in timeline order.
export function frameWriter(write) {
  let next = 0
  let failure
  const waiting = new Map()
  return async (buffer, index) => {
    if (failure) throw failure
    if (index < next || waiting.has(index)) throw Error(`Duplicate frame ${index}`)
    const turn = Promise.withResolvers()
    waiting.set(index, turn)
    if (index !== next) await turn.promise
    try {
      await write(buffer)
    } catch (error) {
      failure = error
      waiting.delete(index)
      for (const pending of waiting.values()) pending.reject(error)
      waiting.clear()
      throw error
    }
    waiting.delete(next++)
    waiting.get(next)?.resolve()
  }
}
