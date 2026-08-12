import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Star } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useStoreReviews, StoreReview } from '@/hooks/useStoreReviews';
import { toast } from 'sonner';

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: number;
  existingReview?: StoreReview | null;
  onSuccess?: () => void;
}

const ReviewModal = ({ isOpen, onClose, storeId, existingReview, onSuccess }: ReviewModalProps) => {
  const { user, profile } = useAuth();
  const { submitReview, updateReview, submitting } = useStoreReviews(storeId);
  
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [hoverRating, setHoverRating] = useState(0);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (existingReview) {
        setRating(existingReview.rating);
        setReviewText(existingReview.review_text);
      } else {
        setRating(0);
        setReviewText('');
      }
    }
  }, [isOpen, existingReview]);

  const handleStarClick = (starRating: number) => {
    if (!user) {
      setShowLoginPrompt(true);
      setTimeout(() => setShowLoginPrompt(false), 3000);
      return;
    }
    setRating(starRating);
  };

  const handleStarHover = (starRating: number) => {
    setHoverRating(starRating);
  };

  const handleStarLeave = () => {
    setHoverRating(0);
  };

  const getStars = () => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      const isHalf = i % 1 === 0.5; // Not used but keeping for future half-star support
      const isActive = i <= (hoverRating || rating);
      stars.push(
        <Star
          key={i}
          size={28}
          className={`cursor-pointer transition-colors ${
            isActive ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'
          }`}
          onClick={() => handleStarClick(i)}
          onMouseEnter={() => handleStarHover(i)}
          onMouseLeave={handleStarLeave}
        />
      );
    }
    return stars;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user || !profile?.id) {
      toast.error('Please sign in to leave a review');
      return;
    }
    
    if (rating === 0) {
      toast.error('Please select a rating');
      return;
    }
    
    if (!reviewText.trim()) {
      toast.error('Please write a review');
      return;
    }

    if (existingReview) {
      const result = await updateReview(existingReview.id, rating, reviewText.trim());
      if (result.success) {
        toast.success('Review updated!');
        onClose();
        onSuccess?.();
      } else {
        toast.error(result.error || 'Failed to update review');
      }
    } else {
      const result = await submitReview(profile.id, rating, reviewText.trim());
      if (result.success) {
        toast.success('Thanks for your review!');
        onClose();
        onSuccess?.();
      } else {
        toast.error(result.error || 'Failed to submit review');
      }
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground">
              {existingReview ? 'Edit Your Review' : 'Write a Review'}
            </h2>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-secondary transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          {/* Login Prompt */}
          {showLoginPrompt && (
            <div className="bg-amber-50 border-b border-amber-200 p-3 px-5 text-amber-800 text-sm flex items-center gap-2">
              <span>Please sign in to rate</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-5 space-y-5">
            {/* Star Rating */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-3">
                Your Rating <span className="text-destructive">*</span>
              </label>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
                {getStars()}
              </div>
              {rating > 0 && (
                <p className="text-xs text-muted-foreground mt-2 text-center">
                  {rating === 5 ? 'Perfect!' : rating === 4 ? 'Great!' : rating === 3 ? 'Good' : rating === 2 ? 'Could be better' : 'Needs improvement'}
                </p>
              )}
            </div>

            {/* Review Text */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Your Review <span className="text-destructive">*</span>
              </label>
              <textarea
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Share your experience with this store..."
                rows={4}
                className="w-full px-4 py-3 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm resize-none"
                maxLength={1000}
              />
              <p className="text-xs text-muted-foreground mt-1 text-right">
                {reviewText.length}/1000
              </p>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting || rating === 0 || !reviewText.trim() || !user}
              className="w-full py-3 px-4 bg-primary text-primary-foreground rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Submitting...
                </>
              ) : existingReview ? (
                'Update Review'
              ) : (
                'Submit Review'
              )}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default ReviewModal;