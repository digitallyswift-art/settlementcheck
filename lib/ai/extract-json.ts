/**
 * Reads JSON out of an AI reply. Models sometimes wrap JSON in a ```json fence or
 * add a sentence around it, even when JSON output was requested.
 */
export function extractJsonFromAiContent(raw: string): unknown {
  const trimmed = (raw || '').trim();
  if (!trimmed) throw new Error('Empty AI response content');
  try {
    return JSON.parse(trimmed);
  } catch {
    // Try the fenced block first, then the outermost braces. The braces also cover
    // a fenced reply whose text values contain ``` of their own.
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
    const firstObj = trimmed.indexOf('{');
    const lastObj = trimmed.lastIndexOf('}');
    const braced =
      firstObj >= 0 && lastObj > firstObj ? trimmed.slice(firstObj, lastObj + 1) : undefined;

    for (const candidate of [fenced, braced]) {
      if (!candidate) continue;
      try {
        return JSON.parse(candidate.trim());
      } catch {
        // try the next candidate
      }
    }
    throw new Error('Could not locate valid JSON object in AI response');
  }
}
