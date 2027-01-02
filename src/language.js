const englishCopy = /*ENGLISH*/
let littleEnglish = false
function littleText(text) {
  return littleEnglish && Object.hasOwn(englishCopy, text) ? englishCopy[text] : text
}

{
  const switcher = document.querySelector('#language')
  const labels = []
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.parentElement.closest('script, style, pre, #language')) continue
    const original = node.data
    const text = original.trim()
    if (Object.hasOwn(englishCopy, text)) {
      labels.push(() => { node.data = original.replace(text, littleText(text)) })
    }
  }
  for (const element of document.querySelectorAll('[aria-label], [alt], [title], meta[name="description"]')) {
    for (const name of ['aria-label', 'alt', 'title', 'content']) {
      const text = element.getAttribute(name)
      if (Object.hasOwn(englishCopy, text)) {
        labels.push(() => element.setAttribute(name, littleText(text)))
      }
    }
  }
  function applyLanguage() {
    littleEnglish = new URLSearchParams(location.search).get('lang') === 'en'
    document.documentElement.lang = littleEnglish ? 'en' : 'ko'
    switcher.textContent = littleEnglish ? '한국어' : 'English'
    switcher.lang = littleEnglish ? 'ko' : 'en'
    const destination = new URL(location.href)
    destination.searchParams.set('lang', littleEnglish ? 'ko' : 'en')
    switcher.href = destination.href
    labels.forEach(update => update())
    document.dispatchEvent(new Event('crayonlanguagechange'))
  }
  switcher.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    history.pushState(null, '', switcher.href)
    applyLanguage()
  })
  window.addEventListener('popstate', applyLanguage)
  applyLanguage()
}
