export const MAX_CONTEXT_CHARS = 6000;

export type Match = {
  docName: string;
  text: string;
  score: number;
};

export type PromptMessage = {
  role: "system" | "user";
  content: string;
};

// Собирает контекст для модели: нумерованные фрагменты с именами документов,
// пока не кончится бюджет символов.
export function buildContext(matches: Match[], maxChars = MAX_CONTEXT_CHARS): string {
  const parts: string[] = [];
  let total = 0;
  for (let index = 0; index < matches.length; index++) {
    const part = `[${index + 1}] (${matches[index].docName}) ${matches[index].text.trim()}`;
    if (total + part.length > maxChars) {
      break;
    }
    parts.push(part);
    total += part.length;
  }
  return parts.join("\n\n");
}

export function buildPromptMessages(question: string, context: string): PromptMessage[] {
  return [
    {
      role: "system",
      content: [
        "Ты помощник, который отвечает на вопросы по загруженным документам пользователя.",
        "Отвечай на русском языке, кратко и по делу.",
        "Опирайся только на контекст ниже; если его недостаточно, так и скажи.",
        "При ответе указывай источники в виде [1], [2] по номерам фрагментов.",
        "Не выдумывай факты, которых нет в контексте.",
      ].join(" "),
    },
    {
      role: "user",
      content: [
        context ? `Контекст:\n${context}` : "Контекст пуст: по запросу ничего не найдено.",
        "",
        `Вопрос: ${question.trim()}`,
      ].join("\n"),
    },
  ];
}
