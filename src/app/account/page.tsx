
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export default function AccountPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refreshAccount = useCallback(async (currentUser: User | null) => {
    setUser(currentUser);

    if (!currentUser) {
      setBalance(null);
      return;
    }

    const { data, error } = await supabase
      .from("wallets")
      .select("balance")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) {
      setError("Could not load your demo wallet. Please try again.");
      return;
    }

    setBalance(data ? Number(data.balance) : null);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        void refreshAccount(data.session?.user ?? null);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted) {
          void refreshAccount(session?.user ?? null);
        }
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [refreshAccount]);

  function normalizeKenyanPhone(input: string): string | null {
    const cleaned = input.replace(/[\s-]/g, "");

    if (/^0[17]\d{8}$/.test(cleaned)) {
      return "+254" + cleaned.substring(1);
    }

    if (/^254[17]\d{8}$/.test(cleaned)) {
      return "+" + cleaned;
    }

    if (/^\+254[17]\d{8}$/.test(cleaned)) {
      return cleaned;
    }

    return null;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      if (mode === "register") {
        if (name.trim().length < 2) {
          throw new Error("Please enter your full name.");
        }

        const normalizedPhone = normalizeKenyanPhone(phoneNumber);

        if (!normalizedPhone) {
          throw new Error(
            "Enter a valid Kenyan mobile number, for example 0712345678 or +254712345678."
          );
        }

        if (password.length < 8) {
          throw new Error("Your password must have at least 8 characters.");
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: name.trim(),
              phone_number: normalizedPhone,
            },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });

        if (error) throw error;

        if (data.session && data.user) {
          await refreshAccount(data.user);
          router.push("/");
          router.refresh();
        } else {
          setMessage(
            "Registration successful! Please check your email and click the confirmation link. Your phone number has been submitted with your registration."
          );
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        await refreshAccount(data.user);

        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    setError("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
      return;
    }

    setUser(null);
    setBalance(null);
    setMessage("You have logged out successfully.");
    router.push("/account");
    router.refresh();
  }

  if (user) {
    return (
      <main className="min-h-screen bg-slate-950 px-5 py-12 text-white">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-8">
          <h1 className="text-3xl font-bold text-blue-400">PataPlay</h1>
          <p className="mt-2 text-slate-300">Player account</p>

          <div className="mt-8 rounded-xl bg-slate-800 p-5">
            <p className="text-sm text-slate-400">Logged in as</p>
            <p className="mt-1 break-all font-semibold">{user.email}</p>
          </div>

          <div className="mt-5 rounded-xl border border-yellow-500/40 bg-slate-800 p-5">
            <p className="text-sm text-slate-400">Virtual demo wallet</p>
            <p className="mt-2 text-3xl font-bold text-yellow-400">
              {balance === null
                ? "Loading..."
                : `KSh ${balance.toLocaleString("en-KE", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Virtual credits only. No cash value.
            </p>
          </div>

          {message && (
            <p className="mt-5 text-sm text-green-400">{message}</p>
          )}

          {error && (
            <p className="mt-5 text-sm text-red-400">{error}</p>
          )}

          <Link
            href="/"
            className="mt-7 block w-full rounded-lg bg-blue-600 px-5 py-3 text-center font-semibold hover:bg-blue-700"
          >
            Back to Betting Site
          </Link>

          <button
            onClick={handleLogout}
            className="mt-4 w-full rounded-lg bg-red-600 px-5 py-3 font-semibold hover:bg-red-700"
          >
            Log out
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-12 text-white">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-8 shadow-xl">
        <h1 className="text-center text-4xl font-extrabold text-blue-400">
          PataPlay
        </h1>

        <p className="mt-2 text-center text-sm text-slate-400">
          Play. Experience. Enjoy.
        </p>

        <div className="mt-8 grid grid-cols-2 gap-2 rounded-lg bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setMessage("");
              setError("");
            }}
            className={`rounded-md py-2 font-semibold ${
              mode === "register"
                ? "bg-blue-600 text-white"
                : "text-slate-300"
            }`}
          >
            Register
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setMessage("");
              setError("");
            }}
            className={`rounded-md py-2 font-semibold ${
              mode === "login"
                ? "bg-blue-600 text-white"
                : "text-slate-300"
            }`}
          >
            Login
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          {mode === "register" && (
            <>
              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Full name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  required
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Mobile phone number *
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="0712345678"
                  autoComplete="tel"
                  required
                  maxLength={16}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 outline-none focus:border-blue-500"
                />
                <p className="mt-2 text-xs text-slate-400">
                  Required. Enter a Kenyan number, e.g. 0712345678 or +254712345678.
                </p>
              </div>
            </>
          )}

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              Email address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              autoComplete="email"
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              minLength={8}
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
              {error}
            </p>
          )}

          {message && (
            <p className="rounded-lg bg-green-950 p-3 text-sm text-green-300">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 px-5 py-3 font-bold hover:bg-blue-700 disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : mode === "register"
                ? "Create account"
                : "Login"}
          </button>
        </form>

        <p className="mt-7 text-center text-xs text-slate-500">
          DEMO PLATFORM · Virtual credits only · No real-money betting
        </p>
      </div>
    </main>
  );
}
