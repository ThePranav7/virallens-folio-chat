import type { DocumentPayload, DocumentSummary, LocalSession } from "@/lib/types";

const DATABASE_NAME = "folio-private-vault";
const DATABASE_VERSION = 1;
const CHECK_TEXT = "folio-local-vault-unlocked-v1";
const KDF_ITERATIONS = 310_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type AccountRecord = {
  id: string;
  salt: ArrayBuffer;
  checkIv: ArrayBuffer;
  checkCiphertext: ArrayBuffer;
  createdAt: string;
};

type EncryptedDocumentRecord = {
  id: string;
  userId: string;
  iv: ArrayBuffer;
  ciphertext: ArrayBuffer;
  updatedAt: string;
};

function database(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Private storage is only available in a browser."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("accounts")) {
        db.createObjectStore("accounts", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("documents")) {
        const store = db.createObjectStore("documents", { keyPath: "id" });
        store.createIndex("byUser", "userId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the private vault."));
  });
}

function requestValue<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Private storage request failed."));
  });
}

async function deriveKey(password: string, salt: ArrayBuffer): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", toArrayBuffer(encoder.encode(password)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: KDF_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function emailId(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(email.trim().toLowerCase()));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function seal(key: CryptoKey, value: Uint8Array): Promise<{ iv: ArrayBuffer; ciphertext: ArrayBuffer }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, toArrayBuffer(value));
  return { iv: iv.buffer.slice(0), ciphertext };
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function open(key: CryptoKey, iv: ArrayBuffer, ciphertext: ArrayBuffer): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext));
}

async function getAccount(id: string): Promise<AccountRecord | undefined> {
  const db = await database();
  try {
    return await requestValue(db.transaction("accounts", "readonly").objectStore("accounts").get(id));
  } finally {
    db.close();
  }
}

export async function createLocalAccount(email: string, password: string): Promise<LocalSession> {
  const normalizedEmail = email.trim().toLowerCase();
  const id = await emailId(normalizedEmail);
  if (await getAccount(id)) throw new Error("An account with this email already exists in this browser.");

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt.buffer);
  const check = await seal(key, encoder.encode(CHECK_TEXT));
  const record: AccountRecord = {
    id,
    salt: salt.buffer.slice(0),
    checkIv: check.iv,
    checkCiphertext: check.ciphertext,
    createdAt: new Date().toISOString(),
  };

  const db = await database();
  try {
    await requestValue(db.transaction("accounts", "readwrite").objectStore("accounts").add(record));
  } finally {
    db.close();
  }
  return { accountId: id, email: normalizedEmail, key };
}

export async function unlockLocalAccount(email: string, password: string): Promise<LocalSession> {
  const normalizedEmail = email.trim().toLowerCase();
  const id = await emailId(normalizedEmail);
  const account = await getAccount(id);
  if (!account) throw new Error("No local account was found for that email.");

  const key = await deriveKey(password, account.salt);
  try {
    const check = await open(key, account.checkIv, account.checkCiphertext);
    if (decoder.decode(check) !== CHECK_TEXT) throw new Error("The account check did not match.");
  } catch {
    throw new Error("That email and password do not unlock this local vault.");
  }
  return { accountId: id, email: normalizedEmail, key };
}

export async function saveDocument(session: LocalSession, payload: DocumentPayload): Promise<void> {
  const serialized = encoder.encode(JSON.stringify(payload));
  const encrypted = await seal(session.key, serialized);
  const db = await database();
  try {
    const record: EncryptedDocumentRecord = {
      id: payload.id,
      userId: session.accountId,
      ...encrypted,
      updatedAt: payload.uploadedAt,
    };
    await requestValue(db.transaction("documents", "readwrite").objectStore("documents").put(record));
  } finally {
    db.close();
  }
}

export async function loadDocuments(session: LocalSession): Promise<DocumentPayload[]> {
  const db = await database();
  let records: EncryptedDocumentRecord[];
  try {
    records = await requestValue(
      db.transaction("documents", "readonly").objectStore("documents").index("byUser").getAll(session.accountId),
    );
  } finally {
    db.close();
  }

  const documents = await Promise.all(
    records.map(async (record) => {
      const plaintext = await open(session.key, record.iv, record.ciphertext);
      return JSON.parse(decoder.decode(plaintext)) as DocumentPayload;
    }),
  );
  return documents.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function removeDocument(documentId: string): Promise<void> {
  const db = await database();
  try {
    await requestValue(db.transaction("documents", "readwrite").objectStore("documents").delete(documentId));
  } finally {
    db.close();
  }
}

export function summarizeDocument(document: DocumentPayload): DocumentSummary {
  const { passages, ...summary } = document;
  return { ...summary, passageCount: passages.length };
}
