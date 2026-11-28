export const reviewDeadlineMs = 8_000;

export async function readReviewResponse(response: Response, byteLimit: number): Promise<unknown> {
  if (!response.body) throw new Error('Review records response has no body.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return JSON.parse(text + decoder.decode());
      bytes += chunk.value.byteLength;
      if (bytes > byteLimit) throw new Error('Review records response is too large.');
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}
