import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown, Upload, Plus, Trash2, Edit, Loader2, Copy, Check, ExternalLink, Zap, Percent, X, Palette, Image, Sliders, Banner } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { BUSINESS_TYPE_PRESETS, type StorefrontConfig } from '@/lib/storefrontConfig';

interface EditorProduct {
  id: number | string;
  product_name: string | null;
  price: number | null;
  image_url: string | null;
}

interface EditorPanelProps {
  brandName: string;
  onBrandNameChange: (val: string) => void;
  description: string;
  onDescriptionChange: (val: string) => void;
  logoUrl: string;
  onLogoChange: (url: string) => void;
  heroImageUrl: string;
  onHeroImageChange: (url: string) => void;
  heroTitle: string;
  onHeroTitleChange: (val: string) => void;
  heroSubtitle: string;
  onHeroSubtitleChange: (val: string) => void;
  whatsappNumber: string;
  onWhatsappChange: (val: string) => void;
  storeSlug: string;
  onSlugChange: (val: string) => void;
  storeUrl: string;
  onAddProduct: () => void;
  onEditProduct: (product: EditorProduct) => void;
  onDeleteProduct: (id: number | string) => void;
  products: EditorProduct[];
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onLaunch: () => void;
  launching: boolean;
  onUploadFile: (file: File, folder: string) => Promise<string | null>;
  businessType?: string;
  onBusinessTypeChange?: (val: string) => void;
  isVerified?: boolean;
  onVerifiedChange?: (val: boolean) => void;
  // New branding callbacks
  brandColors?: { primary: string; secondary: string; accent: string };
  onBrandColorsChange?: (colors: { primary: string; secondary: string; accent: string }) => void;
  backgroundBanner?: { type: 'image' | 'pattern' | 'gradient'; url?: string; pattern?: string; gradient?: [string, string] };
  onBackgroundBannerChange?: (banner: { type: 'image' | 'pattern' | 'gradient'; url?: string; pattern?: string; gradient?: [string, string] }) => void;
  featureImageUrl?: string;
  onFeatureImageChange?: (url: string) => void;
  aboutUsText?: string;
  onAboutUsTextChange?: (text: string) => void;
  showDealsSection?: boolean;
  onShowDealsSectionChange?: (show: boolean) => void;
  promos?: NonNullable<StorefrontConfig['promos']>;
  onPromosChange?: (promos: NonNullable<StorefrontConfig['promos']>) => void;
  dirty?: boolean;
  saveError?: string | null;
  savedAt?: string | null;
  onSaveDraft?: () => void;
  isPublished?: boolean;
  publishing?: boolean;
  publishError?: string | null;
  onPause?: () => void;
  pausing?: boolean;
}

interface SectionState {
  id: string;
  title: string;
  expanded: boolean;
}

interface AccordionSectionProps {
  section: SectionState;
  children: React.ReactNode;
  onToggle: (id: string) => void;
}

const AccordionSection = ({ section, children, onToggle }: AccordionSectionProps) => (
  <div className="border-b border-border">
    <button
      type="button"
      onClick={() => onToggle(section.id)}
      className="w-full flex items-center justify-between px-4 py-3 hover:bg-secondary/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50"
      aria-expanded={section.expanded}
      aria-controls={`storefront-section-${section.id}`}
    >
      <h3 className="font-semibold text-foreground text-sm">{section.title}</h3>
      <ChevronDown
        size={18}
        aria-hidden="true"
        className={`text-muted-foreground transition-transform ${section.expanded ? 'rotate-180' : ''}`}
      />
    </button>
    <AnimatePresence initial={false}>
      {section.expanded && (
        <motion.div
          id={`storefront-section-${section.id}`}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="px-4 py-4 space-y-4 bg-secondary/10"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

const StorefrontEditorPanel = ({
  brandName,
  onBrandNameChange,
  description,
  onDescriptionChange,
  logoUrl,
  onLogoChange,
  heroImageUrl,
  onHeroImageChange,
  heroTitle,
  onHeroTitleChange,
  heroSubtitle,
  onHeroSubtitleChange,
  whatsappNumber,
  onWhatsappChange,
  storeSlug,
  onSlugChange,
  storeUrl,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  products,
  saveStatus,
  onLaunch,
  launching,
  onUploadFile,
  businessType = 'retail',
  onBusinessTypeChange,
  isVerified = false,
  onVerifiedChange,
  brandColors = BUSINESS_TYPE_PRESETS[businessType] || BUSINESS_TYPE_PRESETS.retail,
  onBrandColorsChange,
  backgroundBanner = { type: 'gradient', gradient: ['#B37C1C', '#1a1a2e'] },
  onBackgroundBannerChange,
  featureImageUrl,
  onFeatureImageChange,
  aboutUsText,
  onAboutUsTextChange,
  showDealsSection = true,
  onShowDealsSectionChange,
  promos: initialPromos = [],
  onPromosChange,
  dirty = false,
  saveError,
  savedAt,
  onSaveDraft,
  isPublished = false,
  publishing = false,
  publishError,
  onPause,
  pausing = false,
}: EditorPanelProps) => {
  // Local state for inputs - prevents re-render on every keystroke
  const [localBrandName, setLocalBrandName] = useState(brandName);
  const [localDescription, setLocalDescription] = useState(description);
  const [localHeroTitle, setLocalHeroTitle] = useState(heroTitle);
  const [localHeroSubtitle, setLocalHeroSubtitle] = useState(heroSubtitle);
  const [localWhatsappNumber, setLocalWhatsappNumber] = useState(whatsappNumber);
  const [localStoreSlug, setLocalStoreSlug] = useState(storeSlug);

  // Branding state
  const [localBrandColors, setLocalBrandColors] = useState<{ primary: string; secondary: string; accent: string }>(brandColors);
  const [localBackgroundBanner, setLocalBackgroundBanner] = useState<{ type: 'image' | 'pattern' | 'gradient'; url?: string; pattern?: string; gradient?: [string, string] }>(backgroundBanner);
  const [localFeatureImageUrl, setLocalFeatureImageUrl] = useState(featureImageUrl || '');
  const [localAboutUsText, setLocalAboutUsText] = useState(aboutUsText || '');
  const [localShowDealsSection, setLocalShowDealsSection] = useState(showDealsSection);

  // Upload states for new fields
  const [uploadingFeatureImage, setUploadingFeatureImage] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const featureImageInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  // Sync local state when props change
  useEffect(() => {
    setLocalBrandName(brandName);
  }, [brandName]);

  useEffect(() => {
    setLocalDescription(description);
  }, [description]);

  useEffect(() => {
    setLocalHeroTitle(heroTitle);
  }, [heroTitle]);

  useEffect(() => {
    setLocalHeroSubtitle(heroSubtitle);
  }, [heroSubtitle]);

  useEffect(() => {
    setLocalWhatsappNumber(whatsappNumber);
  }, [whatsappNumber]);

  useEffect(() => {
    setLocalStoreSlug(storeSlug);
  }, [storeSlug]);

  // Sync branding state when props change
  useEffect(() => {
    setLocalBrandColors(brandColors);
  }, [brandColors]);

  useEffect(() => {
    setLocalBackgroundBanner(backgroundBanner);
  }, [backgroundBanner]);

  useEffect(() => {
    setLocalFeatureImageUrl(featureImageUrl || '');
  }, [featureImageUrl]);

  useEffect(() => {
    setLocalAboutUsText(aboutUsText || '');
  }, [aboutUsText]);

  useEffect(() => {
    setLocalShowDealsSection(showDealsSection);
  }, [showDealsSection]);

  useEffect(() => {
    setPromos(initialPromos);
  }, [initialPromos]);

  const [sections, setSections] = useState<SectionState[]>([
    { id: 'identity', title: 'Store Identity', expanded: false },
    { id: 'branding', title: 'Brand Colors', expanded: false },
    { id: 'background', title: 'Background Banner', expanded: false },
    { id: 'hero', title: 'Hero Section', expanded: false },
    { id: 'about', title: 'About Us', expanded: false },
    { id: 'products', title: 'Products & Services', expanded: false },
    { id: 'promotions', title: 'Promotions', expanded: false },
    { id: 'content', title: 'Auto Content', expanded: false },
    { id: 'settings', title: 'Store Settings', expanded: false },
  ]);

  const [copied, setCopied] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [copyingLink, setCopyingLink] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollPositionRef = useRef(0);

  // Promotions state
  const [promos, setPromos] = useState<NonNullable<StorefrontConfig['promos']>>([]);
  const [showPromoForm, setShowPromoForm] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState('');
  const [promoType, setPromoType] = useState<'percentage' | 'fixed'>('percentage');

  // Prevent autoscroll-to-top by disabling focus-based scrolling
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleFocus = (e: FocusEvent) => {
      // Store current scroll position before focus
      scrollPositionRef.current = container.scrollTop;
    };

    const handleFocusIn = (e: FocusEvent) => {
      // Restore scroll position after focus (prevents scrollIntoView)
      container.scrollTop = scrollPositionRef.current;
    };

    container.addEventListener('focus', handleFocus, true);
    container.addEventListener('focusin', handleFocusIn, true);

    return () => {
      container.removeEventListener('focus', handleFocus, true);
      container.removeEventListener('focusin', handleFocusIn, true);
    };
  }, []);

  const toggleSection = (id: string) => {
    setSections((prev) => prev.map((section) => (
      section.id === id ? { ...section, expanded: !section.expanded } : section
    )));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    const url = await onUploadFile(file, 'logo');
    if (url) onLogoChange(url);
    setUploadingLogo(false);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHero(true);
    const url = await onUploadFile(file, 'hero');
    if (url) {
      onHeroImageChange(url);
      toast.success('Media added to draft');
    }
    setUploadingHero(false);
    if (heroInputRef.current) heroInputRef.current.value = '';
  };

  const copyLink = async () => {
    setCopyingLink(true);
    try {
      if (!storeUrl) {
        toast.error('Save store first');
        return;
      }
      await navigator.clipboard.writeText(storeUrl);
      setCopied(true);
      toast.success('Link copied!');
      setTimeout(() => setCopied(false), 1800);
    } finally {
      setCopyingLink(false);
    }
  };

  // Promo management functions
  const addPromo = () => {
    if (!promoCode.trim()) {
      toast.error('Promo code required');
      return;
    }
    if (!promoDiscount.trim() || !Number.isFinite(Number(promoDiscount))) {
      toast.error('Discount value required');
      return;
    }

    const newPromo = {
      id: Date.now().toString(),
      code: promoCode.toUpperCase().trim(),
      discount: parseFloat(promoDiscount),
      type: promoType,
      created_at: new Date().toISOString(),
    };

    const nextPromos = [...promos, newPromo];
    setPromos(nextPromos);
    onPromosChange?.(nextPromos);
    setPromoCode('');
    setPromoDiscount('');
    setPromoType('percentage');
    toast.success('Promo added to draft');
  };

  const deletePromo = (id: string) => {
    const nextPromos = promos.filter((promo) => promo.id !== id);
    setPromos(nextPromos);
    onPromosChange?.(nextPromos);
    toast.success('Promo removed from draft');
  };

  const handleBrandColorsChange = (colors: { primary: string; secondary: string; accent: string }) => {
    setLocalBrandColors(colors);
    onBrandColorsChange?.(colors);
  };

  const handleBackgroundBannerChange = (banner: { type: 'image' | 'pattern' | 'gradient'; url?: string; pattern?: string; gradient?: [string, string] }) => {
    setLocalBackgroundBanner(banner);
    onBackgroundBannerChange?.(banner);
  };

  const saveBrandColors = useCallback(() => {
    onBrandColorsChange?.(localBrandColors);
  }, [localBrandColors, onBrandColorsChange]);

  const saveBackgroundBanner = useCallback(() => {
    onBackgroundBannerChange?.(localBackgroundBanner);
  }, [localBackgroundBanner, onBackgroundBannerChange]);

  const handleFeatureImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFeatureImage(true);
    const url = await onUploadFile(file, 'hero');
    if (url) {
      setLocalFeatureImageUrl(url);
      onFeatureImageChange?.(url);
      toast.success('✅ Feature image uploaded!');
    }
    setUploadingFeatureImage(false);
    if (featureImageInputRef.current) featureImageInputRef.current.value = '';
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    const url = await onUploadFile(file, 'hero');
    if (url) {
      handleBackgroundBannerChange({ ...localBackgroundBanner, type: 'image', url });
      toast.success('✅ Banner uploaded!');
    }
    setUploadingBanner(false);
    if (bannerInputRef.current) bannerInputRef.current.value = '';
  };

  const handleAboutUsChange = (text: string) => {
    setLocalAboutUsText(text);
    onAboutUsTextChange?.(text);
  };

  const saveAboutUs = useCallback(() => {
    onAboutUsTextChange?.(localAboutUsText);
  }, [localAboutUsText, onAboutUsTextChange]);

  const toggleShowDeals = () => {
    const newValue = !localShowDealsSection;
    setLocalShowDealsSection(newValue);
    onShowDealsSectionChange?.(newValue);
  };

  const inputClass = 'w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm';

  return (
    <div className="h-full min-h-0 bg-card flex flex-col">
      <div className="sticky top-0 bg-card/90 backdrop-blur-md border-b border-border px-4 py-3 z-10 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0" aria-live="polite">
            <p className="text-xs font-semibold text-foreground">
              {saveStatus === 'saving' ? 'Saving draft…' : saveStatus === 'error' ? 'Draft needs attention' : dirty ? 'Unsaved changes' : 'All changes saved'}
            </p>
            {savedAt && !dirty && saveStatus === 'saved' && (
              <p className="text-[10px] text-muted-foreground mt-0.5">Saved {new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
            )}
            {(saveError || publishError) && <p className="text-[10px] text-destructive mt-0.5">{saveError || publishError}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={!dirty || saveStatus === 'saving'}
              className="px-3 py-2 rounded-lg border border-primary/40 text-primary text-xs font-bold hover:bg-primary/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors active:scale-[0.98]"
            >
              {saveStatus === 'saving' ? <Loader2 size={13} className="inline mr-1 animate-spin" /> : <Check size={13} className="inline mr-1" />}
              Save Draft
            </button>
            {isPublished && (
              <button
                type="button"
                onClick={onPause}
                disabled={pausing}
                className="px-3 py-2 rounded-lg border border-border text-muted-foreground text-xs font-bold hover:text-foreground hover:bg-secondary disabled:opacity-50 transition-colors active:scale-[0.98]"
              >
                {pausing ? <Loader2 size={13} className="inline mr-1 animate-spin" /> : null}
                Pause
              </button>
            )}
            <button
              type="button"
              onClick={onLaunch}
              disabled={launching || dirty || saveStatus === 'saving'}
              className="btn-gold px-3 py-2 text-xs font-bold disabled:opacity-60 flex items-center gap-1.5 active:scale-[0.98]"
            >
              {launching ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
              {isPublished ? 'Publish Updates' : 'Publish'}
            </button>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground">Draft Preview is private. Publish when the storefront is ready.</p>
      </div>

      {/* Sections */}
      <div className="flex-1 overflow-y-auto" ref={scrollContainerRef}>
        {/* STORE IDENTITY */}
        <AccordionSection section={sections.find((s) => s.id === 'identity')!} onToggle={toggleSection}>
          <div className="space-y-3">
            {/* Logo */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Logo</label>
              <div
                onClick={() => logoInputRef.current?.click()}
                className="w-16 h-16 rounded-full border-2 border-dashed border-border hover:border-primary/40 flex items-center justify-center cursor-pointer overflow-hidden transition-colors bg-secondary/30"
              >
                {uploadingLogo ? (
                  <Loader2 size={18} className="animate-spin text-muted-foreground" />
                ) : logoUrl ? (
                  <img src={logoUrl} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <Upload size={20} className="text-muted-foreground/40" />
                )}
              </div>
              <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </div>

            {/* Store Name */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Store Name</label>
              <input
                value={localBrandName}
                onChange={(e) => { const value = e.target.value; setLocalBrandName(value); onBrandNameChange(value); }}
                onBlur={() => onBrandNameChange(localBrandName)}
                placeholder="e.g. Lusaka Threads"
                className={inputClass}
              />
            </div>

            {/* Category */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Category</label>
              <select
                value={businessType}
                onChange={(e) => onBusinessTypeChange?.(e.target.value)}
                className={inputClass}
              >
                <option value="retail">Retail</option>
                <option value="food">Food & Beverage</option>
                <option value="beauty">Beauty & Wellness</option>
                <option value="services">Services</option>
                <option value="digital">Digital Products</option>
              </select>
            </div>

            {/* Verified Toggle */}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="verified"
                checked={isVerified}
                onChange={(e) => onVerifiedChange?.(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <label htmlFor="verified" className="text-xs font-semibold text-foreground">
                Mark as Verified
              </label>
            </div>

            {/* Store URL */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Store URL</label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">/store/</span>
                <input
                  value={localStoreSlug}
                  onChange={(e) => { const value = e.target.value; setLocalStoreSlug(value); onSlugChange(value); }}
                  onBlur={() => onSlugChange(localStoreSlug)}
                  placeholder="store-name"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">
                Description (max 120 chars)
              </label>
              <textarea
                value={localDescription}
                onChange={(e) => { const value = e.target.value.slice(0, 120); setLocalDescription(value); onDescriptionChange(value); }}
                onBlur={() => onDescriptionChange(localDescription)}
                placeholder="Tell customers about your store..."
                rows={2}
                maxLength={120}
                className={`${inputClass} resize-none`}
              />
              <p className="text-xs text-muted-foreground mt-1">{localDescription.length}/120</p>
            </div>

            {/* WhatsApp */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">WhatsApp Number</label>
              <input
                value={localWhatsappNumber}
                onChange={(e) => { const value = e.target.value; setLocalWhatsappNumber(value); onWhatsappChange(value); }}
                onBlur={() => onWhatsappChange(localWhatsappNumber)}
                placeholder="+260 9XX XXX XXX"
                className={inputClass}
              />
            </div>
          </div>
        </AccordionSection>

        {/* BRAND COLORS */}
        <AccordionSection section={sections.find((s) => s.id === 'branding')!} onToggle={toggleSection}>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">These colors will be applied to your storefront cards, buttons, and accents.</p>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Primary</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={localBrandColors.primary}
                    onChange={(e) => handleBrandColorsChange({ ...localBrandColors, primary: e.target.value })}
                    className="w-8 h-8 rounded border border-border cursor-pointer"
                  />
                  <input
                    type="text"
                    value={localBrandColors.primary}
                    onChange={(e) => handleBrandColorsChange({ ...localBrandColors, primary: e.target.value })}
                    onBlur={saveBrandColors}
                    className={inputClass}
                    placeholder="#B37C1C"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Secondary</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={localBrandColors.secondary}
                    onChange={(e) => handleBrandColorsChange({ ...localBrandColors, secondary: e.target.value })}
                    className="w-8 h-8 rounded border border-border cursor-pointer"
                  />
                  <input
                    type="text"
                    value={localBrandColors.secondary}
                    onChange={(e) => handleBrandColorsChange({ ...localBrandColors, secondary: e.target.value })}
                    onBlur={saveBrandColors}
                    className={inputClass}
                    placeholder="#D4A574"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Accent</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={localBrandColors.accent}
                    onChange={(e) => handleBrandColorsChange({ ...localBrandColors, accent: e.target.value })}
                    className="w-8 h-8 rounded border border-border cursor-pointer"
                  />
                  <input
                    type="text"
                    value={localBrandColors.accent}
                    onChange={(e) => handleBrandColorsChange({ ...localBrandColors, accent: e.target.value })}
                    onBlur={saveBrandColors}
                    className={inputClass}
                    placeholder="#FFFBF2"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              {Object.entries(BUSINESS_TYPE_PRESETS).map(([type, colors]) => (
                <button
                  key={type}
                  onClick={() => handleBrandColorsChange(colors)}
                  className="flex-1 px-2 py-1.5 text-xs font-semibold rounded-lg border transition-colors
                    hover:bg-secondary/50"
                  style={{ 
                    borderColor: colors.primary,
                    color: colors.primary,
                    background: `${colors.primary}10`
                  }}
                >
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </AccordionSection>

        {/* BACKGROUND BANNER */}
        <AccordionSection section={sections.find((s) => s.id === 'background')!} onToggle={toggleSection}>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Displayed at the top of your storefront page.</p>
            
            {/* Type Selector */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Banner Type</label>
              <div className="flex gap-2">
                {(['gradient', 'image', 'pattern'] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => handleBackgroundBannerChange({ ...localBackgroundBanner, type })}
                    className={`flex-1 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      localBackgroundBanner.type === type
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'text-muted-foreground border-border hover:bg-secondary/50'
                    }`}
                  >
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Gradient Options */}
            {localBackgroundBanner.type === 'gradient' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Start Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={localBackgroundBanner.gradient?.[0] || '#B37C1C'}
                      onChange={(e) => handleBackgroundBannerChange({
                        ...localBackgroundBanner,
                        gradient: [e.target.value, localBackgroundBanner.gradient?.[1] || '#1a1a2e']
                      })}
                      className="w-8 h-8 rounded border border-border cursor-pointer"
                    />
                    <input
                      type="text"
                      value={localBackgroundBanner.gradient?.[0] || '#B37C1C'}
                      onChange={(e) => handleBackgroundBannerChange({
                        ...localBackgroundBanner,
                        gradient: [e.target.value, localBackgroundBanner.gradient?.[1] || '#1a1a2e']
                      })}
                      onBlur={saveBackgroundBanner}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">End Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={localBackgroundBanner.gradient?.[1] || '#1a1a2e'}
                      onChange={(e) => handleBackgroundBannerChange({
                        ...localBackgroundBanner,
                        gradient: [localBackgroundBanner.gradient?.[0] || '#B37C1C', e.target.value]
                      })}
                      className="w-8 h-8 rounded border border-border cursor-pointer"
                    />
                    <input
                      type="text"
                      value={localBackgroundBanner.gradient?.[1] || '#1a1a2e'}
                      onChange={(e) => handleBackgroundBannerChange({
                        ...localBackgroundBanner,
                        gradient: [localBackgroundBanner.gradient?.[0] || '#B37C1C', e.target.value]
                      })}
                      onBlur={saveBackgroundBanner}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Image Upload */}
            {localBackgroundBanner.type === 'image' && (
              <div>
                <label className="text-xs font-semibold text-foreground mb-1.5 block">Banner Image</label>
                <div
                  onClick={() => bannerInputRef.current?.click()}
                  className="w-full h-32 rounded-lg border-2 border-dashed border-border hover:border-primary/40 flex items-center justify-center cursor-pointer overflow-hidden transition-colors bg-secondary/30"
                >
                  {uploadingBanner ? (
                    <Loader2 size={20} className="animate-spin text-muted-foreground" />
                  ) : localBackgroundBanner.url ? (
                    <img src={localBackgroundBanner.url} alt="Banner" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center">
                      <Upload size={24} className="mx-auto text-muted-foreground/40" />
                      <p className="text-xs text-muted-foreground mt-1">Click to upload banner image</p>
                    </div>
                  )}
                </div>
                <input ref={bannerInputRef} type="file" accept="image/*" onChange={handleBannerUpload} className="hidden" />
              </div>
            )}

            {/* Pattern Options */}
            {localBackgroundBanner.type === 'pattern' && (
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Pattern SVG</label>
                <textarea
                  value={localBackgroundBanner.pattern || ''}
                  onChange={(e) => handleBackgroundBannerChange({ ...localBackgroundBanner, pattern: e.target.value })}
                  onBlur={saveBackgroundBanner}
                  placeholder='<svg>...</svg> or paste SVG markup'
                  rows={3}
                  className={`${inputClass} font-mono text-xs resize-none`}
                />
                <p className="text-xs text-muted-foreground">Paste SVG pattern markup. Will be used as repeating background.</p>
              </div>
            )}

            <button
              onClick={saveBackgroundBanner}
              className="w-full px-3 py-2 bg-primary text-primary-foreground rounded-lg font-semibold text-xs hover:bg-primary/90 transition-colors"
            >
              Save Background
            </button>
          </div>
        </AccordionSection>

        {/* ABOUT US */}
        <AccordionSection section={sections.find((s) => s.id === 'about')!} onToggle={toggleSection}>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Shown in the hero section of your storefront.</p>
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">About Us Text</label>
              <textarea
                value={localAboutUsText}
                onChange={(e) => handleAboutUsChange(e.target.value)}
                onBlur={saveAboutUs}
                placeholder="Tell customers about your store, mission, and values..."
                rows={4}
                maxLength={500}
                className={`${inputClass} resize-none`}
              />
              <p className="text-xs text-muted-foreground mt-1">{localAboutUsText.length}/500</p>
            </div>
          </div>
        </AccordionSection>

        {/* HERO SECTION */}
        <AccordionSection section={sections.find((s) => s.id === 'hero')!} onToggle={toggleSection}>
          <div className="space-y-3">
            {/* Hero Image/Video */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Featured Media (Image or Video)</label>
              <div
                onClick={() => heroInputRef.current?.click()}
                className="w-full h-32 rounded-lg border-2 border-dashed border-border hover:border-primary/40 flex items-center justify-center cursor-pointer overflow-hidden transition-colors bg-secondary/30"
              >
                {uploadingHero ? (
                  <Loader2 size={20} className="animate-spin text-muted-foreground" />
                ) : heroImageUrl ? (
                  heroImageUrl.includes('.mp4') || heroImageUrl.includes('.webm') || heroImageUrl.includes('.mov') ? (
                    <video src={heroImageUrl} className="w-full h-full object-cover" />
                  ) : (
                    <img src={heroImageUrl} alt="Hero" className="w-full h-full object-cover" />
                  )
                ) : (
                  <div className="text-center">
                    <Upload size={24} className="mx-auto text-muted-foreground/40" />
                    <p className="text-xs text-muted-foreground mt-1">Click to upload image or video</p>
                  </div>
                )}
              </div>
              <input ref={heroInputRef} type="file" accept="image/*,video/*" onChange={handleHeroUpload} className="hidden" />
            </div>

            {/* Feature Image */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Feature Image (replaces hero media on storefront)</label>
              <div
                onClick={() => featureImageInputRef.current?.click()}
                className="w-full h-32 rounded-lg border-2 border-dashed border-border hover:border-primary/40 flex items-center justify-center cursor-pointer overflow-hidden transition-colors bg-secondary/30"
              >
                {uploadingFeatureImage ? (
                  <Loader2 size={20} className="animate-spin text-muted-foreground" />
                ) : localFeatureImageUrl ? (
                  <img src={localFeatureImageUrl} alt="Feature" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center">
                    <Image size={24} className="mx-auto text-muted-foreground/40" />
                    <p className="text-xs text-muted-foreground mt-1">Click to upload feature image</p>
                  </div>
                )}
              </div>
              <input ref={featureImageInputRef} type="file" accept="image/*" onChange={handleFeatureImageUpload} className="hidden" />
            </div>

            {/* Hero Title */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Main Heading</label>
              <input
                value={localHeroTitle}
                onChange={(e) => { const value = e.target.value; setLocalHeroTitle(value); onHeroTitleChange(value); }}
                onBlur={() => onHeroTitleChange(localHeroTitle)}
                placeholder="Your store heading..."
                className={inputClass}
              />
            </div>

            {/* Hero Subtitle */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Tagline</label>
              <input
                value={localHeroSubtitle}
                onChange={(e) => { const value = e.target.value; setLocalHeroSubtitle(value); onHeroSubtitleChange(value); }}
                onBlur={() => onHeroSubtitleChange(localHeroSubtitle)}
                placeholder="Premium Quality, Fast Delivery"
                className={inputClass}
              />
            </div>
          </div>
        </AccordionSection>

        {/* PRODUCTS & SERVICES */}
        <AccordionSection section={sections.find((s) => s.id === 'products')!} onToggle={toggleSection}>
          <div className="space-y-3">
            <button
              onClick={onAddProduct}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 transition-colors text-sm"
            >
              <Plus size={16} /> Add Product/Service
            </button>

            {products.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                <p className="text-xs mb-2">No products yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {products.map((p) => (
                  <div key={p.id} className="border border-border rounded-lg p-2 bg-secondary/20 hover:bg-secondary/40 transition-colors text-xs">
                    <div className="flex items-start gap-2 mb-2">
                      {p.image_url && (
                        <img src={p.image_url} alt={p.product_name} className="w-10 h-10 rounded object-cover" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-foreground line-clamp-1">{p.product_name}</p>
                        <p className="text-primary font-bold">ZMW {p.price}</p>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => onEditProduct(p)}
                        className="flex-1 px-2 py-1 text-xs font-semibold text-primary border border-primary/30 rounded hover:bg-primary/5 transition-colors inline-flex items-center justify-center gap-1"
                      >
                        <Edit size={10} /> Edit
                      </button>
                      <button
                        onClick={() => onDeleteProduct(p.id)}
                        className="flex-1 px-2 py-1 text-xs font-semibold text-destructive border border-destructive/30 rounded hover:bg-destructive/5 transition-colors inline-flex items-center justify-center gap-1"
                      >
                        <Trash2 size={10} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </AccordionSection>

        {/* PROMOTIONS */}
        <AccordionSection section={sections.find((s) => s.id === 'promotions')!} onToggle={toggleSection}>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-foreground">Active Promos: {promos.length}</p>
              <button
                onClick={() => setShowPromoForm(!showPromoForm)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Plus size={14} /> {showPromoForm ? 'Cancel' : 'Add Promo'}
              </button>
            </div>

            {showPromoForm && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3 border border-primary/20 bg-primary/5 rounded-lg space-y-3"
              >
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Promo Code</label>
                  <input
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="e.g. HIVE20"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1 block">Type</label>
                    <select
                      value={promoType}
                      onChange={(e) => setPromoType(e.target.value as 'percentage' | 'fixed')}
                      className={inputClass}
                    >
                      <option value="percentage">Percentage %</option>
                      <option value="fixed">Fixed ZMW</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1 block">Discount</label>
                    <input
                      type="number"
                      value={promoDiscount}
                      onChange={(e) => setPromoDiscount(e.target.value)}
                      placeholder={promoType === 'percentage' ? '20' : '500'}
                      className={inputClass}
                    />
                  </div>
                </div>

                <button
                  onClick={addPromo}
                  type="button"
                  className="w-full px-3 py-2 bg-primary text-primary-foreground rounded-lg font-semibold text-xs hover:bg-primary/90 transition-colors flex items-center justify-center gap-1.5 active:scale-[0.98]"
                >
                  <Check size={14} /> Add Promo Code
                </button>
              </motion.div>
            )}

            {promos.length > 0 ? (
              <div className="space-y-2">
                {promos.map((promo) => (
                  <div
                    key={promo.id}
                    className="flex items-center justify-between px-3 py-2.5 bg-secondary/30 rounded-lg border border-border/50 hover:border-border transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-primary text-sm">{promo.code}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {promo.discount}{promo.type === 'percentage' ? '%' : ' ZMW'} off
                      </p>
                    </div>
                    <button
                      onClick={() => deletePromo(promo.id)}
                      className="p-1.5 rounded-lg text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : !showPromoForm ? (
              <p className="text-xs text-muted-foreground text-center py-3 italic">
                No promos yet. Click "Add Promo" to create discount codes.
              </p>
            ) : null}
          </div>
        </AccordionSection>

        {/* SHOW DEALS SECTION TOGGLE */}
        <div className="border-b border-border">
          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders size={18} className="text-muted-foreground" />
              <span className="text-xs font-semibold text-foreground">Show Deals Section on Storefront</span>
            </div>
            <button
              onClick={toggleShowDeals}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                localShowDealsSection ? 'bg-primary' : 'bg-secondary/50'
              }`}
              role="switch"
              aria-checked={localShowDealsSection}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  localShowDealsSection ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* AUTO CONTENT */}
        <AccordionSection section={sections.find((s) => s.id === 'content')!} onToggle={toggleSection}>
          <div className="space-y-3">
            {[
              { label: 'How It Works', key: 'howItWorks' },
              { label: 'What You Get', key: 'whatYouGet' },
              { label: 'Availability Status', key: 'availability' },
            ].map((item) => (
              <div key={item.key} className="p-2 bg-secondary/30 rounded">
                <div className="flex items-center gap-2 mb-1">
                  <input type="checkbox" defaultChecked className="w-3 h-3 rounded" />
                  <label className="text-xs font-semibold text-foreground">{item.label}</label>
                </div>
                <p className="text-xs text-muted-foreground">Auto-generated based on your store type</p>
              </div>
            ))}
          </div>
        </AccordionSection>

        {/* STORE SETTINGS */}
        <AccordionSection section={sections.find((s) => s.id === 'settings')!} onToggle={toggleSection}>
          <div className="space-y-3">
            {/* Public Link */}
            {storeUrl && (
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Public Link</label>
                <div className="flex gap-1.5">
                  <input
                    value={storeUrl}
                    readOnly
                    className={`${inputClass} bg-secondary/50`}
                  />
                  <button
                    onClick={copyLink}
                    disabled={copyingLink}
                    className="px-3 py-2 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors flex items-center gap-1 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {copyingLink ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" style={{ animation: 'spin 0.8s linear infinite' }}>
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" strokeDasharray="30 70" />
                      </svg>
                    ) : copied ? (
                      <Check size={14} />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                  <a
                    href={storeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1"
                  >
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            )}

            {/* Store Status */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Store Status</label>
              <select className={inputClass}>
                <option>Active</option>
                <option>Paused</option>
              </select>
            </div>
          </div>
        </AccordionSection>
      </div>
    </div>
  );
};

export default StorefrontEditorPanel;
