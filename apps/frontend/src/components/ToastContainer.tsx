import type { ReactNode } from "react";
import type { Toast, ToastType } from "../hooks/useToast";
import Button from "./Button";
import { IconAlert, IconCheck, IconClose } from "./Icons";
import "../hooks/useToast.css";

const ICONS: Record<ToastType, ReactNode> = {
  success: <IconCheck size={18} />,
  error: <IconAlert size={18} />,
  warning: <IconAlert size={18} />,
};

export const ToastContainer = ({
  toasts,
  onRemove,
}: {
  toasts: Toast[];
  onRemove: (id: number) => void;
}) => {
  return (
    <div className="toast-container">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.type}`}
          onClick={() => onRemove(toast.id)}
        >
          <span className="toast__icon">{ICONS[toast.type]}</span>
          <span className="toast__message">{toast.message}</span>
          <Button
            variant="ghost-bordeaux"
            size="icon"
            aria-label="Fermer"
            onClick={() => onRemove(toast.id)}
          >
            <IconClose size={16} />
          </Button>
        </div>
      ))}
    </div>
  );
};
