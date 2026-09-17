import { useState } from "react";
import { Menu, X, Info, Phone, Store, ChevronRight, UserPlus, LogIn, LogOut, ShoppingCart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import hiveLogo from "@/assets/hive-logo.jpeg";
import { useAuth } from "@/hooks/useAuth";
import { useUnifiedCart } from "@/hooks/useUnifiedCart";
import CartDrawer from "@/components/CartDrawer";

const Header = () => {
  const [open, setOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const { itemCount } = useUnifiedCart();

  const navItems = [
    { label: "About", icon: Info, desc: "Learn about The Hive", path: "/" },
    { label: "Contact", icon: Phone, desc: "Get in touch with us", path: "/" },
    { label: "For Retailers", icon: Store, desc: "Grow your business", path: "/retailer-studio" },
    ...(user
      ? [{ label: "Logout", icon: LogOut, desc: "Sign out of your account", path: "logout" }]
      : [{ label: "Login", icon: LogIn, desc: "Access your account", path: "/login" }]),
  ];

  const handleNav = async (path: string) => {
    if (path === "logout") {
      setIsLoading(true);
      try {
        await signOut();
        navigate("/");
      } catch (err) {
        console.error("Logout error:", err);
      } finally {
        setIsLoading(false);
      }
    } else {
      navigate(path);
    }
    setOpen(false);
  };

  return (
    <>
      <header className="glass-header sticky top-0 z-50 px-4 md:px-8 py-3 flex items-center justify-between backdrop-blur-md bg-background/80 border-b border-border/20">
        <div className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity" onClick={() => navigate("/")}>
          <img src={hiveLogo} alt="The Hive" className="w-8 h-8 rounded-full object-cover border border-primary/30" />
          <h1 className="text-primary text-lg md:text-xl font-display font-black tracking-wider">THE HIVE</h1>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCartOpen(true)}
            className="relative text-foreground p-2 rounded-lg hover:bg-secondary transition-colors"
            aria-label="Open cart"
          >
            <ShoppingCart size={22} />
            {itemCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                {itemCount > 99 ? "99+" : itemCount}
              </span>
            )}
          </button>
          <button 
          onClick={() => setOpen(!open)} 
          className="text-foreground p-2 rounded-lg hover:bg-secondary transition-colors" 
          aria-label="Toggle menu"
        >
          <Menu size={22} />
        </button>
        </div>
      </header>

      {/* Floating Dropdown Menu (for mobile and tablet) */}
      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)} 
              className="fixed inset-0 z-[60] bg-black/20 backdrop-blur-sm md:hidden"
            />
            
            {/* Floating Menu */}
            <motion.nav 
              initial={{ opacity: 0, y: -10, scale: 0.95 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed top-14 right-4 w-[calc(100vw-2rem)] max-w-sm z-[70] bg-card/95 backdrop-blur-xl rounded-2xl shadow-xl border border-border/20 flex flex-col overflow-hidden md:hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-border/20">
                <div className="flex items-center gap-2.5">
                  <img src={hiveLogo} alt="The Hive" className="w-8 h-8 rounded-full object-cover border border-primary/30" />
                  <div>
                    <p className="font-display font-black text-primary text-xs tracking-wide">THE HIVE</p>
                    <p className="text-[10px] text-muted-foreground">
                      {user ? (profile?.full_name || "Marketplace") : "Marketplace"}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setOpen(false)} 
                  className="p-2 rounded-lg hover:bg-secondary transition-colors text-foreground" 
                  aria-label="Close menu"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Menu Items */}
              <div className="p-2 space-y-1 max-h-80 overflow-y-auto">
                {navItems.map((item, i) => (
                  <motion.button 
                    key={item.label} 
                    onClick={() => handleNav(item.path)}
                    initial={{ opacity: 0, x: 20 }} 
                    animate={{ opacity: 1, x: 0 }} 
                    transition={{ delay: 0.05 * i + 0.1 }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-foreground hover:bg-secondary transition-all group w-full"
                  >
                    <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center group-hover:bg-primary/10 transition-colors shrink-0">
                      <item.icon size={16} className="text-primary" />
                    </div>
                    <div className="flex-1 text-left min-w-0">
                      <p className="font-semibold text-xs">{item.label}</p>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">{item.desc}</p>
                    </div>
                    <ChevronRight size={14} className="text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </motion.button>
                ))}
              </div>

              {/* Footer */}
              <div className="p-3 border-t border-border/20">
                {user ? (
                  <button
                    onClick={() => handleNav("logout")}
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-semibold border border-border rounded-xl text-foreground hover:bg-secondary transition-colors disabled:opacity-60"
                  >
                    <LogOut size={14} />
                    {isLoading ? "Signing out..." : "Sign Out"}
                  </button>
                ) : (
                  <button
                    onClick={() => { navigate("/signup"); setOpen(false); }}
                    className="btn-gold w-full flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-xl"
                  >
                    <UserPlus size={14} />
                    Sign Up
                  </button>
                )}
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      {/* Desktop Menu (visible on md and above) - collapsible dropdown */}
      {open && (
        <motion.nav
          initial={{ opacity: 0, y: -10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.95 }}
          transition={{ type: "spring", damping: 28, stiffness: 300 }}
          className="absolute top-14 right-8 w-80 z-[70] bg-card/95 backdrop-blur-xl rounded-2xl shadow-xl border border-border/20 flex flex-col overflow-hidden hidden md:flex"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border/20">
            <div className="flex items-center gap-2.5">
              <img src={hiveLogo} alt="The Hive" className="w-8 h-8 rounded-full object-cover border border-primary/30" />
              <div>
                <p className="font-display font-black text-primary text-xs tracking-wide">THE HIVE</p>
                <p className="text-[10px] text-muted-foreground">
                  {user ? (profile?.full_name || "Marketplace") : "Marketplace"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-2 rounded-lg hover:bg-secondary transition-colors text-foreground"
              aria-label="Close menu"
            >
              <X size={16} />
            </button>
          </div>

          {/* Menu Items */}
          <div className="p-2 space-y-1">
            {navItems.map((item, i) => (
              <motion.button
                key={item.label}
                onClick={() => handleNav(item.path)}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 * i + 0.1 }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-foreground hover:bg-secondary transition-all group w-full"
              >
                <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center group-hover:bg-primary/10 transition-colors shrink-0">
                  <item.icon size={16} className="text-primary" />
                </div>
                <div className="flex-1 text-left min-w-0">
                  <p className="font-semibold text-xs">{item.label}</p>
                  <p className="text-[10px] text-muted-foreground line-clamp-1">{item.desc}</p>
                </div>
                <ChevronRight size={14} className="text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
              </motion.button>
            ))}
          </div>

          {/* Footer */}
          <div className="p-3 border-t border-border/20">
            {user ? (
              <button
                onClick={() => handleNav("logout")}
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-semibold border border-border rounded-xl text-foreground hover:bg-secondary transition-colors disabled:opacity-60"
              >
                <LogOut size={14} />
                {isLoading ? "Signing out..." : "Sign Out"}
              </button>
            ) : (
              <button
                onClick={() => { navigate("/signup"); setOpen(false); }}
                className="btn-gold w-full flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-xl"
              >
                <UserPlus size={14} />
                Sign Up
              </button>
            )}
          </div>
        </motion.nav>
      )}
    {/* Unified Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onOpenChange={setCartOpen}
      />
    </>
  );
};

export default Header;
