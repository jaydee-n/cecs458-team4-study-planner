import { Suspense } from "react";
import Calendar from "@/components/Calendar";
import SignOutButton from "@/components/SignOutButton";

export default function CalendarPage() {
  return (
    <main className="min-h-screen">
      <header className="flex items-center justify-between p-4">
        <h1 className="text-3xl font-bold">My Calendar</h1>
        <SignOutButton />
      </header>
      <Suspense fallback={<div className="p-4">Loading calendar...</div>}>
        <Calendar />
      </Suspense>
    </main>
  );
}