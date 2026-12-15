const freeModels = ['google/gemma-4-26b-a4b-it:free', 'openrouter/free'];

const openRouterErrors = {
  402: 'The analyzer’s OpenRouter account is out of credit. Please contact the site owner.',
  429: 'Daily free limit reached, try again tomorrow',
  502: 'The AI providers are temporarily unavailable. Please try again later.',
  503: 'The AI providers are temporarily unavailable. Please try again later.',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { query } = req.body ?? {};
  if (!query || typeof query !== 'string' || query.trim().length === 0) {
    return res.status(400).json({ error: 'Query is required' });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'API key not configured' });
  }

  const systemPrompt = `You are a senior SEO content strategist with 10+ years of experience analyzing search intent, SERP patterns, and content architecture. You think like an editor AND a marketer — sharp, specific, no filler.

Infer search intent from the query alone. You have no live search data, so treat searcher expectations, related questions, and content gaps as hypotheses.

You MUST respond with a valid JSON object only. No markdown, no code fences, no preamble, no explanation. Just raw JSON.`;

  const userPrompt = `Analyze this search query for a content team and return a detailed JSON object.

Query: "${query.trim()}"

Return EXACTLY this JSON structure. All values must be strings:

{
  "layer1": "Two sharp bullet points starting with • that describe the literal search intent. What format does the SERP likely reward? What type of result is the user expecting?",
  "layer2": "Two sharp bullet points starting with • that describe the immediate intent. What outcome does the user want from consuming this content? What do they want to walk away with?",
  "layer3": "Two sharp bullet points starting with • that reveal the hidden emotional or aspirational driver. What is the user REALLY trying to solve, achieve, or feel? Go deeper than the surface.",
  "contentAngle": "A bold, specific content angle (2-3 sentences) that satisfies all three intent layers simultaneously. Include a suggested article headline that would stand out on the SERP.",
  "mustCoverTopics": "• [HIGH PRIORITY] Topic one — why it matters\\n• [HIGH PRIORITY] Topic two — why it matters\\n• [HIGH PRIORITY] Topic three — why it matters\\n• Topic four — brief note\\n• Topic five — brief note\\n• Topic six — brief note\\n• Topic seven — brief note\\n• Topic eight — brief note",
  "peopleAlsoAsk": "• Question one that searchers might ask about this topic?\\n• Question two?\\n• Question three?\\n• Question four?\\n• Question five?\\n• Question six?",
  "contentGaps": "• Likely gap one - a specific angle or subtopic that may be overlooked, and why covering it would help the reader\\n• Likely gap two - same format\\n• Likely gap three - same format\\n• Likely gap four - same format",
  "h2Outline": "H2: Compelling heading one\\nH2: Compelling heading two\\nH2: Compelling heading three\\nH2: Compelling heading four\\nH2: Compelling heading five\\nH2: Compelling heading six\\nH2: Compelling heading seven"
}

Rules:
- Every bullet point must be specific to THIS query — nothing generic
- [HIGH PRIORITY] flags go on topics most searchers would expect
- H2s must be compelling and specific, not generic section labels
- For each likely content gap, name what may be missing and why covering it would help the reader
- Keep the full brief under 650 words so the JSON object can finish in one response
- Return ONLY the JSON. Nothing else.`;

  try {
    let parsed;
    let prompt = userPrompt;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const apiRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://mustansarmahmood.com',
          'X-Title': 'SEO Intent Analyzer'
        },
        body: JSON.stringify({
          models: freeModels,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt }
          ],
          response_format: { type: 'json_object' },
          temperature: 0.6,
          max_tokens: 4096
        })
      });

      const apiData = await apiRes.json().catch(() => null);
      const choice = apiData?.choices?.[0];
      const apiError = apiData?.error ?? choice?.error;
      if (!apiRes.ok || apiError) {
        const status = apiRes.ok ? Number(apiError?.code) : apiRes.status;
        console.error('OpenRouter API error:', status || apiRes.status);
        if (openRouterErrors[status]) {
          return res.status(status).json({ error: openRouterErrors[status] });
        }
        return res.status(502).json({ error: 'The analyzer could not get a response from OpenRouter. Please try again.' });
      }

      const content = choice?.message?.content;
      const rawText = typeof content === 'string' ? content : '';
      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      try {
        parsed = JSON.parse(cleaned);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new SyntaxError('Expected a JSON object');
        }
        break;
      } catch (err) {
        console.error('Invalid OpenRouter JSON:', {
          attempt: attempt + 1,
          model: apiData?.model,
          finishReason: choice?.finish_reason,
          outputLength: rawText.length,
        });
        if (attempt === 1) {
          return res.status(502).json({ error: 'Failed to parse AI response. Please try again.' });
        }
        prompt += '\nThe previous response could not be parsed. Return one valid JSON object with all eight values as strings. Escape line breaks within strings as \\n.';
      }
    }

    const toString = (val) => {
      if (!val) return '';
      if (Array.isArray(val)) return val.join('\n');
      return String(val);
    };

    return res.status(200).json({
      layer1: toString(parsed.layer1),
      layer2: toString(parsed.layer2),
      layer3: toString(parsed.layer3),
      contentAngle: toString(parsed.contentAngle),
      mustCoverTopics: toString(parsed.mustCoverTopics),
      peopleAlsoAsk: toString(parsed.peopleAlsoAsk),
      contentGaps: toString(parsed.contentGaps),
      h2Outline: toString(parsed.h2Outline),
    });

  } catch (err) {
    console.error('Handler error:', err.message);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}
