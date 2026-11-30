import { useEffect, useRef } from 'react';
import type { ComponentType } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link, matchRoutes, NavLink, Route, Routes, useLocation, useMatch } from 'react-router';
import { ThemeControl } from '../components/ThemeControl';
import { applyDocumentMetadata } from '../content/document-metadata';
import { catalogAreaDetailId } from '../content/playground-areas';
import {
  notFoundPage,
  pageRoutes,
  playgroundEvidenceHeadingId,
  portfolioMetadata,
  portfolioProjectHeadingId,
  resourceDetailRoot,
} from '../content/page-routes';
import { professionalFocus } from '../content/professional-focus';
import { PortfolioPage } from '../pages/PortfolioPage';
import { PlaygroundCaseStudyPage } from '../pages/PlaygroundCaseStudyPage';
import { PlaygroundPage } from '../pages/PlaygroundPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { InputEssentialsPage } from '../features/forms/InputEssentialsPage';
import { WorkshopSignupPage } from '../features/forms/WorkshopSignupPage';
import { TestPlanBuilderPage } from '../features/forms/TestPlanBuilderPage';
import { WorkshopDateRangePage } from '../features/forms/WorkshopDateRangePage';
import { ResourceLibraryPage } from '../features/resources/ResourceLibraryPage';
import { SessionCapacityPage } from '../features/resources/SessionCapacityPage';
import { InventoryWindowPage } from '../features/resources/InventoryWindowPage';
import { WorkshopAttendancePage } from '../features/resources/WorkshopAttendancePage';
import { ResourcePacksPage } from '../features/resources/ResourcePacksPage';
import { WorkshopReadinessPage } from '../features/resources/WorkshopReadinessPage';
import { OfflineResourceSnapshotPage } from '../features/resources/OfflineResourceSnapshotPage';
import { ResourceCsvPage } from '../features/resources/ResourceCsvPage';
import { ResourceDetailPage } from '../features/resources/ResourceDetailPage';
import { SavedDraftsPage } from '../features/drafts/SavedDraftsPage';
import { RegionalSchedulePage } from '../features/browser/RegionalSchedulePage';
import { SavedKitListPage } from '../features/browser/SavedKitListPage';
import { FrameIsolationPage } from '../features/browser/FrameIsolationPage';
import { CookiePreferencesPage } from '../features/browser/CookiePreferencesPage';
import { AutosaveNotesPage } from '../features/drafts/AutosaveNotesPage';
import { PriorityChecklistPage } from '../features/priority/PriorityChecklistPage';
import { DeliveryPreviewsPage } from '../features/delivery/DeliveryPreviewsPage';
import { ResponsiveReviewPage } from '../features/review/ResponsiveReviewPage';
import { ReviewQueuePage } from '../features/review/ReviewQueuePage';
import { LocalReviewRecordsPage } from '../features/review/LocalReviewRecordsPage';
import { localReviewEnabled, localReviewRoute } from '../features/review/local-review-route';

const registeredPages = {
  portfolio: { ...pageRoutes.portfolio, Component: PortfolioPage },
  playgroundCaseStudy: { ...pageRoutes.playgroundCaseStudy, Component: PlaygroundCaseStudyPage },
  playground: { ...pageRoutes.playground, Component: PlaygroundPage },
  inputEssentials: { ...pageRoutes.inputEssentials, Component: InputEssentialsPage },
  workshopSignup: { ...pageRoutes.workshopSignup, Component: WorkshopSignupPage },
  autosaveNotes: { ...pageRoutes.autosaveNotes, Component: AutosaveNotesPage },
  testPlanBuilder: { ...pageRoutes.testPlanBuilder, Component: TestPlanBuilderPage },
  workshopDateRange: { ...pageRoutes.workshopDateRange, Component: WorkshopDateRangePage },
  priorityChecklist: { ...pageRoutes.priorityChecklist, Component: PriorityChecklistPage },
  deliveryPreviews: { ...pageRoutes.deliveryPreviews, Component: DeliveryPreviewsPage },
  reviewQueue: { ...pageRoutes.reviewQueue, Component: ReviewQueuePage },
  responsiveReview: { ...pageRoutes.responsiveReview, Component: ResponsiveReviewPage },
  resourceLibrary: { ...pageRoutes.resourceLibrary, Component: ResourceLibraryPage },
  sessionCapacity: { ...pageRoutes.sessionCapacity, Component: SessionCapacityPage },
  inventoryWindow: { ...pageRoutes.inventoryWindow, Component: InventoryWindowPage },
  workshopAttendance: { ...pageRoutes.workshopAttendance, Component: WorkshopAttendancePage },
  resourcePacks: { ...pageRoutes.resourcePacks, Component: ResourcePacksPage },
  workshopReadiness: { ...pageRoutes.workshopReadiness, Component: WorkshopReadinessPage },
  offlineResourceSnapshot: {
    ...pageRoutes.offlineResourceSnapshot,
    Component: OfflineResourceSnapshotPage,
  },
  resourceCsv: { ...pageRoutes.resourceCsv, Component: ResourceCsvPage },
  savedDrafts: { ...pageRoutes.savedDrafts, Component: SavedDraftsPage },
  savedKitList: { ...pageRoutes.savedKitList, Component: SavedKitListPage },
  frameIsolation: { ...pageRoutes.frameIsolation, Component: FrameIsolationPage },
  cookiePreferences: { ...pageRoutes.cookiePreferences, Component: CookiePreferencesPage },
  regionalSchedule: { ...pageRoutes.regionalSchedule, Component: RegionalSchedulePage },
} satisfies {
  [Name in keyof typeof pageRoutes]: (typeof pageRoutes)[Name] & { Component: ComponentType };
};

const shellRoutes = [
  ...Object.values(registeredPages),
  ...(localReviewEnabled ? [{ ...localReviewRoute, Component: LocalReviewRecordsPage }] : []),
  { path: '*', Component: NotFoundPage, ...notFoundPage },
];

const resourceDetailPattern = `${resourceDetailRoot}/:resourceId?`;

function RouteAccessibility() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);

  useEffect(() => {
    const route = matchRoutes(shellRoutes, pathname)?.[0]?.route;
    applyDocumentMetadata(portfolioMetadata(route ?? notFoundPage));
    const hash = window.location.hash;
    const portfolioAnchor =
      route?.path === pageRoutes.portfolio.path &&
      (hash === `#${portfolioProjectHeadingId}` ||
        professionalFocus.some(({ link }) => link.target === hash));
    const playgroundAnchor =
      route?.path === pageRoutes.playground.path &&
      (hash === `#${catalogAreaDetailId}` || hash === `#${playgroundEvidenceHeadingId}`);
    const target =
      portfolioAnchor || playgroundAnchor ? document.getElementById(hash.slice(1)) : null;
    if (target) {
      // The native fragment lookup can run before React renders the destination.
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else if (previousPath.current !== pathname) {
      document.getElementById('page-heading')?.focus();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    previousPath.current = pathname;
  }, [pathname]);

  return null;
}

export function App() {
  const detailRoute = useMatch(resourceDetailPattern);
  const onCookiePage = Boolean(useMatch(pageRoutes.cookiePreferences.path));
  if (detailRoute)
    return (
      <Routes>
        <Route path={resourceDetailPattern} element={<ResourceDetailPage />} />
      </Routes>
    );
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="site-frame">
        <header className="site-header">
          <Link className="brand" to="/" reloadDocument={onCookiePage}>
            <span className="brand-mark" aria-hidden="true">
              JL<span>.</span>
            </span>
            <span className="brand-copy">
              Jordan Lowder<span>Senior SDET</span>
            </span>
          </Link>
          <div className="header-controls">
            <nav className="primary-nav" aria-label="Main navigation">
              <NavLink to="/" end reloadDocument={onCookiePage}>
                Portfolio
              </NavLink>
              <NavLink to="/lab" reloadDocument={onCookiePage}>
                Playground <ArrowUpRight aria-hidden="true" size={14} />
              </NavLink>
            </nav>
            <ThemeControl />
          </div>
        </header>
        <RouteAccessibility />
        <main id="main-content" tabIndex={-1}>
          <Routes>
            {shellRoutes.map(({ path, Component }) => (
              <Route key={path} path={path} element={<Component />} />
            ))}
          </Routes>
        </main>
        <footer className="site-footer">
          <span>
            <span className="footer-mark" aria-hidden="true">
              JL.
            </span>{' '}
            Jordan Lowder · Senior SDET
          </span>
          <span className="footer-note">Portfolio & Playwright Playground</span>
        </footer>
      </div>
    </>
  );
}
