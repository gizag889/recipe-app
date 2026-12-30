import { getShareExtensionKey } from "expo-share-intent";

export async function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const shareKey = getShareExtensionKey();
    if (path.includes(`dataUrl=${shareKey}`)) {
      return "/import?mode=share";
    }
  } catch (error) {
    console.error("Failed to redirect share intent path:", error);
  }

  return path;
}
