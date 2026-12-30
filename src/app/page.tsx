"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Profile = {
  display_name: string | null;
  role: string;
  account_status: "active" | "suspended";
  phone_number: string | null;
};

type Wallet = {
  id: string;
  balance: number;
};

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
};

type Selection = {
  fixture_id: string;
  selection: "Home" | "Draw" | "Away";
};

type Bet = {
  id: string;
  stake: number;
  combined_odds: number;
  potential_return: number;
  status: string;
  created_at: string;
};

type BetSelection = {
  id: string;
  bet_id: string;
  fixture_id: string;
  selection: string;
  odds: number;
};

type Transaction = {
  id: string;
  transaction_type: string;
  amount: number;
  balance_after: number;
  description: string | null;
  phone_number: string | null;
  created_at: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const dateTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Time unavailable";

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

function getTransactionDetails(type: string) {
  switch (type) {
    case "demo_credit":
    case "demo_deposit":
      return {
        label: "Demo Deposit",
        color: "bg-green-500/10 text-green-400",
        amountColor: "text-green-400",
        sign: "+",
      };

    case "demo_withdrawal":
      return {
        label: "Demo Withdrawal",
        color: "bg-red-500/10 text-red-400",
        amountColor: "text-red-400",
        sign: "−",
      };

    case "demo_bet":
      return {
        label: "Demo Bet",
        color: "bg-orange-500/10 text-orange-400",
        amountColor: "text-orange-400",
        sign: "−",
      };

    case "demo_payout":
      return {
        label: "Demo Payout",
        color: "bg-green-500/10 text-green-400",
        amountColor: "text-green-400",
        sign: "+",
      };

    default:
      return {
        label: type.replaceAll("_", " "),
        color: "bg-blue-500/10 text-blue-300",
        amountColor: "text-white",
        sign: "",
      };
  }
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<"home" | "account">("home");

  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);

  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [bets, setBets] = useState<Bet[]>([]);
  const [betSelections, setBetSelections] = useState<BetSelection[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [slip, setSlip] = useState<Selection[]>([]);
  const [stake, setStake] = useState("");

  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");

  const [registeredPhone, setRegisteredPhone] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [editingPhone, setEditingPhone] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);

  const [depositPhoneChoice, setDepositPhoneChoice] =
    useState("registered");
  const [withdrawPhoneChoice, setWithdrawPhoneChoice] =
    useState("registered");

  const [depositOtherPhone, setDepositOtherPhone] = useState("");
  const [withdrawOtherPhone, setWithdrawOtherPhone] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [aviatorResult, setAviatorResult] = useState<number | null>(null);
  const [aviatorPlaying, setAviatorPlaying] = useState(false);

  const suspended = profile?.account_status === "suspended";
  const isPlayer = profile?.role === "player";

  const canBet =
    !!user &&
    !!profile &&
    isPlayer &&
    profile.account_status === "active";

  const canManageWallet =
    !!user &&
    !!profile &&
    isPlayer &&
    profile.account_status === "active";

  // LOAD FIXTURES, ACCOUNT, WALLET AND HISTORY
  const loadData = useCallback(async (userId: string | null) => {
    setError("");

    const fixtureResult = await supabase
      .from("fixtures")
      .select(
        "id,home_team,away_team,competition,kickoff_at,home_odds,draw_odds,away_odds,status"
      )
      .eq("status", "scheduled")
      .order("kickoff_at", {
        ascending: true,
        nullsFirst: false,
      });

    if (fixtureResult.error) {
      setError("Unable to load fixtures: " + fixtureResult.error.message);
      setFixtures([]);
    } else {
      setFixtures((fixtureResult.data ?? []) as Fixture[]);
    }

    if (!userId) {
      setProfile(null);
      setWallet(null);
      setBets([]);
      setBetSelections([]);
      setTransactions([]);
      setRegisteredPhone("");
      setPhoneInput("");
      return;
    }

    const [profileResult, walletResult, betsResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("display_name,role,account_status,phone_number")
        .eq("id", userId)
        .maybeSingle(),

      supabase
        .from("wallets")
        .select("id,balance")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),

      supabase
        .from("bets")
        .select(
          "id,stake,combined_odds,potential_return,status,created_at"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    if (profileResult.error) {
      setError("Unable to load account details.");
      setProfile(null);
    } else {
      const loadedProfile = profileResult.data as Profile | null;

      setProfile(loadedProfile);

      const phone = loadedProfile?.phone_number || "";
      setRegisteredPhone(phone);
      setPhoneInput(phone);
    }

    if (walletResult.error) {
      setError("Unable to load wallet balance.");
      setWallet(null);
    } else {
      setWallet(walletResult.data as Wallet | null);
    }

    if (walletResult.data?.id) {
      const { data, error: transactionError } = await supabase
        .from("wallet_transactions")
        .select(
          "id,transaction_type,amount,balance_after,description,phone_number,created_at"
        )
        .eq("wallet_id", walletResult.data.id)
        .order("created_at", { ascending: false })
        .limit(20);

      if (transactionError) {
        setError("Unable to load wallet transaction history.");
        setTransactions([]);
      } else {
        setTransactions((data ?? []) as Transaction[]);
      }
    } else {
      setTransactions([]);
    }

    if (betsResult.error) {
      setError("Unable to load betting history.");
      setBets([]);
      setBetSelections([]);
    } else {
      const loadedBets = (betsResult.data ?? []) as Bet[];
      setBets(loadedBets);

      if (loadedBets.length > 0) {
        const betIds = loadedBets.map((bet) => bet.id);

        const { data, error: selectionError } = await supabase
          .from("bet_selections")
          .select("id,bet_id,fixture_id,selection,odds")
          .in("bet_id", betIds);

        if (selectionError) {
          setError("Unable to load bet selections.");
          setBetSelections([]);
        } else {
          setBetSelections((data ?? []) as BetSelection[]);
        }
      } else {
        setBetSelections([]);
      }
    }
  }, []);

  // AUTHENTICATION
  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (!mounted) return;

      if (sessionError) {
        setError("Unable to check your login session.");
      }

      setUser(data.session?.user ?? null);
      setLoading(false);
    }

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      const nextUser = session?.user ?? null;

      setUser(nextUser);
      setActiveTab("home");
      setSlip([]);
      setStake("");
      setMessage("");
      setError("");
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      void loadData(user?.id ?? null);
    }
  }, [user, loading, loadData]);

  // ODDS AND BETTING SLIP
  const getOdds = (
    fixture: Fixture,
    selection: Selection["selection"]
  ) => {
    if (selection === "Home") return Number(fixture.home_odds);
    if (selection === "Draw") return Number(fixture.draw_odds);
    return Number(fixture.away_odds);
  };

  const combinedOdds = slip.reduce((total, item) => {
    const fixture = fixtures.find(
      (f) => f.id === item.fixture_id
    );

    return fixture
      ? total * getOdds(fixture, item.selection)
      : total;
  }, 1);

  const stakeAmount = Number(stake);

  const potentialReturn =
    stakeAmount > 0 ? stakeAmount * combinedOdds : 0;

  function addSelection(
    fixture: Fixture,
    selection: Selection["selection"]
  ) {
    if (!canBet) return;

    setSlip((previous) => {
      const existing = previous.find(
        (item) => item.fixture_id === fixture.id
      );

      if (existing?.selection === selection) {
        return previous.filter(
          (item) => item.fixture_id !== fixture.id
        );
      }

      if (existing) {
        return previous.map((item) =>
          item.fixture_id === fixture.id
            ? { ...item, selection }
            : item
        );
      }

      return [
        ...previous,
        {
          fixture_id: fixture.id,
          selection,
        },
      ];
    });

    setMessage("");
    setError("");
  }

  function removeSelection(fixtureId: string) {
    setSlip((previous) =>
      previous.filter((item) => item.fixture_id !== fixtureId)
    );
  }

  // PLACE DEMO BET
  async function placeBet() {
    setError("");
    setMessage("");

    if (!user) {
      setError("Please log in before placing a demo bet.");
      return;
    }

    if (!canBet) {
      setError(
        suspended
          ? "Your account is suspended. Betting is unavailable."
          : "This account is not authorised to place player bets."
      );
      return;
    }

    if (slip.length === 0) {
      setError("Please select at least one match.");
      return;
    }

    if (
      !Number.isFinite(stakeAmount) ||
      stakeAmount <= 0 ||
      stakeAmount > 1000000 ||
      Math.round(stakeAmount * 100) !== stakeAmount * 100
    ) {
      setError("Enter a valid stake between 0.01 and 1,000,000.");
      return;
    }

    if (!wallet || stakeAmount > Number(wallet.balance)) {
      setError("Insufficient demo wallet balance.");
      return;
    }

    setSubmitting(true);

    try {
      const selections = slip.map((item) => ({
        fixture_id: item.fixture_id,
        selection: item.selection,
      }));

      const { error: betError } = await supabase.rpc(
        "place_demo_bet",
        {
          p_stake: stakeAmount,
          p_selections: selections,
        }
      );

      if (betError) throw betError;

      setMessage("Your demo bet has been placed successfully!");
      setSlip([]);
      setStake("");

      await loadData(user.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to place your demo bet."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // SAVE OR CHANGE PHONE NUMBER
  async function handleSavePhone() {
    setError("");
    setMessage("");

    if (!user) {
      setError("Please log in first.");
      return;
    }

    if (!canManageWallet) {
      setError("Your account cannot update its phone number.");
      return;
    }

    const normalizedPhone = normalizeKenyanPhone(phoneInput);

    if (!normalizedPhone) {
      setError(
        "Enter a valid Kenyan number, for example 0712345678 or +254712345678."
      );
      return;
    }

    setSavingPhone(true);

    try {
      const { error: phoneError } = await supabase.rpc(
        "update_player_phone",
        {
          p_phone_number: normalizedPhone,
        }
      );

      if (phoneError) throw phoneError;

      setRegisteredPhone(normalizedPhone);
      setPhoneInput(normalizedPhone);
      setEditingPhone(false);

      setMessage("Your registered phone number has been saved.");

      await loadData(user.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your phone number."
      );
    } finally {
      setSavingPhone(false);
    }
  }

  // SIMULATED WALLET OPERATIONS
  async function handleWalletAction(
    action: "deposit" | "withdraw"
  ) {
    setError("");
    setMessage("");

    if (!user) {
      setError("Please log in first.");
      return;
    }

    if (!canManageWallet) {
      setError(
        "Your account is not authorised for wallet operations."
      );
      return;
    }

    if (!registeredPhone) {
      setError(
        "Please register and save your phone number first."
      );
      return;
    }

    const rawAmount =
      action === "deposit"
        ? depositAmount
        : withdrawAmount;

    const amount = Number(rawAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1000000 ||
      Math.round(amount * 100) !== amount * 100
    ) {
      setError(
        "Enter a valid amount between 0.01 and 1,000,000."
      );
      return;
    }

    if (
      action === "withdraw" &&
      amount > Number(wallet?.balance ?? 0)
    ) {
      setError("Insufficient virtual credits in your wallet.");
      return;
    }

    const phoneChoice =
      action === "deposit"
        ? depositPhoneChoice
        : withdrawPhoneChoice;

    const otherPhone =
      action === "deposit"
        ? depositOtherPhone
        : withdrawOtherPhone;

    const selectedPhone =
      phoneChoice === "registered"
        ? registeredPhone
        : normalizeKenyanPhone(otherPhone);

    if (!selectedPhone) {
      setError(
        "Enter a valid alternative Kenyan phone number, for example 0712345678."
      );
      return;
    }

    setProcessing(true);

    try {
      const { data, error: walletError } = await supabase.rpc(
        "manage_demo_wallet",
        {
          p_action: action,
          p_amount: amount,
          p_phone_number: selectedPhone,
        }
      );

      if (walletError) throw walletError;

      if (action === "deposit") {
        setDepositAmount("");
        setDepositOtherPhone("");

        setMessage(
          `Demo deposit successful! Your new balance is KSh ${money(Number(data))}.`
        );
      } else {
        setWithdrawAmount("");
        setWithdrawOtherPhone("");

        setMessage(
          `Demo withdrawal successful! Your new balance is KSh ${money(Number(data))}.`
        );
      }

      await loadData(user.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The wallet operation could not be completed."
      );
    } finally {
      setProcessing(false);
    }
  }

  // LOGOUT
  async function logout() {
    setError("");
    setMessage("");

    const { error: logoutError } =
      await supabase.auth.signOut();

    if (logoutError) {
      setError(logoutError.message);
      return;
    }

    setUser(null);
    setProfile(null);
    setWallet(null);
    setSlip([]);
    setStake("");
    setActiveTab("home");

    setMessage("You have logged out.");
  }

  // AVIATOR ILLUSTRATIVE SIMULATION
  function playAviatorDemo() {
    if (aviatorPlaying) return;

    setAviatorPlaying(true);
    setAviatorResult(null);

    const result = Number(
      (1 + Math.random() * 9).toFixed(2)
    );

    window.setTimeout(() => {
      setAviatorResult(result);
      setAviatorPlaying(false);
    }, 1200);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#07111f] text-white">
        Loading PataPlay...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-white">

      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#091727] shadow-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">

          <Link href="/" className="text-3xl font-black">
            PATA<span className="text-yellow-400">PLAY</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-2">

            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className={`rounded-lg px-5 py-3 text-sm font-black transition ${
                activeTab === "home"
                  ? "bg-yellow-400 text-black"
                  : "text-gray-300 hover:bg-white/10"
              }`}
            >
              <span className="mr-2">⌂</span>
              Home
            </button>

            {user && (
              <button
                type="button"
                onClick={() => setActiveTab("account")}
                className={`rounded-lg px-5 py-3 text-sm font-black transition ${
                  activeTab === "account"
                    ? "bg-yellow-400 text-black"
                    : "text-gray-300 hover:bg-white/10"
                }`}
              >
                <span className="mr-2">♙</span>
                My Account
              </button>
            )}

            {profile?.role === "admin" && (
              <Link
                href="/admin"
                className="rounded-lg border border-blue-400 px-4 py-3 text-sm font-bold text-blue-300 hover:bg-blue-950"
              >
                Admin Dashboard
              </Link>
            )}

            {user ? (
              <button
                type="button"
                onClick={logout}
                className="rounded-lg bg-red-600 px-4 py-3 text-sm font-bold hover:bg-red-700"
              >
                Logout
              </button>
            ) : (
              <Link
                href="/account"
                className="rounded-lg bg-yellow-400 px-4 py-3 text-sm font-bold text-black hover:bg-yellow-300"
              >
                Login / Register
              </Link>
            )}

          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">

        {/* WELCOME SECTION */}
        {activeTab === "home" && (
          <>
            <section className="mb-8 rounded-2xl border border-yellow-400/20 bg-gradient-to-r from-[#102238] to-[#172a3d] p-8">

              <p className="text-sm font-bold uppercase tracking-widest text-yellow-400">
                Play. Experience. Enjoy.
              </p>

              <h1 className="mt-3 text-4xl font-black md:text-5xl">
                Welcome to PataPlay
              </h1>

              <p className="mt-4 max-w-2xl text-gray-300">
                Explore match fixtures, select your outcomes and enjoy
                the PataPlay virtual betting experience.
              </p>

              <p className="mt-4 text-xs text-gray-500">
                Demo platform. Fixtures and odds are sample data, not
                live feeds. All credits are virtual and have no monetary value.
              </p>
            </section>
          </>
        )}

        {/* ACCOUNT WARNINGS */}
        {suspended && (
          <section className="mb-6 rounded-xl border border-red-600 bg-red-950/70 p-5">
            <h2 className="text-xl font-black text-red-300">
              ACCOUNT SUSPENDED
            </h2>

            <p className="mt-2 text-sm leading-6 text-red-200">
              Your account is currently suspended. You may view
              available fixtures and account records, but you cannot
              place demo bets or perform wallet transactions.
              Please contact the administrator.
            </p>
          </section>
        )}

        {user && profile?.role !== "player" && (
          <section className="mb-6 rounded-xl border border-blue-500/30 bg-blue-950/40 p-4 text-sm text-blue-200">
            You are signed in with an administrator or non-player
            account. Player betting and wallet operations are available
            only to active player accounts.
          </section>
        )}

        {!user && (
          <section className="mb-6 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-200">
            You are browsing as a guest. Please{" "}
            <Link
              href="/account"
              className="font-bold underline"
            >
              log in or register
            </Link>{" "}
            to use your virtual demo wallet and betting slip.
          </section>
        )}

        {/* NOTIFICATIONS */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300">
            {message}
          </div>
        )}

        {/* MY ACCOUNT TAB */}
        {activeTab === "account" && user && (
          <>
            {/* QUICK ACCOUNT SUMMARY */}
            <section className="mb-8 grid gap-5 md:grid-cols-3">

              <div className="rounded-xl border border-white/10 bg-[#102238] p-5">
                <p className="text-sm text-gray-400">
                  Account
                </p>

                <p className="mt-2 text-xl font-bold">
                  {profile?.display_name || "Player"}
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  {profile?.role || "Loading account type"}
                </p>
              </div>

              <div className="rounded-xl border border-yellow-400/20 bg-[#102238] p-5">
                <p className="text-sm text-gray-400">
                  Virtual wallet balance
                </p>

                <p className="mt-2 text-2xl font-black text-yellow-400">
                  {wallet
                    ? `KSh ${money(Number(wallet.balance))}`
                    : "Unavailable"}
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  Virtual credits only
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#102238] p-5">
                <p className="text-sm text-gray-400">
                  Account status
                </p>

                <p
                  className={`mt-2 text-xl font-black ${
                    suspended
                      ? "text-red-400"
                      : profile?.account_status === "active"
                        ? "text-green-400"
                        : "text-gray-400"
                  }`}
                >
                  {profile?.account_status?.toUpperCase() ??
                    "NOT SIGNED IN"}
                </p>
              </div>
            </section>

            {/* MY ACCOUNT SECTION */}
            <section className="mb-10">

              <div className="mb-6 border-b border-white/10 pb-5">
                <h2 className="text-3xl font-black">
                  My Account
                </h2>

                <p className="mt-2 text-sm text-gray-400">
                  Manage your player details, phone number and virtual wallet.
                </p>
              </div>

              {/* PLAYER DETAILS AND PHONE */}
              <div className="mb-8 grid gap-5 md:grid-cols-2">

                <div className="rounded-xl border border-white/10 bg-[#102238] p-6">
                  <h3 className="mb-5 text-xl font-black">
                    Player Details
                  </h3>

                  <div className="space-y-4">

                    <div>
                      <p className="text-xs text-gray-500">
                        Full name
                      </p>

                      <p className="mt-1 font-semibold">
                        {profile?.display_name || "Not provided"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Email address
                      </p>

                      <p className="mt-1 break-all font-semibold">
                        {user.email || "Not available"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Account type
                      </p>

                      <p className="mt-1 font-semibold capitalize">
                        {profile?.role || "Unknown"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Account status
                      </p>

                      <span
                        className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-black ${
                          suspended
                            ? "bg-red-500/20 text-red-400"
                            : profile?.account_status === "active"
                              ? "bg-green-500/20 text-green-400"
                              : "bg-gray-500/20 text-gray-300"
                        }`}
                      >
                        {profile?.account_status?.toUpperCase() ||
                          "UNKNOWN"}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Account ID
                      </p>

                      <p className="mt-1 break-all font-mono text-xs text-gray-300">
                        {user.id}
                      </p>
                    </div>

                  </div>
                </div>

                {/* PHONE NUMBER */}
                <div className="rounded-xl border border-blue-500/30 bg-[#102238] p-6">

                  <h3 className="text-xl font-black">
                    Registered Phone Number
                  </h3>

                  <p className="mt-2 text-sm text-gray-400">
                    Your registered Kenyan mobile number.
                  </p>

                  {!editingPhone ? (
                    <>
                      <p className="mt-5 text-2xl font-black text-blue-300">
                        {registeredPhone || "Not registered"}
                      </p>

                      <button
                        type="button"
                        onClick={() => {
                          setPhoneInput(registeredPhone);
                          setEditingPhone(true);
                          setError("");
                          setMessage("");
                        }}
                        disabled={
                          !canManageWallet ||
                          savingPhone
                        }
                        className="mt-5 rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold hover:bg-blue-700 disabled:opacity-40"
                      >
                        {registeredPhone
                          ? "Change Phone Number"
                          : "Add Phone Number"}
                      </button>
                    </>
                  ) : (
                    <>
                      <label className="mt-5 block text-sm font-semibold text-gray-300">
                        Kenyan mobile number
                      </label>

                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) =>
                          setPhoneInput(e.target.value)
                        }
                        placeholder="0712345678"
                        maxLength={16}
                        disabled={savingPhone}
                        className="mt-2 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-blue-500 disabled:opacity-40"
                      />

                      <p className="mt-2 text-xs text-gray-500">
                        Example: 0712345678, 0112345678 or +254712345678.
                      </p>

                      <div className="mt-5 flex flex-wrap gap-3">

                        <button
                          type="button"
                          onClick={handleSavePhone}
                          disabled={savingPhone}
                          className="rounded-lg bg-green-600 px-5 py-3 text-sm font-bold hover:bg-green-700 disabled:opacity-40"
                        >
                          {savingPhone
                            ? "SAVING..."
                            : "SAVE NUMBER"}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPhoneInput(registeredPhone);
                            setEditingPhone(false);
                          }}
                          disabled={savingPhone}
                          className="rounded-lg border border-white/20 px-5 py-3 text-sm font-bold text-gray-300 hover:bg-white/5"
                        >
                          Cancel
                        </button>

                      </div>
                    </>
                  )}

                  <p className="mt-5 text-xs text-gray-500">
                    You can use this number or enter another number
                    when recording a simulated wallet transaction.
                  </p>
                </div>
              </div>

              {/* WALLET BALANCE */}
              <section className="mb-8 rounded-xl border border-yellow-400/30 bg-gradient-to-br from-[#172a3d] to-[#102238] p-6">

                <p className="text-sm font-semibold text-gray-400">
                  Available Virtual Wallet Balance
                </p>

                <h3 className="mt-5 break-words text-4xl font-black text-yellow-400">
                  KSh{" "}
                  {wallet
                    ? money(Number(wallet.balance))
                    : "Unavailable"}
                </h3>

                <p className="mt-3 text-sm text-gray-400">
                  Your current virtual demo credits.
                </p>

                <div className="mt-6 rounded-lg bg-black/20 p-4">
                  <p className="text-xs leading-6 text-gray-400">
                    This is a simulated wallet. Credits have no cash
                    value and cannot be converted into real money.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => user && loadData(user.id)}
                  disabled={processing}
                  className="mt-5 rounded-lg border border-yellow-400/40 px-4 py-2 text-sm font-bold text-yellow-400 hover:bg-yellow-400/10 disabled:opacity-40"
                >
                  Refresh Balance
                </button>
              </section>

              {/* DEMO DEPOSIT AND WITHDRAWAL */}
              <section className="mb-8 grid gap-6 md:grid-cols-2">

                {/* DEPOSIT */}
                <div className="rounded-xl border border-green-500/30 bg-[#102238] p-6">

                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-500/20 text-xl text-green-400">
                      +
                    </span>

                    <div>
                      <h3 className="text-xl font-black">
                        Deposit Credits
                      </h3>

                      <p className="text-xs text-gray-400">
                        Simulated demo deposit
                      </p>
                    </div>
                  </div>

                  <label className="mt-6 block text-sm font-semibold text-gray-300">
                    Amount (KSh virtual credits)
                  </label>

                  <input
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) =>
                      setDepositAmount(e.target.value)
                    }
                    disabled={
                      !canManageWallet ||
                      processing
                    }
                    placeholder="Enter amount"
                    className="mt-2 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-green-500 disabled:opacity-40"
                  />

                  <label className="mt-5 block text-sm font-semibold text-gray-300">
                    Phone number to record
                  </label>

                  <select
                    value={depositPhoneChoice}
                    onChange={(e) =>
                      setDepositPhoneChoice(e.target.value)
                    }
                    disabled={
                      !canManageWallet ||
                      processing ||
                      !registeredPhone
                    }
                    className="mt-2 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-green-500 disabled:opacity-40"
                  >
                    <option value="registered">
                      Registered number ({registeredPhone || "Not available"})
                    </option>

                    <option value="other">
                      Use another phone number
                    </option>
                  </select>

                  {depositPhoneChoice === "other" && (
                    <input
                      type="tel"
                      value={depositOtherPhone}
                      onChange={(e) =>
                        setDepositOtherPhone(e.target.value)
                      }
                      placeholder="Enter alternative number"
                      maxLength={16}
                      disabled={
                        !canManageWallet ||
                        processing
                      }
                      className="mt-3 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-green-500 disabled:opacity-40"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleWalletAction("deposit")
                    }
                    disabled={
                      !canManageWallet ||
                      processing ||
                      !depositAmount ||
                      !registeredPhone
                    }
                    className="mt-5 w-full rounded-lg bg-green-600 p-3 font-black hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {processing
                      ? "PROCESSING..."
                      : "ADD DEMO CREDITS"}
                  </button>

                  <p className="mt-3 text-xs text-gray-500">
                    No real payment is collected. This only adds simulated credits.
                  </p>
                </div>

                {/* WITHDRAWAL */}
                <div className="rounded-xl border border-red-500/30 bg-[#102238] p-6">

                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/20 text-xl text-red-400">
                      −
                    </span>

                    <div>
                      <h3 className="text-xl font-black">
                        Withdraw Credits
                      </h3>

                      <p className="text-xs text-gray-400">
                        Simulated demo withdrawal
                      </p>
                    </div>
                  </div>

                  <label className="mt-6 block text-sm font-semibold text-gray-300">
                    Amount (KSh virtual credits)
                  </label>

                  <input
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={withdrawAmount}
                    onChange={(e) =>
                      setWithdrawAmount(e.target.value)
                    }
                    disabled={
                      !canManageWallet ||
                      processing
                    }
                    placeholder="Enter amount"
                    className="mt-2 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-red-500 disabled:opacity-40"
                  />

                  <label className="mt-5 block text-sm font-semibold text-gray-300">
                    Phone number to record
                  </label>

                  <select
                    value={withdrawPhoneChoice}
                    onChange={(e) =>
                      setWithdrawPhoneChoice(e.target.value)
                    }
                    disabled={
                      !canManageWallet ||
                      processing ||
                      !registeredPhone
                    }
                    className="mt-2 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-red-500 disabled:opacity-40"
                  >
                    <option value="registered">
                      Registered number ({registeredPhone || "Not available"})
                    </option>

                    <option value="other">
                      Use another phone number
                    </option>
                  </select>

                  {withdrawPhoneChoice === "other" && (
                    <input
                      type="tel"
                      value={withdrawOtherPhone}
                      onChange={(e) =>
                        setWithdrawOtherPhone(e.target.value)
                      }
                      placeholder="Enter alternative number"
                      maxLength={16}
                      disabled={
                        !canManageWallet ||
                        processing
                      }
                      className="mt-3 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-red-500 disabled:opacity-40"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleWalletAction("withdraw")
                    }
                    disabled={
                      !canManageWallet ||
                      processing ||
                      !withdrawAmount ||
                      !registeredPhone
                    }
                    className="mt-5 w-full rounded-lg bg-red-600 p-3 font-black hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {processing
                      ? "PROCESSING..."
                      : "WITHDRAW DEMO CREDITS"}
                  </button>

                  <p className="mt-3 text-xs text-gray-500">
                    This deducts simulated credits only. No cash payout is made.
                  </p>
                </div>
              </section>

              {/* WALLET TRANSACTION HISTORY */}
              <section className="rounded-xl border border-white/10 bg-[#102238] p-6">

                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-2xl font-black">
                      Wallet Transaction History
                    </h3>

                    <p className="mt-1 text-sm text-gray-400">
                      Your latest 20 recorded wallet transactions.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-300">
                      {transactions.length} records
                    </span>

                    <button
                      type="button"
                      onClick={() => user && loadData(user.id)}
                      disabled={processing}
                      className="rounded-lg border border-blue-400/30 px-3 py-2 text-xs font-bold text-blue-300 hover:bg-blue-500/10 disabled:opacity-40"
                    >
                      Refresh History
                    </button>
                  </div>
                </div>

                {transactions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 py-12 text-center">
                    <p className="font-semibold text-gray-300">
                      No transactions yet
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      Your wallet transactions will appear here.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* DESKTOP TABLE */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[950px] text-left text-sm">

                        <thead>
                          <tr className="border-b border-white/10 text-xs uppercase text-gray-500">
                            <th className="p-3">Date & Time</th>
                            <th className="p-3">Transaction</th>
                            <th className="p-3">Amount</th>
                            <th className="p-3">Balance After</th>
                            <th className="p-3">Phone Number</th>
                            <th className="p-3">Status</th>
                          </tr>
                        </thead>

                        <tbody>
                          {transactions.map((transaction) => {
                            const details = getTransactionDetails(
                              transaction.transaction_type
                            );

                            return (
                              <tr
                                key={transaction.id}
                                className="border-b border-white/5 transition hover:bg-white/[0.03]"
                              >
                                <td className="p-3 text-gray-400">
                                  {dateTime(transaction.created_at)}
                                </td>

                                <td className="p-3">
                                  <div className="font-bold text-white">
                                    {details.label}
                                  </div>

                                  <div className="mt-1 text-xs text-gray-500">
                                    {transaction.description ||
                                      "Wallet transaction"}
                                  </div>
                                </td>

                                <td
                                  className={`p-3 font-black ${details.amountColor}`}
                                >
                                  {details.sign} KSh{" "}
                                  {money(Number(transaction.amount))}
                                </td>

                                <td className="p-3 font-bold text-yellow-400">
                                  KSh{" "}
                                  {money(Number(transaction.balance_after))}
                                </td>

                                <td className="p-3 text-gray-300">
                                  {transaction.phone_number ||
                                    "Not recorded"}
                                </td>

                                <td className="p-3">
                                  <span className="rounded-full bg-green-500/10 px-3 py-1 text-xs font-bold text-green-400">
                                    Recorded
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* MOBILE TRANSACTION CARDS */}
                    <div className="space-y-4 md:hidden">
                      {transactions.map((transaction) => {
                        const details = getTransactionDetails(
                          transaction.transaction_type
                        );

                        return (
                          <div
                            key={transaction.id}
                            className="rounded-xl border border-white/10 bg-[#071727] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">

                              <div>
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-bold ${details.color}`}
                                >
                                  {details.label}
                                </span>

                                <p className="mt-3 text-xs text-gray-400">
                                  {dateTime(transaction.created_at)}
                                </p>
                              </div>

                              <div
                                className={`text-right text-lg font-black ${details.amountColor}`}
                              >
                                {details.sign} KSh{" "}
                                {money(Number(transaction.amount))}
                              </div>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">

                              <div>
                                <p className="text-xs text-gray-500">
                                  Balance After
                                </p>

                                <p className="mt-1 font-bold text-yellow-400">
                                  KSh{" "}
                                  {money(Number(transaction.balance_after))}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Status
                                </p>

                                <p className="mt-1 font-bold text-green-400">
                                  Recorded
                                </p>
                              </div>

                              <div className="col-span-2">
                                <p className="text-xs text-gray-500">
                                  Phone Number
                                </p>

                                <p className="mt-1 text-sm text-gray-300">
                                  {transaction.phone_number ||
                                    "Not recorded"}
                                </p>
                              </div>

                              <div className="col-span-2">
                                <p className="text-xs text-gray-500">
                                  Description
                                </p>

                                <p className="mt-1 text-sm text-gray-300">
                                  {transaction.description ||
                                    "Wallet transaction"}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            </section>
          </>
        )}

        {/* HOME TAB: FIXTURES, BETTING SLIP, AVIATOR AND BETTING HISTORY */}
        {activeTab === "home" && (
          <>
            <div className="grid items-start gap-8 lg:grid-cols-[1fr_360px]">

              {/* FOOTBALL FIXTURES */}
              <section>

                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-black">
                      Football Fixtures
                    </h2>

                    <p className="mt-1 text-sm text-gray-400">
                      Select Home, Draw or Away.
                    </p>
                  </div>

                  <span className="rounded-full bg-blue-500/10 px-4 py-2 text-xs font-bold text-blue-300">
                    {fixtures.length} fixtures
                  </span>
                </div>

                {fixtures.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#102238] p-8 text-center text-gray-400">
                    No scheduled fixtures are currently available.
                  </div>
                ) : (
                  <div className="space-y-4">

                    {fixtures.map((fixture) => {
                      const selected = slip.find(
                        (item) => item.fixture_id === fixture.id
                      );

                      return (
                        <div
                          key={fixture.id}
                          className="rounded-xl border border-white/10 bg-[#102238] p-5"
                        >

                          <div className="mb-4">

                            <p className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                              {fixture.competition || "Football"}
                            </p>

                            <p className="mt-2 text-xs text-gray-500">
                              {dateTime(fixture.kickoff_at)}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                              <h3 className="text-lg font-bold">
                                {fixture.home_team}
                              </h3>

                              <span className="text-sm font-bold text-gray-500">
                                VS
                              </span>

                              <h3 className="text-lg font-bold">
                                {fixture.away_team}
                              </h3>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">

                            {(
                              [
                                ["Home", fixture.home_odds],
                                ["Draw", fixture.draw_odds],
                                ["Away", fixture.away_odds],
                              ] as const
                            ).map(([option, odds]) => {
                              const active =
                                selected?.selection === option;

                              return (
                                <button
                                  key={option}
                                  type="button"
                                  disabled={!canBet}
                                  onClick={() =>
                                    addSelection(fixture, option)
                                  }
                                  className={`rounded-lg border p-3 text-center transition ${
                                    active
                                      ? "border-yellow-400 bg-yellow-400 text-black"
                                      : "border-white/10 bg-[#071727] hover:border-yellow-400"
                                  } disabled:cursor-not-allowed disabled:opacity-40`}
                                >
                                  <span className="block text-xs font-bold">
                                    {option}
                                  </span>

                                  <span className="mt-1 block text-lg font-black">
                                    {Number(odds).toFixed(2)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* BETTING SLIP AND AVIATOR */}
              <aside className="space-y-6">

                {/* BETTING SLIP */}
                <section className="rounded-xl border border-yellow-400/30 bg-[#102238] p-5">

                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-black">
                      Betting Slip
                    </h2>

                    <span className="rounded-full bg-yellow-400 px-3 py-1 text-xs font-black text-black">
                      {slip.length}
                    </span>
                  </div>

                  {slip.length === 0 ? (
                    <p className="py-8 text-center text-sm text-gray-400">
                      Select an outcome from the fixtures to start your slip.
                    </p>
                  ) : (
                    <div className="mt-5 space-y-3">

                      {slip.map((item) => {
                        const fixture = fixtures.find(
                          (f) => f.id === item.fixture_id
                        );

                        if (!fixture) return null;

                        return (
                          <div
                            key={item.fixture_id}
                            className="rounded-lg bg-[#071727] p-3"
                          >

                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold">
                                  {fixture.home_team} vs {fixture.away_team}
                                </p>

                                <p className="mt-1 text-xs text-gray-400">
                                  {item.selection} @{" "}
                                  {getOdds(
                                    fixture,
                                    item.selection
                                  ).toFixed(2)}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  removeSelection(item.fixture_id)
                                }
                                disabled={!canBet}
                                className="text-sm font-bold text-red-400"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-5 border-t border-white/10 pt-5">

                    <label className="text-sm font-semibold text-gray-300">
                      Stake (virtual credits)
                    </label>

                    <input
                      type="number"
                      min="0.01"
                      max="1000000"
                      step="0.01"
                      value={stake}
                      onChange={(e) =>
                        setStake(e.target.value)
                      }
                      disabled={!canBet}
                      placeholder="Enter stake"
                      className="mt-2 w-full rounded-lg border border-white/10 bg-[#071727] p-3 text-white outline-none focus:border-yellow-400 disabled:opacity-40"
                    />

                    <div className="mt-5 space-y-3 text-sm">

                      <div className="flex justify-between">
                        <span className="text-gray-400">
                          Combined odds
                        </span>

                        <strong>
                          {combinedOdds.toFixed(2)}
                        </strong>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-gray-400">
                          Potential return
                        </span>

                        <strong className="text-yellow-400">
                          {money(potentialReturn)}
                        </strong>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-gray-400">
                          Available balance
                        </span>

                        <strong>
                          {wallet
                            ? money(Number(wallet.balance))
                            : "—"}
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={placeBet}
                      disabled={
                        !canBet ||
                        submitting ||
                        slip.length === 0 ||
                        !stake ||
                        stakeAmount <= 0
                      }
                      className="mt-6 w-full rounded-lg bg-yellow-400 p-4 font-black text-black hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {suspended
                        ? "ACCOUNT SUSPENDED"
                        : submitting
                          ? "PLACING DEMO BET..."
                          : !user
                            ? "LOGIN TO PLACE BET"
                            : !isPlayer
                              ? "PLAYER ACCOUNT REQUIRED"
                              : "PLACE DEMO BET"}
                    </button>

                    <p className="mt-3 text-center text-xs text-gray-500">
                      Virtual credits only. No cash value.
                    </p>
                  </div>
                </section>

                {/* AVIATOR DEMO */}
                <section className="rounded-xl border border-white/10 bg-[#102238] p-5">

                  <h2 className="text-xl font-black">
                    Aviator Demo
                  </h2>

                  <p className="mt-2 text-sm text-gray-400">
                    An illustrative random multiplier simulation.
                  </p>

                  <div className="my-6 rounded-xl bg-[#071727] p-6 text-center">

                    <p className="text-xs uppercase tracking-widest text-gray-500">
                      Demo multiplier
                    </p>

                    <p className="mt-3 text-4xl font-black text-yellow-400">
                      {aviatorPlaying
                        ? "FLYING..."
                        : aviatorResult !== null
                          ? `${aviatorResult.toFixed(2)}x`
                          : "1.00x"}
                    </p>

                    {aviatorResult !== null &&
                      !aviatorPlaying && (
                        <p className="mt-3 text-xs text-gray-400">
                          Simulation complete.
                        </p>
                      )}
                  </div>

                  <button
                    type="button"
                    onClick={playAviatorDemo}
                    disabled={aviatorPlaying}
                    className="w-full rounded-lg bg-blue-600 p-3 font-bold hover:bg-blue-700 disabled:opacity-50"
                  >
                    {aviatorPlaying
                      ? "SIMULATING..."
                      : "START DEMO ROUND"}
                  </button>

                  <p className="mt-3 text-xs leading-5 text-gray-500">
                    This is an illustrative simulation only. It is not
                    official Aviator software and does not use wallet
                    credits or award payouts.
                  </p>
                </section>
              </aside>
            </div>

            {/* RECENT BETTING HISTORY */}
            <section className="mt-10 rounded-xl border border-white/10 bg-[#102238] p-6">

              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-black">
                  Recent Betting History
                </h2>

                {user && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("account")}
                    className="text-sm font-bold text-yellow-400 hover:underline"
                  >
                    View My Account
                  </button>
                )}
              </div>

              {!user ? (
                <p className="py-6 text-sm text-gray-400">
                  Log in to view your betting history.
                </p>
              ) : bets.length === 0 ? (
                <p className="py-6 text-sm text-gray-400">
                  No demo bets have been recorded yet.
                </p>
              ) : (
                <div className="space-y-3">

                  {bets.map((bet) => {
                    const selections = betSelections.filter(
                      (item) => item.bet_id === bet.id
                    );

                    return (
                      <div
                        key={bet.id}
                        className="rounded-lg border border-white/10 bg-[#071727] p-4"
                      >

                        <div className="flex flex-wrap items-center justify-between gap-4">

                          <div>
                            <p className="font-mono text-xs text-gray-500">
                              {bet.id.slice(0, 12)}
                            </p>

                            <p className="mt-1 text-xs text-gray-400">
                              {dateTime(bet.created_at)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              Stake
                            </p>

                            <p className="font-bold">
                              {money(Number(bet.stake))}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              Odds
                            </p>

                            <p className="font-bold">
                              {Number(bet.combined_odds).toFixed(2)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              Potential return
                            </p>

                            <p className="font-bold text-yellow-400">
                              {money(Number(bet.potential_return))}
                            </p>
                          </div>

                          <span className="rounded-full bg-yellow-400/10 px-3 py-2 text-xs font-bold capitalize text-yellow-400">
                            {bet.status}
                          </span>
                        </div>

                        {selections.length > 0 && (
                          <div className="mt-4 border-t border-white/10 pt-3">

                            {selections.map((selection) => {
                              const fixture = fixtures.find(
                                (f) =>
                                  f.id === selection.fixture_id
                              );

                              return (
                                <p
                                  key={selection.id}
                                  className="mt-2 text-sm text-gray-300"
                                >
                                  {fixture
                                    ? `${fixture.home_team} vs ${fixture.away_team}`
                                    : "Fixture"}{" "}
                                  — {selection.selection} @{" "}
                                  {Number(selection.odds).toFixed(2)}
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
            </section>
          </>
        )}

        {/* FOOTER */}
        <footer className="mt-12 border-t border-white/10 py-6 text-center text-xs text-gray-500">
          PataPlay · Play. Experience. Enjoy.
          <br />
          Demo platform only. Virtual credits have no monetary value.
        </footer>

      </div>
    </main>
  );
}