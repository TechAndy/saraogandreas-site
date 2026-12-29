#!/usr/bin/env node
/**
 * Encrypt a plaintext JSON file for /sara/data.enc.json
 *
 * Usage:
 *   SARA_PAGE_PASSWORD='...' node scripts/encrypt-data.mjs path/to/data.plain.json
 *
 * Output format (base64 fields):
 *   { v, salt, iv, iterations, ciphertext }
 *
 * AES-256-GCM, key from PBKDF2-SHA256, 600000 iterations,
 * random 16-byte salt and 12-byte IV. Ciphertext includes the GCM tag.
 */
import { pbkdf2Sync, randomBytes, createCipheriv } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ITERATIONS = 600_000;
const VERSION = 1;

const inputPath = process.argv[2];
const password = process.env.SARA_PAGE_PASSWORD;

if (!inputPath) {
  console.error("Bruk: SARA_PAGE_PASSWORD='...' node scripts/encrypt-data.mjs <fil.plain.json>");
  process.exit(1);
}
if (!password) {
  console.error("Mangler miljøvariabelen SARA_PAGE_PASSWORD.");
  process.exit(1);
}

const plaintext = readFileSync(resolve(inputPath));
try {
  JSON.parse(plaintext.toString("utf8"));
} catch {
  console.error("Inndata er ikke gyldig JSON.");
  process.exit(1);
}

const salt = randomBytes(16);
const iv = randomBytes(12);
const key = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
const cipher = createCipheriv("aes-256-gcm", key, iv);
const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
const tag = cipher.getAuthTag();
const ciphertext = Buffer.concat([encrypted, tag]);

const payload = {
  v: VERSION,
  salt: salt.toString("base64"),
  iv: iv.toString("base64"),
  iterations: ITERATIONS,
  ciphertext: ciphertext.toString("base64"),
};

const outPath = resolve(dirname(fileURLToPath(import.meta.url)), "../sara/data.enc.json");
writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`);
console.error(`Skrev ${outPath}`);
