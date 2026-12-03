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
        <main className="flex min-h-screen items-center justify-center p-4">
            <form
                onSubmit={submit}
                className="w-full max-w-sm space-y-4 rounded-xl border p-6 text-gray-900"
            >
                <h1 className="text-2xl font-bold">
                    {mode === "login" ? "Log in" : "Create account"}
                </h1>

                <input
                    type="email"
                    required
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2"
                />
                <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (6+ characters)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2"
                />

                {error && <p className="text-sm text-red-600">{error}</p>}
                {info && <p className="text-sm text-green-700">{info}</p>}

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:bg-gray-400"
                >
                    {loading ? "Please wait..." : mode === "login" ? "Log in" : "Sign up"}
                </button>

                <button
                    type="button"
                    className="w-full text-sm text-blue-600 hover:underline"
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