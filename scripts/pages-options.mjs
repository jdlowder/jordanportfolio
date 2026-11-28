export function validatePagesBase(base) {
  if (!/^\/(?:[\w.-]+\/)?$/.test(base) || base === '/./' || base === '/../') {
    throw new Error('Use / for an account site or /repository-name/ for a project site.');
  }
}

export function validatePagesRevision(revision) {
  if (revision !== undefined && !/^[a-f0-9]{40}$/.test(revision)) {
    throw new Error('The Pages revision must be a complete, lowercase Git SHA.');
  }
}
