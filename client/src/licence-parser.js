export function parseLicenceFields(text) {
  const source = String(text || "").replace(/\r/g, "");
  const capture = (pattern) => {
    const match = source.match(pattern);
    return match?.[1]?.replace(/\s{2,}/g, " ").trim().replace(/[|]+$/g, "") || "";
  };
  const licenceNumber = capture(/(?:drug\s*)?licen[cs]e\s*(?:no\.?|number|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\/().-]{3,80})/i);
  const formMatch = source.match(/\b(?:FORM\s*)?(20\s*B|21\s*B|20|21)\b/i);
  const licenceForm = formMatch ? formMatch[1].replace(/\s+/g, "").toUpperCase() : "";
  const licenceHolderName = capture(/(?:firm\s+name|name\s+of\s+(?:the\s+)?(?:firm|licensee|licence holder)|licen[cs]e\s+holder)\s*[:\-]?\s*([^\n]{3,120})/i);
  const premisesAddress = capture(/(?:licensed\s+premises|premises\s+address|address\s+of\s+(?:the\s+)?premises|business\s+address)\s*[:\-]?\s*([^\n]{8,180})/i);
  return { licenceNumber, licenceForm, licenceHolderName, premisesAddress };
}
