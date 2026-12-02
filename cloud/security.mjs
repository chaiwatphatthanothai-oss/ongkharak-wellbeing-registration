import { scrypt } from '@noble/hashes/scrypt';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { gcm } from '@noble/ciphers/aes';
// Apps Script supplies UUIDs; never use Math.random for authentication material.
export const token = () => Utilities.getUuid().replaceAll('-', '') + Utilities.getUuid().replaceAll('-', '');
export const digest = value => bytesToHex(sha256(typeof value === 'string' ? utf8ToBytes(value) : value));
export function hashPassword(password) { const salt = token().slice(0,32); return salt + ':' + bytesToHex(scrypt(password, salt, { N: 32768, r: 8, p: 1, dkLen: 64 })); }
export function verifyPassword(password, hash) {
  const [salt, expected] = hash.split(':');
  const actual = scrypt(password, salt, { N: 32768, r: 8, p: 1, dkLen: 64 });
  const wanted = hexToBytes(expected); let diff = actual.length ^ wanted.length;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ wanted[i];
  return diff === 0;
}
const base64 = bytes => Utilities.base64Encode(Array.from(bytes, b => b > 127 ? b - 256 : b));
const unbase64 = text => Uint8Array.from(Utilities.base64Decode(text), x => x & 255);
export function encrypt(value, key, context) {
  const iv = hexToBytes(token().slice(0,24));
  const encrypted = gcm(hexToBytes(key), iv, utf8ToBytes(context)).encrypt(utf8ToBytes(JSON.stringify(value)));
  return [iv, encrypted.slice(-16), encrypted.slice(0,-16)].map(base64).join('.');
}
export function decrypt(value, key, context) {
  const [iv, tag, ciphertext] = value.split('.').map(unbase64);
  const data = new Uint8Array(ciphertext.length + tag.length); data.set(ciphertext); data.set(tag,ciphertext.length);
  const decoded = gcm(hexToBytes(key), iv, utf8ToBytes(context)).decrypt(data);
  return JSON.parse(Utilities.newBlob(Array.from(decoded, b => b > 127 ? b - 256 : b)).getDataAsString('UTF-8'));
}
