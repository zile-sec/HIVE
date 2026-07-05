-- =============================================================================
-- PHASE 3: PERFORMANCE ENGINE & GEOSPATIAL INDEXING
-- =============================================================================

-- Execute AFTER Phase 1 & 2 are complete and validated

-- =============================================================================
-- STEP 1: ENABLE POSTGIS EXTENSIONS
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "postgis_topology";

-- Verify extensions are loaded
SELECT extname FROM pg_extension WHERE extname IN ('uuid-ossp', 'postgis', 'postgis_topology');

-- =============================================================================
-- STEP 2: ADD SPATIAL COLUMNS TO PROFILES TABLE
-- =============================================================================

-- Add current location tracking (Point-based geography for accurate distance queries)
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS current_location geography(Point, 4326);

-- Create spatial index for fast proximity queries
CREATE INDEX IF NOT EXISTS idx_profiles_current_location_gist 
ON public.profiles USING gist(current_location);

-- =============================================================================
-- STEP 3: ADD SPATIAL COLUMNS TO ORDERS_V2 TABLE
-- =============================================================================

-- Delivery location (where package goes)
ALTER TABLE public.orders_v2
ADD COLUMN IF NOT EXISTS delivery_coordinates geography(Point, 4326);

-- Dropoff location (alternate delivery point if needed)
ALTER TABLE public.orders_v2
ADD COLUMN IF NOT EXISTS dropoff_coordinates geography(Point, 4326);

-- Create spatial indexes for fast delivery queries
CREATE INDEX IF NOT EXISTS idx_orders_v2_delivery_coordinates_gist 
ON public.orders_v2 USING gist(delivery_coordinates);

CREATE INDEX IF NOT EXISTS idx_orders_v2_dropoff_coordinates_gist 
ON public.orders_v2 USING gist(dropoff_coordinates);

-- =============================================================================
-- STEP 4: CREATE FLEET TELEMETRY TRACKING TABLE
-- =============================================================================

-- Real-time courier location traces for live tracking and analytics
CREATE TABLE IF NOT EXISTS public.fleet_telemetry_traces (
    id INT8 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    courier_id INT8 NOT NULL REFERENCES public.couriers(id) ON DELETE CASCADE,
    order_id INT8 REFERENCES public.orders_v2(id) ON DELETE SET NULL,
    coordinate geography(Point, 4326) NOT NULL,
    bearing FLOAT8,                    -- Heading direction (0-360 degrees)
    speed FLOAT8,                      -- Speed in m/s
    accuracy FLOAT8,                   -- GPS accuracy in meters
    recorded_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create spatial index for proximity queries
CREATE INDEX IF NOT EXISTS idx_fleet_telemetry_coordinate_gist 
ON public.fleet_telemetry_traces USING gist(coordinate);

-- Create temporal index for fast time-range queries
CREATE INDEX IF NOT EXISTS idx_fleet_telemetry_recorded_at 
ON public.fleet_telemetry_traces(recorded_at DESC);

-- Create index for courier tracking
CREATE INDEX IF NOT EXISTS idx_fleet_telemetry_courier_id 
ON public.fleet_telemetry_traces(courier_id, recorded_at DESC);

-- =============================================================================
-- STEP 5: CREATE WAREHOUSE LOCATIONS TABLE (ENHANCED HIVE_NODES)
-- =============================================================================

-- Add PostGIS geometry to existing hive_nodes table
ALTER TABLE public.hive_nodes
ADD COLUMN IF NOT EXISTS location geography(Point, 4326);

-- Backfill existing lat/long data to geography format
UPDATE public.hive_nodes
SET location = ST_Point(long, lat)::geography
WHERE lat IS NOT NULL AND long IS NOT NULL AND location IS NULL;

-- Create spatial index
CREATE INDEX IF NOT EXISTS idx_hive_nodes_location_gist 
ON public.hive_nodes USING gist(location);

-- =============================================================================
-- STEP 6: OPTIMIZE JSONB QUERIES WITH GIN INDEXES
-- =============================================================================

-- Fast JSONB field searches on SME store configurations
CREATE INDEX IF NOT EXISTS idx_sme_stores_storefront_config_gin 
ON public.sme_stores USING gin(storefront_config);

-- Fast JSONB field searches on product variants
CREATE INDEX IF NOT EXISTS idx_hive_catalogue_variants_gin 
ON public.hive_catalogue USING gin(variants) 
WHERE variants IS NOT NULL;

-- =============================================================================
-- STEP 7: DISPATCH OPTIMIZATION QUERIES & HELPER FUNCTIONS
-- =============================================================================

-- Function: Find nearby available couriers for dispatch
CREATE OR REPLACE FUNCTION public.find_nearby_couriers(
    delivery_point geography,
    radius_meters FLOAT8 DEFAULT 5000,
    limit_results INT DEFAULT 10
)
RETURNS TABLE (
    courier_id INT8,
    courier_name TEXT,
    distance_meters FLOAT8,
    vehicle_type TEXT,
    current_location geography
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        p.full_name,
        ST_Distance(p.current_location, delivery_point)::FLOAT8,
        c.vehicle_type,
        p.current_location
    FROM public.couriers c
    INNER JOIN public.profiles p ON p.id = c.profile_id
    WHERE c.is_available = true
    AND p.current_location IS NOT NULL
    AND ST_DWithin(p.current_location, delivery_point, radius_meters)
    ORDER BY ST_Distance(p.current_location, delivery_point)
    LIMIT limit_results;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function: Calculate ETA based on distance and courier speed
CREATE OR REPLACE FUNCTION public.calculate_eta(
    courier_id INT8,
    delivery_point geography,
    average_speed_ms FLOAT8 DEFAULT 10.0  -- Default 10 m/s = 36 km/h
)
RETURNS INTERVAL AS $$
DECLARE
    distance FLOAT8;
    eta INTERVAL;
BEGIN
    SELECT ST_Distance(p.current_location, delivery_point) INTO distance
    FROM public.couriers c
    INNER JOIN public.profiles p ON p.id = c.profile_id
    WHERE c.id = courier_id;
    
    IF distance IS NULL THEN
        RETURN NULL;
    END IF;
    
    -- ETA = distance / speed (in seconds)
    eta := make_interval(secs => distance / average_speed_ms);
    RETURN eta;
END;
$$ LANGUAGE plpgsql STABLE;

-- =============================================================================
-- STEP 8: GEOSPATIAL ANALYSIS QUERIES
-- =============================================================================

-- Query: Find all orders within delivery radius of a warehouse node
CREATE OR REPLACE VIEW v_orders_by_node_coverage AS
SELECT 
    n.id as node_id,
    n.node_name,
    o.id as order_id,
    o.customer_id,
    o.delivery_address,
    ST_Distance(n.location, o.delivery_coordinates) as distance_meters
FROM public.hive_nodes n
LEFT JOIN public.orders_v2 o ON ST_DWithin(n.location, o.delivery_coordinates, 10000)  -- 10km radius
WHERE n.location IS NOT NULL
AND o.delivery_coordinates IS NOT NULL
AND o.status != 'delivered'
AND o.status != 'cancelled'
ORDER BY n.id, distance_meters;

-- Query: Active delivery zones (areas with pending orders)
CREATE OR REPLACE VIEW v_active_delivery_zones AS
SELECT 
    ST_ConvexHull(ST_Collect(delivery_coordinates))::geography as delivery_zone,
    COUNT(*) as pending_orders,
    COUNT(DISTINCT assigned_courier_id) as active_couriers,
    MIN(created_at) as earliest_order,
    MAX(created_at) as latest_order
FROM public.orders_v2
WHERE status = 'dispatched'
AND delivery_coordinates IS NOT NULL
GROUP BY ST_ConvexHull(ST_Collect(delivery_coordinates));

-- =============================================================================
-- STEP 9: DATA INTEGRITY & PERFORMANCE CHECKS
-- =============================================================================

-- Check 1: Verify PostGIS installation
SELECT postgis_version();

-- Check 2: Count spatial data populated
SELECT 
    'profiles with location' as metric,
    COUNT(*) as count
FROM public.profiles
WHERE current_location IS NOT NULL
UNION ALL
SELECT 
    'orders with delivery coordinates' as metric,
    COUNT(*) as count
FROM public.orders_v2
WHERE delivery_coordinates IS NOT NULL
UNION ALL
SELECT 
    'warehouse nodes with location' as metric,
    COUNT(*) as count
FROM public.hive_nodes
WHERE location IS NOT NULL
UNION ALL
SELECT 
    'telemetry traces' as metric,
    COUNT(*) as count
FROM public.fleet_telemetry_traces;

-- Check 3: Index size and performance
SELECT 
    schemaname,
    tablename,
    indexname,
    pg_size_pretty(pg_relation_size(indexrelid)) as index_size
FROM pg_indexes
WHERE schemaname = 'public'
AND indexname LIKE '%gist%'
ORDER BY pg_relation_size(indexrelid) DESC;

-- Check 4: Query performance baseline (sample proximity search)
EXPLAIN ANALYZE
SELECT 
    c.id,
    p.full_name,
    ST_Distance(p.current_location, ST_Point(28.3228, -15.3875)::geography) as distance
FROM public.couriers c
INNER JOIN public.profiles p ON p.id = c.profile_id
WHERE c.is_available = true
AND p.current_location IS NOT NULL
AND ST_DWithin(p.current_location, ST_Point(28.3228, -15.3875)::geography, 5000)
ORDER BY distance
LIMIT 10;

-- =============================================================================
-- STEP 10: MIGRATION DATA BACKFILL
-- =============================================================================

-- If you have existing delivery address text that needs conversion to coordinates:
-- 1. Use a reverse geocoding service (Mapbox, Google Maps API)
-- 2. Call this function for each order:

-- Example: Update orders with sample coordinates (for testing)
-- This should be replaced with actual geocoding in production
UPDATE public.orders_v2 
SET delivery_coordinates = ST_Point(
    28.3228 + (random() * 0.05),  -- Approximate Lusaka longitude
    -15.3875 + (random() * 0.05)   -- Approximate Lusaka latitude
)::geography
WHERE delivery_coordinates IS NULL
AND delivery_address IS NOT NULL
LIMIT 100;  -- Only update first 100 for testing

-- =============================================================================
-- STEP 11: MAINTENANCE & MONITORING
-- =============================================================================

-- Setup VACUUM and ANALYZE scheduling
VACUUM ANALYZE public.fleet_telemetry_traces;
VACUUM ANALYZE public.orders_v2;
VACUUM ANALYZE public.profiles;

-- Monitor index fragmentation
SELECT 
    schemaname,
    tablename,
    ROUND(100 * (pg_relation_size(schemaname||'.'||tablename) - pg_relation_size(schemaname||'.'||tablename, 'main')) / pg_relation_size(schemaname||'.'||tablename), 2) as bloat_percent
FROM pg_statio_user_tables
WHERE pg_relation_size(schemaname||'.'||tablename) > 1000000  -- Tables > 1MB
AND schemaname = 'public'
ORDER BY bloat_percent DESC;

-- =============================================================================
-- MIGRATION COMPLETE - PHASE 3
-- =============================================================================

-- All geospatial capabilities are now operational:
-- ✓ PostGIS extensions enabled
-- ✓ Spatial columns added to profiles, orders, nodes
-- ✓ Fleet telemetry table created for live tracking
-- ✓ GiST indexes on all geography columns
-- ✓ GIN indexes on JSONB fields
-- ✓ Helper functions for dispatch optimization
-- ✓ Analytics views for delivery insights
-- ✓ Performance baseline established

-- Ready for:
-- - Real-time courier location tracking
-- - Proximity-based dispatch algorithm
-- - Accurate ETA calculations
-- - Warehouse coverage analysis
-- - Heat map generation for high-demand zones
