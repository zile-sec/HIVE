import { useState } from 'react';
import { motion } from 'framer-motion';
import { Store, MessageCircle, Check, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { shadows, transitions } from '@/lib/spring-tokens';

export interface StoreInfoSectionProps {
  storeName: string;
  aboutUsText?: string;
  whatsappNumber?: string;
  storeImageUrl?: string;
  isEditing?: boolean;
  onAboutChange?: (text: string) => void;
  onMessageClick?: () => void;
}

const StoreInfoSection = ({
  storeName,
  aboutUsText = '',
  whatsappNumber,
  storeImageUrl,
  isEditing = false,
  onAboutChange,
  onMessageClick,
}: StoreInfoSectionProps) => {
  const [draft, setDraft] = useState(aboutUsText);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    onAboutChange?.(draft);
    setSaved(true);
    toast.success('Store info updated');
    setTimeout(() => setSaved(false), 2000);
  };

  const hasContent = aboutUsText || storeImageUrl || whatsappNumber || isEditing;

  if (!hasContent) return null;

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={transitions.gentle}
      className="py-10 md:py-16"
      data-section="store-info"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div
          className="bg-card rounded-2xl md:rounded-3xl overflow-hidden"
          style={{ boxShadow: shadows.cardBase }}
        >
          <div className="grid md:grid-cols-2 gap-0">
            {/* Media column */}
            {storeImageUrl && (
              <div className="relative h-56 md:h-auto md:min-h-[320px]">
                <img
                  src={storeImageUrl}
                  alt={storeName}
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent md:bg-gradient-to-r md:from-transparent md:to-black/10" />
              </div>
            )}

            {/* Text column */}
            <div className="p-6 md:p-10 flex flex-col justify-center">
              <div className="flex items-center gap-3 mb-4">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--brand-primary, #B37C1C) 12%, transparent)',
                  }}
                >
                  <Store size={18} style={{ color: 'var(--brand-primary, #B37C1C)' }} />
                </div>
                <h2 className="text-xl md:text-2xl font-display font-bold text-foreground">
                  About {storeName}
                </h2>
              </div>

              {isEditing && onAboutChange ? (
                <div className="space-y-3">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={5}
                    placeholder="Tell customers about your store..."
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/40 resize-none"
                  />
                  <button
                    onClick={handleSave}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-primary-foreground transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--brand-primary, #B37C1C)',
                      boxShadow: shadows.buttonHover,
                    }}
                  >
                    {saved ? <Check size={14} /> : <Pencil size={14} />}
                    {saved ? 'Saved' : 'Save'}
                  </button>
                </div>
              ) : (
                <p className="text-muted-foreground leading-relaxed mb-6 whitespace-pre-line">
                  {aboutUsText || 'Quality products, honest service.'}
                </p>
              )}

              {whatsappNumber && (
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={onMessageClick}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--brand-primary, #B37C1C)',
                      color: 'white',
                      boxShadow: shadows.buttonHover,
                    }}
                  >
                    <MessageCircle size={16} />
                    Message us on WhatsApp
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
};

export default StoreInfoSection;
