import { useEffect } from 'react'
import { useBlocker } from 'react-router'

export const useTitle = (t: string) => useEffect(() => { document.title = `${t}، مدیریت فسقلی` }, [t])
const LOST = 'تغییرهای ذخیره‌نشده از بین می‌رود. صفحه را ترک می‌کنید؟'
let typed = false
/** Before signing out: is there unsaved text on the page, and may it go? */
export const mayLeave = () => !typed || confirm(LOST)
/** Before unsaved text is lost there is a question: for links and "back" here, for closing the tab by the browser. */
export function useUnsaved(dirty: boolean) {
  const b = useBlocker(({ currentLocation: a, nextLocation: z }) => dirty && a.pathname !== z.pathname)
  useEffect(() => { if (b.state === 'blocked') { if (confirm(LOST)) b.proceed(); else b.reset() } }, [b])
  useEffect(() => {
    if (!dirty) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    typed = true; addEventListener('beforeunload', stop); return () => { typed = false; removeEventListener('beforeunload', stop) }
  }, [dirty])
}
