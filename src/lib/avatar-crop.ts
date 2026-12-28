// Recorte da foto de perfil (gestão, aluno e admin usam o mesmo modal de arrastar + zoom).
//
// A prévia mostra a imagem "cobrindo" o círculo (lado menor = tamanho do círculo); o arrastar
// fica preso às bordas da foto; e o recorte final sai exatamente do que estava no círculo.
// A saída é quadrada (512 px, JPEG): quem exibe arredonda. Recortar em círculo num JPEG deixava
// os cantos pretos e 240 px ficava borrado em tela de alta densidade.

export const AVATAR_OUTPUT_SIZE = 512;

export type CropImageSize = { w: number; h: number };
export type CropPosition = { x: number; y: number };

/** Tamanho em que a prévia deve ser desenhada para cobrir o círculo de `box` px. */
export function avatarCoverSize(img: CropImageSize | null, box: number): { width: number; height: number } {
  if (!img || !img.w || !img.h) return { width: box, height: box };
  const k = box / Math.min(img.w, img.h);
  return { width: img.w * k, height: img.h * k };
}

/** Prende o deslocamento para a foto nunca deixar parte do círculo vazia. */
export function clampAvatarPosition(pos: CropPosition, img: CropImageSize | null, scale: number, box: number): CropPosition {
  const { width, height } = avatarCoverSize(img, box);
  const mx = Math.max(0, (width * scale - box) / 2);
  const my = Math.max(0, (height * scale - box) / 2);
  return { x: Math.min(mx, Math.max(-mx, pos.x)), y: Math.min(my, Math.max(-my, pos.y)) };
}

/** Gera o JPEG quadrado do que está visível no círculo. */
export function cropAvatarToBlob(
  img: HTMLImageElement | null,
  size: CropImageSize | null,
  pos: CropPosition,
  scale: number,
  box: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const w = size?.w || img?.naturalWidth || 0;
    const h = size?.h || img?.naturalHeight || 0;
    if (!img || !w || !h) {
      reject(new Error('Imagem não carregada'));
      return;
    }
    const k = (box / Math.min(w, h)) * scale; // px na tela por px da foto
    const side = Math.min(w, h, box / k);
    const p = clampAvatarPosition(pos, { w, h }, scale, box);
    const sx = Math.min(w - side, Math.max(0, w / 2 - p.x / k - side / 2));
    const sy = Math.min(h - side, Math.max(0, h / 2 - p.y / k - side / 2));
    const out = Math.min(AVATAR_OUTPUT_SIZE, Math.round(side)) || AVATAR_OUTPUT_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas não disponível'));
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar imagem'))), 'image/jpeg', 0.9);
  });
}
