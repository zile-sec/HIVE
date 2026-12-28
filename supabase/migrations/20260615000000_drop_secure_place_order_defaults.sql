-- =====================================================================
-- MIGRATION: Drop defaulted secure_place_order before 20260616000000
-- Purpose: 20260605000000 creates secure_place_order(12 args) with
--          DEFAULT NULL on every parameter; 20260616000000 recreates the
--          same signature without defaults via CREATE OR REPLACE, which
--          PostgreSQL rejects (42P13: cannot remove parameter defaults).
--          Dropping the defaulted version first lets that applied migration
--          create its function cleanly during fresh local bootstrap.
-- Safe on remote: marked applied in history; 20261214000000 drops both
--                 legacy overloads before creating the canonical RPC.
-- =====================================================================

DROP FUNCTION IF EXISTS public.secure_place_order(
  UUID, UUID, BIGINT, BIGINT, BIGINT, INT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) CASCADE;
