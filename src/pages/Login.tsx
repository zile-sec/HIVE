import { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Mail, Lock, LogIn, Phone, Eye, EyeOff } from "lucide-react";
import hiveLogo from "@/assets/hive-logo.jpeg";
import HoneycombBackground from "@/components/HoneycombBackground";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { linkGuestOrdersToAccount } from "@/utils/guestOrderLinkage";
import { linkGuestConversationsToUser } from "@/utils/guestConversationLinkage";
import { requestPasswordReset } from "@/lib/passwordReset";

const Login = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        // Provide more specific error messages
        if (error.message?.includes("Invalid login credentials") || error.message?.includes("Email not confirmed")) {
          toast.error("Invalid email or password. Please check and try again.");
        } else if (error.message?.includes("Too many requests")) {
          toast.error("Too many login attempts. Please try again later.");
        } else {
          toast.error(error.message || "Login failed. Please try again.");
        }
        setLoading(false);
        return;
      }

      // Get current user after successful login
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        toast.error("Login successful but failed to retrieve user. Please refresh and try again.");
        setLoading(false);
        return;
      }

      // Fetch user profile with retry
      let profile = null;
      let retries = 3;

      while (retries > 0 && !profile) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle();

        if (profileData) {
          profile = profileData;
          break;
        }

        retries--;
        if (retries > 0) {
          // Wait before retrying
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      // Link guest orders and conversations to authenticated account if they exist
      try {
        await linkGuestOrdersToAccount(user.id);
      } catch (linkError) {
        console.warn("[Login] Guest order linkage failed (non-blocking):", linkError);
      }
      try {
        await linkGuestConversationsToUser(user.id);
      } catch (linkError) {
        console.warn("[Login] Guest conversation linkage failed (non-blocking):", linkError);
      }

      const role = profile?.role || "customer";
      const redirectTo = searchParams.get("redirect");

      if (redirectTo) {
        navigate(redirectTo, { replace: true });
      } else {
        const routes: Record<string, string> = {
          customer: "/customer-dash",
          vendor: "/retailer-studio",
          wholesaler: "/warehouse",
          gig_worker: "/gig-radar",
        };

        navigate(routes[role] || "/customer-dash", { replace: true });
      }
    } catch (err) {
      console.error("Login exception:", err);
      toast.error("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  const handlePasswordResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await requestPasswordReset(email.trim(), window.location.origin);
      setRecoverySent(true);
      toast.success("If an account exists for that email, a reset link is on its way.");
    } catch (err) {
      console.error("Password reset request failed:", err);
      toast.error("We couldn't send the reset link. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSocialAuth = async (provider: "google" | "apple" | "facebook") => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/customer-dash`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        console.error("[oauth]", provider, error);
        toast.error(error.message);
        setLoading(false);
      }
    } catch (err) {
      console.error("[oauth error]", err);
      toast.error("OAuth failed. Please try again.");
      setLoading(false);
    }
  };

  const handlePhoneAuth = () => {
    toast.info("Phone/SMS login coming soon!");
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
            <h1 className="text-2xl font-display font-bold text-foreground">{recoveryMode ? "Reset your password" : "Welcome Back"}</h1>
            <p className="text-sm text-muted-foreground mt-1">{recoveryMode ? "We’ll email you a secure reset link" : "Sign in to The Hive"}</p>
          </div>

          {/* Social Auth Buttons */}
          <div className="grid grid-cols-3 gap-2.5 mb-6">
            <button onClick={() => handleSocialAuth("google")} disabled={loading}
              className="flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-border bg-secondary/30 hover:border-primary/40 hover:bg-primary/5 transition-all text-sm font-medium text-foreground disabled:opacity-60">
              <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              Google
            </button>
            <button onClick={() => handleSocialAuth("facebook")} disabled={loading}
              className="flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-border bg-secondary/30 hover:border-primary/40 hover:bg-primary/5 transition-all text-sm font-medium text-foreground disabled:opacity-60">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#1877F2"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              Facebook
            </button>
            <button onClick={handlePhoneAuth}
              className="flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-border bg-secondary/30 hover:border-primary/40 hover:bg-primary/5 transition-all text-sm font-medium text-foreground">
              <Phone size={16} className="text-primary" />
              Phone/SMS
            </button>
          </div>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border"></div></div>
            <div className="relative flex justify-center text-xs"><span className="bg-card/80 px-3 text-muted-foreground">or continue with email</span></div>
          </div>

          {recoveryMode ? (
            <form onSubmit={handlePasswordResetRequest} className="space-y-4">
              <div>
                <label htmlFor="recovery-email" className="text-xs font-semibold text-foreground mb-1.5 block">Email</label>
                <div className="relative">
                  <Mail aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="recovery-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                  />
                </div>
              </div>
              {recoverySent && (
                <p role="status" className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-foreground">
                  Check your inbox for a password reset link. It may take a few minutes to arrive.
                </p>
              )}
              <button type="submit" disabled={loading} className="btn-gold w-full flex items-center justify-center gap-2 py-3 text-sm">
                <Mail aria-hidden="true" size={16} />
                {loading ? "Sending reset link..." : "Send reset link"}
              </button>
              <button
                type="button"
                onClick={() => { setRecoveryMode(false); setRecoverySent(false); }}
                className="w-full py-2 text-sm font-semibold text-primary hover:underline"
              >
                Back to sign in
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="text-xs font-semibold text-foreground mb-1.5 block">Email</label>
                <div className="relative">
                  <Mail aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className="text-xs font-semibold text-foreground mb-1.5 block">Password</label>
                <div className="relative">
                  <Lock aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-10 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff aria-hidden="true" size={16} /> : <Eye aria-hidden="true" size={16} />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => { setRecoveryMode(true); setRecoverySent(false); }}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <button type="submit" disabled={loading} className="btn-gold w-full flex items-center justify-center gap-2 py-3 text-sm mt-2">
                <LogIn aria-hidden="true" size={16} />
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          )}

          <p className="text-center text-sm text-muted-foreground mt-6">
            Don't have an account?{" "}
            <Link to="/signup" className="text-primary font-semibold hover:underline">Sign Up</Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
