"use client";

import {memo, useMemo} from "react";
import ReactMarkdown, {
  defaultUrlTransform,
  type Components,
  type UrlTransform,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import {CITATION_URL_PREFIX, remarkCitations} from "@/lib/rag/citations";
import {CopyButton} from "./copy-button";

// react-markdown по умолчанию вырезает незнакомые протоколы из ссылок —
// наши служебные citation: пропускаем, остальное проходит обычную очистку.
const urlTransform: UrlTransform = (url) =>
  url.startsWith(CITATION_URL_PREFIX) ? url : defaultUrlTransform(url);

type MarkdownProps = {
  text: string;
  /** Клик по метке источника [n] в тексте. */
  onCitation?: (index: number) => void;
};

// Собирает текст дерева hast — нужен, чтобы скопировать содержимое блока кода.
function nodeText(node: unknown): string {
  const candidate = node as {type?: string; value?: unknown; children?: unknown[]} | null;
  if (!candidate) {
    return "";
  }
  if (candidate.type === "text" && typeof candidate.value === "string") {
    return candidate.value;
  }
  return (candidate.children ?? []).map(nodeText).join("");
}

function languageOf(node: unknown): string {
  const code = (node as {children?: unknown[]} | null)?.children?.[0] as
    | {properties?: {className?: unknown}}
    | undefined;
  const classes = Array.isArray(code?.properties?.className) ? code.properties.className : [];
  const language = classes.find(
    (name): name is string => typeof name === "string" && name.startsWith("language-"),
  );
  return language ? language.slice("language-".length) : "";
}

// Ответ модели как Markdown: списки, таблицы, код — и метки источников [n].
// memo не даёт заново разбирать уже готовые сообщения, пока дописывается новое.
export const Markdown = memo(function Markdown({text, onCitation}: MarkdownProps) {
  const components = useMemo<Components>(
    () => ({
      a({href, children, ...props}) {
        if (href?.startsWith(CITATION_URL_PREFIX)) {
          const index = Number(href.slice(CITATION_URL_PREFIX.length));
          return (
            <button
              type="button"
              className="citation"
              aria-label={`Показать источник ${index}`}
              onClick={() => onCitation?.(index)}
            >
              [{index}]
            </button>
          );
        }
        if (!href) {
          return <span {...props}>{children}</span>;
        }
        const external = /^https?:\/\//i.test(href);
        return (
          <a
            href={href}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            {...props}
          >
            {children}
          </a>
        );
      },
      pre({node, children}) {
        return (
          <div className="code-block">
            <div className="code-block-head">
              <span>{languageOf(node) || "код"}</span>
              <CopyButton
                getText={() => nodeText(node).replace(/\n$/, "")}
                label="Копировать код"
              />
            </div>
            <pre>{children}</pre>
          </div>
        );
      },
      table({children}) {
        return (
          <div className="table-wrap">
            <table>{children}</table>
          </div>
        );
      },
    }),
    [onCitation],
  );

  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkCitations]}
        components={components}
        urlTransform={urlTransform}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
