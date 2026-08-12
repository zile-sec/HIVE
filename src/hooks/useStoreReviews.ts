import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface StoreReview {
  id: string;
  rating: number;
  review_text: string;
  customer_name: string;
  customer_avatar: string | null;
  created_at: string;
}

export interface ReviewStats {
  avg_rating: number;
  review_count: number;
  rating_distribution: Record<string, number>;
}

export function useStoreReviews(storeId: number | null | undefined) {
  const [reviews, setReviews] = useState<StoreReview[]>([]);
  const [stats, setStats] = useState<ReviewStats>({ avg_rating: 0, review_count: 0, rating_distribution: {} });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReviews = useCallback(async (limit = 10, offset = 0) => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const { data: reviewsData, error: reviewsError } = await supabase
        .rpc('get_store_reviews', { p_store_id: storeId, p_limit: limit, p_offset: offset });

      if (reviewsError) throw reviewsError;
      setReviews(reviewsData || []);

      const { data: statsData, error: statsError } = await supabase
        .rpc('get_store_review_stats', { p_store_id: storeId });

      if (statsError) throw statsError;
      if (statsData && statsData.length > 0) {
        setStats({
          avg_rating: statsData[0].avg_rating || 0,
          review_count: statsData[0].review_count || 0,
          rating_distribution: statsData[0].rating_distribution || {},
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch reviews');
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  const submitReview = useCallback(async (
    customerId: string,
    rating: number,
    reviewText: string
  ): Promise<{ success: boolean; reviewId?: string; error?: string }> => {
    if (!storeId) return { success: false, error: 'Store not found' };
    
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase
        .rpc('submit_store_review', {
          p_store_id: storeId,
          p_customer_id: customerId,
          p_rating: rating,
          p_review_text: reviewText,
        });

      if (rpcError) throw rpcError;
      
      if (data && data.length > 0) {
        const result = data[0];
        if (result.success) {
          // Refresh reviews after successful submission
          await fetchReviews();
          return { success: true, reviewId: result.review_id };
        }
        return { success: false, error: result.error };
      }
      return { success: false, error: 'Unexpected response' };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to submit review';
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setSubmitting(false);
    }
  }, [storeId, fetchReviews]);

  const updateReview = useCallback(async (
    reviewId: string,
    rating: number,
    reviewText: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!storeId) return { success: false, error: 'Store not found' };
    
    setSubmitting(true);
    setError(null);
    try {
      const { error } = await supabase
        .from('store_reviews')
        .update({ rating, review_text: reviewText, updated_at: new Date().toISOString() })
        .eq('id', reviewId);

      if (error) throw error;
      
      await fetchReviews();
      return { success: true };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to update review';
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setSubmitting(false);
    }
  }, [storeId, fetchReviews]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  return {
    reviews,
    stats,
    loading,
    submitting,
    error,
    fetchReviews,
    submitReview,
    updateReview,
  };
}