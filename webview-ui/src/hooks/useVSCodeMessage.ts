import { useEffect, type DependencyList } from 'react'

interface VSCodeMessageEvent<T> {
  data: T
}

export function useVSCodeMessage<T extends { type: string }>(
  type: T['type'],
  handler: (data: T) => void,
  deps: DependencyList = [],
): void {
  useEffect(() => {
    const listener = (event: MessageEvent<T>) => {
      if (event.data?.type === type) {
        handler(event.data)
      }
    }
    window.addEventListener('message', listener as EventListener)
    return () => window.removeEventListener('message', listener as EventListener)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, ...deps])
}

export function useVSCodeAnyMessage<T extends { type: string }>(
  handler: (data: T) => void,
  deps: DependencyList = [],
): void {
  useEffect(() => {
    const listener = (event: MessageEvent<T>) => {
      if (event.data?.type) handler(event.data)
    }
    window.addEventListener('message', listener as EventListener)
    return () => window.removeEventListener('message', listener as EventListener)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
