export type Kind = "support" | "dislike";

export type Creator = {
  id: string;
  display_name: string;
  ig_handle: string;
  photo_url: string | null;
  support_points: number;
  dislike_points: number;
  support_paid_paise: number; // money fans reported paying with support ratings
  dislike_paid_paise: number; // money fans reported paying with dislike ratings
  mine?: boolean;
};

export type VoteEvent = { kind: Kind; points: number; paid_paise: number; at: number };

export type MyProfile = Creator & {
  status: string;
  bio_code: string;
  payout_upi: string;
  payout_name: string;
  support_count: number;
  dislike_count: number;
  paid_count: number; // ratings that came with "I have paid"
  history: VoteEvent[]; // newest first
};

export type BoardRank = { rank: number; of: number; ahead: number | null }; // ahead: points to pass the one above

export type MyStats = {
  support: BoardRank | null; // null when the profile is not live yet
  dislike: BoardRank | null;
};
