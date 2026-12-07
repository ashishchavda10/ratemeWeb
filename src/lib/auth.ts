"use client";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/** The signed-in user: undefined while checking, null when signed out. */
export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = sb.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

/** Sends a sign-in email with a link (and a 6-digit code, if the email template includes it). */
export async function sendLoginEmail(email: string): Promise<{ error?: string }> {
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/join`, shouldCreateUser: true },
  });
  return error ? { error: friendly(error.message) } : {};
}

export async function verifyLoginCode(email: string, code: string): Promise<{ error?: string }> {
  const { error } = await supabase().auth.verifyOtp({ email, token: code, type: "email" });
  return error ? { error: friendly(error.message) } : {};
}

export async function signOut() {
  await supabase().auth.signOut();
}

function friendly(m: string) {
  if (/rate limit/i.test(m)) return "Too many emails sent. Please wait a few minutes and try again.";
  if (/expired|invalid/i.test(m)) return "That code is wrong or has expired. Request a new one.";
  return m;
}
