import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://cnaajzmbkisybwnjeiie.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuYWFqem1ia2lzeWJ3bmplaWllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NjY0NTIsImV4cCI6MjA5MDA0MjQ1Mn0.4YL8sotyk8noKqUMMcciWSwcIRG4_oy-J4a-B1KJA2o";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function inspect() {
  console.log("📊 Database Inspection Report\n");

  // Check products
  const { data: products, error: productsError } = await supabase
    .from("hive_catalogue")
    .select("id, product_name, price, category, sme_id, stock_count, is_active", { count: "exact" })
    .limit(15);

  if (productsError) {
    console.error("Error fetching products:", productsError);
  } else {
    console.log(`📦 Products in Database: ${products?.length || 0} records`);
    products?.forEach((p) => {
      console.log(
        `   - ${p.product_name} (${p.category}) - ZMW ${p.price} [Stock: ${p.stock_count}] SME ID: ${p.sme_id} [Active: ${p.is_active}]`
      );
    });
  }

  console.log();

  // Check vendors
  const { data: vendors, error: vendorsError } = await supabase
    .from("sme_stores")
    .select("id, brand_name, business_type", { count: "exact" })
    .limit(10);

  if (vendorsError) {
    console.error("Error fetching vendors:", vendorsError);
  } else {
    console.log(`🏪 Vendors in Database: ${vendors?.length || 0} records`);
    vendors?.forEach((v) => {
      console.log(`   - ${v.brand_name} (${v.business_type}) - ID: ${v.id}`);
    });
  }

  console.log();
  console.log("✅ Inspection complete!");
}

inspect();
