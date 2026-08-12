import { Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useEffect, useState } from 'react';

export const ReviewsSection = ({ storeId }: { storeId?: number }) => {
  const [reviews, setReviews] = useState<Array<{
    id: string;
    rating: number;
    review_text: string;
    customer_name: string;
    customer_avatar: string;
    created_at: string;
  }>>([]);
  const [stats, setStats] = useState({ avg_rating: 0, review_count: 0, rating_distribution: {} as Record<string, number> });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!storeId) {
      setLoading(false);
      return;
    }

    const fetchReviews = async () => {
      try {
        // Fetch reviews
        const { data: reviewsData, error: reviewsError } = await supabase
          .rpc('get_store_reviews', { p_store_id: storeId, p_limit: 3, p_offset: 0 });

        if (!reviewsError && reviewsData) {
          setReviews(reviewsData);
        }

        // Fetch stats
        const { data: statsData, error: statsError } = await supabase
          .rpc('get_store_review_stats', { p_store_id: storeId });

        if (!statsError && statsData && statsData.length > 0) {
          setStats({
            avg_rating: statsData[0].avg_rating || 0,
            review_count: statsData[0].review_count || 0,
            rating_distribution: statsData[0].rating_distribution || {},
          });
        }
      } catch (error) {
        console.error('Failed to fetch reviews:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchReviews();
  }, [storeId]);

  if (loading) {
    return (
      <section className="py-8 md:py-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <h2 className="text-lg md:text-2xl font-bold text-foreground mb-6">Customer Reviews</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-card border border-border rounded-lg p-4 md:p-6 animate-pulse">
                <div className="h-4 bg-secondary/50 rounded w-3/4 mb-2" />
                <div className="h-4 bg-secondary/50 rounded w-full mb-2" />
                <div className="h-4 bg-secondary/50 rounded w-1/2" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const displayReviews = reviews.length > 0 ? reviews : [
    { name: 'Amara K.', rating: 5, text: 'Excellent quality and fast delivery!' },
    { name: 'David M.', rating: 5, text: 'Very professional, highly recommend' },
    { name: 'Zainab C.', rating: 5, text: 'Best service in town' },
  ];

  return (
    <section className="py-8 md:py-12">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg md:text-2xl font-bold text-foreground">Customer Reviews</h2>
          {stats.review_count > 0 && (
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{stats.avg_rating}★</span>
              <span>{stats.review_count} reviews</span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {displayReviews.map((review, i) => (
            <div key={review.id || i} className="bg-card border border-border rounded-lg p-4 md:p-6">
              <div className="flex items-center gap-1 mb-2">
                {[...Array(Math.round(typeof review.rating === 'number' ? review.rating : 5))].map((_, j) => (
                  <Star key={j} size={14} className="fill-yellow-400 text-yellow-400" />
                ))}
              </div>
              <p className="text-sm md:text-base text-foreground mb-2">"{review.review_text || review.text}"</p>
              <p className="text-xs md:text-sm font-semibold text-muted-foreground">— {review.customer_name || review.name}</p>
            </div>
          ))}
        </div>
        {stats.review_count > 3 && (
          <div className="text-center mt-6">
            <a
              href={`/store/${storeId}/reviews`}
              className="text-primary hover:underline text-sm font-medium"
            >
              See all {stats.review_count} reviews →
            </a>
          </div>
        )}
      </div>
    </section>
  );
};
