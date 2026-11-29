import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

interface ModalDialogProps {
  open: boolean;
  titleId: string;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Native <dialog> modal wrapper using top-layer showModal(), focus containment,
 * Esc cancellation guard while busy, and scroll-chained backdrop containment.
 */
export function ModalDialog({
  open,
  titleId,
  onClose,
  busy = false,
  wide = false,
  className,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !open) {
      return;
    }

    if (typeof el.showModal === 'function') {
      if (!el.open) {
        try {
          el.showModal();
        } catch {
          el.setAttribute('open', '');
        }
      }
    } else {
      el.setAttribute('open', '');
    }

    return () => {
      if (el.open) {
        if (typeof el.close === 'function') {
          try {
            el.close();
          } catch {
            el.removeAttribute('open');
          }
        } else {
          el.removeAttribute('open');
        }
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  function handleBackdropClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current && !busy) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={[wide ? 'native-dialog native-dialog--wide' : 'native-dialog', className]
        .filter(Boolean)
        .join(' ')}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          onClose();
        }
      }}
      onClick={handleBackdropClick}
    >
      <div className="native-dialog-body">{children}</div>
    </dialog>
  );
}
