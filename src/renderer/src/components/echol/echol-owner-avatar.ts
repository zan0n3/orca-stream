// The owner's uploaded picture, cropped square from its center and scaled to 256 px for settings.
export const ECHOL_OWNER_AVATAR_SIDE = 256
export const ECHOL_OWNER_AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp'
// Main refuses more than 400 KB; staying under it leaves room for the base64 header.
const ECHOL_OWNER_AVATAR_MAX_CHARS = 400 * 1024 - 64

/** A png/jpeg/webp data URL of the picture at 256×256, or an error when it cannot be read or kept. */
export async function echolOwnerAvatarDataUrl(file: Blob): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = ECHOL_OWNER_AVATAR_SIDE
  canvas.height = ECHOL_OWNER_AVATAR_SIDE
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('echol_owner_avatar_invalid')
  }
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    ECHOL_OWNER_AVATAR_SIDE,
    ECHOL_OWNER_AVATAR_SIDE
  )
  bitmap.close()
  // WebP keeps photos small; a browser without a WebP encoder hands back PNG, which main also accepts.
  const url = canvas.toDataURL('image/webp', 0.9)
  if (url.length > ECHOL_OWNER_AVATAR_MAX_CHARS) {
    throw new Error('echol_owner_avatar_too_large')
  }
  return url
}
