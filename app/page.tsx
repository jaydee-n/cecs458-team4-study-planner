import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gradient-to-br from-sky via-lilac/60 to-rose/50 p-8 text-center">
      <h1 className="text-5xl font-bold text-ink">AI Study Planner</h1>
      <p className="max-w-md text-lg text-ink/70">
        Upload your syllabus. Get a study plan.
      </p>
      <Link
        href="/calendar"
        className="rounded-xl bg-brand px-7 py-3 font-semibold text-white shadow-sm transition hover:bg-brand-dark"
      >
        Get Started
      </Link>
    </main>
  );
}