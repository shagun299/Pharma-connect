import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedLicenceForm, isValidIsoDate, normalizeLicenceIdentity, validateLicenceDocument, validateLicenceReview, validateLicenceSubmission, validateOfficialLicenceMatch } from "../server/licence.js";

test("licence forms are role-specific", () => {
  assert.equal(isAllowedLicenceForm("retailer", "20"), true);
  assert.equal(isAllowedLicenceForm("retailer", "20B"), false);
  assert.equal(isAllowedLicenceForm("supplier", "21B"), true);
  assert.equal(isAllowedLicenceForm("supplier", "21"), false);
});

test("UP licence submission requires core identity and premises fields", () => {
  const body = { licenceNumber:"UP/ME/12345", licenceForm:"20B", licenceState:"Uttar Pradesh", premisesAddress:"Shop 12, Central Market, Meerut, Uttar Pradesh", licenceHolderName:"Example Wholesale Pharmacy" };
  assert.equal(validateLicenceSubmission(body, "supplier"), null);
  assert.match(validateLicenceSubmission({ ...body, licenceState:"Delhi" }, "supplier"), /Uttar Pradesh/);
  assert.match(validateLicenceSubmission({ ...body, licenceForm:"20" }, "supplier"), /wholesale/);
});

test("licence document upload checks MIME type, signature and size", () => {
  assert.equal(validateLicenceDocument({ buffer:Buffer.from("%PDF-1.7 sample"), mimeType:"application/pdf", fileName:"licence.pdf" }).ok, true);
  assert.match(validateLicenceDocument({ buffer:Buffer.from("not a pdf"), mimeType:"application/pdf", fileName:"fake.pdf" }).error, /does not match/);
  assert.match(validateLicenceDocument({ buffer:Buffer.alloc(5*1024*1024+1), mimeType:"application/pdf", fileName:"large.pdf" }).error, /5 MB/);
});

test("verification requires an official-source check and evidence", () => {
  assert.match(validateLicenceReview({ status:"verified",source:"manual_document_review",reference:"seen",notes:"Looks okay",sourceChecked:true }), /government record/);
  assert.match(validateLicenceReview({ status:"verified",source:"up_fsda_directory",reference:"UPFSDA-123",notes:"Matched licence and firm",sourceChecked:false }), /Confirm/);
  assert.equal(validateLicenceReview({ status:"verified",source:"ondls",reference:"ONDLS record 12345",notes:"Matched number, firm and premises",sourceChecked:true }), null);
});

test("official record matching requires exact licence number and form", () => {
  const submitted = { licence_number: "UP/ME/12345", licence_form: "20B" };
  const official = { licenceNumber: "up-me-12345", licenceForm: "20B", holderName: "Example Wholesale Pharmacy", premisesAddress: "Shop 12, Central Market, Meerut, Uttar Pradesh" };
  assert.equal(normalizeLicenceIdentity("UP/ME-12345"), "UPME12345");
  assert.equal(validateOfficialLicenceMatch(submitted, official), null);
  assert.match(validateOfficialLicenceMatch(submitted, { ...official, licenceNumber: "UP/ME/54321" }), /does not match/);
  assert.match(validateOfficialLicenceMatch(submitted, { ...official, licenceForm: "21B" }), /form does not match/);
  assert.match(validateOfficialLicenceMatch(submitted, { ...official, premisesAddress: "Meerut" }), /premises address/);
});

test("re-check reminder dates accept only real ISO calendar dates", () => {
  assert.equal(isValidIsoDate("2027-01-31"), true);
  assert.equal(isValidIsoDate("2027-02-29"), false);
  assert.equal(isValidIsoDate("31-01-2027"), false);
  assert.equal(isValidIsoDate(null), true);
});
