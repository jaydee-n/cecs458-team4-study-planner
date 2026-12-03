"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function SignOutButton() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);

    async function signOut() {
        setLoading(true);
        await createClient().auth.signOut();
        router.push("/login");
        router.refresh();
    }

    return (
        <button
            onClick={signOut}
            disabled={loading}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-50"
        >
            {loading ? "Signing out..." : "Sign out"}
        </button>
    );
}