let renderFn: () => void = () => {};
export function setRenderer(fn: () => void): void { renderFn = fn; }
export function rerender(): void { renderFn(); }
export function go(name: string): void {
  const target = `#/${name}`;
  if (location.hash === target) renderFn();
  else location.hash = target;
}
