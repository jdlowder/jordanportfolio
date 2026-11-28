import { parseResources } from './resource-model';

export async function fetchResourceFile(
  file: string,
  options: Pick<RequestInit, 'signal' | 'cache'>,
) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`, options);
  return parseResourceResponse(response);
}

export async function parseResourceResponse(response: Response) {
  if (!response.ok) throw new Error('Resource request failed');
  const text = await response.text();
  if (text.length > 50_000) throw new Error('Resource data too large');
  return parseResources(JSON.parse(text));
}
