import express from "express";
import { createHash } from "node:crypto";
import { isValidIsoDate, validateLicenceDocument, validateLicenceReview, validateLicenceSubmission, validateOfficialLicenceMatch } from "./licence.js";

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

export function createLicenceRouter({ pool, authenticate, requireRole, notify }) {
  const router = express.Router();

  router.get("/licence/me", authenticate, requireRole("retailer", "supplier"), asyncRoute(async (req, res) => {
    const result = await pool.query(
      "SELECT s.id,s.licence_number,s.licence_form,s.licence_state,s.premises_address,s.licence_holder_name,s.competent_person_name," +
      "s.document_name,s.document_mime_type,s.document_sha256,s.status,s.verification_source,s.verification_reference,s.verification_notes," +
      "s.submitted_at,s.reviewed_at,s.created_at,s.updated_at," +
      "COALESCE((SELECT json_agg(json_build_object('id',e.id,'event_type',e.event_type,'verification_source',e.verification_source,'reference',e.reference,'notes',e.notes,'created_at',e.created_at) ORDER BY e.created_at ASC) FROM licence_verification_events e WHERE e.submission_id=s.id),'[]'::json) AS events " +
      "FROM licence_submissions s WHERE s.user_id=$1 ORDER BY s.submitted_at DESC LIMIT 20",
      [req.user.id]
    );
    res.json({ submissions: result.rows });
  }));

  router.post("/licence/submissions", authenticate, requireRole("retailer", "supplier"), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const detailsError = validateLicenceSubmission(body, req.user.role);
    if (detailsError) return res.status(400).json({ error: detailsError });
    const encoded = String(body.documentBase64 || "");
    if (!encoded || encoded.length > 7 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      return res.status(400).json({ error: "Select a valid licence document to upload." });
    }
    const buffer = Buffer.from(encoded, "base64");
    const mimeType = String(body.documentMimeType || "").toLowerCase();
    const documentCheck = validateLicenceDocument({ buffer, mimeType, fileName: body.documentName });
    if (!documentCheck.ok) return res.status(400).json({ error: documentCheck.error });

    const licenceNumber = String(body.licenceNumber).trim();
    const licenceForm = String(body.licenceForm).trim();
    const address = String(body.premisesAddress).trim();
    const holder = String(body.licenceHolderName).trim();
    const competentPerson = String(body.competentPersonName || "").trim().slice(0, 160) || null;
    const digest = createHash("sha256").update(buffer).digest("hex");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        "INSERT INTO licence_submissions (user_id,licence_number,licence_form,licence_state,premises_address,licence_holder_name,competent_person_name,document_name,document_mime_type,document_data,document_sha256) " +
        "VALUES ($1,$2,$3,'Uttar Pradesh',$4,$5,$6,$7,$8,$9,$10) RETURNING id,status,submitted_at",
        [req.user.id, licenceNumber, licenceForm, address, holder, competentPerson, documentCheck.fileName, mimeType, buffer, digest]
      );
      await client.query(
        "UPDATE business_profiles SET drug_license_number=$1,address=$2,verification_status='pending',updated_at=NOW() WHERE user_id=$3",
        [licenceNumber, address, req.user.id]
      );
      await client.query("UPDATE users SET status='pending_verification',updated_at=NOW() WHERE id=$1", [req.user.id]);
      await client.query(
        "INSERT INTO licence_verification_events (submission_id,actor_id,event_type,notes) VALUES ($1,$2,'submitted',$3)",
        [inserted.rows[0].id, req.user.id, "Licence document submitted for review."]
      );
      await client.query(
        "INSERT INTO notifications (user_id,title,message,href) SELECT id,$1,$2,$3 FROM users WHERE role='admin'",
        ["New drug licence submission", "A business has submitted a Uttar Pradesh drug licence for review.", "/verification"]
      );
      await client.query("COMMIT");
      res.status(201).json({ submission: inserted.rows[0], message: "Licence submitted. It will remain pending until an administrator checks the official record." });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }));

  router.get("/licence/submissions/:id/document", authenticate, asyncRoute(async (req, res) => {
    const result = await pool.query(
      "SELECT user_id,document_name,document_mime_type,document_data FROM licence_submissions WHERE id=$1",
      [req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: "Licence document not found." });
    if (req.user.role !== "admin" && result.rows[0].user_id !== req.user.id) return res.status(404).json({ error: "Licence document not found." });
    const file = result.rows[0];
    const safeName = String(file.document_name || "licence-document").replace(/[^a-zA-Z0-9._-]/g, "_");
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Content-Type", file.document_mime_type);
    res.set("Content-Disposition", 'inline; filename="' + safeName + '"');
    res.send(file.document_data);
  }));

  router.post("/admin/licence-submissions/:id/evidence", authenticate, requireRole("admin"), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const encoded = String(body.documentBase64 || "");
    if (!encoded || encoded.length > 7 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      return res.status(400).json({ error: "Choose an official verification screenshot or PDF." });
    }
    const buffer = Buffer.from(encoded, "base64");
    const mimeType = String(body.documentMimeType || "").toLowerCase();
    const check = validateLicenceDocument({ buffer, mimeType, fileName: body.documentName });
    if (!check.ok) return res.status(400).json({ error: check.error });
    const result = await pool.query(
      "UPDATE licence_submissions SET verification_evidence_name=$1,verification_evidence_mime_type=$2,verification_evidence_data=$3,updated_at=NOW() WHERE id=$4 RETURNING id,verification_evidence_name",
      [check.fileName, mimeType, buffer, req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: "Licence submission not found." });
    res.status(201).json({ evidence: result.rows[0] });
  }));

  router.get("/admin/licence-submissions/:id/evidence", authenticate, requireRole("admin"), asyncRoute(async (req, res) => {
    const result = await pool.query(
      "SELECT verification_evidence_name,verification_evidence_mime_type,verification_evidence_data FROM licence_submissions WHERE id=$1",
      [req.params.id]
    );
    if (!result.rowCount || !result.rows[0].verification_evidence_data) return res.status(404).json({ error: "Verification evidence not found." });
    const file = result.rows[0];
    const safeName = String(file.verification_evidence_name || "verification-evidence").replace(/[^a-zA-Z0-9._-]/g, "_");
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Content-Type", file.verification_evidence_mime_type);
    res.set("Content-Disposition", 'inline; filename="' + safeName + '"');
    res.send(file.verification_evidence_data);
  }));

  router.get("/admin/licence-submissions", authenticate, requireRole("admin"), asyncRoute(async (_req, res) => {
    const [submissions, needsSubmission] = await Promise.all([
      pool.query(
        "SELECT s.id,s.user_id,s.licence_number,s.licence_form,s.licence_state,s.premises_address,s.licence_holder_name,s.competent_person_name," +
        "s.document_name,s.document_mime_type,s.document_sha256,s.status,s.verification_source,s.verification_reference,s.verification_notes,s.submitted_at,s.reviewed_at," +
        "s.official_licence_number,s.official_licence_form,s.official_holder_name,s.official_premises_address,s.licence_valid_until,s.verification_recheck_on,s.verification_evidence_name,s.reminder_sent_at," +
        "u.full_name,u.email,u.phone,u.role,b.business_name,b.city," +
        "COALESCE((SELECT json_agg(json_build_object('id',e.id,'event_type',e.event_type,'verification_source',e.verification_source,'reference',e.reference,'notes',e.notes,'created_at',e.created_at) ORDER BY e.created_at ASC) FROM licence_verification_events e WHERE e.submission_id=s.id),'[]'::json) AS events " +
        "FROM licence_submissions s JOIN users u ON u.id=s.user_id LEFT JOIN business_profiles b ON b.user_id=u.id " +
        "ORDER BY CASE WHEN s.status IN ('submitted','under_review','needs_correction') THEN 0 ELSE 1 END,s.submitted_at DESC LIMIT 200"
      ),
      pool.query(
        "SELECT u.id,u.full_name,u.email,u.role,u.status,b.business_name,b.city,b.drug_license_number " +
        "FROM users u JOIN business_profiles b ON b.user_id=u.id WHERE u.role<>'admin' " +
        "AND NOT EXISTS (SELECT 1 FROM licence_submissions s WHERE s.user_id=u.id) ORDER BY u.created_at DESC LIMIT 100"
      )
    ]);
    res.json({ submissions: submissions.rows, needsSubmission: needsSubmission.rows });
  }));

  router.patch("/admin/licence-submissions/:id/review", authenticate, requireRole("admin"), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const status = String(body.status || "");
    const source = String(body.source || "not_checked");
    const reference = String(body.reference || "").trim().slice(0, 500);
    const notes = String(body.notes || "").trim().slice(0, 1500);
    const officialLicenceNumber = String(body.officialLicenceNumber || "").trim().slice(0, 100);
    const officialLicenceForm = String(body.officialLicenceForm || "").trim().slice(0, 10);
    const officialHolderName = String(body.officialHolderName || "").trim().slice(0, 160);
    const officialPremisesAddress = String(body.officialPremisesAddress || "").trim().slice(0, 500);
    const licenceValidUntil = String(body.licenceValidUntil || "").trim() || null;
    const verificationRecheckOn = String(body.verificationRecheckOn || "").trim() || null;
    if (!isValidIsoDate(licenceValidUntil) || !isValidIsoDate(verificationRecheckOn)) {
      return res.status(400).json({ error: "Enter valid dates for licence validity and the next re-check reminder." });
    }
    const decisionError = validateLicenceReview({ status, source, reference, notes, sourceChecked: body.sourceChecked });
    if (decisionError) return res.status(400).json({ error: decisionError });

    const client = await pool.connect();
    let userId;
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "SELECT s.*, (SELECT s2.id FROM licence_submissions s2 WHERE s2.user_id=s.user_id ORDER BY s2.submitted_at DESC LIMIT 1) AS latest_id " +
        "FROM licence_submissions s WHERE s.id=$1 FOR UPDATE",
        [req.params.id]
      );
      if (!result.rowCount) throw new Error("Licence submission not found.");
      const record = result.rows[0];
      if (record.latest_id !== record.id) throw new Error("A newer licence submission exists. Review the latest document instead.");
      userId = record.user_id;
      if (status === "verified") {
        const matchError = validateOfficialLicenceMatch(record, {
          licenceNumber: officialLicenceNumber,
          licenceForm: officialLicenceForm,
          holderName: officialHolderName,
          premisesAddress: officialPremisesAddress
        });
        if (matchError) throw new Error(matchError);
        if (!record.verification_evidence_data) throw new Error("Attach the official verification screenshot or PDF before activating this business.");
      }

      await client.query(
        "UPDATE licence_submissions SET status=$1,verification_source=$2,verification_reference=$3,verification_notes=$4," +
        "official_licence_number=$5,official_licence_form=$6,official_holder_name=$7,official_premises_address=$8," +
        "licence_valid_until=$9::date,verification_recheck_on=$10::date," +
        "reminder_sent_at=CASE WHEN verification_recheck_on IS DISTINCT FROM $10::date THEN NULL ELSE reminder_sent_at END," +
        "reviewed_at=NOW(),reviewed_by=$11,updated_at=NOW() WHERE id=$12",
        [status, source, reference || null, notes || null, officialLicenceNumber || null, officialLicenceForm || null,
          officialHolderName || null, officialPremisesAddress || null, licenceValidUntil, verificationRecheckOn, req.user.id, record.id]
      );
      let accountStatus = "pending_verification";
      let businessStatus = "pending";
      if (status === "verified") {
        accountStatus = "active";
        businessStatus = "verified";
      } else if (status === "rejected" || status === "suspended") {
        businessStatus = "rejected";
        if (status === "suspended") accountStatus = "suspended";
      }
      await client.query("UPDATE users SET status=$1,updated_at=NOW() WHERE id=$2", [accountStatus, userId]);
      await client.query("UPDATE business_profiles SET verification_status=$1,updated_at=NOW() WHERE user_id=$2", [businessStatus, userId]);
      await client.query(
        "INSERT INTO licence_verification_events (submission_id,actor_id,event_type,verification_source,reference,notes) VALUES ($1,$2,$3,$4,$5,$6)",
        [record.id, req.user.id, status, source, reference || null, notes || null]
      );
      await client.query("COMMIT");
      await notify(userId, "Drug licence review update", "Your licence review status is now " + status.replaceAll("_", " ") + ".", "/licence");
      res.json({ ok: true, status, accountStatus });
    } catch (error) {
      await client.query("ROLLBACK");
      const code = /not found|newer licence/.test(error.message) ? 409 : 400;
      res.status(code).json({ error: error.message });
    } finally {
      client.release();
    }
  }));

  return router;
}


export async function sendLicenceReminders(pool) {
  const result = await pool.query(
    "WITH due AS (" +
      "UPDATE licence_submissions SET reminder_sent_at=NOW() " +
      "WHERE status='verified' AND verification_recheck_on IS NOT NULL " +
      "AND verification_recheck_on <= CURRENT_DATE + INTERVAL '30 days' " +
      "AND reminder_sent_at IS NULL " +
      "RETURNING user_id,licence_number,verification_recheck_on" +
    ") " +
    "INSERT INTO notifications (user_id,title,message,href) " +
    "SELECT recipients.id,'Drug licence re-check reminder'," +
      "CASE WHEN recipients.id=due.user_id " +
        "THEN 'Your licence re-check is due on ' || due.verification_recheck_on::text || '. Please review the latest official record.' " +
        "ELSE 'A verified business licence is due for re-check on ' || due.verification_recheck_on::text || '.' END," +
      "CASE WHEN recipients.id=due.user_id THEN '/licence' ELSE '/verification' END " +
    "FROM due JOIN users recipients ON recipients.id=due.user_id OR recipients.role='admin' " +
    "RETURNING id"
  );
  return result.rowCount || 0;
}
