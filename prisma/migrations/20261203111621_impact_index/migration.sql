-- CreateIndex
CREATE INDEX "pickup_reservations_status_completed_at_idx" ON "pickup_reservations"("status", "completed_at");
