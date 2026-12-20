import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: "left" | "right" | "bottom";
  children: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  side = "right",
  children,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const positionClass =
    side === "left"
      ? "inset-y-0 left-0 w-[280px] max-w-[90vw] border-r"
      : side === "bottom"
        ? "inset-x-0 bottom-0 h-[60vh] max-h-[520px] border-t"
        : "inset-y-0 right-0 w-[400px] max-w-[94vw] border-l";

  const initialOffset =
    side === "left" ? { x: -24, opacity: 0 } : side === "bottom" ? { y: 24, opacity: 0 } : { x: 24, opacity: 0 };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.button
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 cursor-default bg-black/55"
          />
          <motion.aside
            initial={initialOffset}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={initialOffset}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={`fixed z-10 flex flex-col border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-[var(--shadow-platform)] ${positionClass}`}
          >
            <header className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
