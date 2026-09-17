import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock, Save } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import hiveLogo from "@/assets/hive-logo.jpeg";
import HoneycombBackground from "@/components/HoneycombBackground";
import { updatePassword } from "@/lib/passwordReset";

const ResetPassword = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (password.length < 8) {
      setFormError("Your password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }

    setLoading(true);
    setFormError("");

    try {
      await updatePassword(password);
      toast.success("Your password has been updated. You can now sign in.");
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Password update failed:", error);
      setFormError("This reset link may have expired. Request a new one and try again.");
      toast.error("We couldn't update your password. Please request a new reset link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4">
      <HoneycombBackground />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="glass-ivory p-8">
          <div className="flex flex-col items-center mb-8">
            <img src={hiveLogo} alt="The Hive" className="w-16 h-16 rounded-full object-cover border-2 border-primary/30 mb-3 shadow-lg" />
            <h1 className="text-2xl font-display font-bold text-foreground">Set a new password</h1>
            <p className="text-sm text-muted-foreground mt-1 text-center">Choose a secure password for your Hive account.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="text-xs font-semibold text-foreground mb-1.5 block">New password</label>
              <div className="relative">
                <Lock aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setFormError(""); }}
                  autoComplete="new-password"
                  aria-describedby={`password-reset-help${formError ? " password-reset-error" : ""}`}
                  aria-invalid={Boolean(formError)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                />
              </div>
              <p id="password-reset-help" className="mt-1.5 text-xs text-muted-foreground">Use at least 8 characters.</p>
            </div>
            <div>
              <label htmlFor="confirm-password" className="text-xs font-semibold text-foreground mb-1.5 block">Confirm new password</label>
              <div className="relative">
                <Lock aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => { setConfirmPassword(event.target.value); setFormError(""); }}
                  autoComplete="new-password"
                  aria-describedby={formError ? "password-reset-error" : undefined}
                  aria-invalid={Boolean(formError)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                />
              </div>
            </div>
            {formError && <p id="password-reset-error" role="alert" className="text-sm text-destructive">{formError}</p>}
            <button type="submit" disabled={loading} className="btn-gold w-full flex items-center justify-center gap-2 py-3 text-sm">
              <Save aria-hidden="true" size={16} />
              {loading ? "Updating password..." : "Update password"}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Need a new reset email?{" "}
            <Link to="/login" className="text-primary font-semibold hover:underline">Return to sign in</Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default ResetPassword;
