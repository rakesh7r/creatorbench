import type { Metadata } from "next";
import { XResourceGate } from "@/components/x/XResourceGate";
import { FEATURED_X_POST_URL, X_RESOURCES } from "@/data/x-resources";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import {
  CREATOR_AVATAR_URL,
  CREATOR_NAME,
  X_HANDLE,
  X_PROFILE_URL,
} from "@/lib/contact";

export const metadata: Metadata = {
  title: `${CREATOR_NAME}'s X Resources`,
  description: APP_DESCRIPTION,
  openGraph: {
    title: `${CREATOR_NAME}'s X Resources — ${APP_NAME}`,
    description: APP_DESCRIPTION,
  },
};

export default function GatePage() {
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
