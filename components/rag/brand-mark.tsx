// Та же картинка, что в app/icon.svg, — знак приложения в интерфейсе.
export function BrandMark({className = ""}: {className?: string}) {
  return (
    <span className={`brand-mark ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M22.5 16H43.5A4.5 4.5 0 0 1 48 20.5V37.5A4.5 4.5 0 0 1 43.5 42H31L20.4 51.2C19.5 52 18 51.4 18 50.2V20.5A4.5 4.5 0 0 1 22.5 16Z"
          fill="currentColor"
        />
        <path
          d="M24.5 25H39.5M24.5 31H33.5"
          stroke="#6366f1"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
