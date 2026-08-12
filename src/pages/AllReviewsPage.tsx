import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Star, Calendar } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import Header from '@/components/Header';
import ReviewCard from '../components/storefront/ReviewCard';
import { useStoreReviews, StoreReview, ReviewStats } from '@/hooks/useStoreReviews';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import ReviewModal from '../components/storefront/ReviewModal';

const AllReviewsPage = () => {
  const { storeKey } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [store, setStore] = useState<{ id: number; brand_name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [editingReview, setEditingReview] = useState<StoreReview | null>(null);
  const [userReview, setUserReview] = useState<StoreReview | null>(null);

  const { reviews, stats, loading: reviewsLoading, submitReview, updateReview } = useStoreReviews(store?.id);
  const [allReviews, setAllReviews] = useState<StoreReview[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const PAGE_SIZE = 10;

  useEffect(() => {
    if (!storeKey) return;
    const isNumeric = /^\d+$/.test(storeKey);
    const fetchStore = async () => {
      const { data } = isNumeric
        ? await supabase.from('sme_stores').select('id, brand_name').eq('id', Number(storeKey)).maybeSingle()
        : await (supabase.from('sme_stores').select('id, brand_name') as any).eq('store_slug', storeKey).maybeSingle();
      if (data) setStore(data as unknown as { id: number; brand_name: string });
      setLoading(false);
    };
    fetchStore();
  }, [storeKey]);

  // Load all reviews for pagination
  useEffect(() => {
    if (!store) return;
    const fetchAllReviews = async () => {
      const { data } = await supabase
        .rpc('get_store_reviews', { p_store_id: store.id, p_limit: 100, p_offset: 0 });
      if (data) {
        setAllReviews(data);
        // Check if current user has a review
        if (user && profile?.id) {
          const existing = data.find((r: StoreReview) => r.customer_name && profile?.full_name && r.customer_name === profile.full_name);
          if (existing) setUserReview(existing);
        }
      }
    };
    fetchAllReviews();
  }, [store, user, profile?.id]);

  const loadMore = async () => {
    if (!store || !hasMore) return;
    const nextPage = page + 1;
    const { data } = await supabase
      .rpc('get_store_reviews', { p_store_id: store.id, p_limit: PAGE_SIZE, p_offset: nextPage * PAGE_SIZE });
    if (data && data.length > 0) {
      setAllReviews(prev => [...prev, ...data]);
      setPage(nextPage);
    } else {
      setHasMore(false);
    }
  };

  const handleReviewSubmit = async () => {
    setShowReviewModal(false);
    // Reviews will be refreshed via the hook
  };

  const handleEdit = (review: StoreReview) => {
    setEditingReview(review);
    setShowReviewModal(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen relative">
        <Header />
        <div className="relative z-10 flex flex-col items-center justify-center py-20 px-4">
          <h2 className="text-xl font-display font-bold text-foreground mb-2">Store Not Found</h2>
          <Link to="/" className="btn-gold px-6 py-2.5 text-sm">Go Home</Link>
        </div>
      </div>
    );
  }

  const getStars = (rating: number) => {
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;
    const stars = [];
    for (let i = 0; i < fullStars; i++) stars.push(<Star key={i} size={16} className="fill-yellow-400 text-yellow-400" />);
    if (hasHalfStar) stars.push(<Star key={fullStars} size={16} className="fill-yellow-400 text-yellow-400" />);
    const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);
    for (let i = 0; i < emptyStars; i++) stars.push(<Star key={fullStars + (hasHalfStar ? 1 : 0) + i} size={16} className="text-yellow-400/30" />);
    return stars;
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center gap-4 mb-6">
          <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-secondary transition-colors">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">{store.brand_name}</h1>
            <p className="text-sm text-muted-foreground">All Reviews</p>
          </div>
        </div>

        {/* Stats Summary */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border rounded-xl p-6 mb-6"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="text-4xl font-bold text-foreground">{stats.avg_rating || '—'}</div>
              <div>
                <div className="flex items-center gap-1 mb-1">
                  {getStars(stats.avg_rating || 0)}
                </div>
                <p className="text-sm text-muted-foreground">{stats.review_count} reviews</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Rating Distribution</p>
              <div className="flex items-center gap-1 mt-1">
                {[5, 4, 3, 2, 1].map((star) => (
                  <div key={star} className="flex items-center gap-1 text-xs">
                    <Star size={12} className="text-yellow-400" />
                    <div className="w-16 h-2 bg-yellow-400/20 rounded">
                      <div 
                        className="h-full bg-yellow-400 rounded" 
                        style={{ width: `${(stats.rating_distribution?.[star.toString()] || 0) / Math.max(stats.review_count, 1) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Write/Edit Review Button */}
        {user && !editingReview && (
          <div className="mb-6">
            <button
              onClick={() => {
                setEditingReview(userReview || null);
                setShowReviewModal(true);
              }}
              className="w-full py-3 px-4 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
            >
              {userReview ? 'Edit Your Review' : 'Write a Review'}
            </button>
          </div>
        )}

        {/* Reviews List */}
        <div className="space-y-4">
          {allReviews.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Star size={48} className="mx-auto mb-4 opacity-30" />
              <p className="text-lg font-semibold mb-2">No reviews yet</p>
              <p className="text-sm">Be the first to review this store!</p>
            </div>
          ) : (
            <>
              {allReviews.map((review, index) => (
                <motion.div
                  key={review.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <ReviewCard review={review} showDate={true} />
                </motion.div>
              ))}
              
              {hasMore && (
                <button
                  onClick={loadMore}
                  disabled={reviewsLoading}
                  className="w-full py-3 px-4 border border-border rounded-lg text-sm font-medium text-foreground hover:bg-secondary transition-colors"
                >
                  Load More Reviews
                </button>
              )}
            </>
          )}
        </div>
      </main>

      {/* Review Modal */}
      <ReviewModal
        isOpen={showReviewModal}
        onClose={() => {
          setShowReviewModal(false);
          setEditingReview(null);
        }}
        storeId={store.id}
        existingReview={editingReview}
        onSuccess={handleReviewSubmit}
      />
    </div>
  );
};

export default AllReviewsPage;