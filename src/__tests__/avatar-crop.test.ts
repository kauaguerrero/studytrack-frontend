import { describe, expect, it } from 'vitest';
import { avatarCoverSize, clampAvatarPosition } from '@/lib/avatar-crop';

describe('recorte da foto de perfil', () => {
  it('prévia cobre o círculo pelo lado menor', () => {
    expect(avatarCoverSize({ w: 1000, h: 2000 }, 240)).toEqual({ width: 240, height: 480 });
    const wide = avatarCoverSize({ w: 1920, h: 1080 }, 240);
    expect(wide.width).toBeCloseTo(426.667, 2);
    expect(wide.height).toBeCloseTo(240, 5);
    expect(avatarCoverSize(null, 240)).toEqual({ width: 240, height: 240 });
  });

  it('arrastar fica preso às bordas da foto', () => {
    const img = { w: 1000, h: 2000 }; // vertical: só mexe na altura
    expect(clampAvatarPosition({ x: 50, y: 500 }, img, 1, 240)).toEqual({ x: 0, y: 120 });
    expect(clampAvatarPosition({ x: 0, y: -500 }, img, 1, 240)).toEqual({ x: 0, y: -120 });
  });

  it('com zoom dá para arrastar mais', () => {
    expect(clampAvatarPosition({ x: 500, y: 500 }, { w: 800, h: 800 }, 2, 240)).toEqual({ x: 120, y: 120 });
  });
});
