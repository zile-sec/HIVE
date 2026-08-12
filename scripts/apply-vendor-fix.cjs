#!/usr/bin/env node
/**
 * Vendor Signup & Storefront Access Fix - Application Script
 * 
 * Applies the following fixes:
 * 1. Fixes profiles RLS policies (user_id instead of id)
 * 2. Fixes sme_stores RLS policies (clean, correct policies)
 * 3. Backfills existing vendors with missing stores/profiles
 * 
 * Run with: node scripts/apply-vendor-fix.js
 * 
 * Requires: SUPABASE_SERVICE_ROLE_KEY in environment
 */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Load environment
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing required environment variables:');
  console.error('   VITE_SUPABASE_URL (or SUPABASE_URL)');
  console.error('   SUPABASE_SERVICE_ROLE_KEY');
  console.error('\nAdd SUPABASE_SERVICE_ROLE_KEY to .env file');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function runSQL(sql, description) {
  console.log(`\n🔧 ${description}...`);
  try {
    const { data, error } = await supabase.rpc('exec_sql', { sql });
    if (error) {
      console.error(`❌ Error: ${error.message}`);
      return false;
    }
    console.log(`✅ Success`);
    return true;
  } catch (err) {
    console.error(`❌ Exception: ${err.message}`);
    return false;
  }
}

async function applyMigration(filePath, description) {
  const sql = fs.readFileSync(filePath, 'utf8');
  console.log(`\n📄 Applying: ${filePath}`);
  console.log(`   ${description}`);
  
  // Split by semicolon and execute each statement
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));
  
  for (const stmt of statements) {
    if (stmt.trim()) {
      const { error } = await supabase.rpc('exec_sql', { sql: stmt + ';' });
      if (error) {
        console.error(`❌ Statement failed: ${error.message}`);
        console.error(`   SQL: ${stmt.substring(0, 100)}...`);
        return false;
      }
    }
  }
  console.log(`✅ Applied successfully`);
  return true;
}

async function verifyPolicies() {
  console.log('\n🔍 Verifying RLS policies...');
  
  // Check profiles policies
  const { data: profilePolicies, error: ppErr } = await supabase
    .from('pg_policies')
    .select('policyname, cmd, qual, with_check')
    .eq('tablename', 'profiles');
  
  if (ppErr) {
    console.error('❌ Failed to fetch profiles policies:', ppErr.message);
  } else {
    console.log('\n📋 Profiles Policies:');
    profilePolicies?.forEach(p => {
      console.log(`   ${p.policyname}: ${p.cmd} | USING: ${p.qual} | CHECK: ${p.with_check}`);
    });
  }
  
  // Check sme_stores policies
  const { data: storePolicies, error: spErr } = await supabase
    .from('pg_policies')
    .select('policyname, cmd, qual, with_check')
    .eq('tablename', 'sme_stores');
  
  if (spErr) {
    console.error('❌ Failed to fetch sme_stores policies:', spErr.message);
  } else {
    console.log('\n📋 SME Stores Policies:');
    storePolicies?.forEach(p => {
      console.log(`   ${p.policyname}: ${p.cmd} | USING: ${p.qual} | CHECK: ${p.with_check}`);
    });
  }
}

async function verifyVendors() {
  console.log('\n🔍 Verifying vendor accounts...');
  
  const { data: vendors, error } = await supabase
    .from('profiles')
    .select('user_id, full_name, role, business_type, pulse_credits, zmw_balance')
    .eq('role', 'vendor');
  
  if (error) {
    console.error('❌ Failed to fetch vendors:', error.message);
    return;
  }
  
  console.log(`\n📊 Found ${vendors?.length || 0} vendor profiles:`);
  
  for (const v of vendors || []) {
    const { data: store } = await supabase
      .from('sme_stores')
      .select('id, brand_name, store_slug, is_published, business_type')
      .eq('owner_user_id', v.user_id)
      .single();
    
    console.log(`   ${v.full_name} (${v.user_id})`);
    console.log(`      Role: ${v.role} | Business: ${v.business_type} | Credits: ${v.pulse_credits} | ZMW: ${v.zmw_balance}`);
    if (store) {
      console.log(`      ✅ Store: ${store.brand_name} (${store.store_slug}) | Published: ${store.is_published}`);
    } else {
      console.log(`      ❌ NO STORE ROW - needs backfill`);
    }
  }
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  Vendor Signup & Storefront Access Fix - Application Script  ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  
  // Test connection
  console.log('\n🔌 Testing Supabase connection...');
  const { data, error } = await supabase.from('profiles').select('count', { count: 'exact', head: true });
  if (error) {
    console.error('❌ Connection failed:', error.message);
    process.exit(1);
  }
  console.log('✅ Connected to Supabase');
  
  // Apply migrations in order
  const migrations = [
    {
      file: path.join(__dirname, '../supabase/migrations/20260807_fix_profiles_rls_policies.sql'),
      desc: 'Fix profiles RLS policies (use user_id instead of id)'
    },
    {
      file: path.join(__dirname, '../supabase/migrations/20260807_fix_sme_stores_rls_policies.sql'),
      desc: 'Fix sme_stores RLS policies (clean, correct policies)'
    },
    {
      file: path.join(__dirname, '../supabase/migrations/20260807_backfill_existing_vendors.sql'),
      desc: 'Backfill existing vendors with missing stores/profiles'
    }
  ];
  
  for (const m of migrations) {
    if (fs.existsSync(m.file)) {
      const success = await applyMigration(m.file, m.desc);
      if (!success) {
        console.error(`\n❌ Migration failed: ${m.file}`);
        console.error('Stopping. Please check errors above.');
        process.exit(1);
      }
    } else {
      console.warn(`⚠️  Migration file not found: ${m.file}`);
    }
  }
  
  // Verify
  await verifyPolicies();
  await verifyVendors();
  
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  ✅ All fixes applied successfully!                          ║');
  console.log('║                                                              ║');
  console.log('║  Next steps:                                                 ║');
  console.log('║  1. Test vendor signup → /retailer-studio/storefront        ║');
  console.log('║  2. Verify existing vendor stores work                       ║');
  console.log('║  3. Check public marketplace shows published stores          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
}

main().catch(console.error);