import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://cnaajzmbkisybwnjeiie.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuYWFqem1ia2lzeWJ3bmplaWllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NjY0NTIsImV4cCI6MjA5MDA0MjQ1Mn0.4YL8sotyk8noKqUMMcciWSwcIRG4_oy-J4a-B1KJA2o";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const productTemplates = [
  // Electronics
  {
    product_name: "Wireless Headphones",
    category: "Electronics",
    price: 299,
    old_price: 399,
    stock_count: 15,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "USB-C Cable (2m)",
    category: "Electronics",
    price: 45,
    old_price: 60,
    stock_count: 50,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Laptop Stand",
    category: "Electronics",
    price: 150,
    old_price: 200,
    stock_count: 8,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Portable Phone Charger",
    category: "Electronics",
    price: 89,
    old_price: 120,
    stock_count: 25,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Smart Watch Band (Silicone)",
    category: "Electronics",
    price: 35,
    old_price: 50,
    stock_count: 40,
    item_type: "product",
    fulfillment_type: "express",
  },

  // Clothing
  {
    product_name: "Cotton T-Shirt",
    category: "Clothing",
    price: 120,
    old_price: 180,
    stock_count: 30,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Denim Jeans",
    category: "Clothing",
    price: 350,
    old_price: 500,
    stock_count: 12,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Leather Jacket",
    category: "Clothing",
    price: 1200,
    old_price: 1500,
    stock_count: 5,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Sports Running Shoes",
    category: "Clothing",
    price: 280,
    old_price: 380,
    stock_count: 18,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Casual Summer Dress",
    category: "Clothing",
    price: 200,
    old_price: 300,
    stock_count: 22,
    item_type: "product",
    fulfillment_type: "standard",
  },

  // Food & Beverages
  {
    product_name: "Freshly Baked Bread",
    category: "Food",
    price: 25,
    old_price: 35,
    stock_count: 60,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Organic Coffee Beans (500g)",
    category: "Food",
    price: 180,
    old_price: 240,
    stock_count: 20,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Fresh Fruit Basket",
    category: "Food",
    price: 80,
    old_price: 120,
    stock_count: 35,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Free Range Eggs (12 pack)",
    category: "Food",
    price: 60,
    old_price: 85,
    stock_count: 45,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Artisanal Honey Jar (500ml)",
    category: "Food",
    price: 95,
    old_price: 130,
    stock_count: 15,
    item_type: "product",
    fulfillment_type: "standard",
  },

  // Beauty & Personal Care
  {
    product_name: "Organic Face Moisturizer",
    category: "Beauty",
    price: 150,
    old_price: 220,
    stock_count: 25,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Natural Shampoo Bar",
    category: "Beauty",
    price: 75,
    old_price: 110,
    stock_count: 40,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Luxury Face Mask (3-pack)",
    category: "Beauty",
    price: 200,
    old_price: 280,
    stock_count: 18,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Premium Makeup Brush Set",
    category: "Beauty",
    price: 320,
    old_price: 450,
    stock_count: 10,
    item_type: "product",
    fulfillment_type: "express",
  },

  // Services
  {
    product_name: "Web Design Package",
    category: "Services",
    price: 2000,
    old_price: 2500,
    stock_count: 1,
    item_type: "service",
    fulfillment_type: "standard",
  },
  {
    product_name: "Professional Photography Session (2hrs)",
    category: "Services",
    price: 500,
    old_price: 650,
    stock_count: 5,
    item_type: "service",
    fulfillment_type: "standard",
  },
  {
    product_name: "Personal Training Session",
    category: "Services",
    price: 150,
    old_price: 200,
    stock_count: 20,
    item_type: "service",
    fulfillment_type: "standard",
  },
  {
    product_name: "Social Media Management (Monthly)",
    category: "Services",
    price: 1200,
    old_price: 1500,
    stock_count: 3,
    item_type: "service",
    fulfillment_type: "standard",
  },

  // Home & Garden
  {
    product_name: "Indoor Plant (Monstera)",
    category: "Home",
    price: 180,
    old_price: 250,
    stock_count: 12,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Decorative Throw Pillow",
    category: "Home",
    price: 120,
    old_price: 160,
    stock_count: 28,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Coffee Table (Modern Design)",
    category: "Home",
    price: 800,
    old_price: 1100,
    stock_count: 4,
    item_type: "product",
    fulfillment_type: "standard",
  },
];

async function seedDatabase() {
  console.log("🌱 Starting marketplace product seeding...\n");

  try {
    // Step 1: Get existing vendors
    console.log("📦 Fetching existing vendors from sme_stores...");
    const { data: vendors, error: vendorError } = await supabase
      .from("sme_stores")
      .select("id, brand_name");

    if (vendorError) {
      console.error("❌ Error fetching vendors:", vendorError);
      process.exit(1);
    }

    if (!vendors || vendors.length === 0) {
      console.error("❌ No vendors found in database. Please create vendors first.");
      process.exit(1);
    }

    console.log(`✅ Found ${vendors.length} vendors\n`);

    // Check for existing products
    console.log("📋 Checking for existing products...");
    const { data: existingProducts, error: checkError } = await supabase
      .from("hive_catalogue")
      .select("id")
      .limit(1);

    if (checkError) {
      console.error("❌ Error checking products:", checkError);
      process.exit(1);
    }

    if (existingProducts && existingProducts.length > 0) {
      console.log(`✅ Found existing products in catalogue. Skipping to avoid duplicates.\n`);
      return;
    }

    // Step 2: Insert products
    console.log("🛍️  Inserting products into hive_catalogue...");
    let inserted = 0;
    let failed = 0;

    for (let i = 0; i < productTemplates.length; i++) {
      const product = productTemplates[i];
      const randomVendor = vendors[i % vendors.length];

      const { error } = await supabase.from("hive_catalogue").insert({
        product_name: product.product_name,
        category: product.category,
        price: product.price,
        old_price: product.old_price,
        stock_count: product.stock_count,
        item_type: product.item_type,
        fulfillment_type: product.fulfillment_type,
        sme_id: randomVendor.id,
        is_active: true,
      });

      if (error) {
        console.error(`   ❌ Failed to insert "${product.product_name}":`, error.message);
        failed++;
      } else {
        console.log(
          `   ✅ Inserted: ${product.product_name} → ${randomVendor.brand_name}`
        );
        inserted++;
      }
    }

    console.log(`\n📊 Seeding Summary:`);
    console.log(`   ✅ Successfully inserted: ${inserted} products`);
    console.log(`   ❌ Failed: ${failed} products`);
    console.log(`   📦 Total vendors used: ${vendors.length}`);
    console.log(`\n🎉 Marketplace seeding complete!`);

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Fatal error during seeding:", error);
    process.exit(1);
  }
}

seedDatabase();
