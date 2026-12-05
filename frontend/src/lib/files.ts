export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const ACCEPTED_EXTENSIONS = ['pdf', 'txt', 'md'] as const
export const ACCEPTED_FILE_INPUT = '.pdf,.txt,.md,application/pdf,text/plain,text/markdown'

export type AcceptedExtension = (typeof ACCEPTED_EXTENSIONS)[number]

export function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.')
  if (index < 0) return ''
  return fileName.slice(index + 1).toLowerCase()
}

/** Returns a human readable problem description, or null when the file is valid. */
export function validateUploadFile(file: File): string | null {
  const extension = extensionOf(file.name)

  if (!extension) {
    return 'Choose a PDF, TXT or MD file.'
  }

  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(extension)) {
    return `.${extension} files are not supported. Upload a PDF, TXT or MD file.`
  }

  if (file.size === 0) {
    return 'That file is empty.'
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The maximum upload size is 10 MB.`
  }

  return null
}
