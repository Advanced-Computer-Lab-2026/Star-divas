import type { Metadata } from "next";
import ProfileView from "@/components/profile/profileView";

export const metadata: Metadata = { title: "My profile" };

export default function ProfilePage() {
  return <ProfileView />;
}
