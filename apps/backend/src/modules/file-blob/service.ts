import { FileTypes } from "@medusajs/framework/types"
import {
  AbstractFileProviderService,
  MedusaError,
} from "@medusajs/framework/utils"
import { del, get, put } from "@vercel/blob"
import { PassThrough, Readable } from "stream"

type Options = {
  token: string
}

/**
 * Medusa upload payloads arrive as a string that may be base64, UTF-8 text,
 * or a binary/latin1 string. Decode the same way the local file provider does
 * so product images are not corrupted.
 */
function decodeFileContent(content: string, mimeType?: string) {
  const decodedBase64 = Buffer.from(content, "base64")
  if (decodedBase64.toString("base64") === content) {
    return decodedBase64
  }

  const isTextContent =
    mimeType?.startsWith("text/") ||
    mimeType?.includes("csv") ||
    mimeType?.includes("json") ||
    mimeType?.includes("xml")

  return isTextContent
    ? Buffer.from(content, "utf8")
    : Buffer.from(content, "binary")
}

function safeFilename(filename: string) {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-")
}

class VercelBlobFileService extends AbstractFileProviderService {
  static identifier = "vercel-blob"

  protected token_: string

  static validateOptions(options: Record<string, unknown>) {
    if (!options.token || typeof options.token !== "string") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "BLOB_READ_WRITE_TOKEN is required for the Vercel Blob file provider."
      )
    }
  }

  constructor(_: unknown, options: Options) {
    super()
    this.token_ = options.token
  }

  private pathname(filename: string, access?: FileTypes.FileAccessPermission) {
    const prefix = access === "private" ? "private" : "listings"
    return `${prefix}/${Date.now()}-${safeFilename(filename)}`
  }

  private async uploadBuffer(
    filename: string,
    mimeType: string,
    body: Buffer,
    access?: FileTypes.FileAccessPermission
  ) {
    const blob = await put(this.pathname(filename, access), body, {
      access: access === "private" ? "private" : "public",
      token: this.token_,
      contentType: mimeType,
      addRandomSuffix: true,
    })

    return {
      // The blob URL is the file key so later reads and deletes do not need a lookup table.
      url: blob.url,
      key: blob.url,
    }
  }

  async upload(file: FileTypes.ProviderUploadFileDTO) {
    if (!file?.filename) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "No filename provided"
      )
    }

    return this.uploadBuffer(
      file.filename,
      file.mimeType,
      decodeFileContent(file.content, file.mimeType),
      file.access
    )
  }

  async getUploadStream(fileData: FileTypes.ProviderUploadStreamDTO) {
    if (!fileData?.filename) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "No filename provided"
      )
    }

    const writeStream = new PassThrough()
    const chunks: Buffer[] = []
    writeStream.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    })

    const promise = new Promise<FileTypes.ProviderFileResultDTO>(
      (resolve, reject) => {
        writeStream.on("finish", () => {
          this.uploadBuffer(
            fileData.filename,
            fileData.mimeType,
            Buffer.concat(chunks),
            fileData.access
          )
            .then(resolve)
            .catch(reject)
        })
        writeStream.on("error", reject)
      }
    )

    return {
      writeStream,
      promise,
      url: "",
      fileKey: fileData.filename,
    }
  }

  async delete(
    files:
      | FileTypes.ProviderDeleteFileDTO
      | FileTypes.ProviderDeleteFileDTO[]
  ) {
    const fileArray = Array.isArray(files) ? files : [files]
    await Promise.all(
      fileArray.map((file) => del(file.fileKey, { token: this.token_ }))
    )
  }

  private async readBlob(fileKey: string, access: "public" | "private") {
    const result = await get(fileKey, {
      access,
      token: this.token_,
    })

    if (!result || result.statusCode !== 200 || !result.stream) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `File with key ${fileKey} was not found`
      )
    }

    return result
  }

  async getDownloadStream(file: FileTypes.ProviderGetFileDTO) {
    const access = file.fileKey.includes("/private/") ? "private" : "public"
    const result = await this.readBlob(file.fileKey, access)
    return Readable.fromWeb(result.stream as any)
  }

  async getAsBuffer(file: FileTypes.ProviderGetFileDTO) {
    const stream = await this.getDownloadStream(file)
    const chunks: Buffer[] = []
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    return Buffer.concat(chunks)
  }

  async getPresignedDownloadUrl(file: FileTypes.ProviderGetFileDTO) {
    return file.fileKey
  }

  async getPresignedUploadUrl(fileData: FileTypes.ProviderGetPresignedUploadUrlDTO) {
    if (!fileData?.filename) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "No filename provided"
      )
    }

    // Admin uploads go through Medusa's /admin/uploads route, which then calls upload().
    return {
      url: "/admin/uploads",
      key: fileData.filename,
    }
  }
}

export default VercelBlobFileService
