import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ExternalLinkIcon } from './icons';

export interface ContextMenuItem {
  label: string;
  onSelect?: () => void;
  icon?: ReactNode;
  checked?: boolean;
  separatorBefore?: boolean;
  heading?: string;
  submenu?: ContextMenuItem[];
  external?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  scrollRoot?: RefObject<HTMLElement | null>;
}

const MARGIN = 8;
export const DRAG_SLOP = 8;
const SUBMENU_GAP = 4;
const SUBMENU_HOVER_DELAY = 180;
const SUBMENU_MOVE_DURATION = 170;
const MENU_CLOSE_DURATION = 120;

interface MenuPanelProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  anchor?: DOMRect;
  menuId: string;
  path: number[];
  openPath: number[];
  submenuAnchors: Record<string, DOMRect>;
  closing: boolean;
  onOpenSubmenu: (path: number[], anchor: DOMRect) => void;
  onCloseSubmenus: (path: number[]) => void;
  onSelect: (path: number[]) => void;
}

interface MenuHighlight {
  top: number;
  height: number;
  visible: boolean;
  ready: boolean;
}

function menu_item_at_path(items: ContextMenuItem[], path: number[]) {
  let current_items = items;
  let item: ContextMenuItem | undefined;
  for (const index of path) {
    item = current_items[index];
    if (!item) return undefined;
    current_items = item.submenu ?? [];
  }
  return item;
}

function focus_menu_item(menu_id: string, path: number[]) {
  const menu_path = path.join('.');
  const item = Array.from(document.querySelectorAll<HTMLElement>('[data-menu-path]')).find(
    element =>
      element.dataset.menuPath === menu_path &&
      element.closest<HTMLElement>('[data-context-menu-id]')?.dataset.contextMenuId === menu_id
  );
  item?.focus();
}

function MenuPanel({
  x,
  y,
  items,
  anchor,
  menuId,
  path,
  openPath,
  submenuAnchors,
  closing,
  onOpenSubmenu,
  onCloseSubmenus,
  onSelect
}: MenuPanelProps) {
  const path_key = path.join('.');
  const ref = useRef<HTMLDivElement>(null);
  const submenuTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moveAnimation = useRef<Animation | null>(null);
  const positioned = useRef(false);
  const previousPath = useRef(path_key);
  const [pos, setPos] = useState({ x, y });
  const [opensLeft, setOpensLeft] = useState(false);
  const [highlight, setHighlight] = useState<MenuHighlight>({
    top: 0,
    height: 0,
    visible: false,
    ready: false
  });

  const clearSubmenuTimer = () => {
    if (submenuTimer.current === null) return;
    clearTimeout(submenuTimer.current);
    submenuTimer.current = null;
  };

  const openSubmenuAfterDelay = (item_path: number[], anchor: DOMRect) => {
    clearSubmenuTimer();
    submenuTimer.current = setTimeout(() => {
      onOpenSubmenu(item_path, anchor);
      submenuTimer.current = null;
    }, SUBMENU_HOVER_DELAY);
  };

  const moveHighlight = (item: HTMLElement) => {
    const panel = ref.current;
    if (!panel) return;
    const panel_rect = panel.getBoundingClientRect();
    const item_rect = item.getBoundingClientRect();
    setHighlight((previous) => ({
      top: item_rect.top - panel_rect.top + panel.scrollTop,
      height: item_rect.height,
      visible: true,
      ready: previous.visible || previous.ready
    }));
  };

  const hideHighlight = () => {
    setHighlight((previous) =>
      previous.visible ? { ...previous, visible: false } : previous
    );
  };

  const focus_adjacent_item = (item_path: number[], direction: number) => {
    const menu_items = Array.from(ref.current?.children ?? []).flatMap(item => {
      const button = item.querySelector<HTMLElement>(':scope > [data-menu-path]');
      return button ? [button] : [];
    });
    const index = menu_items.findIndex(item => item.dataset.menuPath === item_path.join('.'));
    if (index < 0 || menu_items.length === 0) return;
    menu_items[(index + direction + menu_items.length) % menu_items.length].focus();
  };

  useEffect(() => {
    return () => {
      clearSubmenuTimer();
      moveAnimation.current?.cancel();
    };
  }, []);

  useEffect(() => clearSubmenuTimer(), [path_key]);

  useLayoutEffect(() => {
    setHighlight((previous) =>
      previous.visible || previous.ready
        ? { ...previous, visible: false, ready: false }
        : previous
    );
  }, [path_key]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.maxHeight = '';
    const rect = el.getBoundingClientRect();
    let nx = x;
    let ny = y;
    if (nx + rect.width > window.innerWidth - MARGIN && anchor) {
      nx = anchor.left - rect.width - SUBMENU_GAP;
    }
    if (nx + rect.width > window.innerWidth - MARGIN) nx = window.innerWidth - rect.width - MARGIN;
    if (ny + rect.height > window.innerHeight - MARGIN) ny = window.innerHeight - rect.height - MARGIN;
    const next = { x: Math.max(MARGIN, nx), y: Math.max(MARGIN, ny) };
    const opens_left = next.x + rect.width + SUBMENU_GAP + rect.width > window.innerWidth - MARGIN;
    setOpensLeft(previous => previous === opens_left ? previous : opens_left);
    const path_changed = previousPath.current !== path_key;
    const reduced_motion =
      document.documentElement.classList.contains('xe_reduced-motion') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const offset_x = rect.left - next.x;
    const offset_y = rect.top - next.y;

    moveAnimation.current?.cancel();
    el.style.left = `${next.x}px`;
    el.style.top = `${next.y}px`;
    setPos((previous) =>
      previous.x === next.x && previous.y === next.y ? previous : next
    );

    if (positioned.current && anchor && path_changed && !reduced_motion) {
      moveAnimation.current = el.animate(
        [
          {
            transform: `translate3d(${offset_x}px, ${offset_y}px, 0) scale(0.995)`,
            opacity: 0.9,
            filter: 'blur(0.35px)'
          },
          {
            transform: 'translate3d(0, 0, 0) scale(1)',
            opacity: 1,
            filter: 'blur(0)'
          }
        ],
        {
          duration: SUBMENU_MOVE_DURATION,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
        }
      );
    }

    positioned.current = true;
    previousPath.current = path_key;
  }, [anchor, items, path_key, x, y]);

  const path_is_open = path.every(
    (path_index, path_index_index) => openPath[path_index_index] === path_index
  );
  const open_submenu_index = path_is_open ? openPath[path.length] : undefined;
  const open_submenu_item =
    open_submenu_index === undefined ? undefined : items[open_submenu_index];
  const open_submenu_path =
    open_submenu_index === undefined ? undefined : [...path, open_submenu_index];
  const open_submenu_anchor = open_submenu_path
    ? submenuAnchors[open_submenu_path.join('.')]
    : undefined;

  return (
    <div
      ref={ref}
      className={`xe_context-menu${opensLeft ? ' xe_context-menu--opens-left' : ''}${closing ? ' xe_context-menu--closing' : ''}`}
      data-context-menu-id={menuId}
      style={{ left: pos.x, top: pos.y }}
      role="menu"
      onMouseLeave={() => {
        if (open_submenu_index === undefined) hideHighlight();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        className={`xe_context-menu__highlight${
          highlight.visible ? ' xe_context-menu__highlight--visible' : ''
        }${highlight.ready ? ' xe_context-menu__highlight--ready' : ''}`}
        style={{
          height: highlight.height,
          transform: `translate3d(0, ${highlight.top}px, 0)`
        }}
        aria-hidden="true"
      />
      {items.map((item, index) => {
        const item_path = [...path, index];
        const has_submenu = Boolean(item.submenu?.length);
        const submenu_is_open =
          has_submenu && item_path.every((path_index, path_index_index) => openPath[path_index_index] === path_index);

        return (
          <div key={index} className="xe_context-menu__row">
            {item.separatorBefore && <div className="xe_context-menu__sep" role="separator" />}
            {item.heading && (
              <div className="xe_context-menu__heading" role="presentation">
                {item.heading}
              </div>
            )}
            <button
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={item.checked}
              data-menu-path={item_path.join('.')}
              aria-haspopup={has_submenu ? 'menu' : undefined}
              aria-expanded={has_submenu ? submenu_is_open : undefined}
              className="xe_context-menu__item"
              onMouseEnter={(event) => {
                moveHighlight(event.currentTarget);
                if (has_submenu) openSubmenuAfterDelay(item_path, event.currentTarget.getBoundingClientRect());
                else {
                  clearSubmenuTimer();
                  onCloseSubmenus(item_path.slice(0, -1));
                }
              }}
              onMouseLeave={(event) => {
                clearSubmenuTimer();
                const next_item =
                  event.relatedTarget instanceof Element
                    ? event.relatedTarget.closest<HTMLElement>('[data-menu-path]')
                    : null;
                const next_panel = next_item?.closest<HTMLElement>('[data-context-menu-id]');
                if (next_panel !== ref.current && !submenu_is_open) hideHighlight();
              }}
              onFocus={(event) => {
                clearSubmenuTimer();
                moveHighlight(event.currentTarget);
                if (has_submenu) onOpenSubmenu(item_path, event.currentTarget.getBoundingClientRect());
                else onCloseSubmenus(item_path.slice(0, -1));
              }}
              onClick={(event) => {
                if (has_submenu) {
                  clearSubmenuTimer();
                  if (item.onSelect) {
                    onSelect(item_path);
                    return;
                  }
                  onOpenSubmenu(item_path, event.currentTarget.getBoundingClientRect());
                  return;
                }
                onSelect(item_path);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                if (has_submenu) {
                  clearSubmenuTimer();
                  if (item.onSelect) {
                    onSelect(item_path);
                    return;
                  }
                  onOpenSubmenu(item_path, event.currentTarget.getBoundingClientRect());
                  return;
                }
                onSelect(item_path);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  focus_adjacent_item(item_path, 1);
                  return;
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  focus_adjacent_item(item_path, -1);
                  return;
                }
                if (event.key === 'ArrowRight' && has_submenu) {
                  event.preventDefault();
                  clearSubmenuTimer();
                  onOpenSubmenu(item_path, event.currentTarget.getBoundingClientRect());
                  requestAnimationFrame(() => focus_menu_item(menuId, [...item_path, 0]));
                  return;
                }
                if (event.key === 'ArrowLeft' && path.length > 0) {
                  event.preventDefault();
                  onCloseSubmenus(path.slice(0, -1));
                  requestAnimationFrame(() => focus_menu_item(menuId, path.slice(0, -1)));
                }
              }}
            >
              <span className="xe_context-menu__item-main">
                {item.icon && (
                  <span className="xe_context-menu__icon" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="xe_context-menu__item-label">{item.label}</span>
                {item.external && (
                  <span className="xe_context-menu__external-indicator" aria-hidden="true">
                    <ExternalLinkIcon size={14} />
                  </span>
                )}
              </span>
              {has_submenu ? (
                <svg
                  className="xe_context-menu__submenu-indicator"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M16.586 13l-5.043 5.04 1.414 1.42L20.414 12l-7.457-7.46-1.414 1.42L16.586 11H3v2h13.586z" />
                </svg>
              ) : (
                item.checked && (
                  <span className="xe_context-menu__icon" aria-hidden="true">
                    <CheckIcon size={14} />
                  </span>
                )
              )}
            </button>
          </div>
        );
      })}
      {open_submenu_item?.submenu && open_submenu_path && open_submenu_anchor && createPortal(
        <MenuPanel
          key="active-submenu"
          x={open_submenu_anchor.right + SUBMENU_GAP}
          y={open_submenu_anchor.top}
          items={open_submenu_item.submenu}
          anchor={open_submenu_anchor}
          menuId={menuId}
          path={open_submenu_path}
          openPath={openPath}
          submenuAnchors={submenuAnchors}
          closing={closing}
          onOpenSubmenu={onOpenSubmenu}
          onCloseSubmenus={onCloseSubmenus}
          onSelect={onSelect}
        />,
        document.body
      )}
    </div>
  );
}

export function ContextMenu({ x, y, items, onClose, scrollRoot }: ContextMenuProps) {
  const menuId = useId();
  const itemsRef = useRef(items);
  const closeRef = useRef(onClose);
  const closingRef = useRef(false);
  const closeTimer = useRef<number | null>(null);
  const [openPath, setOpenPath] = useState<number[]>([]);
  const [submenuAnchors, setSubmenuAnchors] = useState<Record<string, DOMRect>>({});
  const [closing, setClosing] = useState(false);

  itemsRef.current = items;
  closeRef.current = onClose;

  const requestClose = useCallback((afterClose?: () => void) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      closeRef.current();
      afterClose?.();
    }, MENU_CLOSE_DURATION);
  }, []);

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    setOpenPath([]);
    setSubmenuAnchors({});
  }, [x, y]);

  useEffect(() => {
    let armed = true;
    let dragged = false;

    const onMove = (e: MouseEvent) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > DRAG_SLOP) dragged = true;
    };
    const onDown = () => {
      armed = false;
    };
    const onUp = (e: MouseEvent) => {
      if (!armed) return;
      armed = false;
      if (!dragged) return;
      const target = e.target as Node | null;
      const item =
        target instanceof Element ? target.closest<HTMLElement>('[data-menu-path]') : null;
      const menu = target instanceof Element ? target.closest<HTMLElement>('[data-context-menu-id]') : null;
      if (item?.dataset.menuPath && menu?.dataset.contextMenuId === menuId) {
        const menu_item = menu_item_at_path(itemsRef.current, item.dataset.menuPath.split('.').map(Number));
        if (menu_item?.onSelect) {
          requestClose(menu_item.onSelect);
        }
      } else if (menu?.dataset.contextMenuId !== menuId) {
        requestClose();
      }
    };

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('mouseup', onUp, true);
    return () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('mouseup', onUp, true);
    };
  }, [requestClose, x, y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const menu = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-context-menu-id]') : null;
      if (menu?.dataset.contextMenuId !== menuId) requestClose();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (closingRef.current) return;
      const focused_menu =
        document.activeElement instanceof Element
          ? document.activeElement.closest<HTMLElement>('[data-context-menu-id]')
          : null;
      if (focused_menu?.dataset.contextMenuId !== menuId) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          focus_menu_item(menuId, [0]);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          focus_menu_item(menuId, [itemsRef.current.length - 1]);
          return;
        }
      }
      if (e.key === 'Escape') requestClose();
    };
    const onResize = () => requestClose();
    const onScroll = (e: Event) => {
      const target = e.target;
      const isolatedRoot =
        target instanceof Element ? target.closest<HTMLElement>('[data-context-menu-scroll-root]') : null;
      if (isolatedRoot && isolatedRoot !== scrollRoot?.current) return;
      requestClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [menuId, requestClose, scrollRoot]);

  return createPortal(
    <MenuPanel
      x={x}
      y={y}
      items={items}
      menuId={menuId}
      path={[]}
      openPath={openPath}
      submenuAnchors={submenuAnchors}
      closing={closing}
      onOpenSubmenu={(path, anchor) => {
        setOpenPath(path);
        setSubmenuAnchors(previous => ({ ...previous, [path.join('.')]: anchor }));
      }}
      onCloseSubmenus={path => setOpenPath(path)}
      onSelect={(path) => {
        requestClose(menu_item_at_path(items, path)?.onSelect);
      }}
    />,
    document.body
  );
}
