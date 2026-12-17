import { inflateRawSync } from "node:zlib";

import {
  MAX_ARCHIVE_ENTRIES,
  MAX_TRANSFER_BYTES,
  MAX_UNCOMPRESSED_ZIP_BYTES,
} from "@/features/data-transfer/format";

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_FILE_HEADER = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CRC_TABLE = new Uint32Array(256).map((_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

export type SafeZipEntry = {
  name: string;
  bytes: Uint8Array;
};

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function safePath(value: string) {
  if (
    !value ||
    value.startsWith("/") ||
    value.includes("\\") ||
    value.includes("\0") ||
    /^[A-Za-z]:/.test(value) ||
    value.split("/").some((part) => part === ".." || part === "." || part === "")
  ) {
    return false;
  }
  return true;
}

function findEndRecord(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = Math.max(0, bytes.length - 22 - 65535);
  for (let offset = bytes.length - 22; offset >= start; offset -= 1) {
    if (view.getUint32(offset, true) !== END_OF_CENTRAL_DIRECTORY) continue;
    const commentLength = view.getUint16(offset + 20, true);
    if (offset + 22 + commentLength === bytes.length) return offset;
  }
  throw new Error("L’archive ZIP est invalide ou incomplète.");
}

export function readSafeZipEntries(bytes: Uint8Array): SafeZipEntry[] {
  if (bytes.length === 0 || bytes.length > MAX_TRANSFER_BYTES) {
    throw new Error("L’archive ZIP doit peser au maximum 4 Mio.");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endOffset = findEndRecord(bytes);
  const diskNumber = view.getUint16(endOffset + 4, true);
  const centralDisk = view.getUint16(endOffset + 6, true);
  const entriesOnDisk = view.getUint16(endOffset + 8, true);
  const entryCount = view.getUint16(endOffset + 10, true);
  const centralSize = view.getUint32(endOffset + 12, true);
  const centralOffset = view.getUint32(endOffset + 16, true);

  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    entriesOnDisk !== entryCount ||
    entryCount > MAX_ARCHIVE_ENTRIES ||
    centralOffset + centralSize !== endOffset
  ) {
    throw new Error("Cette archive ZIP n’est pas prise en charge.");
  }

  const entries: SafeZipEntry[] = [];
  const names = new Set<string>();
  let totalUncompressed = 0;
  let offset = centralOffset;
  const decoder = new TextDecoder("utf-8", { fatal: true });

  for (let index = 0; index < entryCount; index += 1) {
    if (
      offset + 46 > endOffset ||
      view.getUint32(offset, true) !== CENTRAL_DIRECTORY_FILE_HEADER
    ) {
      throw new Error("L’index central de l’archive ZIP est invalide.");
    }

    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const filenameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const diskStart = view.getUint16(offset + 34, true);
    const externalAttributes = view.getUint32(offset + 38, true);
    const localOffset = view.getUint32(offset + 42, true);
    const recordLength = 46 + filenameLength + extraLength + commentLength;

    if (offset + recordLength > endOffset || diskStart !== 0 || (flags & 1) !== 0) {
      throw new Error("L’archive contient une entrée ZIP invalide ou chiffrée.");
    }
    if (method !== 0 && method !== 8) {
      throw new Error("La méthode de compression de cette archive n’est pas prise en charge.");
    }

    const rawFilename = bytes.subarray(offset + 46, offset + 46 + filenameLength);
    const name = decoder.decode(rawFilename);
    const unixFileType = (externalAttributes >>> 16) & 0xf000;
    const isDirectory = name.endsWith("/");
    if (!safePath(isDirectory ? name.slice(0, -1) : name) || unixFileType === 0xa000) {
      throw new Error("L’archive contient un chemin dangereux ou un lien symbolique.");
    }

    const normalizedName = name.toLocaleLowerCase("en-US");
    if (names.has(normalizedName)) {
      throw new Error("L’archive contient des chemins en collision.");
    }
    names.add(normalizedName);

    if (isDirectory) {
      offset += recordLength;
      continue;
    }

    if (
      uncompressedSize > MAX_FILE_BYTES ||
      compressedSize > bytes.length ||
      (compressedSize === 0 && uncompressedSize !== 0) ||
      (compressedSize > 0 && uncompressedSize / compressedSize > 200)
    ) {
      throw new Error("Une entrée de l’archive dépasse les limites autorisées.");
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_ZIP_BYTES) {
      throw new Error("Le contenu décompressé de l’archive dépasse 24 Mio.");
    }

    if (
      localOffset + 30 > centralOffset ||
      view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER
    ) {
      throw new Error("Une entrée de l’archive ZIP est endommagée.");
    }
    const localFlags = view.getUint16(localOffset + 6, true);
    const localMethod = view.getUint16(localOffset + 8, true);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const localName = decoder.decode(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength));
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataOffset + compressedSize;

    if (
      localFlags !== flags ||
      localMethod !== method ||
      localName !== name ||
      dataOffset > centralOffset ||
      dataEnd > centralOffset
    ) {
      throw new Error("Les en-têtes de l’archive ZIP ne correspondent pas.");
    }

    const compressed = bytes.subarray(dataOffset, dataEnd);
    let content: Uint8Array;
    try {
      content = method === 0
        ? compressed.slice()
        : new Uint8Array(inflateRawSync(compressed, {
            maxOutputLength: Math.max(1, uncompressedSize),
          }));
    } catch {
      throw new Error("Une entrée de l’archive ZIP ne peut pas être décompressée sans risque.");
    }

    if (content.length !== uncompressedSize || crc32(content) !== crc) {
      throw new Error("Une entrée de l’archive ZIP est corrompue.");
    }
    entries.push({ name, bytes: content });
    offset += recordLength;
  }

  if (offset !== endOffset) {
    throw new Error("L’index central de l’archive ZIP est invalide.");
  }
  return entries;
}
