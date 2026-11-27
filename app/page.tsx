export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 bg-zinc-50 px-6 text-center font-sans dark:bg-black">
      <h1 className="max-w-xl text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        RAG Chat — ответы по вашим документам
      </h1>
      <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
        Загрузите документы, и чат будет отвечать по их содержанию со ссылками на
        источники: эмбеддинги, векторный поиск, ответы модели со стримингом.
      </p>
      <p className="text-sm text-zinc-500 dark:text-zinc-500">
        Проект в разработке. Текущий этап:{" "}
        <a
          className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-50"
          href="https://github.com/Hakkee94/rag-chat#статус"
        >
          roadmap в README
        </a>
        .
      </p>
    </div>
  );
}
