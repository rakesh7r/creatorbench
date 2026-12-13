import type { Metadata } from "next";
import { XResourceGate } from "@/components/x/XResourceGate";
import { FEATURED_X_POST_URL, X_RESOURCES } from "@/data/x-resources";
import { APP_NAME } from "@/lib/brand";
import {
  CREATOR_AVATAR_URL,
  CREATOR_NAME,
  X_HANDLE,
  X_PROFILE_URL,
} from "@/lib/contact";

export const metadata: Metadata = {
  title: `${CREATOR_NAME}'s X Resources`,
  description: `Paste the link to @${X_HANDLE}'s X post to unlock the tool or resource from it.`,
  openGraph: {
    title: `${CREATOR_NAME}'s X Resources — ${APP_NAME}`,
    description: `Paste the link to @${X_HANDLE}'s X post to unlock the tool or resource from it.`,
  },
};

export default function XResourcesPage() {
  return (
    <XResourceGate
      creatorName={CREATOR_NAME}
      xHandle={X_HANDLE}
      xProfileUrl={X_PROFILE_URL}
      featuredPostUrl={FEATURED_X_POST_URL}
      avatarUrl={CREATOR_AVATAR_URL}
      appName={APP_NAME}
      resources={X_RESOURCES}
    />
  );
}
