import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://cnaajzmbkisybwnjeiie.supabase.co";
const SUPABASE_SERVICE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuYWFqem1ia2lzeWJ3bmplaWllIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDQ2NjQ1MiwiZXhwIjoyMDkwMDQyNDUyfQ.E97XOFxofJVmWOICiTGgTxOBb2ii171X8EIeIxKUCYU";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const freshProducts = [
  // Electronics
  {
    product_name: "Wireless Bluetooth Headphones",
    category: "Electronics",
    price: 299,
    old_price: 399,
    stock_count: 15,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "USB-C Fast Charging Cable (2m)",
    category: "Electronics",
    price: 45,
    old_price: 60,
    stock_count: 50,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Ergonomic Laptop Stand",
    category: "Electronics",
    price: 150,
    old_price: 200,
    stock_count: 8,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "20000mAh Portable Power Bank",
    category: "Electronics",
    price: 89,
    old_price: 120,
    stock_count: 25,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Smart Watch Fitness Tracker",
    category: "Electronics",
    price: 180,
    old_price: 250,
    stock_count: 12,
    item_type: "product",
    fulfillment_type: "express",
  },

  // Clothing
  {
    product_name: "Premium Cotton T-Shirt",
    category: "Clothing",
    price: 120,
    old_price: 180,
    stock_count: 30,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Classic Denim Jeans",
    category: "Clothing",
    price: 350,
    old_price: 500,
    stock_count: 12,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Leather Jacket Premium",
    category: "Clothing",
    price: 1200,
    old_price: 1500,
    stock_count: 5,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Running Sports Shoes",
    category: "Clothing",
    price: 280,
    old_price: 380,
    stock_count: 18,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Summer Casual Dress",
    category: "Clothing",
    price: 200,
    old_price: 300,
    stock_count: 22,
    item_type: "product",
    fulfillment_type: "standard",
  },

  // Food & Beverages
  {
    product_name: "Freshly Baked Whole Wheat Bread",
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
    product_name: "Fresh Mixed Fruit Basket",
    category: "Food",
    price: 80,
    old_price: 120,
    stock_count: 35,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Free Range Eggs (Dozen)",
    category: "Food",
    price: 60,
    old_price: 85,
    stock_count: 45,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Natural Honey Jar (500ml)",
    category: "Food",
    price: 95,
    old_price: 130,
    stock_count: 15,
    item_type: "product",
    fulfillment_type: "standard",
  },

  // Beauty & Personal Care
  {
    product_name: "Organic Face Moisturizer Cream",
    category: "Beauty",
    price: 150,
    old_price: 220,
    stock_count: 25,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Natural Shampoo Bar (Organic)",
    category: "Beauty",
    price: 75,
    old_price: 110,
    stock_count: 40,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Luxury Face Mask Set (3-pack)",
    category: "Beauty",
    price: 200,
    old_price: 280,
    stock_count: 18,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Professional Makeup Brush Set",
    category: "Beauty",
    price: 320,
    old_price: 450,
    stock_count: 10,
    item_type: "product",
    fulfillment_type: "express",
  },

  // Services
  {
    product_name: "Web Design & Development",
    category: "Services",
    price: 2000,
    old_price: 2500,
    stock_count: 5,
    item_type: "service",
    fulfillment_type: "standard",
  },
  {
    product_name: "Professional Photography Session (2hrs)",
    category: "Services",
    price: 500,
    old_price: 650,
    stock_count: 8,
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
    stock_count: 5,
    item_type: "service",
    fulfillment_type: "standard",
  },

  // Home & Garden
  {
    product_name: "Indoor Monstera Plant",
    category: "Home",
    price: 180,
    old_price: 250,
    stock_count: 12,
    item_type: "product",
    fulfillment_type: "standard",
  },
  {
    product_name: "Decorative Throw Pillow Set",
    category: "Home",
    price: 120,
    old_price: 160,
    stock_count: 28,
    item_type: "product",
    fulfillment_type: "express",
  },
  {
    product_name: "Modern Coffee Table",
    category: "Home",
    price: 800,
    old_price: 1100,
    stock_count: 4,
    item_type: "product",
    fulfillment_type: "standard",
  },
];

async function seedMarketplace() {
  console.log("🌱 Starting complete marketplace seeding...\n");

  try {
    // Step 1: Get vendors
    console.log("📦 Fetching vendors...");
    const { data: vendors, error: vendorError } = await supabase
      .from("sme_stores")
      .select("id, brand_name");

    if (vendorError) {
      console.error("❌ Error fetching vendors:", vendorError);
      process.exit(1);
    }

    if (!vendors || vendors.length === 0) {
      console.error("❌ No vendors found. Run seed_vendors.ts first.");
      process.exit(1);
    }

    console.log(`✅ Found ${vendors.length} vendors\n`);

    // Step 2: Delete old dummy products
    console.log("🗑️  Clearing old products...");
    const { error: deleteError } = await supabase
      .from("hive_catalogue")
      .delete()
      .neq("id", 0); // Delete all

    if (deleteError && deleteError.message !== "No rows matched the query") {
      console.warn("⚠️  Warning during cleanup:", deleteError.message);
    } else {
      console.log("✅ Old products cleared\n");
    }

    // Step 3: Insert fresh products
    console.log("🛍️  Inserting fresh products...");
    let inserted = 0;
    let failed = 0;

    for (let i = 0; i < freshProducts.length; i++) {
      const product = freshProducts[i];
      const vendor = vendors[i % vendors.length];

      const { error, data } = await supabase
        .from("hive_catalogue")
        .insert({
          product_name: product.product_name,
          category: product.category,
          price: product.price,
          old_price: product.old_price,
          stock_count: product.stock_count,
          item_type: product.item_type,
          fulfillment_type: product.fulfillment_type,
          sme_id: vendor.id,
          is_active: true,
        })
        .select();

      if (error) {
        console.error(
          `   ❌ Failed: ${product.product_name}`,
          error.message.substring(0, 50)
        );
        failed++;
      } else {
        console.log(`   ✅ ${product.product_name} → ${vendor.brand_name}`);
        inserted++;
      }
    }

    console.log(`\n📊 Seeding Summary:`);
    console.log(`   ✅ Inserted: ${inserted} products`);
    console.log(`   ❌ Failed: ${failed} products`);
    console.log(`   📦 Distributed across: ${vendors.length} vendors`);
    console.log(`\n🎉 Marketplace seeding complete!`);

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  }
}

seedMarketplace();
