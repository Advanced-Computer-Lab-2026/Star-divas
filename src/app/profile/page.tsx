import type { Metadata } from "next";
import ProfileView from "@/components/profile/profileView";

export const metadata: Metadata = { title: "My Profile" };

export default function ProfilePage() {
  return <ProfileView />;
}
