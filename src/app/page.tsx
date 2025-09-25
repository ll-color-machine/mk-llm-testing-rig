import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <main className="flex flex-1 items-center justify-center">
        <h1 className="font-inter text-5xl font-black tracking-tight sm:text-6xl">
          llm testing rig
        </h1>
      </main>
      <footer className="border-t border-border p-6">
        <div className="flex items-center justify-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">
            Feedback
          </span>
          <Link
            href="/feedback/v1"
            className="rounded border-2 border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-all hover:text-foreground hover:bg-muted hover:border-foreground"
          >
            v1
          </Link>
          <Link
            href="/feedback/v2"
            className="rounded border-2 border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-all hover:text-foreground hover:bg-muted hover:border-foreground"
          >
            v2
          </Link>
          <Link
            href="/feedback/v3"
            className="rounded border-2 border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-all hover:text-foreground hover:bg-muted hover:border-foreground"
          >
            v3
          </Link>
        </div>
      </footer>
    </div>
  );
}
