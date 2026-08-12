import { Star, Calendar } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { StoreReview } from '@/hooks/useStoreReviews';

interface ReviewCardProps {
  review: StoreReview;
  showDate?: boolean;
}

const ReviewCard = ({ review, showDate = true }: ReviewCardProps) => {
  const getStars = (rating: number) => {
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;
    const stars = [];
    
    for (let i = 0; i < fullStars; i++) {
      stars.push(<Star key={i} size={16} className="fill-yellow-400 text-yellow-400" />);
    }
    if (hasHalfStar) {
      stars.push(<Star key={fullStars} size={16} className="fill-yellow-400 text-yellow-400" />);
    }
    const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);
    for (let i = 0; i < emptyStars; i++) {
      stars.push(<Star key={fullStars + (hasHalfStar ? 1 : 0) + i} size={16} className="text-yellow-400/30" />);
    }
    return stars;
  };

  return (
    <div className="bg-card border border-border rounded-xl p-5 md:p-6 hover:border-primary/40 transition-colors">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1">
          {getStars(review.rating)}
        </div>
        {showDate && (
          <time 
            className="text-xs text-muted-foreground flex items-center gap-1" 
            dateTime={review.created_at}
          >
            <Calendar size={12} />
            {formatDistanceToNow(new Date(review.created_at), { addSuffix: true })}
          </time>
        )}
      </div>
      <p className="text-sm md:text-base text-foreground mb-3 leading-relaxed">"{review.review_text}"</p>
      <div className="flex items-center gap-2">
        {review.customer_avatar ? (
          <img 
            src={review.customer_avatar} 
            alt={review.customer_name} 
            className="w-8 h-8 rounded-full object-cover"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
            {review.customer_name[0].toUpperCase()}
          </div>
        )}
        <p className="text-sm font-semibold text-foreground">{review.customer_name}</p>
      </div>
    </div>
  );
};

export default ReviewCard;