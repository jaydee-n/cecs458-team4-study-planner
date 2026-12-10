"use client";

import { useState } from "react";
import type { Syllabus } from "@/lib/schemas";

export default function SyllabusUpload({
    onExtracted,
}: {
    onExtracted: (s: Syllabus, file: File) => Promise<void>;
}) {
    const [phase, setPhase] = useState<"idle" | "reading" | "saving">("idle");
    const [error, setError] = useState<string | null>(null);
    const loading = phase !== "idle";

    async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
        const input = e.target;
        const file = input.files?.[0];
        if (!file) return;

        setPhase("reading");
        setError(null);
        try {
            const body = new FormData();
            body.append("file", file);
            const res = await fetch("/api/extract-syllabus", { method: "POST", body });

            const text = await res.text();
            let data: any = null;
            try {
                data = text ? JSON.parse(text) : null;
            } catch {
                // response wasn't JSON
            }

            if (!res.ok) {
                throw new Error(
                    data?.error ??
                    `Server error (${res.status}). Check the terminal running npm run dev.`
                );
            }

            setPhase("saving");
            await onExtracted(data, file);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong.");
        } finally {
            setPhase("idle");
            input.value = "";
        }
    }

    return (
        <div className="flex flex-col gap-2">
            <label
                className={`block rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                    loading
                        ? "cursor-wait bg-gray-200 text-gray-500"
                        : "cursor-pointer border-2 border-dashed border-brand/50 bg-white text-brand hover:border-brand hover:bg-sky"
                }`}
            >
                {loading && (
                    <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-gray-400 border-t-transparent align-[-2px] motion-reduce:animate-none" />
                )}
                {phase === "reading"
                    ? "Reading syllabus..."
                    : phase === "saving"
                        ? "Saving..."
                        : "Upload Documents"}
                <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    disabled={loading}
                    onChange={handleChange}
                />
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
    );
}