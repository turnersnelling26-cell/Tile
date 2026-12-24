// Makes a photo small enough to keep in the job file. Drawing it anew also leaves out what a phone writes into it, such as where it was taken.
const LONG = 1280;

export async function shrink(file: File): Promise<{ width: number; height: number; jpeg: string }> {
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); } catch { throw new Error(`${file.name} is not a picture this browser can read. Save it as JPEG or PNG first.`); }
  const k = Math.min(1, LONG / Math.max(image.width, image.height)), width = Math.max(1, Math.round(image.width * k)), height = Math.max(1, Math.round(image.height * k));
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), pen = canvas.getContext('2d')!;
  pen.fillStyle = '#ffffff'; pen.fillRect(0, 0, width, height); // JPEG has no clear parts
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, width, height);
  image.close();
  return { width, height, jpeg: canvas.toDataURL('image/jpeg', 0.8) };
}
