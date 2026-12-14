// Stand-in for the background-removal library in the preview build (never called there).
export async function removeBackground(): Promise<Blob> {
  throw new Error('The cutout model is not part of the preview.');
}
