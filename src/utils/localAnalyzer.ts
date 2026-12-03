import type { AnalyzedMedia, LocalMediaFile } from '../types/swipe';
import { getAgeInDays } from './format';

const MB = 1024 * 1024;

interface VisualSig {
  dHash: string;
  bits: number[];
  histogram: number[];
  sharpnessScore: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function computeVisualSignature(item: LocalMediaFile): Promise<VisualSig> {
  const fallback: VisualSig = {
    dHash: '0000000000000000',
    bits: new Array(64).fill(0),
    histogram: new Array(24).fill(1 / 24),
    sharpnessScore: 80,
  };

  if (item.kind !== 'photo') return fallback;

  try {
    const img = await loadImage(item.objectUrl);
    const canvas = document.createElement('canvas');
    canvas.width = 144;
    canvas.height = 108;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;

    ctx.drawImage(img, 0, 0, 144, 108);
    const { data } = ctx.getImageData(0, 0, 144, 108);
    const totalPixels = 144 * 108;

    // 24-bin RGB histogram
    const hist = new Array<number>(24).fill(0);
    const gray = new Float32Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      hist[Math.min(7, r >> 5)]++;
      hist[8 + Math.min(7, g >> 5)]++;
      hist[16 + Math.min(7, b >> 5)]++;
      gray[p] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
    for (let i = 0; i < 24; i++) hist[i] /= totalPixels * 3;

    // Laplacian edge variance
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < 107; y++) {
      for (let x = 1; x < 143; x++) {
        const c = y * 144 + x;
        const lap = gray[c - 144] + gray[c - 1] + gray[c + 1] + gray[c + 144] - 4 * gray[c];
        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }
    const mean = sum / Math.max(1, count);
    const variance = Math.max(0, sumSq / Math.max(1, count) - mean * mean);
    const sharpnessScore = Math.round(Math.min(100, (Math.sqrt(variance) / 22) * 100));

    // 64-bit dHash (9x8)
    const hCanvas = document.createElement('canvas');
    hCanvas.width = 9;
    hCanvas.height = 8;
    const hCtx = hCanvas.getContext('2d', { willReadFrequently: true });
    const bits: number[] = [];
    let hex = '';
    if (hCtx) {
      hCtx.drawImage(canvas, 0, 0, 9, 8);
      const hData = hCtx.getImageData(0, 0, 9, 8).data;
      const lum = (x: number, y: number) => {
        const i = (y * 9 + x) * 4;
        return 0.299 * hData[i] + 0.587 * hData[i + 1] + 0.114 * hData[i + 2];
      };
      let nibble = 0;
      let bitIdx = 0;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const bit = lum(x, y) > lum(x + 1, y) ? 1 : 0;
          bits.push(bit);
          nibble = (nibble << 1) | bit;
          bitIdx++;
          if (bitIdx === 4) {
            hex += nibble.toString(16);
            nibble = 0;
            bitIdx = 0;
          }
        }
      }
    }

    return {
      dHash: hex || fallback.dHash,
      bits: bits.length === 64 ? bits : fallback.bits,
      histogram: hist,
      sharpnessScore,
    };
  } catch {
    return fallback;
  }
}

function hammingDistance(a: number[], b: number[]): number {
  let d = 0;
  for (let i = 0; i < 64; i++) if (a[i] !== b[i]) d++;
  return d;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export async function analyzeLocalMedia(
  files: LocalMediaFile[],
  onProgress?: (percent: number) => void
): Promise<AnalyzedMedia[]> {
  if (files.length === 0) return [];

  const sigs = new Map<string, VisualSig>();
  for (let i = 0; i < files.length; i++) {
    sigs.set(files[i].id, await computeVisualSignature(files[i]));
    onProgress?.(Math.round(((i + 1) / files.length) * 85));
  }

  const photos = files.filter((f) => f.kind === 'photo');
  const dupParent = new Map<string, string>();
  const simParent = new Map<string, string>();

  const find = (map: Map<string, string>, id: string): string => {
    const p = map.get(id) ?? id;
    if (p === id) return id;
    const root = find(map, p);
    map.set(id, root);
    return root;
  };
  const union = (map: Map<string, string>, a: string, b: string) => {
    const ra = find(map, a);
    const rb = find(map, b);
    if (ra !== rb) map.set(rb, ra);
  };

  for (const p of photos) {
    dupParent.set(p.id, p.id);
    simParent.set(p.id, p.id);
  }

  for (let i = 0; i < photos.length; i++) {
    for (let j = i + 1; j < photos.length; j++) {
      const a = photos[i];
      const b = photos[j];
      const sigA = sigs.get(a.id)!;
      const sigB = sigs.get(b.id)!;

      const dist = hammingDistance(sigA.bits, sigB.bits);
      const histSim = cosineSimilarity(sigA.histogram, sigB.histogram);

      if (dist <= 2 && histSim >= 0.98) {
        union(dupParent, a.id, b.id);
      } else if (dist <= 13 && histSim >= 0.87) {
        union(simParent, a.id, b.id);
      }
    }
  }

  const dupCounts = new Map<string, number>();
  const simCounts = new Map<string, number>();
  for (const p of photos) {
    const dr = find(dupParent, p.id);
    dupCounts.set(dr, (dupCounts.get(dr) ?? 0) + 1);
    const sr = find(simParent, p.id);
    simCounts.set(sr, (simCounts.get(sr) ?? 0) + 1);
  }

  // Track best item in each duplicate/similar group
  const dupBest = new Map<string, string>();
  for (const p of photos) {
    const dr = find(dupParent, p.id);
    if ((dupCounts.get(dr) ?? 0) < 2) continue;
    const currentBestId = dupBest.get(dr);
    if (!currentBestId) {
      dupBest.set(dr, p.id);
    } else {
      const curBest = photos.find((x) => x.id === currentBestId)!;
      if (p.sizeBytes > curBest.sizeBytes) dupBest.set(dr, p.id);
    }
  }

  const analyzed = files.map((item): AnalyzedMedia => {
    const sig = sigs.get(item.id)!;
    const ageDays = getAgeInDays(item.createdAt);
    const aspect = item.height / Math.max(1, item.width);

    const dupRoot = item.kind === 'photo' ? find(dupParent, item.id) : null;
    const isDuplicate = Boolean(dupRoot && (dupCounts.get(dupRoot) ?? 0) >= 2);
    const simRoot = item.kind === 'photo' ? find(simParent, item.id) : null;
    const isSimilar = Boolean(simRoot && (simCounts.get(simRoot) ?? 0) >= 2 && !isDuplicate);

    const isScreenshot =
      item.kind === 'photo' &&
      (/screenshot|captura|screen_?shot|print/i.test(item.name) ||
        (aspect >= 1.85 && item.format === 'PNG'));

    const isOld = ageDays >= 180;
    const isLarge =
      (item.kind === 'video' && item.sizeBytes >= 40 * MB) ||
      (item.kind === 'photo' && item.sizeBytes >= 10 * MB);

    const isBlurry = item.kind === 'photo' && !isScreenshot && sig.sharpnessScore < 34;

    const tags: string[] = [];
    if (isDuplicate) tags.push('Duplicada');
    if (isSimilar) tags.push('Semelhante');
    if (isScreenshot) tags.push('Captura de tela');
    if (isBlurry) tags.push('Desfocada');
    if (isLarge) tags.push('Arquivo grande');
    if (isOld) tags.push('Antiga');

    const isDuplicateExtra = isDuplicate && dupRoot ? dupBest.get(dupRoot) !== item.id : false;
    const isPotentiallyReclaimable =
      isDuplicateExtra || isBlurry || (isScreenshot && ageDays >= 30) || isLarge;

    return {
      ...item,
      dHash: sig.dHash,
      sharpnessScore: sig.sharpnessScore,
      isDuplicate,
      duplicateGroupId: isDuplicate ? dupRoot : null,
      isSimilar,
      similarGroupId: isSimilar ? simRoot : null,
      isScreenshot,
      isOld,
      isLarge,
      isPotentiallyReclaimable,
      tags,
    };
  });

  onProgress?.(100);
  return analyzed;
}
