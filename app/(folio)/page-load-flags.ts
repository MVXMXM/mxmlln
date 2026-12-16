import { PASS_BLURB_TO_PAGE_KEY } from './pass-blurb-to-page'

export const FOLIO_VISIT_KEY = 'folio-visit'
export const FOLIO_VISIT_CLASS = 'folio-visit'

export function isFolioPath(pathname: string) {
  const cut = pathname.split('?')[0].split('#')[0]
  const path = cut.length > 1 && cut.endsWith('/') ? cut.slice(0, -1) : cut
  return path === '/' || path === '/about' || path.startsWith('/blog/')
}

/** Next folio load continues this visit. A refresh or an outside arrival does not. */
export function markFolioVisit() {
  try {
    sessionStorage.setItem(FOLIO_VISIT_KEY, '1')
  } catch {
    /* private mode */
  }
}

export function continuingFolioVisit() {
  return document.documentElement.classList.contains(FOLIO_VISIT_CLASS)
}

export type FolioDetailView = 'article' | 'about'

/** Authored detail currently on screen. Absent on overview. */
export function folioDetailView(): FolioDetailView | null {
  const value = document.documentElement.dataset.detailView
  if (value === 'article' || value === 'about') return value
  return null
}

/** This load is navigation already inside the folio. A fresh entry does not get it. */
export const FOLIO_INTRA_NAVIGATION_CLASS = 'folio-intra-navigation'

export function markIntraFolioNavigation() {
  document.body.classList.add(FOLIO_INTRA_NAVIGATION_CLASS)
}

export function clearIntraFolioNavigation() {
  document.body.classList.remove(FOLIO_INTRA_NAVIGATION_CLASS)
}

export function folioIntraNavigation() {
  return document.body.classList.contains(FOLIO_INTRA_NAVIGATION_CLASS)
}

/** The new-entry intro has finished or been skipped. Distinct from intra-folio navigation. */
export function markFolioEntranceSettled() {
  document.documentElement.dataset.folioEntrance = 'settled'
}

export function folioEntranceSettled() {
  return document.documentElement.dataset.folioEntrance === 'settled'
}

const FOLIO_OPEN_KEY = 'folio-open'

/** Home should open this stage after an authored page leaves for `/`. */
export function markFolioOpen(view: 'piles') {
  try {
    sessionStorage.setItem(FOLIO_OPEN_KEY, view)
  } catch {
    /* private mode */
  }
}

export function consumeFolioOpen() {
  try {
    const view = sessionStorage.getItem(FOLIO_OPEN_KEY)
    sessionStorage.removeItem(FOLIO_OPEN_KEY)
    return view
  } catch {
    return null
  }
}

// Runs in <head> before paint. Back/forward has no click to mark, so the
// navigation type counts too. The key is cleared here so a refresh is a new entrance.
// folio-reply marks a chat arrival for this path. folio-reply-enter hides the page
// until the user line has slid up and the blurb has streamed. Back/forward settles.
export const pageLoadFlagsHeadScript = `(function(){try{var path=location.pathname;if(path.length>1&&path.endsWith('/'))path=path.slice(0,-1);var folio=path==='/'||path==='/about'||path.indexOf('/blog/')===0;if(!folio)return;var nav=performance.getEntriesByType('navigation')[0];var type=nav&&nav.type;var flagged=sessionStorage.getItem('${FOLIO_VISIT_KEY}')==='1';var continuing=type!=='reload'&&(flagged||type==='back_forward');if(continuing)document.documentElement.classList.add('${FOLIO_VISIT_CLASS}');sessionStorage.removeItem('${FOLIO_VISIT_KEY}');if(!continuing)return;var raw=sessionStorage.getItem('${PASS_BLURB_TO_PAGE_KEY}');if(!raw)return;var passed=JSON.parse(raw);if(!passed||passed.path!==path||typeof passed.blurb!=='string'||!passed.blurb)return;document.documentElement.classList.add('folio-reply');if(type==='back_forward'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;document.documentElement.classList.add('folio-reply-enter')}catch(e){}})()`
