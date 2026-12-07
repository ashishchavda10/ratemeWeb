import type { BoardRank, Creator, Kind, MyProfile, MyStats, VoteEvent } from "./types";
import { MAX_PAY, MAX_POINTS, MIN_PAY, MIN_POINTS, MOCK_AUTO_APPROVE } from "./config";
import { PHOTO_BUCKET, photoUrl, supabase } from "./supabase";

// =============================================================================
// DATA LAYER (Supabase). Everything the screens need from the database goes through
// the functions in this file.
//
// - Profiles live in the `creators` table, photos in the `photos` storage bucket.
// - The swipe deck and leaderboard read the public `creator_scores` view, which never
//   exposes UPI IDs, bank names or verification codes.
// - Row Level Security (supabase/schema.sql) lets a creator read and change only
//   their own row.
// - Fans rate creators 1–10 (support or dislike); each rating is a row in `votes`.
//   The leaderboards add up these points. Paying through the company QR is optional
//   and is not checked by the website.
// =============================================================================

type CreatorRow = {
  id: string; display_name: string; ig_handle: string; photo_path: string;
  payout_upi: string; payout_name: string | null; bio_code: string; status: string;
};
type ScoreRow = {
  id: string; display_name: string; ig_handle: string; photo_path: string;
  support_points: number; dislike_points: number;
  support_paid_paise: number; dislike_paid_paise: number;
};
const HISTORY_MAX = 50;

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

async function myRow(): Promise<CreatorRow | null> {
  const uid = await currentUserId();
  if (!uid) return null;
  const { data, error } = await supabase()
    .from("creators")
    .select("id, display_name, ig_handle, photo_path, payout_upi, payout_name, bio_code, status")
    .eq("user_id", uid)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as CreatorRow | null;
}

/** Approved creators for the swipe deck and leaderboard. */
export async function listCreators(): Promise<Creator[]> {
  const [{ data, error }, mine] = await Promise.all([
    supabase().from("creator_scores").select("id, display_name, ig_handle, photo_path, support_points, dislike_points, support_paid_paise, dislike_paid_paise"),
    myRow().catch(() => null),
  ]);
  if (error) throw new Error(error.message);
  return ((data ?? []) as ScoreRow[]).map((r) => ({
    id: r.id,
    display_name: r.display_name,
    ig_handle: r.ig_handle,
    photo_url: photoUrl(r.photo_path),
    support_points: r.support_points,
    dislike_points: r.dislike_points,
    support_paid_paise: r.support_paid_paise ?? 0,
    dislike_paid_paise: r.dislike_paid_paise ?? 0,
    mine: !!mine && mine.id === r.id,
  }));
}

/** The signed-in creator's own profile, or null if signed out or no profile yet. */
export async function getMyProfile(): Promise<MyProfile | null> {
  const r = await myRow();
  if (!r) return null;

  // All ratings this creator received (RLS: a creator can read only their own).
  const { data, error } = await supabase()
    .from("votes")
    .select("kind, points, paid_paise, created_at")
    .eq("creator_id", r.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const votes = (data ?? []) as { kind: Kind; points: number; paid_paise: number; created_at: string }[];
  const sum = (k: Kind) => votes.filter((v) => v.kind === k).reduce((t, v) => t + v.points, 0);
  const paid = (k: Kind) => votes.filter((v) => v.kind === k).reduce((t, v) => t + (v.paid_paise ?? 0), 0);
  const history: VoteEvent[] = votes.slice(0, HISTORY_MAX).map((v) => ({
    kind: v.kind, points: v.points, paid_paise: v.paid_paise ?? 0, at: new Date(v.created_at).getTime(),
  }));

  return {
    id: r.id,
    display_name: r.display_name,
    ig_handle: r.ig_handle,
    photo_url: photoUrl(r.photo_path),
    support_points: sum("support"),
    dislike_points: sum("dislike"),
    support_paid_paise: paid("support"),
    dislike_paid_paise: paid("dislike"),
    mine: true,
    status: r.status,
    bio_code: r.bio_code,
    payout_upi: r.payout_upi,
    payout_name: r.payout_name ?? "",
    support_count: votes.filter((v) => v.kind === "support").length,
    dislike_count: votes.filter((v) => v.kind === "dislike").length,
    paid_count: votes.filter((v) => (v.paid_paise ?? 0) > 0).length,
    history,
  };
}

function boardRank(list: Creator[], key: "support_points" | "dislike_points"): BoardRank | null {
  const sorted = [...list].sort((a, b) => b[key] - a[key]);
  const i = sorted.findIndex((c) => c.mine);
  if (i < 0) return null;
  return { rank: i + 1, of: sorted.length, ahead: i === 0 ? null : sorted[i - 1][key] - sorted[i][key] + 1 };
}

/** The signed-in creator's position on the support and dislike leaderboards. */
export async function getMyStats(): Promise<MyStats> {
  const list = await listCreators();
  return { support: boardRank(list, "support_points"), dislike: boardRank(list, "dislike_points") };
}

/** Creates the signed-in user's profile. photo_url is a data URL from shrinkToDataUrl. */
export async function createProfile(i: {
  display_name: string; ig_handle: string; photo_url: string; payout_upi: string; payout_name: string; bio_code: string;
}): Promise<{ error?: string }> {
  const sb = supabase();
  const uid = await currentUserId();
  if (!uid) return { error: "Please sign in first." };
  if (await myRow()) return { error: "You already have a profile." };

  // 1. Upload the photo into the user's own folder: photos/<user id>/<time>.jpg
  const blob = await (await fetch(i.photo_url)).blob();
  const path = `${uid}/${Date.now()}.jpg`;
  const up = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (up.error) return { error: "Photo upload failed: " + up.error.message };

  // 2. Save the profile row.
  const { error } = await sb.from("creators").insert({
    user_id: uid,
    display_name: i.display_name,
    ig_handle: i.ig_handle,
    photo_path: path,
    payout_upi: i.payout_upi,
    payout_name: i.payout_name,
    bio_code: i.bio_code,
    status: MOCK_AUTO_APPROVE ? "approved" : "pending",
  });
  if (error) {
    await sb.storage.from(PHOTO_BUCKET).remove([path]); // don't leave an orphan photo
    if (error.code === "23505") return { error: "That Instagram handle is already registered." };
    if (error.code === "23514") return { error: "Please check your details: display name must be 2–30 characters." };
    if (error.code === "42501") return { error: "Not allowed to save. Did you run supabase/schema.sql?" };
    return { error: error.message };
  }
  return {};
}

/** Deletes the signed-in user's profile and photo. */
export async function deleteMyProfile(): Promise<void> {
  const r = await myRow();
  if (!r) return;
  const sb = supabase();
  await sb.storage.from(PHOTO_BUCKET).remove([r.photo_path]);
  const { error } = await sb.from("creators").delete().eq("id", r.id);
  if (error) throw new Error(error.message);
}

// Each browser gets a random id, so one device can report a profile only once (the database
// enforces it). Three reports from different devices hide a profile (a database trigger).
const REPORTER_KEY = "swipe-support:reporter";
function reporterId(): string {
  try {
    let id = localStorage.getItem(REPORTER_KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(REPORTER_KEY, id); }
    return id;
  } catch { return crypto.randomUUID(); }
}

export async function reportCreator(id: string): Promise<{ error?: string }> {
  const { error } = await supabase().from("reports").insert({ creator_id: id, reporter: reporterId() });
  if (!error) return {};
  if (error.code === "23505") return { error: "You already reported this profile." };
  return { error: "Couldn’t send the report. Please try again." };
}

// One rating per creator per device (kept in this browser). The database also limits
// points to 1–10; it can't stop someone clearing their browser and rating again.
const RATED_KEY = "swipe-support:rated";
function ratedIds(): Record<string, Kind> {
  try { return JSON.parse(localStorage.getItem(RATED_KEY) || "{}") || {}; } catch { return {}; }
}
export function alreadyRated(creatorId: string): Kind | null {
  return ratedIds()[creatorId] ?? null;
}

/** Saves a fan's rating: kind = support or dislike, points = 1–10, and optionally the
 *  amount they say they paid through the company QR ("I have paid"). Not verified. */
export async function addVote(creatorId: string, kind: Kind, points: number, paidPaise = 0): Promise<void> {
  const p = Math.round(points);
  if (p < MIN_POINTS || p > MAX_POINTS) throw new Error(`Points must be ${MIN_POINTS}–${MAX_POINTS}`);
  const paid = Math.round(paidPaise);
  if (paid !== 0 && (paid < MIN_PAY * 100 || paid > MAX_PAY * 100)) throw new Error(`Amount must be ₹${MIN_PAY}–₹${MAX_PAY}`);
  if (alreadyRated(creatorId)) throw new Error("You’ve already rated this creator.");
  const { error } = await supabase().from("votes").insert({ creator_id: creatorId, kind, points: p, paid_paise: paid });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") throw new Error("Ratings aren’t set up yet. Run supabase/schema.sql.");
    throw new Error(error.message);
  }
  const r = ratedIds();
  r[creatorId] = kind;
  try { localStorage.setItem(RATED_KEY, JSON.stringify(r)); } catch {}
}
