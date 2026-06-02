-- CreateTable
CREATE TABLE "InterestTier" (
    "id" TEXT NOT NULL,
    "minAmount" INTEGER NOT NULL,
    "rate7" DECIMAL(6,4) NOT NULL,
    "rate14" DECIMAL(6,4) NOT NULL,
    "rate30" DECIMAL(6,4) NOT NULL,
    "rate90" DECIMAL(6,4) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterestTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayoutRate" (
    "id" TEXT NOT NULL,
    "carat" INTEGER NOT NULL,
    "purityPercent" DECIMAL(6,2) NOT NULL,
    "ratePerGram" DECIMAL(10,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayoutRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "InterestTier_minAmount_key" ON "InterestTier"("minAmount");

-- CreateIndex
CREATE UNIQUE INDEX "PayoutRate_carat_key" ON "PayoutRate"("carat");
