import { useMemo } from 'react';
import { Copy, Check, Tag, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { generateCSSVariables } from '@/lib/storefrontConfig';

interface DealsSectionProps {
  offers: any[];
  storeId: number;
}

const DealsSection = ({ offers, storeId }: DealsSectionProps) => {
  // Extract active promos from offers
  const promos = useMemo(() => {
    const promoMap = new Map();
    offers.forEach((offer) => {
      if (offer.discount_type && offer.discount_type !== 'none' && offer.discount_value) {
        const key = `${offer.discount_type}-${offer.discount_value}`;
        if (!promoMap.has(key)) {
          promoMap.set(key, {
            type: offer.discount_type,
            value: offer.discount_value,
            exampleProduct: offer.product_name,
          });
        }
      }
    });
    return Array.from(promoMap.values());
  }, [offers]);

  if (promos.length === 0) return null;

  const copyPromo = async (promo: { type: string; value: number | string }) => {
    const code = promo.type === 'percentage' ? `SAVE${promo.value}` : `ZMW${promo.value}OFF`;
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied: ${code}`);
    } catch {
      toast.error('Failed to copy');
    }
  };

  return (
    <section className="py-8 md:py-12 bg-gradient-to-br from-secondary/30 to-background" data-section="deals">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Tag size={20} className="text-primary" />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-display font-bold text-foreground">Current Deals</h2>
              <p className="text-sm text-muted-foreground">Save on your favorite products</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {promos.map((promo, index) => (
              <div
                key={index}
                className="bg-card border border-border rounded-xl p-5 md:p-6 hover:border-primary/40 hover:shadow-lg transition-all group"
              >
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Tag size={20} className="text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {promo.type === 'percentage' ? `${promo.value}% OFF` : `ZMW ${promo.value} OFF`}
                      </p>
                      <p className="text-xs text-muted-foreground">On {promo.exampleProduct}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock size={16} className="text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">Limited time</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => copyPromo(promo)}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary/10 text-primary border border-primary/20 rounded-lg text-sm font-semibold hover:bg-primary/20 transition-colors"
                  >
                    <Copy size={14} />
                    <span>Copy Code</span>
                  </button>
                  <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">
                    Shop Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default DealsSection;