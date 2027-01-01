import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { use_drawer_presence } from '../hooks/drawer_presence';
import { clamp } from '../utils/format';
import { DRAG_SLOP } from './context_menu';
import { CheckIcon } from './icons';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  group?: string;
}

interface SelectProps<T extends string> {
  value: T;
  onChange(value: T): void;
  options: readonly SelectOption<T>[];
  ariaLabel: string;
  disabled?: boolean;
}

const MARGIN = 8;
const MENU_GAP = 4;
const MENU_MAX_HEIGHT = 320;
const PAGE_STEP = 8;
const TYPE_AHEAD_DELAY = 700;

export function Select<T extends string>({ value, onChange, options, ariaLabel, disabled }: SelectProps<T>) {
  const menu_id = useId();
  const trigger_ref = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const typed = useRef({ text: '', time: 0 });
  const [expanded, set_expanded] = useState(false);
  const [active, set_active] = useState(0);
  const [highlight, set_highlight] = useState({ top: 0, height: 0, visible: false, ready: false });
  const visible = expanded && !disabled;
  const { drawer_ref: menu_ref, mounted, open } = use_drawer_presence(visible);

  const selected = options.findIndex(option => option.value === value);
  const selected_label = options[selected]?.label ?? value;
  const longest_label = options.reduce(
    (longest, option) => option.label.length > longest.length ? option.label : longest,
    selected_label
  );

  const close_menu = () => set_expanded(false);

  const open_menu = () => {
    typed.current = { text: '', time: 0 };
    set_active(Math.max(0, selected));
    set_highlight(previous => ({ ...previous, visible: false, ready: false }));
    set_expanded(true);
    trigger_ref.current?.focus();
  };

  const choose = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    close_menu();
  };

  const move_to = (index: number) => {
    const next = clamp(index, 0, Math.max(0, options.length - 1));
    set_active(next);
    menu_ref.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: 'nearest' });
  };

  const type_ahead = (key: string, time: number) => {
    const text = (time - typed.current.time < TYPE_AHEAD_DELAY ? typed.current.text : '') + key.toLowerCase();
    typed.current = { text, time };
    const needle = text === text[0].repeat(text.length) ? text[0] : text;
    const start = needle.length === 1 ? active + 1 : active;
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length;
      if (options[index].label.toLowerCase().startsWith(needle)) {
        move_to(index);
        return;
      }
    }
  };

  useLayoutEffect(() => {
    const trigger = trigger_ref.current;
    const menu = menu_ref.current;
    if (!visible || !trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    menu.style.minWidth = `${rect.width}px`;
    const space_above = rect.top - MENU_GAP - MARGIN;
    const space_below = window.innerHeight - rect.bottom - MENU_GAP - MARGIN;
    const full_height = Math.min(menu.scrollHeight + menu.offsetHeight - menu.clientHeight, MENU_MAX_HEIGHT);
    const opens_up = full_height > space_below && space_above > space_below;
    const height = Math.min(full_height, opens_up ? space_above : space_below);
    menu.style.maxHeight = `${height}px`;
    menu.style.top = `${opens_up ? rect.top - MENU_GAP - height : rect.bottom + MENU_GAP}px`;
    menu.style.left = `${Math.max(MARGIN, Math.min(rect.left, window.innerWidth - menu.offsetWidth - MARGIN))}px`;
    const option = menu.querySelector<HTMLElement>('[aria-selected="true"]');
    menu.scrollTop = option ? option.offsetTop - (menu.clientHeight - option.offsetHeight) / 2 : 0;
  }, [menu_ref, visible]);

  useLayoutEffect(() => {
    const option = menu_ref.current?.querySelectorAll<HTMLElement>('[role="option"]')[active];
    if (!visible || !option) return;
    set_highlight(previous => ({
      top: option.offsetTop,
      height: option.offsetHeight,
      visible: true,
      ready: previous.visible
    }));
  }, [active, menu_ref, visible]);

  useEffect(() => {
    if (!visible) return;
    const on_pointer_down = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger_ref.current?.contains(target) && !menu_ref.current?.contains(target)) close_menu();
    };
    const on_mouse_move = (event: MouseEvent) => {
      if (!drag.current) return;
      if (Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) > DRAG_SLOP) {
        drag.current.moved = true;
      }
    };
    const on_mouse_up = (event: MouseEvent) => {
      const moved = drag.current?.moved;
      drag.current = null;
      const target = event.target as Node;
      if (moved && !trigger_ref.current?.contains(target) && !menu_ref.current?.contains(target)) close_menu();
    };
    const on_scroll = (event: Event) => {
      if ((event.target as Node).contains(trigger_ref.current)) close_menu();
    };
    document.addEventListener('pointerdown', on_pointer_down, true);
    document.addEventListener('mousemove', on_mouse_move, true);
    document.addEventListener('mouseup', on_mouse_up);
    window.addEventListener('scroll', on_scroll, true);
    window.addEventListener('resize', close_menu);
    return () => {
      drag.current = null;
      document.removeEventListener('pointerdown', on_pointer_down, true);
      document.removeEventListener('mousemove', on_mouse_move, true);
      document.removeEventListener('mouseup', on_mouse_up);
      window.removeEventListener('scroll', on_scroll, true);
      window.removeEventListener('resize', close_menu);
    };
  }, [menu_ref, visible]);

  const on_key_down = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!visible) {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      open_menu();
      return;
    }

    if (event.key === 'Tab') return;
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const typing = event.timeStamp - typed.current.time < TYPE_AHEAD_DELAY;
    if (event.key.length === 1 && (event.key !== ' ' || typing)) {
      event.preventDefault();
      type_ahead(event.key, event.timeStamp);
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        move_to(active + 1);
        break;
      case 'ArrowUp':
        move_to(active - 1);
        break;
      case 'PageDown':
        move_to(active + PAGE_STEP);
        break;
      case 'PageUp':
        move_to(active - PAGE_STEP);
        break;
      case 'Home':
        move_to(0);
        break;
      case 'End':
        move_to(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        choose(active);
        break;
      case 'Escape':
        close_menu();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <>
      <button
        ref={trigger_ref}
        type="button"
        className="xe_select"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={visible}
        aria-controls={mounted ? menu_id : undefined}
        aria-activedescendant={visible ? `${menu_id}-${active}` : undefined}
        disabled={disabled}
        onMouseDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          if (visible) {
            close_menu();
            return;
          }
          drag.current = { x: event.clientX, y: event.clientY, moved: false };
          open_menu();
        }}
        onClick={(event) => {
          if (event.detail !== 0) return;
          if (visible) close_menu();
          else open_menu();
        }}
        onBlur={close_menu}
        onKeyDown={on_key_down}
        onKeyUp={(event) => {
          if (event.key === ' ') event.preventDefault();
        }}
      >
        <span className="xe_select__value">{selected_label}</span>
        <span className="xe_select__sizer" aria-hidden="true">{longest_label}</span>
      </button>
      {mounted && createPortal(
        <div
          ref={menu_ref}
          id={menu_id}
          className={`xe_context-menu xe_select__menu${open ? ' xe_select__menu--open' : ''}`}
          role="listbox"
          aria-label={ariaLabel}
          onMouseDown={(event) => event.preventDefault()}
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
          {options.map((option, index) => (
            <Fragment key={index}>
              {index > 0 && !option.group && options[index - 1].group && (
                <div className="xe_context-menu__sep" role="presentation" />
              )}
              {option.group && option.group !== options[index - 1]?.group && (
                <div className="xe_context-menu__heading" role="presentation">{option.group}</div>
              )}
              <div
                id={`${menu_id}-${index}`}
                className={`xe_context-menu__item xe_select__option${index === active ? ' xe_select__option--active' : ''}`}
                role="option"
                aria-selected={index === selected}
                onMouseMove={() => set_active(index)}
                onMouseUp={() => {
                  if (drag.current?.moved) choose(index);
                }}
                onClick={() => choose(index)}
              >
                <span className="xe_context-menu__item-label">{option.label}</span>
                {index === selected && (
                  <span className="xe_context-menu__icon" aria-hidden="true">
                    <CheckIcon size={14} />
                  </span>
                )}
              </div>
            </Fragment>
          ))}
        </div>,
        document.body
      )}
    </>
  );
}
