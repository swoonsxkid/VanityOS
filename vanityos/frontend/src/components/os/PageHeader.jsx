export const PageHeader = ({ eyebrow, title, children, right }) => (
  <header className="flex flex-wrap items-end justify-between gap-6 pb-2 fade-up">
    <div className="max-w-2xl">
      {eyebrow && <p className="mono mb-3 text-[11px] uppercase tracking-[0.25em] text-[var(--os-accent)]">{eyebrow}</p>}
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      {children && <p className="mt-3 text-sm leading-relaxed text-[var(--os-dim)] sm:text-base">{children}</p>}
    </div>
    {right}
  </header>
);
