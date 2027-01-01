import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

const openaiApiKey = defineSecret('OPENAI_API_KEY');
const googleVisionApiKey = defineSecret('GOOGLE_VISION_API_KEY');

const UNSAFE_LIKELIHOODS = ['LIKELY', 'VERY_LIKELY'];

const requireSignedInText = (request, field) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to use this function.');
  }
  const value = request.data?.[field];
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', `${field} must be a string.`);
  }
  return value;
};

const postJson = async (serviceName, url, headers, body) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    console.error(`${serviceName} responded with status ${response.status}`);
    throw new HttpsError('unavailable', `${serviceName} is unavailable.`);
  }
  return response.json();
};

export const checkImageSafety = onCall(
  { secrets: [googleVisionApiKey] },
  async (request) => {
    const imageBase64 = requireSignedInText(request, 'imageBase64');
    const result = await postJson(
      'Google Vision',
      'https://vision.googleapis.com/v1/images:annotate',
      { 'x-goog-api-key': googleVisionApiKey.value() },
      {
        requests: [
          {
            image: { content: imageBase64 },
            features: [{ type: 'SAFE_SEARCH_DETECTION' }],
          },
        ],
      },
    );
    const safeSearch = result.responses?.[0]?.safeSearchAnnotation;
    if (!safeSearch) {
      console.error('Google Vision returned no safe search result');
      throw new HttpsError('unavailable', 'Google Vision returned no result.');
    }
    return {
      unsafe: [safeSearch.adult, safeSearch.medical, safeSearch.violence].some(
        (likelihood) => UNSAFE_LIKELIHOODS.includes(likelihood),
      ),
    };
  },
);

export const checkDescriptionSafety = onCall(
  { secrets: [openaiApiKey] },
  async (request) => {
    const description = requireSignedInText(request, 'description');
    const result = await postJson(
      'OpenAI',
      'https://api.openai.com/v1/moderations',
      { Authorization: `Bearer ${openaiApiKey.value()}` },
      { input: description },
    );
    return { unsafe: result.results[0].flagged };
  },
);
