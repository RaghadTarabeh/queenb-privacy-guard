# Privacy Advisor

## Overview

The Privacy Advisor helps users understand detected privacy risks and provides practical recommendations for safer image sharing.

## Architecture

- **Frontend:** React component with multilingual support, loading states and request cancellation.
- **Backend:** Express API with request validation and recommendation management.
- **Database:** MongoDB cache for reusable privacy recommendations.
- **AI:** Extensible infrastructure for future recommendation generation and translation verification.

## Recommendation Flow

1. Extract unique finding types from the scan report.
2. Validate the request and filter unsupported categories.
3. Retrieve approved or AI-verified recommendations from MongoDB.
4. Attempt AI generation for missing recommendations.
5. Use static recommendations when verified AI content is unavailable.
6. Return recommendations in the requested language.

## Privacy and Reliability

- Only finding categories and language are sent to the advisor.
- Images and detected personal information are not included.
- Duplicate finding types are removed before requesting advice.
- Outdated frontend requests are cancelled.
- Database or AI failures do not prevent static fallback.
- Existing cached recommendations are protected from overwrites.

## Language Support

The frontend supports English and Hebrew, including RTL and LTR layouts.

The backend and database schema also support Arabic.

## API

`POST /api/advisor/explain`

See [API.md](API.md) for the API contract.

## Testing and Current Limitations

Image scanning, recommendation display, language switching and MongoDB scan summary storage were manually tested.

External advisor AI integration and semantic translation verification are not yet implemented. Static recommendations are currently used when cached advice is unavailable.

Advisor cache persistence requires further testing. Existing cached translations cannot currently be updated through the insert-only cache operation.