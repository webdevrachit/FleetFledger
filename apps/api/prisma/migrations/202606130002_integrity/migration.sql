ALTER TABLE "ServiceType" ADD CONSTRAINT service_type_photo_range
  CHECK ("minPhotos" BETWEEN 0 AND 12 AND "maxPhotos" BETWEEN "minPhotos" AND 12);
ALTER TABLE "Service" ADD CONSTRAINT service_photo_range
  CHECK ("minPhotos" BETWEEN 0 AND 12 AND "maxPhotos" BETWEEN "minPhotos" AND 12);
ALTER TABLE "Service" ADD CONSTRAINT service_submission_consistency
  CHECK (("status" = 'DRAFT' AND "submittedAt" IS NULL) OR
         ("status" IN ('COMPLETED', 'NEEDS_FOLLOW_UP') AND "submittedAt" IS NOT NULL));
ALTER TABLE "Photo" ADD CONSTRAINT photo_positive_size CHECK ("size" > 0);
