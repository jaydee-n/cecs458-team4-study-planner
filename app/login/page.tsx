"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
    const router = useRouter();
    const [mode, setMode] = useState<"login" | "signup">("login");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setInfo(null);

        const supabase = createClient();
        const { data, error } =
            mode === "login"
                ? await supabase.auth.signInWithPassword({ email, password })
                : await supabase.auth.signUp({ email, password });

        setLoading(false);
        if (error) {
            setError(error.message);
            return;
        }
        if (mode === "signup" && !data.session) {
            setInfo("Check your email to confirm your account, then log in.");
            return;
        }
        router.push("/calendar");
        router.refresh();
    }

    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-gradient-to-br from-sky via-lilac/60 to-rose/50 p-4">
            <h1 className="text-4xl font-bold text-ink">AI Study Planner</h1>
            <form
                onSubmit={submit}
                className="w-full max-w-sm space-y-4 rounded-2xl border border-mist/50 bg-white p-8 text-ink shadow-lg shadow-brand/10"
            >
                <h2 className="text-2xl font-bold">
                    {mode === "login" ? "Log in" : "Create account"}
                </h2>
                <input
                    type="email"
                    required
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-mist px-3.5 py-2.5 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
                <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (6+ characters)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-mist px-3.5 py-2.5 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
                />

                {error && <p className="text-sm text-red-600">{error}</p>}
                {info && <p className="text-sm text-green-700">{info}</p>}

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-brand px-4 py-2.5 font-semibold text-white shadow-sm transition hover:bg-brand-dark disabled:cursor-wait disabled:bg-gray-300"
                >
                    {loading ? "Please wait..." : mode === "login" ? "Log in" : "Sign up"}
                </button>

                <button
                    type="button"
                    className="w-full text-sm font-medium text-brand hover:underline"
                    onClick={() => setMode(mode === "login" ? "signup" : "login")}
                >
                    {mode === "login"
                        ? "Need an account? Sign up"
                        : "Already have an account? Log in"}
                </button>
            </form>
        </main>
    );
}