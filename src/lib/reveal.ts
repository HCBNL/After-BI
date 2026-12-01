/**
 * Putting back clipped boxes that something scrolled.
 *
 * `element.scrollIntoView()` scrolls every ancestor, and a box set to
 * `overflow: hidden` still has a `scrollTop` that script can move. The home
 * panel clips its petals, so a scroll that passes through it can lift its
 * contents and strand the curve across its middle. `healClipped` resets any
 * clipped ancestor that has been moved. Called on every navigation.
 */

function clips(value: string): boolean {
  return value === 'hidden' || value === 'clip';
}

/**
 * Reset every clipped ancestor that has somehow been scrolled.
 *
 * Cheap — a walk up one chain, reading styles only for boxes that are actually
 * offset — and it is what repairs a screen something else has already pulled
 * apart. Safe to call as often as is convenient.
 */
export function healClipped(el: Element | null): void {
  let node: Element | null = el;
  while (node && node !== document.documentElement) {
    if (node instanceof HTMLElement && (node.scrollTop !== 0 || node.scrollLeft !== 0)) {
      const style = getComputedStyle(node);
      if (clips(style.overflowY) && node.scrollTop !== 0) node.scrollTop = 0;
      if (clips(style.overflowX) && node.scrollLeft !== 0) node.scrollLeft = 0;
    }
    node = node.parentElement;
  }
}
