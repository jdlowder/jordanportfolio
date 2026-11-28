import { pageRoutes } from './page-routes';

export const playgroundAreas = [
  {
    id: 'forms',
    label: 'Forms',
    summary: 'Inputs, validation, multi-step flows',
    title: 'Forms and validation',
    introduction:
      'Practice completing forms, finding validation errors, and checking how fields react to each other.',
    exercises: [
      {
        name: 'Input essentials',
        behavior:
          'Text fields, selects, checkboxes, radio groups, and a visible submission result.',
      },
      {
        name: 'Workshop signup',
        behavior:
          'Choose a track, filter its topic suggestions, and practice correcting a missing selection without losing your notes.',
      },
      {
        name: 'Autosave notes',
        behavior:
          'Pause after an edit to save it, then restore the preceding saved note before undo expires.',
      },
      {
        name: 'Test plan builder',
        behavior:
          'Choose a workflow, select applicable checks, go back to make changes, and review the exact plan.',
      },
    ],
    testIdeas: [
      'Use role and label locators to complete the form.',
      'Check required-field errors, corrected input, and the submitted values.',
      'Verify keyboard order, focus after validation, and values retained between steps.',
    ],
    reset: 'Reset clears entered values, validation messages, and progress back to the first step.',
  },
  {
    id: 'tables',
    label: 'Tables',
    summary: 'Sort, filter, page, edit',
    title: 'Tables and data',
    introduction:
      'Work with a known dataset and verify more than the rows currently visible on screen.',
    exercises: [
      {
        name: 'Filter, sort, and paginate',
        behavior: 'Combine filters, handle tied sort values, and move between pages.',
      },
      {
        name: 'Session capacity',
        behavior:
          'Select sessions, edit their capacity, and check the total after saving or canceling.',
      },
      {
        name: 'Inventory window',
        behavior: 'Scroll through a larger synthetic dataset whose rows are rendered as needed.',
      },
      {
        name: 'Workshop attendance',
        behavior:
          'Apply calendar dates, reconcile attendance totals by track, and inspect the report CSV.',
      },
    ],
    testIdeas: [
      'Compare record IDs and totals with independent fixture expectations.',
      'Check that pagination does not omit or duplicate records.',
      'Locate virtualized records by their content after scrolling them into view.',
    ],
    reset: 'Reset restores the fixed dataset, default sort, first page, and initial selection.',
  },
  {
    id: 'interactive',
    label: 'Interactive UI',
    summary: 'Dialogs, menus, drag-and-drop',
    title: 'Interactive components',
    introduction: 'Explore controls that open, close, move, or change the surrounding interface.',
    exercises: [
      {
        name: 'Review confirmation',
        behavior: 'Open a dialog, confirm or cancel an action, and return focus to its trigger.',
      },
      {
        name: 'Review queue',
        behavior: 'Open each record’s keyboard-operated menu and update its own review status.',
      },
      {
        name: 'Workshop date range',
        behavior:
          'Use native date controls to plan a workshop stay across Leap Day and verify the night count.',
      },
      {
        name: 'Priority checklist',
        behavior:
          'Drag a check into position or use Move up and Move down. Reload to see the order you saved.',
      },
      {
        name: 'Delivery previews',
        behavior:
          'Choose a channel and template in each digest card. The channel replaces the available templates in that card.',
      },
    ],
    testIdeas: [
      'Assert the visible outcome of confirming, cancelling, and dismissing.',
      'Check focus containment, Escape behavior, and focus restoration.',
      'Verify the final item order after pointer and keyboard interactions.',
      'Scope matching controls to a digest and reuse a locator after its template selector is replaced.',
    ],
    reset:
      'Reset the checklist to clear its saved order, a delivery preview to restore its own card, or the Review queue to restore its original statuses.',
  },
  {
    id: 'files',
    label: 'Files',
    summary: 'Uploads, previews, downloads',
    title: 'Uploads and downloads',
    introduction:
      'Upload synthetic files, inspect validation feedback, and examine the contents of downloaded results.',
    exercises: [
      {
        name: 'File upload and preview',
        behavior: 'Choose a file and inspect its name, contents, and validation feedback.',
      },
      {
        name: 'CSV validation',
        behavior: 'Try valid rows, invalid fields, duplicate records, and file-size limits.',
      },
      {
        name: 'Download and inspect',
        behavior: 'Download a generated file and compare its content with the selected records.',
      },
    ],
    testIdeas: [
      'Supply a real fixture file and verify the resulting preview.',
      'Check actionable error messages for rejected files and rows.',
      'Wait for the download event and parse the saved file instead of only checking its name.',
    ],
    reset:
      'Reset removes the selected file, preview, and exercise results; generated artifacts are isolated to the exercise.',
  },
  {
    id: 'browser',
    label: 'Browser behavior',
    summary: 'Tabs, frames, storage, permissions',
    title: 'Browser contexts and pages',
    introduction:
      'Practice working beyond a single page and controlling the browser state a scenario needs.',
    exercises: [
      {
        name: 'Popups and new tabs',
        behavior: 'Open a second page, complete an action there, and return to the original page.',
      },
      {
        name: 'Embedded content',
        behavior: 'Interact with a labeled frame served by the playground itself.',
      },
      {
        name: 'Frame isolation',
        behavior: 'Use matching controls in two sandboxed checklists and reset one independently.',
      },
      {
        name: 'Saved drafts',
        behavior:
          'Save synthetic notes in one tab and practice native rename, discard, and reload confirmations.',
      },
      {
        name: 'Saved kit list',
        behavior: 'Save equipment in IndexedDB and reopen the list in a fresh tab.',
      },
      {
        name: 'Cookie preferences',
        behavior: 'Save a display preference for the browser session or seven days.',
      },
      {
        name: 'Regional schedule',
        behavior: 'Choose a region manually or try a location lookup, then verify local times.',
      },
    ],
    testIdeas: [
      'Register for page or popup events before triggering the action.',
      'Locate controls within the intended frame.',
      'Compare saved draft restoration in the same tab with a fresh tab or context.',
      'Compare the schedule under browser location emulation and a blocked permission.',
    ],
    reset:
      'Draft, kit, and cookie exercises each reset their own saved data. Regional schedule restores Phoenix. Resource previews and sandboxed checklists each reset their own review state.',
  },
  {
    id: 'network',
    label: 'Async & network',
    summary: 'Loading, failures, retries, races',
    title: 'Async and network behavior',
    introduction: 'Exercise the states between starting a request and receiving a usable result.',
    exercises: [
      {
        name: 'Delayed resource pack',
        behavior: 'Load a real static pack and add a brief simulated wait to Browser results.',
      },
      {
        name: 'Failure and retry',
        behavior: 'Receive a recoverable failure, keep useful input, and retry successfully.',
      },
      {
        name: 'Out-of-order responses',
        behavior: 'Switch packs while an earlier request is pending and keep the newer result.',
      },
      {
        name: 'Workshop readiness',
        behavior: 'Poll a workshop status feed until its rooms are ready. Retry a failed check.',
      },
      {
        name: 'Offline resource snapshot',
        behavior: 'Save a validated update and load that exact copy if the next request fails.',
      },
      {
        name: 'Offline workshop guide',
        behavior: 'Save the guide and use a scoped service worker to reopen it offline.',
      },
    ],
    testIdeas: [
      'Wait for observable request or UI states rather than fixed sleeps.',
      'Use scoped interception to explore alternate responses and offline behavior.',
      'Assert that a late response cannot replace the current selection or its results.',
    ],
    reset:
      'Pack reset cancels pending requests. Workshop readiness clears its checks and stops polling. The offline exercises each clear only their own saved copy.',
  },
  {
    id: 'sessions',
    label: 'Sessions & roles',
    summary: 'Login, expiry, multiple users',
    title: 'Sessions and permissions',
    introduction:
      'Use synthetic identities to explore authenticated behavior and interactions between users.',
    exercises: [
      {
        name: 'Login and session expiry',
        behavior: 'Sign in, navigate, sign out, and recover from an expired session.',
      },
      {
        name: 'Role permissions',
        behavior:
          'Compare permitted actions for a viewer and an editor, including direct API access.',
      },
      {
        name: 'Concurrent editing',
        behavior:
          'Use two isolated browser contexts to edit the same record and resolve a conflict.',
      },
    ],
    testIdeas: [
      'Reuse appropriate authenticated setup while testing login separately.',
      'Verify server rejection of unauthorized actions, not only hidden buttons.',
      'Check that stale edits are rejected without overwriting the other user’s saved values.',
    ],
    reset:
      'Each session exercise needs isolated synthetic server data. Reset affects only its own workspace and never other visitors.',
  },
  {
    id: 'accessibility',
    label: 'Visual & accessibility',
    summary: 'Responsive layouts, focus, themes',
    title: 'Visual and accessibility checks',
    introduction: 'Explore how layout, appearance, and input methods affect the same interface.',
    exercises: [
      {
        name: 'Responsive review',
        behavior:
          'Open a disclosure, review a synthetic run, and compare the same controls at narrow and wide widths.',
      },
      {
        name: 'Themes and reduced motion',
        behavior: 'Change appearance and motion preferences while preserving legibility and state.',
      },
      {
        name: 'Keyboard and focus',
        behavior: 'Follow focus through a form, dialog, and validation message.',
      },
    ],
    testIdeas: [
      'Capture and inspect stable screenshots before accepting visual baselines.',
      'Run accessibility scans in meaningful states and supplement them with keyboard checks.',
      'Keep viewport emulation distinct from real-device and screen-reader testing.',
    ],
    reset:
      'Reset restores exercise state; the site-wide appearance preference remains under the visitor’s control.',
  },
] as const;

export type PlaygroundAreaId = (typeof playgroundAreas)[number]['id'];

export const catalogAreaDetailId = 'area-detail';

export function catalogAreaReturnPath(area: PlaygroundAreaId): string {
  const query = area === playgroundAreas[0].id ? '' : `?area=${area}`;
  return `${pageRoutes.playground.path}${query}#${catalogAreaDetailId}`;
}
