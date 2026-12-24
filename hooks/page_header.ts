export function page_header_ref(header: HTMLDivElement | null) {
  const page = header?.parentElement;
  if (!header || !page) return;
  const measure = () => page.style.setProperty('--page-header-height', `${header.offsetHeight}px`);
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  return () => observer.disconnect();
}
