export const NAVY = '#001489';
export const YELLOW = '#FACA30';

let logo: HTMLImageElement | null = null;

export function loadLogo(): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      logo = img;
      resolve(img);
    };
    img.onerror = () => reject(new Error('Logo Butachimie introuvable'));
    img.src = '/brand/logo-header.svg';
  });
}

export function brandLogo(): HTMLImageElement {
  if (!logo) throw new Error('Logo Butachimie non chargé');
  return logo;
}
