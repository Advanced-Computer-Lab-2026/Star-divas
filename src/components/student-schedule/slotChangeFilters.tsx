"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";
import FilterMenu from "@/components/ui/filterMenu";
import { SPACING } from "@/constants";

/** Keep the existing filter UI, with viewport/focus handling scoped to slot-change requests. */
export default function SlotChangeFilters(props: ComponentProps<typeof FilterMenu>) {
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const trigger = root?.querySelector<HTMLButtonElement>("button[aria-controls]");
    const panel = root?.querySelector<HTMLDivElement>('[role="region"][aria-label="Filters"]');
    if (!root || !trigger || !panel) return;
    let wasOpen = !panel.hidden;
    let outsidePointer = false;

    const align = () => {
      if (panel.hidden) return;
      const gutter = Number.parseFloat(SPACING.md);
      const width = panel.getBoundingClientRect().width;
      const naturalLeft = trigger.parentElement!.getBoundingClientRect().right - width;
      const left = Math.max(gutter, Math.min(naturalLeft, window.innerWidth - gutter - width));
      panel.style.translate = `${left - naturalLeft}px 0`;
    };
    const visibility = new MutationObserver(() => {
      if (panel.hidden && wasOpen && !outsidePointer
        && (panel.contains(document.activeElement) || document.activeElement === document.body)) {
        trigger.focus();
      }
      wasOpen = !panel.hidden;
      outsidePointer = false;
      align();
    });
    visibility.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    const sizes = new ResizeObserver(align);
    sizes.observe(panel);
    sizes.observe(document.body);
    const pointer = (event: PointerEvent) => { outsidePointer = !root.contains(event.target as Node); };
    document.addEventListener("pointerdown", pointer, true);
    window.addEventListener("resize", align);
    window.addEventListener("scroll", align, true);
    align();
    return () => {
      visibility.disconnect();
      sizes.disconnect();
      document.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("resize", align);
      window.removeEventListener("scroll", align, true);
    };
  }, []);

  return <div ref={rootRef}><FilterMenu {...props} /></div>;
}
