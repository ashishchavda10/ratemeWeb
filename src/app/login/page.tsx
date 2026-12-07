"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendLoginEmail, useUser, verifyLoginCode } from "@/lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Login() {
  const user = useUser();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "sent">("email");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [cooldown, setCooldown] = useState(0);

  // Already signed in (or just clicked the email link): go to the creator page.
  useEffect(() => {
    if (user) router.replace("/join");
  }, [user, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send() {
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) return setMsg("Please enter a valid email address.");
    setBusy(true);
    setMsg("");
    const r = await sendLoginEmail(e);
    setBusy(false);
    if (r.error) return setMsg(r.error);
    setStep("sent");
    setCooldown(60);
  }

  async function verify() {
    if (!/^\d{6,8}$/.test(code.trim())) return setMsg("Enter the code from the email.");
    setBusy(true);
    setMsg("");
    const r = await verifyLoginCode(email.trim().toLowerCase(), code.trim());
    setBusy(false);
    if (r.error) setMsg(r.error);
    // On success, useUser() updates and the effect above redirects.
  }

  if (user === undefined || user) return <p className="empty">Loading…</p>;

  return (
    <div className="jn">
      <div className="jn-hero">
        <h2>Creator sign in 🔐</h2>
        <p>No password needed. We’ll email you a sign-in link.</p>
      </div>

      <div className="card lg-card">
        {step === "email" ? (
          <>
            <div className="jn-field">
              <label htmlFor="em">Email address</label>
              <input
                id="em"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
              />
            </div>
            <button className="jn-submit ready lg-btn" onClick={send} disabled={busy}>
              {busy ? "Sending…" : "✉️ Email me a sign-in link"}
            </button>
          </>
        ) : (
          <>
            <div className="lg-sent">
              <span>📬</span>
              <strong>Check your email</strong>
              <p className="note">We sent a sign-in link to <b>{email}</b>. Open it on this device to continue.</p>
            </div>
            <div className="jn-field">
              <label htmlFor="otp">Or enter the code from the email</label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                placeholder="123456"
                className="lg-otp"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && verify()}
              />
            </div>
            <button className="jn-submit ready lg-btn" onClick={verify} disabled={busy}>
              {busy ? "Checking…" : "Sign in"}
            </button>
            <div className="lg-row">
              <button className="ghost" onClick={() => { setStep("email"); setCode(""); setMsg(""); }}>← Change email</button>
              <button className="ghost" onClick={send} disabled={busy || cooldown > 0}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
              </button>
            </div>
          </>
        )}
        {msg && <p className="jn-msg">{msg}</p>}
        <p className="note">Fans don’t need an account. Sign-in is only for creators managing their profile.</p>
      </div>
    </div>
  );
}
