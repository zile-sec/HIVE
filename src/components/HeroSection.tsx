import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingCart, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { transitions } from "@/lib/spring-tokens";
import { useReducedMotion, useHoverCapability } from "@/hooks/use-reduced-motion";

const HeroSection = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const { prefersReducedMotion } = useReducedMotion();
  const hoverCapable = useHoverCapability();

  const handleShopClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      if (session?.user) {
        navigate("/customer-dash");
      } else {
        navigate("/customer-dash?guest=true");
      }
    } catch (err) {
      console.error("Navigation error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const heroTransition = prefersReducedMotion ? { duration: 0.2, ease: "easeOut" } : { type: "spring", bounce: 0, duration: 0.5 };
  const heroStaggerDelay = prefersReducedMotion ? 0 : 0.1;

  return (
    <section className="relative z-10 px-4 pt-20 pb-16 md:pt-32 md:pb-28 overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center">
          {/* Left: Text Content (Asymmetrical placement) */}
          <div className="order-2 lg:order-1">
            <motion.div
              initial={{ opacity: 0, y: prefersReducedMotion ? 10 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={heroTransition}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary/50 border border-primary/20 text-xs font-medium text-muted-foreground mb-6"
            >
              <span className="w-2 h-2 bg-primary rounded-full"></span>
              Local businesses powered globally
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: prefersReducedMotion ? 15 : 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...heroTransition, delay: heroStaggerDelay }}
              className="text-5xl sm:text-6xl lg:text-7xl font-black font-display leading-[1.1] text-foreground mb-6"
            >
              Every{" "}
              <span className="relative">
                Entrepreneur
                <motion.span
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ ...heroTransition, delay: heroStaggerDelay * 4 }}
                  className="absolute bottom-2 left-0 right-0 h-1 bg-primary origin-left"
                />
              </span>
              {" "}Deserves a
              <br />
              <span className="text-primary">Better Shop</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: prefersReducedMotion ? 10 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...heroTransition, delay: heroStaggerDelay * 2 }}
              className="text-lg text-muted-foreground mb-8 max-w-md leading-relaxed"
            >
              Professional tools to sell globally. Smart logistics to deliver locally. All in one marketplace.
            </motion.p>

<motion.button
              onClick={handleShopClick}
              disabled={isLoading}
              initial={{ opacity: 0, y: prefersReducedMotion ? 10 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...heroTransition, delay: heroStaggerDelay * 3 }}
              whileHover={hoverCapable && !isLoading && !prefersReducedMotion ? { x: 4 } : {}}
              className="group inline-flex items-center gap-3 bg-primary text-primary-foreground font-bold text-lg px-8 py-4 rounded-xl hover:shadow-lg transition-colors disabled:opacity-70"
            >
              {isLoading ? "Loading..." : (
                <>
                  <ShoppingCart size={20} />
                  Start Shopping
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </motion.button>
          </div>

          {/* Right: Geometric Shapes (Editorial accent) */}
          <div className="order-1 lg:order-2 relative h-96 lg:h-[500px] flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, rotate: prefersReducedMotion ? 0 : -20, scale: prefersReducedMotion ? 1 : 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              transition={{ ...heroTransition, delay: heroStaggerDelay, duration: prefersReducedMotion ? 0.3 : 1 }}
              className="absolute w-64 h-64 lg:w-80 lg:h-80 bg-gradient-to-br from-primary/20 to-primary/5 rounded-3xl -rotate-12 blur-3xl"
            />
            <motion.div
              initial={{ opacity: 0, rotate: prefersReducedMotion ? 0 : 20, scale: prefersReducedMotion ? 1 : 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              transition={{ ...heroTransition, delay: heroStaggerDelay * 1.5, duration: prefersReducedMotion ? 0.3 : 1 }}
              className="absolute w-48 h-48 lg:w-64 lg:h-64 border-2 border-primary/30 rounded-full"
            />
            <motion.div
              initial={{ opacity: 0, y: prefersReducedMotion ? 15 : 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...heroTransition, delay: heroStaggerDelay * 2 }}
              className="relative z-10 text-center"
            >
              <p className="text-sm font-bold text-primary uppercase tracking-widest mb-2">Editorial Design</p>
              <p className="text-4xl font-black text-foreground font-display">Inspired</p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
