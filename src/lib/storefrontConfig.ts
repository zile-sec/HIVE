import { supabase } from '@/integrations/supabase/client';

export interface BrandColors {
  primary: string;
  secondary: string;
  accent: string;
}

export interface BackgroundBanner {
  type: 'image' | 'pattern' | 'gradient';
  url?: string;
  pattern?: string;
  gradient?: [string, string];
}

export interface StorefrontConfig {
  brand_colors?: BrandColors;
  background_banner?: BackgroundBanner;
  feature_image_url?: string;
  about_us_text?: string;
  show_deals_section?: boolean;
  review_settings?: {
    enabled: boolean;
  };
  promos?: Array<{
    id: string;
    code: string;
    discount: number;
    type: 'percentage' | 'fixed';
    created_at: string;
  }>;
}
 
export const BUSINESS_TYPE_PRESETS: Record<string, BrandColors> = {
  retail: { primary: '#B37C1C', secondary: '#D4A574', accent: '#FFFBF2' },
  food: { primary: '#E85D2D', secondary: '#F39C12', accent: '#FFF8E1' },
  beauty: { primary: '#C2185B', secondary: '#EC407A', accent: '#FCE4EC' },
  services: { primary: '#1565C0', secondary: '#42A5F5', accent: '#E3F2FD' },
  digital: { primary: '#6A1B9A', secondary: '#AB47BC', accent: '#F3E5F5' },
};
 
const DEFAULT_BRAND_COLORS: BrandColors = BUSINESS_TYPE_PRESETS.retail;

export function getBrandColors(config: StorefrontConfig | undefined, businessType: string): BrandColors {
  if (config?.brand_colors?.primary && config?.brand_colors?.secondary && config?.brand_colors?.accent) {
    return config.brand_colors;
  }
  return BUSINESS_TYPE_PRESETS[businessType] || DEFAULT_BRAND_COLORS;
}

export function getBackgroundBanner(config: StorefrontConfig | undefined): BackgroundBanner | null {
  return config?.background_banner || null;
}

export function getFeatureImage(config: StorefrontConfig | undefined): string | null {
  return config?.feature_image_url || null;
}

export function getAboutUsText(config: StorefrontConfig | undefined, fallbackDescription: string): string {
  return config?.about_us_text || fallbackDescription || '';
}

export function getShowDealsSection(config: StorefrontConfig | undefined): boolean {
  return config?.show_deals_section ?? true;
}

export function getReviewEnabled(config: StorefrontConfig | undefined): boolean {
  return config?.review_settings?.enabled ?? true;
}

export function getPromos(config: StorefrontConfig | undefined): StorefrontConfig['promos'] {
  return config?.promos || [];
}

export function generateCSSVariables(brandColors: BrandColors): Record<string, string> {
  return {
    '--brand-primary': brandColors.primary,
    '--brand-secondary': brandColors.secondary,
    '--brand-accent': brandColors.accent,
    '--brand-primary-light': lightenColor(brandColors.primary, 0.08),
    '--brand-primary-lighter': lightenColor(brandColors.primary, 0.15),
    '--brand-secondary-light': lightenColor(brandColors.secondary, 0.08),
    '--brand-accent-dark': darkenColor(brandColors.accent, 0.2),
  };
}

function lightenColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.round((num >> 16) + (255 - (num >> 16)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 0x00FF) + (255 - ((num >> 8) & 0x00FF)) * amount));
  const b = Math.min(255, Math.round((num & 0x0000FF) + (255 - (num & 0x0000FF)) * amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function darkenColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.round((num >> 16) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 0x00FF) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 0x0000FF) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function getBackgroundBannerStyle(banner: BackgroundBanner | null): React.CSSProperties {
  if (!banner) return {};

  switch (banner.type) {
    case 'image':
      return banner.url ? {
        backgroundImage: `url(${banner.url})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      } : {};

    case 'gradient':
      return banner.gradient ? {
        background: `linear-gradient(135deg, ${banner.gradient[0]} 0%, ${banner.gradient[1]} 100%)`,
      } : {};

    case 'pattern':
      return banner.pattern ? {
        backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(banner.pattern)}")`,
        backgroundSize: '60px 60px',
      } : {};

    default:
      return {};
  }
}

export async function fetchStorefrontConfig(storeId: number): Promise<StorefrontConfig | null> {
  const { data, error } = await supabase
    .from('sme_stores')
    .select('storefront_config, business_type')
    .eq('id', storeId)
    .eq('is_published', true)
    .maybeSingle();

  if (error || !data) return null;
  return (data.storefront_config as StorefrontConfig) || {};
}

export function getDefaultConfig(businessType: string): StorefrontConfig {
  return {
    brand_colors: BUSINESS_TYPE_PRESETS[businessType] || DEFAULT_BRAND_COLORS,
    background_banner: { type: 'gradient', gradient: ['#B37C1C', '#1a1a2e'] },
    show_deals_section: true,
    review_settings: { enabled: true },
  };
}
