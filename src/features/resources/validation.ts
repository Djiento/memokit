import { z } from "zod";

import { resourceIconKeys, resourceStatuses, resourceTypes } from "@/features/resources/types";

const optionalText = (max: number) =>
  z.string().trim().max(max).transform((value) => value || null);

const httpsUrl = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}, "Utilisez une URL HTTPS valide.").transform((value) => value || null);

export const personalResourceSchema = z.object({
  name: z.string().trim().min(1).max(160),
  resourceType: z.enum(resourceTypes),
  publisher: optionalText(160),
  description: optionalText(4000),
  websiteUrl: httpsUrl,
  documentationUrl: httpsUrl,
  repositoryUrl: httpsUrl,
  marketplaceUrl: httpsUrl,
  packageName: optionalText(255),
  externalIdentifier: optionalText(255),
  latestVersion: optionalText(100),
  iconKey: z.string().trim().transform((value) => value || null).pipe(z.enum(resourceIconKeys).nullable()),
  categoryId: z.string().trim().transform((value) => value || null).pipe(z.uuid().nullable()),
});

export const updatePersonalResourceSchema = personalResourceSchema;

export const resourceUpdateSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: optionalText(10000),
  version: optionalText(100),
  externalId: optionalText(255),
  releaseUrl: httpsUrl,
  releasedAt: z.union([z.literal(""), z.iso.date()]).optional(),
});

export const libraryUpdateSchema = z.object({
  libraryId: z.uuid(),
  status: z.enum(resourceStatuses).optional(),
  notes: z.string().max(10000).optional(),
  rating: z.enum(["", "1", "2", "3", "4", "5"]).optional(),
  lastTestedAt: z.union([z.literal(""), z.iso.date()]).optional(),
  favorite: z.enum(["true", "false"]).optional(),
  trackUpdates: z.enum(["true", "false"]).optional(),
}).refine(
  (value) => Object.keys(value).some((key) => key !== "libraryId"),
  "Aucune modification n’a été fournie.",
);

export const resourceIdSchema = z.uuid();

export function readResourceForm(formData: FormData) {
  return {
    name: formData.get("name"),
    resourceType: formData.get("resourceType"),
    publisher: formData.get("publisher") ?? "",
    description: formData.get("description") ?? "",
    websiteUrl: formData.get("websiteUrl") ?? "",
    documentationUrl: formData.get("documentationUrl") ?? "",
    repositoryUrl: formData.get("repositoryUrl") ?? "",
    marketplaceUrl: formData.get("marketplaceUrl") ?? "",
    packageName: formData.get("packageName") ?? "",
    externalIdentifier: formData.get("externalIdentifier") ?? "",
    latestVersion: formData.get("latestVersion") ?? "",
    iconKey: formData.get("iconKey") ?? "",
    categoryId: formData.get("categoryId") ?? "",
  };
}

export function readResourceUpdateForm(formData: FormData) {
  return {
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    version: formData.get("version") ?? "",
    externalId: formData.get("externalId") ?? "",
    releaseUrl: formData.get("releaseUrl") ?? "",
    releasedAt: formData.get("releasedAt") ?? "",
  };
}

export function slugifyResourceName(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
