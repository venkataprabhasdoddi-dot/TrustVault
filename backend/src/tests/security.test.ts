import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { AuditLogModel } from '../models/AuditLog';
import { UserModel } from '../models/User';
import { VaultDocumentModel } from '../models/Document';
import { AuditIntegrityService } from '../services/AuditIntegrityService';
import { AuditService } from '../services/AuditService';
import { sha256Buffer } from '../utils/crypto';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/testDb';

const app = createApp();

const VALID_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  'utf8'
);

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52
]);

interface TestUserSession {
  agent: ReturnType<typeof request.agent>;
  userId: string;
  email: string;
  csrfToken: string;
}

async function registerAndLogin(
  name: string,
  email: string,
  password = 'SecurePass123!'
): Promise<TestUserSession> {
  const agent = request.agent(app);

  const regRes = await agent.post('/api/auth/register').send({
    name,
    email,
    password
  });
  expect(regRes.status).toBe(201);
  expect(regRes.body.user.passwordHash).toBeUndefined();

  const loginRes = await agent.post('/api/auth/login').send({
    email,
    password
  });
  expect(loginRes.status).toBe(200);
  expect(loginRes.body.csrfToken).toBeTruthy();

  return {
    agent,
    userId: loginRes.body.user.id,
    email: loginRes.body.user.email,
    csrfToken: loginRes.body.csrfToken
  };
}

async function uploadPdfAs(user: TestUserSession, filename = 'confidential-plan.pdf') {
  const res = await user.agent
    .post('/api/documents/upload')
    .set('X-CSRF-Token', user.csrfToken)
    .attach('file', VALID_PDF_BUFFER, {
      filename,
      contentType: 'application/pdf'
    });
  expect(res.status).toBe(201);
  return res.body.document as {
    id: string;
    ownerId: string;
    originalFileName: string;
    mimeType: string;
    fileSize: number;
    checksum: string;
  };
}

describe('TrustVault Security Guarantees (G1 - G5) & Adversarial Integration Tests', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  // =========================================================================
  // G1 - NO UNAUTHORIZED ACCESS
  // =========================================================================
  describe('G1: No Unauthorized Access', () => {
    it('[G1-01] rejects unauthenticated requests to all protected endpoints', async () => {
      const fakeId = new mongoose.Types.ObjectId().toString();

      const responses = await Promise.all([
        request(app).get('/api/auth/me'),
        request(app).get('/api/documents/owned'),
        request(app).get('/api/documents/shared'),
        request(app).post('/api/documents/upload'),
        request(app).get(`/api/documents/${fakeId}`),
        request(app).get(`/api/documents/${fakeId}/view`),
        request(app).get(`/api/documents/${fakeId}/download`),
        request(app).delete(`/api/documents/${fakeId}`),
        request(app).post('/api/shares').send({}),
        request(app).get(`/api/audit/document/${fakeId}`),
        request(app).get('/api/admin/users')
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('[G1-02] blocks User B from reading, viewing, or downloading User A private document', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const userB = await registerAndLogin('Bob Intruder', 'bob@trustvault.test');
      const doc = await uploadPdfAs(userA, 'secret-roadmap.pdf');

      const metaRes = await userB.agent.get(`/api/documents/${doc.id}`);
      expect(metaRes.status).toBe(403);

      const viewRes = await userB.agent.get(`/api/documents/${doc.id}/view`);
      expect(viewRes.status).toBe(403);

      const downloadRes = await userB.agent.get(`/api/documents/${doc.id}/download`);
      expect(downloadRes.status).toBe(403);

      const sharedRes = await userB.agent.get('/api/documents/shared');
      expect(sharedRes.status).toBe(200);
      expect(sharedRes.body.documents).toHaveLength(0);
    });

    it('[G1-03] rejects guessed document IDs and direct GridFS file IDs', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const userB = await registerAndLogin('Bob Intruder', 'bob@trustvault.test');
      const doc = await uploadPdfAs(userA);

      const guessedId = new mongoose.Types.ObjectId().toString();
      const guessedRes = await userB.agent.get(`/api/documents/${guessedId}/view`);
      expect(guessedRes.status).toBe(404);

      const malformedRes = await userB.agent.get('/api/documents/not-a-valid-id/view');
      expect(malformedRes.status).toBe(400);

      // Even if an attacker learns the raw GridFS file ID, passing it as document ID fails
      const dbDoc = await VaultDocumentModel.findById(doc.id).lean();
      expect(dbDoc?.gridFsFileId).toBeTruthy();
      expect((doc as Record<string, unknown>).gridFsFileId).toBeUndefined();

      const gridFsAttempt = await userB.agent.get(
        `/api/documents/${dbDoc!.gridFsFileId.toString()}/download`
      );
      expect(gridFsAttempt.status).toBe(404);
    });

    it('[G1-04] enforces CSRF protection and session revocation on logout', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');

      // Missing CSRF token on state-changing upload must be rejected
      const noCsrfRes = await userA.agent
        .post('/api/documents/upload')
        .attach('file', VALID_PDF_BUFFER, {
          filename: 'no-csrf.pdf',
          contentType: 'application/pdf'
        });
      expect(noCsrfRes.status).toBe(403);

      // Logout revokes the session in MongoDB
      const logoutRes = await userA.agent
        .post('/api/auth/logout')
        .set('X-CSRF-Token', userA.csrfToken);
      expect(logoutRes.status).toBe(200);

      // Subsequent request with cleared/revoked cookie is rejected
      const afterLogout = await userA.agent.get('/api/auth/me');
      expect(afterLogout.status).toBe(401);
    });
  });

  // =========================================================================
  // G2 - IMMEDIATE REVOCATION
  // =========================================================================
  describe('G2: Immediate Access Revocation', () => {
    it('[G2-01] immediately blocks viewing, downloading, metadata, and old URLs after revocation', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const userB = await registerAndLogin('Bob Recipient', 'bob@trustvault.test');
      const doc = await uploadPdfAs(userA, 'board-minutes.pdf');

      // Share with DOWNLOAD permission
      const shareRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userB.email,
          permission: 'DOWNLOAD'
        });
      expect(shareRes.status).toBe(201);
      const shareId = shareRes.body.share.id as string;

      // User B can access before revocation
      const preView = await userB.agent.get(`/api/documents/${doc.id}/view`);
      expect(preView.status).toBe(200);
      const preDownload = await userB.agent.get(`/api/documents/${doc.id}/download`);
      expect(preDownload.status).toBe(200);

      // Owner revokes access
      const revokeRes = await userA.agent
        .delete(`/api/shares/${shareId}`)
        .set('X-CSRF-Token', userA.csrfToken);
      expect(revokeRes.status).toBe(200);
      expect(revokeRes.body.share.status).toBe('REVOKED');

      // Immediately after revocation, ALL access routes fail for User B
      const postView = await userB.agent.get(`/api/documents/${doc.id}/view`);
      expect(postView.status).toBe(403);

      const postDownload = await userB.agent.get(`/api/documents/${doc.id}/download`);
      expect(postDownload.status).toBe(403);

      const postMeta = await userB.agent.get(`/api/documents/${doc.id}`);
      expect(postMeta.status).toBe(403);

      const sharedList = await userB.agent.get('/api/documents/shared');
      expect(sharedList.status).toBe(200);
      expect(sharedList.body.documents).toHaveLength(0);

      // Reusing old share ID fails
      const reuseShare = await userB.agent
        .patch(`/api/shares/${shareId}`)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ permission: 'DOWNLOAD' });
      expect(reuseShare.status).toBe(403);
    });
  });

  // =========================================================================
  // G3 - PERMISSION ENFORCEMENT
  // =========================================================================
  describe('G3: Permission Enforcement (VIEW vs DOWNLOAD)', () => {
    it('[G3-01] enforces VIEW-only restriction and allows download only after upgrade to DOWNLOAD', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const userB = await registerAndLogin('Bob Viewer', 'bob@trustvault.test');
      const doc = await uploadPdfAs(userA, 'financials.pdf');

      // Share with VIEW permission
      const shareRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userB.email,
          permission: 'VIEW'
        });
      expect(shareRes.status).toBe(201);
      const shareId = shareRes.body.share.id as string;

      // VIEW permits viewing
      const viewRes = await userB.agent.get(`/api/documents/${doc.id}/view`);
      expect(viewRes.status).toBe(200);
      expect(viewRes.headers['x-content-type-options']).toBe('nosniff');
      expect(viewRes.headers['content-disposition']).toContain('inline');
      expect(sha256Buffer(Buffer.from(viewRes.body))).toBe(doc.checksum);

      // VIEW prevents downloading
      const blockedDownload = await userB.agent.get(`/api/documents/${doc.id}/download`);
      expect(blockedDownload.status).toBe(403);

      // Owner upgrades permission to DOWNLOAD
      const upgradeRes = await userA.agent
        .patch(`/api/shares/${shareId}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ permission: 'DOWNLOAD' });
      expect(upgradeRes.status).toBe(200);
      expect(upgradeRes.body.share.permission).toBe('DOWNLOAD');

      // Now User B can download AND view
      const allowedDownload = await userB.agent.get(`/api/documents/${doc.id}/download`);
      expect(allowedDownload.status).toBe(200);
      expect(allowedDownload.headers['content-disposition']).toContain('attachment');
      expect(sha256Buffer(Buffer.from(allowedDownload.body))).toBe(doc.checksum);

      const stillViewable = await userB.agent.get(`/api/documents/${doc.id}/view`);
      expect(stillViewable.status).toBe(200);
    });
  });

  // =========================================================================
  // G4 - OWNER-ONLY CONTROL
  // =========================================================================
  describe('G4: Owner-Only Document Management', () => {
    it('[G4-01] prevents non-owners (including recipients) from sharing, updating, revoking, deleting, or reading audit logs', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const userB = await registerAndLogin('Bob Recipient', 'bob@trustvault.test');
      const userC = await registerAndLogin('Charlie Third', 'charlie@trustvault.test');
      const doc = await uploadPdfAs(userA, 'patent-draft.pdf');

      const shareRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userB.email,
          permission: 'DOWNLOAD'
        });
      expect(shareRes.status).toBe(201);
      const shareId = shareRes.body.share.id as string;

      // User B cannot share User A's document with User C
      const reshareRes = await userB.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userB.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userC.email,
          permission: 'VIEW'
        });
      expect(reshareRes.status).toBe(403);

      // User B cannot list document shares
      const listSharesRes = await userB.agent.get(`/api/shares/document/${doc.id}`);
      expect(listSharesRes.status).toBe(403);

      // User B cannot elevate their own share permission or revoke User A's share
      const selfElevateRes = await userB.agent
        .patch(`/api/shares/${shareId}`)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ permission: 'VIEW' });
      expect(selfElevateRes.status).toBe(403);

      const revokeAttemptRes = await userB.agent
        .delete(`/api/shares/${shareId}`)
        .set('X-CSRF-Token', userB.csrfToken);
      expect(revokeAttemptRes.status).toBe(403);

      // User B cannot delete User A's document
      const deleteAttemptRes = await userB.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', userB.csrfToken);
      expect(deleteAttemptRes.status).toBe(403);

      // User B cannot view document audit logs
      const auditAttemptRes = await userB.agent.get(`/api/audit/document/${doc.id}`);
      expect(auditAttemptRes.status).toBe(403);

      // Regular user cannot access admin endpoints
      const adminAttempt = await userB.agent.get('/api/admin/users');
      expect(adminAttempt.status).toBe(403);
    });
  });

  // =========================================================================
  // G5 - TAMPER-EVIDENT AUDIT TRAIL
  // =========================================================================
  describe('G5: Append-Only, Hash-Chained Audit Trail', () => {
    it('[G5-01] creates one hash-chained entry per security action and verifies intact chain', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const userB = await registerAndLogin('Bob Recipient', 'bob@trustvault.test');
      const doc = await uploadPdfAs(userA, 'audit-target.pdf');

      const shareRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userB.email,
          permission: 'DOWNLOAD'
        });
      const shareId = shareRes.body.share.id as string;

      await userB.agent.get(`/api/documents/${doc.id}/view`).expect(200);
      await userB.agent.get(`/api/documents/${doc.id}/download`).expect(200);
      await userA.agent
        .delete(`/api/shares/${shareId}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .expect(200);
      await userA.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .expect(200);

      // Check document audit logs via owner API (note: doc is soft-deleted, so check admin/global or before delete; let's verify global chain!)
      const globalCheck = await AuditIntegrityService.verifyGlobalChain();
      expect(globalCheck.valid).toBe(true);
      expect(globalCheck.totalEntries).toBeGreaterThanOrEqual(9);

      const actions = (await AuditLogModel.find().sort({ sequenceNumber: 1 }).lean()).map(
        (entry) => entry.action
      );
      expect(actions).toEqual([
        'REGISTER',
        'LOGIN',
        'REGISTER',
        'LOGIN',
        'UPLOAD',
        'SHARE',
        'VIEW',
        'DOWNLOAD',
        'REVOKE',
        'DELETE'
      ]);
    });

    it('[G5-02] prevents users from editing or deleting audit logs via API or Mongoose models', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const doc = await uploadPdfAs(userA, 'immutable.pdf');

      const logsRes = await userA.agent.get(`/api/audit/document/${doc.id}`);
      expect(logsRes.status).toBe(200);
      expect(logsRes.body.integrity.valid).toBe(true);
      const logId = logsRes.body.logs[0]._id as string;

      // No API endpoints allow modifying or deleting audit entries
      const patchRes = await userA.agent
        .patch(`/api/audit/document/${doc.id}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ action: 'DELETE' });
      expect(patchRes.status).toBe(404);

      const deleteRes = await userA.agent
        .delete(`/api/audit/${logId}`)
        .set('X-CSRF-Token', userA.csrfToken);
      expect(deleteRes.status).toBe(404);

      // Mongoose schema pre-hooks reject updates/deletes
      await expect(
        AuditLogModel.updateOne({ _id: logId }, { $set: { action: 'DELETE' } })
      ).rejects.toThrow(/append-only/i);

      await expect(AuditLogModel.deleteOne({ _id: logId })).rejects.toThrow(/append-only/i);
    });

    it('[G5-03] detects direct database tampering and missing entries in hash-chain verification', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice@trustvault.test');
      const doc = await uploadPdfAs(userA, 'tamper-test.pdf');

      const verifyOk = await userA.agent.get(`/api/audit/verify/${doc.id}`);
      expect(verifyOk.status).toBe(200);
      expect(verifyOk.body.verification.valid).toBe(true);

      // Simulate privileged attacker altering an audit entry directly in MongoDB collection
      const targetLog = await AuditLogModel.findOne({ action: 'UPLOAD' }).lean();
      expect(targetLog).toBeTruthy();

      await mongoose.connection.db!.collection('auditlogs').updateOne(
        { _id: targetLog!._id },
        { $set: { action: 'DELETE' } }
      );

      const verifyTampered = await userA.agent.get(`/api/audit/verify/${doc.id}`);
      expect(verifyTampered.status).toBe(200);
      expect(verifyTampered.body.verification.valid).toBe(false);
      expect(verifyTampered.body.verification.firstBrokenSequence).toBe(targetLog!.sequenceNumber);

      // Restore tampered field and instead delete a middle entry (LOGIN) to test sequence gap detection
      await mongoose.connection.db!.collection('auditlogs').updateOne(
        { _id: targetLog!._id },
        { $set: { action: 'UPLOAD' } }
      );
      const loginLog = await AuditLogModel.findOne({ action: 'LOGIN' }).lean();
      expect(loginLog).toBeTruthy();
      await mongoose.connection.db!.collection('auditlogs').deleteOne({ _id: loginLog!._id });

      const verifyMissingMiddle = await userA.agent.get(`/api/audit/verify/${doc.id}`);
      expect(verifyMissingMiddle.status).toBe(200);
      expect(verifyMissingMiddle.body.verification.valid).toBe(false);
      expect(verifyMissingMiddle.body.verification.reason).toMatch(/gap|mismatch/i);

      // Re-insert LOGIN and instead delete the tail entry (UPLOAD) to test tail truncation detection
      await mongoose.connection.db!.collection('auditlogs').insertOne(loginLog!);
      await mongoose.connection.db!.collection('auditlogs').deleteOne({ _id: targetLog!._id });

      const verifyMissingTail = await userA.agent.get(`/api/audit/verify/${doc.id}`);
      expect(verifyMissingTail.status).toBe(200);
      expect(verifyMissingTail.body.verification.valid).toBe(false);
      expect(verifyMissingTail.body.verification.reason).toMatch(/gap|truncation|mismatch/i);
    });

    it('[G5-04] preserves sequence numbering and hash-chain integrity under concurrent writes', async () => {
      const user = await UserModel.create({
        name: 'Concurrent Tester',
        email: 'concurrent@trustvault.test',
        passwordHash: 'not-used-here',
        role: 'user',
        isActive: true
      });

      await Promise.all(
        Array.from({ length: 15 }, (_, idx) =>
          AuditService.logEvent({
            actorId: user._id,
            action: 'VIEW',
            documentId: null,
            metadata: { concurrentIndex: idx }
          })
        )
      );

      const logs = await AuditLogModel.find().sort({ sequenceNumber: 1 }).lean();
      expect(logs).toHaveLength(15);
      expect(logs.map((l) => l.sequenceNumber)).toEqual(
        Array.from({ length: 15 }, (_, idx) => idx + 1)
      );

      const integrity = await AuditIntegrityService.verifyGlobalChain();
      expect(integrity.valid).toBe(true);
      expect(integrity.verifiedEntries).toBe(15);
    });
  });

  // =========================================================================
  // FILE UPLOAD SECURITY & GRIDFS STORAGE
  // =========================================================================
  describe('GridFS Storage & Upload Validation', () => {
    it('rejects unsupported extensions and spoofed magic bytes, and accepts valid PNG into GridFS', async () => {
      const userA = await registerAndLogin('Alice Uploader', 'alice-up@trustvault.test');

      // 1. Disallowed extension (.html)
      const htmlAttempt = await userA.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', userA.csrfToken)
        .attach('file', Buffer.from('<script>alert(1)</script>'), {
          filename: 'xss.html',
          contentType: 'text/html'
        });
      expect(htmlAttempt.status).toBe(400);

      // 2. Spoofed PDF (HTML payload renamed to .pdf with application/pdf MIME)
      const spoofedPdf = await userA.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', userA.csrfToken)
        .attach('file', Buffer.from('<html><body>fake pdf</body></html>'), {
          filename: 'malicious.pdf',
          contentType: 'application/pdf'
        });
      expect(spoofedPdf.status).toBe(400);

      // 3. Oversized upload
      const oversized = Buffer.alloc(env.maxFileSizeBytes + 1024, 0x41);
      const oversizedRes = await userA.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', userA.csrfToken)
        .attach('file', oversized, {
          filename: 'huge.txt',
          contentType: 'text/plain'
        });
      expect(oversizedRes.status).toBe(413);

      // 4. Valid PNG stored in trustvault_files GridFS bucket
      const pngRes = await userA.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', userA.csrfToken)
        .attach('file', VALID_PNG_BUFFER, {
          filename: 'architecture.png',
          contentType: 'image/png'
        });
      expect(pngRes.status).toBe(201);

      const filesCount = await mongoose.connection.db!.collection('trustvault_files.files').countDocuments();
      const chunksCount = await mongoose.connection.db!.collection('trustvault_files.chunks').countDocuments();
      expect(filesCount).toBe(1);
      expect(chunksCount).toBe(1);

      // Delete removes GridFS file
      const delRes = await userA.agent
        .delete(`/api/documents/${pngRes.body.document.id}`)
        .set('X-CSRF-Token', userA.csrfToken);
      expect(delRes.status).toBe(200);

      const filesAfterDelete = await mongoose.connection.db!
        .collection('trustvault_files.files')
        .countDocuments();
      expect(filesAfterDelete).toBe(0);
    });
  });

  // =========================================================================
  // SHARING EDGE CASES & ADMIN OVERSIGHT
  // =========================================================================
  describe('Sharing Rules & Admin Endpoints', () => {
    it('rejects sharing with nonexistent users, self-sharing, and duplicate active shares', async () => {
      const userA = await registerAndLogin('Alice Owner', 'alice-edge@trustvault.test');
      const userB = await registerAndLogin('Bob Recipient', 'bob-edge@trustvault.test');
      const doc = await uploadPdfAs(userA, 'edge-cases.pdf');

      const missingUserRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: 'nobody@trustvault.test',
          permission: 'VIEW'
        });
      expect(missingUserRes.status).toBe(404);

      const selfShareRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userA.email,
          permission: 'VIEW'
        });
      expect(selfShareRes.status).toBe(400);

      await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userB.email,
          permission: 'VIEW'
        })
        .expect(201);

      const dupShareRes = await userA.agent
        .post('/api/shares')
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          documentId: doc.id,
          recipientEmail: userB.email,
          permission: 'DOWNLOAD'
        });
      expect(dupShareRes.status).toBe(409);
    });

    it('allows admin users to inspect users and verified global audit logs without exposing passwordHash', async () => {
      const admin = await registerAndLogin('Admin User', 'admin@trustvault.test');
      await UserModel.updateOne({ _id: admin.userId }, { $set: { role: 'admin' } });
      await registerAndLogin('Regular User', 'regular@trustvault.test');

      const usersRes = await admin.agent.get('/api/admin/users');
      expect(usersRes.status).toBe(200);
      expect(usersRes.body.users).toHaveLength(2);
      for (const u of usersRes.body.users) {
        expect(u.passwordHash).toBeUndefined();
      }

      const auditRes = await admin.agent.get('/api/admin/audit');
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.integrity.valid).toBe(true);
      expect(auditRes.body.logs.length).toBeGreaterThanOrEqual(4);
    });
  });

  // =========================================================================
  // CORS PREFLIGHT & CROSS-ORIGIN CREDENTIAL VERIFICATION
  // =========================================================================
  describe('CORS & Preflight Enforcement', () => {
    const vercelOrigin = 'https://trust-vault-fcjrcv8yr-prabhas10.vercel.app';

    it('handles OPTIONS preflight for /auth/register and /api/auth/register from Vercel origin', async () => {
      for (const path of ['/auth/register', '/api/auth/register']) {
        const res = await request(app)
          .options(path)
          .set('Origin', vercelOrigin)
          .set('Access-Control-Request-Method', 'POST')
          .set('Access-Control-Request-Headers', 'Content-Type, Authorization, X-CSRF-Token');

        expect(res.status).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe(vercelOrigin);
        expect(res.headers['access-control-allow-credentials']).toBe('true');
        expect(res.headers['access-control-allow-methods']).toContain('POST');
        expect(res.headers['access-control-allow-methods']).toContain('PUT');
        expect(res.headers['access-control-allow-methods']).toContain('OPTIONS');
        expect(res.headers['access-control-allow-headers']).toContain('Content-Type');
        expect(res.headers['access-control-allow-headers']).toContain('Authorization');
      }
    });

    it('allows POST /auth/register, POST /auth/login, and cookie-authenticated GET /auth/me with CORS credentials', async () => {
      const agent = request.agent(app);

      const regRes = await agent
        .post('/auth/register')
        .set('Origin', vercelOrigin)
        .send({
          name: 'Vercel Tester',
          email: 'vercel@trustvault.test',
          password: 'SecurePass123!'
        });

      expect(regRes.status).toBe(201);
      expect(regRes.headers['access-control-allow-origin']).toBe(vercelOrigin);
      expect(regRes.headers['access-control-allow-credentials']).toBe('true');

      const loginRes = await agent
        .post('/auth/login')
        .set('Origin', vercelOrigin)
        .send({
          email: 'vercel@trustvault.test',
          password: 'SecurePass123!'
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.headers['access-control-allow-origin']).toBe(vercelOrigin);
      expect(loginRes.headers['access-control-allow-credentials']).toBe('true');
      expect(loginRes.headers['set-cookie']?.[0]).toContain('HttpOnly');

      const meRes = await agent
        .get('/auth/me')
        .set('Origin', vercelOrigin);

      expect(meRes.status).toBe(200);
      expect(meRes.headers['access-control-allow-origin']).toBe(vercelOrigin);
      expect(meRes.headers['access-control-allow-credentials']).toBe('true');
      expect(meRes.body.user.email).toBe('vercel@trustvault.test');
    });

    it('blocks disallowed origins without returning Access-Control-Allow-Origin', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Origin', 'https://evil-attacker.example.com');

      expect(res.status).toBe(403);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
