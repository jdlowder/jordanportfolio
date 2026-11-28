import { useEffect } from 'react';
import { PanelsTopLeft, Table2, TimerReset, Waypoints } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { FocusExplorer } from '../components/FocusExplorer';
import { pageRoutes, portfolioProjectHeadingId } from '../content/page-routes';
import { professionalFocus } from '../content/professional-focus';
import type { FocusId } from '../content/professional-focus';
import '../styles/portfolio.css';

const featuredExercises = [
  {
    path: '/lab/network/resource-packs',
    name: 'Resource packs',
    description: 'Switch packs while the first one is loading. See why the latest request wins.',
    Icon: Waypoints,
  },
  {
    path: '/lab/forms/workshop-signup',
    name: 'Workshop signup',
    description: 'Try track-dependent fields and keyboard-friendly autocomplete.',
    Icon: PanelsTopLeft,
  },
  {
    path: '/lab/tables/resource-library',
    name: 'Resource library',
    description: 'Filter, sort, paginate, and export a working data table.',
    Icon: Table2,
  },
  {
    path: '/lab/forms/autosave-notes',
    name: 'Autosave notes',
    description: 'Edit a draft, watch it save, and try the timed undo.',
    Icon: TimerReset,
  },
];

function searchWithCapability(search: string, id: FocusId) {
  const params = new URLSearchParams(search);
  if (id === 'quality') params.delete('capability');
  else params.set('capability', id);
  return params.toString();
}

function readCapability(params: URLSearchParams) {
  const [id, ...duplicates] = params.getAll('capability');
  return (
    (duplicates.length
      ? undefined
      : professionalFocus.find((capability) => capability.id === id)) ?? professionalFocus[0]
  );
}

export function PortfolioPage() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const focus = readCapability(params);
  const shouldClearCapability = params.has('capability') && focus.id === 'quality';

  useEffect(() => {
    if (shouldClearCapability && window.location.search === search) {
      void navigate(
        { pathname, search: searchWithCapability(search, 'quality'), hash: window.location.hash },
        { replace: true },
      );
    }
  }, [shouldClearCapability, pathname, search, navigate]);

  function selectCapability(id: FocusId) {
    // A second activation can arrive after history changes and before React commits its render.
    const current = new URL(window.location.href);
    if (readCapability(current.searchParams).id === id) return;
    void navigate({
      pathname,
      search: searchWithCapability(current.search, id),
      hash: current.hash,
    });
  }

  return (
    <div className="portfolio">
      <section className="portfolio-hero" aria-labelledby="page-heading">
        <div className="hero-copy">
          <p className="eyebrow hero-role">Senior SDET at Gridline</p>
          <h1 id="page-heading" tabIndex={-1}>
            I build quality <em>into the product.</em>
          </h1>
          <p className="portfolio-lede">
            With <strong>10+ years in software quality</strong>, I design automation, build AI
            tools, and ship features for complex products.
          </p>
          <div className="hero-actions">
            <Link to="/lab" className="button button-primary">
              Explore the playground
            </Link>
            <a href="#experience-heading" className="text-link">
              View experience
            </a>
          </div>
        </div>
        <FocusExplorer focus={focus} onSelect={selectCapability} />
      </section>
      <section className="portfolio-project" aria-labelledby={portfolioProjectHeadingId}>
        <div className="project-intro">
          <p className="eyebrow">Independent project</p>
          <h2 id={portfolioProjectHeadingId} tabIndex={-1}>
            Playwright Playground
          </h2>
          <p>
            Try real browser workflows built with synthetic data. I built the exercises and their
            companion Playwright suite to demonstrate how I test data, timing, and accessible
            interactions.
          </p>
          <div className="project-links">
            <Link className="text-link" to={pageRoutes.playgroundCaseStudy.path}>
              Read the case study
            </Link>
            <Link className="text-link" to={pageRoutes.playground.path}>
              Browse all exercises
            </Link>
          </div>
        </div>
        <ul className="featured-exercises">
          {featuredExercises.map(({ path, name, description, Icon }) => (
            <li key={path}>
              <Link to={path}>
                <Icon size={22} aria-hidden="true" />
                <span className="exercise-name">{name}</span>
                <span>{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="experience-section career-section" aria-labelledby="experience-heading">
        <div>
          <h2 id="experience-heading" tabIndex={-1}>
            Experience
          </h2>
        </div>
        <div className="experience-list">
          <article>
            <div className="experience-heading">
              <h3 id="gridline-heading" tabIndex={-1}>
                Gridline <span>Senior SDET</span>
              </h3>
            </div>
            <p>
              Built Playwright automation and testing infrastructure, established quality practices,
              mentored a QA colleague, and contributed product features alongside automation.
            </p>
          </article>
          <article>
            <div className="experience-heading">
              <h3>
                Spear Education <span>QA Analyst II</span>
              </h3>
            </div>
            <p>
              Led testing across web, iOS, and Android projects. Built a Playwright/TypeScript
              automation framework integrated with GitHub Actions, developed smoke and regression
              suites, and used SQL to validate data. Worked with business partners on requirements
              and acceptance criteria, with support across core development, data, and enterprise
              applications.
            </p>
          </article>
          <article>
            <div className="experience-heading">
              <h3>
                General Motors <span>Lead Software Development Engineer in Test</span>
              </h3>
            </div>
            <p>
              Served as a domain lead and lead tester, coached testers, and built Selenium/Java
              automation integrated with Azure DevOps. Coordinated monthly patch testing and project
              reporting, and reconciled source-to-target SQL data with API responses and UI results.
            </p>
          </article>
          <article>
            <div className="experience-heading">
              <h3>
                General Motors <span>Software Test Analyst</span>
              </h3>
            </div>
            <p>
              Planned and executed testing from project start through production, including
              demand-planning software. Combined integration, smoke, regression, exploratory,
              compatibility, negative, vulnerability, and performance testing with defect reporting
              and close work with business stakeholders.
            </p>
          </article>
        </div>
      </section>
      <section className="experience-section" aria-labelledby="ai-workflows-heading">
        <div>
          <p className="eyebrow">Applied AI in practice</p>
          <h2 id="ai-workflows-heading" tabIndex={-1}>
            From engineering context to useful action
          </h2>
        </div>
        <div className="experience-list">
          <p>
            I build AI-assisted workflows for test preparation and requirements review. I use them
            to organize engineering context and focus human review on consequential risks.
          </p>
          <article>
            <h3>Ticket analysis and test preparation</h3>
            <p>
              I use AI to summarize changes and surface candidate test cases for data, integration,
              and regression risks.
            </p>
          </article>
          <article>
            <h3>Acceptance criteria before implementation</h3>
            <p>
              I use AI-assisted review to identify ambiguous acceptance criteria and suggest clearer
              ways to verify them.
            </p>
          </article>
          <p>
            These are examples of my professional workflows. The playground is an independent
            project with synthetic data.
          </p>
        </div>
      </section>
      <section
        className="experience-section collaboration-section"
        aria-labelledby="collaboration-heading"
      >
        <div>
          <p className="eyebrow">Working with others</p>
          <h2 id="collaboration-heading">A calm, collaborative teammate</h2>
        </div>
        <div className="experience-list">
          <p>
            Understanding the product and helping the people around me are part of the same job. My
            work connects engineering and business teams through requirements, mentoring, practical
            problem-solving, and shared ownership of quality.
          </p>
        </div>
      </section>
      <section className="experience-section" aria-labelledby="toolkit-heading">
        <div>
          <p className="eyebrow">Technical foundation</p>
          <h2 id="toolkit-heading">Technical toolkit</h2>
        </div>
        <div className="experience-list">
          <p>
            Playwright / TypeScript · Selenium / Java · SQL / MySQL · Swagger / Postman · Azure
            DevOps / TFS · GitHub Actions · Jenkins · Git / Bitbucket · Jira / Pivotal Tracker
          </p>
          <p>
            My testing experience spans UI, API, database, and mobile behavior, supported by test
            planning, acceptance criteria, defect traceability, and Agile/Scrum delivery.
          </p>
        </div>
      </section>
      <section className="customer-note" aria-labelledby="customer-heading">
        <p className="eyebrow">How I test</p>
        <div>
          <h2 id="customer-heading">I start with how a customer would use it.</h2>
          <p>
            I consider different users and data cases, check the behavior behind the interface, and
            look for work that improves the customer experience. That perspective guides both the
            tests I write and the features I build.
          </p>
        </div>
      </section>
    </div>
  );
}
