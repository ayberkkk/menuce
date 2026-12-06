-- Mutfak rolü de şubeye bağlıdır
ALTER TABLE "Membership" DROP CONSTRAINT "Membership_role_branch";
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_role_branch" CHECK (
  ("role" = 'RESTAURANT_ADMIN' AND "branchId" IS NULL) OR
  ("role" IN ('WAITER', 'CASHIER', 'KITCHEN') AND "branchId" IS NOT NULL)
);
