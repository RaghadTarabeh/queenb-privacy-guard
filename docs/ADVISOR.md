
# Privacy Advisor

## Overview

The Privacy Advisor helps users understand detected privacy risks and provides practical recommendations for safer image sharing.

The system generates, translates, validates and caches reusable privacy recommendations using AI, reducing the need for repeated external requests and manually maintained advice.

## Architecture

- **Frontend:** React component with multilingual support, loading states, error handling and request cancellation.
- **Backend:** Express API with request validation, recommendation management and fallback handling.
- **Database:** MongoDB cache for reusable privacy recommendations and translation verification statuses.
- **AI:** OpenAI integration for recommendation generation, translation, content validation and translation repair.

## Recommendation Flow

1. Extract unique finding types from the scan report.
2. Validate the request and filter unsupported categories.
3. Retrieve approved or AI-verified recommendations from MongoDB.
4. Generate missing recommendations when AI is enabled and the database is available.
5. Generate English advice and translations in Hebrew and Arabic.
6. Validate the original advice and its translations.
7. Store generated content with its verification status.
8. Return verified recommendations in the requested language.
9. Use static or frontend fallback recommendations when verified content is unavailable.

## AI Generation and Validation

Each recommendation contains four fields:

- Title
- Explanation
- Recommendation
- Prevention

AI validation reviews:

- Accuracy and relevance
- Safety
- Language quality
- Completeness
- Translation consistency
- Accessibility and clarity

AI responses use structured JSON schemas and additional server-side validation.

Only approved or AI-verified content with valid fields is eligible for retrieval from the cache.

AI verification is automated and does not represent human expert approval.

## Translation Repair

When a stored recommendation contains missing or rejected translations, the system can request replacement translations without rewriting the original English content.

Repaired translations are validated before becoming available to users.

Existing verified translations are protected from replacement by unverified content.

## Database and Cache

MongoDB stores reusable recommendations by finding type.

Each document contains:

- Finding type
- English, Hebrew and Arabic translations
- Verification status for each translation
- Verification date and notes
- Recommendation source
- Version number
- Creation and update timestamps

Supported verification statuses:

- `pending`
- `ai_verified`
- `approved`
- `rejected`

Cached advice is reused across requests without requiring additional AI calls.

Pending and rejected content is not served as verified advice.

The original English recommendation must also be verified before a translation can be served.

## Fallback Strategy

The system uses the following priority:

1. Verified recommendations from MongoDB.
2. AI generation, repair or validation when available.
3. Static recommendations.
4. Basic recommendations from the original scan findings, when available.

Static recommendations currently cover three finding types:

- Phone number (`phone`)
- Address (`address`)
- GPS location (`gps`)

For other finding types, the frontend can display the original finding label, severity and basic recommendation.

If extended advice is unavailable, the frontend displays an availability notice when the advisor request completes successfully without matching advice.

Basic fallback content may appear in English even when another interface language is selected.

## Privacy and Security

- The advisor API receives finding categories and the requested language.
- Images and detected personal values are not included in advisor AI requests.
- External AI receives generic risk categories and reusable advice content required for generation, translation and validation.
- Finding categories are derived from scan results and may still reveal information about the types of risks detected.
- Duplicate finding types are removed before requesting advice.
- Unsupported finding categories are filtered on the server.
- AI requests use structured output schemas.
- OpenAI response storage is disabled using `store: false`.
- API keys remain on the server.
- Real environment files must never be committed to GitHub.

Advisor AI is configured separately from external image analysis.

Before enabling external advisor AI, the project privacy policy must disclose the processing of generic finding categories and advice content.

## Reliability and Cost Controls

The advisor includes:

- Request timeouts
- Concurrent request limits
- Per-minute request limits
- Per-hour request limits
- Output token limits
- Failure cooldowns
- Per-finding-type retry cooldowns
- Duplicate in-progress generation protection
- Database cache reuse
- Static and frontend fallback handling
- Cancellation of outdated frontend requests

AI processing is limited to five finding types per advisor request.

The frontend also distinguishes incomplete scans and demo results from completed scans with no detected risks.

Request limits and cooldowns operate in memory within each server process.

They reduce unnecessary AI usage but do not provide a guaranteed financial spending limit.

## Language Support

The frontend, backend and database support:

- English (`en`)
- Hebrew (`he`)
- Arabic (`ar`)

The frontend supports both LTR and RTL layouts.

Language preferences are stored locally when browser storage is available.

## Configuration

Advisor AI is disabled by default.

See `server/.env.example` for the available configuration options.

To enable the advisor AI integration, configure the following in the server's private `.env` file:

- `ADVISOR_AI_PROVIDER=openai`
- `OPENAI_API_KEY`
- `OPENAI_MODEL` or `ADVISOR_OPENAI_MODEL`
- `MONGO_URI`

The configured OpenAI model must be available to the API account and support the required structured output format.

The advisor can operate with cached and static recommendations without an external AI key.

## API

`POST /api/advisor/explain`

Request fields:

- `types`: Array of finding categories.
- `language`: Requested language (`en`, `he` or `ar`).

Response fields:

- `language`: Requested language.
- `source`: Recommendation source (`cache`, `ai`, `static` or `mixed`).
- `advice`: Available recommendations.
- `unsupportedTypes`: Requested categories for which no recommendation was returned.

See [API.md](API.md) for the API contract.

## Testing

Automated tests cover:

- AI recommendation generation
- Structured response handling
- Translation repair
- Content validation
- Database cache operations
- Verification status handling
- Protection of verified translations
- Request limits and retry cooldowns
- Invalid requests and unsupported categories
- Fallback behavior
- Privacy-related request filtering

At the time of integration testing:

- Backend: 474 tests passed.
- Frontend: 23 tests passed.
- Production frontend build: successful.

These totals include existing project tests.

Manual testing confirmed recommendation display, language switching, image scanning and frontend operation without console errors.

External advisor AI calls and advisor cache operations were tested using mocks.

## Live AI Verification Checklist

Before enabling the feature for production use:

1. Configure a valid OpenAI API key and supported model.
2. Connect the server to MongoDB.
3. Enable the advisor AI provider.
4. Request advice for a finding type without a cached recommendation.
5. Confirm that recommendations are generated in all three languages.
6. Confirm that validation results are stored in MongoDB.
7. Verify the quality and accuracy of the generated advice.
8. Request the same finding type again and confirm cache reuse.
9. Test fallback behavior when AI is unavailable.
10. Confirm that no images or detected personal values are sent to the advisor AI provider.

## Current Limitations

- Live OpenAI integration testing is still pending.
- Real database persistence of AI-generated recommendations requires integration testing.
- AI validation cannot guarantee perfect accuracy or translation quality.
- Static fallback coverage is limited to three finding types.
- Basic frontend fallback recommendations may not be translated.
- Request limits, cooldowns and in-progress tracking are process-local and reset when the server restarts.
- Distributed concurrency protection and shared rate limiting are not implemented.
- Concurrent updates across multiple server instances require further testing and hardening.

These limitations are accepted for the current MVP and should be reviewed before production deployment.
