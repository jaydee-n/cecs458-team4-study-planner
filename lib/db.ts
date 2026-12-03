import { createClient } from "@/lib/supabase/client";
import type { Syllabus } from "@/lib/schemas";
import type { StudyPreferences, TimeOfDay } from "@/lib/preferences";
import { splitTopics } from "@/lib/scheduler";

export type DocumentRow = {
    id: string;
    file_name: string;
    storage_path: string;
    course_name: string | null;
    created_at: string;
};

export type EventRow = {
    id: string;
    document_id: string | null;
    for_event_id: string | null;
    course: string;
    title: string;
    type: string;
    date: string; // YYYY-MM-DD
    topics: string[];
    weight: string | null;
    start_hour: number | null;
    end_hour: number | null;
    note: string | null;
};

// Supabase errors are plain objects, so turn them into real Errors.
function fail(error: { message: string }): never {
    throw new Error(error.message);
}

async function requireUser() {
    const supabase = createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Please log in first.");
    return { supabase, user };
}

// Uploads the PDF to storage, then saves the document row and its events.
export async function saveSyllabus(file: File, s: Syllabus) {
    const { supabase, user } = await requireUser();

    const safeName = file.name.replace(/[^\w.\-]/g, "_");
    const path = `${user.id}/${Date.now()}-${safeName}`;

    const upload = await supabase.storage
        .from("syllabi")
        .upload(path, file, { contentType: "application/pdf" });
    if (upload.error) fail(upload.error);

    const docRes = await supabase
        .from("documents")
        .insert({
            file_name: file.name,
            storage_path: path,
            course_name: s.courseName,
        })
        .select()
        .single();
    if (docRes.error) {
        await supabase.storage.from("syllabi").remove([path]);
        fail(docRes.error);
    }
    const doc = docRes.data as DocumentRow;

    const rows = s.events.map((e) => ({
        document_id: doc.id,
        course: s.courseName,
        title: e.title,
        type: e.type,
        date: e.date,
        topics: splitTopics(e.topics),
        weight: e.weight ?? null,
    }));
    if (rows.length === 0) return { doc, events: [] as EventRow[] };

    const evRes = await supabase.from("events").insert(rows).select();
    if (evRes.error) {
        await supabase.from("documents").delete().eq("id", doc.id);
        await supabase.storage.from("syllabi").remove([path]);
        fail(evRes.error);
    }
    return { doc, events: evRes.data as EventRow[] };
}

// Everything this user has saved.
export async function loadAll() {
    const supabase = createClient();
    const [docs, events] = await Promise.all([
        supabase.from("documents").select("*").order("created_at"),
        supabase.from("events").select("*").order("date"),
    ]);
    if (docs.error) fail(docs.error);
    if (events.error) fail(events.error);
    return {
        documents: docs.data as DocumentRow[],
        events: events.data as EventRow[],
    };
}

// Deletes the PDF and the document row; its events and study sessions cascade.
export async function deleteDocument(id: string, storagePath: string) {
    const supabase = createClient();
    await supabase.storage.from("syllabi").remove([storagePath]);
    const { error } = await supabase.from("documents").delete().eq("id", id);
    if (error) fail(error);
}

// Replaces the study sessions for one exam or quiz.
export async function replaceStudySessions(
    parentId: string,
    documentId: string | null,
    course: string,
    sessions: {
        title: string;
        date: string;
        topics: string[];
        start: number;
        end: number;
        note?: string;
    }[]
) {
    const supabase = createClient();

    const del = await supabase.from("events").delete().eq("for_event_id", parentId);
    if (del.error) fail(del.error);
    if (sessions.length === 0) return [] as EventRow[];

    const rows = sessions.map((s) => ({
        document_id: documentId,
        for_event_id: parentId,
        course,
        title: s.title,
        type: "study",
        date: s.date,
        topics: s.topics,
        start_hour: s.start,
        end_hour: s.end,
        note: s.note ?? null,
    }));

    const ins = await supabase.from("events").insert(rows).select();
    if (ins.error) fail(ins.error);
    return ins.data as EventRow[];
}

export async function loadProfile(): Promise<StudyPreferences | null> {
    const supabase = createClient();
    const res = await supabase
        .from("profiles")
        .select("hours_per_day, time_of_day, availability")
        .maybeSingle();
    if (res.error) fail(res.error);

    const p = res.data;
    if (!p || p.hours_per_day == null || !p.time_of_day || !p.availability) {
        return null;
    }
    return {
        hoursPerDay: p.hours_per_day,
        timeOfDay: p.time_of_day as TimeOfDay,
        availability: p.availability as StudyPreferences["availability"],
    };
}

export async function saveProfile(prefs: StudyPreferences) {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("profiles").upsert(
        {
            user_id: user.id,
            hours_per_day: prefs.hoursPerDay,
            time_of_day: prefs.timeOfDay,
            availability: prefs.availability,
            updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
    );
    if (error) fail(error);
}

// A temporary link to view one of this user's PDFs (expires after an hour).
export async function getDocumentUrl(storagePath: string) {
  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from("syllabi")
    .createSignedUrl(storagePath, 3600);
  if (error) fail(error);
  return data.signedUrl;
}