
/**
 * Shared risk definitions for the Privacy Advisor.
 *
 * These definitions provide consistent context for
 * advice generation, translation repair and validation.
 */

const RISK_DEFINITIONS = Object.freeze({
  gps:
    "GPS coordinates stored in the photo metadata, which may reveal where the photo was taken.",

  id_card:
    "An identity card or identification document visible in the image.",

  phone:
    "A potentially private phone number visible in the image.",

  id_number:
    "A personal identification number visible in the image.",

  credit_card:
    "Payment card information, including card numbers or codes visible in the image.",

  email:
    "An email address visible in the image.",

  social_handle:
    "A social media username that may link to an online profile.",

  boarding_pass:
    "A boarding pass barcode that may contain travel or booking information.",

  qr_code:
    "A QR code containing a link that may be private.",

  barcode:
    "A barcode that may contain personal or private information.",

  passport:
    "A passport visible in the image that may expose identity details.",

  document:
    "An official paper or letter that may contain personal information.",

  house_number:
    "A building number that may help identify a location, especially alongside other location clues.",

  street_sign:
    "A visible street name or sign that may reveal a location.",

  package_label:
    "A package or envelope label that may contain names, addresses or other personal information.",

  landmark:
    "A recognizable public landmark or place that may reveal where the photo was taken. This is not necessarily a privacy problem. Recommend optional blurring or cropping only when the user wants to keep the location private.",

  address:
    "Potential address or location information visible as text in the image. It is not necessarily the user's home address.",

  license_plate:
    "A vehicle license plate that may help identify a vehicle.",

  school:
    "A visible school name or uniform logo that may identify a school.",

  screen:
    "Information visible on a screen that may include names, messages or account details.",

  face:
    "A potentially visible face, including faces in artwork. Do not assume a real person is present.",

  person:
    "A potentially visible person or printed figure. Do not assume the detection represents a real person.",

  device:
    "The phone or camera model stored in the photo metadata. This does NOT refer to a physical device visible in the image. The model alone is generally a low privacy risk. Recommend removing metadata rather than blurring the image.",

  other:
    "An unspecified area that may contain personal information. The exact information is unknown. Recommend reviewing the area without assuming any specific sensitive detail.",
});

/**
 * Return definitions only for the requested risk types.
 */
export function getRiskDefinitions(types) {
  if (!Array.isArray(types)) {
    return {};
  }

  return Object.fromEntries(
    [...new Set(types)]
      .filter((type) =>
        Object.hasOwn(RISK_DEFINITIONS, type)
      )
      .map((type) => [
        type,
        RISK_DEFINITIONS[type],
      ])
  );
}
