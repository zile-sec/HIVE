import { useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Check, Tag, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { shadows, brandRing, transitions, stagger } from '@/lib/spring-tokens';
import type { StorefrontConfig } from '@/lib/storefrontConfig';

export interface AdsSpecialOffersProps {
  promos?: StorefrontConfig['promos'];
  showDeals?: boolean;
  isEditing?: boolean;
  onPromosChange?: (promos: StorefrontConfig['promos']) => void;
  onShopClick?: () => void;
}

const AdsSpecialOffers = ({
  promos = [],
  showDeals = true,
  isEditing = false,
  onPromosChange,
  onShopClick,
}: AdsSpecialOffersProps) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!showDeals || promos.length === 0) return null;

  const formatDiscount = (discount: number, type: 'percentage' | 'fixed') => {
    return type === 'percentage' ? `${discount}% OFF` : `K${discount} OFF`;
  };

  const copyPromo = async (promo: StorefrontConfig['promos'][number]) => {
    try {
      await navigator.clipboard.writeText(promo.code);
      setCopiedId(promo.id);
      toast.success(`Copied: ${promo.code}`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error('Failed to copy code');
    }
  };

  const removePromo = (id: string) => {
    if (!onPromosChange) return;
    onPromosChange(promos.filter((p) => p.id !== id));
    toast.success('Promo removed');
  };

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={transitions.gentle}
      className="bg-gradient-to-br from-secondary/30 to-background py-10 md:py-14"
      data-section="ads-special-offers"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transitions.gentle}
          className="flex items-center gap-3 mb-6"
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ boxShadow: shadows.button, backgroundColor: 'var(--brand-primary, #B37C1C)' }}
          >
            <Sparkles size={18} className="text-white" />
          </div>
          <div>
            <h2 className="text-xl md:text-2xl font-display font-bold text-foreground">
              Special Offers
            </h2>
            <p className="text-sm text-muted-foreground">Copy a code and save today</p>
          </div>
        </motion.div>

        <motion.div
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: stagger.list.delay } },
          }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {promos.map((promo) => (
            <motion.div
              key={promo.id}
              variants={{
                hidden: { opacity: 0, y: 16 },
                visible: { opacity: 1, y: 0 },
              }}
              whileHover={{ y: -3 }}
              transition={transitions.quick}
              className="relative bg-card rounded-2xl p-5 md:p-6 overflow-hidden"
              style={{
                boxShadow:
                  promo.discount >= 25
                    ? `${shadows.cardFeatured}, 0 0 0 1px ${brandRing.subtle}`
                    : shadows.cardBase,
              }}
            >
              <div
                className="absolute inset-0 opacity-[0.06] pointer-events-none"
                style={{ background: 'var(--brand-primary, #B37C1C)' }}
              />

              <div className="relative flex items-start justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--brand-primary, #B37C1C) 12%, transparent)',
                    }}
                  >
                    <Tag size={20} style={{ color: 'var(--brand-primary, #B37C1C)' }} />
                  </div>
                  <div>
                    <p className="text-base md:text-lg font-bold text-foreground">
                      {formatDiscount(promo.discount, promo.type)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {promo.type === 'percentage' ? 'On any order' : 'Off any order'}
                    </p>
                  </div>
                </div>

                {isEditing && onPromosChange && (
                  <button
                    onClick={() => removePromo(promo.id)}
                    className="text-muted-foreground hover:text-destructive text-xs font-medium transition-colors"
                    aria-label={`Remove promo ${promo.code}`}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="relative flex gap-2">
                <button
                  onClick={() => copyPromo(promo)}
                  className="flex flex-1 items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--brand-primary, #B37C1C) 10%, transparent)',
                    color: 'var(--brand-primary, #B37C1C)',
                    boxShadow: shadows.button,
                  }}
                >
                  {copiedId === promo.id ? <Check size={14} /> : <Copy size={14} />}
                  <span className="font-mono tracking-wide">{copiedId === promo.id ? 'Copied!' : promo.code}</span>
                </button>
                <button
                  onClick={onShopClick}
                  className="flex-1 flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground transition-colors hover:opacity-90"
                  style={{ backgroundColor: 'var(--brand-primary, #B37C1C)', boxShadow: shadows.buttonHover }}
                >
                  Shop Now
                </button>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </motion.section>
  );
};

export default AdsSpecialOffers;
