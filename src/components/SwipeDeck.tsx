"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import type { Creator, Kind } from "@/lib/types";
import { MAX_PAY, MAX_POINTS, MIN_PAY, MIN_POINTS, PLATFORM_NAME, PLATFORM_QR_IMAGE, PLATFORM_UPI, pts, rupees } from "@/lib/config";
import { addVote, alreadyRated, reportCreator } from "@/lib/db";

function Face({ c }: { c: Creator }) {
  return c.photo_url ? <img src={c.photo_url} alt="" draggable={false} /> : <div className="ph">{c.display_name[0]}</div>;
}

// The company's UPI QR. When the fan has typed an amount, it's filled in for them.
const upiUri = (paise: number) =>
  `upi://pay?pa=${encodeURIComponent(PLATFORM_UPI)}&pn=${encodeURIComponent(PLATFORM_NAME)}&cu=INR` +
  (paise > 0 ? `&am=${(paise / 100).toFixed(2)}` : "");
const POINTS = Array.from({ length: MAX_POINTS - MIN_POINTS + 1 }, (_, k) => MIN_POINTS + k);
const QUICK_PAY = [10, 20, 50, 100]; // rupees

/** "12.5" -> 1250 paise, or 0 if empty/invalid/out of range. */
function toPaise(v: string): number {
  const n = Number(v);
  if (!v.trim() || !Number.isFinite(n) || n < MIN_PAY || n > MAX_PAY) return 0;
  return Math.round(n * 100);
}

function CompanyQr({ kind, amount, setAmount }: { kind: Kind; amount: string; setAmount: (v: string) => void }) {
  const paise = toPaise(amount);
  const bad = amount.trim() !== "" && paise === 0;
  return (
    <div className="sd-qrbox">
      <p className="sd-qr-t">
        {kind === "support" ? "💚 Want to support with money too?" : "👎 Want to back your dislike with money?"}
      </p>
      <label className="sd-amt">
        <span>₹</span>
        <input
          type="number"
          inputMode="decimal"
          min={MIN_PAY}
          max={MAX_PAY}
          step="0.01"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Amount you are paying in rupees"
        />
      </label>
      <div className="sd-chips sd-paychips">
        {QUICK_PAY.map((r) => (
          <button key={r} type="button" className={paise === r * 100 ? "on" : ""} onClick={() => setAmount(String(r))}>₹{r}</button>
        ))}
      </div>
      {bad && <small className="sd-amt-err">Enter ₹{MIN_PAY}–₹{MAX_PAY}</small>}
      <div className="qr">
        {PLATFORM_QR_IMAGE && paise === 0
          ? <img src={PLATFORM_QR_IMAGE} alt={`${PLATFORM_NAME} UPI QR code`} width={170} height={170} />
          : <QRCodeSVG value={upiUri(paise)} size={170} />}
      </div>
      <p className="sd-wait">
        {paise > 0 ? `Scan to pay ${rupees(paise)} to ${PLATFORM_NAME}, then tap “I have paid”.` : `Scan with any UPI app to pay ${PLATFORM_NAME}. Optional.`}
      </p>
      <a className="sd-upi" href={upiUri(paise)}>📱 Pay {paise > 0 ? rupees(paise) : ""} with UPI app</a>
    </div>
  );
}

export default function SwipeDeck({ creators }: { creators: Creator[] }) {
  const [i, setI] = useState(0);
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const [fly, setFly] = useState<"y" | "n" | null>(null);
  const [modal, setModal] = useState<"choose" | "rate" | null>(null);
  // The rating in the popup: support or dislike, 1–10 points.
  const [rate, setRate] = useState<{ kind: Kind; points: number } | null>(null);
  const [phase, setPhase] = useState<"pick" | "saving" | "done">("pick");
  const [amount, setAmount] = useState(""); // rupees the fan says they're paying (optional)
  const [paidSaved, setPaidSaved] = useState(0); // paise saved with the last rating, for the thank-you screen
  const [err, setErr] = useState("");
  const [stats, setStats] = useState({ supported: 0, skipped: 0, disliked: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: Kind | "info" } | null>(null);
  const startX = useRef(0);
  const cur = creators[i];

  function clearPopup() {
    setModal(null); setRate(null); setPhase("pick"); setFly(null); setDx(0); setErr(""); setAmount(""); setPaidSaved(0);
  }
  function reset() {
    if (phase === "saving" || phase === "done") return; // let these finish
    clearPopup();
  }
  function next(undoable = false) {
    clearPopup();
    setCanUndo(undoable); setI((n) => n + 1);
  }

  function flash(text: string, kind: Kind | "info") {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 1800);
  }

  function startRate(kind: Kind) {
    setErr("");
    setPhase("pick");
    setRate({ kind, points: Math.ceil((MIN_POINTS + MAX_POINTS) / 2) });
    setModal("rate");
  }

  const swipe = useCallback((k: "y" | "n") => {
    if (fly || modal || !cur) return;
    setFly(k);
    setTimeout(() => (k === "y" ? startRate("support") : setModal("choose")), 280);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fly, modal, cur]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") swipe("y");
      else if (e.key === "ArrowLeft") swipe("n");
      else if (e.key === "Escape" && modal) reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipe, modal, phase]);

  function skip() {
    setStats((s) => ({ ...s, skipped: s.skipped + 1 }));
    next(true);
  }

  function undo() {
    if (!canUndo || i === 0) return;
    setStats((s) => ({ ...s, skipped: Math.max(0, s.skipped - 1) }));
    setCanUndo(false);
    clearPopup();
    setI((n) => n - 1);
    flash("↶ Brought back", "info");
  }

  // withPayment: the fan pressed "I have paid" -> save the amount they typed with the rating.
  async function submit(withPayment: boolean) {
    if (!rate) return;
    const paise = withPayment ? toPaise(amount) : 0;
    if (withPayment && paise === 0) { setErr(`Enter the amount you paid (₹${MIN_PAY}–₹${MAX_PAY}).`); return; }
    setErr("");
    setPhase("saving");
    try {
      await addVote(cur.id, rate.kind, rate.points, paise);
      setPaidSaved(paise);
      if (rate.kind === "support") setStats((x) => ({ ...x, supported: x.supported + 1 }));
      else setStats((x) => ({ ...x, disliked: x.disliked + 1 }));
      setPhase("done");
    } catch (e) {
      setPhase("pick");
      setErr(e instanceof Error ? e.message : "Couldn’t save your rating.");
    }
  }

  // After saving: show the thank-you screen briefly, then move to the next creator.
  useEffect(() => {
    if (phase !== "done") return;
    const t = setTimeout(() => next(), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  async function report() {
    const r = await reportCreator(cur.id);
    flash(r.error ?? "🚩 Reported. Thanks for keeping it safe", "info");
    if (!r.error || r.error.startsWith("You already")) next();
  }

  const statBar = (
    <div className="sd-stats">
      <span className="g">💚 {stats.supported}</span>
      <span className="n">⏭ {stats.skipped}</span>
      <span className="r">👎 {stats.disliked}</span>
    </div>
  );

  const toastEl = toast && (
    <div className={`sd-toast ${toast.kind}`} role="status">{toast.text}</div>
  );

  if (!cur)
    return (
      <>
        {toastEl}
        <div className="sd-done">
          <div className="sd-done-icon">🎉</div>
          <h2>You’ve seen everyone!</h2>
          <p className="note">Here’s how your session went:</p>
          {statBar}
          <div className="sd-done-btns">
            <button onClick={() => { setI(0); setCanUndo(false); }}>🔄 Start over</button>
            <Link className="sd-link" href="/leaderboard">🏆 See leaderboards</Link>
          </div>
        </div>
      </>
    );

  const back = creators.slice(i + 1, i + 3);
  const tagOp = (side: "y" | "n") =>
    fly ? (fly === side ? 1 : 0) : Math.min(1, Math.max(0, (side === "y" ? dx : -dx) / 100));
  const glow = fly ?? (dx > 20 ? "y" : dx < -20 ? "n" : null);
  const rated = phase === "pick" ? alreadyRated(cur.id) : null;

  return (
    <>
      {toastEl}
      {phase === "done" && rate?.kind === "support" && (
        <div className="sd-hearts" aria-hidden="true">
          {Array.from({ length: 10 }, (_, k) => (
            <span key={k} style={{ left: `${8 + k * 9}%`, animationDelay: `${(k % 5) * 0.08}s` }}>💚</span>
          ))}
        </div>
      )}
      <div className="sd-top">
        <span className="sd-count">{i + 1} / {creators.length}</span>
        {statBar}
      </div>
      <div className="sd-track"><span style={{ width: `${(i / creators.length) * 100}%` }} /></div>

      <div id="deck">
        {back.map((b, k) => (
          <div key={b.id} className={`sw back b${k + 1}`}><Face c={b} /></div>
        )).reverse()}
        <div
          key={cur.id}
          className={`sw enter ${drag ? "drag" : ""} ${glow ? "glow-" + glow : ""}`}
          style={{
            transform: fly
              ? `translateX(${fly === "y" ? 130 : -130}%) rotate(${fly === "y" ? 25 : -25}deg)`
              : `translateX(${dx}px) rotate(${dx / 18}deg)`,
            opacity: fly ? 0 : 1,
          }}
          onPointerDown={(e) => { if (fly || modal) return; setDrag(true); startX.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => drag && setDx(e.clientX - startX.current)}
          onPointerUp={() => { setDrag(false); if (dx > 100) swipe("y"); else if (dx < -100) swipe("n"); else setDx(0); }}
          onPointerCancel={() => { setDrag(false); setDx(0); }}
        >
          <Face c={cur} />
          <div className="sd-tint y" style={{ opacity: tagOp("y") * 0.45 }} />
          <div className="sd-tint n" style={{ opacity: tagOp("n") * 0.45 }} />
          <div className="tag y" style={{ opacity: tagOp("y") }}>SUPPORT</div>
          <div className="tag n" style={{ opacity: tagOp("n") }}>SKIP</div>
          <div className="cap">
            <div style={{ fontSize: 22, fontWeight: 700 }}>{cur.display_name}</div>
            <div style={{ fontSize: 14, opacity: 0.9 }}>@{cur.ig_handle}</div>
            <span className="sd-net">💚 {pts(cur.support_points)} support</span>
          </div>
        </div>
      </div>

      <div className="btns">
        <button className="no" aria-label="Skip or dislike" title="Skip (←)" onClick={() => swipe("n")}>✕</button>
        <button className="undo" aria-label="Undo last skip" title="Undo last skip" onClick={undo} disabled={!canUndo}>↶</button>
        <button className="yes" aria-label="Support" title="Support (→)" onClick={() => swipe("y")}>♥</button>
      </div>
      <p className="sd-keys">Drag the card, tap the buttons, or use <kbd>←</kbd> <kbd>→</kbd></p>

      <div className="sd-price">
        <div className="g"><strong>→ Support</strong><span>Rate {MIN_POINTS}–{MAX_POINTS} points</span></div>
        <div className="r"><strong>← Skip or dislike</strong><span>Free, or rate {MIN_POINTS}–{MAX_POINTS}</span></div>
      </div>
      <p style={{ textAlign: "center" }}>
        <button className="ghost" onClick={report}>🚩 Report fake / scam profile</button>
      </p>

      {modal && (
        <div id="modal" onClick={(e) => e.target === e.currentTarget && reset()}>
          <div className="card sd-modal">
            {phase !== "done" && <button className="sd-x" aria-label="Close" onClick={reset}>✕</button>}

            {modal === "choose" && (
              <>
                <div className="sd-mface"><Face c={cur} /></div>
                <h2>Not for you?</h2>
                <p className="note">Skip for free, or rate how much you dislike them.</p>
                <div className="sd-choices">
                  <button className="sd-choice skip" onClick={skip}>
                    <span>⏭</span><strong>Skip</strong><small>Free</small>
                  </button>
                  <button className="sd-choice dis" onClick={() => startRate("dislike")}>
                    <span>👎</span><strong>Dislike</strong><small>Rate {MIN_POINTS}–{MAX_POINTS}</small>
                  </button>
                </div>
              </>
            )}

            {modal === "rate" && rate && (
              phase === "done" ? (
                <div className="sd-success" role="status">
                  <span>{rate.kind === "support" ? "💚" : "👎"}</span>
                  <strong>{rate.kind === "support" ? "Thanks for your support!" : "Dislike registered"}</strong>
                  <p>
                    You gave <b>{cur.display_name}</b> <b>{pts(rate.points)}</b> {rate.kind === "support" ? "of support" : "of dislike"}
                    {paidSaved > 0 && <> and paid <b>{rupees(paidSaved)}</b></>}.
                  </p>
                  <small>Next creator in a moment…</small>
                  <button className={`sd-paid ${rate.kind}`} onClick={() => next()}>Next creator →</button>
                </div>
              ) : rated ? (
                <div className="sd-state">
                  <span>✋</span>
                  <p>You’ve already rated <b>{cur.display_name}</b> from this device.</p>
                  <button className="sd-paid support" onClick={() => next()}>Next creator →</button>
                </div>
              ) : (
                <>
                  <div className={`sd-badge ${rate.kind}`}>{rate.kind === "support" ? "💚 Support" : "👎 Dislike"}</div>
                  <h2>{cur.display_name}</h2>
                  <p className="note">
                    {rate.kind === "support" ? "How much do you support them?" : "How much do you dislike them?"}
                  </p>
                  <div className="sd-amount">{rate.points}<small>/{MAX_POINTS}</small></div>
                  <div className={`sd-pick ${rate.kind}`}>
                    <input
                      type="range"
                      aria-label={rate.kind === "support" ? "Support points" : "Dislike points"}
                      min={MIN_POINTS}
                      max={MAX_POINTS}
                      step={1}
                      value={rate.points}
                      disabled={phase === "saving"}
                      onChange={(e) => setRate({ ...rate, points: Number(e.target.value) })}
                      style={{ ["--p" as string]: `${((rate.points - MIN_POINTS) / (MAX_POINTS - MIN_POINTS)) * 100}%` }}
                    />
                    <div className="sd-chips sd-chips10">
                      {POINTS.map((p) => (
                        <button key={p} type="button" className={rate.points === p ? "on" : ""} onClick={() => setRate({ ...rate, points: p })}>
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <CompanyQr kind={rate.kind} amount={amount} setAmount={setAmount} />

                  {err && <p className="jn-msg">{err}</p>}
                  <button
                    className={`sd-paid ${rate.kind}`}
                    onClick={() => submit(true)}
                    disabled={phase === "saving" || toPaise(amount) === 0}
                    title={toPaise(amount) === 0 ? "Enter the amount you paid first" : undefined}
                  >
                    {phase === "saving" ? "Saving…" : `✅ I have paid${toPaise(amount) > 0 ? " " + rupees(toPaise(amount)) : ""} · ${pts(rate.points)}`}
                  </button>
                  <button className="ghost sd-nopay" onClick={() => submit(false)} disabled={phase === "saving"}>
                    Just give {pts(rate.points)} without paying
                  </button>
                  <p className="sd-rank-note">
                    Adds {pts(rate.points)} to {cur.display_name} on the {rate.kind === "support" ? "support" : "dislike"} leaderboard.
                  </p>
                </>
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}
