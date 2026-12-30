
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Fixture = {
  id: string;
  home_team: string;
  away_team: string;
  competition: string | null;
  kickoff_at: string | null;
  home_odds: number | null;
  draw_odds: number | null;
  away_odds: number | null;
  status: string;
  created_at: string;
};

type Player = {
  id: string;
  display_name: string;
  role: string;
  account_status: "active" | "suspended";
  created_at: string;
};

type Wallet = {
  id: string;
  user_id: string;
  balance: number;
};

type Bet = {
  id: string;
  user_id: string;
  stake: number;
  combined_odds: number;
  potential_return: number;
  status: string;
  created_at: string;
};

type Transaction = {
  id: string;
  wallet_id: string;
  transaction_type: string;
  amount: number;
  balance_after: number;
  description: string | null;
  created_at: string;
};

type BetSelection = {
  id: string;
  bet_id: string;
  fixture_id: string;
  selection: string;
  odds: number;
};

type FixtureForm = {
  home_team: string;
  away_team: string;
  competition: string;
  kickoff_at: string;
  home_odds: string;
  draw_odds: string;
  away_odds: string;
};

const emptyFixtureForm: FixtureForm = {
  home_team: "",
  away_team: "",
  competition: "",
  kickoff_at: "",
  home_odds: "",
  draw_odds: "",
  away_odds: "",
};

type PlayerFilter = "all" | "active" | "suspended";

export default function AdminPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPlayerStatus, setSavingPlayerStatus] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [adminId, setAdminId] = useState("");
  const [adminName, setAdminName] = useState("");

  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [bets, setBets] = useState<Bet[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selections, setSelections] = useState<BetSelection[]>([]);

  const [playerTransactions, setPlayerTransactions] = useState<Transaction[]>([]);
  const [playerTransactionsLoading, setPlayerTransactionsLoading] = useState(false);
  const [playerTransactionsError, setPlayerTransactionsError] = useState("");

  const [playerSearch, setPlayerSearch] = useState("");
  const [playerStatusFilter, setPlayerStatusFilter] = useState<PlayerFilter>("all");
  const [selectedPlayer, setSelectedPlayer] = useState("");

  const [editingFixture, setEditingFixture] = useState("");
  const [fixtureForm, setFixtureForm] = useState<FixtureForm>(emptyFixtureForm);

  const money = (amount: number) =>
    new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      maximumFractionDigits: 2,
    }).format(Number(amount || 0));

  const formatDate = (date: string | null) => {
    if (!date) return "Not specified";

    return new Date(date).toLocaleString("en-KE", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const loadDashboard = useCallback(async () => {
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

      const { data: adminProfile, error: profileError } = await supabase
        .from("profiles")
        .select("id, display_name, role")
        .eq("id", user.id)
        .single();

      if (profileError || adminProfile?.role !== "admin") {
        setError("Access denied. This account is not an administrator.");
        setLoading(false);
        return;
      }

      setAdminId(user.id);
      setAdminName(adminProfile.display_name || "Administrator");

      const [
        fixtureResult,
        playerResult,
        walletResult,
        betResult,
        transactionResult,
        selectionResult,
      ] = await Promise.all([
        supabase
          .from("fixtures")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("profiles")
          .select("id, display_name, role, account_status, created_at")
          .order("created_at", { ascending: false }),

        supabase
          .from("wallets")
          .select("id, user_id, balance"),

        supabase
          .from("bets")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("wallet_transactions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(10),

        supabase
          .from("bet_selections")
          .select("*"),
      ]);

      if (fixtureResult.error) throw fixtureResult.error;
      if (playerResult.error) throw playerResult.error;
      if (walletResult.error) throw walletResult.error;
      if (betResult.error) throw betResult.error;
      if (transactionResult.error) throw transactionResult.error;
      if (selectionResult.error) throw selectionResult.error;

      setFixtures((fixtureResult.data || []) as Fixture[]);
      setPlayers((playerResult.data || []) as Player[]);
      setWallets((walletResult.data || []) as Wallet[]);
      setBets((betResult.data || []) as Bet[]);
      setTransactions((transactionResult.data || []) as Transaction[]);
      setSelections((selectionResult.data || []) as BetSelection[]);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load the administration dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const walletId = wallets.find(
      (wallet) => wallet.user_id === selectedPlayer
    )?.id;

    if (!selectedPlayer || !walletId) {
      setPlayerTransactions([]);
      setPlayerTransactionsError("");
      setPlayerTransactionsLoading(false);
      return;
    }

    let cancelled = false;

    const loadPlayerTransactions = async () => {
      setPlayerTransactionsLoading(true);
      setPlayerTransactionsError("");

      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("*")
        .eq("wallet_id", walletId)
        .order("created_at", { ascending: false });

      if (cancelled) return;

      if (error) {
        setPlayerTransactionsError(error.message);
        setPlayerTransactions([]);
      } else {
        setPlayerTransactions((data || []) as Transaction[]);
      }

      setPlayerTransactionsLoading(false);
    };

    loadPlayerTransactions();

    return () => {
      cancelled = true;
    };
  }, [selectedPlayer, wallets]);

  const playerAccounts = players.filter(
    (player) => player.role === "player"
  );

  const activePlayers = playerAccounts.filter(
    (player) => player.account_status === "active"
  ).length;

  const suspendedPlayers = playerAccounts.filter(
    (player) => player.account_status === "suspended"
  ).length;

  const filteredPlayers = playerAccounts.filter((player) => {
    const search = playerSearch.toLowerCase().trim();

    const matchesSearch =
      (player.display_name || "").toLowerCase().includes(search) ||
      player.id.toLowerCase().includes(search);

    const matchesStatus =
      playerStatusFilter === "all" ||
      player.account_status === playerStatusFilter;

    return matchesSearch && matchesStatus;
  });

  const selectedPlayerRecord = players.find(
    (player) => player.id === selectedPlayer
  );

  const selectedPlayerWallet = wallets.find(
    (wallet) => wallet.user_id === selectedPlayer
  );

  const selectedPlayerBets = bets.filter(
    (bet) => bet.user_id === selectedPlayer
  );

  const totalWalletBalance = wallets.reduce(
    (sum, wallet) => sum + Number(wallet.balance || 0),
    0
  );

  const totalStakes = bets.reduce(
    (sum, bet) => sum + Number(bet.stake || 0),
    0
  );

  const totalPotentialReturns = bets.reduce(
    (sum, bet) => sum + Number(bet.potential_return || 0),
    0
  );

  const changePlayerStatus = async (
    player: Player,
    newStatus: "active" | "suspended"
  ) => {
    if (player.role !== "player") {
      setError("Administrator accounts cannot be suspended here.");
      return;
    }

    if (player.id === adminId) {
      setError("You cannot suspend your own administrator account.");
      return;
    }

    const action = newStatus === "suspended" ? "suspend" : "reactivate";

    const confirmed = window.confirm(
      newStatus === "suspended"
        ? `Suspend ${player.display_name || "this player"}? They will still be able to log in and view their records, but cannot perform betting or wallet activities.`
        : `Reactivate ${player.display_name || "this player"}? They will regain access to permitted player activities.`
    );

    if (!confirmed) return;

    setSavingPlayerStatus(true);
    setError("");
    setMessage("");

    try {
      const { data: updatedPlayer, error: updateError } = await supabase
        .from("profiles")
        .update({ account_status: newStatus })
        .eq("id", player.id)
        .eq("role", "player")
        .select("id, account_status")
        .maybeSingle();

      if (updateError) throw updateError;

      if (!updatedPlayer) {
        throw new Error(
          "No player record was updated. Check the selected player and administrator permissions."
        );
      }

      setPlayers((previous) =>
        previous.map((item) =>
          item.id === player.id
            ? { ...item, account_status: newStatus }
            : item
        )
      );

      setMessage(
        newStatus === "suspended"
          ? `${player.display_name || "Player"} has been suspended successfully.`
          : `${player.display_name || "Player"} has been reactivated successfully.`
      );

      await loadDashboard();
    } catch (err: unknown) {
      console.error("Player status update failed:", err);

      const errorMessage =
        typeof err === "object" &&
        err !== null &&
        "message" in err
          ? String(err.message)
          : `Unable to ${action} this player.`;

      setError(errorMessage);
    } finally {
      setSavingPlayerStatus(false);
    }
  };

  const updateForm = (field: keyof FixtureForm, value: string) => {
    setFixtureForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const startEditingFixture = (fixture: Fixture) => {
    setEditingFixture(fixture.id);

    setFixtureForm({
      home_team: fixture.home_team,
      away_team: fixture.away_team,
      competition: fixture.competition || "",
      kickoff_at: fixture.kickoff_at
        ? new Date(fixture.kickoff_at).toISOString().slice(0, 16)
        : "",
      home_odds: String(fixture.home_odds ?? ""),
      draw_odds: String(fixture.draw_odds ?? ""),
      away_odds: String(fixture.away_odds ?? ""),
    });

    setMessage("");
    setError("");
  };

  const resetFixtureForm = () => {
    setEditingFixture("");
    setFixtureForm(emptyFixtureForm);
  };

  const saveFixture = async () => {
    setError("");
    setMessage("");

    if (
      !fixtureForm.home_team.trim() ||
      !fixtureForm.away_team.trim()
    ) {
      setError("Please enter both team names.");
      return;
    }

    const homeOdds = Number(fixtureForm.home_odds);
    const drawOdds = Number(fixtureForm.draw_odds);
    const awayOdds = Number(fixtureForm.away_odds);

    if (
      !Number.isFinite(homeOdds) ||
      !Number.isFinite(drawOdds) ||
      !Number.isFinite(awayOdds) ||
      homeOdds <= 1 ||
      drawOdds <= 1 ||
      awayOdds <= 1
    ) {
      setError("All three odds must be numbers greater than 1.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        home_team: fixtureForm.home_team.trim(),
        away_team: fixtureForm.away_team.trim(),
        competition: fixtureForm.competition.trim() || null,
        kickoff_at: fixtureForm.kickoff_at
          ? new Date(fixtureForm.kickoff_at).toISOString()
          : null,
        home_odds: homeOdds,
        draw_odds: drawOdds,
        away_odds: awayOdds,
      };

      if (editingFixture) {
        const { error: updateError } = await supabase
          .from("fixtures")
          .update(payload)
          .eq("id", editingFixture);

        if (updateError) throw updateError;

        setMessage("Fixture updated successfully.");
      } else {
        const { error: insertError } = await supabase
          .from("fixtures")
          .insert({
            ...payload,
            status: "scheduled",
          });

        if (insertError) throw insertError;

        setMessage("New fixture added successfully.");
      }

      resetFixtureForm();
      await loadDashboard();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save fixture."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteFixture = async (fixtureId: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this fixture?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    const { error: deleteError } = await supabase
      .from("fixtures")
      .delete()
      .eq("id", fixtureId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setMessage("Fixture deleted.");
    await loadDashboard();
  };

  const logout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/account";
  };

  const cardStyle =
    "rounded-xl border border-slate-700 bg-slate-900 p-5";

  const inputStyle =
    "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-yellow-500";

  const buttonStyle =
    "rounded-lg bg-yellow-500 px-4 py-2 font-semibold text-slate-950 hover:bg-yellow-400 disabled:opacity-50";

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 p-8 text-white">
        <p>Loading PataPlay administration dashboard...</p>
      </main>
    );
  }

  if (error && players.length === 0) {
    return (
      <main className="min-h-screen bg-slate-950 p-8 text-white">
        <h1 className="mb-4 text-2xl font-bold">
          PataPlay Administration
        </h1>
        <p className="mb-5 text-red-400">{error}</p>
        <Link href="/account" className="text-yellow-400 underline">
          Return to account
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
              Administration Dashboard
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Welcome, {adminName}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className="rounded-lg border border-slate-700 px-4 py-2 hover:bg-slate-800"
            >
              View Website
            </Link>
            <Link
  href="/admin/monitoring"
  className="rounded-lg border border-blue-500 px-4 py-2 text-blue-300 hover:bg-blue-950"
>
  Monitoring Centre
</Link>

            <button
              onClick={loadDashboard}
              className="rounded-lg border border-slate-700 px-4 py-2 hover:bg-slate-800"
            >
              Refresh
            </button>

            <button onClick={logout} className={buttonStyle}>
              Logout
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-red-800 bg-red-950 p-3 text-red-300">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-lg border border-green-800 bg-green-950 p-3 text-green-300">
            {message}
          </div>
        )}

        {/* PLATFORM OVERVIEW */}

        <section>
          <h2 className="mb-4 text-xl font-bold">
            Platform Overview
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Total Registered Players</p>
              <p className="mt-2 text-3xl font-bold text-yellow-400">
                {playerAccounts.length}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Active Players</p>
              <p className="mt-2 text-3xl font-bold text-green-400">
                {activePlayers}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Suspended Players</p>
              <p className="mt-2 text-3xl font-bold text-red-400">
                {suspendedPlayers}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Total Fixtures</p>
              <p className="mt-2 text-3xl font-bold text-yellow-400">
                {fixtures.length}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Total Bets</p>
              <p className="mt-2 text-3xl font-bold text-yellow-400">
                {bets.length}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Total Demo Stakes</p>
              <p className="mt-2 text-2xl font-bold text-yellow-400">
                {money(totalStakes)}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">
                Combined Demo Wallet Balances
              </p>
              <p className="mt-2 text-2xl font-bold">
                {money(totalWalletBalance)}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Potential Returns</p>
              <p className="mt-2 text-2xl font-bold">
                {money(totalPotentialReturns)}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">Scheduled Fixtures</p>
              <p className="mt-2 text-3xl font-bold">
                {fixtures.filter((f) => f.status === "scheduled").length}
              </p>
            </div>

            <div className={cardStyle}>
              <p className="text-sm text-slate-400">
                Wallet Transactions Loaded
              </p>
              <p className="mt-2 text-3xl font-bold">
                {transactions.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Latest 10 transactions
              </p>
            </div>

          </div>
        </section>

        {/* FIXTURE MANAGEMENT */}

        <section className={cardStyle}>
          <h2 className="mb-5 text-xl font-bold">
            Fixture and Odds Management
          </h2>

          <div className="mb-6 grid gap-4 md:grid-cols-2">

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Home Team
              </label>
              <input
                className={inputStyle}
                value={fixtureForm.home_team}
                onChange={(e) => updateForm("home_team", e.target.value)}
                placeholder="e.g. Arsenal"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Away Team
              </label>
              <input
                className={inputStyle}
                value={fixtureForm.away_team}
                onChange={(e) => updateForm("away_team", e.target.value)}
                placeholder="e.g. Chelsea"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Competition
              </label>
              <input
                className={inputStyle}
                value={fixtureForm.competition}
                onChange={(e) => updateForm("competition", e.target.value)}
                placeholder="e.g. English Premier League"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Kick-off
              </label>
              <input
                type="datetime-local"
                className={inputStyle}
                value={fixtureForm.kickoff_at}
                onChange={(e) => updateForm("kickoff_at", e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Home Odds
              </label>
              <input
                type="number"
                step="0.01"
                className={inputStyle}
                value={fixtureForm.home_odds}
                onChange={(e) => updateForm("home_odds", e.target.value)}
                placeholder="1.85"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Draw Odds
              </label>
              <input
                type="number"
                step="0.01"
                className={inputStyle}
                value={fixtureForm.draw_odds}
                onChange={(e) => updateForm("draw_odds", e.target.value)}
                placeholder="3.60"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-400">
                Away Odds
              </label>
              <input
                type="number"
                step="0.01"
                className={inputStyle}
                value={fixtureForm.away_odds}
                onChange={(e) => updateForm("away_odds", e.target.value)}
                placeholder="4.20"
              />
            </div>

          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={saveFixture}
              disabled={saving}
              className={buttonStyle}
            >
              {saving
                ? "Saving..."
                : editingFixture
                  ? "Update Fixture"
                  : "Add Fixture"}
            </button>

            {editingFixture && (
              <button
                onClick={resetFixtureForm}
                className="rounded-lg border border-slate-600 px-4 py-2 hover:bg-slate-800"
              >
                Cancel Editing
              </button>
            )}
          </div>

          <div className="mt-8 space-y-3">
            <h3 className="font-semibold text-yellow-400">
              Existing Fixtures
            </h3>

            {fixtures.length === 0 && (
              <p className="text-sm text-slate-400">
                No fixtures have been added.
              </p>
            )}

            {fixtures.map((fixture) => (
              <div
                key={fixture.id}
                className="rounded-lg border border-slate-800 bg-slate-950 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">
                      {fixture.home_team} vs {fixture.away_team}
                    </p>
                    <p className="mt-1 text-sm text-slate-400">
                      {fixture.competition || "Competition not specified"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(fixture.kickoff_at)}
                    </p>
                    <p className="mt-2 text-sm text-yellow-400">
                      Home: {fixture.home_odds} | Draw: {fixture.draw_odds} | Away: {fixture.away_odds}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Status: {fixture.status}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => startEditingFixture(fixture)}
                      className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => deleteFixture(fixture.id)}
                      className="rounded-lg border border-red-800 px-3 py-2 text-sm text-red-400 hover:bg-red-950"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PLAYER MANAGEMENT */}

        <section className={cardStyle}>
          <h2 className="mb-4 text-xl font-bold">
            Player Management
          </h2>

          <p className="mb-5 text-sm text-slate-400">
            Search player accounts, filter by status and view individual account activity.
          </p>

          <input
            className={inputStyle}
            value={playerSearch}
            onChange={(e) => setPlayerSearch(e.target.value)}
            placeholder="Search by player name or account ID..."
          />

          <div className="mt-4 flex flex-wrap gap-2">

            <button
              onClick={() => setPlayerStatusFilter("all")}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                playerStatusFilter === "all"
                  ? "bg-yellow-500 text-slate-950"
                  : "border border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              All Players ({playerAccounts.length})
            </button>

            <button
              onClick={() => setPlayerStatusFilter("active")}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                playerStatusFilter === "active"
                  ? "bg-green-600 text-white"
                  : "border border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Active ({activePlayers})
            </button>

            <button
              onClick={() => setPlayerStatusFilter("suspended")}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                playerStatusFilter === "suspended"
                  ? "bg-red-600 text-white"
                  : "border border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Suspended ({suspendedPlayers})
            </button>

          </div>

          <div className="mt-5 space-y-2">

            {filteredPlayers.map((player) => (
              <button
                key={player.id}
                onClick={() =>
                  setSelectedPlayer(
                    selectedPlayer === player.id ? "" : player.id
                  )
                }
                className={`w-full rounded-lg border p-4 text-left ${
                  selectedPlayer === player.id
                    ? "border-yellow-500 bg-slate-800"
                    : "border-slate-800 bg-slate-950 hover:bg-slate-800"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {player.display_name || "Player"}
                  </span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      player.account_status === "suspended"
                        ? "bg-red-950 text-red-300"
                        : "bg-green-950 text-green-300"
                    }`}
                  >
                    {player.account_status === "suspended"
                      ? "SUSPENDED"
                      : "ACTIVE"}
                  </span>
                </div>

                <p className="mt-1 break-all text-xs text-slate-500">
                  Account ID: {player.id}
                </p>
              </button>
            ))}

            {filteredPlayers.length === 0 && (
              <p className="rounded-lg border border-slate-800 p-4 text-sm text-slate-400">
                No matching players found. Try another search or status filter.
              </p>
            )}

          </div>

          {/* SELECTED PLAYER DETAILS */}

          {selectedPlayerRecord && (
            <div className="mt-6 rounded-xl border border-yellow-600/50 bg-slate-950 p-5">

              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-yellow-400">
                  Player Profile
                </h3>

                <button
                  onClick={() => setSelectedPlayer("")}
                  className="rounded-lg border border-slate-700 px-3 py-1 text-sm hover:bg-slate-800"
                >
                  Close Profile
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">

                <div>
                  <p className="text-sm text-slate-400">Player Name</p>
                  <p className="font-semibold">
                    {selectedPlayerRecord.display_name || "Player"}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-slate-400">Account Role</p>
                  <p className="font-semibold">
                    {selectedPlayerRecord.role}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-slate-400">Account Status</p>
                  <p
                    className={`font-bold ${
                      selectedPlayerRecord.account_status === "suspended"
                        ? "text-red-400"
                        : "text-green-400"
                    }`}
                  >
                    {selectedPlayerRecord.account_status === "suspended"
                      ? "SUSPENDED"
                      : "ACTIVE"}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-slate-400">Virtual Wallet Balance</p>
                  <p className="font-semibold text-yellow-400">
                    {money(Number(selectedPlayerWallet?.balance || 0))}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-slate-400">Total Bets</p>
                  <p className="font-semibold">
                    {selectedPlayerBets.length}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-slate-400">Registration Date</p>
                  <p className="font-semibold">
                    {formatDate(selectedPlayerRecord.created_at)}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-sm text-slate-400">Account ID</p>
                  <p className="break-all text-xs">
                    {selectedPlayerRecord.id}
                  </p>
                </div>

              </div>

              {/* ACCOUNT CONTROLS */}

              {selectedPlayerRecord.role === "player" && (
                <div className="mt-6 rounded-lg border border-slate-700 bg-slate-900 p-4">
                  <h4 className="mb-2 font-semibold">
                    Account Controls
                  </h4>

                  <p className="mb-4 text-sm text-slate-400">
                    Suspended players can log in and view their records,
                    but cannot perform permitted betting or wallet activities.
                  </p>

                  {selectedPlayerRecord.account_status === "active" ? (
                    <button
                      onClick={() =>
                        changePlayerStatus(selectedPlayerRecord, "suspended")
                      }
                      disabled={savingPlayerStatus}
                      className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                    >
                      {savingPlayerStatus ? "Please wait..." : "Suspend Account"}
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        changePlayerStatus(selectedPlayerRecord, "active")
                      }
                      disabled={savingPlayerStatus}
                      className="rounded-lg bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-500 disabled:opacity-50"
                    >
                      {savingPlayerStatus ? "Please wait..." : "Reactivate Account"}
                    </button>
                  )}
                </div>
              )}

              {/* BETTING HISTORY */}

              <div className="mt-7">
                <h4 className="mb-3 font-semibold">
                  Player Betting History
                </h4>

                {selectedPlayerBets.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    This player has not placed any bets.
                  </p>
                ) : (
                  <div className="space-y-3">

                    {selectedPlayerBets.map((bet) => {
                      const betSelections = selections.filter(
                        (selection) => selection.bet_id === bet.id
                      );

                      return (
                        <div
                          key={bet.id}
                          className="rounded-lg border border-slate-800 p-3"
                        >
                          <div className="grid gap-2 sm:grid-cols-2">

                            <p className="text-sm">
                              Stake:{" "}
                              <span className="font-semibold">
                                {money(Number(bet.stake))}
                              </span>
                            </p>

                            <p className="text-sm">
                              Combined Odds:{" "}
                              <span className="font-semibold">
                                {Number(bet.combined_odds).toFixed(2)}
                              </span>
                            </p>

                            <p className="text-sm">
                              Potential Return:{" "}
                              <span className="font-semibold">
                                {money(Number(bet.potential_return))}
                              </span>
                            </p>

                            <p className="text-sm">
                              Status:{" "}
                              <span className="font-semibold text-yellow-400">
                                {bet.status}
                              </span>
                            </p>

                          </div>

                          <p className="mt-2 text-xs text-slate-500">
                            {formatDate(bet.created_at)}
                          </p>

                          {betSelections.length > 0 && (
                            <div className="mt-3 border-t border-slate-800 pt-3">
                              <p className="mb-2 text-xs font-semibold text-slate-400">
                                Selections
                              </p>

                              {betSelections.map((selection) => {
                                const fixture = fixtures.find(
                                  (f) => f.id === selection.fixture_id
                                );

                                return (
                                  <p
                                    key={selection.id}
                                    className="mb-1 text-sm text-slate-300"
                                  >
                                    {fixture
                                      ? `${fixture.home_team} vs ${fixture.away_team}`
                                      : "Fixture"}{" "}
                                    — {selection.selection} @ {selection.odds}
                                  </p>
                                );
                              })}
                            </div>
                          )}

                        </div>
                      );
                    })}

                  </div>
                )}
              </div>

              {/* INDIVIDUAL WALLET TRANSACTIONS */}

              <div className="mt-8 border-t border-slate-800 pt-6">
                <h4 className="mb-3 font-semibold text-yellow-400">
                  Individual Wallet Transaction History
                </h4>

                {playerTransactionsLoading ? (
                  <p className="text-sm text-slate-400">
                    Loading player transactions...
                  </p>
                ) : playerTransactionsError ? (
                  <p className="text-sm text-red-400">
                    {playerTransactionsError}
                  </p>
                ) : playerTransactions.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No wallet transactions found for this player.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="border-b border-slate-700 text-slate-400">
                        <tr>
                          <th className="p-3">Type</th>
                          <th className="p-3">Amount</th>
                          <th className="p-3">Balance After</th>
                          <th className="p-3">Description</th>
                          <th className="p-3">Date</th>
                        </tr>
                      </thead>

                      <tbody>
                        {playerTransactions.map((transaction) => (
                          <tr
                            key={transaction.id}
                            className="border-b border-slate-800"
                          >
                            <td className="p-3">
                              {transaction.transaction_type}
                            </td>
                            <td className="p-3 text-yellow-400">
                              {money(Number(transaction.amount))}
                            </td>
                            <td className="p-3">
                              {money(Number(transaction.balance_after))}
                            </td>
                            <td className="p-3 text-slate-400">
                              {transaction.description || "—"}
                            </td>
                            <td className="p-3 text-slate-400">
                              {formatDate(transaction.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>
          )}

        </section>

        {/* RECENT BETTING ACTIVITY */}

        <section className={cardStyle}>
          <h2 className="mb-4 text-xl font-bold">
            Recent Betting Activity
          </h2>

          {bets.length === 0 ? (
            <p className="text-sm text-slate-400">
              No bets have been placed yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="p-3">Player</th>
                    <th className="p-3">Stake</th>
                    <th className="p-3">Odds</th>
                    <th className="p-3">Potential Return</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Date</th>
                  </tr>
                </thead>

                <tbody>
                  {bets.slice(0, 20).map((bet) => {
                    const player = players.find(
                      (p) => p.id === bet.user_id
                    );

                    return (
                      <tr
                        key={bet.id}
                        className="border-b border-slate-800"
                      >
                        <td className="p-3">
                          {player?.display_name || "Unknown"}
                        </td>
                        <td className="p-3">
                          {money(Number(bet.stake))}
                        </td>
                        <td className="p-3">
                          {Number(bet.combined_odds).toFixed(2)}
                        </td>
                        <td className="p-3">
                          {money(Number(bet.potential_return))}
                        </td>
                        <td className="p-3 text-yellow-400">
                          {bet.status}
                        </td>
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

        {/* RECENT WALLET TRANSACTIONS */}

        <section className={cardStyle}>
          <h2 className="mb-4 text-xl font-bold">
            Recent Wallet Transactions
          </h2>

          {transactions.length === 0 ? (
            <p className="text-sm text-slate-400">
              No wallet transactions found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="p-3">Type</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Balance After</th>
                    <th className="p-3">Description</th>
                    <th className="p-3">Date</th>
                  </tr>
                </thead>

                <tbody>
                  {transactions.map((transaction) => (
                    <tr
                      key={transaction.id}
                      className="border-b border-slate-800"
                    >
                      <td className="p-3">
                        {transaction.transaction_type}
                      </td>
                      <td className="p-3">
                        {money(Number(transaction.amount))}
                      </td>
                      <td className="p-3">
                        {money(Number(transaction.balance_after))}
                      </td>
                      <td className="p-3 text-slate-400">
                        {transaction.description || "—"}
                      </td>
                      <td className="p-3 text-slate-400">
                        {formatDate(transaction.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-3 text-xs text-slate-500">
            Showing the latest 10 transactions across the platform.
          </p>
        </section>

        <footer className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">
          PataPlay Administration · Demo platform · Virtual credits only
        </footer>

      </div>
    </main>
  );
}
