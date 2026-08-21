-- CreateTable
CREATE TABLE "authenticity_certificates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "transferId" TEXT NOT NULL,
    "artworkId" TEXT NOT NULL,
    "issuedByUserId" TEXT NOT NULL,
    "issuedToUserId" TEXT NOT NULL,
    "artistName" TEXT NOT NULL,
    "artworkTitle" TEXT NOT NULL,
    "purchaseDate" DATETIME NOT NULL,
    "purchasePlace" TEXT NOT NULL,
    "warrantyContent" TEXT NOT NULL,
    "otherInfo" TEXT,
    "walletAddress" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "signedMessage" TEXT NOT NULL,
    "documentHash" TEXT NOT NULL,
    "issuedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "authenticity_certificates_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "ownership_transfers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "authenticity_certificates_artworkId_fkey" FOREIGN KEY ("artworkId") REFERENCES "artworks" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "authenticity_certificates_issuedByUserId_fkey" FOREIGN KEY ("issuedByUserId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "authenticity_certificates_issuedToUserId_fkey" FOREIGN KEY ("issuedToUserId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "authenticity_certificates_transferId_key" ON "authenticity_certificates"("transferId");
