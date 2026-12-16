import { FeedbackRating, FeedbackReason } from '@prisma/client';
export declare class RateMatchDto {
    rating: FeedbackRating;
    reason?: FeedbackReason;
    comment?: string;
}
