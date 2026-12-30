
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Player = {
  id: string;
  display_name: string;
  role: string;
  account_status: "active" | "suspended";
  created_at: string;
};

type Bet = {
  id: string;
  user_id: string;
  stake: number;
  status: string;
  created_at: string;
};

type Wallet = {
  id: string;
  user_id: string;
};

type Transaction = {
  id: string;
  wallet_id: string;
  transaction_type: string;
  amount: number;
  created_at: string;
};

export default function MonitoringPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [players, setPlayers] = useState<Player[]>([]);
  const [bets, setBets] = useState<Bet[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState(7);
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  useEffect(() => {
  setCurrentTime(Date.now());
}, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        window.location.href = "/account";
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || profile?.role !== "admin") {
        setError("Access denied. Administrator access is required.");
        return;
      }

      const [playerResult, betResult, walletResult, transactionResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id, display_name, role, account_status, created_at")
            .eq("role", "player")
            .order("created_at", { ascending: false }),

          supabase
            .from("bets")
            .select("id, user_id, stake, status, created_at")
            .order("created_at", { ascending: false }),

          supabase
            .from("wallets")
            .select("id, user_id"),

          supabase
            .from("wallet_transactions")
            .select("id, wallet_id, transaction_type, amount, created_at")
            .order("created_at", { ascending: false }),
        ]);

      if (playerResult.error) throw playerResult.error;
      if (betResult.error) throw betResult.error;
      if (walletResult.error) throw walletResult.error;
      if (transactionResult.error) throw transactionResult.error;

      setPlayers((playerResult.data || []) as Player[]);
      setBets((betResult.data || []) as Bet[]);
      setWallets((walletResult.data || []) as Wallet[]);
      setTransactions((transactionResult.data || []) as Transaction[]);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Unable to load monitoring data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const money = (amount: number) =>
    new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      maximumFractionDigits: 2,
    }).format(Number(amount || 0));

  const formatDate = (date: string) =>
    new Date(date).toLocaleString("en-KE", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  const cutoff =
  currentTime === null
    ? null
    : currentTime - period * 24 * 60 * 60 * 1000;

  const recentPlayers = players.filter(
  (player) =>
    cutoff !== null &&
    new Date(player.created_at).getTime() >= cutoff
);

const recentBets = bets.filter(
  (bet) =>
    cutoff !== null &&
    new Date(bet.created_at).getTime() >= cutoff
);

  const recentTransactions = transactions.filter(
    (transaction) => new Date(transaction.created_at).getTime() >= cutoff
  );

  const activePlayers = players.filter(
    (player) => player.account_status === "active"
  ).length;

  const suspendedPlayers = players.filter(
    (player) => player.account_status === "suspended"
  ).length;

  const totalStake = recentBets.reduce(
    (sum, bet) => sum + Number(bet.stake || 0),
    0
  );

  const walletOwner = (walletId: string) =>
    wallets.find((wallet) => wallet.id === walletId)?.user_id;

  const activityByPlayer = (playerId: string) => {
    const playerBets = bets.filter((bet) => bet.user_id === playerId);
    const playerWalletIds = wallets
      .filter((wallet) => wallet.user_id === playerId)
      .map((wallet) => wallet.id);

    const playerTransactions = transactions.filter((transaction) =>
      playerWalletIds.includes(transaction.wallet_id)
    );

    const dates = [
      ...playerBets.map((bet) => new Date(bet.created_at).getTime()),
      ...playerTransactions.map((transaction) =>
        new Date(transaction.created_at).getTime()
      ),
    ];

    return {
      betCount: playerBets.length,
      transactionCount: playerTransactions.length,
      lastActivity: dates.length ? Math.max(...dates) : null,
    };
  };

  const registrationTrend = Array.from({ length: period }, (_, index) => {
  const date = new Date(
    currentTime ?? 0
  );

  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - (period - 1 - index));

  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + 1);

  const count = players.filter((player) => {
    const registrationDate = new Date(player.created_at).getTime();

    return (
      registrationDate >= date.getTime() &&
      registrationDate < nextDate.getTime()
    );
  }).length;

  return {
    label: date.toLocaleDateString("en-KE", {
      day: "numeric",
      month: "short",
    }),
    count,
  };
});

  const maximumRegistrations = Math.max(
    1,
    ...registrationTrend.map((item) => item.count)
  );

  const filteredPlayers = players.filter((player) =>
    (player.display_name || "")
      .toLowerCase()
      .includes(search.toLowerCase().trim()) ||
    player.id.toLowerCase().includes(search.toLowerCase().trim())
  );

  const cardStyle =
    "rounded-xl border border-slate-700 bg-slate-900 p-5";

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 p-8 text-white">
        Loading monitoring centre...
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-slate-950 p-8 text-white">
        <h1 className="mb-3 text-2xl font-bold">Monitoring Centre</h1>
        <p className="mb-4 text-red-400">{error}</p>
        <Link href="/admin" className="text-yellow-400 underline">
          Return to Administration
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8">

        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-yellow-500">
              PataPlay
            </p>
            <h1 className="mt-1 text-3xl font-bold">
              Player Monitoring Centre
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Registration, betting and recorded wallet activity.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/admin"
              className="rounded-lg border border-slate-700 px-4 py-2 hover:bg-slate-800"
            >
              Administration Dashboard
            </Link>

            <button
              onClick={loadData}
              className="rounded-lg bg-yellow-500 px-4 py-2 font-semibold text-slate-950 hover:bg-yellow-400"
            >
              Refresh Data
            </button>
          </div>
        </header>

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Platform Activity Overview</h2>

            <select
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white"
            >
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Registered Players</p>
              <p className="mt-2 text-3xl font-bold text-yellow-400">
                {players.length}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Active Accounts</p>
              <p className="mt-2 text-3xl font-bold text-green-400">
                {activePlayers}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Suspended Accounts</p>
              <p className="mt-2 text-3xl font-bold text-red-400">
                {suspendedPlayers}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">New Registrations</p>
              <p className="mt-2 text-3xl font-bold text-yellow-400">
                {recentPlayers.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Selected reporting period
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Bets Recorded</p>
              <p className="mt-2 text-3xl font-bold">
                {recentBets.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Selected reporting period
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Wallet Transactions</p>
              <p className="mt-2 text-3xl font-bold">
                {recentTransactions.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Selected reporting period
              </p>
            </div>

          </div>
        </section>

        <section className={cardStyle}>
          <h2 className="mb-2 text-xl font-bold">
            Player Registration Trend
          </h2>
          <p className="mb-6 text-sm text-slate-400">
            New player accounts registered per day.
          </p>

          <div className="space-y-4">
            {registrationTrend.map((item) => (
              <div key={item.label}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-semibold text-yellow-400">
                    {item.count}
                  </span>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-yellow-500"
                    style={{
                      width: `${(item.count / maximumRegistrations) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={cardStyle}>
          <h2 className="mb-2 text-xl font-bold">
            Recorded Activity Summary
          </h2>

          <p className="mb-5 text-sm text-slate-400">
            Activity recorded during the selected reporting period.
            Amounts below are virtual demo credits.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">

            <div className="rounded-lg border border-slate-700 bg-slate-950 p-4">
              <p className="text-sm text-slate-400">Total Demo Stakes</p>
              <p className="mt-2 text-2xl font-bold text-yellow-400">
                {money(totalStake)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-950 p-4">
              <p className="text-sm text-slate-400">
                Average Demo Stake
              </p>
              <p className="mt-2 text-2xl font-bold">
                {money(
                  recentBets.length
                    ? totalStake / recentBets.length
                    : 0
                )}
              </p>
            </div>

          </div>
        </section>

        <section className={cardStyle}>
          <h2 className="mb-4 text-xl font-bold">
            Individual Player Activity
          </h2>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player name or account ID..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-white outline-none focus:border-yellow-500"
          />

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-slate-700 text-slate-400">
                <tr>
                  <th className="p-3">Player</th>
                  <th className="p-3">Account Status</th>
                  <th className="p-3">Total Bets</th>
                  <th className="p-3">Transactions</th>
                  <th className="p-3">Last Recorded Activity</th>
                  <th className="p-3">Registered</th>
                </tr>
              </thead>

              <tbody>
                {filteredPlayers.map((player) => {
                  const activity = activityByPlayer(player.id);

                  return (
                    <tr key={player.id} className="border-b border-slate-800">
                      <td className="p-3">
                        <p className="font-semibold">
                          {player.display_name || "Player"}
                        </p>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          {player.id}
                        </p>
                      </td>

                      <td className="p-3">
                        <span
                          className={
                            player.account_status === "suspended"
                              ? "font-semibold text-red-400"
                              : "font-semibold text-green-400"
                          }
                        >
                          {player.account_status.toUpperCase()}
                        </span>
                      </td>

                      <td className="p-3">{activity.betCount}</td>
                      <td className="p-3">{activity.transactionCount}</td>

                      <td className="p-3 text-slate-400">
                        {activity.lastActivity
                          ? formatDate(new Date(activity.lastActivity).toISOString())
                          : "No recorded activity"}
                      </td>

                      <td className="p-3 text-slate-400">
                        {formatDate(player.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredPlayers.length === 0 && (
              <p className="py-5 text-sm text-slate-400">
                No matching players found.
              </p>
            )}
          </div>
        </section>

        <section className={cardStyle}>
          <h2 className="mb-4 text-xl font-bold">
            Latest Recorded Betting Activity
          </h2>

          {recentBets.length === 0 ? (
            <p className="text-sm text-slate-400">
              No bets recorded during this period.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="p-3">Player</th>
                    <th className="p-3">Virtual Stake</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Date</th>
                  </tr>
                </thead>

                <tbody>
                  {recentBets.slice(0, 30).map((bet) => {
                    const player = players.find(
                      (item) => item.id === bet.user_id
                    );

                    return (
                      <tr key={bet.id} className="border-b border-slate-800">
                        <td className="p-3">
                          {player?.display_name || "Unknown player"}
                        </td>
                        <td className="p-3 text-yellow-400">
                          {money(Number(bet.stake))}
                        </td>
                        <td className="p-3">{bet.status}</td>
                        <td className="p-3 text-slate-400">
                          {formatDate(bet.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">
          PataPlay Monitoring Centre · Demo platform · Virtual credits only
        </footer>

      </div>
    </main>
  );
}
