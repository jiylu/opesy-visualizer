export interface PageTableRowInput {
  pageNumber: number;
  frameNumber: number;
  valid: boolean;
}

export interface AddressTranslationConfig {
  /** Power of 2 for Logical Address Space in bytes (e.g., 27 -> 128 MB) */
  logicalSpaceBits: number;
  /** Power of 2 for Physical Memory in bytes (e.g., 29 -> 512 MB) */
  physicalSpaceBits: number;
  /** Power of 2 for Page / Frame Size in bytes (e.g., 11 -> 2 KB) */
  pageSizeBits: number;
  pageTable: PageTableRowInput[];
  logicalAddresses: string[];
}

export interface DerivedPagingSpecs {
  logicalSpaceBytes: number;
  physicalSpaceBytes: number;
  pageSizeBytes: number;
  logicalSpaceLabel: string;
  physicalSpaceLabel: string;
  pageSizeLabel: string;
  offsetBits: number;
  pageNumberBits: number;
  frameNumberBits: number;
  totalLogicalPages: number;
  totalPhysicalFrames: number;
}

export interface AddressTranslationRow {
  rawInput: string;
  validInput: boolean;
  laValue: number;
  laHex32: string;
  laBinaryGrouped: string;
  pBinary: string;
  dBinary: string;
  pageNumber: number;
  pageHex8: string;
  offset: number;
  offsetHex16: string;
  frameNumber: number | null;
  frameHex8: string;
  frameBinary: string;
  paValue: number | null;
  paHex32: string;
  paBinaryGrouped: string;
  result: 'H' | 'T';
  statusNote: string;
  decimalCheck: string;
}

export interface AddressTranslationResult {
  specs: DerivedPagingSpecs;
  rows: AddressTranslationRow[];
}

export function formatBytesPowerOfTwo(bits: number): string {
  if (bits >= 30) return `${Math.pow(2, bits - 30)} GB`;
  if (bits >= 20) return `${Math.pow(2, bits - 20)} MB`;
  if (bits >= 10) return `${Math.pow(2, bits - 10)} KB`;
  return `${Math.pow(2, bits)} B`;
}

function groupBinary(bin: string): string {
  const paddedLen = Math.ceil(bin.length / 4) * 4;
  const padded = bin.padStart(paddedLen, '0');
  const groups: string[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    groups.push(padded.slice(i, i + 4));
  }
  return groups.join(' ');
}

function groupOffsetBits(val: number, bits: number): string {
  const raw = val.toString(2).padStart(bits, '0');
  // Group from right in 4-bit nibbles (e.g., 11 bits -> 3 + 4 + 4: "000 0000 0100")
  const rem = raw.length % 4;
  const parts: string[] = [];
  if (rem > 0) parts.push(raw.slice(0, rem));
  for (let i = rem; i < raw.length; i += 4) {
    parts.push(raw.slice(i, i + 4));
  }
  return parts.join(' ');
}

export function parseHexOrDec(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) return null;
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function computeAddressTranslation(
  config: AddressTranslationConfig,
): AddressTranslationResult {
  const d = Math.max(1, Math.min(24, Math.floor(config.pageSizeBits)));
  const logicalBits = Math.max(d + 1, Math.min(32, Math.floor(config.logicalSpaceBits)));
  const physicalBits = Math.max(d + 1, Math.min(32, Math.floor(config.physicalSpaceBits)));

  const pBits = logicalBits - d;
  const fBits = physicalBits - d;

  const pageSizeBytes = Math.pow(2, d);
  const logicalSpaceBytes = Math.pow(2, logicalBits);
  const physicalSpaceBytes = Math.pow(2, physicalBits);
  const totalLogicalPages = Math.pow(2, pBits);
  const totalPhysicalFrames = Math.pow(2, fBits);

  const specs: DerivedPagingSpecs = {
    logicalSpaceBytes,
    physicalSpaceBytes,
    pageSizeBytes,
    logicalSpaceLabel: formatBytesPowerOfTwo(logicalBits),
    physicalSpaceLabel: formatBytesPowerOfTwo(physicalBits),
    pageSizeLabel: formatBytesPowerOfTwo(d),
    offsetBits: d,
    pageNumberBits: pBits,
    frameNumberBits: fBits,
    totalLogicalPages,
    totalPhysicalFrames,
  };

  const ptMap = new Map(config.pageTable.map((row) => [row.pageNumber, row]));
  const pageHexDigits = Math.max(2, Math.ceil(Math.min(pBits, 8) / 4));
  const offsetHexDigits = Math.max(4, Math.ceil(d / 4));

  const rows: AddressTranslationRow[] = config.logicalAddresses
    .filter((s) => s.trim().length > 0)
    .map((rawInput) => {
      const parsed = parseHexOrDec(rawInput);
      if (parsed === null || parsed >= logicalSpaceBytes) {
        return {
          rawInput,
          validInput: false,
          laValue: 0,
          laHex32: rawInput.trim(),
          laBinaryGrouped: '—',
          pBinary: '—',
          dBinary: '—',
          pageNumber: 0,
          pageHex8: '—',
          offset: 0,
          offsetHex16: '—',
          frameNumber: null,
          frameHex8: '—',
          frameBinary: '—',
          paValue: null,
          paHex32: 'N/A',
          paBinaryGrouped: '—',
          result: 'T',
          statusNote:
            parsed === null
              ? 'Invalid hex address'
              : `Exceeds logical address space (max 0x${(logicalSpaceBytes - 1).toString(16).toUpperCase()})`,
          decimalCheck: 'Invalid logical address',
        };
      }

      const pageNumber = Math.floor(parsed / pageSizeBytes);
      const offset = parsed % pageSizeBytes;

      const laHex32 = `0x${parsed.toString(16).toUpperCase().padStart(8, '0')}`;
      const lowWidth = Math.max(16, Math.ceil((d + 5) / 4) * 4);
      const laLowBin = parsed.toString(2).padStart(lowWidth, '0');
      const laBinaryGrouped = groupBinary(laLowBin);
      const pBinary = pageNumber.toString(2).padStart(Math.max(5, lowWidth - d), '0');
      const dBinary = groupOffsetBits(offset, d);

      const pageHex8 = pageNumber
        .toString(16)
        .toUpperCase()
        .padStart(pageHexDigits, '0');
      const offsetHex16 = offset
        .toString(16)
        .toUpperCase()
        .padStart(offsetHexDigits, '0');

      const entry = ptMap.get(pageNumber);
      if (!entry || !entry.valid) {
        return {
          rawInput,
          validInput: true,
          laValue: parsed,
          laHex32,
          laBinaryGrouped,
          pBinary,
          dBinary,
          pageNumber,
          pageHex8,
          offset,
          offsetHex16,
          frameNumber: null,
          frameHex8: 'I',
          frameBinary: '—',
          paValue: null,
          paHex32: 'N/A',
          paBinaryGrouped: '—',
          result: 'T',
          statusNote: !entry
            ? `Page 0x${pageHex8} not in page table → Page fault trap`
            : `Page 0x${pageHex8} marked Invalid (I) → Page fault trap`,
          decimalCheck: `0x${parsed.toString(16).toUpperCase()} = ${parsed} = ${pageNumber} × ${pageSizeBytes} + ${offset} → page ${pageNumber} invalid → Trap`,
        };
      }

      const frameNumber = entry.frameNumber;
      const paValue = frameNumber * pageSizeBytes + offset;
      const frameHex8 = frameNumber
        .toString(16)
        .toUpperCase()
        .padStart(2, '0');
      const frameBinary = frameNumber.toString(2).padStart(5, '0');
      const paHex32 = paValue.toString(16).toUpperCase().padStart(8, '0');
      const paBinaryGrouped = groupBinary(
        paValue.toString(2).padStart(lowWidth, '0'),
      );

      return {
        rawInput,
        validInput: true,
        laValue: parsed,
        laHex32,
        laBinaryGrouped,
        pBinary,
        dBinary,
        pageNumber,
        pageHex8,
        offset,
        offsetHex16,
        frameNumber,
        frameHex8,
        frameBinary,
        paValue,
        paHex32,
        paBinaryGrouped,
        result: 'H',
        statusNote: `Valid (V) → Frame 0x${frameHex8}, PA = 0x${paHex32}`,
        decimalCheck: `0x${parsed.toString(16).toUpperCase()} = ${parsed} = ${pageNumber} × ${pageSizeBytes} + ${offset} → PA = ${frameNumber} × ${pageSizeBytes} + ${offset} = ${paValue} = 0x${paValue.toString(16).toUpperCase()}`,
      };
    });

  return { specs, rows };
}

/** Exact preset from the attached CSOPESY Memory Management Practice Problems PDF */
export const CSOPESY_PRACTICE_TRANSLATION_PRESET: AddressTranslationConfig = {
  logicalSpaceBits: 27, // 128 MB
  physicalSpaceBits: 29, // 512 MB
  pageSizeBits: 11, // 2 KB
  pageTable: [
    { pageNumber: 0, frameNumber: 0x08, valid: true },
    { pageNumber: 1, frameNumber: 0x14, valid: true },
    { pageNumber: 2, frameNumber: 0x0c, valid: true },
    { pageNumber: 3, frameNumber: 0x0b, valid: true },
    { pageNumber: 4, frameNumber: 0x0f, valid: true },
    { pageNumber: 5, frameNumber: 0x09, valid: false },
    { pageNumber: 6, frameNumber: 0x04, valid: true },
    { pageNumber: 7, frameNumber: 0x01, valid: true },
  ],
  logicalAddresses: ['0x00001004', '0x00002805', '0x00000800', '0x00003804'],
};
