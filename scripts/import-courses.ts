// One-time setup: load public/data/courses.json into the Supabase courses table.
// Existing rows are left alone (the updater owns them after the first import).
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/import-courses.ts
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import { fromCourse } from "../updater/supabaseStore.ts";
import type { Course } from "../updater/types.ts";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const courses: Course[] = JSON.parse(fs.readFileSync("public/data/courses.json", "utf8"));
const { error } = await db.from("courses").upsert(courses.map(fromCourse), { onConflict: "id", ignoreDuplicates: true });
if (error) throw new Error(error.message);
console.log(`Imported ${courses.length} courses (existing rows kept).`);
