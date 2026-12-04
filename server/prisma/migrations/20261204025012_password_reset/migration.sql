-- AlterTable
ALTER TABLE "user_invites" ADD COLUMN     "purpose" TEXT NOT NULL DEFAULT 'invite';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "password_changed_at" TIMESTAMP(3);
