"use client";
import Link from "next/link";
import { CREATOR_SHARE, creatorCut, pts, rupees } from "@/lib/config";
import type { BoardRank, MyProfile, MyStats } from "@/lib/types";

const MEDALS = ["🥇", "🥈", "🥉"];
const share = Math.round(CREATOR_SHARE * 100);

function ago(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function RankBox({ title, r, kind }: { title: string; r: BoardRank | null; kind: "support" | "dislike" }) {
  return (
    <div className={`db-rank ${kind}`}>
      <div className="db-rank-badge">{r === null ? "–" : r.rank <= 3 ? MEDALS[r.rank - 1] : `#${r.rank}`}</div>
      <div className="db-rank-info">
        <span>{title}</span>
        <strong>{r === null ? "Not ranked yet" : `#${r.rank} of ${r.of}`}</strong>
        <small>
          {r === null
            ? "Your rank appears once your profile is live."
            : r.rank === 1
              ? kind === "support" ? "👑 You’re at the top. Keep it up!" : "Most disliked right now."
              : `${pts(r.ahead!)} more to reach #${r.rank - 1}`}
        </small>
      </div>
    </div>
  );
}

export default function CreatorDashboard({ mine, stats }: { mine: MyProfile; stats: MyStats | null }) {
  return (
    <>
      {/* Leaderboard positions */}
      <div className="db-ranks">
        <RankBox title="💚 Support leaderboard" r={stats?.support ?? null} kind="support" />
        <RankBox title="👎 Dislike leaderboard" r={stats?.dislike ?? null} kind="dislike" />
      </div>
      <p className="db-link-row"><Link href="/leaderboard" className="db-rank-link">View leaderboards →</Link></p>

      {/* Totals */}
      <div className="db-grid">
        <div className="db-stat g">
          <span>💚 Support points</span>
          <strong>{mine.support_points}</strong>
          <small>from {mine.support_count} {mine.support_count === 1 ? "rating" : "ratings"}{mine.support_count > 0 && ` · avg ${(mine.support_points / mine.support_count).toFixed(1)}/10`}</small>
        </div>
        <div className="db-stat r">
          <span>👎 Dislike points</span>
          <strong>{mine.dislike_points}</strong>
          <small>from {mine.dislike_count} {mine.dislike_count === 1 ? "rating" : "ratings"}{mine.dislike_count > 0 && ` · avg ${(mine.dislike_points / mine.dislike_count).toFixed(1)}/10`}</small>
        </div>
      </div>

      {/* Money */}
      {(() => {
        const gross = mine.support_paid_paise + mine.dislike_paid_paise;
        const yours = creatorCut(gross);
        return (
          <div className="card db-earn">
            <div className="db-earn-head">
              <div>
                <span>💰 Your earnings ({share}%)</span>
                <strong>{rupees(yours)}</strong>
              </div>
              <span className="db-pill">{mine.paid_count} paid {mine.paid_count === 1 ? "rating" : "ratings"}</span>
            </div>
            <div className="db-rows">
              <div><span>💚 Fans paid for support</span><b>{rupees(mine.support_paid_paise)}</b></div>
              <div><span>👎 Fans paid for dislikes</span><b>{rupees(mine.dislike_paid_paise)}</b></div>
              <div className="muted"><span>Total paid by fans</span><b>{rupees(gross)}</b></div>
              <div className="muted"><span>Company share ({100 - share}%)</span><b>−{rupees(gross - yours)}</b></div>
              <div><span>Your share ({share}%)</span><b>{rupees(yours)}</b></div>
            </div>
            <p className="note">Based on amounts fans reported paying through the company QR. Your share is sent to your UPI ID.</p>
          </div>
        );
      })()}

      {/* Activity */}
      <div className="card">
        <h2>Recent ratings</h2>
        {mine.history.length === 0 ? (
          <p className="empty">No ratings yet. Share your profile to get your first supporter! 🚀</p>
        ) : (
          <ul className="db-feed">
            {mine.history.slice(0, 15).map((h, k) => (
              <li key={k} className={h.kind}>
                <span className="db-ic">{h.kind === "support" ? "💚" : "👎"}</span>
                <div>
                  <strong>{h.kind === "support" ? "Support" : "Dislike"}</strong>
                  <small>{ago(h.at)}</small>
                </div>
                <b>
                  {h.points}/10
                  {h.paid_paise > 0 && <em className="db-paid">+{rupees(h.paid_paise)}</em>}
                </b>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
