const LONGEST_SIDE = 1400;
/** The most a cloud record holds; see firestore.rules. */
export const MAX_PHOTO = 900_000;

/** Shrinks an image file to a JPEG data URL small enough to keep on a phone. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const k = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * k);
    canvas.height = Math.round(image.height * k);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    // A very detailed picture is saved a little rougher, so it still fits in the cloud.
    let quality = 0.8;
    let result = canvas.toDataURL('image/jpeg', quality);
    while (result.length > MAX_PHOTO && quality > 0.3) {
      quality -= 0.1;
      result = canvas.toDataURL('image/jpeg', quality);
    }
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}
