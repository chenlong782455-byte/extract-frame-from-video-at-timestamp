import type { NativeRouteProps } from "./registry";
import { LegalPage } from "./LegalPage";

export default function TermsPage(props: NativeRouteProps) {
  return <LegalPage {...props} currentPath="/terms/" />;
}
