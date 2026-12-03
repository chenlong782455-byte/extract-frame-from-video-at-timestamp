import type { NativeRouteProps } from "./registry";
import { LegalPage } from "./LegalPage";

export default function AboutPage(props: NativeRouteProps) {
  return <LegalPage {...props} currentPath="/about/" />;
}
