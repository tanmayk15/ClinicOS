-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "templateId" TEXT;

-- CreateTable
CREATE TABLE "ConsultationTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fields" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsultationTemplate_organizationId_specialty_active_idx" ON "ConsultationTemplate"("organizationId", "specialty", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ConsultationTemplate_organizationId_name_key" ON "ConsultationTemplate"("organizationId", "name");

-- CreateIndex
CREATE INDEX "Consultation_organizationId_followUpAt_idx" ON "Consultation"("organizationId", "followUpAt");

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ConsultationTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationTemplate" ADD CONSTRAINT "ConsultationTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

