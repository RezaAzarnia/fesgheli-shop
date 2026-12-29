import { useEffect } from 'react'
import { useBlocker } from 'react-router'

export const useTitle = (t: string) => useEffect(() => { document.title = `${t}، مدیریت فسقلی` }, [t])
/** Before unsaved text is lost there is a question: for links and "back" here, for closing the tab by the browser. */
export function useUnsaved(dirty: boolean) {
  const b = useBlocker(({ currentLocation: a, nextLocation: z }) => dirty && a.pathname !== z.pathname)
  useEffect(() => { if (b.state === 'blocked') { if (confirm('تغییرهای ذخیره‌نشده از بین می‌رود. صفحه را ترک می‌کنید؟')) b.proceed(); else b.reset() } }, [b])
  useEffect(() => {
    if (!dirty) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', stop); return () => removeEventListener('beforeunload', stop)
  }, [dirty])
}
