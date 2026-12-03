import type { NativeRouteProps } from "./registry";
import { LegalPage } from "./LegalPage";

export default function PrivacyPage(props: NativeRouteProps) {
  return <LegalPage {...props} currentPath="/privacy/" />;
}
