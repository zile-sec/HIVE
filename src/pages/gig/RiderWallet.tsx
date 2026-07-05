import { useState, useEffect } from "react";
import { Wallet, Loader2, Smartphone, Lock, Unlock, ArrowUpRight, ArrowDownRight, Home } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface WalletTransaction {
  id: number;
  wallet_id: number;
  amount: number;
  transaction_type: string;
  created_at: string;
  orders?: { id: number; total_amount: number; status: string }[];
}

interface WalletData {
  id: number;
  available_balance: number;
  escrow_locked_balance: number;
  user_id: string;
}

const RiderWallet = () => {
  const { user } = useAuth();
  const [walletData, setWalletData] = useState<WalletData | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [momoNumber, setMomoNumber] = useState("");

  useEffect(() => {
    if (!user) return;
    const fetchWallet = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('get_or_create_wallet_for_user', {
          p_user_id: user.id,
          p_user_role: 'rider'
        });

        if (error) {
          console.error("Wallet RPC error:", error);
          toast.error("Failed to load wallet");
          setLoading(false);
          return;
        }

        if (data) {
          setWalletData(data);

          const { data: txnData, error: txnError } = await supabase
            .from("wallet_transactions")
            .select("id, wallet_id, amount, transaction_type, created_at, orders(id, total_amount, status)")
            .eq("wallet_id", data.id)
            .order("created_at", { ascending: false })
            .limit(50);

          if (txnError) {
            console.error("Transaction fetch error:", txnError);
          } else {
            setTransactions((txnData as WalletTransaction[]) || []);
          }
        }
      } catch (err) {
        console.error("Wallet fetch error:", err);
        toast.error("Failed to load wallet data");
      } finally {
        setLoading(false);
      }
    };
    fetchWallet();
  }, [user]);

  const handleWithdraw = async () => {
    if (!user || !walletData) return;
    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0 || amt > walletData.available_balance) {
      toast.error("Enter a valid amount within your available balance.");
      return;
    }
    if (!momoNumber.trim()) {
      toast.error("Enter your MoMo number.");
      return;
    }
    setWithdrawing(true);

    try {
      const { error: txnErr } = await supabase.from("wallet_transactions").insert({
        wallet_id: walletData.id,
        amount: -amt,
        transaction_type: "payout_withdrawal",
      });

      if (txnErr) {
        toast.error(txnErr.message);
        setWithdrawing(false);
        return;
      }

      setWalletData(prev => prev ? { ...prev, available_balance: prev.available_balance - amt } : null);
      toast.success(`ZMW ${amt.toLocaleString()} withdrawal to ${momoNumber} initiated!`);
      setWithdrawAmount("");
      setMomoNumber("");

      const { data: txnData } = await supabase
        .from("wallet_transactions")
        .select("id, wallet_id, amount, transaction_type, created_at, orders(id, total_amount, status)")
        .eq("wallet_id", walletData.id)
        .order("created_at", { ascending: false })
        .limit(50);
      setTransactions((txnData as WalletTransaction[]) || []);
    } catch (err) {
      console.error("Withdrawal error:", err);
      toast.error("Withdrawal failed");
    } finally {
      setWithdrawing(false);
    }
  };

  const getTransactionLabel = (txn: WalletTransaction) => {
    if (txn.transaction_type === "escrow_lock") {
      return `Delivery Fare Locked (Order #${txn.orders?.[0]?.id || "N/A"})`;
    } else if (txn.transaction_type === "escrow_release") {
      return `Delivery Payout Completed (Order #${txn.orders?.[0]?.id || "N/A"})`;
    } else if (txn.transaction_type === "payout_withdrawal") {
      return "Withdrawal Complete";
    }
    return txn.transaction_type.replace(/_/g, " ");
  };

  const getTransactionColor = (txn: WalletTransaction) => {
    if (txn.transaction_type === "escrow_release") {
      return { bg: "bg-green-50", border: "border-green-300", text: "text-green-700", icon: "bg-green-100" };
    } else if (txn.transaction_type === "escrow_lock") {
      return { bg: "bg-amber-50", border: "border-amber-300", text: "text-amber-700", icon: "bg-amber-100" };
    } else if (txn.transaction_type === "payout_withdrawal") {
      return { bg: "bg-red-50", border: "border-red-300", text: "text-red-700", icon: "bg-red-100" };
    }
    return { bg: "bg-slate-50", border: "border-slate-300", text: "text-slate-700", icon: "bg-slate-100" };
  };

  const inputClass = "w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#0F1A35] text-[#0F1A35] placeholder:text-[#0F1A35]/60 focus:outline-none focus:ring-2 focus:ring-[#0F1A35]/20 text-sm font-medium";

  return (
    <div className="min-h-screen bg-[#FFFBF2]">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0F1A35] flex items-center justify-center border-2 border-[#0F1A35]">
            <Wallet size={24} className="text-[#FFFBF2]" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-[#0F1A35]">Rider Wallet</h1>
            <p className="text-[#0F1A35]/70 text-sm mt-1">Track delivery earnings, escrow funds & cash withdrawals</p>
          </div>
        </motion.div>

        {loading ? (
          <div className="flex items-center justify-center py-32">
            <Loader2 size={32} className="text-[#0F1A35] animate-spin" />
          </div>
        ) : walletData ? (
          <>
            {/* Balance Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl p-8"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-[#0F1A35] flex items-center justify-center">
                    <Unlock size={18} className="text-[#FFFBF2]" />
                  </div>
                  <span className="text-xs font-bold text-[#0F1A35] uppercase tracking-wide">Cashoutable Balance</span>
                </div>
                <p className="text-4xl font-bold text-[#0F1A35]">ZMW {walletData.available_balance.toFixed(2)}</p>
                <p className="text-sm text-[#0F1A35]/70 mt-2">Ready to withdraw to MoMo</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl p-8"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-[#0F1A35] flex items-center justify-center">
                    <Lock size={18} className="text-[#FFFBF2]" />
                  </div>
                  <span className="text-xs font-bold text-[#0F1A35] uppercase tracking-wide">Escrow Held</span>
                </div>
                <p className="text-4xl font-bold text-[#0F1A35]">ZMW {walletData.escrow_locked_balance.toFixed(2)}</p>
                <p className="text-sm text-[#0F1A35]/70 mt-2">Funds in transit pending delivery completion</p>
              </motion.div>
            </div>

            {/* Withdraw Section */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl p-8 space-y-6"
            >
              <div className="flex items-center gap-3">
                <Smartphone size={20} className="text-[#0F1A35]" />
                <h2 className="text-xl font-bold text-[#0F1A35]">Withdraw to MoMo</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Amount (ZMW)"
                  type="number"
                  className={inputClass}
                  disabled={withdrawing}
                />
                <input
                  value={momoNumber}
                  onChange={(e) => setMomoNumber(e.target.value)}
                  placeholder="MoMo Number (+260...)"
                  className={inputClass}
                  disabled={withdrawing}
                />
              </div>
              <button
                onClick={handleWithdraw}
                disabled={withdrawing || !walletData}
                className="w-full bg-[#0F1A35] text-[#FFFBF2] py-4 px-6 rounded-2xl font-bold text-sm uppercase tracking-wide border-2 border-[#0F1A35] hover:bg-[#FFFBF2] hover:text-[#0F1A35] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {withdrawing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Wallet size={16} />
                    Withdraw to MoMo
                  </>
                )}
              </button>
            </motion.div>

            {/* Delivery Fare History */}
            <div className="bg-[#FFFBF2] border-3 border-[#0F1A35] rounded-2xl overflow-hidden">
              <div className="px-8 py-4 border-b-3 border-b-[#0F1A35] flex items-center justify-between bg-[#FFFBF2]">
                <h3 className="font-bold text-[#0F1A35] uppercase text-sm tracking-wide">Delivery Fare History</h3>
                <span className="text-xs font-bold text-[#0F1A35]/70">{transactions.length} transactions</span>
              </div>
              {transactions.length === 0 ? (
                <div className="py-12 text-center text-[#0F1A35]/60">
                  <Home size={32} className="mx-auto mb-3 opacity-40" />
                  <p className="text-sm">No delivery fares yet. Start accepting deliveries to earn!</p>
                </div>
              ) : (
                <div className="divide-y-2 divide-[#0F1A35]">
                  {transactions.map((txn, i) => {
                    const colors = getTransactionColor(txn);
                    const isOutflow = txn.amount < 0;

                    return (
                      <motion.div
                        key={txn.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: i * 0.03 }}
                        className={`flex items-center justify-between px-8 py-4 ${colors.bg}`}
                      >
                        <div className="flex items-center gap-4 flex-1">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colors.icon} border border-[#0F1A35]/20`}>
                            {isOutflow ? (
                              <ArrowDownRight size={18} className={colors.text} />
                            ) : (
                              <ArrowUpRight size={18} className={colors.text} />
                            )}
                          </div>
                          <div className="flex-1">
                            <p className={`text-sm font-bold ${colors.text}`}>
                              {getTransactionLabel(txn)}
                            </p>
                            <p className="text-xs text-[#0F1A35]/60 mt-1">
                              {new Date(txn.created_at).toLocaleDateString()} at {new Date(txn.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        </div>
                        <span className={`text-sm font-bold whitespace-nowrap ml-4 ${colors.text}`}>
                          {isOutflow ? "-" : "+"}ZMW {Math.abs(txn.amount).toFixed(2)}
                        </span>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="text-center py-16 text-[#0F1A35]/70">
            <p className="text-sm">Unable to load wallet data. Please try again.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RiderWallet;
