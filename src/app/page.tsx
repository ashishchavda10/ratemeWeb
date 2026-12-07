"use client";
import { useEffect, useState } from "react";
import SwipeDeck from "@/components/SwipeDeck";
import { listCreators } from "@/lib/db";
import type { Creator } from "@/lib/types";

export default function Home() {
  const [creators, setCreators] = useState<Creator[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    listCreators()
      .then((l) => setCreators(l.filter((c) => !c.mine).sort(() => Math.random() - 0.5)))
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));

  }, []);
  return (
    <>
      <div className="sd-hero">
        <h1>Swipe to Support 💜</h1>
        <p>Swipe right to support a creator, left to skip. No account needed.</p>
        <div className="jn-perks">
          <span>✅ Real creators</span>
          <span>📸 Own photos, with consent</span>
        </div>
      </div>
      {err ? (
        <p className="jn-msg">Couldn’t load creators: {err}</p>
      ) : creators ? (
        <SwipeDeck creators={creators} />
      ) : (
        <p className="empty">Loading…</p>
      )}
    </>
  );
}
