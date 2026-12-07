"use client";
import { useEffect, useMemo, useState } from "react";
import { listCreators } from "@/lib/db";
import { pts, rupees } from "@/lib/config";
import type { Creator } from "@/lib/types";

const MEDALS = ["🥇", "🥈", "🥉"];

// One leaderboard, ranked by support points (fans rate 1–10 each time).
const score = (c: Creator) => c.support_points;
const money = (c: Creator) => c.support_paid_paise;

type Ranked = { c: Creator; rank: number };

function Avatar({ c, size }: { c: Creator; size: number }) {
  return c.photo_url ? (
    <img className="lb-av" src={c.photo_url} alt="" style={{ width: size, height: size }} />
  ) : (
    <div className="lb-av lb-av-ph" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {c.display_name.charAt(0).toUpperCase()}
    </div>
  );
}

export default function Leaderboard() {
  const [all, setAll] = useState<Creator[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    listCreators()
      .then(setAll)
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, []);

  const ranked = useMemo<Ranked[] | null>(
    () => (all ? [...all].sort((a, b) => score(b) - score(a)).map((c, i) => ({ c, rank: i + 1 })) : null),
    [all]
  );
  const query = q.trim().toLowerCase();
  const filtered = ranked?.filter(
    ({ c }) => !query || c.display_name.toLowerCase().includes(query) || c.ig_handle.toLowerCase().includes(query)
  );
  const showPodium = !query && !!ranked && ranked.length >= 3;
  const podium = showPodium ? [ranked![1], ranked![0], ranked![2]] : [];
  const list = showPodium ? filtered!.slice(3) : filtered;

  const total = all?.reduce((s, c) => s + score(c), 0) ?? 0;
  const totalMoney = all?.reduce((s, c) => s + money(c), 0) ?? 0;
  const top = ranked?.[0] ? score(ranked[0].c) : 0;
  const openPodium = showPodium ? podium.find((p) => p.c.id === open) : undefined;

  return (
    <div className="lb">
      <div className="lb-hero">
        <h2>💚 Support leaderboard</h2>
        <p>Ranked by support points from fans (1–10 per rating).</p>
        {all && (
          <div className="lb-stats">
            <div><strong>{all.length}</strong><span>creators</span></div>
            <div><strong>{total}</strong><span>support points</span></div>
            <div><strong>{rupees(totalMoney)}</strong><span>paid for support</span></div>
          </div>
        )}
      </div>

      <div className="lb-controls">
        <input
          type="text"
          className="lb-search"
          placeholder="🔍 Search name or @handle"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {err && <p className="jn-msg">Couldn’t load the leaderboard: {err}</p>}
      {!ranked && !err && <p className="empty">Loading…</p>}
      {ranked && ranked.length === 0 && <p className="empty">No creators yet.</p>}

      {showPodium && (
        <div className="lb-podium">
          {podium.map(({ c, rank }) => (
            <button key={c.id} className={`lb-pod p${rank}`} onClick={() => setOpen(open === c.id ? null : c.id)}>
              <span className="lb-medal">{MEDALS[rank - 1]}</span>
              <Avatar c={c} size={rank === 1 ? 84 : 66} />
              <span className="lb-pod-name">{c.display_name}</span>
              <span className="lb-pod-score">{pts(score(c))}</span>
              <span className="lb-pod-money">{rupees(money(c))}</span>
              <span className="lb-step">{rank}</span>
            </button>
          ))}
        </div>
      )}

      {openPodium && (
        <div className="lb-row open lb-podium-detail">
          <Details r={openPodium} top={top} total={total} />
        </div>
      )}

      {query && filtered && filtered.length === 0 && <p className="empty">No match for “{q}”.</p>}

      <div className="lb-list">
        {list?.map((r) => {
          const { c, rank } = r;
          const pct = top === 0 ? 0 : Math.round((score(c) / top) * 100);
          const isOpen = open === c.id;
          return (
            <div
              key={c.id}
              className={`lb-row${isOpen ? " open" : ""}${c.mine ? " mine" : ""}`}
              onClick={() => setOpen(isOpen ? null : c.id)}
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(isOpen ? null : c.id))}
            >
              <div className="lb-main">
                <div className="lb-rank">{rank <= 3 ? MEDALS[rank - 1] : `#${rank}`}</div>
                <Avatar c={c} size={52} />
                <div className="lb-info">
                  <div className="lb-name">
                    {c.display_name} {c.mine && <span className="lb-you">You</span>}
                  </div>
                  <div className="lb-bar" title={`${pct}% of #1`}>
                    <span style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="lb-scores">
                  <div className="lb-net">💚 {pts(score(c))}</div>
                  <div className="lb-money">{rupees(money(c))}</div>
                </div>
                <span className="lb-chev">›</span>
              </div>
              {isOpen && <Details r={r} top={top} total={total} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Details({ r, top, total }: { r: Ranked; top: number; total: number }) {
  const { c, rank } = r;
  const s = score(c);
  const share = total === 0 ? 0 : Math.round((s / total) * 100);
  return (
    <div className="lb-details" onClick={(e) => e.stopPropagation()}>
      <div className="lb-chips">
        <div className="chip g"><span>Support</span><strong>{pts(c.support_points)}</strong></div>
        <div className="chip r"><span>Dislike</span><strong>{pts(c.dislike_points)}</strong></div>
        <div className="chip g"><span>Support ₹</span><strong>{rupees(c.support_paid_paise)}</strong></div>
        <div className="chip r"><span>Dislike ₹</span><strong>{rupees(c.dislike_paid_paise)}</strong></div>
        <div className="chip p"><span>Rank</span><strong>#{rank}</strong></div>
        <div className="chip y"><span>Share</span><strong>{share}%</strong></div>
        <div className="chip b"><span>{rank === 1 ? "Leading" : "Behind #1"}</span><strong>{rank === 1 ? "👑" : pts(top - s)}</strong></div>
      </div>
      <a
        className="lb-ig"
        href={`https://instagram.com/${encodeURIComponent(c.ig_handle)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        View @{c.ig_handle} on Instagram ↗
      </a>
    </div>
  );
}
