export type PageMetadata = { title: string; description: string };

export const portfolioProjectHeadingId = 'project-heading';
export const playgroundEvidenceHeadingId = 'evidence-heading';

export const pageRoutes = {
  portfolio: {
    path: '/',
    title: 'Quality engineering',
    description:
      'Jordan Lowder, Senior SDET, builds automation and test strategies, develops AI tools for engineers, and ships product features.',
  },
  playgroundCaseStudy: {
    path: '/projects/playwright-playground',
    title: 'Playwright Playground case study',
    description:
      'See how Jordan Lowder built and tested the Playwright Playground through request races, CSV validation, and keyboard focus.',
  },
  playground: {
    path: '/lab',
    title: 'Playwright Playground',
    description:
      'Practice browser automation with working exercises in forms, data tables, downloads, network behavior, and accessibility.',
  },
  inputEssentials: {
    path: '/lab/forms/input-essentials',
    title: 'Input essentials',
    description:
      'Practice form validation, keyboard focus, and review dialogs with a synthetic workshop signup.',
  },
  workshopSignup: {
    path: '/lab/forms/workshop-signup',
    title: 'Workshop signup',
    description:
      'Practice conditional fields and keyboard-friendly autocomplete in a synthetic workshop signup.',
  },
  autosaveNotes: {
    path: '/lab/forms/autosave-notes',
    title: 'Autosave notes',
    description:
      'Edit a synthetic draft and practice delayed autosave, timed undo, and same-tab restoration.',
  },
  testPlanBuilder: {
    path: '/lab/forms/test-plan-builder',
    title: 'Test plan builder',
    description:
      'Build a synthetic test plan with a multi-step form, dependent choices, and a confirmation summary.',
  },
  workshopDateRange: {
    path: '/lab/interactive/workshop-date-range',
    title: 'Workshop date range',
    description:
      'Practice native date inputs, dependent date bounds, and a workshop stay that crosses Leap Day.',
  },
  priorityChecklist: {
    path: '/lab/interactive/priority-checklist',
    title: 'Priority checklist',
    description:
      'Reorder a synthetic checklist with native drag-and-drop or keyboard-operated move controls.',
  },
  deliveryPreviews: {
    path: '/lab/interactive/delivery-previews',
    title: 'Delivery previews',
    description:
      'Practice independent controls and template replacement in two synthetic digest previews.',
  },
  reviewQueue: {
    path: '/lab/interactive/review-queue',
    title: 'Review queue',
    description:
      'Practice contextual action menus, visible keyboard focus, and independent synthetic record updates.',
  },
  responsiveReview: {
    path: '/lab/visual/responsive-review',
    title: 'Responsive review',
    description:
      'Inspect a synthetic test run with a keyboard-operated disclosure and responsive result layout.',
  },
  resourceLibrary: {
    path: '/lab/tables/resource-library',
    title: 'Resource library',
    description:
      'Filter, sort, paginate, and export a working table of synthetic practice resources.',
  },
  sessionCapacity: {
    path: '/lab/tables/session-capacity',
    title: 'Session capacity',
    description:
      'Practice row selection, inline capacity edits, and exact totals in a synthetic sessions table.',
  },
  inventoryWindow: {
    path: '/lab/tables/inventory-window',
    title: 'Inventory window',
    description:
      'Explore a synthetic inventory through a virtualized list, item jumps, and an equivalent paged view.',
  },
  workshopAttendance: {
    path: '/lab/tables/workshop-attendance',
    title: 'Workshop attendance',
    description:
      'Filter synthetic workshop sessions by calendar date, reconcile totals by track, and download the report as CSV.',
  },
  resourcePacks: {
    path: '/lab/network/resource-packs',
    title: 'Resource packs',
    description:
      'Load synthetic resource packs and practice overlapping requests, recovery, and cancellation.',
  },
  workshopReadiness: {
    path: '/lab/network/workshop-readiness',
    title: 'Workshop readiness',
    description:
      'Follow a synthetic workshop status feed and practice bounded polling, timeout, and retry.',
  },
  offlineResourceSnapshot: {
    path: '/lab/network/offline-resource-snapshot',
    title: 'Offline resource snapshot',
    description:
      'Save a synthetic resource snapshot and recover the last valid copy while offline.',
  },
  resourceCsv: {
    path: '/lab/files/resource-csv',
    title: 'Resource CSV',
    description:
      'Choose a synthetic CSV file, validate its records in the browser, and download a preview copy.',
  },
  savedDrafts: {
    path: '/lab/browser/saved-drafts',
    title: 'Saved drafts',
    description:
      'Practice same-tab draft restoration and native rename, discard, and leave-page dialogs.',
  },
  savedKitList: {
    path: '/lab/browser/saved-kit-list',
    title: 'Saved kit list',
    description:
      'Practice IndexedDB persistence, transaction recovery, and context isolation with a synthetic kit list.',
  },
  frameIsolation: {
    path: '/lab/browser/frame-isolation',
    title: 'Frame isolation',
    description: 'Practice scoped frame locators and independent resets with sandboxed checklists.',
  },
  cookiePreferences: {
    path: '/lab/browser/cookie-preferences',
    title: 'Cookie preferences',
    description:
      'Practice cookie path scope, lifetime, and reset with a synthetic resource display preference.',
  },
  regionalSchedule: {
    path: '/lab/browser/regional-schedule',
    title: 'Regional schedule',
    description:
      'Compare synthetic workshop times across three regions using manual selection or browser location.',
  },
} as const satisfies Record<string, { path: string } & PageMetadata>;

export const resourceDetailRoot = '/lab/browser/resource-detail';
export const offlineGuidePath = '/lab/network/offline-guide/index.html';
export const notFoundPage = {
  title: 'Page not found',
  description:
    "Find your way back to Jordan Lowder's portfolio or browse the Playwright Playground.",
} as const;

export function portfolioMetadata({ title, description }: PageMetadata): PageMetadata {
  return { title: `Jordan Lowder — ${title}`, description };
}

export function resourceDetailPath(id: string) {
  return `${resourceDetailRoot}/${encodeURIComponent(id)}`;
}

export function resourceDetailMetadata(id?: string): PageMetadata {
  return id && /^R-\d{3}$/.test(id)
    ? {
        title: `${id} — Resource detail | Jordan Lowder`,
        description: `Look up synthetic practice resource ${id} in the Playwright Playground.`,
      }
    : {
        title: 'Resource unavailable | Jordan Lowder',
        description: 'Browse the synthetic Resource library to choose a practice record.',
      };
}
