-- QR menü görünümü: kapak, tema, düzen, köşe; şube bilgileri; kategori görseli.
CREATE TYPE "MenuTheme" AS ENUM ('LIGHT', 'DARK', 'WARM');
CREATE TYPE "MenuLayout" AS ENUM ('LIST', 'CARDS', 'GRID');
CREATE TYPE "MenuCorners" AS ENUM ('ROUND', 'SOFT', 'SQUARE');

ALTER TABLE "Restaurant"
  ADD COLUMN "coverPath" TEXT,
  ADD COLUMN "welcomeText" TEXT,
  ADD COLUMN "instagram" TEXT,
  ADD COLUMN "menuTheme" "MenuTheme" NOT NULL DEFAULT 'LIGHT',
  ADD COLUMN "menuLayout" "MenuLayout" NOT NULL DEFAULT 'LIST',
  ADD COLUMN "menuCorners" "MenuCorners" NOT NULL DEFAULT 'ROUND';

ALTER TABLE "Branch"
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "openingHours" TEXT,
  ADD COLUMN "wifiName" TEXT,
  ADD COLUMN "wifiPassword" TEXT;

ALTER TABLE "Category" ADD COLUMN "imagePath" TEXT;
