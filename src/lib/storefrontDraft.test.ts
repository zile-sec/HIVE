import { describe, expect, it } from "vitest";
import {
  createStorefrontDraftSnapshot,
  type StorefrontDraftStore,
} from "@/lib/ensureStorefrontDraft";

describe("createStorefrontDraftSnapshot", () => {
  it("merges legacy store fields, config, and catalogue rows into one draft", () => {
    const store: StorefrontDraftStore = {
      id: 42,
      owner_user_id: "owner-1",
      brand_name: "Hive Market",
      description: "Published description",
      banner_url: "https://cdn.example/banner.jpg",
      logo_url: "https://cdn.example/logo.jpg",
      whatsapp_number: "+260970000000",
      business_type: "retail",
      store_slug: "hive-market",
      hero_title: null,
      hero_subtitle: null,
      draft_data: {
        brand_name: "Hive Market Draft",
        hero_title: "Fresh finds",
        promos: [{ id: "promo-1", code: "SAVE10", discount: 10, type: "percentage", created_at: "2026-01-01" }],
      },
      storefront_config: {
        brand_colors: { primary: "#111111", secondary: "#222222", accent: "#333333" },
        show_deals_section: false,
        about_us_text: "A local market",
      },
    };

    const snapshot = createStorefrontDraftSnapshot(store, [
      {
        id: 7,
        product_name: "Honey",
        price: 25,
        description: "Raw honey",
        image_url: "https://cdn.example/honey.jpg",
        item_type: "physical",
        category: "Pantry",
        discount_type: "none",
        discount_value: null,
        media_gallery: [],
        variants: [],
        stock_count: 12,
        stock_quantity: 12,
        duration: null,
        location_type: null,
      },
    ]);

    expect(snapshot.brand_name).toBe("Hive Market Draft");
    expect(snapshot.hero_title).toBe("Fresh finds");
    expect(snapshot.hero_image_url).toBe("https://cdn.example/banner.jpg");
    expect(snapshot.storefront_config.show_deals_section).toBe(false);
    expect(snapshot.storefront_config.promos).toHaveLength(1);
    expect(snapshot.offers).toEqual([
      expect.objectContaining({ id: 7, name: "Honey", price: "25", stock: "12" }),
    ]);
  });

  it("keeps the store row as the fallback when legacy draft fields are absent", () => {
    const store: StorefrontDraftStore = {
      id: 4,
      owner_user_id: "owner-2",
      brand_name: "Corner Shop",
      description: null,
      banner_url: null,
      logo_url: null,
      whatsapp_number: null,
      business_type: null,
      store_slug: "corner-shop",
      hero_title: "Welcome",
      hero_subtitle: "Shop local",
      draft_data: null,
      storefront_config: null,
    };

    const snapshot = createStorefrontDraftSnapshot(store, []);

    expect(snapshot.brand_name).toBe("Corner Shop");
    expect(snapshot.hero_title).toBe("Welcome");
    expect(snapshot.hero_subtitle).toBe("Shop local");
    expect(snapshot.offers).toEqual([]);
  });
});
