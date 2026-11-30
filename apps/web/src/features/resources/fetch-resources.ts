import { readBoundedJson } from '../../app/read-bounded-json';
import { parseResources } from './resource-model';

const resourceByteLimit = 50_000;

export async function fetchResourceFile(
  file: string,
  options: Pick<RequestInit, 'signal' | 'cache'>,
) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`, options);
  return parseResourceResponse(response);
}

export async function parseResourceResponse(response: Response) {
  if (!response.ok) throw new Error('Resource request failed');
  return parseResources(await readBoundedJson(response, resourceByteLimit));
}
