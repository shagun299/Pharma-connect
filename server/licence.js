const LICENCE_FORMS = Object.freeze({ retailer: ["20", "21"], supplier: ["20B", "21B"] });
const OFFICIAL_SOURCES = new Set(["up_fsda_directory", "ondls", "authority_confirmation"]);
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export function isAllowedLicenceForm(role, form) {
  return (LICENCE_FORMS[role] || []).includes(String(form || "").trim());
}

export function validateLicenceDocument({ buffer, mimeType, fileName }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return { ok: false, error: "Choose a licence PDF or image to upload." };
  if (buffer.length > MAX_DOCUMENT_BYTES) return { ok: false, error: "The licence document must be 5 MB or smaller." };
  if (!ALLOWED_MIME_TYPES.has(String(mimeType || "").toLowerCase())) return { ok: false, error: "Upload a PDF, JPG, PNG or WebP document." };
  const validSignature =
    (mimeType === "application/pdf" && buffer.subarray(0, 5).toString("ascii") === "%PDF-") ||
    (mimeType === "image/jpeg" && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (mimeType === "image/png" && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
    (mimeType === "image/webp" && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP");
  if (!validSignature) return { ok: false, error: "The selected file does not match its declared document type." };
  const cleanName = String(fileName || "drug-licence-document").replace(/[\\/\0-\x1f]/g, "_").slice(0, 120);
  return { ok: true, fileName: cleanName || "drug-licence-document" };
}

export function validateLicenceSubmission(body, role) {
  const licenceNumber = String(body?.licenceNumber || "").trim();
  const licenceForm = String(body?.licenceForm || "").trim();
  const licenceState = String(body?.licenceState || "").trim();
  const premisesAddress = String(body?.premisesAddress || "").trim();
  const licenceHolderName = String(body?.licenceHolderName || "").trim();
  if (licenceNumber.length < 3 || licenceNumber.length > 100) return "Enter a valid drug licence number.";
  if (!isAllowedLicenceForm(role, licenceForm)) return role === "supplier" ? "Choose a valid wholesale licence form (20B or 21B)." : "Choose a valid retail licence form (20 or 21).";
  if (licenceState.toLowerCase() !== "uttar pradesh") return "This first verification release currently supports Uttar Pradesh licences.";
  if (premisesAddress.length < 8 || premisesAddress.length > 500) return "Enter the complete licensed premises address.";
  if (licenceHolderName.length < 2 || licenceHolderName.length > 160) return "Enter the licence holder or firm name.";
  return null;
}

export function validateLicenceReview({ status, source, reference, notes, sourceChecked }) {
  const allowedStatuses = ["under_review", "needs_correction", "verified", "rejected", "suspended"];
  if (!allowedStatuses.includes(status)) return "Choose a valid verification decision.";
  if (status !== "verified") return null;
  if (!OFFICIAL_SOURCES.has(source)) return "A government record or licensing-authority confirmation is required before verification.";
  if (sourceChecked !== true) return "Confirm that you checked the selected official source.";
  if (String(reference || "").trim().length < 5) return "Add the official record reference, licence search reference or authority confirmation details.";
  if (String(notes || "").trim().length < 10) return "Add a short verification note describing the details you matched.";
  return null;
}


export function normalizeLicenceIdentity(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidIsoDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const date = new Date(String(value) + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateOfficialLicenceMatch(submission, official) {
  const officialNumber = normalizeLicenceIdentity(official?.licenceNumber);
  const submittedNumber = normalizeLicenceIdentity(submission?.licence_number);
  if (!officialNumber) return "Enter the licence number shown in the official portal.";
  if (officialNumber !== submittedNumber) return "Official licence number does not match the submitted licence. Recheck the number before approval.";
  const officialForm = normalizeLicenceIdentity(official?.licenceForm);
  const submittedForm = normalizeLicenceIdentity(submission?.licence_form);
  if (!officialForm || officialForm !== submittedForm) return "Official licence form does not match the submitted form. Do not activate this account until it is resolved.";
  if (String(official?.holderName || "").trim().length < 2) return "Enter the licence holder or firm name from the official record.";
  if (String(official?.premisesAddress || "").trim().length < 8) return "Enter the licensed premises address from the official record.";
  return null;
}
