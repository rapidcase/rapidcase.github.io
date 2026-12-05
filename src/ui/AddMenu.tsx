// A compact "+ Add" button with hover sub-menus (click also opens them, for
// touch screens). Menus use fixed positioning so the scrolling settings panel
// does not clip them.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface MenuGroup {
  label: string;
  items: { id: string; label: string; hint?: string }[];
}

const MENU_W = 240;

export function AddMenu({ label = '+ Add…', groups, onPick }: { label?: string; groups: MenuGroup[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<number | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [subPos, setSubPos] = useState<{ left: number; top: number } | null>(null);
  // Bumped on scroll/resize so the menus follow the button.
  const [tick, setTick] = useState(0);
  const btnRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Hover intent: switch sub-menus only after a short pause, so moving diagonally
  // towards an open sub-menu does not flip to the groups passed on the way.
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverTo = (i: number) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setSub(i), sub === null ? 0 : 160);
  };
  const cancelHover = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  };

  const close = () => {
    setOpen(false);
    setSub(null);
  };

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const height = groups.length * 34 + 8;
    const top = r.bottom + 4 + height > window.innerHeight ? Math.max(8, r.top - 4 - height) : r.bottom + 4;
    setPos({ left: Math.min(r.left, window.innerWidth - MENU_W - 8), top });
  }, [open, groups.length, tick]);

  useLayoutEffect(() => {
    if (sub === null) return;
    const el = itemRefs.current[sub];
    if (!el) return;
    const r = el.getBoundingClientRect();
    const count = groups[sub].items.length;
    const height = Math.min(count * 32 + 8, window.innerHeight - 16);
    let left = r.right + 2;
    if (left + MENU_W > window.innerWidth - 8) left = Math.max(8, r.left - MENU_W - 2);
    const top = Math.max(8, Math.min(r.top - 4, window.innerHeight - height - 8));
    setSubPos({ left, top });
  }, [sub, groups, tick]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onScroll = () => setTick((t) => t + 1);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    document.querySelector('.panel')?.addEventListener('scroll', onScroll);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      document.querySelector('.panel')?.removeEventListener('scroll', onScroll);
    };
  }, [open]);

  return (
    <div className="addmenu" ref={rootRef}>
      <button type="button" ref={btnRef} className="add-button" aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        {label}
      </button>
      {open && pos && (
        <div className="menu flyout" role="menu" style={{ left: pos.left, top: pos.top, width: MENU_W }}>
          {groups.map((g, i) => (
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={sub === i}
              key={g.label}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              className={`menu-group${sub === i ? ' active' : ''}`}
              onMouseEnter={() => hoverTo(i)}
              onMouseLeave={cancelHover}
              onFocus={() => setSub(i)}
              onClick={() => setSub(i)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') setSub(i);
              }}
            >
              <span>{g.label}</span>
              <span className="menu-arrow">▸</span>
            </button>
          ))}
        </div>
      )}
      {open && sub !== null && subPos && (
        <div className="menu flyout sub" role="menu" style={{ left: subPos.left, top: subPos.top, width: MENU_W }} onMouseEnter={cancelHover}>
          {groups[sub].items.map((it) => (
            <button
              type="button"
              role="menuitem"
              key={it.id}
              title={it.hint}
              onClick={() => {
                onPick(it.id);
                close();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
