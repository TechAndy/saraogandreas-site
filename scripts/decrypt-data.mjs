#!/usr/bin/env node
/**
 * Decrypt /sara/data.enc.json (or another file) for verification.
 *
 * Usage:
 *   SARA_PAGE_PASSWORD='...' node scripts/decrypt-data.mjs [sti/til/data.enc.json] [utfil]
 *
 * Without an output path, plaintext JSON is written to stdout.
 */
import { pbkdf2Sync, createDecipheriv } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const password = process.env.SARA_PAGE_PASSWORD;
const defaultEnc = resolve(dirname(fileURLToPath(import.meta.url)), "../sara/data.enc.json");
const encPath = resolve(process.argv[2] || defaultEnc);
const outPath = process.argv[3] ? resolve(process.argv[3]) : null;

if (!password) {
  console.error("Mangler miljøvariabelen SARA_PAGE_PASSWORD.");
  process.exit(1);
}

const payload = JSON.parse(readFileSync(encPath, "utf8"));
if (payload.v !== 1) {
  console.error(`Ukjent versjon: ${payload.v}`);
  process.exit(1);
}

const salt = Buffer.from(payload.salt, "base64");
const iv = Buffer.from(payload.iv, "base64");
const packed = Buffer.from(payload.ciphertext, "base64");
const iterations = Number(payload.iterations);

if (salt.length !== 16 || iv.length !== 12 || packed.length < 17) {
  console.error("Ugyldig salt, IV eller ciphertext.");
  process.exit(1);
}
if (!Number.isInteger(iterations) || iterations < 600_000) {
  console.error("iterations må være minst 600000.");
  process.exit(1);
}

const tag = packed.subarray(packed.length - 16);
const ciphertext = packed.subarray(0, packed.length - 16);
const key = pbkdf2Sync(password, salt, iterations, 32, "sha256");
const decipher = createDecipheriv("aes-256-gcm", key, iv);
decipher.setAuthTag(tag);

let plaintext;
try {
  plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
} catch {
  console.error("Kunne ikke dekryptere. Feil passord eller ødelagt fil.");
  process.exit(1);
}

const text = plaintext.toString("utf8");
JSON.parse(text);

if (outPath) {
  writeFileSync(outPath, text.endsWith("\n") ? text : `${text}\n`);
  console.error(`Skrev ${outPath}`);
} else {
  process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
}
