-- Baseline for the Neon sample table that already existed in the database.
-- Marked as applied (not executed) so migration history matches the live schema.
CREATE TABLE "playing_with_neon" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "value" REAL,
    CONSTRAINT "playing_with_neon_pkey" PRIMARY KEY ("id")
);
