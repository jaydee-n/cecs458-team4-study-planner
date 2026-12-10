"use client";

import { useEffect, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import themePlugin from "@fullcalendar/react/themes/classic";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import interactionPlugin from "@fullcalendar/react/interaction";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";

import SyllabusUpload from "./SyllabusUpload";
import PreferencesQuiz from "./PreferencesQuiz";
import type { Syllabus } from "@/lib/schemas";
import {
    TIME_RANGES,
    formatHour,
    type StudyPreferences,
} from "@/lib/preferences";
import {
    buildSchedule,
    fallbackTopics,
    splitTopics,
    type PlanTopic,
} from "@/lib/scheduler";
import {
    deleteDocument,
    getDocumentUrl,
    loadAll,
    loadProfile,
    replaceStudySessions,
    saveProfile,
    saveSyllabus,
    type EventRow,
} from "@/lib/db";

type StudyEvent = {
    id: string;
    fileId: string;
    course: string;
    title: string;
    type: string;
    date: string;
    topics: string[];
    weight?: string | null;
    // Only set on generated study sessions:
    startHour?: number;
    endHour?: number;
    forEventId?: string;
    note?: string;
};

type UploadedFile = {
    id: string;
    name: string;
    course: string;
    storagePath: string;
};

const COLORS: Record<string, string> = {
    exam: "#dc2626",
    quiz: "#ea580c",
    assignment: "#d97706",
    project: "#7c3aed",
    study: "#2563eb",
    other: "#6b7280",
};

const LABELS: Record<string, string> = {
    exam: "Exam",
    quiz: "Quiz",
    assignment: "Assignment",
    project: "Project",
    study: "Study session",
    other: "Other",
};

const STUDY_PLAN_TYPES = ["exam", "quiz"];

const pad = (n: number) => String(n).padStart(2, "0");

function timeText(e: StudyEvent) {
    if (e.startHour === undefined || e.endHour === undefined) return "";
    return `${formatHour(e.startHour)} – ${formatHour(e.endHour)}`;
}

function rowToEvent(r: EventRow): StudyEvent {
    return {
        id: r.id,
        fileId: r.document_id ?? "",
        course: r.course,
        title: r.title,
        type: r.type,
        date: r.date,
        topics: r.topics ?? [],
        weight: r.weight,
        startHour: r.start_hour ?? undefined,
        endHour: r.end_hour ?? undefined,
        forEventId: r.for_event_id ?? undefined,
        note: r.note ?? undefined,
    };
}

function errorText(err: unknown) {
    return err instanceof Error ? err.message : "unknown error";
}

export default function Calendar() {
    const [mounted, setMounted] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [dbError, setDbError] = useState<string | null>(null);
    const [events, setEvents] = useState<StudyEvent[]>([]);
    const [files, setFiles] = useState<UploadedFile[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [hovered, setHovered] = useState<{
        id: string;
        x: number;
        y: number;
    } | null>(null);
    const [prefs, setPrefs] = useState<StudyPreferences | null>(null);
    const [showQuiz, setShowQuiz] = useState(false);
    const [planning, setPlanning] = useState(false);
    const [planMessage, setPlanMessage] = useState<string | null>(null);
    const [viewing, setViewing] = useState<{ name: string; url: string } | null>(
        null
    );
    const [openingId, setOpeningId] = useState<string | null>(null);

    const selected = events.find((e) => e.id === selectedId) ?? null;
    const hoveredEvent = events.find((e) => e.id === hovered?.id) ?? null;
    const hasPlan =
        selected !== null && events.some((e) => e.forEventId === selected.id);

    // FullCalendar reads the current time, so only render it in the browser.
    // Also load this user's saved documents, events, and study preferences.
    useEffect(() => {
        setMounted(true);
        let cancelled = false;

        (async () => {
            try {
                const [data, profile] = await Promise.all([loadAll(), loadProfile()]);
                if (cancelled) return;
                setFiles(
                    data.documents.map((d) => ({
                        id: d.id,
                        name: d.file_name,
                        course: d.course_name ?? "",
                        storagePath: d.storage_path,
                    }))
                );
                setEvents(data.events.map(rowToEvent));
                setPrefs(profile);
                setShowQuiz(!profile); // first time only
            } catch (err) {
                if (!cancelled) {
                    setDbError(`Couldn't load your saved data: ${errorText(err)}`);
                }
            } finally {
                if (!cancelled) setLoaded(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    // Close popups with the Escape key.
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (e.key === "Escape") {
                setSelectedId(null);
                setViewing(null);
            }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    async function handleQuizComplete(p: StudyPreferences) {
        setPrefs(p);
        setShowQuiz(false);
        try {
            await saveProfile(p);
            setDbError(null);
        } catch (err) {
            setDbError(
                `Couldn't save your preferences to your account: ${errorText(err)}`
            );
        }
    }

    // Called by the upload button after the AI has read the PDF.
    async function handleExtracted(s: Syllabus, file: File) {
        const { doc, events: rows } = await saveSyllabus(file, s);
        setFiles((prev) => [
            ...prev,
            {
                id: doc.id,
                name: doc.file_name,
                course: doc.course_name ?? s.courseName,
                storagePath: doc.storage_path,
            },
        ]);
        setEvents((prev) => [...prev, ...rows.map(rowToEvent)]);
    }

    async function viewFile(f: UploadedFile) {
        setDbError(null);
        setOpeningId(f.id);
        try {
            const url = await getDocumentUrl(f.storagePath);
            setViewing({ name: f.name, url });
        } catch (err) {
            setDbError(`Couldn't open that file: ${errorText(err)}`);
        } finally {
            setOpeningId(null);
        }
    }

    async function removeFile(f: UploadedFile) {
        setDbError(null);
        try {
            await deleteDocument(f.id, f.storagePath);
            setFiles((prev) => prev.filter((x) => x.id !== f.id));
            // Events and study sessions for this file are deleted in the database too.
            setEvents((prev) => prev.filter((e) => e.fileId !== f.id));
            setHovered(null);
        } catch (err) {
            setDbError(`Couldn't remove that file: ${errorText(err)}`);
        }
    }

    async function handleBuildPlan(ev: StudyEvent) {
        if (!prefs) {
            setSelectedId(null);
            setShowQuiz(true);
            return;
        }

        setPlanning(true);
        setPlanMessage(null);

        try {
            // Make sure every topic is its own item, even for older events.
            const topicList = splitTopics(ev.topics);

            // Ask the AI for a focus tip per topic; fall back to plain topics.
            let topics: PlanTopic[] = fallbackTopics(topicList, ev.title);
            try {
                const res = await fetch("/api/build-plan", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        course: ev.course,
                        title: ev.title,
                        type: ev.type,
                        date: ev.date,
                        topics: topicList,
                        weight: ev.weight ?? null,
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data.topics) && data.topics.length > 0) {
                        topics = data.topics;
                    }
                }
            } catch {
                // keep the fallback topics
            }

            const sessions = buildSchedule({
                examDate: ev.date,
                type: ev.type,
                topics,
                prefs,
            });

            if (sessions.length === 0) {
                setPlanMessage(
                    "No study time is available before this date. Try editing your study preferences to add more timeframes."
                );
                return;
            }

            // Save the sessions, replacing any earlier plan for this event.
            const saved = await replaceStudySessions(
                ev.id,
                ev.fileId || null,
                ev.course,
                sessions.map((s) => ({
                    title: s.isReview
                        ? `Final review: ${ev.title}`
                        : `Study: ${s.topics.join(", ")}`,
                    date: s.date,
                    topics: s.topics,
                    start: s.start,
                    end: s.end,
                    note: s.note,
                }))
            );

            setEvents((prev) => [
                ...prev.filter((e) => e.forEventId !== ev.id),
                ...saved.map(rowToEvent),
            ]);
            setSelectedId(null);
        } catch (err) {
            setPlanMessage(`Couldn't save the study plan: ${errorText(err)}`);
        } finally {
            setPlanning(false);
        }
    }

    const calendarEvents = events.map((e) => {
        const base = {
            id: e.id,
            title: e.type === "study" ? e.title : `${e.course}: ${e.title}`,
            color: COLORS[e.type] ?? COLORS.other,
        };
        if (e.startHour !== undefined && e.endHour !== undefined) {
            return {
                ...base,
                allDay: false,
                start: `${e.date}T${pad(e.startHour)}:00:00`,
                end:
                    e.endHour >= 24
                        ? `${e.date}T23:59:00`
                        : `${e.date}T${pad(e.endHour)}:00:00`,
            };
        }
        return { ...base, allDay: true, start: e.date };
    });

    return (
        <div className="w-full p-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
                {/* Calendar (3/4) */}
                <div className="min-w-0 lg:col-span-3">
                    {/* Legend */}
                    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2">
                        {Object.keys(COLORS).map((type) => (
                            <div
                                key={type}
                                className="flex items-center gap-2 text-sm text-ink/80"
                            >
                                <span
                                    className="inline-block h-3 w-3 rounded-sm"
                                    style={{ backgroundColor: COLORS[type] }}
                                />
                                {LABELS[type]}
                            </div>
                        ))}
                    </div>
                    <div className="rounded-2xl border border-mist/50 bg-white p-4 shadow-sm">
                        {mounted ? (
                            <FullCalendar
                                colorScheme="light"
                                buttonClass="rounded-xl! px-4! font-semibold!"
                                buttonGroupClass="gap-1"
                                plugins={[
                                    themePlugin,
                                    dayGridPlugin,
                                    timeGridPlugin,
                                    interactionPlugin,
                                ]}
                                initialView="dayGridMonth"
                                headerToolbar={{
                                    left: "prev,next today",
                                    center: "title",
                                    right: "dayGridMonth,timeGridWeek",
                                }}
                                events={calendarEvents}
                                height={700}
                                slotDuration="01:00:00"
                                slotMinTime="06:00:00"
                                slotMaxTime="24:00:00"
                                nowIndicator
                                eventClick={(info) => {
                                    setPlanMessage(null);
                                    setSelectedId(info.event.id);
                                }}
                                eventMouseEnter={(info) => {
                                    info.el.style.cursor = "pointer";
                                    info.el.style.filter = "brightness(1.15)";
                                    setHovered({
                                        id: info.event.id,
                                        x: info.jsEvent.clientX,
                                        y: info.jsEvent.clientY,
                                    });
                                }}
                                eventMouseLeave={(info) => {
                                    info.el.style.filter = "";
                                    setHovered(null);
                                }}
                            />
                        ) : (
                            <div className="h-[700px]" />
                        )}
                    </div>
                </div>

                {/* Uploaded files sidebar (1/4) */}
                <aside className="rounded-2xl border border-mist/50 bg-white p-4 text-ink shadow-sm lg:col-span-1">
                    <p className="mb-3 font-semibold">Uploaded files</p>

                    <div className="mb-4">
                        <SyllabusUpload onExtracted={handleExtracted} />
                    </div>

                    {dbError && <p className="mb-3 text-sm text-red-600">{dbError}</p>}

                    {!loaded ? (
                        <p className="text-sm text-gray-500">Loading your files...</p>
                    ) : files.length === 0 ? (
                        <p className="text-sm text-gray-500">
                            No files yet. Upload a syllabus to get started.
                        </p>
                    ) : (
                        <ul className="space-y-3">
                            {files.map((f) => {
                                const count = events.filter(
                                    (e) => e.fileId === f.id && e.type !== "study"
                                ).length;
                                return (
                                    <li key={f.id} className="rounded-xl bg-sky p-3">
                                        <p className="break-words text-sm font-medium">{f.name}</p>
                                        <p className="text-xs text-gray-600">{f.course}</p>
                                        <p className="text-xs text-gray-600">
                                            {count} event{count === 1 ? "" : "s"} found
                                        </p>
                                        <div className="mt-2 flex gap-4">
                                            <button
                                                className="text-xs text-brand-dark hover:underline disabled:text-gray-400"
                                                disabled={openingId === f.id}
                                                onClick={() => viewFile(f)}
                                            >
                                                {openingId === f.id ? "Opening..." : "View"}
                                            </button>
                                            <button
                                                className="text-xs text-red-600 hover:underline"
                                                onClick={() => removeFile(f)}
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}

                    {/* Study preferences summary */}
                    {prefs && (
                        <div className="mt-5 rounded-xl bg-rose/40 p-3">
                            <p className="text-sm font-medium">Study preferences</p>
                            <p className="text-xs text-ink">
                                {prefs.hoursPerDay} {prefs.hoursPerDay === 1 ? "hour" : "hours"}{" "}
                                per day · {TIME_RANGES[prefs.timeOfDay].label}
                            </p>
                            <button
                                className="mt-2 text-xs text-brand hover:underline"
                                onClick={() => setShowQuiz(true)}
                            >
                                Edit
                            </button>
                        </div>
                    )}
                </aside>
            </div>

            {/* Hover tooltip */}
            {hoveredEvent && hovered && !selected && (
                <div
                    className="pointer-events-none fixed z-40 max-w-xs rounded-xl border border-mist/60 bg-white px-3 py-2 text-xs text-ink shadow-lg shadow-brand/10"
                    style={{ left: hovered.x + 12, top: hovered.y + 12 }}
                >
                    <p className="font-semibold">{hoveredEvent.title}</p>
                    <p className="text-ink/70">
                        {hoveredEvent.course} ·{" "}
                        {LABELS[hoveredEvent.type] ?? hoveredEvent.type}
                    </p>
                    <p className="text-ink/70">
                        {hoveredEvent.date}
                        {timeText(hoveredEvent) ? ` · ${timeText(hoveredEvent)}` : ""}
                        {hoveredEvent.weight ? ` · ${hoveredEvent.weight}` : ""}
                    </p>
                    {hoveredEvent.topics.length > 0 && (
                        <p className="mt-1 text-ink/60">
                            {hoveredEvent.topics.length} topic
                            {hoveredEvent.topics.length === 1 ? "" : "s"} · click for details
                        </p>
                    )}
                </div>
            )}

            {/* Event details popup */}
            {selected && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                    style={{ animation: "fadeIn 150ms ease-out" }}
                    onClick={() => setSelectedId(null)}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="w-full max-w-md space-y-4 rounded-2xl border border-mist/50 bg-white p-6 text-ink shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-lg font-semibold">{selected.title}</p>
                                <p className="text-sm text-ink/70">
                                    {selected.course} ·{" "}
                                    {LABELS[selected.type] ?? selected.type} · {selected.date}
                                    {timeText(selected) ? ` · ${timeText(selected)}` : ""}
                                    {selected.weight ? ` · ${selected.weight}` : ""}
                                </p>
                            </div>
                            <button
                                aria-label="Close"
                                className="rounded p-1 text-ink/60 hover:bg-sky"
                                onClick={() => setSelectedId(null)}
                            >
                                ✕
                            </button>
                        </div>

                        {selected.topics.length > 0 && (
                            <div>
                                <p className="text-sm font-medium">
                                    {selected.type === "study" ? "Topics to study" : "Likely topics"}
                                </p>
                                <ul className="list-disc pl-5 text-sm text-ink/80">
                                    {selected.topics.map((t, i) => (
                                        <li key={i}>{t}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {selected.note && (
                            <div>
                                <p className="text-sm font-medium">Focus</p>
                                <p className="text-sm text-ink/80">{selected.note}</p>
                            </div>
                        )}

                        {STUDY_PLAN_TYPES.includes(selected.type) && (
                            <div className="space-y-2">
                                <button
                                    className="w-full rounded-xl bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:bg-gray-400"
                                    disabled={planning}
                                    onClick={() => handleBuildPlan(selected)}
                                >
                                    {planning
                                        ? "Building plan..."
                                        : hasPlan
                                            ? "Rebuild Study Plan"
                                            : "Build Study Plan"}
                                </button>
                                {planMessage && (
                                    <p className="text-sm text-red-600">{planMessage}</p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Document viewer */}
            {viewing && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                    style={{ animation: "fadeIn 150ms ease-out" }}
                    onClick={() => setViewing(null)}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white text-ink shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-4 border-b border-mist/50 px-4 py-3">
                            <p className="min-w-0 truncate font-semibold">{viewing.name}</p>
                            <div className="flex shrink-0 items-center gap-3">
                                <a
                                    href={viewing.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sm text-brand hover:underline"
                                >
                                    Open in new tab
                                </a>
                                <button
                                    aria-label="Close"
                                    className="rounded p-1 text-ink/60 hover:bg-sky"
                                    onClick={() => setViewing(null)}
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                        <iframe
                            src={viewing.url}
                            title={viewing.name}
                            className="w-full flex-1"
                        />
                    </div>
                </div>
            )}

            {/* Study preferences quiz */}
            {showQuiz && (
                <PreferencesQuiz
                    initial={prefs}
                    onComplete={handleQuizComplete}
                    onDismiss={prefs ? () => setShowQuiz(false) : undefined}
                />
            )}
        </div>
    );
}