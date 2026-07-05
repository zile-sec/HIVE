import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://cnaajzmbkisybwnjeiie.supabase.co";
const SUPABASE_SERVICE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuYWFqem1ia2lzeWJ3bmplaWllIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDQ2NjQ1MiwiZXhwIjoyMDkwMDQyNDUyfQ.E97XOFxofJVmWOICiTGgTxOBb2ii171X8EIeIxKUCYU";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const vendorUpdates = [
  { id: 2, brand_name: "Tech Hub Zambia", business_type: "electronics", description: "Latest electronics and gadgets" },
  { id: 3, brand_name: "Fashion Forward Styles", business_type: "fashion", description: "Trendy clothing and accessories" },
  { id: 4, brand_name: "Health & Wellness Plus", business_type: "beauty", description: "Quality skincare and wellness" },
  { id: 5, brand_name: "Smart Living Home", business_type: "home", description: "Modern furniture and decor" },
  { id: 6, brand_name: "Premium Clothing Co", business_type: "fashion", description: "High-quality clothing items" },
  { id: 7, brand_name: "Artisan Crafts Studio", business_type: "crafts", description: "Handcrafted goods and art" },
  { id: 59, brand_name: "Fashion & Style Boutique", business_type: "fashion", description: "Premium fashion collection" },
  { id: 60, brand_name: "Fitness & Sports Hub", business_type: "services", description: "Sports equipment and services" },
  { id: 61, brand_name: "Fresh Food Market", business_type: "food", description: "Fresh and organic products" },
  { id: 62, brand_name: "Bakery & Cafe Lusaka", business_type: "food", description: "Fresh baked goods daily" },
  { id: 63, brand_name: "Premium Coffee Roasters", business_type: "food", description: "Quality coffee and beverages" },
  { id: 64, brand_name: "Organic Produce Farm", business_type: "food", description: "Fresh organic produce" },
  { id: 65, brand_name: "Fresh Market Lusaka", business_type: "retail", description: "Premium fresh produce" },
  { id: 66, brand_name: "Local Farm Supplies", business_type: "food", description: "Farm fresh products" },
  { id: 55, brand_name: "Natural Honey Producers", business_type: "food", description: "Pure honey and bee products" },
  { id: 56, brand_name: "Organic Wellness Store", business_type: "beauty", description: "Natural beauty products" },
  { id: 57, brand_name: "Professional Services Hub", business_type: "services", description: "Consulting and professional services" },
  { id: 50, brand_name: "Digital Agency Pro", business_type: "services", description: "Web design and digital services" },
  { id: 69, brand_name: "Multi-Category Store", business_type: "retail", description: "Variety of products and services" },
];

async function updateVendors() {
  console.log("🏪 Updating vendor names and details...\n");

  let updated = 0;
  let failed = 0;

  for (const vendor of vendorUpdates) {
    const { error } = await supabase
      .from("sme_stores")
      .update({
        brand_name: vendor.brand_name,
        business_type: vendor.business_type,
        description: vendor.description,
      })
      .eq("id", vendor.id);

    if (error) {
      console.error(`   ❌ Failed to update vendor ${vendor.id}:`, error.message);
      failed++;
    } else {
      console.log(`   ✅ Updated: ${vendor.brand_name} (ID: ${vendor.id})`);
      updated++;
    }
  }

  console.log(`\n📊 Update Summary:`);
  console.log(`   ✅ Updated: ${updated} vendors`);
  console.log(`   ❌ Failed: ${failed} vendors`);
  console.log(`\n🎉 Vendor updates complete!`);

  if (failed > 0) {
    process.exit(1);
  }
}

updateVendors();
