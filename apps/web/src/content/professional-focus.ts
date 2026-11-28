export const professionalFocus = [
  {
    id: 'quality',
    label: 'Quality practice',
    title: 'Build a quality practice from scratch',
    description:
      'I design test strategy, automation frameworks, and internal tools around how complex products are built and released.',
    detail:
      'I use AI to investigate changes and extend coverage, then help teams decide where testing and review will make the biggest difference.',
    steps: ['Identify risk', 'Design coverage', 'Build release checks'],
    link: { label: 'See my quality experience', target: '#experience-heading' },
  },
  {
    id: 'ai',
    label: 'Applied AI',
    title: 'Put AI to work across the sprint',
    description:
      'I build AI agents and reusable workflows that turn tickets, acceptance criteria, and code changes into a concrete test plan.',
    detail:
      'I build them into the tools teams already use so review, test preparation, and follow-through happen where the work is tracked.',
    steps: ['Gather context', 'Assess changes', 'Prepare test cases'],
    link: { label: 'See applied AI examples', target: '#ai-workflows-heading' },
  },
  {
    id: 'product',
    label: 'Product engineering',
    title: 'Take ideas through to production',
    description:
      'I draw on years across the software delivery lifecycle to spot opportunities, propose features, prototype ideas, and build internal tools.',
    detail:
      'I independently implement features and fix bugs with AI assistance, then verify those changes alongside my sprint and release responsibilities.',
    steps: ['Propose and prototype', 'Implement the change', 'Verify behavior'],
    link: { label: 'See my work at Gridline', target: '#gridline-heading' },
  },
] as const;

export type FocusId = (typeof professionalFocus)[number]['id'];
