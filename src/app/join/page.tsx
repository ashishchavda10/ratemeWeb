"use client";
import { useEffect, useState } from "react";
import { createProfile, deleteMyProfile, getMyProfile, getMyStats } from "@/lib/db";
import { shrinkToDataUrl } from "@/lib/image";
import { CREATOR_SHARE } from "@/lib/config";
import type { MyProfile, MyStats } from "@/lib/types";
import Dashboard from "@/components/CreatorDashboard";
import Link from "next/link";
import { signOut, useUser } from "@/lib/auth";

const IG_RE = /^[a-z0-9._]{1,30}$/;
const UPI_RE = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/;
const BANK_NAME_RE = /^[a-zA-Z][a-zA-Z .']{1,49}$/;
const share = Math.round(CREATOR_SHARE * 100);


function Toggle({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className={`jn-toggle${checked ? " on" : ""}`}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="jn-switch" aria-hidden="true" />
      <span className="jn-tl">{children}</span>
    </label>
  );
}

export default function Join() {
  const [mine, setMine] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [f, setF] = useState({ name: "", ig: "", upi: "", bank: "", c1: false, c2: false });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [confirmDel, setConfirmDel] = useState(false);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const user = useUser();

  useEffect(() => {
    setCode("verify-" + Math.random().toString(36).slice(2, 8));
  }, []);

  useEffect(() => {
    if (user === undefined) return; // still checking sign-in
    if (!user) { setMine(null); setLoading(false); return; }
    refresh()
      .catch((e) => setLoadErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
    // Stats change when payments come in: reload when the creator comes back to this tab.
    const onFocus = () => { refresh().catch(() => {}); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // Key on "checking" / "signed-out" / user id: `user?.id` alone is undefined both while
    // checking and when signed out, so the page would never leave "Loading…".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user === undefined ? "checking" : user ? user.id : "signed-out"]);

  useEffect(() => {
    if (!file) return setPreview(null);
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const ig = f.ig.trim().replace(/^@/, "").toLowerCase();
  const valid = {
    name: f.name.trim().length >= 2,
    photo: !!file,
    ig: IG_RE.test(ig),
    upi: UPI_RE.test(f.upi.trim()),
    bank: BANK_NAME_RE.test(f.bank.trim()),
    consent: f.c1 && f.c2,
  };
  const steps = Object.keys(valid).length;
  const done = Object.values(valid).filter(Boolean).length;
  const pct = Math.round((done / steps) * 100);
  const ready = done === steps;

  const state = (k: "name" | "ig" | "upi" | "bank") => (!touched[k] ? "" : valid[k] ? " ok" : " bad");
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  function pickFile(fl: File | undefined | null) {
    if (!fl) return;
    if (!fl.type.startsWith("image/")) return setMsg("Please choose an image file.");
    setMsg("");
    setFile(fl);
  }

  async function submit() {
    setTouched({ name: true, ig: true, upi: true, bank: true });
    if (!valid.name || !file || !f.upi.trim() || !f.bank.trim() || !ig) return setMsg("Please fill in every field and add your photo.");
    if (!valid.ig) return setMsg("That doesn’t look like a valid Instagram handle.");
    if (!valid.upi) return setMsg("That doesn’t look like a valid UPI ID (e.g. name@bank).");
    if (!valid.bank) return setMsg("Please enter the account holder name exactly as your bank shows it (letters only).");
    if (!valid.consent) return setMsg("Please confirm both statements.");
    setSaving(true);
    setMsg("");
    try {
      const photo_url = await shrinkToDataUrl(file);
      const r = await createProfile({ display_name: f.name.trim(), ig_handle: ig, photo_url, payout_upi: f.upi.trim(), payout_name: f.bank.trim().replace(/\s+/g, " "), bio_code: code });
      if (r.error) return setMsg(r.error);
      await refresh();
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setMsg(/image|bitmap|decode/i.test(m) || !m ? "Couldn’t read that image. Try another one." : m);
    } finally {
      setSaving(false);
    }
  }

  async function refresh() {
    const [p, s] = await Promise.all([getMyProfile(), getMyStats()]);
    setMine(p);
    setStats(s);
  }

  async function remove() {
    try {
      await deleteMyProfile();
      setMine(null);
      setStats(null);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn’t delete the profile.");
    }
    setConfirmDel(false);
  }

  if (user === undefined || loading) return <p className="empty">Loading…</p>;

  if (!user)
    return (
      <div className="jn">
        <div className="jn-hero">
          <h2>Become a creator ✨</h2>
          <p>Get discovered by fans who swipe right and climb the leaderboard.</p>
          <div className="jn-perks">
            <span>💸 {share}% of fan payments to you</span>
            <span>⭐ Rated 1–10 by fans</span>
            <span>🏆 Support leaderboard</span>
            <span>🗑️ Delete anytime</span>
          </div>
        </div>
        <div className="card jn-signin">
          <span className="jn-icon">🔐</span>
          <h2>Sign in to create or manage your profile</h2>
          <p className="note">
            New here? Sign in to create your profile. Already a creator? Sign in with the <b>same email</b> you used before to see your dashboard.
          </p>
          <Link className="jn-go" href="/login">Sign in with email →</Link>
        </div>
      </div>
    );

  if (loadErr)
    return (
      <div className="card">
        <h2>Couldn’t load your profile</h2>
        <p className="jn-msg">{loadErr}</p>
        <p className="note">If this says a table or relation doesn’t exist, run supabase/schema.sql in the Supabase SQL Editor.</p>
      </div>
    );

  const whoBar = (
    <div className="jn-who">
      <span>Signed in as <b>{user.email}</b></span>
      <button className="ghost" onClick={() => signOut()}>Sign out</button>
    </div>
  );

  if (mine)
    return (
      <div className="jn">
        {whoBar}
        <div className="jn-hero">
          <h2>{mine.status === "approved" ? "🎉 You’re a creator!" : mine.status === "hidden" ? "🚩 Profile hidden" : mine.status === "rejected" ? "❌ Profile not approved" : "⏳ Profile under review"}</h2>
          <p>
            {mine.status === "approved"
              ? "Your profile is in the swipe deck. Share it and climb the leaderboard."
              : mine.status === "hidden"
                ? "Your profile was reported by several people and is hidden while we review it."
                : mine.status === "rejected"
                  ? "Your profile was not approved, so it isn’t in the swipe deck."
                : "We’ll put your profile in the swipe deck once it’s approved."}
          </p>
        </div>
        <div className="jn-profile">
          {mine.photo_url ? <img src={mine.photo_url} alt="" /> : <div className="jn-ph">{mine.display_name.charAt(0)}</div>}
          <div className="jn-pinfo">
            <strong>{mine.display_name}</strong>
            <a href={`https://instagram.com/${encodeURIComponent(mine.ig_handle)}`} target="_blank" rel="noopener noreferrer">@{mine.ig_handle}</a>
            <span className={`jn-status ${mine.status}`}>{mine.status === "approved" ? "● Live" : "● " + mine.status}</span>
          </div>
          <button className="ghost db-refresh" onClick={() => refresh().catch(() => {})} aria-label="Refresh stats">↻ Refresh</button>
        </div>
        <Dashboard mine={mine} stats={stats} />
        <div className="card jn-danger">
          {!confirmDel ? (
            <button className="ghost" onClick={() => setConfirmDel(true)}>Delete my profile and photo</button>
          ) : (
            <div className="jn-confirm">
              <span>Delete permanently? This can’t be undone.</span>
              <button className="jn-del" onClick={remove}>Yes, delete</button>
              <button className="ghost" onClick={() => setConfirmDel(false)}>Cancel</button>
            </div>
          )}
          {msg && <p className="jn-msg">{msg}</p>}
        </div>
      </div>
    );

  return (
    <div className="jn">
      {whoBar}
      <div className="jn-hero">
        <h2>Become a creator ✨</h2>
        <p>Get discovered by fans who swipe right and climb the leaderboard.</p>
        <div className="jn-perks">
          <span>💸 {share}% of fan payments to you</span>
            <span>⭐ Rated 1–10 by fans</span>
          <span>🏆 Support leaderboard</span>
          <span>🗑️ Delete anytime</span>
        </div>
      </div>

      <div className="jn-progress">
        <div className="jn-ptrack"><span style={{ width: `${pct}%` }} /></div>
        <span>{done}/{steps} done</span>
      </div>

      <div className="jn-grid">
        <div className="card jn-form">
          <h2>1. Your photo</h2>
          <label
            htmlFor="ph"
            className={`jn-drop${drag ? " drag" : ""}${preview ? " has" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pickFile(e.dataTransfer.files?.[0]); }}
          >
            {preview ? (
              <>
                <img src={preview} alt="Your photo preview" />
                <span className="jn-change">Change photo</span>
              </>
            ) : (
              <>
                <span className="jn-icon">📸</span>
                <strong>Drop your photo here</strong>
                <span className="note">or click to browse</span>
              </>
            )}
            <input id="ph" type="file" accept="image/*" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>

          <h2>2. About you</h2>
          <div className={`jn-field${state("name")}`}>
            <label htmlFor="nm">Display name <em>{f.name.length}/30</em></label>
            <input id="nm" type="text" maxLength={30} placeholder="Your name" value={f.name} onBlur={blur("name")} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div className={`jn-field${state("ig")}`}>
            <label htmlFor="ig">Instagram handle</label>
            <input id="ig" type="text" placeholder="@yourhandle" maxLength={31} value={f.ig} onBlur={blur("ig")} onChange={(e) => setF({ ...f, ig: e.target.value })} />
            {touched.ig && !valid.ig && <small>Letters, numbers, dots and underscores only.</small>}
          </div>
          <div className={`jn-field${state("upi")}`}>
            <label htmlFor="upi">UPI ID for payouts</label>
            <input id="upi" type="text" placeholder="name@bank" value={f.upi} onBlur={blur("upi")} onChange={(e) => setF({ ...f, upi: e.target.value })} />
            {touched.upi && !valid.upi && <small>Use the format name@bank.</small>}
          </div>
          <div className={`jn-field${state("bank")}`}>
            <label htmlFor="bank">Name on bank account <em>{f.bank.length}/50</em></label>
            <input id="bank" type="text" maxLength={50} placeholder="e.g. RAHUL KUMAR SHARMA" autoComplete="name" value={f.bank} onBlur={blur("bank")} onChange={(e) => setF({ ...f, bank: e.target.value })} />
            {touched.bank && !valid.bank
              ? <small>Letters, spaces and dots only.</small>
              : <span className="jn-hint">🏦 Exactly as your bank shows it when someone pays your UPI ID. Used to confirm payouts reach the right person. Kept private, never shown to fans.</span>}
          </div>

          <h2>3. Verify & confirm</h2>
          <div className="jn-toggles">
            <Toggle id="c1" checked={f.c1} onChange={(v) => setF({ ...f, c1: v })}>I am 18 or older.</Toggle>
            <Toggle id="c2" checked={f.c2} onChange={(v) => setF({ ...f, c2: v })}>This is a photo of me and I consent to it being shown publicly. I can delete my profile at any time.</Toggle>
          </div>

          <div className="jn-money">
            <strong>💸 How you earn</strong>
            <p>When a fan supports (or dislikes) you and pays through the QR, the money is split:</p>
            <div className="jn-split">
              <div><strong>{share}%</strong><span>to you</span></div>
              <div><strong>{100 - share}%</strong><span>company</span></div>
            </div>
            <p className="note">Example: a fan pays ₹100 → <b>₹{share}</b> is yours and ₹{100 - share} goes to the company. Your share is sent to the UPI ID above.</p>
          </div>
          <p className="note">Fans also rate you 1–10 for support or dislike. You appear on both the support and the dislike leaderboard.</p>

          <button className={`jn-submit${ready ? " ready" : ""}`} onClick={submit} disabled={saving}>
            {saving ? "Creating…" : ready ? "🚀 Create my profile" : "Create profile"}
          </button>
          {msg && <p className="jn-msg">{msg}</p>}
          <p className="note">Your photo, name and Instagram handle are public. Your UPI ID and bank name are private to you.</p>
        </div>

        <div className="jn-side">
          <p className="jn-side-t">Live preview</p>
          <div className="jn-card">
            {preview ? <img src={preview} alt="" /> : <div className="jn-ph">{f.name.trim().charAt(0).toUpperCase() || "?"}</div>}
            <div className="cap">
              <strong>{f.name.trim() || "Your name"}</strong>
              <div>@{ig || "yourhandle"}</div>
            </div>
          </div>
          <p className="note" style={{ textAlign: "center" }}>This is how fans will see you.</p>
        </div>
      </div>
    </div>
  );
}
