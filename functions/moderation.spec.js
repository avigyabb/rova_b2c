import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { checkDescriptionSafety, checkImageSafety } from './moderation.js';

const VISION_KEY = 'test-vision-key';
const OPENAI_KEY = 'test-openai-key';
const auth = { uid: 'test-user' };
const imageRequest = { auth, data: { imageBase64: 'aW1hZ2U=' } };
const descriptionRequest = { auth, data: { description: 'my favorite song' } };

const mockService = (body, status = 200) =>
  mock.method(globalThis, 'fetch', async () => Response.json(body, { status }));

const visionResult = (annotation) => ({
  responses: [
    {
      safeSearchAnnotation: {
        adult: 'UNLIKELY',
        medical: 'UNLIKELY',
        violence: 'UNLIKELY',
        ...annotation,
      },
    },
  ],
});

beforeEach(() => {
  process.env.GOOGLE_VISION_API_KEY = VISION_KEY;
  process.env.OPENAI_API_KEY = OPENAI_KEY;
  mock.method(console, 'error', () => {});
});

afterEach(() => mock.restoreAll());

describe('checkImageSafety', () => {
  for (const [annotation, unsafe] of [
    [{}, false],
    [{ adult: 'POSSIBLE' }, false],
    [{ racy: 'VERY_LIKELY' }, false],
    [{ adult: 'LIKELY' }, true],
    [{ medical: 'VERY_LIKELY' }, true],
    [{ violence: 'LIKELY' }, true],
  ]) {
    test(`returns unsafe=${unsafe} for ${JSON.stringify(annotation)}`, async () => {
      mockService(visionResult(annotation));
      assert.deepEqual(await checkImageSafety.run(imageRequest), { unsafe });
    });
  }

  test('sends the image to Vision with the key from the secret', async () => {
    const service = mockService(visionResult({}));
    await checkImageSafety.run(imageRequest);
    const [url, options] = service.mock.calls[0].arguments;
    assert.deepEqual(
      [url, options.headers['x-goog-api-key'], JSON.parse(options.body)],
      [
        'https://vision.googleapis.com/v1/images:annotate',
        VISION_KEY,
        {
          requests: [
            {
              image: { content: imageRequest.data.imageBase64 },
              features: [{ type: 'SAFE_SEARCH_DETECTION' }],
            },
          ],
        },
      ],
    );
  });

  test('reports unavailable when Vision returns no annotation', async () => {
    mockService({ responses: [{ error: { code: 3 } }] });
    await assert.rejects(checkImageSafety.run(imageRequest), {
      code: 'unavailable',
    });
  });
});

describe('checkDescriptionSafety', () => {
  for (const flagged of [true, false]) {
    test(`returns unsafe=${flagged} when OpenAI flagged=${flagged}`, async () => {
      mockService({ results: [{ flagged }] });
      assert.deepEqual(await checkDescriptionSafety.run(descriptionRequest), {
        unsafe: flagged,
      });
    });
  }

  test('sends the description to OpenAI with the key from the secret', async () => {
    const service = mockService({ results: [{ flagged: false }] });
    await checkDescriptionSafety.run(descriptionRequest);
    const [url, options] = service.mock.calls[0].arguments;
    assert.deepEqual(
      [url, options.headers.Authorization, JSON.parse(options.body)],
      [
        'https://api.openai.com/v1/moderations',
        `Bearer ${OPENAI_KEY}`,
        { input: descriptionRequest.data.description },
      ],
    );
  });
});

for (const [name, callable, validRequest] of [
  ['checkImageSafety', checkImageSafety, imageRequest],
  ['checkDescriptionSafety', checkDescriptionSafety, descriptionRequest],
]) {
  describe(`${name} failures`, () => {
    test('rejects signed-out and malformed requests without calling the paid service', async () => {
      const service = mockService({});
      await assert.rejects(callable.run({ data: validRequest.data }), {
        code: 'unauthenticated',
      });
      await assert.rejects(callable.run({ auth, data: {} }), {
        code: 'invalid-argument',
      });
      assert.equal(service.mock.callCount(), 0);
    });

    test('reports unavailable when the service returns an error', async () => {
      mockService({}, 500);
      await assert.rejects(callable.run(validRequest), { code: 'unavailable' });
    });
  });
}
