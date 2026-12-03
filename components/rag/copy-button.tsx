"use client";

import {memo, useCallback, useState} from "react";
import {Check, Copy} from "lucide-react";

type CopyButtonProps = {
  /** Возвращает текст для копирования. */
  getText: () => string;
  label: string;
  /** Показывать подпись рядом со значком. */
  withLabel?: boolean;
  className?: string;
};

// Кнопка «Копировать» с подтверждением: на пару секунд меняет значок на галочку.
export const CopyButton = memo(function CopyButton({
  getText,
  label,
  withLabel,
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // буфер обмена недоступен (например, без HTTPS) — молча оставляем как есть
    }
  }, [getText]);

  return (
    <button
      type="button"
      className={
        className ?? (withLabel ? "btn btn-secondary h-8 px-2.5 text-xs" : "icon-btn")
      }
      aria-label={copied ? "Скопировано" : label}
      title={copied ? "Скопировано" : label}
      onClick={copy}
    >
      {copied ? <Check size={15} /> : <Copy size={15} />}
      {withLabel && <span>{copied ? "Скопировано" : label}</span>}
    </button>
  );
});
