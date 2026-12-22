
const LANGUAGES = ["en", "he", "ar"];

export function assertValidation(validation, candidates) {
  const expected = new Set(
    candidates.flatMap(item =>
      LANGUAGES.map(
        language => `${item.type}:${language}`
      )
    )
  );

  if (!Array.isArray(validation?.results)) {
    throw new Error("AI validation unavailable");
  }

  const seen = new Set();
  let failed = false;

  for (const result of validation.results) {
    const key = `${result?.type}:${result?.language}`;

    if (!expected.has(key) || seen.has(key)) {
      throw new Error("Unexpected validation result");
    }

    seen.add(key);

    const passed =
      result.isValid === true &&
      Array.isArray(result.issues) &&
      result.issues.length === 0;

    console.log(
      key,
      passed ? "PASSED" : "FAILED"
    );

    if (!passed) {
      failed = true;
      console.log("Issues:", result.issues);
    }
  }

  if (failed || seen.size !== expected.size) {
    throw new Error(
      "Not all translations passed validation"
    );
  }
}
