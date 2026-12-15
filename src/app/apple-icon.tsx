import { appIcon } from "@/lib/app-icon";

// iPhone home-screen icon: a full square (iOS rounds the corners itself).
export const dynamic = "force-dynamic";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return appIcon(180, "full");
}
