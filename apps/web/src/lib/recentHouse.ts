const lastBook = 'gingerbread:latest-paired-book';

// Only a filled invitation can be bookmarked. A new or legacy link can still grant a seat.
export function rememberBook(invite: string) {
  const { pathname, search } = new URL(invite);
  try {
    localStorage.setItem(lastBook, pathname + search);
  } catch {
    // The same invitation can still reopen the book.
  }
}

export function recentBook() {
  try {
    const path = localStorage.getItem(lastBook);
    return path && /^\/plot\/[a-zA-Z0-9_-]{32}(?:\?plan=[a-z]+)?$/.test(path) ? path : null;
  } catch {
    return null;
  }
}

export function forgetBook(pairKey: string) {
  try {
    if (recentBook()?.split('?')[0] === '/plot/' + pairKey) localStorage.removeItem(lastBook);
  } catch {
    // Storage can be disabled after opening the book.
  }
}
