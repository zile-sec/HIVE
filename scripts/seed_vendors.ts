import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://cnaajzmbkisybwnjeiie.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuYWFqem1ia2lzeWJ3bmplaWllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NjY0NTIsImV4cCI6MjA5MDA0MjQ1Mn0.4YL8sotyk8noKqUMMcciWSwcIRG4_oy-J4a-B1KJA2o";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const vendorTemplates = [
  {
    brand_name: "Fresh Market Lusaka",
    description: "Premium fresh produce, organic foods, and local specialties. Direct from farms.",
    business_type: "retail",
    whatsapp_number: "+260971234001",
  },
  {
    brand_name: "TechHub Zambia",
    description: "Latest electronics, smartphones, laptops, and tech accessories",
    business_type: "electronics",
    whatsapp_number: "+260971234002",
  },
  {
    brand_name: "Fashion Forward Styles",
    description: "Trendy clothing, shoes, and fashion accessories for all occasions",
    business_type: "fashion",
    whatsapp_number: "+260971234003",
  },
  {
    brand_name: "Beauty & Wellness Plus",
    description: "Quality skincare, makeup, wellness products and natural cosmetics",
    business_type: "beauty",
    whatsapp_number: "+260971234004",
  },
  {
    brand_name: "Home & Living Designs",
    description: "Modern furniture, home decor, and living essentials",
    business_type: "home",
    whatsapp_number: "+260971234005",
  },
  {
    brand_name: "Artisan Crafts Studio",
    description: "Handcrafted goods, local art, and unique artisanal products",
    business_type: "crafts",
    whatsapp_number: "+260971234006",
  },
  {
    brand_name: "Fitness & Sports Hub",
    description: "Sports equipment, fitness gear, and professional training services",
    business_type: "services",
    whatsapp_number: "+260971234007",
  },
  {
    brand_name: "The Daily Cafe & Bakery",
    description: "Fresh baked bread, pastries, quality coffee and breakfast items",
    business_type: "food",
    whatsapp_number: "+260971234008",
  },
  {
    brand_name: "Pro Services Digital Agency",
    description: "Web design, digital marketing, consulting and professional services",
    business_type: "services",
    whatsapp_number: "+260971234009",
  },
  {
    brand_name: "Wholesale Traders Limited",
    description: "Bulk goods, wholesale products, and distributor pricing",
    business_type: "wholesale",
    whatsapp_number: "+260971234010",
  },
];

async function seedVendors() {
  console.log("🌱 Starting vendor seeding...\n");

  try {
    // Check if vendors already exist
    console.log("📋 Checking for existing vendors...");
    const { data: existing, error: checkError } = await supabase
      .from("sme_stores")
      .select("id")
      .limit(1);

    if (checkError) {
      console.error("❌ Error checking vendors:", checkError);
      process.exit(1);
    }

    if (existing && existing.length > 0) {
      console.log(`✅ Found ${existing.length} existing vendors\n`);
      const { data: allVendors } = await supabase
        .from("sme_stores")
        .select("id, brand_name");
      console.log("Existing vendors:");
      allVendors?.forEach((v) => {
        console.log(`   - ${v.brand_name} (ID: ${v.id})`);
      });
      return;
    }

    console.log("🛒 No vendors found. Creating new vendors...\n");

    let inserted = 0;
    let failed = 0;

    for (const vendor of vendorTemplates) {
      const { error, data } = await supabase
        .from("sme_stores")
        .insert({
          brand_name: vendor.brand_name,
          description: vendor.description,
          business_type: vendor.business_type,
          whatsapp_number: vendor.whatsapp_number,
        })
        .select();

      if (error) {
        console.error(`   ❌ Failed to insert "${vendor.brand_name}":`, error.message);
        failed++;
      } else {
        console.log(`   ✅ Created: ${vendor.brand_name} (ID: ${data?.[0]?.id})`);
        inserted++;
      }
    }

    console.log(`\n📊 Vendor Seeding Summary:`);
    console.log(`   ✅ Successfully created: ${inserted} vendors`);
    console.log(`   ❌ Failed: ${failed} vendors`);
    console.log(`\n🎉 Vendor seeding complete!`);

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Fatal error during seeding:", error);
    process.exit(1);
  }
}

seedVendors();
