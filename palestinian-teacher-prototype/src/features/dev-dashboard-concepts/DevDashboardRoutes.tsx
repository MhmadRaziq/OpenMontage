/* ============================================================
   Dev Dashboard Routes
   Route detection for /dev/dashboard-concept-* and /dev/dashboard-concepts
   Only active in development mode.
   ============================================================ */

import "./concepts.css";
import { ConceptRail } from "./ConceptRail";
import { ConceptDesk } from "./ConceptDesk";
import { ConceptFocus } from "./ConceptFocus";
import { ConceptDeskD } from "./ConceptDeskD";
import { ConceptsIndex } from "./ConceptsIndex";

export function DevDashboardRoutes() {
  const pathname = window.location.pathname;

  switch (pathname) {
    case "/dev/dashboard-concept-a":
      return <ConceptRail />;
    case "/dev/dashboard-concept-b":
      return <ConceptDesk />;
    case "/dev/dashboard-concept-c":
      return <ConceptFocus />;
    case "/dev/dashboard-concept-d":
      return <ConceptDeskD />;
    case "/dev/dashboard-concepts":
      return <ConceptsIndex />;
    default:
      return null;
  }
}
