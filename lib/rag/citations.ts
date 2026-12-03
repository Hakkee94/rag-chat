// Remark-плагин для react-markdown: превращает ссылки на источники вида [1]
// в тексте ответа в отдельные узлы-«метки», чтобы интерфейс сделал их
// кликабельными. Работает только с текстовыми узлами — код (arr[1]) и
// настоящие ссылки ([текст](url)) не затрагиваются.

export type MdNode = {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
};

export type CitationNode = MdNode & {
  type: "link";
  url: string;
  children: [MdNode & {type: "text"}];
};

/** Префикс адреса, по которому компонент ссылок узнаёт метку источника. */
export const CITATION_URL_PREFIX = "citation:";

// Группа захватывает только номер: split вернёт [..., "1", ...].
const CITATION = /\[(\d{1,2})\]/g;

export function remarkCitations() {
  return (tree: MdNode) => {
    transformChildren(tree);
  };
}

function transformChildren(node: MdNode): void {
  if (!node.children) {
    return;
  }
  // Внутри ссылок и определений сносок разметку [n] трогать нельзя.
  if (node.type === "link" || node.type === "linkReference" || node.type === "definition") {
    return;
  }

  const next: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string" && child.value.includes("[")) {
      next.push(...splitCitations(child.value));
      continue;
    }
    transformChildren(child);
    next.push(child);
  }
  node.children = next;
}

function splitCitations(value: string): MdNode[] {
  // Из-за группы в скобках split чередует текст и содержимое скобок:
  // ["ответ ", "[1]", " и ", "[2]"].
  const parts = value.split(CITATION);
  if (parts.length === 1) {
    return [{type: "text", value}];
  }
  const nodes: MdNode[] = [];
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (!part) {
      continue;
    }
    if (index % 2 === 1) {
      const citation: CitationNode = {
        type: "link",
        url: `${CITATION_URL_PREFIX}${part}`,
        children: [{type: "text", value: `[${part}]`}],
      };
      nodes.push(citation);
    } else {
      nodes.push({type: "text", value: part});
    }
  }
  return nodes;
}
